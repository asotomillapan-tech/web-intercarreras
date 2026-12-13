import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ClipboardCheck,
  Lock,
  MapPin,
  TrendingUp,
  Unlink,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import { computePlayerAttendanceSummary, formatDorsalLabel } from '../domain/attendanceEngine';
import { computePlayerSeasonPerformance } from '../domain/playerPerformanceEngine';
import { computePlayerAchievements } from '../domain/achievementsEngine';
import { computeMatchDisciplineAlerts } from '../domain/disciplineAlertsEngine';
import { sortMatchesChronologically } from '../domain/matchFilterEngine';
import { unlinkPlayerAccount } from '../services/repositories/tournamentFeaturesRepository';
import { PlayerAvatarIdentity } from './PlayerAvatarIdentity';
import { PlayerPerformanceChart } from './PlayerPerformanceChart';
import { PlayerAchievementsStrip } from './PlayerAchievementsStrip';
import { TeamCrest } from './TeamCrest';
import type {
  AppUserProfile,
  DisciplineId,
  Match,
  Player,
  Team,
  TournamentState,
} from '../types/tournament';

interface PlayerPersonalPanelProps {
  state: TournamentState;
  currentUser: AppUserProfile;
  activeLinkedPlayer: Player;
  linkedParticipations: Array<{ player: Player; disciplineId: DisciplineId; team?: Team }>;
  onSelectParticipation: (playerId: string) => void;
  onInspectTeam: (teamId: string) => void;
  onOpenMatchModal: (match: Match) => void;
  onUnlinked: (updatedUser: AppUserProfile) => void;
}

export function PlayerPersonalPanel({
  state,
  currentUser,
  activeLinkedPlayer,
  linkedParticipations,
  onSelectParticipation,
  onInspectTeam,
  onOpenMatchModal,
  onUnlinked,
}: PlayerPersonalPanelProps) {
  const [unlinking, setUnlinking] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [unlinkError, setUnlinkError] = useState<string | null>(null);
  const [showChart, setShowChart] = useState(true);

  const teamMap = useMemo(() => new Map(state.teams.map((t) => [t.id, t])), [state.teams]);
  const team = teamMap.get(activeLinkedPlayer.teamId);
  const disc = DISCIPLINE_MAP[activeLinkedPlayer.disciplineId];

  const attendanceSummary = useMemo(
    () =>
      computePlayerAttendanceSummary(
        state.matches,
        activeLinkedPlayer.id,
        activeLinkedPlayer.teamId
      ),
    [state.matches, activeLinkedPlayer.id, activeLinkedPlayer.teamId]
  );

  const performanceSummary = useMemo(
    () =>
      computePlayerSeasonPerformance(
        activeLinkedPlayer,
        state.matches,
        disc.sportType,
        teamMap
      ),
    [activeLinkedPlayer, state.matches, disc.sportType, teamMap]
  );

  const achievements = useMemo(
    () =>
      computePlayerAchievements({
        player: activeLinkedPlayer,
        participations: linkedParticipations,
        allMatches: state.matches,
        allPlayers: state.players,
        mvpVotes: state.mvpVotes,
      }),
    [activeLinkedPlayer, linkedParticipations, state.matches, state.players, state.mvpVotes]
  );

  const upcomingMatches = useMemo(() => {
    const teamIds = new Set(linkedParticipations.map((p) => p.player.teamId));
    teamIds.add(activeLinkedPlayer.teamId);
    const relevant = state.matches.filter(
      (m) =>
        (teamIds.has(m.homeTeamId) || teamIds.has(m.awayTeamId)) &&
        (m.status === 'EN_VIVO' || m.status === 'PROGRAMADO')
    );
    return sortMatchesChronologically(relevant, 'oldest').slice(0, 4);
  }, [state.matches, linkedParticipations, activeLinkedPlayer.teamId]);

  // Check active discipline alert against next match for this team
  const disciplineAlert = useMemo(() => {
    const nextTeamMatch = upcomingMatches.find(
      (m) =>
        m.disciplineId === activeLinkedPlayer.disciplineId &&
        (m.homeTeamId === activeLinkedPlayer.teamId ||
          m.awayTeamId === activeLinkedPlayer.teamId)
    );
    if (!nextTeamMatch) return null;
    const { byPlayerId } = computeMatchDisciplineAlerts({
      targetMatch: nextTeamMatch,
      seasonMatches: state.matches,
      matchPlayers: [activeLinkedPlayer],
    });
    return byPlayerId[activeLinkedPlayer.id] ?? null;
  }, [upcomingMatches, state.matches, activeLinkedPlayer]);

  const handleUnlink = async () => {
    setUnlinkError(null);
    setUnlinking(true);
    try {
      const updatedUser = await unlinkPlayerAccount();
      setConfirmUnlink(false);
      onUnlinked(updatedUser);
    } catch (err) {
      setUnlinkError(err instanceof Error ? err.message : 'No se pudo desvincular la ficha.');
    } finally {
      setUnlinking(false);
    }
  };

  const fullName = `${activeLinkedPlayer.nombre} ${activeLinkedPlayer.apellidoPaterno}${
    activeLinkedPlayer.apellidoMaterno && !/^[-–—\s.]+$/.test(activeLinkedPlayer.apellidoMaterno)
      ? ` ${activeLinkedPlayer.apellidoMaterno}`
      : ''
  }`;

  return (
    <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-6 sm:p-8 space-y-7">
      {/* Header & Identity */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 border-b border-white/[0.08] pb-6">
        <div className="flex items-center gap-4">
          <PlayerAvatarIdentity
            src={activeLinkedPlayer.fotografia}
            playerName={fullName}
            dorsal={activeLinkedPlayer.dorsal}
            size="md"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#a5b0ff]">
              Mi Panel de Jugador · Temporada {state.temporada}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white truncate">
              {fullName}
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-zinc-400">
              {team && (
                <button
                  type="button"
                  onClick={() => onInspectTeam(team.id)}
                  className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-white transition-colors cursor-pointer"
                >
                  <TeamCrest
                    escudo={team.escudo}
                    nombre={team.nombre}
                    sigla={team.sigla}
                    size="xs"
                  />
                  <span className="font-medium">{team.nombre}</span>
                </button>
              )}
              <span>· {disc.nombreCorto}</span>
              <span className="tabular-nums">
                · Dorsal {formatDorsalLabel(activeLinkedPlayer.dorsal)} ({activeLinkedPlayer.posicion})
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {linkedParticipations.length > 1 && (
            <select
              aria-label="Cambiar ficha de disciplina"
              value={activeLinkedPlayer.id}
              onChange={(e) => onSelectParticipation(e.target.value)}
              className="rounded-full bg-[#111117] border border-white/[0.12] px-4 py-2 text-xs text-zinc-100 focus:border-[#707ef9] focus:outline-none"
            >
              {linkedParticipations.map((part) => (
                <option key={part.player.id} value={part.player.id}>
                  {part.team?.nombre ?? part.player.teamId} (
                  {DISCIPLINE_MAP[part.disciplineId].nombreCorto})
                </option>
              ))}
            </select>
          )}

          {currentUser.linkedPlayerId && !confirmUnlink && (
            <button
              type="button"
              onClick={() => setConfirmUnlink(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.1] text-xs text-zinc-400 hover:text-white hover:border-white/[0.2] transition-colors cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>Desvincular</span>
            </button>
          )}

          {confirmUnlink && (
            <div className="flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs">
              <span className="text-red-200">¿Desvincular ficha?</span>
              <button
                type="button"
                disabled={unlinking}
                onClick={handleUnlink}
                className="font-medium text-red-300 hover:text-white cursor-pointer"
              >
                {unlinking ? 'Quitando...' : 'Sí'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmUnlink(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                No
              </button>
            </div>
          )}
        </div>
      </div>

      {unlinkError && (
        <div role="alert" className="rounded-2xl bg-red-500/10 border border-red-500/25 p-3.5 text-xs text-red-200">
          {unlinkError}
        </div>
      )}

      {/* Disciplinary status banner if active */}
      {disciplineAlert && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 text-xs ${
            disciplineAlert.severity === 'suspended'
              ? 'bg-red-500/10 border-red-500/30 text-red-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">
              {disciplineAlert.severity === 'suspended'
                ? 'Alerta disciplinaria: fecha de suspensión pendiente'
                : 'Aviso disciplinario: jugador en capilla'}
            </p>
            <p className="mt-0.5 opacity-85">{disciplineAlert.reason}</p>
          </div>
        </div>
      )}

      {/* Personal Stats Grid (Locked Official Telemetry) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
            Estadísticas personales oficiales
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
            <Lock className="w-3 h-3" />
            <span>Registradas por Mesa Arbitral</span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
            <p className="text-[11px] text-zinc-500">Partidos jugados</p>
            <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
              {activeLinkedPlayer.stats.partidosJugados}
            </p>
          </div>

          {disc.sportType === 'futbol7' && (
            <>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Goles</p>
                <p className="text-2xl font-display font-medium text-[#a5b0ff] tabular-nums mt-1">
                  {activeLinkedPlayer.stats.goles}
                </p>
              </div>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Asistencias</p>
                <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
                  {activeLinkedPlayer.stats.asistencias}
                </p>
              </div>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Tarjetas (TA / TR)</p>
                <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
                  {activeLinkedPlayer.stats.tarjetasAmarillas} / {activeLinkedPlayer.stats.tarjetasRojas}
                </p>
              </div>
            </>
          )}

          {(disc.sportType === 'basquetbol' || disc.sportType === 'basquetbol3x3') && (
            <>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Puntos</p>
                <p className="text-2xl font-display font-medium text-[#a5b0ff] tabular-nums mt-1">
                  {activeLinkedPlayer.stats.puntos}
                </p>
              </div>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Rebotes / 3P</p>
                <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
                  {activeLinkedPlayer.stats.rebotes} / {activeLinkedPlayer.stats.triples}
                </p>
              </div>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Faltas</p>
                <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
                  {activeLinkedPlayer.stats.faltas}
                </p>
              </div>
            </>
          )}

          {disc.sportType === 'voleibol' && (
            <>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Puntos</p>
                <p className="text-2xl font-display font-medium text-[#a5b0ff] tabular-nums mt-1">
                  {activeLinkedPlayer.stats.puntos}
                </p>
              </div>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Aces</p>
                <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
                  {activeLinkedPlayer.stats.aces}
                </p>
              </div>
              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
                <p className="text-[11px] text-zinc-500">Bloqueos</p>
                <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
                  {activeLinkedPlayer.stats.bloqueos}
                </p>
              </div>
            </>
          )}

          <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
            <p className="text-[11px] text-zinc-500 flex items-center gap-1">
              <ClipboardCheck className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Asistencia</span>
            </p>
            <p className="text-2xl font-display font-medium text-emerald-300 tabular-nums mt-1">
              {attendanceSummary.attendanceRate !== null
                ? `${attendanceSummary.attendanceRate}%`
                : '—'}
            </p>
            {attendanceSummary.registeredTeamMatches > 0 && (
              <p className="text-[10px] text-zinc-500 tabular-nums mt-0.5">
                {attendanceSummary.attendedMatches}/{attendanceSummary.registeredTeamMatches} controles
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Achievements */}
      {achievements.length > 0 && (
        <PlayerAchievementsStrip
          achievements={achievements}
          heading="Tus logros deportivos"
        />
      )}

      {/* Performance Chart */}
      {performanceSummary.points.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#a5b0ff]" />
              <span>Evolución fecha a fecha</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowChart((v) => !v)}
              className="text-xs text-[#a5b0ff] hover:text-white cursor-pointer"
            >
              {showChart ? 'Ocultar gráfico' : 'Mostrar gráfico'}
            </button>
          </div>
          {showChart && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0a0a0f] p-4">
              <PlayerPerformanceChart
                summary={performanceSummary}
                playerName={fullName}
                teamName={team?.nombre ?? activeLinkedPlayer.teamId}
                disciplineLabel={disc.nombreCorto}
                season={state.temporada}
              />
            </div>
          )}
        </div>
      )}

      {/* Upcoming Team Matches */}
      {upcomingMatches.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
            Tus próximos partidos
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {upcomingMatches.map((m) => {
              const home = teamMap.get(m.homeTeamId);
              const away = teamMap.get(m.awayTeamId);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMatchModal(m)}
                  className="text-left rounded-2xl bg-[#101016] border border-white/[0.08] hover:border-[#707ef9]/45 p-4 transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <span className="text-[#a5b0ff] font-medium">
                      {DISCIPLINE_MAP[m.disciplineId].nombreCorto} · {m.fase}
                    </span>
                    <span className="tabular-nums">
                      {m.status === 'EN_VIVO' ? 'EN VIVO' : `${m.fecha} · ${m.hora}`}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-white truncate">
                    {home?.nombre ?? m.homeTeamId} vs {away?.nombre ?? m.awayTeamId}
                  </p>
                  <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {m.cancha || 'Cancha por definir'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      Fecha {m.jornada}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
