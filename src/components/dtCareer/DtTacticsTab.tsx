import { useMemo, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Save,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtBuildUpStyleId,
  type DtCareerState,
  type DtDefensiveApproachId,
  type DtFcIqRole,
  type DtPlayer,
  type DtPlayerFocusId,
  type DtTacticalPreset,
  type DtTactics,
} from '../../domain/dtCareer/types';
import {
  buildDefaultTacticalPresets,
  getPositionAffinity,
  getSportFormations,
  reconcileClubLineup,
} from '../../domain/dtCareer/clubValuation';
import { computeLineupChemistry } from '../../domain/dtCareer/careerExtras';
import {
  computeRoleAffinity,
  computeTacticalFamiliarity,
  FC_IQ_ROLE_MAP,
  getDefaultRoleForPlayer,
  getRolesForPosition,
  getStaffStars,
  isPlayerSuspended,
  positionToGroup,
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
  type TacticalPitchPhase,
} from '../../domain/dtCareer/tacticsCatalog';
import {
  computeTeamPlayStyleFit,
  getPlayStyleMeta,
  PLAY_STYLES,
} from '../../domain/dtCareer/playStyles';
import { ClubStars } from './ClubStars';
import { DtFc27TacticsPanel } from './fc27/DtFc27TacticsPanel';

interface DtTacticsTabProps {
  state: DtCareerState;
  onUpdateTactics: (nextTactics: DtTactics) => void;
  onAssignRole?: (playerId: string, role: DtFcIqRole) => void;
  onBatchAssignRoles?: (assignments: Array<{ playerId: string; role: DtFcIqRole }>) => void;
}

type TacticsModeTab = 'equipo' | 'roles';
type LeftAccordionKey = 'preset' | 'formation' | 'buildup' | 'defense' | 'style' | 'setpieces';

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

function buildTacticalCode(clubSigla: string, tactics: DtTactics): string {
  const seedStr = `${clubSigla}-${tactics.formation}-${tactics.buildUpStyle ?? 'BALANCED'}-${tactics.defensiveApproach ?? 'MID_BLOCK'}-${tactics.playStyleId ?? 'BALANCED_CONTROL'}`;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const abs = Math.abs(h);
  let out = '';
  let cur = abs;
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[cur % alphabet.length];
    cur = Math.floor(cur / 7) + ((i + 3) * 19);
  }
  return `${clubSigla.slice(0, 3).toUpperCase()}#${out}`;
}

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

export function DtTacticsTab({
  state,
  onUpdateTactics,
  onAssignRole,
  onBatchAssignRoles,
}: DtTacticsTabProps) {
  const [modeTab, setModeTab] = useState<TacticsModeTab>('equipo');
  const [expandedRow, setExpandedRow] = useState<LeftAccordionKey>('buildup');
  const [pitchPhase, setPitchPhase] = useState<TacticalPitchPhase>('without_ball');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [presetSavedNotice, setPresetSavedNotice] = useState<string | null>(null);

  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  const squad = useMemo(
    () => (userClub ? state.players.filter((p) => p.teamId === userClub.id) : []),
    [state.players, userClub]
  );

  if (!userClub) return null;

  const playerMap = new Map(squad.map((p) => [p.id, p]));
  const effectiveTactics = reconcileClubLineup(
    userClub.tactics,
    squad,
    state.disciplineGroup
  );

  const starters = effectiveTactics.starterIds
    .map((id) => playerMap.get(id))
    .filter((p): p is DtPlayer => Boolean(p));
  const bench = squad
    .filter((p) => !effectiveTactics.starterIds.includes(p.id))
    .sort((a, b) => b.ovr - a.ovr);

  const presets: DtTacticalPreset[] =
    effectiveTactics.presets && effectiveTactics.presets.length > 0
      ? effectiveTactics.presets
      : buildDefaultTacticalPresets(meta.sportType, effectiveTactics.formation);
  const activePresetId = effectiveTactics.activePresetId ?? presets[0]?.id ?? 'preset-balanced';
  const activePreset = presets.find((pr) => pr.id === activePresetId) ?? presets[0];

  const formations = getSportFormations(meta.sportType);
  const formationMeta = getFormationMeta(effectiveTactics.formation);
  const buildUpMeta = getBuildUpStyleMeta(effectiveTactics.buildUpStyle);
  const defenseMeta = getDefensiveApproachMeta(effectiveTactics.defensiveApproach);
  const activeStyle = getPlayStyleMeta(effectiveTactics.playStyleId);
  const teamStyleFit = computeTeamPlayStyleFit(starters, activeStyle.id);
  const chemistry = computeLineupChemistry(userClub, starters);
  const assistantStars = getStaffStars(state, 'ASISTENTE');
  const familiarity = computeTacticalFamiliarity(userClub, starters, assistantStars);

  const phaseSlots = getFormationSlotsForPhase(
    meta.sportType,
    effectiveTactics.formation,
    pitchPhase
  );

  const injuredStarters = starters.filter((p) => p.injuredDaysRemaining > 0);
  const suspendedStarters = starters.filter((p) => isPlayerSuspended(p));
  const tacticalCode = buildTacticalCode(userClub.sigla, effectiveTactics);

  const currentPhaseIdx = PHASE_OPTIONS.findIndex((o) => o.id === pitchPhase);
  const cyclePhase = (dir: -1 | 1) => {
    const next = (currentPhaseIdx + dir + PHASE_OPTIONS.length) % PHASE_OPTIONS.length;
    setPitchPhase(PHASE_OPTIONS[next].id);
  };

  const reconcileSpecialTasks = (
    nextStarterIds: string[],
    nextFormation: string,
    existingTasks: DtTactics['specialTasks']
  ): DtTactics['specialTasks'] => {
    const nextSlots = getFormationSlotsForPhase(meta.sportType, nextFormation, 'balanced');
    const existingMap = new Map(
      existingTasks.map((t) => [t.playerId, t.instruction ?? t.task])
    );
    const starterSet = new Set(nextStarterIds);
    const preservedBench = existingTasks.filter((t) => !starterSet.has(t.playerId));

    const updatedStarters = nextStarterIds.map((pid, idx) => {
      const p = playerMap.get(pid);
      const slotRoleGroup = nextSlots[idx]?.roleGroup;
      const resolved = resolvePlayerInstruction(
        meta.sportType,
        existingMap.get(pid),
        p?.position,
        slotRoleGroup,
        idx
      );
      return { playerId: pid, instruction: resolved.id };
    });

    return [...updatedStarters, ...preservedBench];
  };

  const handleAutoBestLineup = () => {
    const rebuilt = reconcileClubLineup(
      { ...effectiveTactics, starterIds: [], benchIds: [] },
      squad,
      state.disciplineGroup
    );
    onUpdateTactics(rebuilt);
    setSelectedId(null);
  };

  const handleSelectPreset = (preset: DtTacticalPreset) => {
    onUpdateTactics({
      ...effectiveTactics,
      activePresetId: preset.id,
      formation: preset.formation,
      mentality: preset.mentality,
      buildUpStyle: preset.buildUpStyle ?? effectiveTactics.buildUpStyle ?? 'BALANCED',
      defensiveApproach: preset.defensiveApproach ?? effectiveTactics.defensiveApproach ?? 'MID_BLOCK',
      specialTasks: reconcileSpecialTasks(
        effectiveTactics.starterIds,
        preset.formation,
        effectiveTactics.specialTasks
      ),
    });
  };

  const cyclePreset = (dir: -1 | 1) => {
    const idx = Math.max(0, presets.findIndex((p) => p.id === activePresetId));
    handleSelectPreset(presets[(idx + dir + presets.length) % presets.length]);
  };

  const handleSelectFormation = (formation: string) => {
    const fMeta = getFormationMeta(formation);
    onUpdateTactics({
      ...effectiveTactics,
      formation,
      buildUpStyle: effectiveTactics.buildUpStyle ?? fMeta.defaultBuildUp,
      defensiveApproach: effectiveTactics.defensiveApproach ?? fMeta.defaultDefense,
      specialTasks: reconcileSpecialTasks(
        effectiveTactics.starterIds,
        formation,
        effectiveTactics.specialTasks
      ),
    });
  };

  const cycleFormation = (dir: -1 | 1) => {
    const idx = Math.max(0, formations.indexOf(effectiveTactics.formation));
    handleSelectFormation(formations[(idx + dir + formations.length) % formations.length]);
  };

  const handleSelectBuildUp = (buildUpStyle: DtBuildUpStyleId) => {
    onUpdateTactics({
      ...effectiveTactics,
      buildUpStyle,
    });
  };

  const cycleBuildUp = (dir: -1 | 1) => {
    const idx = Math.max(0, BUILD_UP_STYLES.findIndex((b) => b.id === buildUpMeta.id));
    handleSelectBuildUp(BUILD_UP_STYLES[(idx + dir + BUILD_UP_STYLES.length) % BUILD_UP_STYLES.length].id);
  };

  const handleSelectDefense = (defensiveApproach: DtDefensiveApproachId) => {
    onUpdateTactics({
      ...effectiveTactics,
      defensiveApproach,
    });
  };

  const cycleDefense = (dir: -1 | 1) => {
    const idx = Math.max(0, DEFENSIVE_APPROACHES.findIndex((d) => d.id === defenseMeta.id));
    handleSelectDefense(
      DEFENSIVE_APPROACHES[(idx + dir + DEFENSIVE_APPROACHES.length) % DEFENSIVE_APPROACHES.length].id
    );
  };

  const handleSavePresetChanges = () => {
    const updatedPresets = presets.map((pr) =>
      pr.id === activePresetId
        ? {
            ...pr,
            formation: effectiveTactics.formation,
            mentality: effectiveTactics.mentality,
            buildUpStyle: buildUpMeta.id,
            defensiveApproach: defenseMeta.id,
            specialTasks: effectiveTactics.specialTasks,
          }
        : pr
    );
    onUpdateTactics({
      ...effectiveTactics,
      buildUpStyle: buildUpMeta.id,
      defensiveApproach: defenseMeta.id,
      presets: updatedPresets,
      activePresetId,
    });
    setPresetSavedNotice(`Cambios guardados en ${activePreset?.name ?? 'preajuste activo'}.`);
    window.setTimeout(() => setPresetSavedNotice(null), 2400);
  };

  const handleSetPlayerFocus = (playerId: string, focusId: DtPlayerFocusId) => {
    onUpdateTactics({
      ...effectiveTactics,
      playerFocusByPlayerId: {
        ...(effectiveTactics.playerFocusByPlayerId ?? {}),
        [playerId]: focusId,
      },
    });
  };

  const handleSetPlayerInstruction = (playerId: string, instructionId: string) => {
    const nextTasks = effectiveTactics.specialTasks.filter((t) => t.playerId !== playerId);
    nextTasks.push({ playerId, instruction: instructionId });
    onUpdateTactics({ ...effectiveTactics, specialTasks: nextTasks });
  };

  const performSwap = (idA: string, idB: string) => {
    if (idA === idB) {
      setSelectedId(null);
      return;
    }
    const sIds = [...effectiveTactics.starterIds];
    const bIds = bench.map((p) => p.id);
    const idxAStart = sIds.indexOf(idA);
    const idxBStart = sIds.indexOf(idB);

    if (idxAStart >= 0 && idxBStart >= 0) {
      [sIds[idxAStart], sIds[idxBStart]] = [sIds[idxBStart], sIds[idxAStart]];
    } else if (idxAStart >= 0 && bIds.includes(idB)) {
      sIds[idxAStart] = idB;
    } else if (idxBStart >= 0 && bIds.includes(idA)) {
      sIds[idxBStart] = idA;
    }

    const nextBench = squad.filter((p) => !sIds.includes(p.id)).map((p) => p.id);
    onUpdateTactics({
      ...effectiveTactics,
      starterIds: sIds,
      benchIds: nextBench,
      specialTasks: reconcileSpecialTasks(sIds, effectiveTactics.formation, effectiveTactics.specialTasks),
    });
    setSelectedId(null);
  };

  const handleSelectOrSwap = (clickedId: string) => {
    if (!selectedId) {
      setSelectedId(clickedId);
      return;
    }
    if (selectedId === clickedId) {
      setSelectedId(null);
      return;
    }
    const clickedIsStarter = effectiveTactics.starterIds.includes(clickedId);
    const selectedIsStarter = effectiveTactics.starterIds.includes(selectedId);
    if (!clickedIsStarter || !selectedIsStarter) {
      performSwap(selectedId, clickedId);
      return;
    }
    setSelectedId(clickedId);
  };

  const handleDragStart = (e: DragEvent, playerId: string) => {
    setDraggingId(playerId);
    try {
      e.dataTransfer.setData('text/plain', playerId);
      e.dataTransfer.effectAllowed = 'move';
    } catch {
      // ignore synthetic events
    }
  };

  const handleDragOver = (e: DragEvent, targetId: string) => {
    e.preventDefault();
    if (draggingId && draggingId !== targetId) setDragOverId(targetId);
  };

  const handleDropOn = (e: DragEvent, targetId: string) => {
    e.preventDefault();
    let sourceId = draggingId;
    if (!sourceId) {
      try {
        sourceId = e.dataTransfer.getData('text/plain') || null;
      } catch {
        sourceId = null;
      }
    }
    setDraggingId(null);
    setDragOverId(null);
    if (sourceId && sourceId !== targetId) performSwap(sourceId, targetId);
  };

  const selectedPlayer = selectedId ? playerMap.get(selectedId) ?? null : null;
  const selectedStarterIdx = selectedPlayer
    ? starters.findIndex((s) => s.id === selectedPlayer.id)
    : -1;
  const selectedSlot = selectedStarterIdx >= 0 ? phaseSlots[selectedStarterIdx] : null;

  return (
    <div className="space-y-5">
      {/* Header matching reference structure in NOT F.C Obsidian palette */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white uppercase">
              {userClub.sigla} · {activePreset?.name ?? 'Predeterminada'}
            </h2>
            <div className="flex items-center gap-4 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setModeTab('equipo')}
                className={`relative pb-1 font-medium cursor-pointer transition-colors ${
                  modeTab === 'equipo'
                    ? 'text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Tácticas de equipo
                {modeTab === 'equipo' && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#707ef9] rounded-full" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setModeTab('roles')}
                className={`relative pb-1 font-medium cursor-pointer transition-colors ${
                  modeTab === 'roles'
                    ? 'text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Roles de futbolista
                {modeTab === 'roles' && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-0.5 bg-[#707ef9] rounded-full" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
            <span className="font-mono text-zinc-500">{tacticalCode}</span>
            <span className="text-zinc-700">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
              <Check className="w-3 h-3" />
              Activo
            </span>
            <span className="text-zinc-700">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ClubStars strengthOvr={userClub.strengthOvr} allClubs={state.clubs} size="xs" />
            </span>
            <span className="text-zinc-700">·</span>
            <span className="font-mono tabular-nums text-zinc-300">
              Química {chemistry.score}
            </span>
            <span className="text-zinc-700">·</span>
            <span className="font-mono tabular-nums text-[#c8ceff]">
              Afinidad {teamStyleFit}%
            </span>
            <span className="text-zinc-700">·</span>
            <span className="font-mono tabular-nums text-emerald-300">
              Fam. {familiarity}%
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAutoBestLineup}
          className="min-h-[36px] self-start lg:self-auto px-3.5 rounded-lg bg-[#111117] hover:bg-white/[0.08] border border-white/[0.12] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
          <span>Mejor {meta.startersCount}</span>
        </button>
      </div>

      {(injuredStarters.length > 0 || suspendedStarters.length > 0) && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
          <span>
            {injuredStarters.length > 0 &&
              `Lesionado(s) en el 7 inicial: ${injuredStarters.map((p) => p.name).join(', ')}. `}
            {suspendedStarters.length > 0 &&
              `Suspendido(s): ${suspendedStarters.map((p) => p.name).join(', ')}.`}
          </span>
        </div>
      )}

      {modeTab === 'equipo' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN — Clean Obsidian Tactical Rows + Expanded Card */}
          <div className="xl:col-span-5 space-y-2.5">
            {/* Preajuste táctico */}
            <div
              className={`rounded-xl border transition-colors ${
                expandedRow === 'preset'
                  ? 'bg-[#12121a] border-[#707ef9]/55 shadow-[0_0_24px_-8px_rgba(112,126,249,0.35)]'
                  : 'bg-[#0c0c10] border-white/[0.08] hover:border-white/[0.16]'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedRow('preset')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-medium text-zinc-300">
                  Preajuste táctico
                </span>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white">
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cyclePreset(-1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </span>
                  <span className="min-w-[84px] text-center">{activePreset?.name ?? 'Estándar'}</span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cyclePreset(1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
              {expandedRow === 'preset' && (
                <div className="px-4 pb-4 space-y-2.5">
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Alterna entre tus planes tácticos guardados o edita cualquier parámetro antes de guardar.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {presets.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => handleSelectPreset(pr)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                          pr.id === activePresetId
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                            : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {pr.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Formación (7 real F7 formations) */}
            <div
              className={`rounded-xl border transition-colors ${
                expandedRow === 'formation'
                  ? 'bg-[#12121a] border-[#707ef9]/55 shadow-[0_0_24px_-8px_rgba(112,126,249,0.35)]'
                  : 'bg-[#0c0c10] border-white/[0.08] hover:border-white/[0.16]'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedRow('formation')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-medium text-zinc-300">
                  Formación
                </span>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white font-mono">
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cycleFormation(-1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </span>
                  <span className="min-w-[84px] text-center">{effectiveTactics.formation}</span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cycleFormation(1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
              {expandedRow === 'formation' && (
                <div className="px-4 pb-4 space-y-3">
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[#c8ceff]">
                      {formationMeta.label} · {formationMeta.archetype}
                    </p>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {formationMeta.summary}
                    </p>
                    <p className="text-[11px] text-emerald-300/90">
                      Fortaleza: {formationMeta.strengths}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {formations.map((fm) => (
                      <button
                        key={fm}
                        type="button"
                        onClick={() => handleSelectFormation(fm)}
                        className={`min-h-[34px] px-2 rounded-lg text-[11px] font-mono border cursor-pointer transition-colors ${
                          fm === effectiveTactics.formation
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                            : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {fm}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Estilo de creación (Default expanded card matching reference) */}
            <div
              className={`rounded-xl border transition-colors ${
                expandedRow === 'buildup'
                  ? 'bg-[#12121a] border-[#707ef9]/60 shadow-[0_0_28px_-8px_rgba(112,126,249,0.4)]'
                  : 'bg-[#0c0c10] border-white/[0.08] hover:border-white/[0.16]'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedRow('buildup')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className={`text-xs sm:text-sm font-semibold ${expandedRow === 'buildup' ? 'text-white' : 'text-zinc-300'}`}>
                  Estilo de creación
                </span>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white">
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cycleBuildUp(-1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </span>
                  <span className="min-w-[96px] text-center">{buildUpMeta.shortLabel}</span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cycleBuildUp(1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
              {expandedRow === 'buildup' && (
                <div className="px-4 pb-4 space-y-3">
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {buildUpMeta.description}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {BUILD_UP_STYLES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleSelectBuildUp(st.id)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                          st.id === buildUpMeta.id
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                            : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Planteamiento defensivo */}
            <div
              className={`rounded-xl border transition-colors ${
                expandedRow === 'defense'
                  ? 'bg-[#12121a] border-[#707ef9]/55 shadow-[0_0_24px_-8px_rgba(112,126,249,0.35)]'
                  : 'bg-[#0c0c10] border-white/[0.08] hover:border-white/[0.16]'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedRow('defense')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-medium text-zinc-300">
                  Planteamiento defensivo
                </span>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white">
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cycleDefense(-1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </span>
                  <span className="min-w-[96px] text-center">{defenseMeta.shortLabel}</span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      cycleDefense(1);
                    }}
                    className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
              {expandedRow === 'defense' && (
                <div className="px-4 pb-4 space-y-3">
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {defenseMeta.description}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DEFENSIVE_APPROACHES.map((def) => (
                      <button
                        key={def.id}
                        type="button"
                        onClick={() => handleSelectDefense(def.id)}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                          def.id === defenseMeta.id
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                            : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {def.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Estilo de juego & Mentalidad */}
            <div
              className={`rounded-xl border transition-colors ${
                expandedRow === 'style'
                  ? 'bg-[#12121a] border-[#707ef9]/55'
                  : 'bg-[#0c0c10] border-white/[0.08] hover:border-white/[0.16]'
              }`}
            >
              <button
                type="button"
                onClick={() => setExpandedRow('style')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-medium text-zinc-300">
                  Estilo y mentalidad
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c8ceff]">
                  {activeStyle.label} · {effectiveTactics.mentality}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expandedRow === 'style' ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {expandedRow === 'style' && (
                <div className="px-4 pb-4 space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    {PLAY_STYLES.map((ps) => (
                      <button
                        key={ps.id}
                        type="button"
                        onClick={() =>
                          onUpdateTactics({
                            ...effectiveTactics,
                            playStyleId: ps.id,
                          })
                        }
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors text-left ${
                          ps.id === activeStyle.id
                            ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                            : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {ps.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-zinc-400">Mentalidad</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {MENTALITY_OPTIONS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onUpdateTactics({ ...effectiveTactics, mentality: m.id })}
                          className={`min-h-[30px] rounded-md text-[10px] font-medium border cursor-pointer transition-colors ${
                            effectiveTactics.mentality === m.id
                              ? 'bg-white text-[#08080c] border-white'
                              : 'bg-[#08080c] border-white/[0.08] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Balón parado & Capitanía (compact collapsible) */}
            <div className="rounded-xl border border-white/[0.08] bg-[#0c0c10]">
              <button
                type="button"
                onClick={() => setExpandedRow(expandedRow === 'setpieces' ? 'buildup' : 'setpieces')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="text-xs sm:text-sm font-medium text-zinc-300">
                  Capitanía y balón parado
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  {getShortDisplayName(
                    playerMap.get(effectiveTactics.captainId ?? '')?.name ?? 'Sin asignar'
                  )}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expandedRow === 'setpieces' ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {expandedRow === 'setpieces' && (
                <div className="px-4 pb-4 grid grid-cols-2 gap-2.5">
                  {[
                    { key: 'captainId' as const, label: 'Capitán' },
                    { key: 'penaltyTakerId' as const, label: 'Penales' },
                    { key: 'freeKickTakerId' as const, label: 'Tiros libres' },
                    { key: 'cornerTakerId' as const, label: 'Córners' },
                  ].map((item) => (
                    <label key={item.key} className="space-y-1 text-[11px] text-zinc-400">
                      <span>{item.label}</span>
                      <select
                        value={effectiveTactics[item.key]}
                        onChange={(e) =>
                          onUpdateTactics({
                            ...effectiveTactics,
                            [item.key]: e.target.value,
                          })
                        }
                        className="w-full min-h-[34px] rounded-lg bg-[#08080c] border border-white/[0.1] px-2 text-xs text-white"
                      >
                        {starters.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.position})
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom primary CTA matching reference */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                id="btn-tactics-save-changes"
                onClick={handleSavePresetChanges}
                className="min-h-[42px] px-5 rounded-xl bg-white hover:bg-zinc-200 text-[#08080c] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar cambios</span>
              </button>
              {presetSavedNotice && (
                <span className="text-xs text-emerald-400 font-medium">
                  {presetSavedNotice}
                </span>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN — Perspective Dark Pitch + Shield Cards */}
          <div className="xl:col-span-7 space-y-4">
            {/* Phase toggle bar matching reference */}
            <div className="flex flex-col items-center gap-1.5">
              <p className="text-lg sm:text-xl font-semibold tracking-tight text-white">
                {PHASE_OPTIONS[currentPhaseIdx]?.label}
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Fase anterior"
                  onClick={() => cyclePhase(-1)}
                  className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {PHASE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-label={opt.label}
                      onClick={() => setPitchPhase(opt.id)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        opt.id === pitchPhase
                          ? 'w-5 bg-[#707ef9]'
                          : 'w-1.5 bg-white/25 hover:bg-white/45'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Fase siguiente"
                  onClick={() => cyclePhase(1)}
                  className="p-1 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Dark Perspective Pitch */}
            <div className="relative rounded-2xl bg-[#08080c] border border-white/[0.08] overflow-hidden px-2 sm:px-4 pt-6 pb-8">
              {/* Subtle ambient radial glow */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 75% 55% at 50% 60%, rgba(112,126,249,0.08) 0%, rgba(8,8,12,0) 70%)',
                }}
              />

              {/* Tilted 3D Pitch Plane */}
              <div
                className="relative mx-auto w-full max-w-[660px]"
                style={{ aspectRatio: '16 / 11' }}
              >
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ perspective: '920px' }}
                >
                  <div
                    className="w-full h-full rounded-sm border border-white/25"
                    style={{
                      transform: 'rotateX(26deg) scaleY(1.04)',
                      transformOrigin: '50% 90%',
                      background:
                        'linear-gradient(180deg, rgba(16,28,24,0.85) 0%, rgba(11,17,18,0.95) 55%, rgba(8,10,14,0.98) 100%)',
                      boxShadow: 'inset 0 0 60px rgba(0,0,0,0.65)',
                    }}
                  >
                    {/* Top attack penalty box */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[50%] h-[19%] border-b border-x border-white/25" />
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[24%] h-[8%] border-b border-x border-white/20" />
                    {/* Halfway line */}
                    <div className="absolute top-[50%] left-0 right-0 h-px bg-white/18" />
                    {/* Center circle */}
                    <div className="absolute top-[50%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[22%] h-[30%] rounded-full border border-white/18" />
                    {/* Own defense penalty box */}
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[54%] h-[20%] border-t border-x border-white/25" />
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[26%] h-[9%] border-t border-x border-white/20" />
                  </div>
                </div>

                {/* Upright Shield Player Cards */}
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
                    effectiveTactics.playerFocusByPlayerId?.[p.id] ??
                    getDefaultFocusForSlot(slot.roleGroup, slot.label);
                  const focusMeta = getPlayerFocusMeta(focusId);

                  const isSelected = selectedId === p.id;
                  const isDragOver = dragOverId === p.id;
                  const isCaptain = effectiveTactics.captainId === p.id;
                  const isInjured = p.injuredDaysRemaining > 0;
                  const isSusp = isPlayerSuspended(p);
                  const posFit = getPositionAffinity(meta.sportType, p.position, slot.roleGroup);

                  // Subtle perspective horizontal pinch toward top of pitch
                  const yNorm = Math.max(8, Math.min(92, slot.y)) / 100; // 0 = top (attack), 1 = bottom (GK)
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
                      onDrop={(e) => handleDropOn(e, p.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverId(null);
                      }}
                      onClick={() => handleSelectOrSwap(p.id)}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-10 cursor-pointer select-none"
                      style={{
                        left: `${visualX}%`,
                        top: `${visualY}%`,
                        transition: 'left 200ms ease, top 200ms ease, transform 180ms ease',
                      }}
                    >
                      <div
                        className={`relative w-[88px] sm:w-[106px] transition-transform duration-150 ${
                          isSelected
                            ? 'scale-105 z-30'
                            : isDragOver
                              ? 'scale-105'
                              : 'hover:scale-[1.03]'
                        }`}
                      >
                        {/* Status dot */}
                        {(isInjured || isSusp || isCaptain) && (
                          <span
                            title={isInjured ? 'Lesionado' : isSusp ? 'Suspendido' : 'Capitán'}
                            className={`absolute -top-1.5 -right-1 z-20 w-4 h-4 rounded-full flex items-center justify-center border border-[#08080c] text-[9px] font-bold ${
                              isInjured
                                ? 'bg-rose-500 text-white'
                                : isSusp
                                  ? 'bg-amber-500 text-[#08080c]'
                                  : 'bg-amber-400 text-[#08080c]'
                            }`}
                          >
                            {isInjured ? '+' : isSusp ? '!' : 'C'}
                          </span>
                        )}

                        {/* Outer border shield frame */}
                        <div
                          className={`p-[1.5px] transition-colors ${
                            isSelected
                              ? 'bg-[#707ef9]'
                              : isDragOver
                                ? 'bg-emerald-400'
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
                          {/* Inner obsidian shield body */}
                          <div
                            className="bg-[#111118] text-center flex flex-col justify-between overflow-hidden"
                            style={{ clipPath: getShieldClipPath() }}
                          >
                            {/* Top Name Bar */}
                            <div className="bg-[#191926] px-1.5 pt-1.5 pb-1 border-b border-white/[0.08]">
                              <p className="text-[10px] sm:text-[11px] font-semibold text-white truncate leading-tight">
                                {getShortDisplayName(p.name)}
                              </p>
                            </div>

                            {/* Role + Focus */}
                            <div className="px-1.5 py-1.5 space-y-0.5">
                              <p className="text-[9px] sm:text-[10px] text-zinc-200 truncate leading-tight">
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
                              <p className="text-[9px] text-zinc-400 truncate leading-tight">
                                {getShortFocusLabel(focusMeta.label)}
                              </p>
                            </div>

                            {/* Classic Position Footer */}
                            <div className="bg-[#0b0b11] pt-1 pb-2 border-t border-white/[0.06]">
                              <p className="text-[9px] sm:text-[10px] font-mono font-semibold text-zinc-300 tracking-wide">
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

            {/* Selected Player Quick Inspector (Role / Focus / Instruction / Swap) */}
            {selectedPlayer && selectedSlot && (
              <div className="rounded-xl bg-[#0c0c10] border border-[#707ef9]/40 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-[#c8ceff]">
                        {selectedSlot.shortPos}
                      </span>
                      <h4 className="text-sm font-semibold text-white">
                        {selectedPlayer.name}
                      </h4>
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        OVR {selectedPlayer.ovr} · {selectedPlayer.fitness}% fís.
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Rol en {selectedSlot.label}. Selecciona un suplente abajo para intercambiar.
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar inspector"
                    onClick={() => setSelectedId(null)}
                    className="p-1 text-zinc-500 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {/* Role */}
                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Rol de futbolista</span>
                    <select
                      value={
                        selectedPlayer.assignedRole &&
                        getRolesForPosition(selectedPlayer.position).some(
                          (r) => r.id === selectedPlayer.assignedRole
                        )
                          ? selectedPlayer.assignedRole
                          : getDefaultRoleForPlayer(selectedPlayer)
                      }
                      onChange={(e) =>
                        onAssignRole?.(selectedPlayer.id, e.target.value as DtFcIqRole)
                      }
                      className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.12] px-2.5 text-xs text-white"
                    >
                      {getRolesForPosition(selectedPlayer.position).map((r) => {
                        const { affinity } = computeRoleAffinity(selectedPlayer, r.id);
                        return (
                          <option key={r.id} value={r.id}>
                            {r.label} ({affinity})
                          </option>
                        );
                      })}
                    </select>
                  </label>

                  {/* Focus */}
                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Enfoque</span>
                    <select
                      value={
                        effectiveTactics.playerFocusByPlayerId?.[selectedPlayer.id] ??
                        getDefaultFocusForSlot(selectedSlot.roleGroup, selectedSlot.label)
                      }
                      onChange={(e) =>
                        handleSetPlayerFocus(selectedPlayer.id, e.target.value as DtPlayerFocusId)
                      }
                      className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.12] px-2.5 text-xs text-white"
                    >
                      {PLAYER_FOCUS_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Instruction */}
                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Instrucción F7</span>
                    <select
                      value={
                        resolvePlayerInstruction(
                          meta.sportType,
                          effectiveTactics.specialTasks.find(
                            (t) => t.playerId === selectedPlayer.id
                          )?.instruction,
                          selectedPlayer.position,
                          selectedSlot.roleGroup,
                          selectedStarterIdx
                        ).id
                      }
                      onChange={(e) =>
                        handleSetPlayerInstruction(selectedPlayer.id, e.target.value)
                      }
                      className="w-full min-h-[36px] rounded-lg bg-[#111117] border border-white/[0.12] px-2.5 text-xs text-white"
                    >
                      {getSuggestedInstructionsForPosition(
                        meta.sportType,
                        selectedPlayer.position,
                        selectedSlot.roleGroup,
                        selectedStarterIdx
                      ).map((ins) => (
                        <option key={ins.id} value={ins.id}>
                          {ins.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Quick Swap Buttons */}
                <div className="pt-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 mr-1">
                    <ArrowLeftRight className="w-3 h-3" />
                    Cambiar con:
                  </span>
                  {starters
                    .filter((s) => s.id !== selectedPlayer.id)
                    .slice(0, 6)
                    .map((other) => (
                      <button
                        key={other.id}
                        type="button"
                        onClick={() => performSwap(selectedPlayer.id, other.id)}
                        className="min-h-[28px] px-2.5 rounded-md bg-[#111117] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-zinc-300 cursor-pointer"
                      >
                        {getShortDisplayName(other.name)}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Compact Bench Strip */}
            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-zinc-300">
                  Suplentes ({bench.length})
                </p>
                <p className="text-[11px] text-zinc-500">
                  {selectedId
                    ? 'Toca un suplente para sustituir al titular seleccionado'
                    : 'Arrastra o selecciona un jugador para hacer cambios'}
                </p>
              </div>
              {bench.length === 0 ? (
                <p className="text-xs text-zinc-500">Sin suplentes disponibles.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {bench.map((p) => {
                    const isSelected = selectedId === p.id;
                    const isSusp = isPlayerSuspended(p);
                    const isInj = p.injuredDaysRemaining > 0;
                    const grp = positionToGroup(p.position);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        draggable
                        onDragStart={(e) => handleDragStart(e, p.id)}
                        onDragOver={(e) => handleDragOver(e, p.id)}
                        onDrop={(e) => handleDropOn(e, p.id)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverId(null);
                        }}
                        onClick={() => handleSelectOrSwap(p.id)}
                        className={`rounded-lg p-2.5 text-left border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                            : selectedId
                              ? 'bg-[#111117] hover:bg-emerald-500/10 border-white/[0.1] hover:border-emerald-400/45'
                              : 'bg-[#111117] hover:bg-white/[0.06] border-white/[0.08]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[10px] font-mono text-[#c8ceff]">
                            {p.position}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-white tabular-nums">
                            {p.ovr}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-white truncate mt-0.5">
                          {getShortDisplayName(p.name)}
                        </p>
                        <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px] text-zinc-500 font-mono tabular-nums">
                          <span>{grp}</span>
                          {isInj ? (
                            <span className="text-rose-400">Les.</span>
                          ) : isSusp ? (
                            <span className="text-amber-400 inline-flex items-center gap-0.5">
                              <ShieldAlert className="w-2.5 h-2.5" />
                              Susp.
                            </span>
                          ) : (
                            <span>{p.fitness}%</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ROLES DE FUTBOLISTA SUB-TAB */
        <div className="space-y-5">
          {onAssignRole && (
            <DtFc27TacticsPanel
              state={state}
              onAssignRole={onAssignRole}
              onBatchAssignRoles={onBatchAssignRoles}
            />
          )}

          {/* Per-starter Focus Matrix */}
          <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-medium text-white">Enfoque táctico por titular</h3>
              <p className="text-xs text-zinc-400">
                Ajusta el comportamiento individual en ataque y defensa (Equilibrado, Ofensivo, Defensivo, Apoyo o Movimiento libre).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {starters.map((p, idx) => {
                const slot = phaseSlots[idx];
                const currentFocus =
                  effectiveTactics.playerFocusByPlayerId?.[p.id] ??
                  getDefaultFocusForSlot(slot?.roleGroup, slot?.label);
                return (
                  <div
                    key={p.id}
                    className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white truncate">
                        {p.name}
                      </span>
                      <span className="font-mono text-[10px] text-[#c8ceff]">
                        {slot?.shortPos ?? p.position}
                      </span>
                    </div>
                    <select
                      value={currentFocus}
                      onChange={(e) =>
                        handleSetPlayerFocus(p.id, e.target.value as DtPlayerFocusId)
                      }
                      className="w-full min-h-[34px] rounded-lg bg-[#08080c] border border-white/[0.1] px-2.5 text-xs text-white"
                    >
                      {PLAYER_FOCUS_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
