import { useEffect, useMemo, useState } from 'react';
import { Archive, ArrowRight, Bell, BookOpen, Calendar, ChevronRight, Sparkles, Trophy } from 'lucide-react';
import { DISCIPLINES } from '../data/ufroSeed';
import {
  computeSeasonLaunchCountdown,
  resolveHomeBlockText,
} from '../domain/homeBlocksEngine';
import { isTotyRevealPublic } from '../domain/totyRevealEngine';
import type {
  HomeBlockConfig,
  HomeBlockCtaSection,
  TournamentState,
} from '../types/tournament';
import { RevealSection, SectionKicker } from './MotionPrimitives';
import type { NavSection } from './Navbar';

interface HomeLaunch2027SectionProps {
  sectionIndex: string;
  block: HomeBlockConfig;
  state: TournamentState;
  availableArchiveSeason?: string | null;
  onSelectArchiveSeason?: (season: string) => void;
  onOpenReminders?: () => void;
  onOpenPalmares?: () => void;
  onNavigateCta: (section: HomeBlockCtaSection | undefined, fallback: NavSection) => void;
  onNavigate: (section: NavSection) => void;
}

function formatLaunchDateEs(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Marzo 2027';
  try {
    return new Date(ms).toLocaleDateString('es-CL', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return 'Marzo 2027';
  }
}

function pad2(n: number): string {
  return String(Math.max(0, Math.trunc(n))).padStart(2, '0');
}

export function HomeLaunch2027Section({
  sectionIndex,
  block,
  state,
  availableArchiveSeason,
  onSelectArchiveSeason,
  onOpenReminders,
  onOpenPalmares,
  onNavigateCta,
  onNavigate,
}: HomeLaunch2027SectionProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const countdown = useMemo(
    () => computeSeasonLaunchCountdown(state.seasonLaunchDateISO, nowMs),
    [state.seasonLaunchDateISO, nowMs]
  );

  useEffect(() => {
    if (countdown.isLive) return;
    const tick = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        setNowMs(Date.now());
      }
    };
    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (!document.hidden) setNowMs(Date.now());
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [countdown.isLive]);

  const openRegCount = useMemo(
    () => Object.values(state.configs).filter((c) => c.inscripcionesAbiertas).length,
    [state.configs]
  );

  const resolvedKicker = resolveHomeBlockText(block.kicker, state.temporada);
  const resolvedTitle = resolveHomeBlockText(block.title, state.temporada);
  const resolvedAccent = resolveHomeBlockText(block.titleAccent, state.temporada);
  const resolvedSubtitle = resolveHomeBlockText(block.subtitle, state.temporada);

  const totyPublic = isTotyRevealPublic(state.totyRevealConfig);
  const formattedTargetDate = useMemo(
    () => formatLaunchDateEs(countdown.targetIso),
    [countdown.targetIso]
  );

  const primarySection: HomeBlockCtaSection =
    block.primaryCtaSection === 'inscripciones' && openRegCount === 0
      ? 'bases'
      : block.primaryCtaSection ?? (openRegCount > 0 ? 'inscripciones' : 'bases');

  const primaryLabel =
    block.primaryCtaSection === 'inscripciones' && openRegCount === 0
      ? 'Leer bases y consultar NotBot'
      : block.primaryCtaLabel?.trim() || (openRegCount > 0 ? 'Inscribir equipo' : 'Leer bases');

  const secondarySection: HomeBlockCtaSection =
    block.secondaryCtaSection === primarySection
      ? 'minijuegos'
      : block.secondaryCtaSection ?? 'bases';

  const secondaryLabel =
    block.secondaryCtaSection === primarySection
      ? `Jugar NOT F.C ${state.temporada}`
      : block.secondaryCtaLabel?.trim() || 'Bases y NotBot';

  const countdownUnits = [
    { value: String(countdown.days).padStart(2, '0'), label: 'Días' },
    { value: pad2(countdown.hours), label: 'Horas' },
    { value: pad2(countdown.minutes), label: 'Minutos' },
    { value: pad2(countdown.seconds), label: 'Segundos' },
  ];

  return (
    <section
      aria-labelledby="home-launch-2027-heading"
      className="border-b border-white/[0.06] bg-[#050507]"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <RevealSection className="space-y-8">
          {/* Editorial Header + Action Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 space-y-3.5">
              <SectionKicker
                index={sectionIndex}
                label={resolvedKicker || 'Rumbo a Intercarreras 2027'}
              />
              <h2
                id="home-launch-2027-heading"
                className="text-4xl sm:text-5xl font-medium tracking-[-0.032em] leading-[1.04] text-white text-balance"
              >
                {resolvedTitle || 'Temporada'}{' '}
                {resolvedAccent && (
                  <span className="font-editorial italic font-normal text-[#c8ceff]">
                    {resolvedAccent}
                  </span>
                )}
              </h2>
              {resolvedSubtitle && (
                <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-2xl">
                  {resolvedSubtitle}
                </p>
              )}
            </div>

            <div className="lg:col-span-5 flex flex-wrap lg:justify-end items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateCta(primarySection, 'inscripciones')}
                className="inline-flex items-center gap-2.5 rounded-full bg-white hover:bg-zinc-200 text-[#050507] font-medium text-sm px-6 py-3 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{primaryLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateCta(secondarySection, 'bases')}
                className="inline-flex items-center gap-2 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.12] hover:border-white/25 text-zinc-100 text-sm px-5 py-3 transition-colors cursor-pointer whitespace-nowrap"
              >
                {secondarySection === 'bases' && <BookOpen className="w-4 h-4 text-[#a5b0ff]" />}
                <span>{secondaryLabel}</span>
                <ChevronRight className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
          </div>

          {/* Focused Full-Width Tabular Countdown Frame */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-white/[0.08] text-xs">
              <span className="inline-flex items-center gap-2 text-zinc-200 font-medium">
                <Calendar className="w-3.5 h-3.5 text-[#a5b0ff] shrink-0" />
                <span>
                  {countdown.isLive
                    ? `Intercarreras ${state.temporada} en curso`
                    : `Puntapié inicial estimado · ${formattedTargetDate}`}
                </span>
              </span>
              <span className="text-zinc-400 tabular-nums">
                {openRegCount > 0
                  ? `${openRegCount} de ${DISCIPLINES.length} disciplinas con inscripción abierta`
                  : `${DISCIPLINES.length} disciplinas oficiales · Campus Andrés Bello, Temuco`}
              </span>
            </div>

            {countdown.isLive ? (
              <div className="px-5 sm:px-7 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-white">
                    El campeonato ya está en marcha
                  </p>
                  <p className="text-sm text-zinc-400">
                    Sigue marcadores, tablas oficiales, bases del torneo y votación MVP en vivo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('posiciones')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#c8ceff] hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <span>Ir a tablas {state.temporada}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
                {countdownUnits.map((unit) => (
                  <div key={unit.label} className="px-4 sm:px-6 py-7 sm:py-9 text-center">
                    <p className="text-4xl sm:text-5xl lg:text-6xl font-light tracking-[-0.035em] text-white tabular-nums leading-none">
                      {unit.value}
                    </p>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500 mt-3">
                      {unit.label}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Utility Footer Strip: Direct access to Bases/NotBot + Historical Archive + Palmarés + Reminders */}
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-3.5 border-t border-white/[0.08] bg-white/[0.015] text-xs">
              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onNavigate('bases')}
                  className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#a5b0ff]" />
                  <span>Bases oficiales y asistente NotBot</span>
                </button>

                {onOpenPalmares && (
                  <button
                    type="button"
                    onClick={onOpenPalmares}
                    className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-300/90" />
                    <span>Palmarés e Historial</span>
                  </button>
                )}

                {availableArchiveSeason && onSelectArchiveSeason && (
                  <button
                    type="button"
                    onClick={() => onSelectArchiveSeason(availableArchiveSeason)}
                    className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Explorar Archivo Histórico {availableArchiveSeason}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                {onOpenReminders && (
                  <button
                    type="button"
                    onClick={onOpenReminders}
                    className="inline-flex items-center gap-1.5 text-[#c8ceff] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#a5b0ff]" />
                    <span>Activar recordatorios {state.temporada}</span>
                  </button>
                )}

                {totyPublic && (
                  <button
                    type="button"
                    onClick={() => onNavigate('toty')}
                    className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-[#c8ceff] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#a5b0ff]" />
                    <span>Ver gala TOTY</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </RevealSection>
      </div>
    </section>
  );
}
