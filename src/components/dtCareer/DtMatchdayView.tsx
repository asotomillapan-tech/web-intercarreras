import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  FastForward,
  Play,
  SlidersHorizontal,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { LOGO_LIGHT_SVG } from '../../data/ufroSeed';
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
import { EDITORIAL_EASE, ModalBackdrop, SectionKicker } from '../MotionPrimitives';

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

  // Match-only lineup override (never mutates club.tactics)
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

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [stage]);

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

  // Smooth ~7.7 ticks/sec 2D tactical match simulation loop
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
        const next = stepLiveMatchSim(prev, 0.2, effectiveHome, effectiveAway);
        if (next.status === 'FINISHED') {
          setStage('post');
        }
        return next;
      });
    }, 130);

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
      ? '#0d442b'
      : meta.sportType === 'voleibol'
        ? '#142947'
        : '#3d2412';

  const renderRosterColumn = (
    club: DtClub,
    entities: SimEntity[],
    align: 'left' | 'right'
  ) => (
    <div className="obsidian-card rounded-2xl overflow-hidden">
      <div
        className={`px-4 py-3 border-b border-white/[0.08] flex items-center gap-2.5 bg-[#0c0c10] ${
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
        {entities.map((e) => {
          const hasBall = sim?.ballOwnerId === e.playerId;
          return (
            <div
              key={e.playerId}
              className={`px-3.5 py-2.5 space-y-1.5 transition-colors ${
                hasBall ? 'bg-[#707ef9]/14' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-200 truncate">
                  <span className="font-mono text-zinc-500 mr-1.5">#{e.dorsal}</span>
                  {e.name.split(' ')[0]}
                  {e.goalsOrPoints > 0 && (
                    <span className="ml-1.5 text-[10px] font-mono text-amber-300 tabular-nums">
                      ({e.goalsOrPoints})
                    </span>
                  )}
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
          );
        })}
      </div>
    </div>
  );

  const renderCourtMarkings = () => {
    if (meta.sportType === 'futbol7') {
      return (
        <>
          {/* Alternating mowed turf stripes */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <rect
              key={i}
              x={3 + i * 11.75}
              y="3"
              width="11.75"
              height="56"
              fill={i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)'}
            />
          ))}
          {/* Outer lines */}
          <rect
            x="3"
            y="3"
            width="94"
            height="56"
            fill="none"
            stroke="rgba(255,255,255,0.48)"
            strokeWidth="0.6"
          />
          {/* Halfway line & center circle */}
          <line
            x1="50"
            y1="3"
            x2="50"
            y2="59"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="0.55"
          />
          <circle
            cx="50"
            cy="31"
            r="7.2"
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="0.55"
          />
          <circle cx="50" cy="31" r="0.7" fill="rgba(255,255,255,0.65)" />
          {/* Left penalty & goal box */}
          <rect
            x="3"
            y="16"
            width="12.5"
            height="30"
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="0.5"
          />
          <rect
            x="3"
            y="22.5"
            width="4.5"
            height="17"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="0.45"
          />
          <circle cx="11.5" cy="31" r="0.55" fill="rgba(255,255,255,0.55)" />
          <path
            d="M 15.5 25 A 6.5 6.5 0 0 1 15.5 37"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="0.45"
          />
          {/* Right penalty & goal box */}
          <rect
            x="84.5"
            y="16"
            width="12.5"
            height="30"
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="0.5"
          />
          <rect
            x="92.5"
            y="22.5"
            width="4.5"
            height="17"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="0.45"
          />
          <circle cx="88.5" cy="31" r="0.55" fill="rgba(255,255,255,0.55)" />
          <path
            d="M 84.5 25 A 6.5 6.5 0 0 0 84.5 37"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="0.45"
          />
          {/* Left & Right Goals with net fill */}
          <rect
            x="0.8"
            y="24.2"
            width="2.2"
            height="13.6"
            fill="rgba(255,255,255,0.12)"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="0.55"
          />
          <rect
            x="97"
            y="24.2"
            width="2.2"
            height="13.6"
            fill="rgba(255,255,255,0.12)"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="0.55"
          />
        </>
      );
    }

    if (meta.sportType === 'voleibol') {
      return (
        <>
          <rect
            x="6"
            y="5"
            width="88"
            height="52"
            fill="#9b562c"
            fillOpacity="0.42"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="0.65"
          />
          {/* 3-meter attack lines */}
          <line
            x1="35"
            y1="5"
            x2="35"
            y2="57"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="0.45"
          />
          <line
            x1="65"
            y1="5"
            x2="65"
            y2="57"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="0.45"
          />
          {/* Central net */}
          <line
            x1="50"
            y1="3"
            x2="50"
            y2="59"
            stroke="#ffffff"
            strokeWidth="0.9"
            strokeDasharray="1.6 1.2"
          />
          <circle cx="50" cy="3.5" r="0.9" fill="#e4e4e7" />
          <circle cx="50" cy="58.5" r="0.9" fill="#e4e4e7" />
        </>
      );
    }

    // Basketball / 3x3 court
    return (
      <>
        <rect
          x="3"
          y="3"
          width="94"
          height="56"
          fill="rgba(217,119,6,0.08)"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="0.6"
        />
        <line
          x1="50"
          y1="3"
          x2="50"
          y2="59"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="0.55"
        />
        <circle
          cx="50"
          cy="31"
          r="6.5"
          fill="rgba(112,126,249,0.16)"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="0.55"
        />
        {/* Left Key & 3pt arc */}
        <rect
          x="3"
          y="21"
          width="15"
          height="20"
          fill="rgba(112,126,249,0.18)"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="0.5"
        />
        <circle
          cx="18"
          cy="31"
          r="5"
          fill="none"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="0.45"
        />
        <path
          d="M 3 10 L 14 10 A 21 21 0 0 1 14 52 L 3 52"
          fill="none"
          stroke="rgba(255,255,255,0.48)"
          strokeWidth="0.5"
        />
        <line x1="5.2" y1="27.5" x2="5.2" y2="34.5" stroke="#ffffff" strokeWidth="0.7" />
        <circle cx="6.7" cy="31" r="1.1" fill="none" stroke="#f97316" strokeWidth="0.55" />

        {/* Right Key & 3pt arc */}
        <rect
          x="82"
          y="21"
          width="15"
          height="20"
          fill="rgba(112,126,249,0.18)"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth="0.5"
        />
        <circle
          cx="82"
          cy="31"
          r="5"
          fill="none"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="0.45"
        />
        <path
          d="M 97 10 L 86 10 A 21 21 0 0 0 86 52 L 97 52"
          fill="none"
          stroke="rgba(255,255,255,0.48)"
          strokeWidth="0.5"
        />
        <line x1="94.8" y1="27.5" x2="94.8" y2="34.5" stroke="#ffffff" strokeWidth="0.7" />
        <circle cx="93.3" cy="31" r="1.1" fill="none" stroke="#f97316" strokeWidth="0.55" />
      </>
    );
  };

  // STAGE 1: PRE-MATCH BRIEFING
  if (stage === 'pre') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
        className="min-h-[80vh] bg-[#050507] text-zinc-100 py-8 px-4"
      >
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="obsidian-card rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-4 text-xs text-zinc-400">
              <div className="flex items-center gap-2.5">
                <img src={LOGO_LIGHT_SVG} alt="Intercarreras UFRO" className="h-5 w-auto opacity-80" />
                <span className="font-mono text-[#c8ceff] uppercase">
                  {match.roundLabel}
                </span>
              </div>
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
              <div className="col-span-1 text-center font-editorial text-lg text-[#c8ceff]">
                vs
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
                  Ambiente encendido en la UFRO: ambos planteles salen con todo desde el primer minuto.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={onCancelBack}
                className="min-h-[46px] px-5 rounded-full border border-white/[0.12] text-xs text-zinc-300 hover:text-white cursor-pointer"
              >
                Volver a Central
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowTacticModal(true)}
                  className="min-h-[46px] px-5 rounded-full bg-[#111117] border border-white/[0.12] hover:border-[#707ef9] text-xs font-medium text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Ajustar táctica (solo este partido)</span>
                </motion.button>
                <motion.button
                  type="button"
                  id="btn-dt-kickoff"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={startLiveMatch}
                  className="min-h-[46px] px-7 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Comenzar partido</span>
                </motion.button>
              </div>
            </div>
          </div>
        </div>

        <AnimatePresence>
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
        </AnimatePresence>
      </motion.div>
    );
  }

  // STAGE 3: POST-MATCH SUMMARY
  if (stage === 'post' && sim) {
    const mvp = [...sim.entities].sort((a, b) => b.rating - a.rating)[0];
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
        className="min-h-[80vh] bg-[#050507] text-zinc-100 py-8 px-4"
      >
        <div className="max-w-3xl mx-auto obsidian-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="flex justify-center">
              <SectionKicker index="FT" label={`Resultado Final · ${match.roundLabel}`} />
            </div>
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

          <motion.button
            type="button"
            id="btn-dt-postmatch-continue"
            whileTap={{ scale: 0.985 }}
            onClick={() => onFinishMatch(match.id, sim)}
            className="w-full min-h-[48px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium cursor-pointer"
          >
            Continuar
          </motion.button>
        </div>
      </motion.div>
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

  const mapX = (x: number) => 3 + (x / 100) * 94;
  const mapY = (y: number) => 3 + (y / 100) * 56;
  const ballSvgX = mapX(sim.ballX);
  const ballSvgY = mapY(sim.ballY);
  const ballRadius =
    sim.phase === 'SHOT_FLIGHT'
      ? 1.75
      : sim.phase === 'PASS_FLIGHT'
        ? 1.5
        : 1.35;

  return (
    <div className="min-h-[82vh] bg-[#050507] text-zinc-100 py-5 px-4">
      <div className="max-w-[1380px] mx-auto space-y-4">
        {/* Top Live Scoreboard */}
        <div className="obsidian-card rounded-2xl px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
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
            <div className="flex items-center gap-2 text-2xl sm:text-3xl font-mono font-semibold text-white tabular-nums">
              <motion.span
                key={`away-${sim.awayScore}`}
                initial={{ scale: 1.35, color: '#c8ceff' }}
                animate={{ scale: 1, color: '#ffffff' }}
                transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
              >
                {sim.awayScore}
              </motion.span>
              <span className="text-zinc-500">—</span>
              <motion.span
                key={`home-${sim.homeScore}`}
                initial={{ scale: 1.35, color: '#c8ceff' }}
                animate={{ scale: 1, color: '#ffffff' }}
                transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
              >
                {sim.homeScore}
              </motion.span>
            </div>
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
              className="relative w-full aspect-[16/10] rounded-2xl border border-white/[0.16] overflow-hidden shadow-2xl"
              style={{ backgroundColor: pitchBg }}
            >
              <svg
                viewBox="0 0 100 62"
                className="w-full h-full"
                aria-label="Simulador visual 2D del partido"
              >
                {renderCourtMarkings()}

                {/* Ball Motion Trail */}
                {sim.ballTrail.length > 1 && (
                  <polyline
                    points={sim.ballTrail
                      .map((pt) => `${mapX(pt.x).toFixed(2)},${mapY(pt.y).toFixed(2)}`)
                      .join(' ')}
                    fill="none"
                    stroke={
                      sim.phase === 'SHOT_FLIGHT'
                        ? 'rgba(251, 191, 36, 0.72)'
                        : 'rgba(255, 255, 255, 0.35)'
                    }
                    strokeWidth={sim.phase === 'SHOT_FLIGHT' ? '0.95' : '0.55'}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {sim.ballTrail.map((pt, idx) => {
                  const opacity = ((idx + 1) / (sim.ballTrail.length + 1)) * 0.45;
                  return (
                    <circle
                      key={idx}
                      cx={mapX(pt.x)}
                      cy={mapY(pt.y)}
                      r={0.55 + (idx / Math.max(1, sim.ballTrail.length)) * 0.5}
                      fill={sim.phase === 'SHOT_FLIGHT' ? '#fbbf24' : '#ffffff'}
                      opacity={opacity}
                    />
                  );
                })}

                {/* Moving Player Dots */}
                {sim.entities.map((e) => {
                  const cx = mapX(e.x);
                  const cy = mapY(e.y);
                  const isHome = e.side === 'home';
                  const hasBall = sim.ballOwnerId === e.playerId;
                  const fill = isHome
                    ? userSide === 'home'
                      ? state.settings.primaryColor
                      : homeClub.primaryColor
                    : userSide === 'away'
                      ? state.settings.primaryColor
                      : '#e4e4e7';
                  const textFill =
                    !isHome && userSide !== 'away' ? '#050507' : '#ffffff';
                  return (
                    <g
                      key={e.playerId}
                      style={{
                        transform: `translate(${cx}px, ${cy}px)`,
                        transition: 'transform 125ms linear',
                      }}
                    >
                      {/* Subtle drop shadow */}
                      <circle cy="0.55" r="2.9" fill="rgba(0,0,0,0.35)" />
                      {/* Active ball carrier ring */}
                      {hasBall && (
                        <circle
                          r="4.1"
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth="0.55"
                          strokeDasharray="1.8 1.2"
                        />
                      )}
                      <circle
                        r="2.85"
                        fill={fill}
                        stroke={hasBall ? '#fbbf24' : '#ffffff'}
                        strokeWidth={hasBall ? '0.6' : '0.45'}
                      />
                      <text
                        y="0.98"
                        textAnchor="middle"
                        fontSize="2.25"
                        fontWeight="700"
                        fill={textFill}
                      >
                        {e.dorsal}
                      </text>
                    </g>
                  );
                })}

                {/* Ball with shadow & dynamic flight size */}
                <g
                  style={{
                    transform: `translate(${ballSvgX}px, ${ballSvgY}px)`,
                    transition: 'transform 115ms linear',
                  }}
                >
                  <circle cy="0.55" r={ballRadius} fill="rgba(0,0,0,0.4)" />
                  <circle
                    r={ballRadius}
                    fill={sim.phase === 'SHOT_FLIGHT' ? '#fde047' : '#fbbf24'}
                    stroke="#050507"
                    strokeWidth="0.35"
                  />
                </g>
              </svg>

              {/* Save / Post / Block Floating Callout */}
              <AnimatePresence>
                {sim.saveFlash && !sim.goalEvent && (
                  <motion.div
                    key={`${sim.saveFlash.text}-${Math.round(sim.saveFlash.x)}`}
                    initial={{ opacity: 0, scale: 0.8, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -8 }}
                    transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-3 py-1 rounded-full bg-[#050507]/90 border border-white/25 text-[11px] font-mono font-semibold tracking-[0.08em] text-amber-300 shadow-lg"
                    style={{
                      left: `${Math.min(82, Math.max(18, sim.saveFlash.x))}%`,
                      top: `${Math.min(82, Math.max(18, sim.saveFlash.y))}%`,
                    }}
                  >
                    {sim.saveFlash.text}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Animated Goal / Triple / Ace Celebration Overlay */}
              <AnimatePresence>
                {sim.goalEvent && (
                  <motion.div
                    key={`goal-${sim.homeScore}-${sim.awayScore}-${sim.goalEvent.scorerName}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#050507]/65 backdrop-blur-[2px]"
                  >
                    {/* Expanding shockwave rings */}
                    <motion.div
                      initial={{ scale: 0.4, opacity: 0.9 }}
                      animate={{ scale: 2.3, opacity: 0 }}
                      transition={{ duration: 1.05, ease: 'easeOut' }}
                      className="absolute w-32 h-32 rounded-full border-2"
                      style={{ borderColor: sim.goalEvent.clubColor }}
                    />
                    <motion.div
                      initial={{ scale: 0.3, opacity: 0.7 }}
                      animate={{ scale: 1.85, opacity: 0 }}
                      transition={{ duration: 0.9, delay: 0.12, ease: 'easeOut' }}
                      className="absolute w-32 h-32 rounded-full border"
                      style={{ borderColor: '#ffffff' }}
                    />

                    {/* Celebration Card */}
                    <motion.div
                      initial={{ scale: 0.78, y: 14, opacity: 0 }}
                      animate={{ scale: 1, y: 0, opacity: 1 }}
                      exit={{ scale: 0.92, opacity: 0 }}
                      transition={{ duration: 0.32, ease: EDITORIAL_EASE }}
                      className="relative px-7 py-5 rounded-3xl bg-[#0c0c10]/95 border border-white/20 text-center space-y-1.5 shadow-2xl max-w-[85%]"
                    >
                      <p
                        className="text-[11px] font-mono uppercase tracking-[0.18em]"
                        style={{ color: '#c8ceff' }}
                      >
                        {sim.goalEvent.clubSigla} · +{sim.goalEvent.points}
                      </p>
                      <p className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
                        <span className="font-editorial text-[#c8ceff]">
                          {sim.goalEvent.label}
                        </span>
                      </p>
                      <p className="text-xs sm:text-sm font-medium text-white">
                        <span className="font-mono text-amber-300 mr-1.5">
                          #{sim.goalEvent.scorerDorsal}
                        </span>
                        {sim.goalEvent.scorerName}
                      </p>
                      {sim.goalEvent.assisterName && (
                        <p className="text-[11px] text-zinc-400">
                          Asistencia: {sim.goalEvent.assisterName}
                        </p>
                      )}
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Live Commentary Ticker */}
            <div className="obsidian-card rounded-xl px-4 py-3 text-xs sm:text-sm text-zinc-200 flex items-center justify-between gap-3">
              <span className="font-medium truncate">{sim.lastBanner}</span>
              <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-500 shrink-0">
                {sim.possessionSide === 'home' ? homeClub.sigla : awayClub.sigla}
              </span>
            </div>

            {/* Bottom Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <motion.button
                type="button"
                id="btn-dt-live-tactics"
                whileTap={{ scale: 0.985 }}
                onClick={() => setShowTacticModal(true)}
                className="min-h-[46px] rounded-full bg-[#0c0c10] hover:bg-white/[0.06] border border-white/[0.12] text-white text-xs sm:text-sm font-medium px-5 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Ajuste táctico</span>
              </motion.button>

              {sim.status === 'PERIOD_BREAK' ? (
                <motion.button
                  type="button"
                  id="btn-dt-next-period"
                  whileTap={{ scale: 0.985 }}
                  onClick={handleContinueNextPeriod}
                  className="min-h-[46px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs sm:text-sm font-medium px-5 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Continuar</span>
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  id="btn-dt-sim-to-end"
                  whileTap={{ scale: 0.985 }}
                  onClick={handleSimToEnd}
                  className="min-h-[46px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs sm:text-sm font-medium px-5 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  <span>Simular hasta el final</span>
                </motion.button>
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
              className={`min-h-[40px] rounded-full text-xs font-medium border cursor-pointer ${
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
              className={`min-h-[40px] rounded-full text-xs font-medium border cursor-pointer ${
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
      <AnimatePresence>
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
      </AnimatePresence>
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
    <ModalBackdrop onClose={onClose} className="z-50 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0c0c10] border border-white/[0.12] overflow-hidden shadow-2xl">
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
                className={`flex-1 min-h-[38px] rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                  mentality === m
                    ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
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
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs border flex items-center justify-between cursor-pointer ${
                      selectedOutId === p.id
                        ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                        : 'bg-[#111117] border-white/[0.06] text-zinc-200'
                    }`}
                  >
                    <span className="truncate">
                      #{p.dorsal} {p.name}
                    </span>
                    <span className="font-mono text-zinc-400 tabular-nums">{p.ovr}</span>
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
                      className="w-full text-left px-3 py-2 rounded-xl text-xs border bg-[#111117] border-white/[0.06] hover:border-emerald-400/50 disabled:opacity-40 text-zinc-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">
                        #{p.dorsal} {p.name} ({p.position})
                      </span>
                      <span className="font-mono text-emerald-400 tabular-nums">
                        {p.ovr}
                      </span>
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
              className="min-h-[40px] px-6 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-medium cursor-pointer"
            >
              Reanudar partido
            </button>
          </div>
        </div>
      </div>
    </ModalBackdrop>
  );
}
