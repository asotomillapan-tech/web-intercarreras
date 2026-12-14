import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  ClipboardList,
  Crown,
  Gamepad2,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Medal,
  Play,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { getChileWeekInfo } from '../domain/leyendasEngine';
import type {
  AppUserProfile,
  LeyendasLeaderboardEntry,
  TournamentState,
} from '../types/tournament';
import { RevealSection, SectionKicker } from './MotionPrimitives';
import { SectionLoadingFallback } from './SectionLoadingFallback';

const LeyendasGame = lazy(() =>
  import('./LeyendasGame').then((m) => ({ default: m.LeyendasGame }))
);
const DtCareerGame = lazy(() =>
  import('./dtCareer/DtCareerGame').then((m) => ({ default: m.DtCareerGame }))
);

interface MinigamesViewProps {
  state: TournamentState;
  currentUser: AppUserProfile | null;
  onOpenAuth: () => void;
  onSaveLeyendasEntry: (entry: LeyendasLeaderboardEntry) => Promise<void>;
  onPlayingChange?: (isPlaying: boolean) => void;
}

export function MinigamesView({
  state,
  currentUser,
  onOpenAuth,
  onSaveLeyendasEntry,
  onPlayingChange,
}: MinigamesViewProps) {
  const [activeGame, setActiveGame] = useState<'hub' | 'leyendas' | 'dt-career'>('hub');

  useEffect(() => {
    onPlayingChange?.(activeGame !== 'hub');
    return () => {
      onPlayingChange?.(false);
    };
  }, [activeGame, onPlayingChange]);

  const weeklyTop3 = useMemo(() => {
    const weekInfo = getChileWeekInfo(new Date());
    const thisWeek = state.leyendasLeaderboard.filter((e) => e.weekKey === weekInfo.weekKey);
    const pool = thisWeek.length > 0 ? thisWeek : state.leyendasLeaderboard;
    return {
      isCurrentWeek: thisWeek.length > 0,
      label: weekInfo.label,
      entries: [...pool].sort((a, b) => b.score - a.score).slice(0, 3),
    };
  }, [state.leyendasLeaderboard]);

  if (activeGame === 'leyendas') {
    return (
      <Suspense fallback={<SectionLoadingFallback />}>
        <LeyendasGame
          state={state}
          currentUser={currentUser}
          onOpenAuth={onOpenAuth}
          onSaveLeyendasEntry={onSaveLeyendasEntry}
          onBackToHub={() => setActiveGame('hub')}
        />
      </Suspense>
    );
  }

  if (activeGame === 'dt-career') {
    return (
      <Suspense fallback={<SectionLoadingFallback />}>
        <DtCareerGame
          state={state}
          currentUser={currentUser}
          onOpenAuth={onOpenAuth}
          onBackToHub={() => setActiveGame('hub')}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-[80vh] bg-[#050507] text-zinc-100 pb-20">
      {/* Obsidian Editorial Header */}
      <section className="border-b border-white/[0.08]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <SectionKicker index="01" label="Zona Interactiva · UFRO" />
          <div className="flex items-center gap-3">
            <h1 className="text-4xl sm:text-5xl font-medium tracking-[-0.035em] text-white">
              Minijuegos del <span className="font-editorial text-[#c8ceff]">campeonato</span>
            </h1>
          </div>
          <p className="text-sm text-zinc-400 max-w-xl leading-relaxed">
            Experiencias conectadas a los equipos, escudos y carreras reales de Intercarreras UFRO.
          </p>
        </div>
      </section>

      {/* Featured Games Grid */}
      <RevealSection className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-6">
        {weeklyTop3.entries.length > 0 && (
          <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
              <div className="flex items-center gap-2.5">
                <Medal className="w-4 h-4 text-[#a5b0ff]" />
                <h2 className="text-sm font-medium text-white">
                  {weeklyTop3.isCurrentWeek
                    ? `Top 3 Ranking Semanal · ${weeklyTop3.label}`
                    : 'Top 3 Histórico · Leyendas UFRO'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveGame('leyendas')}
                className="text-xs text-[#a5b0ff] hover:text-white transition-colors cursor-pointer"
              >
                Superar el podio →
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {weeklyTop3.entries.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                    idx === 0
                      ? 'bg-[#707ef9]/12 border-[#707ef9]/40'
                      : 'bg-[#101016] border-white/[0.07]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-full text-xs font-semibold tabular-nums flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-[#707ef9] text-white'
                          : idx === 1
                          ? 'bg-zinc-200 text-[#050507]'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{entry.playerName}</p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {entry.finalTeam} · OVR {entry.maxOvr}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-semibold text-[#c8ceff] tabular-nums">
                      {entry.score}
                    </p>
                    <p className="text-[10px] text-zinc-500">pts</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Card 1: NOT F.C — Modo Carrera (Playable Now) */}
          <article className="rounded-3xl bg-[#0c0c10] border border-[#707ef9]/45 overflow-hidden flex flex-col justify-between transition-colors hover:border-[#707ef9]/75">
            <div>
              <div className="p-7 border-b border-white/[0.08] bg-gradient-to-br from-[#707ef9]/[0.16] via-[#0c0c10] to-[#0c0c10]">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#a5b0ff] font-medium">
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Modo Carrera · Gestión &amp; Simulación</span>
                  </span>
                  <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-emerald-400">
                    Nuevo · Disponible
                  </span>
                </div>
                <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white mt-4">
                  NOT <span className="font-editorial text-[#c8ceff]">F.C</span>
                </h2>
                <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
                  Dirige cualquier club real de la UFRO: táctica F7 avanzada, instrucciones por jugador,
                  negociaciones dinámicas, Gala TOTY anual y partidos 2D en vivo.
                </p>
              </div>

              <div className="p-7 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {[
                    {
                      icon: ClipboardList,
                      title: 'Táctica F7 y 2D en vivo',
                      desc: 'Pizarra interactiva en cancha, instrucciones por jugador y movimiento real.',
                    },
                    {
                      icon: Users,
                      title: 'Mercado dinámico',
                      desc: 'Negocia montos, rol, años de contrato, bonos y cláusulas en múltiples rondas.',
                    },
                    {
                      icon: Trophy,
                      title: 'Gala TOTY año a año',
                      desc: 'Estadísticas individuales en vivo y ceremonia interactiva de revelación TOTY.',
                    },
                    {
                      icon: Crown,
                      title: 'Ranking global NOT F.C',
                      desc: 'OVR calibrados con datos reales 2026, barra personalizada y partido homenaje.',
                    },
                  ].map((feat) => {
                    const Icon = feat.icon;
                    return (
                      <div
                        key={feat.title}
                        className="rounded-2xl border border-white/[0.08] bg-[#111117] p-4 space-y-1.5"
                      >
                        <div className="flex items-center gap-2 text-xs font-medium text-white">
                          <Icon className="w-3.5 h-3.5 text-[#a5b0ff]" />
                          <span>{feat.title}</span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed">{feat.desc}</p>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  id="btn-launch-dt-career"
                  onClick={() => setActiveGame('dt-career')}
                  className="w-full rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium py-3.5 px-6 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Jugar NOT F.C</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-7 py-4 border-t border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
              <span>6 disciplinas · 3 divisiones F7 · Gala TOTY</span>
              <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
                {state.teams.length} equipos · Temporada 2027
              </span>
            </div>
          </article>

          {/* Card 2: LEYENDAS (Playable Now) */}
          <article className="rounded-3xl bg-[#0c0c10] border border-[#707ef9]/35 overflow-hidden flex flex-col justify-between transition-colors hover:border-[#707ef9]/60">
            <div>
              <div className="p-7 border-b border-white/[0.08] bg-gradient-to-br from-[#707ef9]/[0.12] via-[#0c0c10] to-[#0c0c10]">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#a5b0ff] font-medium">
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>Simulador de jugador</span>
                  </span>
                  <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-emerald-400">
                    Disponible
                  </span>
                </div>
                <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white mt-4">
                  <span className="font-editorial text-[#c8ceff]">LEYENDAS</span> UFRO
                </h2>
                <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
                  Forja tu carrera semestre a semestre desde mechón hasta ídolo del campus con los
                  clubes reales del campeonato.
                </p>
              </div>

              <div className="p-7 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {[
                    {
                      icon: Crown,
                      title: 'Clubes reales',
                      desc: 'Divisiones, escudos y mercado de pases integrados.',
                    },
                    {
                      icon: GraduationCap,
                      title: 'Vida académica',
                      desc: 'Eventos por carrera, Beca Deportiva y postgrados.',
                    },
                    {
                      icon: Trophy,
                      title: 'Top global semanal',
                      desc: 'Ranking por OVR, títulos, goles y palmarés.',
                    },
                    {
                      icon: ImageIcon,
                      title: 'Tarjeta PNG',
                      desc: 'Póster 1080×1920 coleccionable al retirarte.',
                    },
                  ].map((feat) => {
                    const Icon = feat.icon;
                    return (
                      <div
                        key={feat.title}
                        className="rounded-2xl border border-white/[0.08] bg-[#111117] p-4 space-y-1.5"
                      >
                        <div className="flex items-center gap-2 text-xs font-medium text-white">
                          <Icon className="w-3.5 h-3.5 text-[#a5b0ff]" />
                          <span>{feat.title}</span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed">{feat.desc}</p>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  id="btn-launch-leyendas"
                  onClick={() => setActiveGame('leyendas')}
                  className="w-full rounded-full bg-white hover:bg-zinc-200 text-[#050507] text-sm font-medium py-3.5 px-6 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Jugar LEYENDAS</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-7 py-4 border-t border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
              <span>Fútbol · Básquetbol · Voleibol</span>
              <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
                {state.teams.length} equipos · {state.leyendasLeaderboard.length} leyendas
              </span>
            </div>
          </article>
        </div>

        {/* Card 3: Fantasy Intercarreras 2027 (Upcoming) */}
        <article className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-7 border-b border-white/[0.08]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-zinc-500 font-medium">Temporada 2027</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-amber-300">
                  <CalendarClock className="w-3.5 h-3.5" />
                  Próximamente
                </span>
              </div>
                <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white mt-4">
                  Fantasy <span className="font-editorial text-zinc-400">2027</span>
                </h2>
                <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
                  Arma tu equipo ideal con presupuesto oficial usando jugadores inscritos y suma
                  puntos fecha a fecha.
                </p>
              </div>

              <div className="p-7">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {[
                    {
                      icon: Users,
                      title: 'Presupuesto oficial',
                      desc: 'Titulares y suplentes respetando cupos por carrera.',
                    },
                    {
                      icon: Trophy,
                      title: 'Puntaje en vivo',
                      desc: 'Sincronizado directo con planillas arbitrales.',
                    },
                    {
                      icon: Layers,
                      title: 'Ligas privadas',
                      desc: 'Compite en la general o con tu facultad.',
                    },
                    {
                      icon: Sparkles,
                      title: 'Capitán ×2',
                      desc: 'Cambios estratégicos antes de cada jornada.',
                    },
                  ].map((feat) => {
                    const Icon = feat.icon;
                    return (
                      <div
                        key={feat.title}
                        className="rounded-2xl border border-white/[0.06] bg-[#101016] p-4 space-y-1.5 opacity-85"
                      >
                        <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                          <Icon className="w-3.5 h-3.5 text-[#9aa5ff]" />
                          <span>{feat.title}</span>
                        </div>
                        <p className="text-xs text-zinc-500 leading-relaxed">{feat.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-7 py-4 border-t border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
              <span>Lanzamiento proyectado 2027</span>
              <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                {state.teams.length} equipos · {state.players.length} jugadores
              </span>
            </div>
          </article>
      </RevealSection>
    </div>
  );
}
