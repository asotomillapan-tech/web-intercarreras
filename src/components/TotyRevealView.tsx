import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DISCIPLINES, DISCIPLINE_MAP } from '../data/ufroSeed';
import { formatDorsalLabel } from '../domain/attendanceEngine';
import type { NavSection } from '../domain/navigationRoutes';
import {
  buildTotyRevealLineupForDiscipline,
  canAccessTotyRevealPreview,
  canViewTotyReveal,
  getCleanTotySurnames,
  isRenderableRevealCardImage,
  isTotyRevealPublic,
  normalizeTotyRevealConfig,
  type TotyRevealCardItem,
  type TotyRevealDisciplineLineup,
} from '../domain/totyRevealEngine';
import type {
  AppUserProfile,
  DisciplineId,
  TournamentState,
} from '../types/tournament';
import { TeamCrest } from './TeamCrest';
import { TotyBlankCardArtwork, TotyWinnerCollectorCard } from './TotyRevealCard';
import { TotyCoBrandLockup, TotyCrestBadge, TotyWordmark } from './TotyVisuals';

interface TotyRevealViewProps {
  state: TournamentState;
  currentUser: AppUserProfile | null;
  publicLineups?: Partial<Record<DisciplineId, TotyRevealDisciplineLineup>> | null;
  loadingPublicLineups?: boolean;
  onBackToPanel: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenAuth: () => void;
}

type RevealPhase = 'intro' | 'gallery';

const FLUID_EASE = [0.22, 1, 0.36, 1] as const;

export function TotyRevealView({
  state,
  currentUser,
  publicLineups,
  loadingPublicLineups = false,
  onBackToPanel,
  onNavigate,
  onOpenAuth,
}: TotyRevealViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const hasAdminAccess = canAccessTotyRevealPreview(currentUser);
  const revealConfig = useMemo(
    () => normalizeTotyRevealConfig(state.totyRevealConfig),
    [state.totyRevealConfig]
  );
  const revealIsPublic = isTotyRevealPublic(revealConfig);
  const canViewReveal = canViewTotyReveal(currentUser, revealConfig);

  const [phase, setPhase] = useState<RevealPhase>(() =>
    revealConfig.introEnabled ? 'intro' : 'gallery'
  );
  const [paradeIndex, setParadeIndex] = useState(0);
  const [activeDisciplineId, setActiveDisciplineId] = useState<DisciplineId>('f7-h-1');
  const [revealedKeysByDisc, setRevealedKeysByDisc] = useState<Record<string, string[]>>({});
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);

  const blankCards = revealConfig.blankCards;

  // Cycle blank cards one by one during the intro parade
  useEffect(() => {
    if (!canViewReveal || phase !== 'intro' || blankCards.length <= 1) return;
    const intervalMs = prefersReducedMotion ? 3200 : 1850;
    const id = window.setInterval(() => {
      setParadeIndex((prev) => (prev + 1) % blankCards.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [canViewReveal, phase, blankCards.length, prefersReducedMotion]);

  // Reset parade index cleanly if admin edits blank card count
  useEffect(() => {
    setParadeIndex((prev) => (blankCards.length > 0 ? prev % blankCards.length : 0));
  }, [blankCards.length]);

  // Precompute lineups across all 8 divisions (admin uses live ballots; public visitors use server-computed reveal payload)
  const lineupsByDiscipline = useMemo(() => {
    const map = {} as Record<DisciplineId, TotyRevealDisciplineLineup>;
    const useClientAdminLineups = hasAdminAccess && state.totyBallots.length > 0;
    for (const disc of DISCIPLINES) {
      const serverLineup = !useClientAdminLineups ? publicLineups?.[disc.id] : undefined;
      if (serverLineup) {
        map[disc.id] = {
          ...serverLineup,
          cards: serverLineup.cards.map((card) => {
            const liveUrl =
              card.player && state.totyPlayerCards
                ? state.totyPlayerCards[card.player.id]
                : undefined;
            const resolvedCustomUrl =
              liveUrl && isRenderableRevealCardImage(liveUrl) ? liveUrl : card.customCardUrl;
            return resolvedCustomUrl ? { ...card, customCardUrl: resolvedCustomUrl } : card;
          }),
        };
      } else {
        map[disc.id] = buildTotyRevealLineupForDiscipline({
          disciplineId: disc.id,
          sportType: disc.sportType,
          ballots: state.totyBallots,
          players: state.players,
          teams: state.teams,
          matches: state.matches,
          totyConfig: state.totyConfigs?.[disc.id] ?? null,
          playerCardImages: state.totyPlayerCards,
        });
      }
    }
    return map;
  }, [
    hasAdminAccess,
    publicLineups,
    state.totyBallots,
    state.players,
    state.teams,
    state.matches,
    state.totyConfigs,
    state.totyPlayerCards,
  ]);

  const activeDiscipline = DISCIPLINE_MAP[activeDisciplineId];
  const activeLineup = lineupsByDiscipline[activeDisciplineId];
  const revealedSet = useMemo(
    () => new Set(revealedKeysByDisc[activeDisciplineId] ?? []),
    [revealedKeysByDisc, activeDisciplineId]
  );

  const selectedCardIndex = useMemo(() => {
    if (!selectedSlotKey) return -1;
    return activeLineup.cards.findIndex((c) => c.slotKey === selectedSlotKey);
  }, [activeLineup.cards, selectedSlotKey]);

  const selectedCard: TotyRevealCardItem | null =
    selectedCardIndex >= 0 ? activeLineup.cards[selectedCardIndex] : null;

  const markSlotRevealed = useCallback((disciplineId: DisciplineId, slotKey: string) => {
    setRevealedKeysByDisc((prev) => {
      const existing = prev[disciplineId] ?? [];
      if (existing.includes(slotKey)) return prev;
      return { ...prev, [disciplineId]: [...existing, slotKey] };
    });
  }, []);

  const handleOpenCard = useCallback(
    (slotKey: string) => {
      markSlotRevealed(activeDisciplineId, slotKey);
      setSelectedSlotKey(slotKey);
    },
    [activeDisciplineId, markSlotRevealed]
  );

  const handleStepSpotlight = useCallback(
    (delta: -1 | 1) => {
      if (activeLineup.cards.length === 0 || selectedCardIndex === -1) return;
      const nextIdx =
        (selectedCardIndex + delta + activeLineup.cards.length) % activeLineup.cards.length;
      const nextCard = activeLineup.cards[nextIdx];
      if (!nextCard) return;
      markSlotRevealed(activeDisciplineId, nextCard.slotKey);
      setSelectedSlotKey(nextCard.slotKey);
    },
    [activeDisciplineId, activeLineup.cards, markSlotRevealed, selectedCardIndex]
  );

  const allRevealedInActive =
    activeLineup.cards.length > 0 &&
    activeLineup.cards.every((c) => revealedSet.has(c.slotKey));

  const handleToggleRevealAll = () => {
    if (allRevealedInActive) {
      setRevealedKeysByDisc((prev) => ({ ...prev, [activeDisciplineId]: [] }));
    } else {
      setRevealedKeysByDisc((prev) => ({
        ...prev,
        [activeDisciplineId]: activeLineup.cards.map((c) => c.slotKey),
      }));
    }
  };

  // Keyboard navigation in Spotlight mode (Left, Right, Escape)
  useEffect(() => {
    if (!selectedSlotKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSlotKey(null);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepSpotlight(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepSpotlight(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSlotKey, handleStepSpotlight]);

  // Lock body scroll while Spotlight overlay is open
  useEffect(() => {
    if (!selectedSlotKey) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedSlotKey]);

  // -------------------------------------------------------------------------
  // Strictly gated non-admin view while reveal is private (never exposes winners)
  // -------------------------------------------------------------------------
  if (!canViewReveal) {
    return (
      <section className="toty-stage-bg relative min-h-[100dvh] flex flex-col items-center justify-center px-6 py-16 overflow-hidden">
        <div aria-hidden="true" className="toty-grain absolute inset-0" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgba(37,99,235,0.22),transparent_62%)]"
        />
        <div className="relative z-10 max-w-lg w-full text-center flex flex-col items-center">
          <TotyCoBrandLockup />
          <div className="mt-8">
            <TotyWordmark size="banner" />
          </div>

          <div className="mt-8 w-full rounded-3xl border border-[#b8dcff]/20 bg-[#060d24]/82 backdrop-blur-md p-6 sm:p-8 space-y-4 shadow-[0_24px_60px_-24px_rgba(4,10,30,0.85)]">
            <div className="mx-auto w-12 h-12 rounded-2xl border border-[#b8dcff]/25 bg-[#1842b8]/25 flex items-center justify-center text-[#dbeeff]">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              Revelación TOTY en preparación
            </h1>
            <p className="text-sm text-[#b8dcff]/80 leading-relaxed">
              Este entorno interactivo es exclusivo para administración mientras preparamos la
              revelación oficial del Equipo del Año UFRO.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('inicio')}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-full text-sm font-semibold bg-white text-[#060b1d] hover:bg-[#dbeeff] transition-colors cursor-pointer whitespace-nowrap"
              >
                Volver al inicio
              </button>
              {!currentUser && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-[#b8dcff]/30 bg-white/[0.06] text-white hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Iniciar sesión</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Compute the 3 visible parade cards (previous, active center-sweeping, next)
  const paradeCount = blankCards.length;
  const activeParadeCard = blankCards[paradeIndex] ?? blankCards[0];
  const prevParadeCard =
    paradeCount > 1 ? blankCards[(paradeIndex - 1 + paradeCount) % paradeCount] : null;
  const nextParadeCard =
    paradeCount > 1 ? blankCards[(paradeIndex + 1) % paradeCount] : null;

  return (
    <div className="toty-stage-bg relative min-h-[100dvh] flex flex-col text-white overflow-x-clip">
      <div aria-hidden="true" className="toty-grain fixed inset-0" />
      {/* Sculpted sapphire ambient illumination */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgba(59,130,246,0.22),transparent_56%),radial-gradient(ellipse_at_50%_100%,rgba(12,35,112,0.55),transparent_58%)]"
      />

      {/* Minimal Floating Control Header (<= 56px tall, respecting mobile viewport cap) */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#b8dcff]/14 bg-[#050b1f]/80 backdrop-blur-md">
        <div className="max-w-[1380px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {hasAdminAccess ? (
              <>
                <button
                  type="button"
                  onClick={onBackToPanel}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[#b8dcff]/22 bg-white/[0.05] text-[#dbeeff] hover:bg-white/[0.12] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Panel Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('inicio')}
                  className="hidden sm:inline-flex items-center text-xs text-[#b8dcff]/75 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Inicio
                </button>
                <span className="hidden md:inline text-xs text-[#b8dcff]/65 truncate">
                  {revealIsPublic ? 'Revelación pública' : 'Entorno privado'} ·{' '}
                  <span className="text-[#dbeeff] font-mono">/toty</span>
                </span>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('inicio')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[#b8dcff]/22 bg-white/[0.05] text-[#dbeeff] hover:bg-white/[0.12] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver al inicio</span>
                </button>
                <span className="hidden sm:inline text-xs text-[#b8dcff]/75 truncate">
                  Revelación Oficial · TOTYs {state.temporada}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {phase === 'gallery' && (
              <>
                <button
                  type="button"
                  onClick={handleToggleRevealAll}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[#b8dcff]/22 bg-white/[0.05] text-[#dbeeff] hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {allRevealedInActive ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Ocultar cartas</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Revelar todas</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSlotKey(null);
                    setParadeIndex(0);
                    setPhase('intro');
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[#b8dcff]/22 bg-white/[0.05] text-[#dbeeff] hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Repetir intro</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Animated Stage: Phase 1 (Intro) -> Phase 2 (Interactive Division Gallery) */}
      <div className="relative z-10 flex-1 flex flex-col">
        <AnimatePresence mode="wait">
          {phase === 'intro' ? (
            <motion.section
              key="toty-intro-stage"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.55, ease: FLUID_EASE }}
              className="relative flex-1 min-h-[calc(100dvh-3.5rem)] flex flex-col items-center justify-center px-4 sm:px-6 py-10 overflow-hidden"
            >
              {/* Background Dynamic Sequential Blank Cards Parade */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                {/* Orbiting depth rails */}
                <div className="relative w-full max-w-[1320px] h-[440px] sm:h-[520px] flex items-center justify-center">
                  {/* Trailing left depth card */}
                  {prevParadeCard && (
                    <motion.div
                      key={`prev-${prevParadeCard.id}-${paradeIndex}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0.25 }
                          : { x: 0, y: 12, scale: 0.94, rotate: -4, opacity: 0.55 }
                      }
                      animate={
                        prefersReducedMotion
                          ? { x: -340, y: 18, scale: 0.78, rotate: -14, opacity: 0.28 }
                          : { x: -370, y: 24, scale: 0.78, rotate: -15, opacity: 0.28 }
                      }
                      transition={{ duration: 0.95, ease: FLUID_EASE }}
                      className="hidden md:block absolute"
                    >
                      <TotyBlankCardArtwork card={prevParadeCard} size="md" />
                    </motion.div>
                  )}

                  {/* Active sweeping blank card passing dynamically across center stage */}
                  <AnimatePresence mode="popLayout" initial={false}>
                    {activeParadeCard && (
                      <motion.div
                        key={`active-${activeParadeCard.id}-${paradeIndex}`}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { x: 420, y: 34, scale: 0.76, rotate: 14, opacity: 0 }
                        }
                        animate={
                          prefersReducedMotion
                            ? { opacity: 0.42 }
                            : { x: 0, y: -12, scale: 1.04, rotate: 0, opacity: 0.46 }
                        }
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { x: -420, y: 34, scale: 0.76, rotate: -14, opacity: 0 }
                        }
                        transition={{ duration: 0.92, ease: FLUID_EASE }}
                        className="absolute"
                      >
                        <TotyBlankCardArtwork card={activeParadeCard} size="lg" />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Incoming right depth card */}
                  {nextParadeCard && (
                    <motion.div
                      key={`next-${nextParadeCard.id}-${paradeIndex}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0.24 }
                          : { x: 490, y: 36, scale: 0.72, rotate: 18, opacity: 0 }
                      }
                      animate={
                        prefersReducedMotion
                          ? { x: 340, y: 18, scale: 0.78, rotate: 14, opacity: 0.28 }
                          : { x: 370, y: 24, scale: 0.78, rotate: 15, opacity: 0.28 }
                      }
                      transition={{ duration: 0.95, ease: FLUID_EASE }}
                      className="hidden md:block absolute"
                    >
                      <TotyBlankCardArtwork card={nextParadeCard} size="md" />
                    </motion.div>
                  )}
                </div>

                {/* Soft radial vignette so center Logo + Isotipo + REVELAR button command maximum contrast */}
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(5,10,28,0.72)_0%,rgba(5,10,28,0.44)_44%,rgba(5,10,28,0.82)_100%)]" />
              </div>

              {/* Center Focal Anchor: Official TOTY Isotipo + Logo + REVELAR CTA */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: FLUID_EASE }}
                className="relative z-10 max-w-2xl w-full text-center flex flex-col items-center"
              >
                <TotyCoBrandLockup />

                {/* Crowned TOTY Isotipo centered right above the Logo */}
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.75, delay: 0.08, ease: FLUID_EASE }}
                  className="mt-7 sm:mt-8"
                >
                  <TotyCrestBadge className="h-16 sm:h-20 w-auto drop-shadow-[0_14px_34px_rgba(110,175,255,0.52)]" />
                </motion.div>

                {/* Official TOTY Logo Wordmark */}
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.75, delay: 0.16, ease: FLUID_EASE }}
                  className="mt-5 px-2"
                >
                  <TotyWordmark size="hero" />
                </motion.div>

                <motion.p
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.24, ease: FLUID_EASE }}
                  className="mt-4 text-sm sm:text-base font-editorial italic text-[#dbeeff]/88 tracking-wide"
                >
                  {revealConfig.headline}
                </motion.p>

                {/* Active card parade caption (unboxed, clean) */}
                {activeParadeCard && (
                  <p className="mt-2 text-[11px] uppercase tracking-[0.26em] text-[#8bbaff]/75 tabular-nums">
                    {activeParadeCard.positionTag} · {activeParadeCard.label}
                  </p>
                )}

                {/* Dominant Primary Action Button: REVELAR */}
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.32, ease: FLUID_EASE }}
                  className="mt-8 sm:mt-10"
                >
                  <button
                    type="button"
                    data-testid="toty-reveal-start-btn"
                    onClick={() => setPhase('gallery')}
                    className="group relative min-h-[54px] px-11 sm:px-14 py-3.5 rounded-full bg-white text-[#060b1d] font-bold text-sm sm:text-base tracking-[0.22em] uppercase hover:bg-[#dbeeff] active:scale-[0.98] transition-all cursor-pointer shadow-[0_20px_50px_-12px_rgba(139,186,255,0.68)] inline-flex items-center gap-3 whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4 text-[#1842b8] transition-transform duration-300 group-hover:rotate-12" />
                    <span>{revealConfig.ctaLabel || 'REVELAR'}</span>
                  </button>
                </motion.div>

                {/* Parade progress indicator */}
                {blankCards.length > 1 && (
                  <div className="mt-8 flex items-center gap-2" aria-hidden="true">
                    {blankCards.map((card, idx) => (
                      <span
                        key={card.id}
                        className={`h-1 rounded-full transition-all duration-500 ${
                          idx === paradeIndex
                            ? 'w-7 bg-[#dbeeff]'
                            : 'w-2 bg-[#b8dcff]/28'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </motion.div>
            </motion.section>
          ) : (
            /* Phase 2: Interactive Division-by-Division TOTY Card Gallery */
            <motion.section
              key="toty-gallery-stage"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: FLUID_EASE }}
              className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-16 space-y-7"
            >
              {/* Gallery Top Brand & Division Title */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <TotyCrestBadge className="h-9 w-auto" />
                    <div className="h-6 w-px bg-[#b8dcff]/30" aria-hidden="true" />
                    <span className="text-xs uppercase tracking-[0.24em] text-[#8bbaff] font-semibold">
                      Equipo del Año · {state.temporada}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-white">
                    {activeDiscipline.nombre}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#b8dcff]/80 tabular-nums">
                    {activeLineup.formationName} · {activeLineup.cards.length} cartas ·{' '}
                    {activeLineup.totalBallots}{' '}
                    {activeLineup.totalBallots === 1 ? 'papeleta válida' : 'papeletas válidas'}
                  </p>
                </div>

                <div className="text-xs text-[#b8dcff]/75 sm:text-right tabular-nums">
                  <span>
                    Cartas reveladas en esta división:{' '}
                    <strong className="text-white">
                      {revealedSet.size} / {activeLineup.cards.length}
                    </strong>
                  </span>
                  <p className="text-[11px] text-[#8bbaff]/70 mt-0.5">
                    Presiona cualquier carta para revelar al jugador y el resultado de su equipo
                  </p>
                </div>
              </div>

              {/* Division Selector Strip (Single-line scrollable tabs, >= 44px touch targets) */}
              <div
                role="tablist"
                aria-label="Divisiones TOTY"
                className="flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
              >
                {DISCIPLINES.map((disc) => {
                  const isActive = disc.id === activeDisciplineId;
                  const lineup = lineupsByDiscipline[disc.id];
                  const discRevealedCount = (revealedKeysByDisc[disc.id] ?? []).length;

                  return (
                    <button
                      key={disc.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        setSelectedSlotKey(null);
                        setActiveDisciplineId(disc.id);
                      }}
                      className={`min-h-[44px] px-4 py-2 rounded-full text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 border transition-all cursor-pointer inline-flex items-center gap-2 ${
                        isActive
                          ? 'toty-tab-active text-white'
                          : 'border-[#b8dcff]/16 bg-[#071130]/55 text-[#b8dcff]/80 hover:text-white hover:border-[#b8dcff]/36'
                      }`}
                    >
                      <span>{disc.nombreCorto}</span>
                      <span
                        className={`text-[11px] tabular-nums ${
                          isActive ? 'text-[#dbeeff]' : 'text-[#8bbaff]/65'
                        }`}
                      >
                        {discRevealedCount}/{lineup.cards.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {loadingPublicLineups && activeLineup.totalBallots === 0 ? (
                <div className="rounded-2xl border border-[#b8dcff]/20 bg-[#071130]/70 px-5 py-6 flex items-center justify-center gap-3 text-xs sm:text-sm text-[#dbeeff]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#8bbaff] shrink-0" />
                  <span>Cargando equipos ideales oficiales de los TOTYs…</span>
                </div>
              ) : activeLineup.totalBallots === 0 ? (
                <div className="rounded-2xl border border-[#b8dcff]/18 bg-[#071130]/65 px-4 py-3 text-xs text-[#dbeeff]/85">
                  Todavía no hay papeletas TOTY registradas en{' '}
                  <strong>{activeDiscipline.nombre}</strong>. Puedes recorrer igualmente las cartas
                  de la formación para revisar la presentación.
                </div>
              ) : null}

              {/* Card-by-Card Interactive Grid */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeDisciplineId}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35, ease: FLUID_EASE }}
                  className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6"
                >
                  {activeLineup.cards.map((card, idx) => {
                    const isRevealed = revealedSet.has(card.slotKey);
                    const isCurrentlySelected = selectedSlotKey === card.slotKey;

                    return (
                      <motion.div
                        key={card.slotKey}
                        layoutId={`toty-card-${activeDisciplineId}-${card.slotKey}`}
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.45,
                          delay: prefersReducedMotion ? 0 : idx * 0.045,
                          ease: FLUID_EASE,
                        }}
                        whileHover={prefersReducedMotion ? undefined : { y: -6 }}
                        className="w-full"
                      >
                        <TotyWinnerCollectorCard
                          item={card}
                          temporada={state.temporada}
                          revealed={isRevealed}
                          variant="grid"
                          isSelected={isCurrentlySelected}
                          onSelect={() => handleOpenCard(card.slotKey)}
                        />
                      </motion.div>
                    );
                  })}
                </motion.div>
              </AnimatePresence>
            </motion.section>
          )}
        </AnimatePresence>
      </div>

      {/* Phase 3: Fluid Card Spotlight Overlay
          - Desktop (lg+): Player Stats + Team Standing on LEFT, Enlarged TOTY Card on RIGHT
          - Mobile (< lg): Enlarged TOTY Card on TOP with prev/next arrows, Stats + Standing stacked cleanly BELOW */}
      <AnimatePresence>
        {selectedCard && (
          <motion.div
            key="toty-spotlight-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={
              selectedCard.player
                ? `Carta TOTY de ${[selectedCard.player.nombre, getCleanTotySurnames(selectedCard.player)].filter(Boolean).join(' ')}`
                : `Carta TOTY ${selectedCard.positionLabel}`
            }
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
            onClick={() => setSelectedSlotKey(null)}
            className="fixed inset-0 z-50 bg-[#030716]/94 backdrop-blur-xl overflow-y-auto"
          >
            {/* Spotlight ambient glow behind the right card */}
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_75%_48%,rgba(59,130,246,0.24),transparent_48%),radial-gradient(circle_at_24%_52%,rgba(15,42,136,0.28),transparent_54%)]"
            />

            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 min-h-[100dvh] max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-4 sm:py-6 flex flex-col justify-between gap-6"
            >
              {/* Top Spotlight Bar (compact <= 52px) */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedSlotKey(null)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium border border-[#b8dcff]/22 bg-white/[0.06] text-[#dbeeff] hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Volver a cartas</span>
                </button>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-[#b8dcff]/80 tabular-nums">
                    {selectedCardIndex + 1} / {activeLineup.cards.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedSlotKey(null)}
                    aria-label="Cerrar presentación"
                    className="w-11 h-11 rounded-full border border-[#b8dcff]/22 bg-white/[0.06] text-[#dbeeff] hover:bg-white/[0.15] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Main Responsive Split Stage:
                  Mobile: Card FIRST (top), Stats SECOND (below)
                  Desktop (lg:): Stats on LEFT (order-1, col-span-7), Card on RIGHT (order-2, col-span-5) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center my-auto">
                {/* RIGHT on Desktop / TOP on Mobile: Enlarged Fluid TOTY Card */}
                <div className="order-1 lg:order-2 lg:col-span-5 flex flex-col items-center justify-center">
                  <div className="relative w-full flex items-center justify-center gap-2 sm:gap-4">
                    {/* Mobile quick prev arrow */}
                    <button
                      type="button"
                      onClick={() => handleStepSpotlight(-1)}
                      aria-label="Carta anterior"
                      className="lg:hidden w-11 h-11 shrink-0 rounded-full border border-[#b8dcff]/25 bg-[#071130]/85 text-[#dbeeff] hover:bg-[#1842b8]/50 inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <motion.div
                      layoutId={`toty-card-${activeDisciplineId}-${selectedCard.slotKey}`}
                      transition={{
                        type: 'spring',
                        stiffness: 240,
                        damping: 26,
                      }}
                      className="w-full max-w-[270px] sm:max-w-[345px] lg:max-w-[395px] flex justify-center"
                    >
                      <TotyWinnerCollectorCard
                        item={selectedCard}
                        temporada={state.temporada}
                        revealed
                        variant="spotlight"
                      />
                    </motion.div>

                    {/* Mobile quick next arrow */}
                    <button
                      type="button"
                      onClick={() => handleStepSpotlight(1)}
                      aria-label="Siguiente carta"
                      className="lg:hidden w-11 h-11 shrink-0 rounded-full border border-[#b8dcff]/25 bg-[#071130]/85 text-[#dbeeff] hover:bg-[#1842b8]/50 inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* LEFT on Desktop / BOTTOM on Mobile: Nombre, Equipo & Instancia alcanzada */}
                <motion.div
                  key={`details-${activeDisciplineId}-${selectedCard.slotKey}`}
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
                  transition={{ duration: 0.42, ease: FLUID_EASE }}
                  className="order-2 lg:order-1 lg:col-span-7 space-y-6"
                >
                  {/* 1. Division, Position & Player Full Name */}
                  <div className="space-y-3">
                    <p className="text-xs uppercase tracking-[0.22em] text-[#8bbaff] font-semibold">
                      {activeDiscipline.nombre} · {selectedCard.awardTitle}
                      {selectedCard.player ? ` · ${formatDorsalLabel(selectedCard.player.dorsal)}` : ''}
                    </p>

                    {selectedCard.player ? (
                      <h2 className="text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight text-white leading-[1.04]">
                        <span className="font-editorial italic font-normal text-[#dbeeff] mr-2.5">
                          {selectedCard.player.nombre}
                        </span>
                        {getCleanTotySurnames(selectedCard.player) && (
                          <span>{getCleanTotySurnames(selectedCard.player)}</span>
                        )}
                      </h2>
                    ) : (
                      <div className="space-y-2">
                        <h2 className="text-2xl sm:text-4xl font-semibold text-white">
                          Cupo vacante · {selectedCard.positionLabel}
                        </h2>
                        <p className="text-sm text-[#b8dcff]/75">
                          Aún no existen votos registrados para esta posición en{' '}
                          {activeDiscipline.nombre}.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 2. Equipo */}
                  {selectedCard.player && (
                    <div className="rounded-3xl border border-[#b8dcff]/18 bg-[#071130]/70 p-5 sm:p-6 flex items-center gap-4">
                      {selectedCard.team && (
                        <TeamCrest
                          escudo={selectedCard.team.escudo}
                          sigla={selectedCard.team.sigla}
                          nombre={selectedCard.team.nombre}
                          size="lg"
                          className="bg-[#050b1f] border-[#b8dcff]/30 shrink-0"
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-[#8bbaff]/85 font-semibold">
                          Equipo
                        </p>
                        <p className="text-xl sm:text-2xl font-semibold text-white truncate">
                          {selectedCard.team ? selectedCard.team.nombre : 'Equipo UFRO'}
                        </p>
                        <p className="text-xs sm:text-sm text-[#b8dcff]/80 truncate">
                          {selectedCard.player.carrera}
                          {selectedCard.team?.sigla ? ` · ${selectedCard.team.sigla}` : ''}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* 3. Instancia o lugar al que llegó el equipo */}
                  {selectedCard.team && selectedCard.teamAchievement && (
                    <div
                      className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
                        selectedCard.teamAchievement.stageCategory === 'champion'
                          ? 'border-amber-300/40 bg-[linear-gradient(145deg,rgba(120,78,12,0.34),rgba(10,20,58,0.88))]'
                          : selectedCard.teamAchievement.stageCategory === 'finalist' ||
                              selectedCard.teamAchievement.stageCategory === 'podium'
                            ? 'border-[#b8dcff]/35 bg-[linear-gradient(145deg,rgba(24,66,184,0.42),rgba(6,12,34,0.9))]'
                            : 'border-[#b8dcff]/18 bg-[linear-gradient(145deg,rgba(12,28,84,0.62),rgba(5,10,28,0.86))]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <Trophy
                            className={`w-4 h-4 ${
                              selectedCard.teamAchievement.stageCategory === 'champion'
                                ? 'text-amber-300'
                                : 'text-[#8bbaff]'
                            }`}
                          />
                          <h3 className="text-xs uppercase tracking-[0.2em] text-[#dbeeff] font-semibold">
                            Instancia alcanzada por el equipo
                          </h3>
                        </div>
                        <span className="text-xs text-[#b8dcff]/75">
                          {activeDiscipline.nombreCorto}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <p
                          className={`text-3xl sm:text-4xl font-bold tracking-tight leading-tight ${
                            selectedCard.teamAchievement.stageCategory === 'champion'
                              ? 'text-amber-200'
                              : 'toty-text-ice'
                          }`}
                        >
                          {selectedCard.teamAchievement.stageLabel}
                        </p>
                        {selectedCard.teamAchievement.detailText && (
                          <p className="text-sm text-[#dbeeff]/82 tabular-nums">
                            {selectedCard.teamAchievement.detailText}
                          </p>
                        )}
                      </div>

                      {selectedCard.teamAchievement.groupStanding &&
                        selectedCard.teamAchievement.groupStanding.pj > 0 && (
                          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/[0.08]">
                            <div>
                              <p className="text-[11px] uppercase tracking-[0.16em] text-[#b8dcff]/70">
                                {selectedCard.teamAchievement.groupStanding.groupName}
                              </p>
                              <p className="mt-1 text-lg sm:text-xl font-semibold text-white tabular-nums leading-none">
                                {selectedCard.teamAchievement.groupStanding.rank}° de{' '}
                                {selectedCard.teamAchievement.groupStanding.totalInGroup}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] uppercase tracking-[0.16em] text-[#b8dcff]/70">
                                Campaña (G-E-P)
                              </p>
                              <p className="mt-1 text-lg sm:text-xl font-semibold text-white tabular-nums leading-none">
                                {selectedCard.teamAchievement.groupStanding.pg}-
                                {selectedCard.teamAchievement.groupStanding.pe}-
                                {selectedCard.teamAchievement.groupStanding.pp}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] uppercase tracking-[0.16em] text-[#b8dcff]/70">
                                Puntos
                              </p>
                              <p className="mt-1 text-lg sm:text-xl font-semibold text-white tabular-nums leading-none">
                                {selectedCard.teamAchievement.groupStanding.puntos}
                              </p>
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                </motion.div>
              </div>

              {/* Desktop Bottom Prev / Next Card Bar */}
              <div className="hidden lg:flex items-center justify-between gap-4 pt-2 border-t border-[#b8dcff]/12">
                <button
                  type="button"
                  onClick={() => handleStepSpotlight(-1)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[#b8dcff]/22 bg-white/[0.05] text-[#dbeeff] hover:bg-white/[0.12] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Carta anterior</span>
                </button>

                <div className="flex items-center gap-2">
                  {activeLineup.cards.map((c) => {
                    const active = c.slotKey === selectedCard.slotKey;
                    return (
                      <button
                        key={c.slotKey}
                        type="button"
                        onClick={() => handleOpenCard(c.slotKey)}
                        className={`min-h-[36px] px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-white text-[#060b1d]'
                            : 'bg-white/[0.05] text-[#b8dcff]/75 hover:bg-white/[0.12] hover:text-white'
                        }`}
                      >
                        {c.shortCode}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleStepSpotlight(1)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[#b8dcff]/22 bg-white/[0.05] text-[#dbeeff] hover:bg-white/[0.12] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Siguiente carta</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
