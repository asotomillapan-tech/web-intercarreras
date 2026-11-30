import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  FastForward,
  Play,
  SlidersHorizontal,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtClub,
  type DtMatch,
  type DtPlayer,
} from '../../domain/dtCareer/types';
import {
  applyLiveSubstitution,
  createLiveMatchSim,
  finishLiveMatchInstantly,
  resumeNextPeriod,
  stepLiveMatchSim,
  type LiveMatchSimState,
  type SimEntity,
} from '../../domain/dtCareer/matchSimEngine';
import { formatCareerDateSpanish } from '../../domain/dtCareer/seasonEngine';
import { TeamCrest } from '../TeamCrest';

interface DtMatchdayViewProps {
  state: DtCareerState;
  match: DtMatch;
  onFinishMatch: (matchId: string, finalSim: LiveMatchSimState) => void;
  onCancelBack: () => void;
}

export function DtMatchdayView({
  state,
  match,
  onFinishMatch,
  onCancelBack,
}: DtMatchdayViewProps) {
  const meta = DT_DISCIPLINE_GROUP_MAP[state.disciplineGroup];
  const homeClub = state.clubs.find((c) => c.id === match.homeClubId)!;
  const awayClub = state.clubs.find((c) => c.id === match.awayClubId)!;
  const userSide: 'home' | 'away' =
    match.homeClubId === state.userClubId ? 'home' : 'away';
  const userClub = userSide === 'home' ? homeClub : awayClub;

  const pickInitialStarters = (club: DtClub) => {
    const squad = state.players.filter((p) => p.teamId === club.id);
    const ordered: DtPlayer[] = [];
    for (const id of club.tactics.starterIds) {
      const f = squad.find((p) => p.id === id && p.injuredDaysRemaining === 0);
      if (f && ordered.length < meta.startersCount) ordered.push(f);
    }
    for (const p of [...squad].sort((a, b) => b.ovr - a.ovr)) {
      if (ordered.length >= meta.startersCount) break;
      if (!ordered.some((o) => o.id === p.id)) ordered.push(p);
    }
    return ordered;
  };

  // Match-only lineup override (never mutates club.tactics!)
  const [stage, setStage] = useState<'pre' | 'live' | 'post'>('pre');
  const [matchOnlyStarters, setMatchOnlyStarters] = useState<DtPlayer[]>(() =>
    pickInitialStarters(userClub)
  );
  const [matchOnlyMentality, setMatchOnlyMentality] = useState<
    DtClub['tactics']['mentality']
  >(userClub.tactics.mentality);
  const [showTacticModal, setShowTacticModal] = useState(false);
  const [mobileRosterTab, setMobileRosterTab] = useState<'home' | 'away'>('home');
  const [sim, setSim] = useState<LiveMatchSimState | null>(null);

  const userFullSquad = useMemo(
    () => state.players.filter((p) => p.teamId === userClub.id),
    [state.players, userClub.id]
  );

  const startLiveMatch = () => {
    const homeStarters =
      userSide === 'home' ? matchOnlyStarters : pickInitialStarters(homeClub);
    const awayStarters =
      userSide === 'away' ? matchOnlyStarters : pickInitialStarters(awayClub);

    const initialSim = createLiveMatchSim({
      match,
      sportType: meta.sportType,
      homeClub:
        userSide === 'home'
          ? { ...homeClub, tactics: { ...homeClub.tactics, mentality: matchOnlyMentality } }
          : homeClub,
      awayClub:
        userSide === 'away'
          ? { ...awayClub, tactics: { ...awayClub.tactics, mentality: matchOnlyMentality } }
          : awayClub,
      homeStarters,
      awayStarters,
      periodDurationSeconds: state.settings.periodDurationSeconds,
    });
    setSim(initialSim);
    setStage('live');
  };

  // Live 2D simulation loop (runs smoothly at ~5 ticks/sec)
  useEffect(() => {
    if (stage !== 'live' || !sim || sim.status !== 'PLAYING' || showTacticModal) return;
    const effectiveHome: DtClub =
      userSide === 'home'
        ? { ...homeClub, tactics: { ...homeClub.tactics, mentality: matchOnlyMentality } }
        : homeClub;
    const effectiveAway: DtClub =
      userSide === 'away'
        ? { ...awayClub, tactics: { ...awayClub.tactics, mentality: matchOnlyMentality } }
        : awayClub;

    const id = window.setInterval(() => {
      setSim((prev) => {
        if (!prev || prev.status !== 'PLAYING') return prev;
        const next = stepLiveMatchSim(prev, 0.25, effectiveHome, effectiveAway);
        if (next.status === 'FINISHED') {
          setStage('post');
        }
        return next;
      });
    }, 220);

    return () => window.clearInterval(id);
  }, [stage, sim?.status, showTacticModal, homeClub, awayClub, userSide, matchOnlyMentality]);

  const handleSimToEnd = () => {
    if (!sim) return;
    const finished = finishLiveMatchInstantly(sim, homeClub, awayClub);
    setSim(finished);
    setStage('post');
  };

  const handleContinueNextPeriod = () => {
    if (!sim) return;
    setSim(resumeNextPeriod(sim));
  };

  const handleInMatchSub = (outPlayerId: string, inPlayer: DtPlayer) => {
    if (stage === 'pre') {
      setMatchOnlyStarters((prev) =>
        prev.map((p) => (p.id === outPlayerId ? inPlayer : p))
      );
      return;
    }
    if (sim) {
      setSim((prev) =>
        prev ? applyLiveSubstitution(prev, userSide, outPlayerId, inPlayer) : prev
      );
    }
  };

  const pitchBg =
    meta.sportType === 'futbol7'
      ? '#0f472e'
      : meta.sportType === 'voleibol'
        ? '#1a304d'
        : '#472c18';

  const renderRosterColumn = (
    club: DtClub,
    entities: SimEntity[],
    align: 'left' | 'right'
  ) => (
    <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden">
      <div
        className={`px-4 py-3 border-b border-white/[0.08] flex items-center gap-2.5 ${
          align === 'right' ? 'flex-row-reverse text-right' : ''
        }`}
      >
        <TeamCrest
          escudo={club.escudo}
          sigla={club.sigla}
          nombre={club.nombre}
          size="xs"
        />
        <div className="min-w-0">
          <p className="text-xs font-medium text-white truncate">{club.nombre}</p>
          <p className="text-[10px] font-mono text-zinc-500 uppercase">
            {align === 'right' ? 'Local' : 'Visita'}
          </p>
        </div>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {entities.map((e) => (
          <div key={e.playerId} className="px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-zinc-200 truncate">
                <span className="font-mono text-zinc-500 mr-1.5">#{e.dorsal}</span>
                {e.name.split(' ')[0]}
              </span>
              <span className="font-mono font-semibold text-[#c8ceff] tabular-nums shrink-0">
                {e.rating.toFixed(1)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    e.fitness >= 65
                      ? 'bg-emerald-400'
                      : e.fitness >= 45
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                  }`}
                  style={{ width: `${Math.round(e.fitness)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-zinc-500 tabular-nums w-7 text-right">
                {Math.round(e.fitness)}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  // STAGE 1: PRE-MATCH BRIEFING
  if (stage === 'pre') {
    return (
      <div className="min-h-[80vh] bg-[#050507] text-zinc-100 py-8 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="rounded-3xl bg-[#0c0c10] border border-white/[0.1] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4 text-xs text-zinc-400">
              <span className="font-mono text-[#c8ceff] uppercase">
                {match.roundLabel}
              </span>
              <span className="font-mono tabular-nums">
                {formatCareerDateSpanish(match.dateISO)} · {match.time} hrs
              </span>
            </div>

            {/* Teams Head-to-Head */}
            <div className="grid grid-cols-11 items-center gap-3 py-2">
              <div className="col-span-5 flex flex-col items-center text-center gap-2.5">
                <TeamCrest
                  escudo={homeClub.escudo}
                  sigla={homeClub.sigla}
                  nombre={homeClub.nombre}
                  size="lg"
                  className="w-20 h-20 rounded-2xl bg-[#111117] border border-white/[0.1] p-2"
                />
                <p className="text-sm sm:text-base font-medium text-white">
                  {homeClub.nombre}
                </p>
                <span className="text-[11px] font-mono text-zinc-500">
                  Local · OVR {homeClub.strengthOvr}
                </span>
              </div>
              <div className="col-span-1 text-center font-mono text-xs text-zinc-500">
                VS
              </div>
              <div className="col-span-5 flex flex-col items-center text-center gap-2.5">
                <TeamCrest
                  escudo={awayClub.escudo}
                  sigla={awayClub.sigla}
                  nombre={awayClub.nombre}
                  size="lg"
                  className="w-20 h-20 rounded-2xl bg-[#111117] border border-white/[0.1] p-2"
                />
                <p className="text-sm sm:text-base font-medium text-white">
                  {awayClub.nombre}
                </p>
                <span className="text-[11px] font-mono text-zinc-500">
                  Visita · OVR {awayClub.strengthOvr}
                </span>
              </div>
            </div>

            {/* Match Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex items-center gap-3">
                <Users className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                <div>
                  <p className="text-zinc-500">Asistencia estimada</p>
                  <p className="text-white font-mono tabular-nums">
                    {match.attendance} personas en galería
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4">
                <p className="text-zinc-500">Previa @notintercarreras</p>
                <p className="text-zinc-200 mt-0.5">
                  Ambiente encendido en la UFRO: ambos planteles buscan golpear desde el primer minuto.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={onCancelBack}
                className="min-h-[46px] px-4 rounded-xl border border-white/[0.1] text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                Volver a Central
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowTacticModal(true)}
                  className="min-h-[46px] px-4 rounded-xl bg-[#111117] border border-white/[0.12] hover:border-[#707ef9] text-xs font-medium text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Ajustar táctica (solo este partido)</span>
                </button>
                <button
                  type="button"
                  id="btn-dt-kickoff"
                  onClick={startLiveMatch}
                  className="min-h-[46px] px-6 rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Comenzar partido</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Pre-Match Temporary Tactic Modal */}
        {showTacticModal && (
          <MatchTacticModal
            title="Ajuste táctico previo (solo para este partido)"
            starters={matchOnlyStarters}
            fullSquad={userFullSquad}
            mentality={matchOnlyMentality}
            onChangeMentality={setMatchOnlyMentality}
            onSwap={handleInMatchSub}
            onClose={() => setShowTacticModal(false)}
          />
        )}
      </div>
    );
  }

  // STAGE 3: POST-MATCH SUMMARY
  if (stage === 'post' && sim) {
    const mvp = [...sim.entities].sort((a, b) => b.rating - a.rating)[0];
    return (
      <div className="min-h-[80vh] bg-[#050507] text-zinc-100 py-8 px-4">
        <div className="max-w-3xl mx-auto rounded-3xl bg-[#0c0c10] border border-white/[0.1] p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-1">
            <p className="text-[11px] uppercase tracking-[0.12em] text-[#a5b0ff]">
              Resultado Final · {match.roundLabel}
            </p>
            <div className="flex items-center justify-center gap-6 py-4">
              <div className="flex flex-col items-center gap-1.5 w-32">
                <TeamCrest
                  escudo={homeClub.escudo}
                  sigla={homeClub.sigla}
                  nombre={homeClub.nombre}
                  size="md"
                />
                <span className="text-xs font-medium text-white truncate max-w-full">
                  {homeClub.nombre}
                </span>
              </div>

              <div className="text-4xl sm:text-5xl font-mono font-semibold text-white tabular-nums">
                {sim.homeScore} — {sim.awayScore}
              </div>

              <div className="flex flex-col items-center gap-1.5 w-32">
                <TeamCrest
                  escudo={awayClub.escudo}
                  sigla={awayClub.sigla}
                  nombre={awayClub.nombre}
                  size="md"
                />
                <span className="text-xs font-medium text-white truncate max-w-full">
                  {awayClub.nombre}
                </span>
              </div>
            </div>

            {sim.periodScores.length > 0 && (
              <div className="flex items-center justify-center gap-3 text-xs font-mono text-zinc-400 tabular-nums">
                {sim.periodScores.map((ps, idx) => (
                  <span key={idx}>
                    {meta.periodLabel[0]}
                    {idx + 1}: {ps.home}-{ps.away}
                  </span>
                ))}
              </div>
            )}
          </div>

          {mvp && (
            <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-amber-400" />
                <div>
                  <p className="text-[11px] text-zinc-500">Figura del Partido</p>
                  <p className="text-sm font-medium text-white">{mvp.name}</p>
                </div>
              </div>
              <span className="text-lg font-mono font-semibold text-[#c8ceff] tabular-nums">
                {mvp.rating.toFixed(1)}
              </span>
            </div>
          )}

          {sim.highlights.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-400">Incidencias destacadas</p>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {sim.highlights.slice(0, 12).map((h, i) => (
                  <div
                    key={i}
                    className="rounded-lg bg-[#111117] px-3.5 py-2 text-xs text-zinc-300 flex items-center justify-between gap-2"
                  >
                    <span>{h.text}</span>
                    <span className="font-mono text-zinc-500 shrink-0 tabular-nums">
                      P{h.period}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            id="btn-dt-postmatch-continue"
            onClick={() => onFinishMatch(match.id, sim)}
            className="w-full min-h-[48px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium cursor-pointer"
          >
            Continuar
          </button>
        </div>
      </div>
    );
  }

  // STAGE 2: LIVE 2D VISUAL MATCH SIMULATOR
  if (!sim) return null;
  const homeEntities = sim.entities.filter((e) => e.side === 'home');
  const awayEntities = sim.entities.filter((e) => e.side === 'away');
  const currentStartersForModal = userFullSquad.filter((p) =>
    (userSide === 'home' ? homeEntities : awayEntities).some(
      (e) => e.playerId === p.id
    )
  );

  const remainingSec = Math.max(
    0,
    Math.ceil(sim.periodDurationSeconds - sim.elapsedInPeriod)
  );

  return (
    <div className="min-h-[82vh] bg-[#050507] text-zinc-100 py-5 px-4">
      <div className="max-w-[1380px] mx-auto space-y-4">
        {/* Top Live Scoreboard */}
        <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.1] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TeamCrest
              escudo={awayClub.escudo}
              sigla={awayClub.sigla}
              nombre={awayClub.nombre}
              size="xs"
            />
            <span className="text-xs sm:text-sm font-medium text-white truncate max-w-[120px] sm:max-w-[180px]">
              {awayClub.sigla}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-2xl sm:text-3xl font-mono font-semibold text-white tabular-nums">
              {sim.awayScore} — {sim.homeScore}
            </span>
            <div className="text-left border-l border-white/[0.12] pl-3">
              <p className="text-[11px] font-mono text-[#c8ceff] uppercase tabular-nums">
                {meta.periodLabel} {sim.period}/{sim.totalPeriods}
              </p>
              <p className="text-xs font-mono text-zinc-400 tabular-nums">
                {meta.sportType === 'voleibol'
                  ? `Set ${sim.currentSetPoints.away}-${sim.currentSetPoints.home}`
                  : `00:${String(remainingSec).padStart(2, '0')}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs sm:text-sm font-medium text-white truncate max-w-[120px] sm:max-w-[180px]">
              {homeClub.sigla}
            </span>
            <TeamCrest
              escudo={homeClub.escudo}
              sigla={homeClub.sigla}
              nombre={homeClub.nombre}
              size="xs"
            />
          </div>
        </div>

        {/* 3-Column Desktop Arena: Away (Left) | 2D Pitch (Center) | Home (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Desktop Left: Away Roster */}
          <div className="hidden lg:block lg:col-span-3">
            {renderRosterColumn(awayClub, awayEntities, 'left')}
          </div>

          {/* Center: 2D Animated Pitch + Live Banner + Controls */}
          <div className="lg:col-span-6 space-y-3">
            <div
              className="relative w-full aspect-[16/10] rounded-2xl border border-white/[0.14] overflow-hidden"
              style={{ backgroundColor: pitchBg }}
            >
              <svg
                viewBox="0 0 100 62"
                className="w-full h-full"
                aria-label="Simulador visual 2D del partido"
              >
                {/* Field / Court Markings */}
                <rect
                  x="3"
                  y="3"
                  width="94"
                  height="56"
                  fill="none"
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="0.6"
                />
                <line
                  x1="50"
                  y1="3"
                  x2="50"
                  y2="59"
                  stroke="rgba(255,255,255,0.4)"
                  strokeWidth="0.6"
                />
                <circle
                  cx="50"
                  cy="31"
                  r="7"
                  fill="none"
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="0.5"
                />
                <rect
                  x="3"
                  y="17"
                  width="11"
                  height="28"
                  fill="none"
                  stroke="rgba(255,255,255,0.32)"
                  strokeWidth="0.5"
                />
                <rect
                  x="86"
                  y="17"
                  width="11"
                  height="28"
                  fill="none"
                  stroke="rgba(255,255,255,0.32)"
                  strokeWidth="0.5"
                />

                {/* Moving Player Circles */}
                {sim.entities.map((e) => {
                  const cx = 3 + (e.x / 100) * 94;
                  const cy = 3 + (e.y / 100) * 56;
                  const isHome = e.side === 'home';
                  const fill = isHome
                    ? userSide === 'home'
                      ? state.settings.primaryColor
                      : homeClub.primaryColor
                    : userSide === 'away'
                      ? state.settings.primaryColor
                      : '#e4e4e7';
                  const textFill = !isHome && userSide !== 'away' ? '#050507' : '#ffffff';
                  return (
                    <g
                      key={e.playerId}
                      style={{
                        transform: `translate(${cx}px, ${cy}px)`,
                        transition: 'transform 200ms linear',
                      }}
                    >
                      <circle
                        r="2.9"
                        fill={fill}
                        stroke="#ffffff"
                        strokeWidth="0.45"
                      />
                      <text
                        y="1.05"
                        textAnchor="middle"
                        fontSize="2.3"
                        fontWeight="700"
                        fill={textFill}
                      >
                        {e.dorsal}
                      </text>
                    </g>
                  );
                })}

                {/* Ball */}
                <circle
                  cx={3 + (sim.ballX / 100) * 94}
                  cy={3 + (sim.ballY / 100) * 56}
                  r="1.4"
                  fill="#fbbf24"
                  stroke="#050507"
                  strokeWidth="0.35"
                />
              </svg>
            </div>

            {/* Live Commentary Ticker */}
            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.08] px-4 py-3 text-xs sm:text-sm text-zinc-200 flex items-center justify-between gap-3">
              <span className="font-medium">{sim.lastBanner}</span>
            </div>

            {/* Bottom Controls: Ajuste táctico | Simular hasta el final / Continuar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                id="btn-dt-live-tactics"
                onClick={() => setShowTacticModal(true)}
                className="min-h-[46px] rounded-xl bg-[#0c0c10] hover:bg-white/[0.06] border border-white/[0.12] text-white text-xs sm:text-sm font-medium px-4 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Ajuste táctico</span>
              </button>

              {sim.status === 'PERIOD_BREAK' ? (
                <button
                  type="button"
                  id="btn-dt-next-period"
                  onClick={handleContinueNextPeriod}
                  className="min-h-[46px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs sm:text-sm font-medium px-4 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Continuar</span>
                </button>
              ) : (
                <button
                  type="button"
                  id="btn-dt-sim-to-end"
                  onClick={handleSimToEnd}
                  className="min-h-[46px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-xs sm:text-sm font-medium px-4 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  <span>Simular hasta el final</span>
                </button>
              )}
            </div>
          </div>

          {/* Desktop Right: Home Roster */}
          <div className="hidden lg:block lg:col-span-3">
            {renderRosterColumn(homeClub, homeEntities, 'right')}
          </div>
        </div>

        {/* Mobile Tabbed Rosters */}
        <div className="lg:hidden space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMobileRosterTab('home')}
              className={`min-h-[40px] rounded-xl text-xs font-medium border cursor-pointer ${
                mobileRosterTab === 'home'
                  ? 'bg-white text-[#050507] border-white'
                  : 'bg-[#0c0c10] text-zinc-300 border-white/[0.08]'
              }`}
            >
              Local · {homeClub.sigla}
            </button>
            <button
              type="button"
              onClick={() => setMobileRosterTab('away')}
              className={`min-h-[40px] rounded-xl text-xs font-medium border cursor-pointer ${
                mobileRosterTab === 'away'
                  ? 'bg-white text-[#050507] border-white'
                  : 'bg-[#0c0c10] text-zinc-300 border-white/[0.08]'
              }`}
            >
              Visita · {awayClub.sigla}
            </button>
          </div>
          {mobileRosterTab === 'home'
            ? renderRosterColumn(homeClub, homeEntities, 'right')
            : renderRosterColumn(awayClub, awayEntities, 'left')}
        </div>
      </div>

      {/* Live In-Match Tactical Adjustment Modal */}
      {showTacticModal && (
        <MatchTacticModal
          title="Ajuste táctico en vivo (no modifica tu táctica guardada)"
          starters={currentStartersForModal}
          fullSquad={userFullSquad}
          mentality={matchOnlyMentality}
          onChangeMentality={setMatchOnlyMentality}
          onSwap={handleInMatchSub}
          onClose={() => setShowTacticModal(false)}
        />
      )}
    </div>
  );
}

interface MatchTacticModalProps {
  title: string;
  starters: DtPlayer[];
  fullSquad: DtPlayer[];
  mentality: DtClub['tactics']['mentality'];
  onChangeMentality: (m: DtClub['tactics']['mentality']) => void;
  onSwap: (outId: string, inPlayer: DtPlayer) => void;
  onClose: () => void;
}

function MatchTacticModal({
  title,
  starters,
  fullSquad,
  mentality,
  onChangeMentality,
  onSwap,
  onClose,
}: MatchTacticModalProps) {
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const starterIds = new Set(starters.map((s) => s.id));
  const bench = fullSquad.filter(
    (p) => !starterIds.has(p.id) && p.injuredDaysRemaining === 0
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0c0c10] border border-white/[0.12] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] bg-[#111117] flex items-center justify-between gap-3">
          <h3 className="text-sm font-medium text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            {(['Defensiva', 'Equilibrada', 'Ofensiva'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMentality(m)}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-medium border cursor-pointer ${
                  mentality === m
                    ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <p className="text-[11px] text-zinc-400">1. Elige quién sale</p>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {starters.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedOutId(p.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs border flex items-center justify-between cursor-pointer ${
                      selectedOutId === p.id
                        ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                        : 'bg-[#111117] border-white/[0.06] text-zinc-200'
                    }`}
                  >
                    <span className="truncate">
                      #{p.dorsal} {p.name}
                    </span>
                    <span className="font-mono text-zinc-400">{p.ovr}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] text-zinc-400">2. Elige quién entra</p>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {bench.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4">Sin suplentes disponibles.</p>
                ) : (
                  bench.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!selectedOutId}
                      onClick={() => {
                        if (!selectedOutId) return;
                        onSwap(selectedOutId, p);
                        setSelectedOutId(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs border bg-[#111117] border-white/[0.06] hover:border-emerald-400/50 disabled:opacity-40 text-zinc-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">
                        #{p.dorsal} {p.name} ({p.position})
                      </span>
                      <span className="font-mono text-emerald-400">{p.ovr}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-5 rounded-xl bg-white text-[#050507] text-xs font-medium cursor-pointer"
            >
              Reanudar partido
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
