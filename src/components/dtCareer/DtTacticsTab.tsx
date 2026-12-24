import { useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BookmarkCheck,
  Compass,
  Crown,
  GripVertical,
  Link2,
  Save,
  Scale,
  ShieldAlert,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtFcIqRole,
  type DtPlayer,
  type DtPlayerAttributes,
  type DtTacticalPreset,
  type DtTactics,
} from '../../domain/dtCareer/types';
import {
  buildDefaultTacticalPresets,
  getPlayerFormInfo,
  getPositionAffinity,
  getSportFormations,
  reconcileClubLineup,
} from '../../domain/dtCareer/clubValuation';
import { getTacticalPitchLayout } from '../../domain/dtCareer/matchSimEngine';
import { computeLineupChemistry } from '../../domain/dtCareer/careerExtras';
import {
  computeRoleAffinity,
  FC_IQ_ROLE_MAP,
  getDefaultRoleForPlayer,
  getRolesForPosition,
  isPlayerSuspended,
  positionToGroup,
} from '../../domain/dtCareer/fc27Features';
import { resolvePlayerInstruction } from '../../domain/dtCareer/tacticsCatalog';
import {
  computePlayerPlayStyleFit,
  computeTeamPlayStyleFit,
  getPlayStyleMeta,
  PLAY_STYLES,
} from '../../domain/dtCareer/playStyles';
import { ClubStars } from './ClubStars';

interface DtTacticsTabProps {
  state: DtCareerState;
  onUpdateTactics: (nextTactics: DtTactics) => void;
  onAssignRole?: (playerId: string, role: DtFcIqRole) => void;
}

const ATTR_LABELS: Array<{ key: keyof DtPlayerAttributes; label: string }> = [
  { key: 'pace', label: 'RIT' },
  { key: 'shooting', label: 'TIR' },
  { key: 'passing', label: 'PAS' },
  { key: 'dribbling', label: 'REG' },
  { key: 'defending', label: 'DEF' },
  { key: 'physical', label: 'FIS' },
];

function getFitnessRingColor(fitness: number): string {
  if (fitness >= 75) return '#34d399';
  if (fitness >= 50) return '#fbbf24';
  return '#fb7185';
}

function getPositionGroupBadgeClass(pos: string): string {
  const g = positionToGroup(pos);
  if (g === 'ARQ') return 'bg-amber-500/15 text-amber-200 border-amber-400/30';
  if (g === 'DEF') return 'bg-sky-500/15 text-sky-200 border-sky-400/30';
  if (g === 'DEL') return 'bg-rose-500/15 text-rose-200 border-rose-400/30';
  return 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30';
}

export function DtTacticsTab({ state, onUpdateTactics, onAssignRole }: DtTacticsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareBenchId, setCompareBenchId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [presetSavedNotice, setPresetSavedNotice] = useState<string | null>(null);
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;

  const squad = state.players.filter((p) => p.teamId === userClub.id);
  const playerMap = new Map(squad.map((p) => [p.id, p]));

  const effectiveTactics = reconcileClubLineup(
    userClub.tactics,
    squad,
    state.disciplineGroup
  );

  const starters = effectiveTactics.starterIds
    .map((id) => playerMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const bench = squad
    .filter((p) => !effectiveTactics.starterIds.includes(p.id))
    .sort((a, b) => b.ovr - a.ovr);

  const formations = getSportFormations(meta.sportType);
  const pitchCoords = getTacticalPitchLayout(
    meta.sportType,
    effectiveTactics.formation,
    starters.length
  );
  const chemistry = computeLineupChemistry(userClub, starters);
  const avgStarterOvr =
    starters.length > 0
      ? Math.round((starters.reduce((s, p) => s + p.ovr, 0) / starters.length) * 10) / 10
      : 0;
  const activeStyle = getPlayStyleMeta(effectiveTactics.playStyleId);
  const teamStyleFit = computeTeamPlayStyleFit(starters, activeStyle.id);
  const starterCoordById = new Map(
    starters.map((p, idx) => [p.id, pitchCoords[idx] ?? { x: 50, y: 50 }])
  );

  const reconcileSpecialTasks = (
    nextStarterIds: string[],
    nextFormation: string,
    existingTasks: DtTactics['specialTasks']
  ): DtTactics['specialTasks'] => {
    const nextSlots = getTacticalPitchLayout(
      meta.sportType,
      nextFormation,
      nextStarterIds.length
    );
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

  const injuredStarters = starters.filter((p) => p.injuredDaysRemaining > 0);
  const suspendedStarters = starters.filter((p) => isPlayerSuspended(p));

  const handleAutoBestLineup = () => {
    const rebuilt = reconcileClubLineup(
      { ...effectiveTactics, starterIds: [], benchIds: [] },
      squad,
      state.disciplineGroup
    );
    onUpdateTactics(rebuilt);
    setSelectedId(null);
    setCompareBenchId(null);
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
    const reconciledTasks = reconcileSpecialTasks(
      sIds,
      effectiveTactics.formation,
      effectiveTactics.specialTasks
    );

    onUpdateTactics({
      ...effectiveTactics,
      starterIds: sIds,
      benchIds: nextBench,
      specialTasks: reconciledTasks,
    });
    setSelectedId(null);
    setCompareBenchId(null);
  };

  const handleSelectOrSwap = (clickedId: string) => {
    if (!selectedId) {
      setSelectedId(clickedId);
      setCompareBenchId(null);
      return;
    }
    if (selectedId === clickedId) {
      setSelectedId(null);
      setCompareBenchId(null);
      return;
    }
    performSwap(selectedId, clickedId);
  };

  // Drag & Drop handlers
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
    if (draggingId && draggingId !== targetId) {
      setDragOverId(targetId);
    }
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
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
    if (sourceId && sourceId !== targetId) {
      performSwap(sourceId, targetId);
    }
  };

  const selectedPlayer: DtPlayer | null = selectedId ? playerMap.get(selectedId) ?? null : null;
  const selectedStarterIdx = selectedId ? starters.findIndex((p) => p.id === selectedId) : -1;
  const selectedStarter = selectedStarterIdx >= 0 ? starters[selectedStarterIdx] : null;
  const selectedIsBench = Boolean(selectedPlayer && !selectedStarter);
  const selectedGroup = selectedPlayer ? positionToGroup(selectedPlayer.position) : null;
  const selectedSlot = selectedStarterIdx >= 0 ? pitchCoords[selectedStarterIdx] : undefined;
  const comparePlayer: DtPlayer | null =
    selectedStarter && compareBenchId ? bench.find((p) => p.id === compareBenchId) ?? null : null;

  // Sort bench so compatible replacements rise to the top when a starter is selected
  const sortedBench = [...bench].sort((a, b) => {
    if (selectedStarter && selectedGroup) {
      const aMatch = positionToGroup(a.position) === selectedGroup ? 1 : 0;
      const bMatch = positionToGroup(b.position) === selectedGroup ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
    }
    const aAvail = a.injuredDaysRemaining === 0 && !isPlayerSuspended(a) ? 1 : 0;
    const bAvail = b.injuredDaysRemaining === 0 && !isPlayerSuspended(b) ? 1 : 0;
    if (aAvail !== bAvail) return bAvail - aAvail;
    return b.ovr - a.ovr;
  });

  const presets: DtTacticalPreset[] =
    effectiveTactics.presets && effectiveTactics.presets.length > 0
      ? effectiveTactics.presets
      : buildDefaultTacticalPresets(
          meta.sportType,
          effectiveTactics.formation,
          effectiveTactics.specialTasks
        );
  const activePresetId = effectiveTactics.activePresetId ?? presets[0]?.id ?? 'preset-control';

  const handleApplyPreset = (preset: DtTacticalPreset) => {
    const nextTasks =
      preset.specialTasks && preset.specialTasks.length > 0
        ? reconcileSpecialTasks(effectiveTactics.starterIds, preset.formation, preset.specialTasks)
        : reconcileSpecialTasks(
            effectiveTactics.starterIds,
            preset.formation,
            effectiveTactics.specialTasks
          );
    onUpdateTactics({
      ...effectiveTactics,
      formation: preset.formation,
      mentality: preset.mentality,
      specialTasks: nextTasks,
      presets,
      activePresetId: preset.id,
    });
  };

  const handleSaveToActivePreset = () => {
    const updatedPresets = presets.map((pr) =>
      pr.id === activePresetId
        ? {
            ...pr,
            formation: effectiveTactics.formation,
            mentality: effectiveTactics.mentality,
            specialTasks: effectiveTactics.specialTasks,
          }
        : pr
    );
    const activeName =
      updatedPresets.find((p) => p.id === activePresetId)?.name ?? 'Plan activo';
    onUpdateTactics({
      ...effectiveTactics,
      presets: updatedPresets,
      activePresetId,
    });
    setPresetSavedNotice(`Guardado en "${activeName}"`);
    window.setTimeout(() => setPresetSavedNotice(null), 2200);
  };

  const activeCaptainId = effectiveTactics.captainId ?? starters[0]?.id ?? '';
  const activePenaltyId =
    effectiveTactics.penaltyTakerId ?? starters[starters.length - 1]?.id ?? '';
  const activeFreeKickId =
    effectiveTactics.freeKickTakerId ?? starters[Math.max(0, starters.length - 2)]?.id ?? '';
  const activeCornerId =
    effectiveTactics.cornerTakerId ?? starters[Math.min(starters.length - 1, 2)]?.id ?? '';

  const isSoccer = meta.sportType === 'futbol7';

  return (
    <div className="space-y-4">
      {/* Compact Tactical Command Bar */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff] mr-1">
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>Planes</span>
            </span>
            {presets.map((pr) => {
              const isActive = pr.id === activePresetId;
              return (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => handleApplyPreset(pr)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  {pr.name}{' '}
                  <span className="text-[10px] font-mono opacity-75">({pr.formation})</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {presetSavedNotice && (
              <span className="text-[11px] text-emerald-400 font-medium">{presetSavedNotice}</span>
            )}
            <button
              type="button"
              onClick={handleSaveToActivePreset}
              className="min-h-[34px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Guardar plan</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[10px] uppercase tracking-[0.1em] text-zinc-500 mb-1">
                Formación
              </label>
              <select
                value={effectiveTactics.formation}
                onChange={(e) => {
                  const nextFormation = e.target.value;
                  onUpdateTactics({
                    ...effectiveTactics,
                    formation: nextFormation,
                    specialTasks: reconcileSpecialTasks(
                      effectiveTactics.starterIds,
                      nextFormation,
                      effectiveTactics.specialTasks
                    ),
                  });
                }}
                className="min-h-[38px] rounded-xl bg-[#111117] border border-white/[0.1] px-3 text-xs font-medium text-white focus:border-[#707ef9] focus:outline-none"
              >
                {formations.map((f) => (
                  <option key={f} value={f} className="bg-[#111117]">
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[10px] uppercase tracking-[0.1em] text-zinc-500 mb-1">
                Mentalidad
              </span>
              <div className="inline-flex rounded-xl bg-[#111117] border border-white/[0.08] p-0.5">
                {(['Defensiva', 'Equilibrada', 'Ofensiva'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateTactics({ ...effectiveTactics, mentality: m })}
                    className={`min-h-[34px] px-3 rounded-[10px] text-xs font-medium transition-colors cursor-pointer ${
                      effectiveTactics.mentality === m
                        ? 'bg-[#707ef9] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleAutoBestLineup}
              className="min-h-[38px] px-3.5 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Mejor {meta.startersCount}</span>
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.08em] text-zinc-500">Nivel</span>
              <ClubStars
                strengthOvr={avgStarterOvr}
                allClubs={state.clubs}
                size="sm"
                showNumeric
              />
            </div>
            <div className="h-5 w-px bg-white/[0.08]" />
            <div className="flex items-center gap-2">
              <Link2 className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span className="font-mono font-bold text-[#c8ceff] text-base tabular-nums">
                {chemistry.score}
              </span>
              <span className="text-[10px] font-mono text-emerald-400 hidden sm:inline tabular-nums">
                +{chemistry.ovrBonus.toFixed(1)} quim.
              </span>
            </div>
            <div className="h-5 w-px bg-white/[0.08] hidden sm:block" />
            <div className="hidden sm:flex items-center gap-1.5">
              <span className="text-[10px] uppercase tracking-[0.08em] text-zinc-500">Estilo</span>
              <span
                className={`font-mono font-bold text-base tabular-nums ${
                  teamStyleFit >= 75
                    ? 'text-emerald-400'
                    : teamStyleFit >= 60
                      ? 'text-[#c8ceff]'
                      : 'text-amber-300'
                }`}
              >
                {teamStyleFit}%
              </span>
            </div>
          </div>
        </div>

        {/* 8 Estilos de Juego: Tiki-Taka -> Contraataque */}
        <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                Estilo de juego
              </span>
              <span className="text-zinc-300 font-medium">{activeStyle.label}</span>
              <span className="text-zinc-500 hidden md:inline">· {activeStyle.tagline}</span>
            </div>
            {effectiveTactics.mentality !== activeStyle.recommendedMentality && (
              <button
                type="button"
                onClick={() =>
                  onUpdateTactics({
                    ...effectiveTactics,
                    mentality: activeStyle.recommendedMentality,
                  })
                }
                className="text-[11px] text-[#c8ceff] hover:text-white underline underline-offset-2 cursor-pointer"
              >
                Ajustar mentalidad a {activeStyle.recommendedMentality}
              </button>
            )}
          </div>

          <div
            role="radiogroup"
            aria-label="Seleccionar estilo de juego"
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5"
          >
            {PLAY_STYLES.map((style) => {
              const isActive = style.id === activeStyle.id;
              const fitPct = computeTeamPlayStyleFit(starters, style.id);
              return (
                <button
                  key={style.id}
                  role="radio"
                  aria-checked={isActive}
                  type="button"
                  onClick={() =>
                    onUpdateTactics({
                      ...effectiveTactics,
                      playStyleId: style.id,
                    })
                  }
                  className={`rounded-xl border px-2.5 py-2 text-left transition-transform duration-150 active:scale-[0.97] cursor-pointer ${
                    isActive
                      ? 'bg-[#707ef9]/22 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:border-white/[0.18] hover:text-zinc-200'
                  }`}
                >
                  <span className="block text-[11px] font-medium truncate">
                    {style.shortLabel}
                  </span>
                  <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px] font-mono tabular-nums">
                    <span className="text-zinc-500 truncate">{style.category}</span>
                    <span
                      className={
                        fitPct >= 75
                          ? 'text-emerald-400 font-semibold'
                          : fitPct >= 60
                            ? 'text-[#c8ceff]'
                            : 'text-amber-300'
                      }
                    >
                      {fitPct}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-zinc-500">
            <span className="text-zinc-300">{activeStyle.boardNote}</span> · {activeStyle.description}
          </p>
        </div>
      </div>

      {/* Urgent Alerts */}
      {(injuredStarters.length > 0 || suspendedStarters.length > 0) && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
            <span>
              {suspendedStarters.length > 0 && (
                <>
                  <strong>{suspendedStarters.length} suspendido(s):</strong>{' '}
                  {suspendedStarters.map((p) => p.name).join(', ')}.{' '}
                </>
              )}
              {injuredStarters.length > 0 && (
                <>
                  <strong>{injuredStarters.length} lesionado(s):</strong>{' '}
                  {injuredStarters.map((p) => `${p.name} (${p.injuredDaysRemaining}d)`).join(', ')}.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAutoBestLineup}
            className="min-h-[32px] px-3 rounded-full bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/40 text-white text-xs font-medium cursor-pointer shrink-0"
          >
            Reemplazar con disponibles
          </button>
        </div>
      )}

      {/* MAIN TACTICAL WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Visual Pitch with Drag & Drop */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 sm:p-5 space-y-3">
          {selectedPlayer ? (
            <div className="rounded-xl bg-[#707ef9]/15 border border-[#707ef9]/45 px-3.5 py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-white min-w-0">
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#c8ceff] shrink-0" />
                <span className="truncate">
                  Cambiando a <strong>#{selectedPlayer.dorsal} {selectedPlayer.name}</strong> (
                  {selectedPlayer.position} · {selectedPlayer.ovr}) · Toca o arrastra sobre{' '}
                  {selectedIsBench ? 'un titular en cancha' : 'un suplente u otro titular'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setCompareBenchId(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
                <span>Cancelar</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 px-0.5">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /> Natural
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-400" /> Adaptable
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Fuera
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-zinc-400">
                <GripVertical className="w-3.5 h-3.5 text-[#a5b0ff]" />
                Arrastra fichas o suplentes para cambiar
              </span>
            </div>
          )}

          <div
            className="relative w-full aspect-[4/5] sm:aspect-[5/4] rounded-2xl overflow-hidden border border-white/[0.14] shadow-inner"
            style={
              isSoccer
                ? {
                    backgroundColor: '#0c3b26',
                    backgroundImage:
                      'repeating-linear-gradient(180deg, rgba(255,255,255,0.035) 0%, rgba(255,255,255,0.035) 12.5%, transparent 12.5%, transparent 25%), radial-gradient(ellipse at 50% 45%, rgba(52,211,153,0.14) 0%, rgba(5,18,12,0.55) 100%)',
                  }
                : meta.sportType === 'voleibol'
                  ? {
                      backgroundColor: '#172944',
                      backgroundImage:
                        'radial-gradient(ellipse at 50% 50%, rgba(56,189,248,0.12) 0%, rgba(10,16,28,0.55) 100%)',
                    }
                  : {
                      backgroundColor: '#3a2616',
                      backgroundImage:
                        'radial-gradient(ellipse at 50% 50%, rgba(251,191,36,0.12) 0%, rgba(20,12,7,0.55) 100%)',
                    }
            }
          >
            {/* Markings */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full opacity-40 pointer-events-none"
            >
              <rect x="4" y="4" width="92" height="92" rx="1" fill="none" stroke="#ffffff" strokeWidth="0.65" />
              <line x1="4" y1="50" x2="96" y2="50" stroke="#ffffff" strokeWidth="0.55" />
              {isSoccer && (
                <>
                  <circle cx="50" cy="50" r="10.5" fill="none" stroke="#ffffff" strokeWidth="0.55" />
                  <circle cx="50" cy="50" r="0.9" fill="#ffffff" />
                  <rect x="24" y="4" width="52" height="15" fill="none" stroke="#ffffff" strokeWidth="0.55" />
                  <rect x="37" y="4" width="26" height="6" fill="none" stroke="#ffffff" strokeWidth="0.45" />
                  <circle cx="50" cy="14" r="0.7" fill="#ffffff" />
                  <rect x="24" y="81" width="52" height="15" fill="none" stroke="#ffffff" strokeWidth="0.55" />
                  <rect x="37" y="90" width="26" height="6" fill="none" stroke="#ffffff" strokeWidth="0.45" />
                  <circle cx="50" cy="86" r="0.7" fill="#ffffff" />
                </>
              )}
              {(meta.sportType === 'basquetbol' || meta.sportType === 'basquetbol3x3') && (
                <>
                  <circle cx="50" cy="50" r="9" fill="none" stroke="#ffffff" strokeWidth="0.55" />
                  <rect x="34" y="4" width="32" height="18" fill="none" stroke="#ffffff" strokeWidth="0.55" />
                  <rect x="34" y="78" width="32" height="18" fill="none" stroke="#ffffff" strokeWidth="0.55" />
                </>
              )}
              {meta.sportType === 'voleibol' && (
                <>
                  <line x1="4" y1="34" x2="96" y2="34" stroke="#ffffff" strokeWidth="0.5" strokeDasharray="2 2" />
                  <line x1="4" y1="66" x2="96" y2="66" stroke="#ffffff" strokeWidth="0.5" strokeDasharray="2 2" />
                </>
              )}
            </svg>

            {/* Subtle Play Style Directional Zone Indicator */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-200"
            >
              {activeStyle.sim.pressHeightShift >= 5 && (
                <rect x="6" y="6" width="88" height="30" rx="3" fill="#707ef9" fillOpacity="0.09" />
              )}
              {activeStyle.sim.defensiveLineShift <= -4 && (
                <rect x="6" y="62" width="88" height="32" rx="3" fill="#38bdf8" fillOpacity="0.09" />
              )}
              {activeStyle.sim.widthBias >= 6 && (
                <>
                  <rect x="5" y="18" width="16" height="64" rx="2" fill="#34d399" fillOpacity="0.09" />
                  <rect x="79" y="18" width="16" height="64" rx="2" fill="#34d399" fillOpacity="0.09" />
                </>
              )}
              {activeStyle.sim.longBallBias >= 0.25 && (
                <line x1="50" y1="78" x2="50" y2="16" stroke="#c8ceff" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="3 3" />
              )}
              {activeStyle.sim.widthBias <= -5 && (
                <ellipse cx="50" cy="48" rx="24" ry="26" fill="#34d399" fillOpacity="0.08" />
              )}
            </svg>

            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1">
              <span className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.22em] text-white/[0.08] select-none">
                {effectiveTactics.formation}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/[0.22] select-none">
                {activeStyle.shortLabel}
              </span>
            </div>

            {chemistry.topLinks.length > 0 && (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {chemistry.topLinks.map((lnk) => {
                  const a = starterCoordById.get(lnk.playerAId);
                  const b = starterCoordById.get(lnk.playerBId);
                  if (!a || !b) return null;
                  return (
                    <line
                      key={`chem-line-${lnk.playerAId}-${lnk.playerBId}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={lnk.sameUfro ? '#38bdf8' : '#34d399'}
                      strokeOpacity="0.65"
                      strokeWidth={lnk.sameUfro ? '0.95' : '0.8'}
                      strokeDasharray={lnk.sameUfro ? undefined : '2.2 1.6'}
                    />
                  );
                })}
              </svg>
            )}

            {/* Draggable Starter Tokens */}
            {starters.map((p, idx) => {
              const coord = pitchCoords[idx] ?? {
                x: 50,
                y: 50,
                label: p.position,
                roleGroup: 'MID' as const,
              };
              const isSelected = selectedId === p.id;
              const isDragging = draggingId === p.id;
              const isDropTarget = dragOverId === p.id && draggingId !== p.id;
              const activeRefGroup =
                draggingId && playerMap.get(draggingId)
                  ? positionToGroup(playerMap.get(draggingId)!.position)
                  : selectedGroup;
              const isCompatibleTarget =
                Boolean((selectedPlayer || draggingId) && !isSelected && !isDragging && activeRefGroup) &&
                positionToGroup(p.position) === activeRefGroup;
              const affinity = getPositionAffinity(
                meta.sportType,
                p.position,
                coord.roleGroup,
                idx
              );
              const form = getPlayerFormInfo(p);
              const isCaptain = activeCaptainId === p.id;
              const suspended = isPlayerSuspended(p);
              const injured = p.injuredDaysRemaining > 0;
              const validRoles = getRolesForPosition(p.position);
              const roleId =
                p.assignedRole && validRoles.some((r) => r.id === p.assignedRole)
                  ? p.assignedRole
                  : getDefaultRoleForPlayer(p);
              const roleMeta = FC_IQ_ROLE_MAP[roleId];
              const roleAff = computeRoleAffinity(p, roleId);
              const fitnessColor = getFitnessRingColor(p.fitness);
              const ringDeg = Math.max(12, Math.min(360, Math.round((p.fitness / 100) * 360)));
              const affinityDotClass =
                affinity.level === 'NATURAL'
                  ? 'bg-emerald-400 border-emerald-950'
                  : affinity.level === 'ADAPTABLE'
                    ? 'bg-amber-400 border-amber-950'
                    : 'bg-rose-500 border-rose-950';

              const styleFit = computePlayerPlayStyleFit(p, activeStyle.id);
              const styleShiftY =
                coord.roleGroup === 'GK' ? 0 : Math.round(-activeStyle.sim.defensiveLineShift * 0.45);
              const adjustedY = Math.max(11, Math.min(89, coord.y + styleShiftY));
              const centerDist = coord.x - 50;
              const widthFactor = 1 + activeStyle.sim.widthBias * 0.009;
              const adjustedX =
                coord.roleGroup === 'GK'
                  ? coord.x
                  : Math.max(12, Math.min(88, 50 + centerDist * widthFactor));

              return (
                <button
                  key={p.id}
                  type="button"
                  draggable
                  onDragStart={(e) => handleDragStart(e, p.id)}
                  onDragOver={(e) => handleDragOver(e, p.id)}
                  onDragLeave={() => setDragOverId((curr) => (curr === p.id ? null : curr))}
                  onDrop={(e) => handleDropOn(e, p.id)}
                  onDragEnd={handleDragEnd}
                  onClick={() => handleSelectOrSwap(p.id)}
                  style={{ left: `${adjustedX}%`, top: `${adjustedY}%` }}
                  title={`Arrastra o toca · ${p.name} (${p.position}) · ${affinity.label} · ${activeStyle.shortLabel}: ${styleFit.score}% · Físico ${p.fitness}%`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 group cursor-grab active:cursor-grabbing focus:outline-none transition-[left,top,opacity,transform] duration-200 ease-out ${
                    isDragging ? 'opacity-40 scale-95' : 'opacity-100'
                  }`}
                >
                  <div className="relative">
                    <div
                      className={`p-[3px] rounded-full transition-transform duration-150 ${
                        isDropTarget
                          ? 'scale-125 ring-4 ring-emerald-400 shadow-emerald-400/50 shadow-xl'
                          : isSelected
                            ? 'scale-110 ring-2 ring-[#c8ceff]'
                            : isCompatibleTarget
                              ? 'scale-105 ring-2 ring-emerald-400/90 animate-pulse'
                              : 'group-hover:scale-105'
                      }`}
                      style={{
                        background: `conic-gradient(${fitnessColor} ${ringDeg}deg, rgba(255,255,255,0.16) 0deg)`,
                      }}
                    >
                      <div
                        style={{
                          backgroundColor: isSelected ? '#ffffff' : state.settings.primaryColor,
                          color: isSelected ? '#050507' : '#ffffff',
                        }}
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-black/40 flex flex-col items-center justify-center shadow-lg"
                      >
                        <span className="text-xs sm:text-[13px] font-mono font-bold leading-none tabular-nums">
                          {p.dorsal}
                        </span>
                        <span className="text-[9px] font-mono opacity-95 leading-none mt-0.5 tabular-nums flex items-center gap-0.5">
                          {p.ovr}
                          {form.state === 'EN_RACHA' && (
                            <ArrowUp className="w-2.5 h-2.5 text-emerald-300" />
                          )}
                          {form.state === 'BAJO' && (
                            <ArrowDown className="w-2.5 h-2.5 text-rose-300" />
                          )}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${affinityDotClass}`}
                      aria-label={`Afinidad ${affinity.label}`}
                    />
                    {isCaptain && (
                      <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-amber-400 text-[#050507] text-[9px] font-mono font-bold flex items-center justify-center shadow">
                        C
                      </span>
                    )}
                    {(suspended || injured) && (
                      <span
                        title={suspended ? 'Suspendido' : `Lesión ${p.injuredDaysRemaining}d`}
                        className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center shadow ring-1 ring-black"
                      >
                        !
                      </span>
                    )}
                  </div>

                  {isDropTarget ? (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-400 text-[#050507] text-[10px] font-bold shadow">
                      Soltar aquí
                    </span>
                  ) : (
                    <>
                      <span className="px-2 py-0.5 rounded-md bg-black/85 backdrop-blur-sm text-[10px] font-semibold text-white max-w-[116px] truncate shadow">
                        {p.name.split(' ')[0]} · {coord.label ?? p.position}
                      </span>
                      {roleMeta && (
                        <span
                          className={`px-1.5 py-[1px] rounded text-[9px] font-bold max-w-[116px] truncate border shadow ${
                            roleAff.affinity === '++'
                              ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-200'
                              : roleAff.affinity === '+'
                                ? 'bg-[#171b38]/90 border-[#707ef9]/60 text-[#dbe0ff]'
                                : 'bg-black/75 border-white/20 text-zinc-200'
                          }`}
                        >
                          {roleMeta.shortLabel}
                          {roleAff.affinity === '++' ? '++' : roleAff.affinity === '+' ? '+' : ''}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {chemistry.topLinks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] uppercase tracking-[0.08em] text-zinc-500 mr-1">
                Duplas:
              </span>
              {chemistry.topLinks.map((lnk) => (
                <span
                  key={`${lnk.playerAId}-${lnk.playerBId}`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border ${
                    lnk.sameUfro
                      ? 'bg-sky-500/12 border-sky-400/35 text-sky-200'
                      : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                  }`}
                >
                  <span className="font-semibold">
                    {lnk.playerAName.split(' ')[0]} + {lnk.playerBName.split(' ')[0]}
                  </span>
                  <span className="font-mono opacity-80">({lnk.label})</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT: Unified Role Inspector + Comparator + Draggable Bench */}
        <div className="lg:col-span-5 space-y-4">
          {/* Unified Selected Starter Role Inspector */}
          {selectedStarter && (() => {
            const selAffinity = getPositionAffinity(
              meta.sportType,
              selectedStarter.position,
              selectedSlot?.roleGroup,
              selectedStarterIdx
            );
            const selForm = getPlayerFormInfo(selectedStarter);
            const roles = getRolesForPosition(selectedStarter.position);
            const currentRole =
              selectedStarter.assignedRole && roles.some((r) => r.id === selectedStarter.assignedRole)
                ? selectedStarter.assignedRole
                : getDefaultRoleForPlayer(selectedStarter);

            return (
              <div className="rounded-2xl bg-[#111321] border border-[#707ef9]/50 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Compass className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        #{selectedStarter.dorsal} {selectedStarter.name}
                      </p>
                      <p className="text-[11px] text-zinc-400 tabular-nums">
                        {selectedSlot?.label ?? selectedStarter.position} · OVR {selectedStarter.ovr} · Físico {selectedStarter.fitness}% · Ritmo {selectedStarter.sharpness ?? 65}%
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setCompareBenchId(null);
                    }}
                    className="text-[11px] text-zinc-300 hover:text-white px-2.5 py-1 rounded-full bg-white/10 cursor-pointer shrink-0"
                  >
                    Listo
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                      selAffinity.level === 'NATURAL'
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                        : selAffinity.level === 'ADAPTABLE'
                          ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                          : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                    }`}
                  >
                    <Target className="w-3 h-3" />
                    {selAffinity.label} ({Math.round(selAffinity.multiplier * 100)}%)
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.1] text-zinc-300">
                    {selForm.label}
                  </span>
                  {(() => {
                    const selStyleFit = computePlayerPlayStyleFit(selectedStarter, activeStyle.id);
                    return (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border ${
                          selStyleFit.tier === 'Ideal'
                            ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                            : selStyleFit.tier === 'Compatible'
                              ? 'bg-[#707ef9]/15 border-[#707ef9]/35 text-[#c8ceff]'
                              : selStyleFit.tier === 'Incomodo'
                                ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                                : 'bg-white/[0.06] border-white/[0.1] text-zinc-300'
                        }`}
                      >
                        {activeStyle.shortLabel}: {selStyleFit.score}% ({selStyleFit.tier})
                      </span>
                    );
                  })()}
                </div>

                {/* Unified Tactical Role Selector */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#a5b0ff]">
                    Rol táctico en cancha
                  </p>
                  <div className={`grid gap-1.5 ${roles.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                    {roles.map((r) => {
                      const active = currentRole === r.id;
                      const aff = computeRoleAffinity(selectedStarter, r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onAssignRole?.(selectedStarter.id, r.id)}
                          className={`rounded-xl px-2.5 py-2 border text-left transition-colors cursor-pointer ${
                            active
                              ? aff.affinity === '++'
                                ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                                : 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                              : 'bg-[#0c0c12] border-white/[0.08] text-zinc-300 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold truncate">{r.label}</span>
                            <span
                              className={`text-[9px] font-mono font-bold ${
                                aff.affinity === '++'
                                  ? 'text-emerald-300'
                                  : aff.affinity === '+'
                                    ? 'text-[#c8ceff]'
                                    : 'text-zinc-500'
                              }`}
                            >
                              {aff.affinity === '++' ? '++' : aff.affinity === '+' ? '+' : '—'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Side-by-Side Titular vs Suplente Comparator */}
          {selectedStarter && comparePlayer && (() => {
            const subPosAff = getPositionAffinity(
              meta.sportType,
              comparePlayer.position,
              selectedSlot?.roleGroup,
              selectedStarterIdx
            );
            const stRoleAff = computeRoleAffinity(selectedStarter);
            const subRoleAff = computeRoleAffinity(comparePlayer);
            return (
              <div className="rounded-2xl bg-[#0e1518] border border-emerald-400/35 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                    <Scale className="w-3.5 h-3.5" />
                    <span>Comparador Titular vs. Suplente</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareBenchId(null)}
                    className="p-1 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[11px] border-b border-white/[0.06] pb-2">
                  <div className="text-left min-w-0">
                    <p className="font-semibold text-white truncate">
                      {selectedStarter.name.split(' ')[0]}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      Titular · {stRoleAff.label}
                    </p>
                  </div>
                  <div className="self-center text-[10px] font-mono text-zinc-500">VS</div>
                  <div className="text-right min-w-0">
                    <p className="font-semibold text-emerald-300 truncate">
                      {comparePlayer.name.split(' ')[0]}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      {subPosAff.label} · {subRoleAff.label}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-[11px] font-mono tabular-nums">
                  {[
                    { label: 'OVR', a: selectedStarter.ovr, b: comparePlayer.ovr },
                    { label: 'FÍS', a: selectedStarter.fitness, b: comparePlayer.fitness },
                    ...ATTR_LABELS.map((attr) => ({
                      label: attr.label,
                      a: selectedStarter.attributes?.[attr.key] ?? selectedStarter.ovr,
                      b: comparePlayer.attributes?.[attr.key] ?? comparePlayer.ovr,
                    })),
                  ].map((row) => {
                    const diff = row.b - row.a;
                    return (
                      <div key={row.label} className="grid grid-cols-3 items-center gap-2">
                        <span className="text-left text-zinc-200 font-semibold">{row.a}</span>
                        <span className="text-center text-[10px] text-zinc-500">{row.label}</span>
                        <span
                          className={`text-right font-semibold ${
                            diff > 0
                              ? 'text-emerald-300'
                              : diff < 0
                                ? 'text-rose-300'
                                : 'text-zinc-300'
                          }`}
                        >
                          {row.b}{' '}
                          <span className="text-[9px] opacity-80">
                            ({diff > 0 ? `+${diff}` : diff})
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => performSwap(selectedStarter.id, comparePlayer.id)}
                  className="w-full min-h-[36px] rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#050507] text-xs font-bold transition-colors cursor-pointer"
                >
                  Confirmar cambio ({comparePlayer.name.split(' ')[0]} entra por{' '}
                  {selectedStarter.name.split(' ')[0]})
                </button>
              </div>
            );
          })()}

          {/* Interactive Draggable Bench */}
          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#09090d]">
              <div>
                <h3 className="text-sm font-semibold text-white">Banca de Suplentes</h3>
                <p className="text-[10px] text-zinc-500">
                  {selectedStarter
                    ? `Ordenados por compatibilidad con ${selectedStarter.position}`
                    : 'Arrastra hacia la cancha o toca para cambiar'}
                </p>
              </div>
              <span className="text-xs font-mono text-zinc-400 tabular-nums px-2 py-0.5 rounded-full bg-white/[0.05]">
                {bench.length}
              </span>
            </div>

            <div className="divide-y divide-white/[0.06] max-h-[390px] overflow-y-auto">
              {sortedBench.length === 0 ? (
                <p className="p-5 text-xs text-zinc-500">Sin suplentes disponibles.</p>
              ) : (
                sortedBench.map((p) => {
                  const isSel = selectedId === p.id;
                  const isDragging = draggingId === p.id;
                  const isDropTarget = dragOverId === p.id && draggingId !== p.id;
                  const sameGroup =
                    Boolean(selectedStarter && selectedGroup) &&
                    positionToGroup(p.position) === selectedGroup;
                  const ovrDelta = selectedStarter ? p.ovr - selectedStarter.ovr : null;
                  const suspended = isPlayerSuspended(p);
                  const injured = p.injuredDaysRemaining > 0;
                  const isComparing = compareBenchId === p.id;

                  return (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, p.id)}
                      onDragOver={(e) => handleDragOver(e, p.id)}
                      onDragLeave={() => setDragOverId((curr) => (curr === p.id ? null : curr))}
                      onDrop={(e) => handleDropOn(e, p.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => handleSelectOrSwap(p.id)}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-grab active:cursor-grabbing ${
                        isDragging
                          ? 'opacity-40'
                          : isDropTarget
                            ? 'bg-emerald-500/20 ring-1 ring-inset ring-emerald-400'
                            : isSel
                              ? 'bg-[#707ef9]/25'
                              : sameGroup
                                ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/[0.12]'
                                : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <GripVertical className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                        <span
                          className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${getPositionGroupBadgeClass(p.position)}`}
                        >
                          {p.position.slice(0, 3).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-medium text-white truncate">
                              #{p.dorsal} {p.name}
                            </p>
                            {sameGroup && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 shrink-0">
                                Ideal
                              </span>
                            )}
                            {suspended && (
                              <ShieldAlert className="w-3 h-3 text-rose-400 shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="w-14 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.max(5, Math.min(100, p.fitness))}%`,
                                  backgroundColor: getFitnessRingColor(p.fitness),
                                }}
                              />
                            </div>
                            <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                              {p.fitness}%
                            </span>
                            {(() => {
                              const bf = computePlayerPlayStyleFit(p, activeStyle.id);
                              return (
                                <span
                                  className={`text-[10px] font-mono tabular-nums ${
                                    bf.tier === 'Ideal'
                                      ? 'text-emerald-400'
                                      : bf.tier === 'Compatible'
                                        ? 'text-[#c8ceff]'
                                        : bf.tier === 'Incomodo'
                                          ? 'text-rose-300'
                                          : 'text-zinc-500'
                                  }`}
                                >
                                  Estilo {bf.score}%
                                </span>
                              );
                            })()}
                            {injured && (
                              <span className="text-[10px] text-rose-300">
                                Lesión {p.injuredDaysRemaining}d
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="text-right mr-0.5">
                          <p className="text-xs font-mono font-bold text-[#c8ceff] tabular-nums leading-none">
                            {p.ovr}
                          </p>
                          {ovrDelta !== null && (
                            <p
                              className={`text-[10px] font-mono font-semibold tabular-nums mt-0.5 ${
                                ovrDelta > 0
                                  ? 'text-emerald-400'
                                  : ovrDelta < 0
                                    ? 'text-rose-400'
                                    : 'text-zinc-500'
                              }`}
                            >
                              {ovrDelta > 0 ? `+${ovrDelta}` : ovrDelta === 0 ? '=' : ovrDelta}
                            </p>
                          )}
                        </div>
                        {selectedStarter && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCompareBenchId((curr) => (curr === p.id ? null : p.id));
                              }}
                              title="Comparar titular vs suplente"
                              aria-label={`Comparar con ${p.name}`}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isComparing
                                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                                  : 'bg-white/[0.05] border-white/[0.1] text-zinc-300 hover:text-white'
                              }`}
                            >
                              <Scale className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                performSwap(selectedStarter.id, p.id);
                              }}
                              className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold border transition-colors cursor-pointer ${
                                sameGroup
                                  ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-100 hover:bg-emerald-500/35'
                                  : 'bg-white/[0.06] border-white/[0.12] text-zinc-200 hover:bg-white/[0.14]'
                              }`}
                            >
                              Cambiar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Captain & Set-Piece Takers */}
          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                <span>{isSoccer ? 'Capitanía y Balón Parado' : 'Capitanía y Ejecutor'}</span>
              </div>
              <span className="text-[10px] text-zinc-500">+moral en cancha</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                  Capitán
                </label>
                <select
                  value={activeCaptainId}
                  onChange={(e) =>
                    onUpdateTactics({ ...effectiveTactics, captainId: e.target.value })
                  }
                  className="w-full min-h-[34px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-[11px] text-white"
                >
                  {squad.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#111117]">
                      #{p.dorsal} {p.name} ({p.ovr})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                  {isSoccer ? 'Penales' : 'Tiros Libres / Clutch'}
                </label>
                <select
                  value={activePenaltyId}
                  onChange={(e) =>
                    onUpdateTactics({ ...effectiveTactics, penaltyTakerId: e.target.value })
                  }
                  className="w-full min-h-[34px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-[11px] text-white"
                >
                  {squad.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#111117]">
                      #{p.dorsal} {p.name} ({p.ovr})
                    </option>
                  ))}
                </select>
              </div>
              {isSoccer && (
                <>
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                      Tiros Libres
                    </label>
                    <select
                      value={activeFreeKickId}
                      onChange={(e) =>
                        onUpdateTactics({ ...effectiveTactics, freeKickTakerId: e.target.value })
                      }
                      className="w-full min-h-[34px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-[11px] text-white"
                    >
                      {squad.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#111117]">
                          #{p.dorsal} {p.name} ({p.ovr})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                      Córners
                    </label>
                    <select
                      value={activeCornerId}
                      onChange={(e) =>
                        onUpdateTactics({ ...effectiveTactics, cornerTakerId: e.target.value })
                      }
                      className="w-full min-h-[34px] rounded-lg bg-[#111117] border border-white/[0.1] px-2.5 text-[11px] text-white"
                    >
                      {squad.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#111117]">
                          #{p.dorsal} {p.name} ({p.ovr})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
