import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  Save,
  Sparkles,
  Trophy,
  Unlock,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  buildPickEmBracketSpecs,
  PICKEM_SCORING_RULES,
  resolvePickEmSlotContender,
  scorePickEmEntry,
} from '../domain/pickemEngine';
import { isAdminOrModerator } from '../domain/rbacEngine';
import {
  fetchPickEmEntries,
  savePickEmEntry,
  setPickEmLockState,
} from '../services/repositories/tournamentFeaturesRepository';
import type {
  AppUserProfile,
  DisciplineFormatConfig,
  DisciplineId,
  Match,
  PickEmEntry,
  Team,
} from '../types/tournament';
import { TeamCrest } from './TeamCrest';

interface PickEmPanelProps {
  temporada: string;
  disciplineId: DisciplineId;
  config: DisciplineFormatConfig;
  teams: Team[];
  matches: Match[];
  currentUser: AppUserProfile | null;
  onOpenAuth: () => void;
}

export function PickEmPanel({
  temporada,
  disciplineId,
  config,
  teams,
  matches,
  currentUser,
  onOpenAuth,
}: PickEmPanelProps) {
  const meta = DISCIPLINE_MAP[disciplineId];
  const isOfficial = isAdminOrModerator(currentUser);
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const groups = useMemo(
    () => Array.from(new Set(teams.map((t) => t.groupName))).sort(),
    [teams]
  );

  const [entries, setEntries] = useState<PickEmEntry[]>([]);
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingLock, setTogglingLock] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeView, setActiveView] = useState<'picks' | 'ranking'>('picks');

  // Local draft of user's predictions
  const [groupRankings, setGroupRankings] = useState<Record<string, string[]>>({});
  const [playoffWinners, setPlayoffWinners] = useState<Record<string, string>>({});

  // Initialize default group rankings whenever discipline teams change
  const defaultGroupRankings = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const g of groups) {
      map[g] = teams
        .filter((t) => t.groupName === g)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        .map((t) => t.id);
    }
    return map;
  }, [groups, teams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFeedback(null);
    fetchPickEmEntries({ temporada, disciplineId })
      .then((res) => {
        if (!active) return;
        setEntries(res.entries);
        setLocked(res.locked);
        const mine = currentUser
          ? res.entries.find((e) => e.userUid === currentUser.uid)
          : undefined;
        if (mine) {
          // Ensure every current group has a complete team list
          const mergedGroups: Record<string, string[]> = { ...defaultGroupRankings };
          for (const g of groups) {
            const validIds = new Set(defaultGroupRankings[g] ?? []);
            const savedList = (mine.groupRankings[g] ?? []).filter((id) => validIds.has(id));
            const missing = (defaultGroupRankings[g] ?? []).filter((id) => !savedList.includes(id));
            mergedGroups[g] = [...savedList, ...missing];
          }
          setGroupRankings(mergedGroups);
          setPlayoffWinners(mine.playoffWinners ?? {});
        } else {
          setGroupRankings(defaultGroupRankings);
          setPlayoffWinners({});
        }
      })
      .catch((err) => {
        if (!active) return;
        setGroupRankings(defaultGroupRankings);
        setPlayoffWinners({});
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Error cargando Pick’Em.',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [temporada, disciplineId, currentUser?.uid, defaultGroupRankings, groups]);

  const bracketSpecs = useMemo(
    () =>
      buildPickEmBracketSpecs({
        groups,
        clasificadosPorGrupo: config.clasificadosPorGrupo,
        formatoPlayoff: config.formatoPlayoff,
      }),
    [groups, config.clasificadosPorGrupo, config.formatoPlayoff]
  );

  const roundsGrouped = useMemo(() => {
    const order: Array<'Octavos' | 'Cuartos' | 'Semifinal' | 'Final'> = [
      'Octavos',
      'Cuartos',
      'Semifinal',
      'Final',
    ];
    return order
      .map((r) => ({
        round: r,
        slots: bracketSpecs.filter((s) => s.round === r),
      }))
      .filter((r) => r.slots.length > 0);
  }, [bracketSpecs]);

  const canEditPicks = Boolean(currentUser && (!locked || isOfficial));

  const moveTeamInGroup = (groupName: string, index: number, direction: -1 | 1) => {
    if (!canEditPicks) return;
    setGroupRankings((prev) => {
      const list = [...(prev[groupName] ?? defaultGroupRankings[groupName] ?? [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return prev;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...prev, [groupName]: list };
    });
  };

  const handleSelectSlotWinner = (slotKey: string, teamId: string) => {
    if (!canEditPicks) return;
    setPlayoffWinners((prev) => {
      const next = { ...prev, [slotKey]: teamId };
      // Clear downstream picks if a changed winner invalidates a later round
      for (const spec of bracketSpecs) {
        const currentPick = next[spec.key];
        if (!currentPick) continue;
        const contA = resolvePickEmSlotContender(spec.sourceA, groupRankings, next);
        const contB = resolvePickEmSlotContender(spec.sourceB, groupRankings, next);
        if (currentPick !== contA && currentPick !== contB) {
          delete next[spec.key];
        }
      }
      return next;
    });
  };

  const predictedChampionId = playoffWinners['FINAL'] ?? '';
  const predictedChampion = predictedChampionId ? teamMap.get(predictedChampionId) : undefined;

  const handleSave = async () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await savePickEmEntry({
        temporada,
        disciplineId,
        groupRankings,
        playoffWinners,
        championTeamId: predictedChampionId,
      });
      setEntries((prev) => {
        const filtered = prev.filter((e) => e.userUid !== saved.userUid);
        return [saved, ...filtered];
      });
      setFeedback({
        type: 'ok',
        text: 'Tu Pick’Em quedó guardado en la nube. Tus puntos se calcularán automáticamente a medida que avance el torneo.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar tu Pick’Em.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLock = async () => {
    if (!isOfficial) return;
    setTogglingLock(true);
    setFeedback(null);
    try {
      const nextLocked = await setPickEmLockState({
        temporada,
        disciplineId,
        locked: !locked,
      });
      setLocked(nextLocked);
      setFeedback({
        type: 'ok',
        text: nextLocked
          ? 'Pick’Em bloqueado para esta disciplina: ya no se aceptan modificaciones.'
          : 'Pick’Em reabierto: los usuarios pueden crear o editar sus pronósticos.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al actualizar bloqueo.',
      });
    } finally {
      setTogglingLock(false);
    }
  };

  // Compute live leaderboard
  const leaderboard = useMemo(() => {
    return entries
      .map((entry) => ({
        entry,
        score: scorePickEmEntry({
          entry,
          disciplineId,
          config,
          teams,
          matches,
        }),
      }))
      .sort(
        (a, b) =>
          b.score.totalPoints - a.score.totalPoints ||
          b.score.playoffHits - a.score.playoffHits ||
          b.score.exactGroupHits - a.score.exactGroupHits
      );
  }, [entries, disciplineId, config, teams, matches]);

  const myLeaderboardRow = currentUser
    ? leaderboard.find((r) => r.entry.userUid === currentUser.uid)
    : undefined;

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="rounded-3xl border border-[#707ef9]/30 bg-gradient-to-br from-[#121426] via-[#0c0c12] to-[#0a0a0f] p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#a5b0ff] font-medium">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Pick’Em Oficial · {meta.nombre} · {temporada}</span>
              <span className="text-zinc-500">·</span>
              <span className={locked ? 'text-amber-300' : 'text-emerald-300'}>
                {locked ? 'Pronósticos cerrados' : 'Pronósticos abiertos'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-white">
              Pronostica grupos, llaves y <span className="font-editorial text-[#c8ceff]">campeón</span>
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
              Suma puntos por cada posición y cruce acertado, y multiplica tu puntaje con bonos por encadenar un grupo perfecto o acertar los 4 semifinalistas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] border border-white/[0.08] p-1">
              <button
                type="button"
                onClick={() => setActiveView('picks')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                  activeView === 'picks' ? 'bg-white text-[#050507]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Mi Pronóstico
              </button>
              <button
                type="button"
                onClick={() => setActiveView('ranking')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors tabular-nums ${
                  activeView === 'ranking' ? 'bg-white text-[#050507]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Ranking ({entries.length})
              </button>
            </div>

            {isOfficial && (
              <button
                type="button"
                onClick={handleToggleLock}
                disabled={togglingLock}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-zinc-200 cursor-pointer transition-colors whitespace-nowrap"
              >
                {locked ? <Unlock className="w-3.5 h-3.5 text-emerald-300" /> : <Lock className="w-3.5 h-3.5 text-amber-300" />}
                <span>{locked ? 'Reabrir Pick’Em' : 'Bloquear Pick’Em'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean typographic scoring matrix (zero pill clutter) */}
        <div className="pt-4 border-t border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <p className="text-zinc-500">Posición exacta grupo</p>
            <p className="font-mono font-semibold text-white tabular-nums mt-0.5">
              +{PICKEM_SCORING_RULES.exactGroupPosition} pts
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Bono Grupo Perfecto</p>
            <p className="font-mono font-semibold text-emerald-300 tabular-nums mt-0.5">
              +{PICKEM_SCORING_RULES.perfectGroupBonus} pts
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Cuartos / Semis</p>
            <p className="font-mono font-semibold text-white tabular-nums mt-0.5">
              +{PICKEM_SCORING_RULES.cuartosWinner} / +{PICKEM_SCORING_RULES.semifinalistHit} pts
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Bono 4 Semifinalistas</p>
            <p className="font-mono font-semibold text-[#c8ceff] tabular-nums mt-0.5">
              +{PICKEM_SCORING_RULES.allFourSemifinalistsBonus} pts
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Finalista / Final Exacta</p>
            <p className="font-mono font-semibold text-white tabular-nums mt-0.5">
              +{PICKEM_SCORING_RULES.finalistHit} / +{PICKEM_SCORING_RULES.bothFinalistsBonus} pts
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Campeón + Racha</p>
            <p className="font-mono font-semibold text-amber-300 tabular-nums mt-0.5">
              +{PICKEM_SCORING_RULES.championExact} / +{PICKEM_SCORING_RULES.perfectPlayoffsChainBonus} pts
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-2xl px-4 py-3 text-xs border flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200'
              : 'bg-red-500/12 border-red-500/30 text-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#a5b0ff]" />
          <span>Cargando pronósticos...</span>
        </div>
      ) : teams.length === 0 ? (
        <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-10 text-center space-y-2">
          <p className="text-sm font-medium text-white">
            Aún no hay equipos inscritos en {meta.nombre} ({temporada})
          </p>
          <p className="text-xs text-zinc-400">
            Cuando se publiquen los grupos de la temporada {temporada}, podrás completar tu Pick’Em aquí.
          </p>
        </div>
      ) : activeView === 'ranking' ? (
        /* LEADERBOARD VIEW */
        <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Tabla General Pick’Em · {meta.nombreCorto}</h3>
              <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                {entries.length} participante{entries.length === 1 ? '' : 's'} registrado{entries.length === 1 ? '' : 's'}
              </p>
            </div>
            {myLeaderboardRow && (
              <div className="text-xs text-[#c8ceff] tabular-nums">
                Tu puntaje actual: <strong className="text-white">{myLeaderboardRow.score.totalPoints} pts</strong>
              </div>
            )}
          </div>

          {leaderboard.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-400">
              Todavía nadie ha guardado su pronóstico en esta disciplina. ¡Sé el primero en participar!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] text-zinc-500 text-left">
                    <th className="py-3 pl-5 pr-2 font-medium w-12">#</th>
                    <th className="py-3 px-2 font-medium">Participante</th>
                    <th className="py-3 px-2 font-medium">Campeón elegido</th>
                    <th className="py-3 px-2 font-medium text-right">Grupos</th>
                    <th className="py-3 px-2 font-medium text-right">Playoffs</th>
                    <th className="py-3 px-2 font-medium text-right">Bonos</th>
                    <th className="py-3 pl-2 pr-5 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {leaderboard.map(({ entry, score }, idx) => {
                    const champ = entry.championTeamId ? teamMap.get(entry.championTeamId) : undefined;
                    const bonusSum =
                      score.perfectGroupsBonus +
                      score.semifinalistChainBonus +
                      score.finalistsChainBonus +
                      score.perfectPlayoffChainBonus;
                    const isMe = currentUser?.uid === entry.userUid;
                    return (
                      <tr
                        key={entry.id}
                        className={isMe ? 'bg-[#707ef9]/[0.09]' : 'hover:bg-white/[0.02]'}
                      >
                        <td className="py-3 pl-5 pr-2 font-mono tabular-nums text-zinc-300">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-2">
                          <p className="font-medium text-white">
                            {entry.displayName} {isMe ? '(Tú)' : ''}
                          </p>
                          {score.badges.length > 0 && (
                            <p className="text-[11px] text-emerald-300 mt-0.5">
                              {score.badges.join(' · ')}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-2">
                          {champ ? (
                            <div className="inline-flex items-center gap-2">
                              <TeamCrest
                                escudo={champ.escudo}
                                sigla={champ.sigla}
                                nombre={champ.nombre}
                                size="xs"
                                surface="dark"
                              />
                              <span className="text-zinc-200">{champ.nombre}</span>
                            </div>
                          ) : (
                            <span className="text-zinc-500">Sin elegir</span>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-zinc-300">
                          {score.groupPositionPoints}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-zinc-300">
                          {score.playoffRoundPoints + score.championPoints}
                        </td>
                        <td className="py-3 px-2 text-right font-mono tabular-nums text-emerald-300">
                          {bonusSum > 0 ? `+${bonusSum}` : '0'}
                        </td>
                        <td className="py-3 pl-2 pr-5 text-right font-mono tabular-nums font-bold text-white">
                          {score.totalPoints}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* MY PICKS EDITOR */
        <div className="space-y-8">
          {!currentUser && (
            <div className="rounded-2xl border border-white/[0.1] bg-[#0e0f18] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-zinc-300">
                Inicia sesión con tu cuenta para guardar tu pronóstico en el Ranking Pick’Em oficial.
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2 rounded-full bg-white text-[#050507] hover:bg-zinc-200 text-xs font-medium cursor-pointer shrink-0 self-start sm:self-auto"
              >
                Iniciar sesión
              </button>
            </div>
          )}

          {/* STEP 1: GROUP RANKINGS */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-white">
                  1. Ordena las posiciones finales de cada grupo
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Los primeros {config.clasificadosPorGrupo} de cada grupo avanzan automáticamente a tu cuadro de Playoffs.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {groups.map((groupName) => {
                const orderedIds = groupRankings[groupName] ?? defaultGroupRankings[groupName] ?? [];
                return (
                  <div
                    key={groupName}
                    className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden"
                  >
                    <div className="px-5 py-3 border-b border-white/[0.08] flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">{groupName}</span>
                      <span className="text-[11px] text-zinc-400">
                        Top {config.clasificadosPorGrupo} clasifican
                      </span>
                    </div>
                    <div className="divide-y divide-white/[0.05]">
                      {orderedIds.map((teamId, idx) => {
                        const team = teamMap.get(teamId);
                        if (!team) return null;
                        const qualifies = idx < config.clasificadosPorGrupo;
                        return (
                          <div
                            key={teamId}
                            className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                              qualifies ? 'bg-emerald-500/[0.04]' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-6 text-center font-mono text-xs tabular-nums font-semibold ${
                                  qualifies ? 'text-emerald-300' : 'text-zinc-500'
                                }`}
                              >
                                {idx + 1}°
                              </span>
                              <TeamCrest
                                escudo={team.escudo}
                                sigla={team.sigla}
                                nombre={team.nombre}
                                size="xs"
                                surface="dark"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-white truncate">
                                  {team.nombre}
                                </p>
                                <p className="text-[11px] text-zinc-500 truncate">{team.carrera}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={!canEditPicks || idx === 0}
                                onClick={() => moveTeamInGroup(groupName, idx, -1)}
                                aria-label={`Subir a ${team.nombre}`}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.12] disabled:opacity-25 flex items-center justify-center text-zinc-300 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={!canEditPicks || idx === orderedIds.length - 1}
                                onClick={() => moveTeamInGroup(groupName, idx, 1)}
                                aria-label={`Bajar a ${team.nombre}`}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.12] disabled:opacity-25 flex items-center justify-center text-zinc-300 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* STEP 2: PLAYOFF BRACKET & CHAMPION */}
          {roundsGrouped.length > 0 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">
                  2. Elige los ganadores de cada llave y al campeón
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Toca al equipo ganador de cada cruce para hacerlo avanzar hasta la Gran Final.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {roundsGrouped.map(({ round, slots }) => (
                  <div
                    key={round}
                    className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
                      <span className="text-xs font-semibold text-white">{round}</span>
                      <span className="text-[11px] text-zinc-500">
                        {round === 'Final' ? 'Campeón' : `${slots.length} cruces`}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {slots.map((slot) => {
                        const teamAId = resolvePickEmSlotContender(
                          slot.sourceA,
                          groupRankings,
                          playoffWinners
                        );
                        const teamBId = resolvePickEmSlotContender(
                          slot.sourceB,
                          groupRankings,
                          playoffWinners
                        );
                        const teamA = teamAId ? teamMap.get(teamAId) : undefined;
                        const teamB = teamBId ? teamMap.get(teamBId) : undefined;
                        const selected = playoffWinners[slot.key];

                        return (
                          <div
                            key={slot.key}
                            className="rounded-2xl border border-white/[0.08] bg-[#101016] p-2.5 space-y-1.5"
                          >
                            <p className="text-[10px] text-zinc-500 px-1">{slot.label}</p>
                            {[
                              { id: teamAId, team: teamA, fallback: slot.sourceA },
                              { id: teamBId, team: teamB, fallback: slot.sourceB },
                            ].map((opt, i) => {
                              const isPicked = Boolean(opt.id && selected === opt.id);
                              return (
                                <button
                                  key={`${slot.key}-${i}`}
                                  type="button"
                                  disabled={!canEditPicks || !opt.id}
                                  onClick={() => opt.id && handleSelectSlotWinner(slot.key, opt.id)}
                                  className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                                    isPicked
                                      ? 'bg-[#707ef9] text-white font-semibold'
                                      : opt.id
                                      ? 'bg-white/[0.03] hover:bg-white/[0.08] text-zinc-200 cursor-pointer'
                                      : 'bg-white/[0.02] text-zinc-600 cursor-not-allowed'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {opt.team && (
                                      <TeamCrest
                                        escudo={opt.team.escudo}
                                        sigla={opt.team.sigla}
                                        nombre={opt.team.nombre}
                                        size="xs"
                                        surface="dark"
                                      />
                                    )}
                                    <span className="truncate">
                                      {opt.team?.nombre ?? 'Por definir'}
                                    </span>
                                  </div>
                                  {isPicked && <Award className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CHAMPION SUMMARY & SAVE BAR */}
          <div className="rounded-3xl border border-white/[0.1] bg-[#0c0c10] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                {predictedChampion ? (
                  <Crown className="w-5 h-5 text-amber-300" />
                ) : (
                  <Trophy className="w-5 h-5 text-zinc-500" />
                )}
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Tu pronóstico de Campeón {temporada}</p>
                <p className="text-base font-semibold text-white">
                  {predictedChampion ? predictedChampion.nombre : 'Selecciona un ganador en la Gran Final'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || (locked && !isOfficial)}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-45 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {!currentUser
                  ? 'Iniciar sesión para guardar'
                  : locked && !isOfficial
                  ? 'Pick’Em cerrado'
                  : 'Guardar mi Pick’Em'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
