import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BookmarkCheck,
  Compass,
  Crown,
  Link2,
  Save,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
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
  getCategoryDisplayLabel,
  getDefaultInstructionForPosition,
  getInstructionCategoryForPosition,
  getSuggestedInstructionsForPosition,
  PLAYER_INSTRUCTIONS_BY_SPORT,
  resolvePlayerInstruction,
} from '../../domain/dtCareer/tacticsCatalog';

interface DtTacticsTabProps {
  state: DtCareerState;
  onUpdateTactics: (nextTactics: DtTactics) => void;
}

export function DtTacticsTab({ state, onUpdateTactics }: DtTacticsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [presetSavedNotice, setPresetSavedNotice] = useState<string | null>(null);
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;

  const squad = state.players.filter((p) => p.teamId === userClub.id);
  const playerMap = new Map(squad.map((p) => [p.id, p]));

  // Always auto-fill any vacated starter slot (e.g. from a transfer/loan/release) with the best replacement
  const effectiveTactics = reconcileClubLineup(
    userClub.tactics,
    squad,
    state.disciplineGroup
  );

  const starters = effectiveTactics.starterIds
    .map((id) => playerMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const bench = squad.filter((p) => !effectiveTactics.starterIds.includes(p.id));

  const formations = getSportFormations(meta.sportType);
  const pitchCoords = getTacticalPitchLayout(
    meta.sportType,
    effectiveTactics.formation,
    starters.length
  );
  const chemistry = computeLineupChemistry(userClub, starters);
  const starterCoordById = new Map(
    starters.map((p, idx) => [p.id, pitchCoords[idx] ?? { x: 50, y: 50 }])
  );

  const allSportInstructions = PLAYER_INSTRUCTIONS_BY_SPORT[meta.sportType] ?? [];

  const getInstructionFor = (playerId: string, position: string, idx: number) => {
    const slotRoleGroup = pitchCoords[idx]?.roleGroup;
    const saved = effectiveTactics.specialTasks.find((t) => t.playerId === playerId);
    const raw =
      saved?.instruction ??
      saved?.task ??
      getDefaultInstructionForPosition(meta.sportType, position, idx, slotRoleGroup);
    return resolvePlayerInstruction(meta.sportType, raw, position, slotRoleGroup, idx);
  };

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

  const handleInstructionChange = (playerId: string, instructionId: string) => {
    const idx = starters.findIndex((p) => p.id === playerId);
    const p = idx >= 0 ? starters[idx] : playerMap.get(playerId);
    const slotRoleGroup = idx >= 0 ? pitchCoords[idx]?.roleGroup : undefined;
    const resolved = resolvePlayerInstruction(
      meta.sportType,
      instructionId,
      p?.position,
      slotRoleGroup,
      idx
    );
    const filtered = effectiveTactics.specialTasks.filter((t) => t.playerId !== playerId);
    onUpdateTactics({
      ...effectiveTactics,
      specialTasks: [...filtered, { playerId, instruction: resolved.id }],
    });
  };

  const injuredStarters = starters.filter((p) => p.injuredDaysRemaining > 0);

  const handleAutoBestLineup = () => {
    const rebuilt = reconcileClubLineup(
      { ...effectiveTactics, starterIds: [], benchIds: [] },
      squad,
      state.disciplineGroup
    );
    onUpdateTactics(rebuilt);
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

    const sIds = [...effectiveTactics.starterIds];
    const bIds = bench.map((p) => p.id);
    const idxAStart = sIds.indexOf(selectedId);
    const idxBStart = sIds.indexOf(clickedId);

    if (idxAStart >= 0 && idxBStart >= 0) {
      [sIds[idxAStart], sIds[idxBStart]] = [sIds[idxBStart], sIds[idxAStart]];
    } else if (idxAStart >= 0 && bIds.includes(clickedId)) {
      sIds[idxAStart] = clickedId;
    } else if (idxBStart >= 0 && bIds.includes(selectedId)) {
      sIds[idxBStart] = selectedId;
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
  };

  const selectedStarterIdx = selectedId ? starters.findIndex((p) => p.id === selectedId) : -1;
  const selectedStarter = selectedStarterIdx >= 0 ? starters[selectedStarterIdx] : null;
  const selectedSlot = selectedStarterIdx >= 0 ? pitchCoords[selectedStarterIdx] : undefined;
  const selectedCategory = selectedStarter
    ? getInstructionCategoryForPosition(
        meta.sportType,
        selectedStarter.position,
        selectedSlot?.roleGroup,
        selectedStarterIdx
      )
    : null;
  const selectedSuggested = selectedStarter
    ? getSuggestedInstructionsForPosition(
        meta.sportType,
        selectedStarter.position,
        selectedSlot?.roleGroup,
        selectedStarterIdx
      )
    : [];
  const selectedCurrentInst = selectedStarter
    ? getInstructionFor(selectedStarter.id, selectedStarter.position, selectedStarterIdx)
    : null;

  const pitchBg =
    meta.sportType === 'futbol7'
      ? '#0f3f2a'
      : meta.sportType === 'voleibol'
        ? '#1a2b44'
        : '#3d2817';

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

  return (
    <div className="space-y-5">
      {/* Quick Tactical Plans (3 Presets) */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff] mr-1">
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>Planes Rápidos (1 clic en vivo)</span>
          </span>
          {presets.map((pr) => {
            const isActive = pr.id === activePresetId;
            return (
              <button
                key={pr.id}
                type="button"
                onClick={() => handleApplyPreset(pr)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                }`}
              >
                {pr.name}{' '}
                <span className="text-[10px] font-mono opacity-75">
                  ({pr.formation} · {pr.mentality.slice(0, 3)})
                </span>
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
            className="min-h-[36px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>Guardar en Plan activo</span>
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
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
              className="min-h-[40px] rounded-xl bg-[#111117] border border-white/[0.1] px-3.5 text-xs font-medium text-white"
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
            <div className="flex items-center gap-1.5">
              {(['Defensiva', 'Equilibrada', 'Ofensiva'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateTactics({ ...effectiveTactics, mentality: m })}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    effectiveTactics.mentality === m
                      ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleAutoBestLineup}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Mejor {meta.startersCount} titular</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Natural
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> Adaptable
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Fuera de puesto
          </span>
          <span className="hidden sm:inline text-zinc-600">|</span>
          <span className="flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>
              {selectedId
                ? 'Toca otro jugador para permutar'
                : 'Toca un titular para permutar o ajustar rol'}
            </span>
          </span>
        </div>
      </div>

      {injuredStarters.length > 0 && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-200">
          <span>
            Tienes {injuredStarters.length} titular(es) con lesión activa (
            {injuredStarters.map((p) => `${p.name} · ${p.injuredDaysRemaining}d`).join(', ')}).
          </span>
          <button
            type="button"
            onClick={handleAutoBestLineup}
            className="min-h-[34px] px-3 rounded-full bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/40 text-white text-xs font-medium cursor-pointer"
          >
            Reemplazar con sanos
          </button>
        </div>
      )}

      {/* Lineup Chemistry & Duos Bar */}
      <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#707ef9]/15 border border-[#707ef9]/40 flex flex-col items-center justify-center shrink-0">
            <span className="text-sm font-mono font-bold text-white leading-none tabular-nums">
              {chemistry.score}
            </span>
            <span className="text-[8px] font-mono uppercase text-[#a5b0ff] mt-0.5">QUÍM</span>
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#a5b0ff]" />
                <span>Química Titular y Duplas</span>
              </span>
              <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                +{chemistry.ovrBonus.toFixed(1)} OVR efectivo · +{(chemistry.passBonus * 100).toFixed(1)}% precisión pase
              </span>
            </div>
            <div className="w-48 sm:w-64 h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className={`h-full transition-all ${
                  chemistry.score >= 78
                    ? 'bg-emerald-400'
                    : chemistry.score >= 58
                      ? 'bg-[#707ef9]'
                      : 'bg-amber-400'
                }`}
                style={{ width: `${chemistry.score}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {chemistry.topLinks.length === 0 ? (
            <span className="text-[11px] text-zinc-500">
              Alinea titulares repetidos o seleccionados UFRO para forjar duplas en cancha.
            </span>
          ) : (
            chemistry.topLinks.map((lnk) => (
              <span
                key={`${lnk.playerAId}-${lnk.playerBId}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] border ${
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
            ))
          )}
        </div>
      </div>

      {/* Pitch + Bench + Custom Instructions Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Interactive 2D Pitch / Court */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-4 sm:p-6">
          <div
            className="relative w-full aspect-[4/5] sm:aspect-[5/4] rounded-xl overflow-hidden border border-white/[0.12]"
            style={{ backgroundColor: pitchBg }}
          >
            {/* Sport Lines SVG */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
            >
              <rect
                x="4"
                y="4"
                width="92"
                height="92"
                fill="none"
                stroke="#ffffff"
                strokeWidth="0.7"
              />
              <line x1="4" y1="50" x2="96" y2="50" stroke="#ffffff" strokeWidth="0.6" />
              {meta.sportType === 'futbol7' && (
                <>
                  <circle cx="50" cy="50" r="10" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                  <rect x="26" y="4" width="48" height="14" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                  <rect x="26" y="82" width="48" height="14" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                </>
              )}
              {(meta.sportType === 'basquetbol' || meta.sportType === 'basquetbol3x3') && (
                <>
                  <circle cx="50" cy="50" r="9" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                  <rect x="34" y="4" width="32" height="18" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                  <rect x="34" y="78" width="32" height="18" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                </>
              )}
              {meta.sportType === 'voleibol' && (
                <>
                  <line x1="4" y1="34" x2="96" y2="34" stroke="#ffffff" strokeWidth="0.5" strokeDasharray="2 2" />
                  <line x1="4" y1="66" x2="96" y2="66" stroke="#ffffff" strokeWidth="0.5" strokeDasharray="2 2" />
                </>
              )}
            </svg>

            {/* Chemistry Duo Links SVG Overlay */}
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
                      strokeWidth={lnk.sameUfro ? '0.9' : '0.75'}
                      strokeDasharray={lnk.sameUfro ? undefined : '2.2 1.6'}
                    />
                  );
                })}
              </svg>
            )}

            {/* Starter Tokens */}
            {starters.map((p, idx) => {
              const coord = pitchCoords[idx] ?? {
                x: 50,
                y: 50,
                label: p.position,
                roleGroup: 'MID' as const,
              };
              const isSelected = selectedId === p.id;
              const inst = getInstructionFor(p.id, p.position, idx);
              const affinity = getPositionAffinity(
                meta.sportType,
                p.position,
                coord.roleGroup,
                idx
              );
              const form = getPlayerFormInfo(p);
              const isCaptain = activeCaptainId === p.id;
              const affinityDotClass =
                affinity.level === 'NATURAL'
                  ? 'bg-emerald-400 border-emerald-950'
                  : affinity.level === 'ADAPTABLE'
                    ? 'bg-amber-400 border-amber-950'
                    : 'bg-rose-500 border-rose-950';
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectOrSwap(p.id)}
                  style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
                  title={`${p.name} (${p.position}) · Afinidad: ${affinity.label} · ${form.label}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 group cursor-pointer"
                >
                  <div className="relative">
                    <div
                      style={{
                        backgroundColor: isSelected ? '#ffffff' : state.settings.primaryColor,
                        color: isSelected ? '#050507' : '#ffffff',
                      }}
                      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 flex flex-col items-center justify-center shadow-md transition-transform ${
                        isSelected
                          ? 'border-[#c8ceff] scale-110 ring-2 ring-[#707ef9]'
                          : 'border-white/85 group-hover:scale-105'
                      }`}
                    >
                      <span className="text-xs font-mono font-bold leading-none tabular-nums">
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
                    {/* Position Affinity Dot */}
                    <span
                      className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${affinityDotClass}`}
                      aria-label={`Afinidad ${affinity.label}`}
                    />
                    {/* Captain Armband */}
                    {isCaptain && (
                      <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-amber-400 text-[#050507] text-[9px] font-mono font-bold flex items-center justify-center shadow">
                        C
                      </span>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded bg-black/80 text-[10px] font-semibold text-white max-w-[114px] truncate">
                    {p.name.split(' ')[0]} · {coord.label ?? p.position}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#707ef9]/35 border border-[#707ef9]/60 text-[9px] font-bold text-[#dbe0ff] max-w-[114px] truncate">
                    {inst.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Captain & Set-Piece Takers Card */}
          <div className="mt-4 rounded-xl bg-[#111117] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {meta.sportType === 'futbol7'
                    ? 'Capitanía y Balón Parado'
                    : 'Capitanía y Ejecutor Decisivo'}
                </span>
              </div>
              <span className="text-[10px] text-zinc-500">
                El capitán aporta +moral y liderazgo en cancha
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                  Capitán del equipo
                </label>
                <select
                  value={activeCaptainId}
                  onChange={(e) =>
                    onUpdateTactics({ ...effectiveTactics, captainId: e.target.value })
                  }
                  className="w-full min-h-[36px] rounded-lg bg-[#09090d] border border-white/[0.1] px-2.5 text-xs text-white"
                >
                  {squad.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#09090d]">
                      #{p.dorsal} {p.name} ({p.position} · {p.ovr})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                  {meta.sportType === 'futbol7' ? 'Pateador de Penales' : 'Lanzador de Tiros Libres / Clutch'}
                </label>
                <select
                  value={activePenaltyId}
                  onChange={(e) =>
                    onUpdateTactics({ ...effectiveTactics, penaltyTakerId: e.target.value })
                  }
                  className="w-full min-h-[36px] rounded-lg bg-[#09090d] border border-white/[0.1] px-2.5 text-xs text-white"
                >
                  {squad.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#09090d]">
                      #{p.dorsal} {p.name} ({p.position} · {p.ovr})
                    </option>
                  ))}
                </select>
              </div>
              {meta.sportType === 'futbol7' && (
                <>
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                      Ejecutor de Tiros Libres
                    </label>
                    <select
                      value={activeFreeKickId}
                      onChange={(e) =>
                        onUpdateTactics({ ...effectiveTactics, freeKickTakerId: e.target.value })
                      }
                      className="w-full min-h-[36px] rounded-lg bg-[#09090d] border border-white/[0.1] px-2.5 text-xs text-white"
                    >
                      {squad.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#09090d]">
                          #{p.dorsal} {p.name} ({p.position} · {p.ovr})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.08em] text-zinc-500 mb-1">
                      Ejecutor de Córners
                    </label>
                    <select
                      value={activeCornerId}
                      onChange={(e) =>
                        onUpdateTactics({ ...effectiveTactics, cornerTakerId: e.target.value })
                      }
                      className="w-full min-h-[36px] rounded-lg bg-[#09090d] border border-white/[0.1] px-2.5 text-xs text-white"
                    >
                      {squad.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#09090d]">
                          #{p.dorsal} {p.name} ({p.position} · {p.ovr})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Selected Starter Instruction Detail + Bench + All Starter Instructions */}
        <div className="lg:col-span-5 space-y-4">
          {selectedStarter && selectedCurrentInst && (() => {
            const selAffinity = getPositionAffinity(
              meta.sportType,
              selectedStarter.position,
              selectedSlot?.roleGroup,
              selectedStarterIdx
            );
            const selForm = getPlayerFormInfo(selectedStarter);
            return (
            <div className="rounded-2xl bg-[#111321] border border-[#707ef9]/45 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Compass className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      #{selectedStarter.dorsal} {selectedStarter.name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Zona {selectedSlot?.label ?? selectedStarter.position} · OVR {selectedStarter.ovr} · Físico {selectedStarter.fitness}%
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="text-[11px] text-zinc-400 hover:text-white px-2 py-1 rounded bg-white/5 cursor-pointer"
                >
                  Listo
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
                    selAffinity.level === 'NATURAL'
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                      : selAffinity.level === 'ADAPTABLE'
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                        : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  }`}
                >
                  <Target className="w-3 h-3" />
                  <span>
                    {selAffinity.label} ({Math.round(selAffinity.multiplier * 100)}%)
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
                    selForm.state === 'EN_RACHA'
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                      : selForm.state === 'BAJO'
                        ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                        : 'bg-white/[0.05] border-white/[0.1] text-zinc-300'
                  }`}
                >
                  {selForm.label}
                </span>
                {selectedStarter.isSeleccionadoUfro && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-200 font-mono text-[10px]">
                    Sel. UFRO
                  </span>
                )}
              </div>

              {selectedCategory && (
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.1em] text-[#a5b0ff] px-0.5">
                  <span>
                    Roles de {getCategoryDisplayLabel(meta.sportType, selectedCategory)}
                  </span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {selectedSuggested.length} opciones
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-1.5 max-h-[300px] overflow-y-auto pr-1">
                {selectedSuggested.map((opt) => {
                  const active = selectedCurrentInst.id === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleInstructionChange(selectedStarter.id, opt.id)}
                      className={`text-left rounded-xl px-3 py-2 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                          : 'bg-[#0c0c12] border-white/[0.08] text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
            );
          })()}

          {/* Bench */}
          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-medium text-white">Banca de Suplentes</h3>
              <span className="text-xs font-mono text-zinc-500 tabular-nums">
                {bench.length} jugadores
              </span>
            </div>
            <div className="divide-y divide-white/[0.06] max-h-[240px] overflow-y-auto">
              {bench.length === 0 ? (
                <p className="p-5 text-xs text-zinc-500">Sin suplentes disponibles.</p>
              ) : (
                bench.map((p) => {
                  const isSel = selectedId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectOrSwap(p.id)}
                      className={`w-full px-5 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSel ? 'bg-[#707ef9]/25' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-xs font-mono text-zinc-400 tabular-nums">
                          #{p.dorsal}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-medium text-white truncate">{p.name}</p>
                            {p.isSeleccionadoUfro && (
                              <span className="text-[9px] font-mono text-sky-300 shrink-0">UFRO</span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500">
                            {p.position} · Físico {p.fitness}%
                            {p.injuredDaysRemaining > 0 ? ` · Lesión ${p.injuredDaysRemaining}d` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-[#c8ceff] tabular-nums">
                        {p.ovr}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* All Starters Custom Instructions Matrix */}
          <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
                <span>Instrucciones Personalizadas (Titulares)</span>
              </div>
              <span className="text-[10px] text-zinc-500">Impacto directo en cancha</span>
            </div>
            <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
              {starters.map((p, idx) => {
                const coord = pitchCoords[idx];
                const slotRoleGroup = coord?.roleGroup;
                const current = getInstructionFor(p.id, p.position, idx);
                const category = getInstructionCategoryForPosition(
                  meta.sportType,
                  p.position,
                  slotRoleGroup,
                  idx
                );
                const suggested = getSuggestedInstructionsForPosition(
                  meta.sportType,
                  p.position,
                  slotRoleGroup,
                  idx
                );
                const others =
                  meta.sportType === 'futbol7'
                    ? []
                    : allSportInstructions.filter(
                        (opt) => !suggested.some((s) => s.id === opt.id)
                      );
                return (
                  <div
                    key={p.id}
                    className="rounded-xl bg-[#111117] border border-white/[0.06] p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-zinc-200 font-medium truncate max-w-[140px]">
                        <span className="text-[#a5b0ff] font-mono mr-1">
                          {coord?.label ?? p.position}
                        </span>
                        #{p.dorsal} {p.name.split(' ')[0]}
                      </span>
                      <select
                        value={current.id}
                        onChange={(e) => handleInstructionChange(p.id, e.target.value)}
                        className="rounded-lg bg-[#09090d] border border-white/[0.12] px-2.5 py-1.5 text-[11px] text-white max-w-[195px]"
                      >
                        <optgroup
                          label={`${getCategoryDisplayLabel(meta.sportType, category)} (${suggested.length})`}
                          className="bg-[#09090d]"
                        >
                          {suggested.map((opt) => (
                            <option key={opt.id} value={opt.id} className="bg-[#09090d]">
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                        {others.length > 0 && (
                          <optgroup label="Otras instrucciones" className="bg-[#09090d]">
                            {others.map((opt) => (
                              <option key={opt.id} value={opt.id} className="bg-[#09090d]">
                                {opt.label}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-snug">{current.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
