import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  FastForward,
  Heart,
  HeartPulse,
  Megaphone,
  MessageCircle,
  Mic,
  Play,
  SkipForward,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { LOGO_LIGHT_SVG } from '../../data/ufroSeed';
import type { DtCareerState, DtNewsPost } from '../../domain/dtCareer/types';
import {
  computeStandings,
  diffDaysISO,
  formatCareerDateSpanish,
  getNextUserMatch,
  isInTransferWindow,
} from '../../domain/dtCareer/seasonEngine';
import {
  getRecoverySessionCooldownRemaining,
  getTeamMeetingCooldownRemaining,
  hasCompletedPreMatchPress,
  RECOVERY_SESSION_COST_CLP,
  type FeedReplyStance,
  type PreMatchPressStance,
  type TeamMeetingTone,
} from '../../domain/dtCareer/interactionsEngine';
import { formatClp } from '../../domain/dtCareer/clubValuation';
import { TeamCrest } from '../TeamCrest';
import { EDITORIAL_EASE } from '../MotionPrimitives';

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
  onReplyNewsPost?: (
    postId: string,
    stance: FeedReplyStance
  ) => { effectLabel?: string; error?: string };
}

type FeedFilter = 'ALL' | DtNewsPost['type'];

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
  onReplyNewsPost,
}: DtCentralTabProps) {
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('ALL');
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

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const nextMatch = getNextUserMatch(state);
  const inWindow = isInTransferWindow(state);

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

  const filteredNews = useMemo(() => {
    if (feedFilter === 'ALL') return state.newsFeed;
    return state.newsFeed.filter((n) => n.type === feedFilter);
  }, [state.newsFeed, feedFilter]);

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

  const handleStepNews = (dir: -1 | 1) => {
    setSlideDir(dir);
    setCarouselIdx((i) => i + dir);
    setShowReplyPickerForId(null);
    setReplyFeedback(null);
  };

  return (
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
                Ventana de traspasos abierta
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
        <div className="px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#08080c] flex flex-wrap items-center gap-1.5">
          {(
            [
              ['ALL', 'Todo', state.newsFeed.length],
              ['NOTICIA', 'Noticias', state.newsFeed.filter((n) => n.type === 'NOTICIA').length],
              ['INSTAGRAM', 'Instagram', state.newsFeed.filter((n) => n.type === 'INSTAGRAM').length],
              ['COMENTARIO', 'Comentarios', state.newsFeed.filter((n) => n.type === 'COMENTARIO').length],
            ] as Array<[FeedFilter, string, number]>
          ).map(([id, label, count]) => {
            const active = feedFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFeedFilter(id);
                  setCarouselIdx(0);
                }}
                className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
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
                        {activePost.handle} · {activePost.dateISO}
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

                {/* Campus Comments Thread */}
                {activePost.comments && activePost.comments.length > 0 && (
                  <div className="rounded-2xl bg-[#111117] border border-white/[0.06] p-3.5 space-y-2.5">
                    <p className="text-[11px] text-zinc-500">
                      Comentarios recientes del campus
                    </p>
                    {activePost.comments.map((cm, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-3 text-xs">
                        <p className="text-zinc-300 leading-relaxed">
                          <span className="font-mono text-[#c8ceff] mr-1.5">{cm.handle}</span>
                          {cm.text}
                        </p>
                        <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                          {cm.likes} ♥
                        </span>
                      </div>
                    ))}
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

                  {showReplyPickerForId === activePost.id && !activePost.dtReplied && onReplyNewsPost && (
                    <div className="rounded-2xl bg-[#111117] border border-[#707ef9]/35 p-3 space-y-2">
                      <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff]">
                        Publicar respuesta oficial en el hilo
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(
                          [
                            ['thank', 'Agradecer a la barra', '+3 Hinchada'],
                            ['back_squad', 'Respaldar plantel', '+2 Moral · +1 Hinchada'],
                            ['banter', 'Picardía en redes', '+2 Hinchada · +1 Rep'],
                          ] as Array<[FeedReplyStance, string, string]>
                        ).map(([stance, label, hint]) => (
                          <button
                            key={stance}
                            type="button"
                            onClick={() => {
                              const res = onReplyNewsPost(activePost.id, stance);
                              setShowReplyPickerForId(null);
                              if (res.effectLabel) setReplyFeedback(res.effectLabel);
                            }}
                            className="rounded-xl bg-[#08080c] hover:bg-white/[0.06] border border-white/[0.08] px-3 py-2 text-left cursor-pointer"
                          >
                            <p className="text-xs font-medium text-white">{label}</p>
                            <p className="text-[10px] font-mono text-zinc-400 mt-0.5">{hint}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {replyFeedback && activePost.dtReplied && (
                    <p className="text-[11px] font-mono text-emerald-300">
                      Comentario publicado · {replyFeedback}
                    </p>
                  )}
                </div>
              </motion.article>
            ) : (
              <div className="py-10 text-center text-xs text-zinc-500">
                No hay publicaciones en esta categoría todavía.
              </div>
            )}
          </AnimatePresence>
        </div>

        {/* Compact Clickable Headlines Strip */}
        <div className="border-t border-white/[0.08] divide-y divide-white/[0.06] bg-[#08080c]">
          {filteredNews.slice(0, 5).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSlideDir(idx >= safeNewsIdx ? 1 : -1);
                setCarouselIdx(idx);
              }}
              className={`w-full text-left px-6 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                idx === safeNewsIdx ? 'bg-white/[0.06] text-white' : 'hover:bg-white/[0.03] text-zinc-300'
              }`}
            >
              <span className="text-xs truncate">{item.title}</span>
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                {item.handle}
              </span>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
