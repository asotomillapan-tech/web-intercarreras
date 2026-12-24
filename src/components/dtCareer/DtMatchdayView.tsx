import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CloudRain,
  Eye,
  FastForward,
  Flame,
  Gauge,
  Link2,
  Megaphone,
  Mic,
  Play,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { LOGO_LIGHT_SVG } from '../../data/ufroSeed';
import { ClubStars } from './ClubStars';
import {
  DT_DISCIPLINE_GROUP_MAP,
  type DtCareerState,
  type DtClub,
  type DtKitPattern,
  type DtMatch,
  type DtMatchBoxScore,
  type DtPlayer,
  type DtTacticalPreset,
  type DtTouchlineShout,
  type DtWeatherType,
  type PenaltyDirection,
} from '../../domain/dtCareer/types';
import {
  applyHalftimeTalk,
  applyIndividualHalftimeTalk,
  applyLiveFormationChange,
  applyLiveInstructionChange,
  applyLivePositionSwap,
  applyLiveSubstitution,
  applyLiveTacticalPreset,
  applyLiveTouchlineShout,
  createLiveMatchSim,
  finishLiveMatchInstantly,
  finishPenaltyShootoutInstantly,
  getTacticalPitchLayout,
  HALFTIME_TALK_META,
  INDIVIDUAL_HALFTIME_TALK_META,
  isKnockoutMatch,
  resumeNextPeriod,
  rollMatchWeather,
  stepLiveMatchSim,
  takePenaltyKick,
  TOUCHLINE_SHOUT_META,
  WEATHER_META,
  type HalftimeTalkType,
  type IndividualHalftimeTalkType,
  type LiveMatchSimState,
  type SimEntity,
} from '../../domain/dtCareer/matchSimEngine';
import {
  buildDefaultTacticalPresets,
  getContrastTextColor,
  getSportFormations,
  resolveNonClashingKitColors,
} from '../../domain/dtCareer/clubValuation';
import {
  getCategoryDisplayLabel,
  getDefaultInstructionForPosition,
  getInstructionCategoryForPosition,
  getSuggestedInstructionsForPosition,
  PLAYER_INSTRUCTIONS_BY_SPORT,
  resolvePlayerInstruction,
} from '../../domain/dtCareer/tacticsCatalog';
import {
  playBallKick,
  playGoalCelebrationSfx,
  playMatchWhistle,
  playSaveThud,
} from '../../domain/dtCareer/matchAudio';
import {
  buildRivalScoutingReport,
  type PressTone,
} from '../../domain/dtCareer/careerExtras';
import { formatCareerDateSpanish } from '../../domain/dtCareer/seasonEngine';
import { TeamCrest } from '../TeamCrest';
import { EDITORIAL_EASE, ModalBackdrop, SectionKicker } from '../MotionPrimitives';
import { DtPenaltyShootoutPanel } from './DtPenaltyShootoutPanel';

interface DtMatchdayViewProps {
  state: DtCareerState;
  match: DtMatch;
  onFinishMatch: (
    matchId: string,
    finalSim: LiveMatchSimState,
    pressTone?: PressTone
  ) => void;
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
  const [matchOnlyFormation, setMatchOnlyFormation] = useState<string>(
    userClub.tactics.formation
  );
  const [matchOnlyMentality, setMatchOnlyMentality] = useState<
    DtClub['tactics']['mentality']
  >(userClub.tactics.mentality);
  const [matchOnlyTasks, setMatchOnlyTasks] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const t of userClub.tactics.specialTasks ?? []) {
      map[t.playerId] = t.instruction ?? t.task ?? '';
    }
    return map;
  });
  const [showTacticModal, setShowTacticModal] = useState(false);
  const [mobileRosterTab, setMobileRosterTab] = useState<'home' | 'away'>('home');
  const [sim, setSim] = useState<LiveMatchSimState | null>(null);
  const [simSpeed, setSimSpeed] = useState<1 | 2>(state.settings.defaultSimSpeed ?? 1);
  const [soundOn, setSoundOn] = useState<boolean>(state.settings.soundEnabled ?? true);
  const [selectedPressTone, setSelectedPressTone] = useState<PressTone | null>(null);
  const [selectedIndTalkPlayerId, setSelectedIndTalkPlayerId] = useState<string | null>(null);
  const prevAudioSnapRef = useRef<{
    totalScore: number;
    status: LiveMatchSimState['status'];
    phase: LiveMatchSimState['phase'];
    hasSave: boolean;
  } | null>(null);

  // Guaranteed non-clashing home & away kit colors
  const resolvedKits = useMemo(() => {
    const homePrimary =
      userSide === 'home' ? state.settings.primaryColor : homeClub.primaryColor;
    const awayPrimary =
      userSide === 'away' ? state.settings.primaryColor : awayClub.primaryColor;
    const awayAlternate =
      userSide === 'away'
        ? state.settings.awayColor ?? awayClub.awayColor
        : awayClub.awayColor;
    return resolveNonClashingKitColors({
      homePrimary,
      awayPrimary,
      awayAlternate,
    });
  }, [
    userSide,
    state.settings.primaryColor,
    state.settings.awayColor,
    homeClub.primaryColor,
    awayClub.primaryColor,
    awayClub.awayColor,
  ]);

  const homeInk = useMemo(
    () => getContrastTextColor(resolvedKits.homeColor),
    [resolvedKits.homeColor]
  );
  const awayInk = useMemo(
    () => getContrastTextColor(resolvedKits.awayColor),
    [resolvedKits.awayColor]
  );
  const homePattern: DtKitPattern =
    userSide === 'home' ? state.settings.kitPattern ?? 'solid' : homeClub.kitPattern ?? 'solid';
  const awayPattern: DtKitPattern =
    userSide === 'away' ? state.settings.kitPattern ?? 'solid' : awayClub.kitPattern ?? 'solid';
  const venueName =
    userSide === 'home'
      ? state.settings.stadiumName || homeClub.stadiumName || 'Cancha Campus Andrés Bello'
      : homeClub.stadiumName || 'Cancha Campus Andrés Bello';
  const activeFanChant =
    state.settings.fanChant || userClub.fanChant || `¡Vamos ${userClub.sigla}!`;

  const userFullSquad = useMemo(
    () => state.players.filter((p) => p.teamId === userClub.id),
    [state.players, userClub.id]
  );

  const preWeather = useMemo<DtWeatherType>(
    () => rollMatchWeather(match, meta.sportType),
    [match, meta.sportType]
  );

  const scouting = useMemo(
    () => buildRivalScoutingReport(state, match),
    [state, match]
  );

  const quickPresets = useMemo<DtTacticalPreset[]>(() => {
    if (userClub.tactics.presets && userClub.tactics.presets.length > 0) {
      return userClub.tactics.presets;
    }
    return buildDefaultTacticalPresets(
      meta.sportType,
      userClub.tactics.formation,
      userClub.tactics.specialTasks
    );
  }, [userClub.tactics, meta.sportType]);

  const [activePresetId, setActivePresetId] = useState<string | null>(
    () => userClub.tactics.activePresetId ?? null
  );

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [stage]);

  // Trigger optional Web Audio SFX on key live match transitions
  useEffect(() => {
    if (!sim || !soundOn) {
      if (sim) {
        prevAudioSnapRef.current = {
          totalScore: sim.homeScore + sim.awayScore,
          status: sim.status,
          phase: sim.phase,
          hasSave: Boolean(sim.saveFlash),
        };
      }
      return;
    }
    const prev = prevAudioSnapRef.current;
    const totalScore = sim.homeScore + sim.awayScore;
    if (prev) {
      if (totalScore > prev.totalScore) {
        playGoalCelebrationSfx();
      } else if (sim.status === 'FINISHED' && prev.status !== 'FINISHED') {
        playMatchWhistle('long');
      } else if (sim.status === 'PERIOD_BREAK' && prev.status === 'PLAYING') {
        playMatchWhistle('double');
      } else if (sim.saveFlash && !prev.hasSave) {
        playSaveThud();
      } else if (
        (sim.phase === 'SHOT_FLIGHT' || sim.phase === 'PASS_FLIGHT') &&
        prev.phase !== sim.phase
      ) {
        playBallKick();
      }
    }
    prevAudioSnapRef.current = {
      totalScore,
      status: sim.status,
      phase: sim.phase,
      hasSave: Boolean(sim.saveFlash),
    };
  }, [sim, soundOn]);

  const startLiveMatch = () => {
    const homeStarters =
      userSide === 'home' ? matchOnlyStarters : pickInitialStarters(homeClub);
    const awayStarters =
      userSide === 'away' ? matchOnlyStarters : pickInitialStarters(awayClub);

    const matchSpecialTasks = Object.entries(matchOnlyTasks)
      .filter(([, inst]) => Boolean(inst))
      .map(([playerId, instruction]) => ({ playerId, instruction }));

    const initialSim = createLiveMatchSim({
      match,
      sportType: meta.sportType,
      homeClub:
        userSide === 'home'
          ? {
              ...homeClub,
              primaryColor: resolvedKits.homeColor,
              tactics: {
                ...homeClub.tactics,
                formation: matchOnlyFormation,
                mentality: matchOnlyMentality,
                specialTasks: matchSpecialTasks,
              },
            }
          : { ...homeClub, primaryColor: resolvedKits.homeColor },
      awayClub:
        userSide === 'away'
          ? {
              ...awayClub,
              primaryColor: resolvedKits.awayColor,
              tactics: {
                ...awayClub.tactics,
                formation: matchOnlyFormation,
                mentality: matchOnlyMentality,
                specialTasks: matchSpecialTasks,
              },
            }
          : { ...awayClub, primaryColor: resolvedKits.awayColor },
      homeStarters,
      awayStarters,
      periodDurationSeconds: state.settings.periodDurationSeconds,
      allowDraw: !isKnockoutMatch(match),
    });
    prevAudioSnapRef.current = {
      totalScore: 0,
      status: 'PLAYING',
      phase: initialSim.phase,
      hasSave: false,
    };
    if (soundOn) playMatchWhistle('short');
    setSim(initialSim);
    setStage('live');
  };

  // Smooth 1x (130ms) or 2x (65ms) 2D tactical match simulation loop
  useEffect(() => {
    if (stage !== 'live' || !sim || sim.status !== 'PLAYING' || showTacticModal) return;
    const effectiveHome: DtClub =
      userSide === 'home'
        ? {
            ...homeClub,
            primaryColor: resolvedKits.homeColor,
            tactics: { ...homeClub.tactics, mentality: matchOnlyMentality },
          }
        : { ...homeClub, primaryColor: resolvedKits.homeColor };
    const effectiveAway: DtClub =
      userSide === 'away'
        ? {
            ...awayClub,
            primaryColor: resolvedKits.awayColor,
            tactics: { ...awayClub.tactics, mentality: matchOnlyMentality },
          }
        : { ...awayClub, primaryColor: resolvedKits.awayColor };

    const tickMs = simSpeed === 2 ? 65 : 130;
    const id = window.setInterval(() => {
      setSim((prev) => {
        if (!prev || prev.status !== 'PLAYING') return prev;
        return stepLiveMatchSim(prev, 0.2, effectiveHome, effectiveAway);
      });
    }, tickMs);

    return () => window.clearInterval(id);
  }, [
    stage,
    sim?.status,
    showTacticModal,
    homeClub,
    awayClub,
    userSide,
    matchOnlyMentality,
    simSpeed,
    resolvedKits.homeColor,
    resolvedKits.awayColor,
  ]);

  useEffect(() => {
    if (stage === 'live' && sim?.status === 'FINISHED') {
      setStage('post');
    }
  }, [stage, sim?.status]);

  const handleSimToEnd = () => {
    if (!sim) return;
    const finished = finishLiveMatchInstantly(sim, homeClub, awayClub, Math.random, true);
    if (finished.status === 'PENALTY_SHOOTOUT') {
      if (soundOn) playMatchWhistle('double');
      setSim(finished);
      return;
    }
    if (soundOn) playMatchWhistle('long');
    setSim(finished);
    setStage('post');
  };

  const handlePenaltyKick = (choice: { aim?: PenaltyDirection; keeperDive?: PenaltyDirection }) => {
    setSim((prev) => {
      if (!prev || prev.status !== 'PENALTY_SHOOTOUT') return prev;
      return takePenaltyKick(prev, homeClub, awayClub, choice);
    });
  };

  const handleSimRemainingPenalties = () => {
    setSim((prev) => {
      if (!prev || prev.status !== 'PENALTY_SHOOTOUT') return prev;
      return finishPenaltyShootoutInstantly(prev, homeClub, awayClub);
    });
  };

  const handleContinueNextPeriod = () => {
    if (!sim) return;
    if (soundOn) playMatchWhistle('short');
    setSelectedIndTalkPlayerId(null);
    setSim(resumeNextPeriod(sim));
  };

  const handleHalftimeTalk = (talk: HalftimeTalkType) => {
    if (!sim || sim.halftimeTalkUsed) return;
    setSim((prev) => (prev ? applyHalftimeTalk(prev, userSide, talk) : prev));
  };

  const handleIndividualHalftimeTalk = (
    playerId: string,
    talk: IndividualHalftimeTalkType
  ) => {
    if (!sim || sim.status !== 'PERIOD_BREAK') return;
    setSim((prev) =>
      prev ? applyIndividualHalftimeTalk(prev, userSide, playerId, talk) : prev
    );
    setSelectedIndTalkPlayerId(null);
  };

  const reconcilePreMatchTasks = (
    nextStarters: DtPlayer[],
    nextFormation: string,
    prevTasks: Record<string, string>
  ): Record<string, string> => {
    const nextSlots = getTacticalPitchLayout(
      meta.sportType,
      nextFormation,
      nextStarters.length
    );
    const updated: Record<string, string> = { ...prevTasks };
    nextStarters.forEach((p, idx) => {
      const slotRoleGroup = nextSlots[idx]?.roleGroup;
      updated[p.id] = resolvePlayerInstruction(
        meta.sportType,
        prevTasks[p.id],
        p.position,
        slotRoleGroup,
        idx
      ).id;
    });
    return updated;
  };

  const handleInMatchSub = (outPlayerId: string, inPlayer: DtPlayer) => {
    if (stage === 'pre') {
      const nextStarters = matchOnlyStarters.map((p) =>
        p.id === outPlayerId ? inPlayer : p
      );
      setMatchOnlyStarters(nextStarters);
      setMatchOnlyTasks((prev) =>
        reconcilePreMatchTasks(nextStarters, matchOnlyFormation, prev)
      );
      return;
    }
    if (sim) {
      setSim((prev) =>
        prev
          ? applyLiveSubstitution(
              prev,
              userSide,
              outPlayerId,
              inPlayer,
              matchOnlyTasks[inPlayer.id]
            )
          : prev
      );
    }
  };

  const handleInMatchSwapStarters = (playerAId: string, playerBId: string) => {
    if (stage === 'pre') {
      const nextStarters = [...matchOnlyStarters];
      const idxA = nextStarters.findIndex((p) => p.id === playerAId);
      const idxB = nextStarters.findIndex((p) => p.id === playerBId);
      if (idxA >= 0 && idxB >= 0) {
        [nextStarters[idxA], nextStarters[idxB]] = [
          nextStarters[idxB],
          nextStarters[idxA],
        ];
      }
      setMatchOnlyStarters(nextStarters);
      setMatchOnlyTasks((prev) =>
        reconcilePreMatchTasks(nextStarters, matchOnlyFormation, prev)
      );
      return;
    }
    if (sim) {
      setSim((prev) =>
        prev ? applyLivePositionSwap(prev, userSide, playerAId, playerBId) : prev
      );
    }
  };

  const handleInMatchFormationChange = (nextFormation: string) => {
    setMatchOnlyFormation(nextFormation);
    if (stage === 'pre') {
      setMatchOnlyTasks((prev) =>
        reconcilePreMatchTasks(matchOnlyStarters, nextFormation, prev)
      );
    }
    if (stage === 'live' && sim) {
      setSim((prev) =>
        prev ? applyLiveFormationChange(prev, userSide, nextFormation) : prev
      );
    }
  };

  const handleInMatchInstructionChange = (playerId: string, instructionId: string) => {
    setMatchOnlyTasks((prev) => ({ ...prev, [playerId]: instructionId }));
    if (stage === 'live' && sim) {
      setSim((prev) =>
        prev ? applyLiveInstructionChange(prev, userSide, playerId, instructionId) : prev
      );
    }
  };

  const handleQuickPreset = (preset: DtTacticalPreset) => {
    setActivePresetId(preset.id);
    setMatchOnlyFormation(preset.formation);
    setMatchOnlyMentality(preset.mentality);
    if (preset.specialTasks && preset.specialTasks.length > 0) {
      const nextTasks: Record<string, string> = { ...matchOnlyTasks };
      for (const t of preset.specialTasks) {
        nextTasks[t.playerId] = t.instruction ?? t.task ?? '';
      }
      setMatchOnlyTasks(nextTasks);
    }
    if (stage === 'live' && sim) {
      setSim((prev) => (prev ? applyLiveTacticalPreset(prev, userSide, preset) : prev));
    }
  };

  const handleTouchlineShout = (shout: DtTouchlineShout) => {
    if (!sim || sim.status !== 'PLAYING') return;
    setSim((prev) => (prev ? applyLiveTouchlineShout(prev, userSide, shout) : prev));
  };

  const renderWeatherIcon = (weather: DtWeatherType, className = 'w-3.5 h-3.5') => {
    if (weather === 'LLUVIA') return <CloudRain className={`${className} text-sky-400`} />;
    if (weather === 'VIENTO_SUR') return <Wind className={`${className} text-cyan-300`} />;
    if (weather === 'CANCHA_RAPIDA') return <Zap className={`${className} text-amber-300`} />;
    return <Sun className={`${className} text-amber-300`} />;
  };

  const renderBoxScore = (stats: DtMatchBoxScore, compact = false) => {
    const hXg = Number((stats.home.xg ?? stats.home.shotsOnTarget * 0.28 + Math.max(0, stats.home.shots - stats.home.shotsOnTarget) * 0.08).toFixed(2));
    const aXg = Number((stats.away.xg ?? stats.away.shotsOnTarget * 0.28 + Math.max(0, stats.away.shots - stats.away.shotsOnTarget) * 0.08).toFixed(2));
    const momentum = stats.momentumTimeline ?? [];
    const rows = [
      { label: 'Goles esperados (xG)', h: hXg.toFixed(2), a: aXg.toFixed(2), hVal: hXg, aVal: aXg },
      { label: 'Posesión', h: `${stats.home.possessionPct}%`, a: `${stats.away.possessionPct}%`, hVal: stats.home.possessionPct, aVal: stats.away.possessionPct },
      { label: 'Remates (al arco)', h: `${stats.home.shots} (${stats.home.shotsOnTarget})`, a: `${stats.away.shots} (${stats.away.shotsOnTarget})`, hVal: stats.home.shots, aVal: stats.away.shots },
      { label: 'Atajadas', h: String(stats.home.saves), a: String(stats.away.saves), hVal: stats.home.saves, aVal: stats.away.saves },
      { label: 'Pases completados', h: String(stats.home.passesCompleted), a: String(stats.away.passesCompleted), hVal: stats.home.passesCompleted, aVal: stats.away.passesCompleted },
      { label: 'Intercepciones', h: String(stats.home.interceptions), a: String(stats.away.interceptions), hVal: stats.home.interceptions, aVal: stats.away.interceptions },
      { label: 'Córners', h: String(stats.home.corners), a: String(stats.away.corners), hVal: stats.home.corners, aVal: stats.away.corners },
      { label: 'Tarjetas (A / R)', h: `${stats.home.yellowCards} / ${stats.home.redCards}`, a: `${stats.away.yellowCards} / ${stats.away.redCards}`, hVal: stats.home.yellowCards + stats.home.redCards * 3, aVal: stats.away.yellowCards + stats.away.redCards * 3 },
    ];
    return (
      <div className={`rounded-2xl bg-[#111117] border border-white/[0.08] ${compact ? 'p-3.5' : 'p-4 sm:p-5'} space-y-2.5`}>
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
          <span className="text-[11px] font-mono font-semibold text-white">{homeClub.sigla}</span>
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 inline-flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#a5b0ff]" />
            <span>{compact ? 'Box Score en vivo' : 'Estadísticas del partido'}</span>
          </span>
          <span className="text-[11px] font-mono font-semibold text-white">{awayClub.sigla}</span>
        </div>
        <div className="space-y-2">
          {rows.map((r) => {
            const total = Math.max(0.01, r.hVal + r.aVal);
            const hPct = r.hVal === 0 && r.aVal === 0 ? 50 : Math.round((r.hVal / total) * 100);
            return (
              <div key={r.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-zinc-200 w-16 text-left">{r.h}</span>
                  <span className="text-zinc-500 font-sans text-[11px] text-center">{r.label}</span>
                  <span className="text-zinc-200 w-16 text-right">{r.a}</span>
                </div>
                <div className="h-1 rounded-full bg-white/[0.06] overflow-hidden flex">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${hPct}%`, backgroundColor: resolvedKits.homeColor }}
                  />
                  <div
                    className="h-full transition-all flex-1"
                    style={{ backgroundColor: resolvedKits.awayColor, opacity: 0.85 }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {momentum.length > 0 && (
          <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-zinc-500">
              <span>Momentum ({homeClub.sigla} ↑ / {awayClub.sigla} ↓)</span>
            </div>
            <div className="h-8 rounded-lg bg-white/[0.03] px-1 flex items-center gap-0.5 overflow-hidden">
              {momentum.map((val, idx) => {
                const h = Math.max(12, Math.min(100, Math.abs(val)));
                return (
                  <div key={idx} className="flex-1 h-full flex flex-col justify-center">
                    <div
                      className="w-full rounded-sm transition-all"
                      style={{
                        height: `${Math.round(h * 0.45)}%`,
                        backgroundColor: val >= 0 ? resolvedKits.homeColor : resolvedKits.awayColor,
                        alignSelf: val >= 0 ? 'flex-end' : 'flex-start',
                        marginTop: val >= 0 ? 0 : '50%',
                        marginBottom: val >= 0 ? '50%' : 0,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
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
            {align === 'left' ? 'Local' : 'Visita'}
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
                e.sentOff ? 'opacity-45 bg-rose-500/8' : hasBall ? 'bg-[#707ef9]/14' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-200 truncate flex items-center gap-1 min-w-0">
                  <span className="font-mono text-zinc-500 shrink-0">#{e.dorsal}</span>
                  <span className="truncate">{e.name.split(' ')[0]}</span>
                  {e.goalsOrPoints > 0 && (
                    <span className="text-[10px] font-mono text-amber-300 tabular-nums shrink-0">
                      ({e.goalsOrPoints})
                    </span>
                  )}
                  {(e.yellowCards ?? 0) === 1 && !e.sentOff && (
                    <span
                      className="inline-block w-2 h-2.5 rounded-[2px] bg-amber-400 shrink-0"
                      title="Tarjeta amarilla"
                    />
                  )}
                  {e.sentOff && (
                    <span
                      className="text-[9px] font-mono font-bold px-1 rounded bg-rose-500/25 text-rose-300 border border-rose-500/40 shrink-0"
                      title="Expulsado"
                    >
                      EXP
                    </span>
                  )}
                  {e.injuredOut && !e.sentOff && (
                    <span
                      className="text-[9px] font-mono font-bold px-1 rounded bg-amber-500/20 text-amber-200 border border-amber-400/40 shrink-0"
                      title="Molestia física en cancha"
                    >
                      LES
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
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-zinc-400">
                  <span>Local</span>
                  <span aria-hidden="true">·</span>
                  <ClubStars strengthOvr={homeClub.strengthOvr} allClubs={state.clubs} size="xs" showNumeric />
                </div>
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
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-zinc-400">
                  <span>Visita</span>
                  <span aria-hidden="true">·</span>
                  <ClubStars strengthOvr={awayClub.strengthOvr} allClubs={state.clubs} size="xs" showNumeric />
                </div>
              </div>
            </div>

            {match.isClassic && (
              <div className="rounded-2xl bg-amber-400/10 border border-amber-400/30 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-amber-200 font-medium">
                  <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Clásico de Facultad · Impacto x2 en directiva e hinchada</span>
                </div>
                <span className="text-[10px] font-mono uppercase text-amber-300 shrink-0">
                  ALTA TENSIÓN
                </span>
              </div>
            )}

            {isKnockoutMatch(match) && (
              <div className="rounded-2xl bg-[#707ef9]/10 border border-[#707ef9]/35 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#c8ceff] font-medium">
                  <Trophy className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                  <span>
                    {meta.sportType === 'futbol7'
                      ? 'Eliminación directa · Definición por penales en caso de empate'
                      : meta.sportType === 'voleibol'
                        ? 'Eliminación directa · Al mejor de 3 sets'
                        : 'Eliminación directa · Prórroga en caso de empate'}
                  </span>
                </div>
                <span className="text-[10px] font-mono uppercase text-[#a5b0ff] shrink-0">
                  SIN EMPATE
                </span>
              </div>
            )}

            {/* Match Metadata + Temuco Weather + Non-Clashing Kit Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex items-center gap-3">
                <Users className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                <div className="min-w-0">
                  <p className="text-zinc-500 truncate">{venueName}</p>
                  <p className="text-white font-mono tabular-nums">
                    {match.attendance} en galería
                  </p>
                  {userSide === 'home' && (
                    <p className="text-[10px] text-emerald-300 mt-0.5">
                      Localía activa · {state.settings.fanClubName}
                    </p>
                  )}
                </div>
              </div>
              <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex items-center gap-3">
                {renderWeatherIcon(preWeather, 'w-4 h-4 shrink-0')}
                <div className="min-w-0">
                  <p className="text-zinc-500">Clima Temuco</p>
                  <p className="text-white font-medium truncate">
                    {WEATHER_META[preWeather].label}
                  </p>
                  <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                    {WEATHER_META[preWeather].detail}
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-zinc-500">Equipaciones</p>
                  <p className="text-zinc-200 mt-0.5 truncate">
                    {resolvedKits.awayUsedAlternate
                      ? `${awayClub.sigla} alternativa`
                      : 'Contraste óptimo'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="w-6 h-6 rounded-full border border-white/40 flex items-center justify-center text-[9px] font-mono font-bold"
                    style={{ backgroundColor: resolvedKits.homeColor, color: homeInk }}
                    title={`Local: ${homeClub.sigla}`}
                  >
                    L
                  </span>
                  <span
                    className="w-6 h-6 rounded-full border border-white/40 flex items-center justify-center text-[9px] font-mono font-bold"
                    style={{ backgroundColor: resolvedKits.awayColor, color: awayInk }}
                    title={`Visita: ${awayClub.sigla}`}
                  >
                    V
                  </span>
                </div>
              </div>
            </div>

            {/* Pre-Match Rival Scouting Report */}
            {scouting && (
              <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-white">
                    <Eye className="w-4 h-4 text-[#a5b0ff]" />
                    <span>Informe de Scouting · {scouting.rivalClub.nombre}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400 tabular-nums">
                    <span>
                      H2H: {scouting.h2h.wins}G-{scouting.h2h.draws}E-{scouting.h2h.losses}P
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-xl bg-[#0c0c10] border border-white/[0.06] p-3">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Esquema probable</p>
                    <p className="text-white font-medium mt-0.5">
                      {scouting.probableFormation} · {scouting.mentality}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0c0c10] border border-white/[0.06] p-3">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Racha reciente</p>
                    <div className="flex items-center gap-1 mt-1">
                      {scouting.last5Form.length === 0 ? (
                        <span className="text-zinc-500 text-[11px]">Debut de temporada</span>
                      ) : (
                        scouting.last5Form.map((f, idx) => (
                          <span
                            key={idx}
                            className={`w-5 h-5 rounded-md text-[10px] font-mono font-semibold flex items-center justify-center ${
                              f === 'G'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : f === 'E'
                                  ? 'bg-zinc-500/20 text-zinc-300 border border-white/10'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {f}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0c0c10] border border-white/[0.06] p-3">
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Jugador a marcar</p>
                    {scouting.starPlayer ? (
                      <p className="text-white font-medium mt-0.5 truncate flex items-center gap-1.5">
                        <span className="truncate">{scouting.starPlayer.name}</span>
                        <span className="font-mono text-[10px] text-[#c8ceff] shrink-0">
                          {scouting.starPlayer.ovr}
                        </span>
                        {scouting.isTotyThreat && (
                          <span className="text-[9px] font-mono px-1 rounded bg-amber-400/20 text-amber-300 border border-amber-400/40 shrink-0">
                            TOTY
                          </span>
                        )}
                      </p>
                    ) : (
                      <p className="text-zinc-500 mt-0.5">Sin datos</p>
                    )}
                  </div>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed border-t border-white/[0.06] pt-2.5">
                  <span className="text-[#c8ceff] font-medium">Clave táctica:</span> {scouting.keyTip}
                </p>
              </div>
            )}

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
              title="Pizarra táctica previa (solo para este partido)"
              sportType={meta.sportType}
              primaryColor={userSide === 'home' ? resolvedKits.homeColor : resolvedKits.awayColor}
              formation={matchOnlyFormation}
              starters={matchOnlyStarters}
              fullSquad={userFullSquad}
              mentality={matchOnlyMentality}
              instructionsByPlayer={matchOnlyTasks}
              onChangeFormation={handleInMatchFormationChange}
              onChangeMentality={setMatchOnlyMentality}
              onChangeInstruction={handleInMatchInstructionChange}
              onSwapStarters={handleInMatchSwapStarters}
              onSub={handleInMatchSub}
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

            {sim.penaltyShootout?.winnerSide && (
              <div className="rounded-2xl bg-[#707ef9]/14 border border-[#707ef9]/40 px-4 py-3 inline-flex flex-col items-center gap-1 mx-auto">
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#c8ceff]">
                  Definición por Penales{sim.penaltyShootout.suddenDeath ? ' · Muerte súbita' : ''}
                </p>
                <p className="text-lg font-mono font-semibold text-white tabular-nums">
                  {homeClub.sigla} {sim.penaltyShootout.homeScore} — {sim.penaltyShootout.awayScore}{' '}
                  {awayClub.sigla}
                </p>
                <p className="text-xs text-emerald-300">
                  Avanza{' '}
                  {sim.penaltyShootout.winnerSide === 'home' ? homeClub.nombre : awayClub.nombre}
                </p>
              </div>
            )}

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
            <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-amber-400" />
                <div>
                  <p className="text-[11px] text-zinc-500">Figura del Partido</p>
                  <p className="text-sm font-medium text-white">{mvp.name}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
                  {renderWeatherIcon(sim.weather, 'w-3.5 h-3.5')}
                  <span>{WEATHER_META[sim.weather].shortLabel}</span>
                </span>
                <span className="text-lg font-mono font-semibold text-[#c8ceff] tabular-nums">
                  {mvp.rating.toFixed(1)}
                </span>
              </div>
            </div>
          )}

          {sim.stats && renderBoxScore(sim.stats, false)}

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

          {/* Post-Match Press Conference to @notintercarreras */}
          {match.competition !== 'DESPEDIDA' && (
            <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#a5b0ff]" />
                  <p className="text-xs font-medium text-white">
                    Zona Mixta · Declaración a @notintercarreras
                  </p>
                </div>
                <span className="text-[10px] font-mono text-zinc-500 uppercase">
                  Opcional · Publica noticia
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      tone: 'humble' as PressTone,
                      title: 'Humilde y autocrítico',
                      effect: '+Moral · +Directiva',
                    },
                    {
                      tone: 'confident' as PressTone,
                      title: 'Confiado y picante',
                      effect: 'Viral si ganas · Riesgo si pierdes',
                    },
                    {
                      tone: 'praise-fans' as PressTone,
                      title: 'Dedicar a la barra',
                      effect: '+Hinchada · +Moral',
                    },
                  ] as const
                ).map((item) => {
                  const active = selectedPressTone === item.tone;
                  return (
                    <button
                      key={item.tone}
                      type="button"
                      id={`btn-dt-press-${item.tone}`}
                      onClick={() =>
                        setSelectedPressTone((prev) =>
                          prev === item.tone ? null : item.tone
                        )
                      }
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#707ef9]/22 border-[#707ef9] text-white'
                          : 'bg-[#0c0c10] border-white/[0.08] hover:border-white/25 text-zinc-200'
                      }`}
                    >
                      <p className="text-xs font-medium">{item.title}</p>
                      <p className="text-[10px] text-zinc-400 mt-1">{item.effect}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <motion.button
            type="button"
            id="btn-dt-postmatch-continue"
            whileTap={{ scale: 0.985 }}
            onClick={() =>
              onFinishMatch(match.id, sim, selectedPressTone ?? undefined)
            }
            className="w-full min-h-[48px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium cursor-pointer"
          >
            {selectedPressTone ? 'Publicar declaración y continuar' : 'Continuar'}
          </motion.button>
        </div>
      </motion.div>
    );
  }

  // STAGE 2: LIVE 2D VISUAL MATCH SIMULATOR (OR PENALTY SHOOTOUT)
  if (!sim) return null;

  if (sim.status === 'PENALTY_SHOOTOUT' || (stage === 'live' && sim.penaltyShootout?.finished)) {
    return (
      <DtPenaltyShootoutPanel
        sim={sim}
        homeClub={homeClub}
        awayClub={awayClub}
        homeColor={resolvedKits.homeColor}
        awayColor={resolvedKits.awayColor}
        userSide={userSide}
        roundLabel={match.roundLabel}
        soundOn={soundOn}
        onTakeKick={handlePenaltyKick}
        onSimulateRest={handleSimRemainingPenalties}
        onProceedToPost={() => setStage('post')}
      />
    );
  }

  const homeEntities = sim.entities.filter((e) => e.side === 'home');
  const awayEntities = sim.entities.filter((e) => e.side === 'away');
  const userLiveEntities = [...(userSide === 'home' ? homeEntities : awayEntities)].sort(
    (a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0)
  );
  const currentStartersForModal = userLiveEntities
    .map((e) => userFullSquad.find((p) => p.id === e.playerId))
    .filter((p): p is DtPlayer => Boolean(p));
  const liveFitnessByPlayer: Record<string, number> = {};
  const liveInstructionsByPlayer: Record<string, string> = { ...matchOnlyTasks };
  for (const e of userLiveEntities) {
    liveFitnessByPlayer[e.playerId] = Math.round(e.fitness);
    if (e.instructionId) liveInstructionsByPlayer[e.playerId] = e.instructionId;
  }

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
        {/* Top Live Scoreboard + Speed & Audio Controls */}
        <div className="obsidian-card rounded-2xl px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-3 h-3 rounded-full border border-white/50 shrink-0"
              style={{ backgroundColor: resolvedKits.homeColor }}
            />
            <TeamCrest
              escudo={homeClub.escudo}
              sigla={homeClub.sigla}
              nombre={homeClub.nombre}
              size="xs"
            />
            <span className="text-xs sm:text-sm font-medium text-white truncate max-w-[100px] sm:max-w-[160px]">
              {homeClub.sigla}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-2xl sm:text-3xl font-mono font-semibold text-white tabular-nums">
              <motion.span
                key={`home-${sim.homeScore}`}
                initial={{ scale: 1.35, color: '#c8ceff' }}
                animate={{ scale: 1, color: '#ffffff' }}
                transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
              >
                {sim.homeScore}
              </motion.span>
              <span className="text-zinc-500">—</span>
              <motion.span
                key={`away-${sim.awayScore}`}
                initial={{ scale: 1.35, color: '#c8ceff' }}
                animate={{ scale: 1, color: '#ffffff' }}
                transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
              >
                {sim.awayScore}
              </motion.span>
            </div>
            <div className="text-left border-l border-white/[0.12] pl-3">
              <p className="text-[11px] font-mono text-[#c8ceff] uppercase tabular-nums flex items-center gap-2">
                <span>
                  {meta.periodLabel} {sim.period}/{sim.totalPeriods}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-zinc-300">
                  {renderWeatherIcon(sim.weather, 'w-3 h-3')}
                  <span className="hidden sm:inline">{WEATHER_META[sim.weather].shortLabel}</span>
                </span>
              </p>
              <p className="text-xs font-mono text-zinc-400 tabular-nums">
                {meta.sportType === 'voleibol'
                  ? `Set ${sim.currentSetPoints.home}-${sim.currentSetPoints.away}`
                  : `00:${String(remainingSec).padStart(2, '0')}`}
                {sim.homeFanBoost > 0 && (
                  <span className="ml-2 text-[10px] text-emerald-300/90 hidden sm:inline">
                    Local +{sim.homeFanBoost.toFixed(1)}
                  </span>
                )}
                {(() => {
                  const userChem = userSide === 'home' ? sim.homeChemistry : sim.awayChemistry;
                  if (!userChem) return null;
                  return (
                    <span
                      title={`Química titular ${userChem.score}/100 (+${userChem.ovrBonus.toFixed(1)} OVR efectivo)`}
                      className="ml-2 text-[10px] text-sky-300/90 hidden md:inline-flex items-center gap-0.5"
                    >
                      <Link2 className="w-2.5 h-2.5" />
                      Quím {userChem.score}
                      {userChem.ovrBonus > 0 ? ` (+${userChem.ovrBonus.toFixed(1)})` : ''}
                    </span>
                  );
                })()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs sm:text-sm font-medium text-white truncate max-w-[100px] sm:max-w-[160px]">
              {awayClub.sigla}
            </span>
            <TeamCrest
              escudo={awayClub.escudo}
              sigla={awayClub.sigla}
              nombre={awayClub.nombre}
              size="xs"
            />
            <span
              className="w-3 h-3 rounded-full border border-white/50 shrink-0"
              style={{ backgroundColor: resolvedKits.awayColor }}
            />
            <div className="flex items-center gap-1.5 pl-2 border-l border-white/[0.1]">
              <button
                type="button"
                id="btn-dt-sim-speed"
                onClick={() => setSimSpeed((s) => (s === 1 ? 2 : 1))}
                aria-label="Cambiar velocidad de simulación"
                className={`h-8 px-2.5 rounded-full text-[11px] font-mono font-semibold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  simSpeed === 2
                    ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                    : 'bg-[#111117] border-white/[0.12] text-zinc-300 hover:text-white'
                }`}
              >
                <Gauge className="w-3 h-3" />
                <span>{simSpeed}x</span>
              </button>
              <button
                type="button"
                id="btn-dt-sim-sound"
                onClick={() => setSoundOn((v) => !v)}
                aria-label={soundOn ? 'Silenciar efectos' : 'Activar efectos de sonido'}
                className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                  soundOn
                    ? 'bg-[#111117] border-white/[0.16] text-zinc-200 hover:text-white'
                    : 'bg-[#111117] border-white/[0.08] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* 3-Column Desktop Arena: Home (Left) | 2D Pitch (Center) | Away (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Desktop Left: Home Roster */}
          <div className="hidden lg:block lg:col-span-3">
            {renderRosterColumn(homeClub, homeEntities, 'left')}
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

                {/* Moving Player Dots with Non-Clashing Kits & Patterns */}
                <defs>
                  <clipPath id="dt-player-dot-clip">
                    <circle r="2.85" />
                  </clipPath>
                </defs>
                {sim.entities
                  .filter((e) => !e.sentOff)
                  .map((e) => {
                  const cx = mapX(e.x);
                  const cy = mapY(e.y);
                  const isHome = e.side === 'home';
                  const hasBall = sim.ballOwnerId === e.playerId;
                  const fill = isHome ? resolvedKits.homeColor : resolvedKits.awayColor;
                  const textFill = isHome ? homeInk : awayInk;
                  const pattern = isHome ? homePattern : awayPattern;
                  const accentStroke =
                    textFill === '#ffffff' ? 'rgba(255,255,255,0.28)' : 'rgba(5,5,7,0.22)';
                  return (
                    <g
                      key={e.playerId}
                      style={{
                        transform: `translate(${cx}px, ${cy}px)`,
                        transition: `transform ${simSpeed === 2 ? 62 : 125}ms linear`,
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
                        stroke={e.injuredOut ? '#f43f5e' : hasBall ? '#fbbf24' : '#ffffff'}
                        strokeWidth={hasBall || e.injuredOut ? '0.6' : '0.45'}
                      />
                      {pattern !== 'solid' && (
                        <g clipPath="url(#dt-player-dot-clip)">
                          {pattern === 'stripes' && (
                            <>
                              <rect x="-1.9" y="-3" width="0.8" height="6" fill={accentStroke} />
                              <rect x="1.1" y="-3" width="0.8" height="6" fill={accentStroke} />
                            </>
                          )}
                          {pattern === 'sash' && (
                            <line
                              x1="-3"
                              y1="-3"
                              x2="3"
                              y2="3"
                              stroke={accentStroke}
                              strokeWidth="1.35"
                            />
                          )}
                          {pattern === 'hoops' && (
                            <>
                              <rect x="-3" y="-1.7" width="6" height="0.75" fill={accentStroke} />
                              <rect x="-3" y="0.95" width="6" height="0.75" fill={accentStroke} />
                            </>
                          )}
                        </g>
                      )}
                      <text
                        y="0.98"
                        textAnchor="middle"
                        fontSize="2.25"
                        fontWeight="700"
                        fill={textFill}
                      >
                        {e.dorsal}
                      </text>
                      {(e.yellowCards ?? 0) === 1 && (
                        <rect
                          x="2.0"
                          y="-3.2"
                          width="1.25"
                          height="1.65"
                          rx="0.2"
                          fill="#facc15"
                          stroke="#050507"
                          strokeWidth="0.2"
                        />
                      )}
                      {e.injuredOut && (
                        <circle
                          cx="-2.4"
                          cy="-2.5"
                          r="0.9"
                          fill="#f43f5e"
                          stroke="#ffffff"
                          strokeWidth="0.22"
                        />
                      )}
                    </g>
                  );
                })}

                {/* Temuco Weather Visual Overlay */}
                {sim.weather === 'LLUVIA' && (
                  <g stroke="rgba(186,230,253,0.22)" strokeWidth="0.25" pointerEvents="none">
                    {[6, 14, 22, 30, 38, 46, 54, 62, 70, 78, 86, 94].map((rx, idx) => (
                      <line
                        key={rx}
                        x1={rx}
                        y1={(idx % 3) * 14 + 3}
                        x2={rx - 3.5}
                        y2={(idx % 3) * 14 + 13}
                      />
                    ))}
                    {[10, 26, 42, 58, 74, 90].map((rx, idx) => (
                      <line
                        key={`b-${rx}`}
                        x1={rx}
                        y1={36 + (idx % 2) * 10}
                        x2={rx - 3.5}
                        y2={46 + (idx % 2) * 10}
                      />
                    ))}
                  </g>
                )}
                {sim.weather === 'VIENTO_SUR' && (
                  <g stroke="rgba(165,243,252,0.18)" strokeWidth="0.3" strokeDasharray="3 2.5" pointerEvents="none">
                    <line x1="12" y1="14" x2="36" y2="12" />
                    <line x1="56" y1="26" x2="84" y2="24" />
                    <line x1="22" y1="48" x2="50" y2="46" />
                  </g>
                )}
                {sim.weather === 'CANCHA_RAPIDA' && (
                  <rect
                    x="3"
                    y="3"
                    width="94"
                    height="56"
                    fill="rgba(255,255,255,0.035)"
                    pointerEvents="none"
                  />
                )}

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

            {/* Live Commentary Ticker + Barra Chant */}
            <div className="obsidian-card rounded-xl px-4 py-3 space-y-1">
              <div className="text-xs sm:text-sm text-zinc-200 flex items-center justify-between gap-3">
                <span className="font-medium truncate">{sim.lastBanner}</span>
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-500 shrink-0">
                  {sim.possessionSide === 'home' ? homeClub.sigla : awayClub.sigla}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 truncate">
                {state.settings.fanClubName}: “{activeFanChant}”
              </p>
            </div>

            {/* Live Injury Alert Banner */}
            {sim.injuryAlert && sim.injuryAlert.side === userSide && (
              <div className="rounded-xl bg-rose-500/12 border border-rose-500/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-rose-200">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    <strong>{sim.injuryAlert.playerName}</strong> acusa lesión en cancha y rinde por debajo de su nivel.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTacticModal(true)}
                  className="px-3 py-1.5 rounded-full bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/40 text-[11px] font-medium text-white whitespace-nowrap cursor-pointer"
                >
                  Realizar cambio
                </button>
              </div>
            )}

            {/* 1-Click Quick Tactical Plans + Touchline Shouts + Active Halftime Effect */}
            {sim.status === 'PLAYING' && (
              <div className="obsidian-card rounded-2xl p-3.5 space-y-2.5">
                {sim.activeHalftimeEffect?.[userSide] && (() => {
                  const activeFx = sim.activeHalftimeEffect![userSide]!;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06] text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-[#c8ceff] font-medium">
                        <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
                        <span>Charla activa: {activeFx.shortLabel}</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {(HALFTIME_TALK_META[activeFx.type]?.impactTags ?? []).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-full bg-[#707ef9]/15 border border-[#707ef9]/35 text-[10px] font-mono text-[#dbe0ff]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-400">
                    Planes tácticos (1 clic)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quickPresets.map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleQuickPreset(preset)}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                              : 'bg-[#111117] border-white/[0.1] text-zinc-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-zinc-400 inline-flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-[#a5b0ff]" />
                    <span>Gritos de banda</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['PRESS_HIGH', 'SLOW_TEMPO', 'PLAY_WIDE'] as DtTouchlineShout[]).map(
                      (shoutKey) => {
                        const sMeta = TOUCHLINE_SHOUT_META[shoutKey];
                        const userShout = sim.activeShout?.[userSide];
                        const isActive = userShout?.type === shoutKey;
                        return (
                          <button
                            key={shoutKey}
                            type="button"
                            onClick={() => handleTouchlineShout(shoutKey)}
                            title={sMeta.detail}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                                : 'bg-[#111117] border-white/[0.1] text-zinc-300 hover:border-[#707ef9] hover:text-white'
                            }`}
                          >
                            {sMeta.shortLabel}
                            {isActive && userShout ? ` (${userShout.ticksLeft})` : ''}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Halftime / Period Break Locker-Room Talk */}
            <AnimatePresence>
              {sim.status === 'PERIOD_BREAK' && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                  className="obsidian-card rounded-2xl p-4 space-y-3 border border-[#707ef9]/35"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-medium text-white flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
                      <span>Charla de Entretiempo · {meta.periodLabel} {sim.period}</span>
                    </p>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {sim.halftimeTalkUsed
                        ? `Aplicada: ${sim.activeHalftimeEffect?.[userSide]?.shortLabel ?? 'Lista'}`
                        : 'Impacto real en el 2° tiempo y la moral'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        { type: 'MOTIVATE' as HalftimeTalkType, icon: Flame },
                        { type: 'CALM' as HalftimeTalkType, icon: Shield },
                        { type: 'PRESS' as HalftimeTalkType, icon: Zap },
                        { type: 'ADJUST_MARKS' as HalftimeTalkType, icon: Target },
                      ] as const
                    ).map(({ type, icon: Icon }) => {
                      const talkMeta = HALFTIME_TALK_META[type];
                      const isChosen =
                        sim.halftimeTalkUsed &&
                        sim.activeHalftimeEffect?.[userSide]?.type === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          id={`btn-dt-talk-${type.toLowerCase()}`}
                          disabled={Boolean(sim.halftimeTalkUsed)}
                          onClick={() => handleHalftimeTalk(type)}
                          className={`text-left rounded-xl p-3 border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                            isChosen
                              ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                              : 'bg-[#111117] border-white/[0.1] hover:border-[#707ef9] disabled:opacity-45'
                          }`}
                        >
                          <p className="text-xs font-medium text-white flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                            <span>{talkMeta.label}</span>
                          </p>
                          <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                            {talkMeta.desc}
                          </p>
                          <div className="flex flex-wrap gap-1 mt-2">
                            {talkMeta.impactTags.map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-[9px] font-mono text-[#c8ceff]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Individual Halftime Player Talks (up to 2 players per break) */}
                  {(() => {
                    const usedIndIds = sim.individualTalksUsedInBreak ?? [];
                    const userPitchEntities = sim.entities
                      .filter((e) => e.side === userSide && !e.sentOff && !e.injuredOut)
                      .sort((a, b) => {
                        const urgA =
                          (a.yellowCards ? 100 : 0) +
                          (a.rating < 6.4 ? 40 : 0) +
                          (a.fitness < 70 ? 20 : 0);
                        const urgB =
                          (b.yellowCards ? 100 : 0) +
                          (b.rating < 6.4 ? 40 : 0) +
                          (b.fitness < 70 ? 20 : 0);
                        return urgB - urgA;
                      });
                    const chosenIndEntity = userPitchEntities.find(
                      (e) => e.playerId === selectedIndTalkPlayerId
                    );

                    return (
                      <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-medium text-white flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Charla individual 1 a 1 en camarín</span>
                          </p>
                          <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                            {usedIndIds.length}/2 jugadores hablados
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {userPitchEntities.map((ent) => {
                            const alreadySpoken = usedIndIds.includes(ent.playerId);
                            const isSelected = selectedIndTalkPlayerId === ent.playerId;
                            const isDisabled = alreadySpoken || usedIndIds.length >= 2;
                            const hasYellow = (ent.yellowCards ?? 0) > 0;
                            const lowRating = ent.rating < 6.4;
                            const tired = ent.fitness < 70;
                            const appliedType = sim.activeIndividualTalks?.[ent.playerId];
                            return (
                              <button
                                key={ent.playerId}
                                type="button"
                                disabled={isDisabled}
                                onClick={() =>
                                  setSelectedIndTalkPlayerId((cur) =>
                                    cur === ent.playerId ? null : ent.playerId
                                  )
                                }
                                className={`px-2.5 py-1.5 rounded-xl border text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                  isSelected
                                    ? 'bg-emerald-500/20 border-emerald-400 text-white'
                                    : alreadySpoken
                                      ? 'bg-[#707ef9]/15 border-[#707ef9]/40 text-[#c8ceff] opacity-85'
                                      : 'bg-[#111117] border-white/[0.09] text-zinc-200 hover:border-white/25 disabled:opacity-40'
                                }`}
                              >
                                <span className="font-mono text-[10px] text-zinc-400">
                                  #{ent.dorsal}
                                </span>
                                <span className="truncate max-w-[110px]">
                                  {ent.name.split(' ')[0]}
                                </span>
                                <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                                  {ent.rating.toFixed(1)}
                                </span>
                                {hasYellow && (
                                  <span className="w-2 h-2.5 rounded-[2px] bg-amber-400 inline-block shrink-0" title="Amonestado" />
                                )}
                                {!hasYellow && lowRating && (
                                  <span className="text-[9px] font-mono text-rose-300">Bajo</span>
                                )}
                                {!hasYellow && !lowRating && tired && (
                                  <span className="text-[9px] font-mono text-amber-300">{Math.round(ent.fitness)}%</span>
                                )}
                                {appliedType && (
                                  <span className="text-[9px] font-mono text-emerald-300">
                                    ✓ {INDIVIDUAL_HALFTIME_TALK_META[appliedType].shortLabel}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {chosenIndEntity && usedIndIds.length < 2 && (
                          <div className="rounded-xl bg-[#0c0c12] border border-emerald-500/30 p-3 space-y-2">
                            <p className="text-[11px] text-zinc-300">
                              Hablar en privado con{' '}
                              <span className="text-white font-medium">{chosenIndEntity.name}</span>
                              {(chosenIndEntity.yellowCards ?? 0) > 0
                                ? ' (tiene amarilla)'
                                : chosenIndEntity.rating < 6.4
                                  ? ' (bajo rating en el 1° tiempo)'
                                  : ''}
                              :
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              {(
                                [
                                  'CALM_CARD',
                                  'DEMAND_MORE',
                                  'BACK_CONFIDENCE',
                                ] as IndividualHalftimeTalkType[]
                              ).map((tType) => {
                                const indMeta = INDIVIDUAL_HALFTIME_TALK_META[tType];
                                return (
                                  <button
                                    key={tType}
                                    type="button"
                                    onClick={() =>
                                      handleIndividualHalftimeTalk(chosenIndEntity.playerId, tType)
                                    }
                                    className="rounded-lg bg-[#14141d] hover:bg-emerald-500/15 border border-white/[0.09] hover:border-emerald-400/50 p-2.5 text-left transition-colors cursor-pointer"
                                  >
                                    <p className="text-[11px] font-medium text-white">
                                      {indMeta.label}
                                    </p>
                                    <p className="text-[10px] font-mono text-emerald-300/90 mt-1">
                                      {indMeta.impactTags.slice(0, 2).join(' · ')}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </motion.div>
              )}
            </AnimatePresence>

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

            {/* Live Box Score Panel */}
            {sim.stats && renderBoxScore(sim.stats, true)}
          </div>

          {/* Desktop Right: Away Roster */}
          <div className="hidden lg:block lg:col-span-3">
            {renderRosterColumn(awayClub, awayEntities, 'right')}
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
            ? renderRosterColumn(homeClub, homeEntities, 'left')
            : renderRosterColumn(awayClub, awayEntities, 'right')}
        </div>
      </div>

      {/* Live In-Match Interactive 2D Pitch Tactical Adjustment Modal */}
      <AnimatePresence>
        {showTacticModal && (
          <MatchTacticModal
            title="Pizarra táctica en vivo (no modifica tu táctica guardada)"
            sportType={meta.sportType}
            primaryColor={userSide === 'home' ? resolvedKits.homeColor : resolvedKits.awayColor}
            formation={matchOnlyFormation}
            starters={currentStartersForModal}
            fullSquad={userFullSquad}
            mentality={matchOnlyMentality}
            liveFitnessByPlayer={liveFitnessByPlayer}
            instructionsByPlayer={liveInstructionsByPlayer}
            onChangeFormation={handleInMatchFormationChange}
            onChangeMentality={setMatchOnlyMentality}
            onChangeInstruction={handleInMatchInstructionChange}
            onSwapStarters={handleInMatchSwapStarters}
            onSub={handleInMatchSub}
            onClose={() => setShowTacticModal(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

interface MatchTacticModalProps {
  title: string;
  sportType: DtClub['disciplineGroup'] extends never ? never : import('../../types/tournament').SportType;
  primaryColor: string;
  formation: string;
  starters: DtPlayer[];
  fullSquad: DtPlayer[];
  mentality: DtClub['tactics']['mentality'];
  liveFitnessByPlayer?: Record<string, number>;
  instructionsByPlayer: Record<string, string>;
  onChangeFormation: (formation: string) => void;
  onChangeMentality: (m: DtClub['tactics']['mentality']) => void;
  onChangeInstruction: (playerId: string, instructionId: string) => void;
  onSwapStarters: (playerAId: string, playerBId: string) => void;
  onSub: (outId: string, inPlayer: DtPlayer) => void;
  onClose: () => void;
}

function MatchTacticModal({
  title,
  sportType,
  primaryColor,
  formation,
  starters,
  fullSquad,
  mentality,
  liveFitnessByPlayer,
  instructionsByPlayer,
  onChangeFormation,
  onChangeMentality,
  onChangeInstruction,
  onSwapStarters,
  onSub,
  onClose,
}: MatchTacticModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const starterIds = new Set(starters.map((s) => s.id));
  const bench = fullSquad.filter(
    (p) => !starterIds.has(p.id) && p.injuredDaysRemaining === 0
  );

  const formations = getSportFormations(sportType);
  const pitchCoords = getTacticalPitchLayout(sportType, formation, starters.length);
  const allSportInstructions = PLAYER_INSTRUCTIONS_BY_SPORT[sportType] ?? [];

  const getInstruction = (p: DtPlayer, idx: number) => {
    const slotRoleGroup = pitchCoords[idx]?.roleGroup;
    const raw =
      instructionsByPlayer[p.id] ||
      getDefaultInstructionForPosition(sportType, p.position, idx, slotRoleGroup);
    return resolvePlayerInstruction(sportType, raw, p.position, slotRoleGroup, idx);
  };

  const selectedStarterIdx = selectedId
    ? starters.findIndex((s) => s.id === selectedId)
    : -1;
  const selectedStarter = selectedStarterIdx >= 0 ? starters[selectedStarterIdx] : null;
  const selectedSlot = selectedStarterIdx >= 0 ? pitchCoords[selectedStarterIdx] : undefined;
  const selectedCategory = selectedStarter
    ? getInstructionCategoryForPosition(
        sportType,
        selectedStarter.position,
        selectedSlot?.roleGroup,
        selectedStarterIdx
      )
    : null;
  const selectedSuggested = selectedStarter
    ? getSuggestedInstructionsForPosition(
        sportType,
        selectedStarter.position,
        selectedSlot?.roleGroup,
        selectedStarterIdx
      )
    : [];
  const selectedOtherInstructions =
    sportType === 'futbol7'
      ? []
      : allSportInstructions.filter(
          (opt) => !selectedSuggested.some((s) => s.id === opt.id)
        );
  const selectedBench = selectedId ? bench.find((b) => b.id === selectedId) ?? null : null;

  const handleClickStarter = (starterId: string) => {
    if (!selectedId) {
      setSelectedId(starterId);
      return;
    }
    if (selectedId === starterId) {
      setSelectedId(null);
      return;
    }
    if (starterIds.has(selectedId)) {
      onSwapStarters(selectedId, starterId);
      setSelectedId(null);
      return;
    }
    const benchPlayer = bench.find((b) => b.id === selectedId);
    if (benchPlayer) {
      onSub(starterId, benchPlayer);
      setSelectedId(null);
    }
  };

  const handleClickBench = (benchPlayer: DtPlayer) => {
    if (selectedStarter) {
      onSub(selectedStarter.id, benchPlayer);
      setSelectedId(null);
      return;
    }
    setSelectedId((prev) => (prev === benchPlayer.id ? null : benchPlayer.id));
  };

  const pitchBg =
    sportType === 'futbol7'
      ? '#0f3f2a'
      : sportType === 'voleibol'
        ? '#1a2b44'
        : '#3d2817';

  const inkOnPrimary = getContrastTextColor(primaryColor);

  return (
    <ModalBackdrop onClose={onClose} className="z-50 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl bg-[#0c0c10] border border-white/[0.14] overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#111117] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a5b0ff]">
              Dirección Técnica en Vivo · NOT F.C
            </p>
            <h3 className="text-sm font-semibold text-white truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar pizarra táctica"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Top Bar: Formation + Mentality + Interaction Hint */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#111117] border border-white/[0.08] p-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                  Formación
                </label>
                <select
                  value={formation}
                  onChange={(e) => onChangeFormation(e.target.value)}
                  className="min-h-[38px] rounded-lg bg-[#09090d] border border-white/[0.12] px-3 text-xs font-semibold text-white"
                >
                  {formations.map((f) => (
                    <option key={f} value={f} className="bg-[#09090d]">
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                  Mentalidad
                </span>
                <div className="flex items-center gap-1.5">
                  {(['Defensiva', 'Equilibrada', 'Ofensiva'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeMentality(m)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                        mentality === m
                          ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                          : 'bg-[#09090d] border-white/[0.08] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-zinc-300 flex items-center gap-2">
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
              <span>
                {selectedStarter
                  ? `Seleccionado #${selectedStarter.dorsal} (${selectedStarter.position}): toca otro titular para permutar, un suplente para sustituir, o edita su rol abajo.`
                  : selectedBench
                    ? `Suplente #${selectedBench.dorsal} listo: toca un titular en la cancha para realizar el cambio.`
                    : 'Toca un jugador en la cancha para ver su rol, permutar zona o hacer un cambio.'}
              </span>
            </div>
          </div>

          {/* Main 2D Pitch + Right Sidebar (Instruction Editor + Bench) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* LEFT: Interactive 2D Pitch */}
            <div className="lg:col-span-7">
              <div
                className="relative w-full aspect-[4/4.6] sm:aspect-[5/4] rounded-xl overflow-hidden border border-white/[0.14]"
                style={{ backgroundColor: pitchBg }}
              >
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
                >
                  <rect x="4" y="4" width="92" height="92" fill="none" stroke="#ffffff" strokeWidth="0.7" />
                  <line x1="4" y1="50" x2="96" y2="50" stroke="#ffffff" strokeWidth="0.6" />
                  {sportType === 'futbol7' && (
                    <>
                      <circle cx="50" cy="50" r="10" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                      <rect x="26" y="4" width="48" height="14" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                      <rect x="26" y="82" width="48" height="14" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                    </>
                  )}
                  {(sportType === 'basquetbol' || sportType === 'basquetbol3x3') && (
                    <>
                      <circle cx="50" cy="50" r="9" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                      <rect x="34" y="4" width="32" height="18" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                      <rect x="34" y="78" width="32" height="18" fill="none" stroke="#ffffff" strokeWidth="0.6" />
                    </>
                  )}
                  {sportType === 'voleibol' && (
                    <>
                      <line x1="4" y1="34" x2="96" y2="34" stroke="#ffffff" strokeWidth="0.5" strokeDasharray="2 2" />
                      <line x1="4" y1="66" x2="96" y2="66" stroke="#ffffff" strokeWidth="0.5" strokeDasharray="2 2" />
                    </>
                  )}
                </svg>

                {/* Direction indicator */}
                <span className="absolute top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-black/55 text-[9px] font-bold uppercase tracking-widest text-white/80 pointer-events-none">
                  Ataque ↑
                </span>

                {starters.map((p, idx) => {
                  const coord = pitchCoords[idx] ?? { x: 50, y: 50, label: p.position };
                  const isSelected = selectedId === p.id;
                  const fit = liveFitnessByPlayer?.[p.id] ?? p.fitness;
                  const inst = getInstruction(p, idx);
                  const fitColor =
                    fit >= 65 ? 'bg-emerald-400' : fit >= 45 ? 'bg-amber-400' : 'bg-rose-400';

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleClickStarter(p.id)}
                      style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 group cursor-pointer"
                    >
                      <div className="relative">
                        <div
                          style={{
                            backgroundColor: isSelected ? '#ffffff' : primaryColor,
                            color: isSelected ? '#050507' : inkOnPrimary,
                          }}
                          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 flex flex-col items-center justify-center shadow-lg transition-transform ${
                            isSelected
                              ? 'border-[#c8ceff] scale-110 ring-2 ring-[#707ef9]'
                              : 'border-white/85 group-hover:scale-105'
                          }`}
                        >
                          <span className="text-xs font-mono font-bold leading-none tabular-nums">
                            {p.dorsal}
                          </span>
                          <span className="text-[9px] font-mono opacity-90 leading-none mt-0.5 tabular-nums">
                            {p.ovr}
                          </span>
                        </div>
                        <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded bg-black/90 border border-white/25 text-[8px] font-black text-amber-300 uppercase leading-none">
                          {p.position}
                        </span>
                      </div>

                      {/* Name + Slot */}
                      <span className="px-1.5 py-0.5 rounded bg-black/85 text-[10px] font-semibold text-white max-w-[106px] truncate leading-tight">
                        {p.name.split(' ')[0]} · {coord.label ?? p.position}
                      </span>

                      {/* Live Fitness Bar */}
                      <div className="w-12 h-1 rounded-full bg-black/70 overflow-hidden">
                        <div className={`h-full ${fitColor}`} style={{ width: `${Math.max(10, Math.min(100, fit))}%` }} />
                      </div>

                      {/* Instruction Badge */}
                      <span className="px-1.5 py-0.5 rounded bg-[#707ef9]/35 border border-[#707ef9]/60 text-[8px] font-bold text-[#e2e6ff] max-w-[104px] truncate leading-tight">
                        {inst.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: Selected Starter Instruction Picker + Bench */}
            <div className="lg:col-span-5 space-y-3.5">
              {/* Inline Custom Instruction Panel for Selected Starter */}
              {selectedStarter ? (
                <div className="rounded-xl bg-[#121426] border border-[#707ef9]/50 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        #{selectedStarter.dorsal} {selectedStarter.name}
                      </p>
                      <p className="text-[11px] text-zinc-300 tabular-nums">
                        Posición: <strong className="text-amber-300">{selectedStarter.position}</strong> · OVR {selectedStarter.ovr} · Físico {liveFitnessByPlayer?.[selectedStarter.id] ?? selectedStarter.fitness}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="text-[11px] text-zinc-400 hover:text-white px-2 py-1 rounded bg-white/5 cursor-pointer"
                    >
                      Quitar sel.
                    </button>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#a5b0ff] mb-1">
                      {selectedCategory
                        ? `Instrucción de ${getCategoryDisplayLabel(sportType, selectedCategory)} (${selectedSuggested.length})`
                        : 'Instrucción individual en cancha'}
                    </label>
                    <select
                      value={getInstruction(selectedStarter, selectedStarterIdx).id}
                      onChange={(e) =>
                        onChangeInstruction(selectedStarter.id, e.target.value)
                      }
                      className="w-full min-h-[38px] rounded-lg bg-[#09090d] border border-white/[0.15] px-3 text-xs text-white"
                    >
                      <optgroup
                        label={
                          selectedCategory
                            ? `${getCategoryDisplayLabel(sportType, selectedCategory)} (${selectedSuggested.length} roles)`
                            : `Recomendadas (${selectedSlot?.label ?? selectedStarter.position})`
                        }
                        className="bg-[#09090d]"
                      >
                        {selectedSuggested.map((opt) => (
                          <option key={opt.id} value={opt.id} className="bg-[#09090d]">
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                      {selectedOtherInstructions.length > 0 && (
                        <optgroup label="Otras instrucciones" className="bg-[#09090d]">
                          {selectedOtherInstructions.map((opt) => (
                            <option key={opt.id} value={opt.id} className="bg-[#09090d]">
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <p className="text-[11px] text-zinc-400 mt-1.5 leading-snug">
                      {getInstruction(selectedStarter, selectedStarterIdx).description}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-3.5 text-xs text-zinc-400">
                  Toca cualquier jugador en la cancha para cambiar su instrucción táctica, permutar su posición con un compañero o reemplazarlo por un suplente.
                </div>
              )}

              {/* Bench Panel */}
              <div className="rounded-xl bg-[#111117] border border-white/[0.08] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">Banca de Suplentes</p>
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {bench.length} disp.
                  </span>
                </div>
                <div className="divide-y divide-white/[0.06] max-h-[280px] overflow-y-auto">
                  {bench.length === 0 ? (
                    <p className="text-xs text-zinc-500 p-4">Sin suplentes disponibles.</p>
                  ) : (
                    bench.map((p) => {
                      const isSel = selectedId === p.id;
                      const readyToSub = Boolean(selectedStarter);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleClickBench(p)}
                          className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-[#707ef9]/25 text-white'
                              : readyToSub
                                ? 'hover:bg-emerald-500/15 text-zinc-100'
                                : 'hover:bg-white/[0.04] text-zinc-200'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-black text-amber-300 uppercase shrink-0">
                              {p.position}
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium text-white truncate">
                                #{p.dorsal} {p.name}
                              </p>
                              <p className="text-[10px] text-zinc-400 tabular-nums">
                                Físico {p.fitness}%{readyToSub ? ' · Toca para ingresar' : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                            {p.ovr}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-6 rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-xs font-bold cursor-pointer"
            >
              Aplicar y reanudar partido
            </button>
          </div>
        </div>
      </div>
    </ModalBackdrop>
  );
}
