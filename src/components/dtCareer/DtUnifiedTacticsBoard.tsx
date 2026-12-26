import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeftRight, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';
import type { SportType } from '../../types/tournament';
import type {
  DtBuildUpStyleId,
  DtDefensiveApproachId,
  DtFcIqRole,
  DtPlayer,
  DtPlayerFocusId,
  DtTactics,
} from '../../domain/dtCareer/types';
import { getPositionAffinity, getSportFormations } from '../../domain/dtCareer/clubValuation';
import {
  computeRoleAffinity,
  FC_IQ_ROLE_MAP,
  getDefaultRoleForPlayer,
  getRolesForPosition,
  isPlayerSuspended,
} from '../../domain/dtCareer/fc27Features';
import {
  BUILD_UP_STYLES,
  DEFENSIVE_APPROACHES,
  getBuildUpStyleMeta,
  getDefaultFocusForSlot,
  getDefensiveApproachMeta,
  getFormationMeta,
  getFormationSlotsForPhase,
  getPlayerFocusMeta,
  getSuggestedInstructionsForPosition,
  PLAYER_FOCUS_OPTIONS,
  resolvePlayerInstruction,
  type SlotRoleGroup,
  type TacticalPitchPhase,
} from '../../domain/dtCareer/tacticsCatalog';

const PHASE_OPTIONS: Array<{ id: TacticalPitchPhase; label: string }> = [
  { id: 'with_ball', label: 'Con balón' },
  { id: 'without_ball', label: 'Sin balón' },
  { id: 'balanced', label: 'Equilibrado' },
];

const MENTALITY_OPTIONS: Array<{ id: DtTactics['mentality']; label: string }> = [
  { id: 'Defensiva', label: 'Defensiva' },
  { id: 'Equilibrada', label: 'Equilibrada' },
  { id: 'Ofensiva', label: 'Ofensiva' },
];

function getShortDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  return parts[parts.length - 1];
}

function getShortFocusLabel(label: string): string {
  if (label === 'Movimiento libre') return 'Mov. libre';
  return label;
}

function getShieldClipPath(): string {
  return 'polygon(0% 0%, 100% 0%, 100% 80%, 50% 100%, 0% 80%)';
}

function getFitnessBarClass(fitness: number): string {
  if (fitness >= 75) return 'bg-emerald-400';
  if (fitness >= 55) return 'bg-amber-400';
  return 'bg-rose-500';
}

function getFitnessTextClass(fitness: number): string {
  if (fitness >= 75) return 'text-emerald-400';
  if (fitness >= 55) return 'text-amber-300';
  return 'text-rose-400';
}

export const FATIGUE_WARN_THRESHOLD = 78;
export const FATIGUE_CRIT_THRESHOLD = 65;

export function buildFatigueRotationSwaps(params: {
  sportType: SportType;
  starters: DtPlayer[];
  bench: DtPlayer[];
  slotRoleGroups: Array<SlotRoleGroup | undefined>;
  getFitness: (p: DtPlayer) => number;
  threshold?: number;
}): Array<{ starterId: string; benchPlayer: DtPlayer }> {
  const { sportType, starters, bench, slotRoleGroups, getFitness, threshold = FATIGUE_WARN_THRESHOLD } = params;
  const availableBench = bench.filter((b) => b.injuredDaysRemaining <= 0 && !isPlayerSuspended(b));
  const usedBenchIds = new Set<string>();
  const swaps: Array<{ starterId: string; benchPlayer: DtPlayer }> = [];

  const isGkPos = (pos: string) => {
    const up = pos.trim().toUpperCase();
    return up === 'POR' || up === 'ARQ' || up === 'GK';
  };

  // Prioritize rotating the most fatigued starters first
  const candidates = starters
    .map((p, idx) => ({ p, idx, fit: getFitness(p) }))
    .filter(({ p, fit }) => fit < threshold || p.injuredDaysRemaining > 0 || isPlayerSuspended(p))
    .sort((a, b) => a.fit - b.fit);

  for (const { p: starter, idx, fit: starterFit } of candidates) {
    const starterIsGk = isGkPos(starter.position);
    const roleGroup = slotRoleGroups[idx];
    let bestBench: DtPlayer | null = null;
    let bestScore = -Infinity;

    for (const b of availableBench) {
      if (usedBenchIds.has(b.id)) continue;
      const bFit = getFitness(b);
      if (starter.injuredDaysRemaining <= 0 && !isPlayerSuspended(starter) && bFit <= starterFit + 5) {
        continue;
      }
      const bIsGk = isGkPos(b.position);
      if (starterIsGk !== bIsGk) continue;
      const posMult = getPositionAffinity(sportType, b.position, roleGroup).multiplier;
      const score = bFit * 1.4 + posMult * 40 + b.ovr * 0.45;
      if (score > bestScore) {
        bestScore = score;
        bestBench = b;
      }
    }

    if (bestBench) {
      usedBenchIds.add(bestBench.id);
      swaps.push({ starterId: starter.id, benchPlayer: bestBench });
    }
  }

  return swaps;
}

export interface DtUnifiedTacticsBoardProps {
  mode: 'prematch' | 'live';
  sportType: SportType;
  formation: string;
  buildUpStyle: DtBuildUpStyleId;
  defensiveApproach: DtDefensiveApproachId;
  mentality: DtTactics['mentality'];
  starters: DtPlayer[];
  bench: DtPlayer[];
  captainId?: string | null;
  playerFocusByPlayerId?: Record<string, DtPlayerFocusId>;
  instructionsByPlayer?: Record<string, string>;
  liveFitnessByPlayer?: Record<string, number>;
  liveSubsSummary?: string;
  onChangeFormation: (formation: string) => void;
  onChangeBuildUpStyle: (style: DtBuildUpStyleId) => void;
  onChangeDefensiveApproach: (approach: DtDefensiveApproachId) => void;
  onChangeMentality: (mentality: DtTactics['mentality']) => void;
  onSwapStarters: (playerAId: string, playerBId: string) => void;
  onSubPlayer: (starterId: string, benchPlayer: DtPlayer) => void;
  onBatchSubPlayers?: (swaps: Array<{ starterId: string; benchPlayer: DtPlayer }>) => void;
  onChangeRole?: (playerId: string, role: DtFcIqRole) => void;
  onChangeFocus?: (playerId: string, focus: DtPlayerFocusId) => void;
  onChangeInstruction?: (playerId: string, instructionId: string) => void;
  leftFooter?: ReactNode;
  headerBanner?: ReactNode;
}

export function DtUnifiedTacticsBoard({
  mode,
  sportType,
  formation,
  buildUpStyle,
  defensiveApproach,
  mentality,
  starters,
  bench,
  captainId,
  playerFocusByPlayerId,
  instructionsByPlayer,
  liveFitnessByPlayer,
  liveSubsSummary,
  onChangeFormation,
  onChangeBuildUpStyle,
  onChangeDefensiveApproach,
  onChangeMentality,
  onSwapStarters,
  onSubPlayer,
  onBatchSubPlayers,
  onChangeRole,
  onChangeFocus,
  onChangeInstruction,
  leftFooter,
  headerBanner,
}: DtUnifiedTacticsBoardProps) {
  const [pitchPhase, setPitchPhase] = useState<TacticalPitchPhase>('balanced');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const formations = useMemo(() => getSportFormations(sportType), [sportType]);
  const phaseSlots = useMemo(
    () => getFormationSlotsForPhase(sportType, formation, pitchPhase).slice(0, starters.length),
    [sportType, formation, pitchPhase, starters.length]
  );

  const formationMeta = getFormationMeta(formation);
  const buildUpMeta = getBuildUpStyleMeta(buildUpStyle);
  const defenseMeta = getDefensiveApproachMeta(defensiveApproach);

  const selectedStarterIdx = selectedId ? starters.findIndex((s) => s.id === selectedId) : -1;
  const selectedStarter = selectedStarterIdx >= 0 ? starters[selectedStarterIdx] : null;
  const selectedSlot = selectedStarterIdx >= 0 ? phaseSlots[selectedStarterIdx] : undefined;
  const selectedBench = selectedId ? bench.find((b) => b.id === selectedId) ?? null : null;

  const getFitness = (p: DtPlayer) => {
    const raw = liveFitnessByPlayer?.[p.id];
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : p.fitness;
    return Math.max(0, Math.min(100, Math.round(value)));
  };

  const isPlayerUnavailable = (p: DtPlayer) =>
    p.injuredDaysRemaining > 0 || isPlayerSuspended(p);

  const cycleFormation = (dir: 1 | -1) => {
    if (formations.length === 0) return;
    const idx = Math.max(0, formations.indexOf(formation));
    const next = formations[(idx + dir + formations.length) % formations.length];
    onChangeFormation(next);
  };

  const cycleBuildUp = (dir: 1 | -1) => {
    const idx = Math.max(0, BUILD_UP_STYLES.findIndex((b) => b.id === buildUpStyle));
    const next = BUILD_UP_STYLES[(idx + dir + BUILD_UP_STYLES.length) % BUILD_UP_STYLES.length];
    onChangeBuildUpStyle(next.id);
  };

  const cycleDefense = (dir: 1 | -1) => {
    const idx = Math.max(0, DEFENSIVE_APPROACHES.findIndex((d) => d.id === defensiveApproach));
    const next =
      DEFENSIVE_APPROACHES[(idx + dir + DEFENSIVE_APPROACHES.length) % DEFENSIVE_APPROACHES.length];
    onChangeDefensiveApproach(next.id);
  };

  const cyclePhase = (dir: 1 | -1) => {
    const idx = Math.max(0, PHASE_OPTIONS.findIndex((p) => p.id === pitchPhase));
    setPitchPhase(PHASE_OPTIONS[(idx + dir + PHASE_OPTIONS.length) % PHASE_OPTIONS.length].id);
  };

  const handleClickStarter = (starterId: string) => {
    if (selectedBench) {
      onSubPlayer(starterId, selectedBench);
      setSelectedId(null);
      return;
    }
    if (selectedStarter && selectedStarter.id !== starterId) {
      onSwapStarters(selectedStarter.id, starterId);
      setSelectedId(null);
      return;
    }
    setSelectedId((prev) => (prev === starterId ? null : starterId));
  };

  const handleClickBench = (benchPlayer: DtPlayer) => {
    if (isPlayerUnavailable(benchPlayer)) return;
    if (selectedStarter) {
      onSubPlayer(selectedStarter.id, benchPlayer);
      setSelectedId(null);
      return;
    }
    setSelectedId((prev) => (prev === benchPlayer.id ? null : benchPlayer.id));
  };

  const handleDragStart = (e: DragEvent, playerId: string) => {
    setDraggingId(playerId);
    e.dataTransfer.setData('text/plain', playerId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: DragEvent, targetId: string) => {
    e.preventDefault();
    if (dragOverId !== targetId) setDragOverId(targetId);
  };

  const handleDropOnStarter = (e: DragEvent, targetStarterId: string) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetStarterId) return;

    const benchSource = bench.find((b) => b.id === sourceId && !isPlayerUnavailable(b));
    if (benchSource) {
      onSubPlayer(targetStarterId, benchSource);
      setSelectedId(null);
      return;
    }
    if (starters.some((s) => s.id === sourceId)) {
      onSwapStarters(sourceId, targetStarterId);
      setSelectedId(null);
    }
  };

  const handleDropOnBench = (e: DragEvent, targetBench: DtPlayer) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverId(null);
    if (!sourceId || isPlayerUnavailable(targetBench)) return;
    if (starters.some((s) => s.id === sourceId)) {
      onSubPlayer(sourceId, targetBench);
      setSelectedId(null);
    }
  };

  const sortedBench = useMemo(
    () =>
      [...bench].sort((a, b) => {
        const ua = isPlayerUnavailable(a) ? 1 : 0;
        const ub = isPlayerUnavailable(b) ? 1 : 0;
        if (ua !== ub) return ua - ub;
        return b.ovr - a.ovr;
      }),
    [bench]
  );

  const selectedRoles = selectedStarter ? getRolesForPosition(selectedStarter.position) : [];
  const selectedRoleId = selectedStarter
    ? selectedStarter.assignedRole && selectedRoles.some((r) => r.id === selectedStarter.assignedRole)
      ? selectedStarter.assignedRole
      : getDefaultRoleForPlayer(selectedStarter)
    : undefined;
  const selectedFocusId =
    selectedStarter && selectedSlot
      ? playerFocusByPlayerId?.[selectedStarter.id] ??
        getDefaultFocusForSlot(selectedSlot.roleGroup, selectedSlot.label)
      : 'EQUILIBRADO';
  const selectedSuggestedInstructions =
    selectedStarter && selectedSlot
      ? getSuggestedInstructionsForPosition(
          sportType,
          selectedStarter.position,
          selectedSlot.roleGroup,
          selectedStarterIdx
        )
      : [];
  const selectedCurrentInstruction =
    selectedStarter && selectedSlot
      ? resolvePlayerInstruction(
          sportType,
          instructionsByPlayer?.[selectedStarter.id],
          selectedStarter.position,
          selectedSlot.roleGroup,
          selectedStarterIdx
        )?.id ?? ''
      : '';

  const fatiguedStarters = starters.filter(
    (p) => getFitness(p) < FATIGUE_WARN_THRESHOLD && p.injuredDaysRemaining <= 0 && !isPlayerSuspended(p)
  );
  const criticalStarters = fatiguedStarters.filter((p) => getFitness(p) < FATIGUE_CRIT_THRESHOLD);
  const rotationSwaps = buildFatigueRotationSwaps({
    sportType,
    starters,
    bench,
    slotRoleGroups: phaseSlots.map((s) => s.roleGroup),
    getFitness,
  });

  const handleRotateTired = () => {
    if (rotationSwaps.length === 0) return;
    if (onBatchSubPlayers) {
      onBatchSubPlayers(rotationSwaps);
    } else {
      for (const sw of rotationSwaps) {
        onSubPlayer(sw.starterId, sw.benchPlayer);
      }
    }
    setSelectedId(null);
  };

  return (
    <div className="space-y-3">
      {headerBanner}

      {(fatiguedStarters.length > 0 || rotationSwaps.length > 0) && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs ${
            criticalStarters.length > 0
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                criticalStarters.length > 0 ? 'text-rose-400' : 'text-amber-300'
              }`}
            />
            <span className="leading-snug">
              {fatiguedStarters.length > 0 ? (
                <>
                  <strong>{fatiguedStarters.length}</strong> titular(es) con fatiga (&lt;{FATIGUE_WARN_THRESHOLD}%)
                  {criticalStarters.length > 0 ? ` · ${criticalStarters.length} en riesgo (<${FATIGUE_CRIT_THRESHOLD}%)` : ''}:{' '}
                  {fatiguedStarters
                    .slice(0, 3)
                    .map((p) => `${getShortDisplayName(p.name)} (${getFitness(p)}%)`)
                    .join(', ')}
                  {fatiguedStarters.length > 3 ? '…' : ''}
                </>
              ) : (
                'Hay suplentes frescos listos para cubrir bajas en tu alineación.'
              )}
            </span>
          </div>
          {rotationSwaps.length > 0 && (
            <button
              type="button"
              id="btn-dt-rotate-tired"
              onClick={handleRotateTired}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#050507] hover:bg-[#c8ceff] text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Rotar cansados ({rotationSwaps.length})</span>
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_256px] gap-4 items-start">
        {/* LEFT COLUMN: Compact direct tactical steppers */}
        <div className="space-y-2.5">
          {/* Formación */}
          <div className="rounded-xl bg-[#0c0c12] border border-white/[0.08] p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-400">Formación</span>
              <span className="text-[10px] font-mono text-[#a5b0ff] truncate max-w-[115px]">
                {formationMeta.archetype}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label="Formación anterior"
                onClick={() => cycleFormation(-1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono text-sm font-semibold text-white tabular-nums tracking-tight">
                {formation}
              </span>
              <button
                type="button"
                aria-label="Formación siguiente"
                onClick={() => cycleFormation(1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Estilo de creación */}
          <div className="rounded-xl bg-[#0c0c12] border border-[#707ef9]/35 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#c8ceff]">Estilo de creación</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label="Estilo de creación anterior"
                onClick={() => cycleBuildUp(-1)}
                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200 hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-white truncate px-1 text-center">
                {buildUpMeta.label}
              </span>
              <button
                type="button"
                aria-label="Estilo de creación siguiente"
                onClick={() => cycleBuildUp(1)}
                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] text-zinc-200 hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">
              {buildUpMeta.description}
            </p>
          </div>

          {/* Planteamiento defensivo */}
          <div className="rounded-xl bg-[#0c0c12] border border-white/[0.08] p-3 space-y-1.5">
            <span className="text-[11px] font-medium text-zinc-400 block">
              Bloque defensivo
            </span>
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                aria-label="Bloque defensivo anterior"
                onClick={() => cycleDefense(-1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-white truncate px-1 text-center">
                {defenseMeta.label}
              </span>
              <button
                type="button"
                aria-label="Bloque defensivo siguiente"
                onClick={() => cycleDefense(1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">
              {defenseMeta.description}
            </p>
          </div>

          {/* Mentalidad */}
          <div className="rounded-xl bg-[#0c0c12] border border-white/[0.08] p-3 space-y-2">
            <span className="text-[11px] font-medium text-zinc-400 block">Mentalidad</span>
            <div className="grid grid-cols-3 gap-1 bg-[#08080c] p-1 rounded-lg border border-white/[0.06]">
              {MENTALITY_OPTIONS.map((opt) => {
                const active = mentality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeMentality(opt.id)}
                    className={`py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#707ef9] text-white'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    {opt.label.slice(0, 6)}.
                  </button>
                );
              })}
            </div>
          </div>

          {leftFooter}
        </div>

        {/* CENTER COLUMN: Perspective F7 Pitch + Dual Phase + Shield Cards */}
        <div className="space-y-2.5 min-w-0">
          {/* Phase bar + active swap hint */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Fase anterior"
                onClick={() => cyclePhase(-1)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-white min-w-[92px] text-center">
                {PHASE_OPTIONS.find((o) => o.id === pitchPhase)?.label}
              </span>
              <button
                type="button"
                aria-label="Fase siguiente"
                onClick={() => cyclePhase(1)}
                className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1 ml-1">
                {PHASE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-label={opt.label}
                    onClick={() => setPitchPhase(opt.id)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      opt.id === pitchPhase
                        ? 'w-4 bg-[#707ef9]'
                        : 'w-1.5 bg-white/25 hover:bg-white/45'
                    }`}
                  />
                ))}
              </div>
            </div>

            <p className="text-[11px] text-zinc-400 truncate max-w-full">
              {selectedBench ? (
                <span className="text-emerald-400 font-medium inline-flex items-center gap-1">
                  <ArrowLeftRight className="w-3 h-3" />
                  Toca un titular para meter a #{selectedBench.dorsal} {getShortDisplayName(selectedBench.name)}
                </span>
              ) : selectedStarter ? (
                <span className="text-[#c8ceff] font-medium inline-flex items-center gap-1">
                  <ArrowLeftRight className="w-3 h-3" />
                  #{selectedStarter.dorsal} {getShortDisplayName(selectedStarter.name)} seleccionado · Toca suplente o titular
                </span>
              ) : (
                <span>Toca titular y suplente para cambiar en un clic</span>
              )}
            </p>
          </div>

          {/* Dark Perspective Pitch */}
          <div className="relative rounded-2xl bg-[#08080c] border border-white/[0.08] overflow-hidden px-2 sm:px-3 pt-5 pb-6">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 75% 55% at 50% 60%, rgba(112,126,249,0.09) 0%, rgba(8,8,12,0) 70%)',
              }}
            />

            <div
              className="relative mx-auto w-full max-w-[600px]"
              style={{ aspectRatio: '16 / 11' }}
            >
              <div
                className="pointer-events-none absolute inset-0"
                style={{ perspective: '920px' }}
              >
                <div
                  className="w-full h-full rounded-sm border border-white/25"
                  style={{
                    transform: 'rotateX(24deg) scaleY(1.03)',
                    transformOrigin: '50% 90%',
                    background:
                      'linear-gradient(180deg, rgba(16,28,24,0.86) 0%, rgba(11,17,18,0.96) 55%, rgba(8,10,14,0.99) 100%)',
                    boxShadow: 'inset 0 0 60px rgba(0,0,0,0.65)',
                  }}
                >
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[50%] h-[19%] border-b border-x border-white/25" />
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[24%] h-[8%] border-b border-x border-white/20" />
                  <div className="absolute top-[50%] left-0 right-0 h-px bg-white/18" />
                  <div className="absolute top-[50%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[22%] h-[30%] rounded-full border border-white/18" />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[54%] h-[20%] border-t border-x border-white/25" />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[26%] h-[9%] border-t border-x border-white/20" />
                </div>
              </div>

              {/* Upright Shield Cards */}
              {starters.map((p, idx) => {
                const slot = phaseSlots[idx];
                if (!slot) return null;
                const roles = getRolesForPosition(p.position);
                const validRole =
                  p.assignedRole && roles.some((r) => r.id === p.assignedRole)
                    ? p.assignedRole
                    : getDefaultRoleForPlayer(p);
                const roleMeta = FC_IQ_ROLE_MAP[validRole];
                const { affinity } = computeRoleAffinity(p, validRole);
                const focusId =
                  playerFocusByPlayerId?.[p.id] ??
                  getDefaultFocusForSlot(slot.roleGroup, slot.label);
                const focusMeta = getPlayerFocusMeta(focusId);

                const isSelected = selectedId === p.id;
                const isDragOver = dragOverId === p.id;
                const isBenchTarget = Boolean(selectedBench);
                const isCaptain = captainId === p.id;
                const isInjured = p.injuredDaysRemaining > 0;
                const isSusp = isPlayerSuspended(p);
                const fit = getFitness(p);
                const posFit = getPositionAffinity(sportType, p.position, slot.roleGroup);

                const yNorm = Math.max(8, Math.min(92, slot.y)) / 100;
                const spreadScale = 0.78 + yNorm * 0.22;
                const visualX = 50 + (slot.x - 50) * spreadScale;
                const visualY = 12 + yNorm * 79;

                return (
                  <div
                    key={p.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, p.id)}
                    onDragOver={(e) => handleDragOver(e, p.id)}
                    onDragLeave={() => setDragOverId(null)}
                    onDrop={(e) => handleDropOnStarter(e, p.id)}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverId(null);
                    }}
                    onClick={() => handleClickStarter(p.id)}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10 cursor-pointer select-none"
                    style={{
                      left: `${visualX}%`,
                      top: `${visualY}%`,
                      transition: 'left 200ms ease, top 200ms ease, transform 180ms ease',
                    }}
                  >
                    <div
                      className={`relative w-[84px] sm:w-[98px] transition-transform duration-150 ${
                        isSelected || isDragOver
                          ? 'scale-105 z-30'
                          : isBenchTarget
                            ? 'hover:scale-105'
                            : 'hover:scale-[1.03]'
                      }`}
                    >
                      {(isInjured || isSusp || isCaptain) && (
                        <span
                          title={isInjured ? 'Lesionado' : isSusp ? 'Suspendido' : 'Capitán'}
                          className={`absolute -top-1.5 -right-1 z-20 w-4 h-4 rounded-full flex items-center justify-center border border-[#08080c] text-[9px] font-bold ${
                            isInjured
                              ? 'bg-rose-500 text-white'
                              : 'bg-amber-400 text-[#08080c]'
                          }`}
                        >
                          {isInjured ? '+' : isSusp ? '!' : 'C'}
                        </span>
                      )}

                      <div
                        className={`p-[1.5px] transition-colors ${
                          isSelected
                            ? 'bg-[#707ef9]'
                            : isDragOver || isBenchTarget
                              ? 'bg-emerald-400/90'
                              : affinity === '++'
                                ? 'bg-emerald-400/75'
                                : affinity === '+'
                                  ? 'bg-[#707ef9]/65'
                                  : posFit.multiplier < 0.85
                                    ? 'bg-amber-400/55'
                                    : 'bg-white/30'
                        }`}
                        style={{ clipPath: getShieldClipPath() }}
                      >
                        <div
                          className="bg-[#111118] text-center flex flex-col justify-between overflow-hidden"
                          style={{ clipPath: getShieldClipPath() }}
                        >
                          {/* Name + Dorsal */}
                          <div className="bg-[#191926] px-1 pt-1 pb-0.5 border-b border-white/[0.08] flex items-center justify-center gap-1">
                            <span className="text-[8px] font-mono text-[#a5b0ff] tabular-nums shrink-0">
                              {p.dorsal}
                            </span>
                            <p className="text-[10px] font-semibold text-white truncate leading-tight">
                              {getShortDisplayName(p.name)}
                            </p>
                          </div>

                          {/* Role + Focus */}
                          <div className="px-1 py-1 space-y-0.5">
                            <p className="text-[9px] text-zinc-200 truncate leading-tight">
                              {roleMeta?.shortLabel ?? roleMeta?.label ?? 'Rol'}{' '}
                              <span
                                className={`font-bold ${
                                  affinity === '++'
                                    ? 'text-emerald-400'
                                    : affinity === '+'
                                      ? 'text-[#a5b0ff]'
                                      : 'text-zinc-500'
                                }`}
                              >
                                {affinity}
                              </span>
                            </p>
                            <p className="text-[8px] text-zinc-400 truncate leading-tight">
                              {getShortFocusLabel(focusMeta.label)}
                            </p>
                          </div>

                          {/* Subtle live fitness bar */}
                          <div className="px-2 pb-0.5">
                            <div className="h-[3px] w-full rounded-full bg-white/10 overflow-hidden">
                              <div
                                className={`h-full transition-all ${getFitnessBarClass(fit)}`}
                                style={{ width: `${fit}%` }}
                              />
                            </div>
                          </div>

                          {/* Position footer */}
                          <div className="bg-[#0b0b11] pt-0.5 pb-1.5 border-t border-white/[0.06]">
                            <p className="text-[9px] font-mono font-semibold text-zinc-300 tracking-wide">
                              {slot.shortPos}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Compact inline inspector when a starter is selected */}
          {selectedStarter && selectedSlot && (
            <div className="rounded-xl bg-[#0c0c12] border border-[#707ef9]/35 px-3.5 py-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                  <span className="font-mono text-[#c8ceff] tabular-nums">
                    #{selectedStarter.dorsal}
                  </span>
                  <span className="font-semibold text-white truncate">
                    {selectedStarter.name}
                  </span>
                  <span className="text-zinc-500">·</span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {selectedSlot.shortPos} · OVR {selectedStarter.ovr}
                  </span>
                  <span className={`font-mono tabular-nums ${getFitnessTextClass(getFitness(selectedStarter))}`}>
                    {getFitness(selectedStarter)}% fís.
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar selección"
                  onClick={() => setSelectedId(null)}
                  className="p-1 text-zinc-500 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {onChangeRole && (
                  <label className="space-y-1 text-[10px] text-zinc-400">
                    <span>Rol</span>
                    <select
                      value={selectedRoleId}
                      onChange={(e) =>
                        onChangeRole(selectedStarter.id, e.target.value as DtFcIqRole)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#08080c] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-[#707ef9]"
                    >
                      {selectedRoles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label} ({computeRoleAffinity(selectedStarter, r.id).affinity})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {onChangeFocus && (
                  <label className="space-y-1 text-[10px] text-zinc-400">
                    <span>Enfoque</span>
                    <select
                      value={selectedFocusId}
                      onChange={(e) =>
                        onChangeFocus(selectedStarter.id, e.target.value as DtPlayerFocusId)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#08080c] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-[#707ef9]"
                    >
                      {PLAYER_FOCUS_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {onChangeInstruction && selectedSuggestedInstructions.length > 0 && (
                  <label className="space-y-1 text-[10px] text-zinc-400">
                    <span>Instrucción</span>
                    <select
                      value={selectedCurrentInstruction}
                      onChange={(e) =>
                        onChangeInstruction(selectedStarter.id, e.target.value)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#08080c] border border-white/[0.1] text-xs text-white focus:outline-none focus:border-[#707ef9]"
                    >
                      {selectedSuggestedInstructions.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Always-visible compact Bench for 1-click swaps */}
        <div className="rounded-xl bg-[#0c0c12] border border-white/[0.08] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-white">Banca de suplentes</h4>
              <p className="text-[10px] text-zinc-500">
                {sortedBench.filter((p) => !isPlayerUnavailable(p)).length} disp.
                {liveSubsSummary ? ` · ${liveSubsSummary}` : ''}
              </p>
            </div>
            {selectedStarter && (
              <span className="text-[10px] font-medium text-emerald-400">
                Clic = cambio
              </span>
            )}
          </div>

          {sortedBench.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">
              Sin suplentes disponibles.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 max-h-[420px] overflow-y-auto pr-0.5">
              {sortedBench.map((p) => {
                const fit = getFitness(p);
                const unavailable = isPlayerUnavailable(p);
                const isSelected = selectedId === p.id;
                const isReadyForStarter = Boolean(selectedStarter) && !unavailable;
                const isDragOver = dragOverId === p.id;

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={unavailable}
                    draggable={!unavailable}
                    onDragStart={(e) => handleDragStart(e, p.id)}
                    onDragOver={(e) => !unavailable && handleDragOver(e, p.id)}
                    onDragLeave={() => setDragOverId(null)}
                    onDrop={(e) => handleDropOnBench(e, p)}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverId(null);
                    }}
                    onClick={() => handleClickBench(p)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors flex flex-col gap-1 ${
                      unavailable
                        ? 'bg-white/[0.02] border-white/[0.04] opacity-45 cursor-not-allowed'
                        : isSelected
                          ? 'bg-[#707ef9]/20 border-[#707ef9] cursor-pointer'
                          : isDragOver || isReadyForStarter
                            ? 'bg-emerald-500/10 border-emerald-400/50 hover:bg-emerald-500/20 cursor-pointer'
                            : 'bg-[#111118] border-white/[0.07] hover:border-white/25 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] text-[#a5b0ff] tabular-nums shrink-0 w-5">
                          #{p.dorsal}
                        </span>
                        <span className="text-xs font-medium text-white truncate">
                          {getShortDisplayName(p.name)}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-zinc-400 tabular-nums shrink-0">
                        {p.position} · {p.ovr}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="h-[3px] flex-1 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full transition-all ${getFitnessBarClass(fit)}`}
                          style={{ width: `${fit}%` }}
                        />
                      </div>
                      <span className={`font-mono text-[10px] tabular-nums shrink-0 ${getFitnessTextClass(fit)}`}>
                        {p.injuredDaysRemaining > 0
                          ? `LES ${p.injuredDaysRemaining}d`
                          : isPlayerSuspended(p)
                            ? 'SUSP'
                            : `${fit}%`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'live' && (
            <p className="text-[10px] text-zinc-500 pt-1 border-t border-white/[0.06]">
              Los cambios tácticos se aplican al instante al volver al partido.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
