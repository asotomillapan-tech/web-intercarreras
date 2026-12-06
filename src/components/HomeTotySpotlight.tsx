import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, Lock, Sparkles } from 'lucide-react';
import { DISCIPLINES } from '../data/ufroSeed';
import {
  computeTotyScheduleSnapshot,
  formatTotyDeadlineDisplay,
} from '../domain/totyCountdown';
import {
  canViewTotyReveal,
  isTotyRevealPublic,
  normalizeTotyRevealConfig,
} from '../domain/totyRevealEngine';
import { resolveHomeBlockText } from '../domain/homeBlocksEngine';
import type {
  AppUserProfile,
  DisciplineId,
  HomeBlockConfig,
  TournamentState,
} from '../types/tournament';
import { RevealSection, SectionKicker } from './MotionPrimitives';
import type { NavSection } from './Navbar';
import { TotyBlankCardArtwork } from './TotyRevealCard';
import {
  TotyCoBrandLockup,
  TotyCrestBadge,
  TotyDoubleShieldFrame,
  TotyWordmark,
} from './TotyVisuals';

interface HomeTotySpotlightProps {
  state: TournamentState;
  currentUser?: AppUserProfile | null;
  sectionIndex?: string;
  blockConfig?: HomeBlockConfig;
  onNavigate: (section: NavSection) => void;
  onSelectDiscipline: (id: DisciplineId) => void;
}

const SPORT_FORMATIONS: {
  disciplineId: DisciplineId;
  title: string;
  formation: string;
  subtitle: string;
}[] = [
  {
    disciplineId: 'f7-h-1',
    title: 'Fútbol 7',
    formation: '1-2-2-2',
    subtitle: '1ª Div. · 2ª Div. · 3ª Div. · Damas',
  },
  {
    disciplineId: 'basquet-h',
    title: 'Básquetbol',
    formation: 'Quinteto Ideal',
    subtitle: 'Varones · 3×3 Damas',
  },
  {
    disciplineId: 'voley-m',
    title: 'Voleibol',
    formation: '6 + Líbero',
    subtitle: 'Damas · Varones',
  },
];

export function HomeTotySpotlight({
  state,
  currentUser = null,
  sectionIndex = '02',
  blockConfig,
  onNavigate,
  onSelectDiscipline,
}: HomeTotySpotlightProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!state.totyVotingDeadline && !state.totyRevealAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.totyVotingDeadline, state.totyRevealAt]);

  const totySchedule = useMemo(
    () => computeTotyScheduleSnapshot(state.totyVotingDeadline, state.totyRevealAt, nowMs),
    [state.totyVotingDeadline, state.totyRevealAt, nowMs]
  );

  const revealConfig = useMemo(
    () => normalizeTotyRevealConfig(state.totyRevealConfig),
    [state.totyRevealConfig]
  );

  const revealIsPublic = isTotyRevealPublic(revealConfig);
  const canLaunchReveal = canViewTotyReveal(currentUser, revealConfig);
  const votingClosed = totySchedule.votingClosed;
  const revealDisplay = formatTotyDeadlineDisplay(state.totyRevealAt);
  const showRevealShowcase = revealIsPublic || votingClosed;

  const previewCards = useMemo(() => {
    const cards = revealConfig.blankCards;
    if (cards.length === 0) return { left: null, center: null, right: null };
    if (cards.length === 1) return { left: null, center: cards[0], right: null };
    if (cards.length === 2) return { left: cards[1], center: cards[0], right: null };
    return { left: cards[1], center: cards[0], right: cards[2] };
  }, [revealConfig.blankCards]);

  const customKicker = resolveHomeBlockText(blockConfig?.kicker, state.temporada);
  const customTitle = resolveHomeBlockText(blockConfig?.title, state.temporada);
  const customTitleAccent = resolveHomeBlockText(blockConfig?.titleAccent, state.temporada);
  const customSubtitle = resolveHomeBlockText(blockConfig?.subtitle, state.temporada);
  const customPrimaryCtaLabel = blockConfig?.primaryCtaLabel?.trim();

  const handlePrimaryCta = (fallbackSection: NavSection) => {
    const dest = blockConfig?.primaryCtaSection;
    if (dest === 'noticias') {
      document.getElementById('home-news-heading')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    onNavigate(dest ?? fallbackSection);
  };

  return (
    <section
      aria-labelledby="home-toty-heading"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 border-b border-white/[0.06]"
    >
      <RevealSection>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
          <SectionKicker
            index={sectionIndex}
            label={
              customKicker ||
              (showRevealShowcase
                ? `Revelación Oficial · ${state.temporada}`
                : `Premios Comunidad · ${state.temporada}`)
            }
          />
          <p className="text-xs text-zinc-400 tabular-nums">
            {DISCIPLINES.length} divisiones · {state.teams.length} equipos en competencia
          </p>
        </div>

        <div className="relative overflow-hidden rounded-[2rem] toty-stage-bg border border-[#9ec8ff]/25 shadow-[0_28px_70px_-34px_rgba(24,78,224,0.68)]">
          {/* Fine monochrome grain matching the TOTYs identity */}
          <div aria-hidden="true" className="absolute inset-0 toty-grain" />

          {/* Architectural official Escudo_TOTY background accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:flex items-center justify-center absolute right-[31%] top-1/2 -translate-y-1/2 h-[88%] opacity-30"
          >
            <TotyDoubleShieldFrame className="h-full w-auto" />
          </div>

          {showRevealShowcase ? (
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 p-7 sm:p-10 lg:p-12 items-center">
              {/* Left column: Official TOTY Reveal identity & launch CTA */}
              <div className="lg:col-span-7 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#b8dcff]/20 pb-5">
                  <span className="text-xs font-medium tracking-[0.22em] uppercase text-[#c7e2ff]">
                    {revealIsPublic
                      ? `Revelación Oficial TOTYs ${state.temporada}`
                      : `Revelación TOTYs ${state.temporada} · Próximamente`}
                  </span>
                  <TotyCoBrandLockup compact />
                </div>

                <div className="space-y-3">
                  <h2 id="home-toty-heading" className="sr-only">
                    Revelación TOTYs — Team of the Year {state.temporada}
                  </h2>
                  <div className="flex items-center gap-4">
                    <TotyCrestBadge className="h-12 sm:h-14 w-auto shrink-0 drop-shadow-[0_10px_24px_rgba(110,175,255,0.48)]" />
                    <TotyWordmark size="hero" />
                  </div>

                  {revealIsPublic ? (
                    <>
                      <p className="text-lg sm:text-xl font-medium tracking-[-0.02em] text-[#eef6ff] pt-1">
                        {customTitle ? (
                          <>
                            {customTitle}
                            {customTitleAccent ? (
                              <>
                                {' '}
                                <span className="font-editorial italic font-normal text-[#b8dcff]">
                                  {customTitleAccent}
                                </span>
                              </>
                            ) : null}
                          </>
                        ) : (
                          revealConfig.headline || `Equipo del Año · Temporada ${state.temporada}`
                        )}
                      </p>
                      <p className="text-sm text-[#c7dcff]/85 max-w-xl leading-relaxed">
                        {customSubtitle ||
                          `Entra a la revelación interactiva y descubre carta por carta a las figuras elegidas por la comunidad en las ${DISCIPLINES.length} divisiones del campeonato.`}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-lg sm:text-xl font-medium tracking-[-0.02em] text-[#d9ecff] pt-1 flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#9ec8ff] shrink-0" />
                        <span>Revelación oficial en preparación.</span>
                      </p>
                      <p className="text-sm text-[#c7dcff]/80 max-w-xl leading-relaxed">
                        {totySchedule.phase === 'closed_reveal_scheduled' && revealDisplay
                          ? `La votación cerró. Muy pronto abriremos la revelación interactiva de cartas TOTYs programada para el ${revealDisplay}.`
                          : `La votación cerró. Muy pronto abriremos la revelación interactiva con las cartas oficiales del Equipo del Año ${state.temporada}.`}
                      </p>
                    </>
                  )}
                </div>

                {/* Countdown when scheduled and not yet public */}
                {!revealIsPublic && totySchedule.phase === 'closed_reveal_scheduled' && (
                  <div
                    aria-label="Cuenta regresiva para la revelación oficial de los TOTYs"
                    className="grid grid-cols-4 gap-2.5 max-w-sm"
                  >
                    {[
                      {
                        value: String(totySchedule.revealCountdown.days).padStart(2, '0'),
                        label: 'Días',
                      },
                      {
                        value: String(totySchedule.revealCountdown.hours).padStart(2, '0'),
                        label: 'Hrs',
                      },
                      {
                        value: String(totySchedule.revealCountdown.minutes).padStart(2, '0'),
                        label: 'Min',
                      },
                      {
                        value: String(totySchedule.revealCountdown.seconds).padStart(2, '0'),
                        label: 'Seg',
                      },
                    ].map((unit) => (
                      <div
                        key={unit.label}
                        className="rounded-xl border border-[#9ec8ff]/25 bg-[#050c24]/75 px-3 py-2 text-center"
                      >
                        <p className="text-xl font-semibold text-white tabular-nums leading-tight">
                          {unit.value}
                        </p>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-[#9ec8ff]/80">
                          {unit.label}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  {canLaunchReveal ? (
                    <>
                      <button
                        type="button"
                        data-testid="home-toty-reveal-cta"
                        onClick={() => handlePrimaryCta('toty')}
                        className="min-h-[48px] inline-flex items-center gap-2.5 px-7 py-3 rounded-full bg-gradient-to-r from-[#eef6ff] via-white to-[#d2e7ff] hover:brightness-105 text-[#06102e] text-sm font-bold tracking-[0.06em] uppercase shadow-[0_16px_38px_-12px_rgba(184,220,255,0.8)] transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-4 h-4 text-[#1842b8]" />
                        <span>
                          {revealIsPublic
                            ? customPrimaryCtaLabel || 'Entrar a la revelación'
                            : 'Vista previa de revelación'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <span className="text-xs text-[#c7e2ff]/82">
                        {revealIsPublic
                          ? `Abierta a todo público · ${DISCIPLINES.length} divisiones`
                          : 'Modo privado (Solo Admin) · Publícala desde Panel Admin'}
                      </span>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#c7e2ff]/85">
                      <span className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-[#b8dcff]/28 bg-[#050b20]/70 text-[#dbeeff] font-medium whitespace-nowrap">
                        <Lock className="w-3.5 h-3.5 text-[#8bbaff]" />
                        <span>Revelación próximamente</span>
                      </span>
                      <span className="text-[#b8dcff]/75">
                        {revealDisplay
                          ? `Programada · ${revealDisplay}`
                          : `${DISCIPLINES.length} divisiones · Cartas oficiales`}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right column: Fanned floating TOTY Reveal Cards showcase */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center">
                {canLaunchReveal ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('toty')}
                    aria-label="Abrir experiencia interactiva de revelación TOTY"
                    className="group relative w-full max-w-[360px] flex flex-col items-center justify-center py-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b8dcff]"
                  >
                    <div className="relative w-full h-[270px] sm:h-[305px] flex items-center justify-center">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.34),transparent_68%)] blur-2xl transition-opacity duration-300 group-hover:opacity-100 opacity-80"
                      />
                      {previewCards.left && (
                        <div className="absolute -translate-x-[74px] sm:-translate-x-[92px] translate-y-3 -rotate-12 scale-[0.82] opacity-80 transition-transform duration-300 group-hover:-translate-x-[86px] group-hover:-rotate-[15deg]">
                          <TotyBlankCardArtwork card={previewCards.left} size="sm" />
                        </div>
                      )}
                      {previewCards.right && (
                        <div className="absolute translate-x-[74px] sm:translate-x-[92px] translate-y-3 rotate-12 scale-[0.82] opacity-80 transition-transform duration-300 group-hover:translate-x-[86px] group-hover:rotate-[15deg]">
                          <TotyBlankCardArtwork card={previewCards.right} size="sm" />
                        </div>
                      )}
                      {previewCards.center && (
                        <div className="relative z-10 transition-transform duration-300 group-hover:-translate-y-2 group-hover:scale-[1.04]">
                          <TotyBlankCardArtwork card={previewCards.center} size="md" />
                        </div>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#dbeeff]/85 group-hover:text-white transition-colors inline-flex items-center gap-1.5">
                      <span>
                        {revealIsPublic
                          ? 'Toca para revelar división por división'
                          : 'Toca para abrir la vista previa (/toty)'}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8bbaff] transition-transform duration-200 group-hover:translate-x-0.5" />
                    </p>
                  </button>
                ) : (
                  <div className="relative w-full max-w-[360px] flex flex-col items-center justify-center py-4">
                    <div className="relative w-full h-[260px] sm:h-[295px] flex items-center justify-center">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.28),transparent_68%)] blur-2xl"
                      />
                      {previewCards.left && (
                        <div className="absolute -translate-x-[72px] sm:-translate-x-[88px] translate-y-3 -rotate-12 scale-[0.8] opacity-75">
                          <TotyBlankCardArtwork card={previewCards.left} size="sm" />
                        </div>
                      )}
                      {previewCards.right && (
                        <div className="absolute translate-x-[72px] sm:translate-x-[88px] translate-y-3 rotate-12 scale-[0.8] opacity-75">
                          <TotyBlankCardArtwork card={previewCards.right} size="sm" />
                        </div>
                      )}
                      {previewCards.center && (
                        <div className="relative z-10">
                          <TotyBlankCardArtwork card={previewCards.center} size="md" />
                        </div>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#b8dcff]/75">
                      {DISCIPLINES.length} divisiones · Cartas oficiales TOTYs {state.temporada}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Open Voting Showcase (when voting is still open and reveal is not yet public) */
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 p-7 sm:p-10 lg:p-12 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#b8dcff]/20 pb-5">
                  <span className="text-xs font-medium tracking-[0.22em] uppercase text-[#c7e2ff]">
                    Votación Oficial TOTYs {state.temporada}
                  </span>
                  <TotyCoBrandLockup compact />
                </div>

                <div className="space-y-3">
                  <h2 id="home-toty-heading" className="sr-only">
                    TOTYs — Team of the Year {state.temporada}
                  </h2>
                  <TotyWordmark size="hero" />
                  <p className="text-lg sm:text-xl font-medium tracking-[-0.02em] text-[#d9ecff] pt-1">
                    {customTitle ? (
                      <>
                        {customTitle}
                        {customTitleAccent ? (
                          <>
                            {' '}
                            <span className="font-editorial italic font-normal text-[#b8dcff]">
                              {customTitleAccent}
                            </span>
                          </>
                        ) : null}
                      </>
                    ) : (
                      'Vota por tus favoritos.'
                    )}
                  </p>
                  <p className="text-sm text-[#c7dcff]/80 max-w-xl leading-relaxed">
                    {customSubtitle || (
                      <>
                        Arma tu formación titular en cualquiera de las {DISCIPLINES.length}{' '}
                        disciplinas del campeonato y elige a las figuras de los{' '}
                        <span className="font-editorial text-white text-base">TOTYs</span>.
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => handlePrimaryCta('votaciones')}
                    className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-gradient-to-r from-[#eef6ff] via-white to-[#d2e7ff] hover:brightness-105 text-[#06102e] text-sm font-semibold shadow-[0_14px_32px_-12px_rgba(184,220,255,0.75)] transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>{customPrimaryCtaLabel || 'Votar en los TOTYs'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-[#c7e2ff]/80">
                    Votación abierta · {DISCIPLINES.length} disciplinas
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="relative rounded-3xl border border-[#b8dcff]/30 bg-[#050a1e]/78 backdrop-blur-md p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3 border-b border-[#b8dcff]/15 pb-3.5">
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#9ec8ff]">
                        Formaciones TOTYs
                      </p>
                      <p className="text-base font-medium text-white mt-0.5">Elige tu disciplina</p>
                    </div>
                    <span className="font-editorial text-lg text-[#c7e2ff]">{state.temporada}</span>
                  </div>

                  <div className="space-y-2.5">
                    {SPORT_FORMATIONS.map((item) => (
                      <button
                        key={item.disciplineId}
                        type="button"
                        onClick={() => {
                          onSelectDiscipline(item.disciplineId);
                          onNavigate('votaciones');
                        }}
                        className="w-full text-left toty-collector-card rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer group"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-white group-hover:text-[#dbeeff] transition-colors">
                              {item.title}
                            </span>
                            <span className="text-xs font-mono text-[#8bbaff]">
                              · {item.formation}
                            </span>
                          </div>
                          <p className="text-xs text-[#b8d4f8]/65 mt-0.5 truncate">
                            {item.subtitle}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#9ec8ff] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </RevealSection>
    </section>
  );
}
