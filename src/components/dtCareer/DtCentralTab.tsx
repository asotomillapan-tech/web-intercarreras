import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FastForward,
  Heart,
  MessageCircle,
  Play,
  SkipForward,
  Trophy,
} from 'lucide-react';
import type { DtCareerState } from '../../domain/dtCareer/types';
import {
  computeStandings,
  diffDaysISO,
  formatCareerDateSpanish,
  getNextUserMatch,
  isInTransferWindow,
} from '../../domain/dtCareer/seasonEngine';
import { TeamCrest } from '../TeamCrest';

interface DtCentralTabProps {
  state: DtCareerState;
  onContinue: () => void;
  onPlayMatch: (matchId: string) => void;
  onQuickSimMatch: (matchId: string) => void;
  onOpenSeasonSummary: () => void;
}

export function DtCentralTab({
  state,
  onContinue,
  onPlayMatch,
  onQuickSimMatch,
  onOpenSeasonSummary,
}: DtCentralTabProps) {
  const [carouselIdx, setCarouselIdx] = useState(0);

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

  const newsItems = state.newsFeed;
  const safeNewsIdx =
    newsItems.length > 0 ? ((carouselIdx % newsItems.length) + newsItems.length) % newsItems.length : 0;
  const activePost = newsItems[safeNewsIdx];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: 2027 Date Hero + Next Match + Continuar / Jugar */}
      <div className="lg:col-span-6 rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
            <span className="font-mono uppercase tracking-[0.08em]">
              Temporada {state.seasonYear}
            </span>
            {inWindow && (
              <span className="text-emerald-400 font-medium">
                Ventana de traspasos abierta
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-white">
            {formatCareerDateSpanish(state.currentDateISO)}
          </h2>
          <p className="text-sm text-[#a5b0ff]">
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
                Revisa la evaluación de la directiva, ofertas de otros clubes y el futuro de tu carrera.
              </p>
            </div>
            <button
              type="button"
              id="btn-dt-open-season-summary"
              onClick={onOpenSeasonSummary}
              className="w-full min-h-[48px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 transition-colors cursor-pointer"
            >
              Ver balance y continuar carrera
            </button>
          </div>
        ) : nextMatch && homeClub && awayClub ? (
          <div className="space-y-6">
            <div className="text-center">
              <p className="text-[11px] uppercase tracking-[0.1em] text-zinc-500">
                {nextMatch.roundLabel} · {nextMatch.time} hrs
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

              <div className="col-span-1 text-center text-xs font-mono text-zinc-500">
                VS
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
                <button
                  type="button"
                  id="btn-dt-play-match"
                  onClick={() => onPlayMatch(nextMatch.id)}
                  className="min-h-[48px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Jugar</span>
                </button>
                <button
                  type="button"
                  id="btn-dt-quick-sim"
                  onClick={() => onQuickSimMatch(nextMatch.id)}
                  className="min-h-[48px] rounded-xl bg-[#111117] hover:bg-white/[0.08] border border-white/[0.12] text-white text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <FastForward className="w-4 h-4" />
                  <span>Simulación rápida</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="btn-dt-continue"
                onClick={onContinue}
                className="w-full min-h-[48px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
                <span>Continuar</span>
              </button>
            )}
          </div>
        ) : (
          <div className="py-4 space-y-4">
            <p className="text-sm text-zinc-400">
              No hay partidos programados esta semana. Avanza el calendario hacia la siguiente etapa de la temporada.
            </p>
            <button
              type="button"
              id="btn-dt-continue"
              onClick={onContinue}
              className="w-full min-h-[48px] rounded-xl bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
              <span>Continuar</span>
            </button>
          </div>
        )}
      </div>

      {/* RIGHT: Real-Time Visual News / Instagram / Campus Comments Carousel */}
      <div className="lg:col-span-6 rounded-2xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.1em] text-[#a5b0ff]">
              Pulso del Campus · @notintercarreras
            </p>
            <h3 className="text-base font-medium text-white">
              Noticias y Redes en Tiempo Real
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCarouselIdx((i) => i - 1)}
              aria-label="Noticia anterior"
              className="w-9 h-9 rounded-lg bg-[#111117] border border-white/[0.1] hover:border-white/25 text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCarouselIdx((i) => i + 1)}
              aria-label="Noticia siguiente"
              className="w-9 h-9 rounded-lg bg-[#111117] border border-white/[0.1] hover:border-white/25 text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activePost && (
          <div className="p-6 space-y-4 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#707ef9]/20 border border-[#707ef9]/40 flex items-center justify-center text-xs font-mono font-semibold text-[#c8ceff] shrink-0">
                  {activePost.type === 'NOTICIA'
                    ? 'NI'
                    : activePost.type === 'INSTAGRAM'
                      ? 'IG'
                      : 'UF'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">
                    {activePost.authorLabel}
                  </p>
                  <p className="text-[11px] text-zinc-500 font-mono truncate">
                    {activePost.handle} · {activePost.dateISO}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#c8ceff] shrink-0">
                {activePost.tag}
              </span>
            </div>

            <div className="rounded-xl bg-[#111117] border border-white/[0.08] p-5 space-y-2.5">
              <h4 className="text-lg font-medium text-white leading-snug">
                {activePost.title}
              </h4>
              <p className="text-sm text-zinc-300 leading-relaxed">{activePost.body}</p>
            </div>

            <div className="flex items-center justify-between text-xs text-zinc-500 pt-1">
              <div className="flex items-center gap-4 font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-400" />
                  {activePost.likes}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-zinc-400" />
                  {activePost.commentsCount}
                </span>
              </div>
              <span className="font-mono tabular-nums">
                {safeNewsIdx + 1} / {newsItems.length}
              </span>
            </div>
          </div>
        )}

        {/* Compact headlines strip */}
        <div className="border-t border-white/[0.08] divide-y divide-white/[0.06]">
          {newsItems.slice(0, 3).map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCarouselIdx(idx)}
              className={`w-full text-left px-6 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                idx === safeNewsIdx ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'
              }`}
            >
              <span className="text-xs text-zinc-300 truncate">{item.title}</span>
              <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                {item.handle}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
