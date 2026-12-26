import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Download,
  Save,
  Sparkles,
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
  reconcileClubLineup,
} from '../../domain/dtCareer/clubValuation';
import { computeLineupChemistry } from '../../domain/dtCareer/careerExtras';
import {
  computeTacticalFamiliarity,
  getStaffStars,
  isPlayerSuspended,
} from '../../domain/dtCareer/fc27Features';
import {
  decodeTacticalCode,
  encodeTacticalCode,
  getBuildUpStyleMeta,
  getDefaultFocusForSlot,
  getDefensiveApproachMeta,
  getFormationMeta,
  getFormationSlotsForPhase,
  PLAYER_FOCUS_OPTIONS,
  resolvePlayerInstruction,
} from '../../domain/dtCareer/tacticsCatalog';
import {
  computeTeamPlayStyleFit,
  getPlayStyleMeta,
} from '../../domain/dtCareer/playStyles';
import { ClubStars } from './ClubStars';
import { DtFc27TacticsPanel } from './fc27/DtFc27TacticsPanel';
import { DtUnifiedTacticsBoard } from './DtUnifiedTacticsBoard';

interface DtTacticsTabProps {
  state: DtCareerState;
  onUpdateTactics: (nextTactics: DtTactics) => void;
  onAssignRole?: (playerId: string, role: DtFcIqRole) => void;
  onBatchAssignRoles?: (assignments: Array<{ playerId: string; role: DtFcIqRole }>) => void;
}

type TacticsModeTab = 'equipo' | 'roles';

export function DtTacticsTab({
  state,
  onUpdateTactics,
  onAssignRole,
  onBatchAssignRoles,
}: DtTacticsTabProps) {
  const [modeTab, setModeTab] = useState<TacticsModeTab>('equipo');
  const [showExtras, setShowExtras] = useState(false);
  const [presetSavedNotice, setPresetSavedNotice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showImportCode, setShowImportCode] = useState(false);
  const [importCodeInput, setImportCodeInput] = useState('');
  const [codeFeedback, setCodeFeedback] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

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

  const formationMeta = getFormationMeta(effectiveTactics.formation);
  const buildUpMeta = getBuildUpStyleMeta(effectiveTactics.buildUpStyle ?? formationMeta.defaultBuildUp);
  const defenseMeta = getDefensiveApproachMeta(
    effectiveTactics.defensiveApproach ?? formationMeta.defaultDefense
  );
  const activeStyle = getPlayStyleMeta(effectiveTactics.playStyleId);
  const teamStyleFit = computeTeamPlayStyleFit(starters, activeStyle.id);
  const chemistry = computeLineupChemistry(userClub, starters);
  const assistantStars = getStaffStars(state, 'ASISTENTE');
  const familiarity = computeTacticalFamiliarity(userClub, starters, assistantStars);

  const balancedSlots = getFormationSlotsForPhase(
    meta.sportType,
    effectiveTactics.formation,
    'balanced'
  );
  const injuredStarters = starters.filter((p) => p.injuredDaysRemaining > 0);
  const suspendedStarters = starters.filter((p) => isPlayerSuspended(p));
  const tacticalCode = encodeTacticalCode(userClub.sigla, effectiveTactics);

  const instructionsByPlayer: Record<string, string> = {};
  for (const t of effectiveTactics.specialTasks ?? []) {
    if (t.instruction || t.task) {
      instructionsByPlayer[t.playerId] = (t.instruction ?? t.task) as string;
    }
  }

  const reconcileSpecialTasks = (
    nextStarterIds: string[],
    nextFormation: string,
    existingTasks: DtTactics['specialTasks']
  ): DtTactics['specialTasks'] => {
    const nextSlots = getFormationSlotsForPhase(meta.sportType, nextFormation, 'balanced');
    const existingMap = new Map(existingTasks.map((t) => [t.playerId, t.instruction ?? t.task]));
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
  };

  const handleSelectPreset = (preset: DtTacticalPreset) => {
    onUpdateTactics({
      ...effectiveTactics,
      activePresetId: preset.id,
      formation: preset.formation,
      mentality: preset.mentality,
      buildUpStyle: preset.buildUpStyle ?? buildUpMeta.id,
      defensiveApproach: preset.defensiveApproach ?? defenseMeta.id,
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

  const handleSelectBuildUp = (buildUpStyle: DtBuildUpStyleId) => {
    onUpdateTactics({ ...effectiveTactics, buildUpStyle });
  };

  const handleSelectDefense = (defensiveApproach: DtDefensiveApproachId) => {
    onUpdateTactics({ ...effectiveTactics, defensiveApproach });
  };

  const handleSelectMentality = (mentality: DtTactics['mentality']) => {
    onUpdateTactics({ ...effectiveTactics, mentality });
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

  const handleSwapStarters = (playerAId: string, playerBId: string) => {
    const sIds = [...effectiveTactics.starterIds];
    const idxA = sIds.indexOf(playerAId);
    const idxB = sIds.indexOf(playerBId);
    if (idxA < 0 || idxB < 0 || idxA === idxB) return;
    [sIds[idxA], sIds[idxB]] = [sIds[idxB], sIds[idxA]];
    const nextBench = squad.filter((p) => !sIds.includes(p.id)).map((p) => p.id);
    onUpdateTactics({
      ...effectiveTactics,
      starterIds: sIds,
      benchIds: nextBench,
      specialTasks: reconcileSpecialTasks(sIds, effectiveTactics.formation, effectiveTactics.specialTasks),
    });
  };

  const handleSubPlayer = (starterId: string, benchPlayer: DtPlayer) => {
    const sIds = [...effectiveTactics.starterIds];
    const idx = sIds.indexOf(starterId);
    if (idx < 0) return;
    sIds[idx] = benchPlayer.id;
    const nextBench = squad.filter((p) => !sIds.includes(p.id)).map((p) => p.id);
    onUpdateTactics({
      ...effectiveTactics,
      starterIds: sIds,
      benchIds: nextBench,
      specialTasks: reconcileSpecialTasks(sIds, effectiveTactics.formation, effectiveTactics.specialTasks),
    });
  };

  const handleBatchSubPlayers = (swaps: Array<{ starterId: string; benchPlayer: DtPlayer }>) => {
    if (swaps.length === 0) return;
    const sIds = [...effectiveTactics.starterIds];
    for (const sw of swaps) {
      const idx = sIds.indexOf(sw.starterId);
      if (idx >= 0 && !sIds.includes(sw.benchPlayer.id)) {
        sIds[idx] = sw.benchPlayer.id;
      }
    }
    const nextBench = squad.filter((p) => !sIds.includes(p.id)).map((p) => p.id);
    onUpdateTactics({
      ...effectiveTactics,
      starterIds: sIds,
      benchIds: nextBench,
      specialTasks: reconcileSpecialTasks(sIds, effectiveTactics.formation, effectiveTactics.specialTasks),
    });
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
    setPresetSavedNotice(`Guardado en ${activePreset?.name ?? 'preajuste activo'}.`);
    window.setTimeout(() => setPresetSavedNotice(null), 2400);
  };

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-white/[0.08] pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white uppercase">
              {userClub.sigla} · {activePreset?.name ?? 'Predeterminada'}
            </h2>
            <div className="flex items-center gap-4 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setModeTab('equipo')}
                className={`relative pb-1 font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  modeTab === 'equipo' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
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
                className={`relative pb-1 font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  modeTab === 'roles' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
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
            <span className="font-mono text-zinc-300">{tacticalCode}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(tacticalCode).catch(() => {});
                setCopiedCode(true);
                setCodeFeedback({ text: 'Código copiado al portapapeles.' });
                window.setTimeout(() => {
                  setCopiedCode(false);
                  setCodeFeedback(null);
                }, 2200);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[10px] font-medium text-zinc-200 cursor-pointer transition-colors"
              title="Copiar código táctico"
            >
              {copiedCode ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-zinc-400" />
              )}
              <span>{copiedCode ? 'Copiado' : 'Copiar'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowImportCode((v) => !v);
                setCodeFeedback(null);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#707ef9]/15 hover:bg-[#707ef9]/25 border border-[#707ef9]/35 text-[10px] font-medium text-[#c8ceff] cursor-pointer transition-colors"
            >
              <Download className="w-3 h-3" />
              <span>Importar</span>
            </button>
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
          {showImportCode && (
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={importCodeInput}
                onChange={(e) => setImportCodeInput(e.target.value)}
                placeholder="Pega código NFC1-..."
                aria-label="Código táctico a importar"
                className="min-h-[34px] w-full sm:w-72 rounded-lg bg-[#08080c] border border-white/[0.12] px-3 font-mono text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#707ef9]"
              />
              <button
                type="button"
                onClick={() => {
                  const res = decodeTacticalCode(importCodeInput, meta.formations);
                  if (!res.ok) {
                    setCodeFeedback({ text: res.error, isError: true });
                    return;
                  }
                  onUpdateTactics({
                    ...effectiveTactics,
                    formation: res.data.formation,
                    buildUpStyle: res.data.buildUpStyle,
                    defensiveApproach: res.data.defensiveApproach,
                    mentality: res.data.mentality,
                    ...(res.data.playStyleId
                      ? { playStyleId: res.data.playStyleId as DtTactics['playStyleId'] }
                      : {}),
                  });
                  setImportCodeInput('');
                  setShowImportCode(false);
                  setCodeFeedback({
                    text: `Táctica importada: ${res.data.formation} · ${res.data.mentality}.`,
                  });
                  window.setTimeout(() => setCodeFeedback(null), 3200);
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#707ef9] hover:bg-[#5e6cf0] text-xs font-semibold text-white cursor-pointer"
              >
                Aplicar código
              </button>
            </div>
          )}
          {codeFeedback && (
            <p
              className={`text-[11px] ${
                codeFeedback.isError ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {codeFeedback.text}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleAutoBestLineup}
          className="min-h-[36px] self-start lg:self-auto px-3.5 rounded-lg bg-[#111117] hover:bg-white/[0.08] border border-white/[0.12] text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
          <span>Mejor {meta.startersCount}</span>
        </button>
      </div>

      {(injuredStarters.length > 0 || suspendedStarters.length > 0) && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-4 py-2 flex flex-wrap items-center gap-2 text-xs text-amber-200">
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
        <DtUnifiedTacticsBoard
          mode="prematch"
          sportType={meta.sportType}
          formation={effectiveTactics.formation}
          buildUpStyle={buildUpMeta.id}
          defensiveApproach={defenseMeta.id}
          mentality={effectiveTactics.mentality}
          starters={starters}
          bench={bench}
          captainId={effectiveTactics.captainId}
          playerFocusByPlayerId={effectiveTactics.playerFocusByPlayerId}
          instructionsByPlayer={instructionsByPlayer}
          onChangeFormation={handleSelectFormation}
          onChangeBuildUpStyle={handleSelectBuildUp}
          onChangeDefensiveApproach={handleSelectDefense}
          onChangeMentality={handleSelectMentality}
          onSwapStarters={handleSwapStarters}
          onSubPlayer={handleSubPlayer}
          onBatchSubPlayers={handleBatchSubPlayers}
          onChangeRole={onAssignRole}
          onChangeFocus={handleSetPlayerFocus}
          onChangeInstruction={handleSetPlayerInstruction}
          leftFooter={
            <div className="space-y-2 pt-0.5">
              {/* Compact Preset & Set Pieces Toggle */}
              <div className="rounded-xl bg-[#0c0c12] border border-white/[0.08] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowExtras((v) => !v)}
                  className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                >
                  <span>Preajuste y balón parado</span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 transition-transform ${
                      showExtras ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {showExtras && (
                  <div className="px-3 pb-3 space-y-2.5 border-t border-white/[0.06] pt-2.5">
                    {/* Preset stepper */}
                    <div className="flex items-center justify-between gap-1 bg-[#08080c] border border-white/[0.08] rounded-lg px-1 py-1">
                      <button
                        type="button"
                        aria-label="Preajuste anterior"
                        onClick={() => cyclePreset(-1)}
                        className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-medium text-white truncate">
                        {activePreset?.name ?? 'Estándar'}
                      </span>
                      <button
                        type="button"
                        aria-label="Preajuste siguiente"
                        onClick={() => cyclePreset(1)}
                        className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Captain selector */}
                    <label className="block space-y-1 text-[10px] text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Crown className="w-3 h-3 text-amber-300" />
                        Capitán
                      </span>
                      <select
                        value={effectiveTactics.captainId ?? ''}
                        onChange={(e) =>
                          onUpdateTactics({
                            ...effectiveTactics,
                            captainId: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#08080c] border border-white/[0.1] text-xs text-white"
                      >
                        {starters.map((p) => (
                          <option key={p.id} value={p.id}>
                            #{p.dorsal} {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>

              {/* Save preset button */}
              <button
                type="button"
                onClick={handleSavePresetChanges}
                className="w-full min-h-[38px] rounded-xl bg-[#707ef9] hover:bg-[#5e6cf0] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar cambios</span>
              </button>
              {presetSavedNotice && (
                <p className="text-[11px] text-emerald-400 text-center">{presetSavedNotice}</p>
              )}
            </div>
          }
        />
      ) : (
        <div className="space-y-5">
          {onAssignRole && (
            <DtFc27TacticsPanel
              state={state}
              onAssignRole={onAssignRole}
              onBatchAssignRoles={onBatchAssignRoles}
            />
          )}

          <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] p-4 space-y-3">
            <div>
              <h3 className="text-sm font-medium text-white">Enfoque táctico por titular</h3>
              <p className="text-xs text-zinc-400">
                Ajusta el comportamiento individual en ataque y defensa (Equilibrado, Ofensivo, Defensivo, Apoyo o Movimiento libre).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {starters.map((p, idx) => {
                const slot = balancedSlots[idx];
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
                        #{p.dorsal} {p.name}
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
