import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  FastForward,
  Flame,
  Handshake,
  Hash,
  Heart,
  HeartPulse,
  Megaphone,
  MessageCircle,
  Mic,
  Play,
  Search,
  Shield,
  SkipForward,
  Smile,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { LOGO_LIGHT_SVG } from '../../data/ufroSeed';
import type {
  DtCareerState,
  DtNewsFeedCategory,
  DtNewsPost,
  DtWeeklyTrainingLoad,
} from '../../domain/dtCareer/types';
import {
  computeStandings,
  diffDaysISO,
  formatCareerDateSpanish,
  getNextUserMatch,
  getActiveTransferWindowInfo,
} from '../../domain/dtCareer/seasonEngine';
import {
  AUTHOR_ROLE_LABELS,
  classifyFeedCategory,
  getRecoverySessionCooldownRemaining,
  getReplyToneOptionsForPost,
  getTeamMeetingCooldownRemaining,
  hasCompletedPreMatchPress,
  RECOVERY_SESSION_COST_CLP,
  WEEKLY_LOAD_META,
  type FeedReplyStance,
  type PreMatchPressStance,
  type TeamMeetingTone,
} from '../../domain/dtCareer/interactionsEngine';
import { formatClp } from '../../domain/dtCareer/clubValuation';
import { TeamCrest } from '../TeamCrest';
import { EDITORIAL_EASE } from '../MotionPrimitives';
import { FATIGUE_CRIT_THRESHOLD, FATIGUE_WARN_THRESHOLD } from './DtUnifiedTacticsBoard';
import {
  PRESEASON_OBJECTIVES,
  PRESEASON_PLANS,
  type PreseasonPlanId,
} from '../../domain/dtCareer/campusHistory';
import {
  computeCampusTrendingTopics,
  deriveMilestoneVisualCard,
  getDisplayNewsFeed,
  matchesClubMention,
  postMatchesSearchQuery,
  postMatchesTrendingTopic,
} from '../../domain/dtCareer/feedEnhancements';

interface DtCentralTabProps {
  state: DtCareerState;
  onContinue: () => void;
  onPlayMatch: (matchId: string) => void;
  onQuickSimMatch: (matchId: string) => void;
  onOpenSeasonSummary: () => void;
  onTeamMeeting?: (tone: TeamMeetingTone) => {
    captainReply?: string;
    summary?: string;
    error?: string;
  };
  onRecoverySession?: () => { summary?: string; error?: string };
  onPreMatchPress?: (
    matchId: string,
    stance: PreMatchPressStance
  ) => { summary?: string; error?: string };
  onToggleLike?: (postId: string) => void;
  onToggleCommentLike?: (postId: string, commentIdx: number) => void;
  onReplyNewsPost?: (
    postId: string,
    stance: FeedReplyStance
  ) => { effectLabel?: string; error?: string };
  onSetWeeklyLoad?: (load: DtWeeklyTrainingLoad) => void;
  onSetPreseasonPlan?: (planId: PreseasonPlanId) => void;
  onVotePoll?: (postId: string, optionId: string) => { summary?: string; error?: string };
  onResolveDeadlineDeal?: (
    dealId: string,
    accept: boolean
  ) => { message?: string; error?: string };
  onDismissDeadlineDay?: () => void;
}

type FeedFilter = 'ALL' | 'MENTIONS' | DtNewsPost['type'] | DtNewsFeedCategory;

export function DtCentralTab({
  state,
  onContinue,
  onPlayMatch,
  onQuickSimMatch,
  onOpenSeasonSummary,
  onTeamMeeting,
  onRecoverySession,
  onPreMatchPress,
  onToggleLike,
  onToggleCommentLike,
  onReplyNewsPost,
  onSetWeeklyLoad,
  onSetPreseasonPlan,
  onVotePoll,
  onResolveDeadlineDeal,
  onDismissDeadlineDay,
}: DtCentralTabProps) {
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('ALL');
  const [feedSearchQuery, setFeedSearchQuery] = useState('');
  const [activeTrendId, setActiveTrendId] = useState<string | null>(null);
  const [pollFeedback, setPollFeedback] = useState<string | null>(null);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [showMeetingOptions, setShowMeetingOptions] = useState(false);
  const [showPressOptions, setShowPressOptions] = useState(false);
  const [dtActionFeedback, setDtActionFeedback] = useState<{
    title: string;
    detail: string;
    isError?: boolean;
  } | null>(null);
  const [showReplyPickerForId, setShowReplyPickerForId] = useState<string | null>(null);
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);
  const [deadlineFeedback, setDeadlineFeedback] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const nextMatch = getNextUserMatch(state);
  const twInfo = getActiveTransferWindowInfo(state);
  const inWindow = twInfo.isOpen;

  const standings = userClub
    ? computeStandings(state.clubs, state.matches, userClub.divisionLevel)
    : [];
  const positionOf = (clubId: string) => {
    const idx = standings.findIndex((r) => r.clubId === clubId);
    return idx >= 0 ? `${idx + 1}°` : '—';
  };

  const homeClub = nextMatch
    ? state.clubs.find((c) => c.id === nextMatch.homeClubId)
    : null;
  const awayClub = nextMatch
    ? state.clubs.find((c) => c.id === nextMatch.awayClubId)
    : null;

  const daysUntilNext = nextMatch ? diffDaysISO(state.currentDateISO, nextMatch.dateISO) : null;
  const isMatchday = daysUntilNext === 0 && nextMatch !== null;

  const starterFatigueWarning = useMemo(() => {
    if (!userClub) return { tired: 0, critical: 0 };
    const starterSet = new Set(userClub.tactics.starterIds);
    const starters = state.players.filter((p) => p.teamId === userClub.id && starterSet.has(p.id));
    let tired = 0;
    let critical = 0;
    for (const p of starters) {
      if (p.fitness < FATIGUE_CRIT_THRESHOLD) {
        critical += 1;
        tired += 1;
      } else if (p.fitness < FATIGUE_WARN_THRESHOLD) {
        tired += 1;
      }
    }
    return { tired, critical };
  }, [state.players, userClub]);

  const displayFeed = useMemo(() => getDisplayNewsFeed(state), [state]);

  const trendingTopics = useMemo(
    () => computeCampusTrendingTopics(displayFeed, state),
    [displayFeed, state]
  );

  const filteredNews = useMemo(() => {
    let base = displayFeed;
    if (feedFilter === 'MENTIONS') {
      base = base.filter((n) => matchesClubMention(n, state));
    } else if (
      feedFilter === 'RUMORES' ||
      feedFilter === 'MEMES_HINCHADA' ||
      feedFilter === 'JUGADORES_DTS'
    ) {
      base = base.filter((n) => classifyFeedCategory(n) === feedFilter);
    } else if (feedFilter !== 'ALL') {
      base = base.filter((n) => n.type === feedFilter);
    }

    if (activeTrendId) {
      const trend = trendingTopics.find((t) => t.id === activeTrendId);
      if (trend) {
        base = base.filter((n) => postMatchesTrendingTopic(n, trend));
      }
    }

    if (feedSearchQuery.trim()) {
      base = base.filter((n) => postMatchesSearchQuery(n, feedSearchQuery));
    }

    return base;
  }, [displayFeed, feedFilter, activeTrendId, trendingTopics, feedSearchQuery, state]);

  const feedFilterCounts = useMemo(() => {
    let noticias = 0;
    let instagram = 0;
    let rumores = 0;
    let memes = 0;
    let jugadores = 0;
    let mentions = 0;
    for (const n of displayFeed) {
      if (n.type === 'NOTICIA') noticias++;
      if (n.type === 'INSTAGRAM') instagram++;
      if (matchesClubMention(n, state)) mentions++;
      const cat = classifyFeedCategory(n);
      if (cat === 'RUMORES') rumores++;
      else if (cat === 'MEMES_HINCHADA') memes++;
      else if (cat === 'JUGADORES_DTS') jugadores++;
    }
    return {
      ALL: displayFeed.length,
      MENTIONS: mentions,
      NOTICIA: noticias,
      INSTAGRAM: instagram,
      RUMORES: rumores,
      MEMES_HINCHADA: memes,
      JUGADORES_DTS: jugadores,
    };
  }, [displayFeed, state]);

  const safeNewsIdx =
    filteredNews.length > 0
      ? ((carouselIdx % filteredNews.length) + filteredNews.length) % filteredNews.length
      : 0;
  const activePost = filteredNews[safeNewsIdx];

  const meetingCooldown = getTeamMeetingCooldownRemaining(state);
  const recoveryCooldown = getRecoverySessionCooldownRemaining(state);
  const canDoPreMatchPress = Boolean(
    nextMatch &&
      state.seasonStage !== 'FIN_TEMPORADA' &&
      daysUntilNext !== null &&
      daysUntilNext <= 4 &&
      !hasCompletedPreMatchPress(state, nextMatch.id)
  );
  const userSquad = useMemo(
    () => state.players.filter((p) => p.teamId === state.userClubId),
    [state.players, state.userClubId]
  );
  const avgFitness =
    userSquad.length > 0
      ? Math.round(userSquad.reduce((acc, p) => acc + p.fitness, 0) / userSquad.length)
      : 100;
  const avgMorale =
    userSquad.length > 0
      ? Math.round(userSquad.reduce((acc, p) => acc + p.morale, 0) / userSquad.length)
      : 75;

  const activePromises = useMemo(
    () => (state.promises ?? []).filter((p) => p.status === 'ACTIVE'),
    [state.promises]
  );
  const currentLoad: DtWeeklyTrainingLoad = state.weeklyTrainingLoad ?? 'EQUILIBRADA';
  const currentLoadMeta = WEEKLY_LOAD_META[currentLoad];
  const activeDeadline =
    state.deadlineDay && !state.deadlineDay.dismissed ? state.deadlineDay : null;

  const handleStepNews = (dir: -1 | 1) => {
    setSlideDir(dir);
    setCarouselIdx((i) => i + dir);
    setShowReplyPickerForId(null);
    setReplyFeedback(null);
  };

  return (
    <div className="space-y-6">
      {/* TRANSFER DEADLINE DAY LIVE EVENT BANNER */}
      {activeDeadline && (
        <motion.section
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
          className="rounded-3xl bg-gradient-to-br from-amber-500/15 via-[#121016] to-[#0a0a0f] border border-amber-400/45 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-amber-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>EN VIVO · DÍA DE CIERRE DE MERCADO {activeDeadline.seasonYear}</span>
              </p>
              <h3 className="text-lg sm:text-xl font-medium text-white">
                Últimas horas de la ventana · Ofertas relámpago
              </h3>
              <p className="text-xs text-zinc-300">
                Cada operación que aceptes se ejecuta al instante antes de que la ventana cierre hoy a medianoche.
              </p>
            </div>
            {onDismissDeadlineDay && (
              <button
                type="button"
                id="btn-dt-dismiss-deadline"
                onClick={onDismissDeadlineDay}
                className="min-h-[36px] px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cerrar aviso</span>
              </button>
            )}
          </div>

          {deadlineFeedback && (
            <div
              className={`rounded-2xl border px-4 py-2.5 text-xs ${
                deadlineFeedback.isError
                  ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                  : 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
              }`}
            >
              {deadlineFeedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {activeDeadline.deals.map((deal) => (
              <div
                key={deal.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                  deal.resolved
                    ? 'bg-[#0b0b10]/70 border-white/[0.06] opacity-70'
                    : 'bg-[#0d0d14] border-amber-400/30'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-amber-300">
                      {deal.kind === 'FLASH_BID'
                        ? 'Oferta Relámpago'
                        : deal.kind === 'FLASH_SWAP'
                          ? 'Trueque Exprés'
                          : 'Ganga -25%'}
                    </span>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        deal.cashDeltaClp >= 0 ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {deal.cashDeltaClp > 0
                        ? `+${formatClp(deal.cashDeltaClp)}`
                        : deal.cashDeltaClp < 0
                          ? `-${formatClp(Math.abs(deal.cashDeltaClp))}`
                          : '$0 CLP'}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-white leading-snug">{deal.title}</p>
                  <p className="text-xs text-zinc-400 leading-relaxed">{deal.subtitle}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono">
                    {deal.incomingPlayerName && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200">
                        Llega: {deal.incomingPlayerName} ({deal.incomingPlayerPos} · {deal.incomingPlayerOvr})
                      </span>
                    )}
                    {deal.outgoingPlayerName && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-200">
                        Sale: {deal.outgoingPlayerName} ({deal.outgoingPlayerPos} · {deal.outgoingPlayerOvr})
                      </span>
                    )}
                  </div>
                </div>

                {deal.resolved ? (
                  <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-zinc-400 pt-1">
                    {deal.outcome === 'ACCEPTED' ? '✓ Operación concretada' : '✕ Propuesta rechazada'}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!onResolveDeadlineDeal) return;
                        const res = onResolveDeadlineDeal(deal.id, true);
                        setDeadlineFeedback({
                          text: res.error ?? res.message ?? 'Operación concretada.',
                          isError: Boolean(res.error),
                        });
                      }}
                      className="min-h-[38px] rounded-full bg-amber-400 hover:bg-amber-300 text-[#050507] text-xs font-semibold px-3 py-1.5 transition-colors cursor-pointer"
                    >
                      Aceptar hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!onResolveDeadlineDeal) return;
                        const res = onResolveDeadlineDeal(deal.id, false);
                        setDeadlineFeedback({
                          text: res.error ?? res.message ?? 'Propuesta rechazada.',
                          isError: Boolean(res.error),
                        });
                      }}
                      className="min-h-[38px] rounded-full bg-[#161620] hover:bg-white/[0.1] border border-white/[0.1] text-zinc-200 text-xs font-medium px-3 py-1.5 transition-colors cursor-pointer"
                    >
                      Rechazar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </motion.section>
      )}

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: Date Hero + Next Match + Proactive DT Actions */}
      <div className="lg:col-span-5 space-y-5">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
        className="obsidian-card rounded-3xl p-6 sm:p-8 space-y-6"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
            <span className="font-mono tabular-nums">
              Temporada {state.seasonYear}
            </span>
            {inWindow && (
              <span className="text-emerald-400 font-medium">
                {twInfo.kind === 'OPENING'
                  ? 'Ventana pretemporada abierta'
                  : 'Ventana mitad de año abierta'}
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
            {formatCareerDateSpanish(state.currentDateISO)}
          </h2>
          <p className="text-sm text-[#c8ceff]">
            {state.seasonStage === 'FIN_TEMPORADA'
              ? 'Temporada finalizada · Balance disponible'
              : isMatchday
                ? `¡Hoy es día de partido! · ${nextMatch.roundLabel}`
                : daysUntilNext !== null
                  ? daysUntilNext === 1
                    ? 'Falta 1 día para el siguiente encuentro'
                    : `Faltan ${daysUntilNext} días para el siguiente encuentro`
                  : 'Esperando definición del calendario'}
          </p>
        </div>

        {/* Soft gradient divider */}
        <div className="h-px w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />

        {/* Next Match Crests + Positions */}
        {state.seasonStage === 'FIN_TEMPORADA' ? (
          <div className="py-6 text-center space-y-4">
            <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-base font-medium text-white">
                Cierre de Temporada {state.seasonYear}
              </p>
              <p className="text-xs text-zinc-400">
                Revisa la evaluación de la directiva, ascensos/descensos, ofertas de otros clubes y el futuro de tu carrera.
              </p>
            </div>
            <motion.button
              type="button"
              id="btn-dt-open-season-summary"
              whileTap={{ scale: 0.98 }}
              onClick={onOpenSeasonSummary}
              className="w-full min-h-[48px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 transition-colors cursor-pointer"
            >
              Ver balance y continuar carrera
            </motion.button>
          </div>
        ) : nextMatch && homeClub && awayClub ? (
          <div className="space-y-6">
            <div className="text-center space-y-1">
              {nextMatch.isClassic && (
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-amber-300">
                  Clásico de Facultad · Impacto x2
                </p>
              )}
              <p className="text-xs text-zinc-400">
                {nextMatch.roundLabel} · <span className="font-mono tabular-nums">{nextMatch.time} hrs</span>
              </p>
              <p className="text-[11px] text-zinc-500 truncate">
                {homeClub.id === state.userClubId
                  ? state.settings.stadiumName || homeClub.stadiumName
                  : homeClub.stadiumName}
              </p>
            </div>

            <div className="grid grid-cols-11 items-center gap-2">
              {/* Home Team */}
              <div className="col-span-5 flex flex-col items-center text-center gap-2.5">
                <TeamCrest
                  escudo={homeClub.escudo}
                  sigla={homeClub.sigla}
                  nombre={homeClub.nombre}
                  size="lg"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-white/[0.1] bg-[#111117] p-1.5"
                />
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-medium text-white leading-tight line-clamp-2">
                    {homeClub.nombre}
                  </p>
                  <p className="text-xs font-mono text-zinc-400 tabular-nums">
                    Local · {positionOf(homeClub.id)}
                  </p>
                </div>
              </div>

              <div className="col-span-1 text-center text-xs font-editorial text-[#c8ceff]">
                vs
              </div>

              {/* Away Team */}
              <div className="col-span-5 flex flex-col items-center text-center gap-2.5">
                <TeamCrest
                  escudo={awayClub.escudo}
                  sigla={awayClub.sigla}
                  nombre={awayClub.nombre}
                  size="lg"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-white/[0.1] bg-[#111117] p-1.5"
                />
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-medium text-white leading-tight line-clamp-2">
                    {awayClub.nombre}
                  </p>
                  <p className="text-xs font-mono text-zinc-400 tabular-nums">
                    Visita · {positionOf(awayClub.id)}
                  </p>
                </div>
              </div>
            </div>

            {starterFatigueWarning.tired > 0 && (
              <div
                className={`rounded-xl border px-3.5 py-2 flex items-center gap-2 text-xs ${
                  starterFatigueWarning.critical > 0
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                    : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                }`}
              >
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    starterFatigueWarning.critical > 0 ? 'text-rose-400' : 'text-amber-300'
                  }`}
                />
                <span>
                  {starterFatigueWarning.tired} titular(es) fatigado(s) (&lt;{FATIGUE_WARN_THRESHOLD}%)
                  {starterFatigueWarning.critical > 0 ? ` · ${starterFatigueWarning.critical} en riesgo` : ''} — puedes rotarlos en Tácticas.
                </span>
              </div>
            )}

            {/* Primary Action Buttons */}
            {isMatchday ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <motion.button
                  type="button"
                  id="btn-dt-play-match"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onPlayMatch(nextMatch.id)}
                  className="min-h-[48px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Jugar</span>
                </motion.button>
                <motion.button
                  type="button"
                  id="btn-dt-quick-sim"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onQuickSimMatch(nextMatch.id)}
                  className="min-h-[48px] rounded-full bg-[#111117] hover:bg-white/[0.08] border border-white/[0.12] text-white text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  <span>Simulación rápida</span>
                </motion.button>
              </div>
            ) : (
              <motion.button
                type="button"
                id="btn-dt-continue"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={onContinue}
                className="w-full min-h-[48px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
                <span>Continuar</span>
              </motion.button>
            )}
          </div>
        ) : (
          <div className="py-4 space-y-4">
            <p className="text-sm text-zinc-400">
              No hay partidos programados esta semana. Avanza el calendario hacia la siguiente etapa de la temporada.
            </p>
            <motion.button
              type="button"
              id="btn-dt-continue"
              whileTap={{ scale: 0.98 }}
              onClick={onContinue}
              className="w-full min-h-[48px] rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
              <span>Continuar</span>
            </motion.button>
          </div>
        )}
      </motion.div>

      {/* Proactive DT Club & Locker-Room Actions */}
      {state.seasonStage !== 'FIN_TEMPORADA' && (onTeamMeeting || onRecoverySession || onPreMatchPress) && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.04, ease: EDITORIAL_EASE }}
          className="obsidian-card rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-[#a5b0ff]">
                Interacciones del DT
              </p>
              <h3 className="text-sm font-medium text-white">
                Camarín, Prensa y Kinesiología
              </h3>
            </div>
            <div className="text-right font-mono text-[11px] text-zinc-400 tabular-nums">
              <span>Moral {avgMorale}%</span> · <span>Energía {avgFitness}%</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {canDoPreMatchPress && nextMatch && onPreMatchPress && (
              <div className="rounded-2xl bg-[#111117] border border-[#707ef9]/35 p-3.5 space-y-2.5">
                <button
                  type="button"
                  id="btn-dt-toggle-prepress"
                  onClick={() => setShowPressOptions((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs font-medium text-white">
                    <Mic className="w-4 h-4 text-[#a5b0ff] shrink-0" />
                    <span>Rueda de prensa previa ({nextMatch.roundLabel})</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#c8ceff] uppercase">
                    {showPressOptions ? 'Ocultar' : 'Declarar'}
                  </span>
                </button>
                {showPressOptions && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {(
                      [
                        ['respect', 'Elogiar rival', '+Dir · +Rep'],
                        ['focused', 'Foco interno', '+Moral · +Dir'],
                        ['heat', 'Calentar previa', '+Hinch · +Moral'],
                      ] as Array<[PreMatchPressStance, string, string]>
                    ).map(([stance, label, hint]) => (
                      <button
                        key={stance}
                        type="button"
                        onClick={() => {
                          const res = onPreMatchPress(nextMatch.id, stance);
                          setShowPressOptions(false);
                          setDtActionFeedback({
                            title: res.error ? 'Prensa previa' : 'Declaración publicada en @notintercarreras',
                            detail: res.error ?? res.summary ?? '',
                            isError: Boolean(res.error),
                          });
                        }}
                        className="rounded-xl bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.08] px-3 py-2 text-left cursor-pointer"
                      >
                        <p className="text-xs font-medium text-white">{label}</p>
                        <p className="text-[10px] font-mono text-zinc-400 mt-0.5">{hint}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {onTeamMeeting && (
              <div className="rounded-2xl bg-[#111117] border border-white/[0.08] p-3.5 space-y-2.5">
                <button
                  type="button"
                  id="btn-dt-toggle-meeting"
                  disabled={meetingCooldown > 0}
                  onClick={() => setShowMeetingOptions((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-2 text-xs font-medium text-white">
                    <Users className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Convocar reunión de camarín</span>
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                    {meetingCooldown > 0 ? `En ${meetingCooldown}d` : showMeetingOptions ? 'Cerrar' : 'Disponible'}
                  </span>
                </button>
                {showMeetingOptions && meetingCooldown === 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {(
                      [
                        ['motivate', 'Motivar', '+Moral · +Hinchada'],
                        ['demand', 'Exigir más', '+Directiva · Actitud'],
                        ['relax', 'Distender', '+Moral · +Energía'],
                      ] as Array<[TeamMeetingTone, string, string]>
                    ).map(([tone, label, hint]) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => {
                          const res = onTeamMeeting(tone);
                          setShowMeetingOptions(false);
                          setDtActionFeedback({
                            title: res.error ? 'Reunión de camarín' : `Respuesta del capitán (${res.summary})`,
                            detail: res.error ?? res.captainReply ?? '',
                            isError: Boolean(res.error),
                          });
                        }}
                        className="rounded-xl bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.08] px-3 py-2 text-left cursor-pointer"
                      >
                        <p className="text-xs font-medium text-white">{label}</p>
                        <p className="text-[10px] font-mono text-zinc-400 mt-0.5">{hint}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {onRecoverySession && (
              <button
                type="button"
                id="btn-dt-recovery-session"
                disabled={
                  recoveryCooldown > 0 || (userClub?.budget ?? 0) < RECOVERY_SESSION_COST_CLP
                }
                onClick={() => {
                  const res = onRecoverySession();
                  setDtActionFeedback({
                    title: res.error ? 'Kinesiología UFRO' : 'Sesión de recuperación aplicada',
                    detail: res.error ?? res.summary ?? '',
                    isError: Boolean(res.error),
                  });
                }}
                className="w-full rounded-2xl bg-[#111117] hover:bg-white/[0.05] disabled:opacity-50 border border-white/[0.08] p-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <HeartPulse className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-white truncate">
                      Sesión de Kinesiología UFRO
                    </span>
                    <span className="block text-[10px] text-zinc-400">
                      +10 Energía grupal · -1 día a lesionados
                    </span>
                  </span>
                </span>
                <span className="text-[11px] font-mono text-emerald-400 shrink-0 tabular-nums">
                  {recoveryCooldown > 0 ? `En ${recoveryCooldown}d` : formatClp(RECOVERY_SESSION_COST_CLP)}
                </span>
              </button>
            )}
          </div>

          {dtActionFeedback && (
            <div
              className={`rounded-2xl border px-3.5 py-2.5 text-xs space-y-0.5 ${
                dtActionFeedback.isError
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  : 'bg-[#707ef9]/15 border-[#707ef9]/35 text-zinc-100'
              }`}
            >
              <p className="font-medium flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#c8ceff] shrink-0" />
                <span>{dtActionFeedback.title}</span>
              </p>
              {dtActionFeedback.detail && (
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  {dtActionFeedback.detail}
                </p>
              )}
            </div>
          )}

          {/* Weekly Squad Training Load Control */}
          {onSetWeeklyLoad && (
            <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-white flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#a5b0ff]" />
                  <span>Carga semanal del plantel</span>
                </p>
                <span className="text-[10px] font-mono text-zinc-400">
                  {currentLoadMeta.shortLabel}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['REGENERATIVA', 'EQUILIBRADA', 'ALTA'] as DtWeeklyTrainingLoad[]).map(
                  (loadId) => {
                    const lm = WEEKLY_LOAD_META[loadId];
                    const active = currentLoad === loadId;
                    return (
                      <button
                        key={loadId}
                        type="button"
                        id={`btn-dt-load-${loadId.toLowerCase()}`}
                        onClick={() => onSetWeeklyLoad(loadId)}
                        className={`min-h-[36px] rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? loadId === 'ALTA'
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : loadId === 'REGENERATIVA'
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                : 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                            : 'bg-[#111117] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {lm.shortLabel}
                      </button>
                    );
                  }
                )}
              </div>
              <p className="text-[11px] text-zinc-400 leading-snug">
                {currentLoadMeta.desc} ({currentLoadMeta.tags.join(' · ')})
              </p>
            </div>
          )}
        </motion.div>
      )}

      {/* Preseason Plan & Objectives Card */}
      {(() => {
        const hasPendingFriendlies = state.matches.some(
          (m) => m.isUserMatch && !m.played && m.competition === 'AMISTOSO'
        );
        const friendliesDone = state.preseasonFriendliesPlayed ?? 0;
        const showPreseason =
          state.seasonStage === 'SEMESTRE_1' && (hasPendingFriendlies || friendliesDone < 2);
        if (!showPreseason) return null;

        const userPlayers = state.players.filter((p) => p.teamId === state.userClubId);
        const avgSharpness = userPlayers.length
          ? Math.round(
              userPlayers.reduce((sum, p) => sum + (p.sharpness ?? 70), 0) / userPlayers.length
            )
          : 70;
        const fatiguedStartersCount = userPlayers.filter(
          (p) => (p.fitness ?? 100) < FATIGUE_WARN_THRESHOLD
        ).length;
        const selectedPlanId: PreseasonPlanId = state.preseasonPlanId ?? 'EQUILIBRADO';
        const selectedPlan =
          PRESEASON_PLANS.find((pl) => pl.id === selectedPlanId) ?? PRESEASON_PLANS[1];
        const objectiveDone = (id: string) => {
          if (id === 'SHARPNESS_80') return avgSharpness >= 78;
          if (id === 'PLAY_FRIENDLIES') return friendliesDone >= 2;
          if (id === 'ROTATE_SUB21') return fatiguedStartersCount === 0;
          return false;
        };

        return (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
            className="obsidian-card rounded-3xl p-5 space-y-4 border border-[#707ef9]/25"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-[#a5b0ff]">
                  Plan de Pretemporada
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Define la intensidad física aplicada en tus amistosos antes del debut oficial.
                </p>
              </div>
              <span className="text-[11px] font-mono text-zinc-300 tabular-nums">
                Amistosos {friendliesDone}/2 · Ritmo {avgSharpness}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PRESEASON_PLANS.map((plan) => {
                const active = plan.id === selectedPlanId;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => onSetPreseasonPlan?.(plan.id)}
                    disabled={!onSetPreseasonPlan}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:cursor-default ${
                      active
                        ? plan.id === 'EXIGENTE'
                          ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                          : plan.id === 'SUAVE'
                            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                            : 'bg-[#707ef9]/20 border-[#707ef9] text-white'
                        : 'bg-[#111117] border-white/[0.08] text-zinc-300 hover:border-white/[0.2]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{plan.label}</span>
                      <span className="text-[10px] font-mono opacity-80">
                        +{plan.sharpnessGain} ritmo
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 leading-snug">{plan.tagline}</p>
                    <p className="text-[10px] font-mono text-zinc-500 mt-1.5 tabular-nums">
                      Físico {plan.fitnessDelta >= 0 ? `+${plan.fitnessDelta}` : plan.fitnessDelta} · Riesgo {plan.injuryRiskLabel}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-[#0c0c10] border border-white/[0.06] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-zinc-400">
                  Objetivos de preparación
                </p>
                <span className="text-[10px] font-mono text-[#c8ceff]">
                  Intensidad: {selectedPlan.label}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {PRESEASON_OBJECTIVES.map((obj) => {
                  const done = objectiveDone(obj.id);
                  return (
                    <div
                      key={obj.id}
                      className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                        done
                          ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                          : 'bg-[#111117] border-white/[0.06] text-zinc-300'
                      }`}
                    >
                      <p className="font-medium flex items-center gap-1.5">
                        <span
                          className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                            done ? 'bg-emerald-400' : 'bg-zinc-600'
                          }`}
                        />
                        <span className="truncate">{obj.label}</span>
                      </p>
                      <p className="text-[10px] text-zinc-500 mt-1 leading-snug">{obj.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        );
      })()}

      {/* Active Player Promises Tracker */}
      {activePromises.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.06, ease: EDITORIAL_EASE }}
          className="obsidian-card rounded-3xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-white flex items-center gap-1.5">
              <Handshake className="w-4 h-4 text-amber-300" />
              <span>Promesas de minutos activas</span>
            </p>
            <span className="text-[10px] font-mono text-amber-300 tabular-nums">
              {activePromises.length} vigente(s)
            </span>
          </div>
          <div className="space-y-2">
            {activePromises.map((pr) => {
              const target = pr.targetStarts > 0 ? pr.targetStarts : pr.targetAppearances;
              const delivered = pr.targetStarts > 0 ? pr.deliveredStarts : pr.deliveredAppearances;
              const unit = pr.targetStarts > 0 ? 'tit.' : 'part.';
              const daysLeft = Math.max(0, diffDaysISO(state.currentDateISO, pr.deadlineISO));
              return (
                <div
                  key={pr.id}
                  className="rounded-2xl bg-[#111117] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{pr.playerName}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{pr.label}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono font-semibold text-[#c8ceff] tabular-nums">
                      {delivered}/{target} {unit}
                    </p>
                    <p className="text-[10px] font-mono text-zinc-500 tabular-nums">
                      {daysLeft}d restantes
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}
      </div>

      {/* RIGHT: Real-Time Visual News / Instagram / Campus Comments Feed */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.05, ease: EDITORIAL_EASE }}
        className="lg:col-span-7 obsidian-card rounded-3xl overflow-hidden flex flex-col"
      >
        {/* Header + Filter Controls */}
        <div className="px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src={LOGO_LIGHT_SVG}
              alt="UFRO"
              className="w-5 h-5 opacity-85 shrink-0"
            />
            <div>
              <p className="text-xs text-[#a5b0ff]">
                Pulso del Campus · @notintercarreras
              </p>
              <h3 className="text-base font-medium text-white">
                Noticias, Instagram y <span className="font-editorial text-[#c8ceff]">Tribuna</span>
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => handleStepNews(-1)}
              aria-label="Noticia anterior"
              className="w-9 h-9 rounded-full bg-[#111117] border border-white/[0.1] hover:border-white/25 text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => handleStepNews(1)}
              aria-label="Noticia siguiente"
              className="w-9 h-9 rounded-full bg-[#111117] border border-white/[0.1] hover:border-white/25 text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </motion.button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filtros del feed social"
          className="px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#08080c] flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          {(
            [
              ['ALL', 'Todo', feedFilterCounts.ALL],
              ['MENTIONS', 'Mi club', feedFilterCounts.MENTIONS],
              ['NOTICIA', 'Noticias', feedFilterCounts.NOTICIA],
              ['INSTAGRAM', 'Instagram', feedFilterCounts.INSTAGRAM],
              ['RUMORES', 'Rumores', feedFilterCounts.RUMORES],
              ['MEMES_HINCHADA', 'Memes & Hinchada', feedFilterCounts.MEMES_HINCHADA],
              ['JUGADORES_DTS', 'Jugadores & DTs', feedFilterCounts.JUGADORES_DTS],
            ] as Array<[FeedFilter, string, number]>
          ).map(([id, label, count]) => {
            const active = feedFilter === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFeedFilter(id);
                  setCarouselIdx(0);
                  setShowReplyPickerForId(null);
                  setPollFeedback(null);
                }}
                className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#050507]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {label} <span className="font-mono opacity-70 ml-1 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Weekly Campus Trending Topics & Search */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#0a0a0f] flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.08em] text-zinc-500 shrink-0 mr-1">
              <TrendingUp className="w-3 h-3 text-[#a5b0ff]" />
              Tendencias
            </span>
            {trendingTopics.map((topic) => {
              const active = activeTrendId === topic.id;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => {
                    setActiveTrendId((prev) => (prev === topic.id ? null : topic.id));
                    setCarouselIdx(0);
                  }}
                  className={`shrink-0 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    active
                      ? 'bg-[#707ef9]/25 border-[#707ef9] text-white'
                      : 'bg-[#111117] border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.2]'
                  }`}
                >
                  <Hash className="w-2.5 h-2.5 text-[#a5b0ff]" />
                  <span>{topic.tag.replace(/^#/, '')}</span>
                  <span className="text-[10px] text-zinc-500 tabular-nums">{topic.count}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-60 shrink-0">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={feedSearchQuery}
              onChange={(e) => {
                setFeedSearchQuery(e.target.value);
                setCarouselIdx(0);
              }}
              placeholder="Buscar club, jugador o tema..."
              aria-label="Buscar en el feed de noticias"
              className="w-full min-h-[32px] rounded-lg bg-[#111117] border border-white/[0.08] pl-8 pr-7 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
            />
            {feedSearchQuery && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  setFeedSearchQuery('');
                  setCarouselIdx(0);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Visual Featured Post Card */}
        <div className="p-6 flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            {activePost ? (
              <motion.article
                key={activePost.id}
                initial={{ opacity: 0, x: slideDir * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: slideDir * -24 }}
                transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
                className="space-y-4"
              >
                {/* Author Row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {activePost.visualMeta?.clubEscudo ? (
                      <TeamCrest
                        escudo={activePost.visualMeta.clubEscudo}
                        sigla={activePost.visualMeta.clubSigla ?? 'UF'}
                        nombre={activePost.authorLabel}
                        size="xs"
                        className="w-9 h-9 rounded-full border border-white/[0.15] bg-[#111117] p-0.5 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#707ef9]/20 border border-[#707ef9]/40 flex items-center justify-center text-xs font-mono font-semibold text-[#c8ceff] shrink-0">
                        {activePost.type === 'NOTICIA'
                          ? 'NI'
                          : activePost.type === 'INSTAGRAM'
                            ? 'IG'
                            : 'UF'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">
                        {activePost.authorLabel}
                      </p>
                      <p className="text-[11px] text-zinc-500 font-mono truncate">
                        {activePost.handle}
                        {activePost.authorRole
                          ? ` · ${AUTHOR_ROLE_LABELS[activePost.authorRole]}`
                          : ''}
                        {` · ${activePost.dateISO}`}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#c8ceff] shrink-0">
                    {activePost.tag}
                  </span>
                </div>

                {/* Rich Graphic Artwork Banner for Instagram & Match/Press Cards */}
                {(activePost.type === 'INSTAGRAM' || activePost.visualMeta?.scoreLabel || activePost.visualMeta?.statHighlight) && (
                  <div
                    className="rounded-2xl border border-white/[0.1] p-5 relative overflow-hidden"
                    style={{
                      background: `radial-gradient(circle at 85% 15%, ${(activePost.visualMeta?.clubColor ?? '#707ef9')}38 0%, rgba(17,17,23,0.96) 62%, #09090e 100%)`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {activePost.visualMeta?.clubSigla && (
                          <TeamCrest
                            escudo={activePost.visualMeta.clubEscudo}
                            sigla={activePost.visualMeta.clubSigla}
                            nombre={activePost.visualMeta.clubSigla}
                            size="md"
                            className="w-12 h-12 rounded-2xl bg-[#050507]/80 border border-white/[0.12] p-1 shrink-0"
                          />
                        )}
                        {activePost.visualMeta?.scoreLabel ? (
                          <div className="px-3 py-1.5 rounded-xl bg-[#050507]/85 border border-white/[0.12] font-mono text-lg sm:text-xl font-semibold text-white tabular-nums shrink-0">
                            {activePost.visualMeta.scoreLabel}
                          </div>
                        ) : null}
                        {activePost.visualMeta?.rivalSigla && (
                          <TeamCrest
                            escudo={activePost.visualMeta.rivalEscudo}
                            sigla={activePost.visualMeta.rivalSigla}
                            nombre={activePost.visualMeta.rivalSigla}
                            size="md"
                            className="w-12 h-12 rounded-2xl bg-[#050507]/80 border border-white/[0.12] p-1 shrink-0"
                          />
                        )}
                      </div>
                      <img
                        src={LOGO_LIGHT_SVG}
                        alt=""
                        aria-hidden="true"
                        className="w-6 h-6 opacity-45 shrink-0"
                      />
                    </div>
                    {activePost.visualMeta?.statHighlight && (
                      <p className="mt-3 text-[11px] font-mono text-[#c8ceff] tracking-[0.04em]">
                        {activePost.visualMeta.statHighlight}
                      </p>
                    )}
                  </div>
                )}

                {/* Headline & Editorial Body */}
                <div className="space-y-2">
                  <h4 className="text-lg font-medium text-white leading-snug text-balance">
                    {activePost.title}
                  </h4>
                  <p className="text-sm text-zinc-300 leading-relaxed">{activePost.body}</p>
                </div>

                {/* Automatic Milestone Visual Card (results, streaks, transfers, classics, TOTY) */}
                {(() => {
                  const hasBigBanner =
                    activePost.type === 'INSTAGRAM' ||
                    Boolean(activePost.visualMeta?.scoreLabel) ||
                    Boolean(activePost.visualMeta?.statHighlight);
                  if (hasBigBanner || activePost.poll) return null;
                  const card = deriveMilestoneVisualCard(activePost, state);
                  if (!card) return null;
                  return (
                    <div
                      className={`rounded-xl border bg-gradient-to-r px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${card.accentClass}`}
                    >
                      <div className="min-w-0">
                        <p className="text-[10px] font-mono uppercase tracking-[0.1em] text-zinc-400">
                          {card.kicker}
                        </p>
                        <p className="text-xs font-semibold text-white truncate mt-0.5">
                          {card.headline}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono">
                        {card.secondaryStat && (
                          <span className="text-[10px] text-zinc-300">{card.secondaryStat}</span>
                        )}
                        {card.primaryStat && (
                          <span className="px-2 py-0.5 rounded-md bg-black/40 border border-white/[0.1] text-xs font-bold text-white">
                            {card.primaryStat}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Interactive Fan Poll Card */}
                {activePost.poll && (() => {
                  const poll = activePost.poll;
                  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
                  const hasVoted = Boolean(poll.userVotedOptionId);
                  return (
                    <div className="rounded-2xl bg-[#111117] border border-[#707ef9]/35 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff] inline-flex items-center gap-1.5">
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>Encuesta interactiva</span>
                        </p>
                        <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                          {totalVotes} votos
                        </span>
                      </div>
                      <p className="text-xs font-medium text-white">{poll.question}</p>
                      <div className="space-y-2">
                        {poll.options.map((opt) => {
                          const pct =
                            totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                          const isUserChoice = poll.userVotedOptionId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={hasVoted || !onVotePoll}
                              onClick={() => {
                                if (!onVotePoll) return;
                                const res = onVotePoll(activePost.id, opt.id);
                                if (res.summary) setPollFeedback(res.summary);
                              }}
                              className={`w-full relative overflow-hidden rounded-xl border px-3 py-2 text-left transition-colors ${
                                isUserChoice
                                  ? 'border-[#707ef9] bg-[#707ef9]/15'
                                  : hasVoted
                                    ? 'border-white/[0.08] bg-[#0c0c10]'
                                    : 'border-white/[0.1] bg-[#0c0c10] hover:border-[#707ef9]/55 cursor-pointer'
                              }`}
                            >
                              {hasVoted && (
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${pct}%` }}
                                  transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
                                  className={`absolute inset-y-0 left-0 ${
                                    isUserChoice ? 'bg-[#707ef9]/25' : 'bg-white/[0.06]'
                                  }`}
                                />
                              )}
                              <div className="relative flex items-center justify-between gap-2 text-xs">
                                <span
                                  className={
                                    isUserChoice
                                      ? 'font-semibold text-white'
                                      : 'text-zinc-200'
                                  }
                                >
                                  {opt.label}
                                </span>
                                {hasVoted ? (
                                  <span className="font-mono text-[11px] text-[#c8ceff] tabular-nums shrink-0">
                                    {pct}%
                                  </span>
                                ) : opt.effectHint ? (
                                  <span className="text-[10px] font-mono text-zinc-500 shrink-0 hidden sm:inline">
                                    {opt.effectHint}
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {(pollFeedback || hasVoted) && (
                        <p className="text-[11px] font-mono text-emerald-300">
                          {pollFeedback ?? 'Tu voto ya fue registrado en la encuesta de la tribuna.'}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Campus Comments Thread */}
                {activePost.comments && activePost.comments.length > 0 && (
                  <div className="border-t border-white/[0.08] pt-3.5 space-y-2.5">
                    <p className="text-[11px] text-zinc-500">
                      Comentarios del campus · {activePost.comments.length} en hilo
                    </p>
                    <div className="space-y-2">
                      {activePost.comments.map((cm, idx) => {
                        const roleText = cm.role ? AUTHOR_ROLE_LABELS[cm.role] : null;
                        return (
                          <motion.div
                            key={cm.id ?? `${activePost.id}-cm-${idx}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                            className={`flex items-start justify-between gap-3 text-xs ${
                              cm.isDtReply
                                ? 'pl-3 border-l-2 border-[#707ef9] py-0.5'
                                : cm.isFollowUp
                                  ? 'pl-5 border-l border-white/[0.12] py-0.5'
                                  : ''
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-[11px] font-mono text-zinc-500 flex flex-wrap items-center gap-x-1.5">
                                <span
                                  className={
                                    cm.isDtReply ? 'text-[#c8ceff] font-medium' : 'text-zinc-300'
                                  }
                                >
                                  {cm.handle}
                                </span>
                                {roleText && <span>· {roleText}</span>}
                                {cm.isFollowUp && (
                                  <span className="text-[#a5b0ff]">
                                    {cm.handle.toLowerCase() === activePost.handle.toLowerCase()
                                      ? '· Respuesta del autor'
                                      : '· Respuesta al DT'}
                                  </span>
                                )}
                              </p>
                              <p className="text-zinc-200 leading-relaxed">{cm.text}</p>
                            </div>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.85 }}
                              onClick={() => onToggleCommentLike?.(activePost.id, idx)}
                              aria-label={`Me gusta en comentario de ${cm.handle}`}
                              aria-pressed={Boolean(cm.likedByDt)}
                              className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                                cm.likedByDt
                                  ? 'text-rose-400'
                                  : 'text-zinc-500 hover:text-rose-300'
                              }`}
                            >
                              <Heart
                                className={`w-3 h-3 ${cm.likedByDt ? 'fill-current' : ''}`}
                              />
                              <span>{cm.likes}</span>
                            </motion.button>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Engagement Bar + Interactive DT Reply */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                    <div className="flex items-center gap-4 font-mono tabular-nums">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        onClick={() => onToggleLike?.(activePost.id)}
                        className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          activePost.likedByDt
                            ? 'text-rose-400'
                            : 'text-zinc-400 hover:text-rose-300'
                        }`}
                      >
                        <Heart
                          className={`w-4 h-4 ${activePost.likedByDt ? 'fill-current' : ''}`}
                        />
                        <span>{activePost.likes}</span>
                      </motion.button>
                      <span className="inline-flex items-center gap-1.5 text-zinc-400">
                        <MessageCircle className="w-4 h-4" />
                        <span>{activePost.commentsCount}</span>
                      </span>
                      {onReplyNewsPost && !activePost.dtReplied && (
                        <button
                          type="button"
                          onClick={() =>
                            setShowReplyPickerForId((prev) =>
                              prev === activePost.id ? null : activePost.id
                            )
                          }
                          className="font-sans inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#111117] hover:bg-white/[0.08] border border-white/[0.1] text-[11px] text-[#c8ceff] cursor-pointer"
                        >
                          <Megaphone className="w-3 h-3" />
                          <span>Comentar como DT</span>
                        </button>
                      )}
                      {activePost.dtReplied && (
                        <span className="font-sans text-[11px] text-emerald-400">
                          Comentaste como DT
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums text-zinc-500">
                      {safeNewsIdx + 1} / {filteredNews.length}
                    </span>
                  </div>

                  <AnimatePresence initial={false}>
                    {showReplyPickerForId === activePost.id && !activePost.dtReplied && onReplyNewsPost && (
                      <motion.div
                        key={`picker-${activePost.id}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
                        className="rounded-2xl bg-[#111117] border border-[#707ef9]/35 p-3 space-y-2"
                      >
                        <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                          Elige el tono de tu respuesta como DT
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {getReplyToneOptionsForPost(activePost).map((opt) => (
                            <motion.button
                              key={opt.stance}
                              type="button"
                              whileTap={{ scale: 0.98 }}
                              onClick={() => {
                                const res = onReplyNewsPost(activePost.id, opt.stance);
                                setShowReplyPickerForId(null);
                                if (res.effectLabel) setReplyFeedback(res.effectLabel);
                              }}
                              className="rounded-xl bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.2] px-3 py-2 text-left transition-colors cursor-pointer"
                            >
                              <p className="text-xs font-medium text-white flex items-center gap-1.5">
                                {(opt.stance === 'banter' || opt.stance === 'challenge_rival') && (
                                  <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                                {opt.stance === 'play_along' && (
                                  <Smile className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                )}
                                {(opt.stance === 'defend_player' || opt.stance === 'deny_rumor') && (
                                  <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                )}
                                {opt.stance === 'respectful' && (
                                  <Handshake className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                )}
                                {opt.stance === 'thank' && (
                                  <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                )}
                                {opt.stance === 'back_squad' && (
                                  <Users className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                                )}
                                <span>{opt.label}</span>
                              </p>
                              <p className="text-[10px] font-mono text-zinc-400 mt-0.5">
                                {opt.hint}
                              </p>
                            </motion.button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {activePost.dtReplied && (activePost.replyEffectSummary || replyFeedback) && (
                    <p className="text-[11px] font-mono text-emerald-300">
                      Respuesta publicada · {activePost.replyEffectSummary ?? replyFeedback}
                    </p>
                  )}
                </div>
              </motion.article>
            ) : (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs text-zinc-400">
                  No hay publicaciones en esta categoría todavía.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFeedFilter('ALL');
                    setActiveTrendId(null);
                    setFeedSearchQuery('');
                    setCarouselIdx(0);
                  }}
                  className="text-xs text-[#a5b0ff] hover:text-white underline cursor-pointer"
                >
                  Restablecer filtros y ver todo
                </button>
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* Compact Clickable Headlines Strip */}
        <div className="border-t border-white/[0.08] divide-y divide-white/[0.06] bg-[#08080c]">
          {filteredNews.slice(0, 6).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSlideDir(idx >= safeNewsIdx ? 1 : -1);
                setCarouselIdx(idx);
                setShowReplyPickerForId(null);
              }}
              className={`w-full text-left px-6 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                idx === safeNewsIdx ? 'bg-white/[0.06] text-white' : 'hover:bg-white/[0.03] text-zinc-300'
              }`}
            >
              <span className="text-xs truncate">{item.title}</span>
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                {item.authorRole ? `${AUTHOR_ROLE_LABELS[item.authorRole]} · ` : ''}
                {item.handle}
              </span>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
    </div>
  );
}
