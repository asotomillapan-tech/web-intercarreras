import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  Trophy,
} from 'lucide-react';
import { DISCIPLINES, DISCIPLINE_MAP, LOGO_LIGHT_SVG } from '../data/ufroSeed';
import { sortMatchesChronologically } from '../domain/matchFilterEngine';
import { computeStandings } from '../domain/tournamentEngine';
import type { DisciplineId, TournamentState } from '../types/tournament';
import { TeamCrest } from './TeamCrest';

interface KioskDisplayViewProps {
  state: TournamentState;
  onExit: () => void;
}

type KioskSlideKind =
  | { type: 'live' }
  | { type: 'upcoming' }
  | { type: 'standings'; disciplineId: DisciplineId; groupName: string }
  | { type: 'recent_and_scorers' };

const ROTATION_MS = 12_000;

export function KioskDisplayView({ state, onExit }: KioskDisplayViewProps) {
  const [disciplineFilter, setDisciplineFilter] = useState<'ALL' | DisciplineId>('ALL');
  const [paused, setPaused] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [nowClock, setNowClock] = useState(() => new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  const teamMap = useMemo(() => new Map(state.teams.map((t) => [t.id, t])), [state.teams]);

  const scopedMatches = useMemo(() => {
    if (disciplineFilter === 'ALL') return state.matches;
    return state.matches.filter((m) => m.disciplineId === disciplineFilter);
  }, [state.matches, disciplineFilter]);

  const liveMatches = useMemo(
    () => scopedMatches.filter((m) => m.status === 'EN_VIVO'),
    [scopedMatches]
  );

  const upcomingMatches = useMemo(
    () =>
      sortMatchesChronologically(
        scopedMatches.filter((m) => m.status === 'PROGRAMADO'),
        'oldest'
      ).slice(0, 6),
    [scopedMatches]
  );

  const recentMatches = useMemo(
    () =>
      sortMatchesChronologically(
        scopedMatches.filter((m) => m.status === 'FINALIZADO'),
        'newest'
      ).slice(0, 4),
    [scopedMatches]
  );

  const topScorers = useMemo(() => {
    const filteredPlayers =
      disciplineFilter === 'ALL'
        ? state.players
        : state.players.filter((p) => p.disciplineId === disciplineFilter);
    return filteredPlayers
      .map((p) => {
        const disc = DISCIPLINE_MAP[p.disciplineId];
        const val = disc?.sportType === 'futbol7' ? p.stats.goles : p.stats.puntos;
        const unit = disc?.sportType === 'futbol7' ? 'goles' : 'pts';
        return { player: p, val, unit, disc };
      })
      .filter((x) => x.val > 0)
      .sort((a, b) => b.val - a.val)
      .slice(0, 5);
  }, [state.players, disciplineFilter]);

  // Build slide deck dynamically from live tournament data
  const slides = useMemo<KioskSlideKind[]>(() => {
    const deck: KioskSlideKind[] = [];
    if (liveMatches.length > 0) deck.push({ type: 'live' });
    deck.push({ type: 'upcoming' });

    const targetDisciplines =
      disciplineFilter === 'ALL' ? DISCIPLINES.map((d) => d.id) : [disciplineFilter];
    for (const dId of targetDisciplines) {
      const dTeams = state.teams.filter((t) => t.disciplineId === dId);
      const groups = Array.from(new Set(dTeams.map((t) => t.groupName))).sort();
      for (const g of groups.slice(0, 2)) {
        deck.push({ type: 'standings', disciplineId: dId, groupName: g });
      }
      if (deck.length >= 6) break;
    }

    deck.push({ type: 'recent_and_scorers' });
    return deck;
  }, [liveMatches.length, disciplineFilter, state.teams]);

  const safeIndex = slides.length > 0 ? slideIndex % slides.length : 0;
  const activeSlide = slides[safeIndex];

  useEffect(() => {
    const clockId = window.setInterval(() => setNowClock(new Date()), 10_000);
    return () => window.clearInterval(clockId);
  }, []);

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe contexts
    }
  };

  const formattedClock = nowClock.toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const activeStandingsRows = useMemo(() => {
    if (!activeSlide || activeSlide.type !== 'standings') return [];
    const meta = DISCIPLINE_MAP[activeSlide.disciplineId];
    const gTeams = state.teams.filter(
      (t) =>
        t.disciplineId === activeSlide.disciplineId && t.groupName === activeSlide.groupName
    );
    const gMatches = state.matches.filter(
      (m) =>
        m.disciplineId === activeSlide.disciplineId && m.groupName === activeSlide.groupName
    );
    return computeStandings(meta.sportType, gTeams, gMatches).slice(0, 8);
  }, [activeSlide, state.teams, state.matches]);

  return (
    <div className="fixed inset-0 z-50 bg-[#050508] text-white flex flex-col justify-between overflow-hidden select-none">
      {/* Top Broadcast Header */}
      <header className="px-6 sm:px-10 py-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4 bg-[#08080e]">
        <div className="flex items-center gap-4">
          <img
            src={LOGO_LIGHT_SVG}
            alt="Campeonato Intercarreras UFRO"
            className="h-9 w-auto"
            referrerPolicy="no-referrer"
          />
          <div>
            <p className="text-xs text-[#a5b0ff] font-medium">
              Universidad de La Frontera · Temporada {state.temporada}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Intercarreras UFRO · Pantalla Oficial
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filtrar disciplina en modo pantalla gigante"
            value={disciplineFilter}
            onChange={(e) => {
              setDisciplineFilter(e.target.value as 'ALL' | DisciplineId);
              setSlideIndex(0);
            }}
            className="rounded-full bg-white/[0.06] border border-white/[0.12] px-4 py-2 text-xs text-white focus:outline-none"
          >
            <option value="ALL" className="bg-[#0b0b12]">
              Todas las disciplinas
            </option>
            {DISCIPLINES.map((d) => (
              <option key={d.id} value={d.id} className="bg-[#0b0b12]">
                {d.nombre}
              </option>
            ))}
          </select>

          <div className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] border border-white/[0.1] p-1">
            <button
              type="button"
              onClick={() => setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)}
              aria-label="Vista anterior"
              className="w-8 h-8 rounded-full hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Reanudar rotación' : 'Pausar rotación'}
              className="w-8 h-8 rounded-full hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
              aria-label="Siguiente vista"
              className="w-8 h-8 rounded-full hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Ventana' : 'Pantalla completa'}</span>
          </button>

          <span className="font-mono text-lg font-semibold tabular-nums px-3 text-zinc-200">
            {formattedClock}
          </span>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-[#050507] hover:bg-zinc-200 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>
      </header>

      {/* Main Broadcast Stage */}
      <main className="flex-1 overflow-y-auto px-6 sm:px-10 py-8 flex flex-col justify-center">
        {activeSlide?.type === 'live' && (
          <div className="max-w-7xl w-full mx-auto space-y-6">
            <div className="flex items-center gap-3 text-emerald-400">
              <Radio className="w-6 h-6" />
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white">
                En Vivo Ahora en Campus UFRO
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {liveMatches.slice(0, 4).map((m) => {
                const home = teamMap.get(m.homeTeamId);
                const away = teamMap.get(m.awayTeamId);
                const disc = DISCIPLINE_MAP[m.disciplineId];
                return (
                  <div
                    key={m.id}
                    className="rounded-3xl border border-emerald-500/35 bg-[#0d1118] p-7 space-y-5"
                  >
                    <div className="flex items-center justify-between text-sm text-zinc-400">
                      <span className="text-emerald-300 font-medium">{disc?.nombre}</span>
                      <span className="tabular-nums">
                        {m.periodLabel} · {m.cancha}
                      </span>
                    </div>
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
                      <div className="flex flex-col items-center text-center gap-2">
                        <TeamCrest
                          escudo={home?.escudo}
                          sigla={home?.sigla ?? 'LOC'}
                          nombre={home?.nombre ?? 'Local'}
                          size="lg"
                          surface="dark"
                        />
                        <p className="text-xl font-semibold text-white">
                          {home?.nombre ?? m.homeTeamId}
                        </p>
                      </div>
                      <div className="text-center">
                        <p className="font-mono text-5xl sm:text-6xl font-bold tabular-nums text-white">
                          {m.homeScore} - {m.awayScore}
                        </p>
                        <p className="text-xs text-zinc-400 mt-1 tabular-nums">{m.clock}</p>
                      </div>
                      <div className="flex flex-col items-center text-center gap-2">
                        <TeamCrest
                          escudo={away?.escudo}
                          sigla={away?.sigla ?? 'VIS'}
                          nombre={away?.nombre ?? 'Visita'}
                          size="lg"
                          surface="dark"
                        />
                        <p className="text-xl font-semibold text-white">
                          {away?.nombre ?? m.awayTeamId}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeSlide?.type === 'upcoming' && (
          <div className="max-w-7xl w-full mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white">
                Próximos Partidos Programados
              </h2>
              <span className="text-sm text-zinc-400 tabular-nums">
                Temporada {state.temporada}
              </span>
            </div>

            {upcomingMatches.length === 0 ? (
              <div className="rounded-3xl border border-white/[0.1] bg-[#0d0e15] p-12 text-center text-lg text-zinc-400">
                No hay partidos programados pendientes en este momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {upcomingMatches.map((m) => {
                  const home = teamMap.get(m.homeTeamId);
                  const away = teamMap.get(m.awayTeamId);
                  const disc = DISCIPLINE_MAP[m.disciplineId];
                  return (
                    <div
                      key={m.id}
                      className="rounded-3xl border border-white/[0.1] bg-[#0d0e16] p-6 space-y-4"
                    >
                      <div className="flex items-center justify-between text-xs text-[#a5b0ff] font-medium">
                        <span>{disc?.nombreCorto}</span>
                        <span>
                          {m.fase} · {m.groupName}
                        </span>
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <TeamCrest
                            escudo={home?.escudo}
                            sigla={home?.sigla ?? 'LOC'}
                            nombre={home?.nombre ?? 'Local'}
                            size="sm"
                            surface="dark"
                          />
                          <span className="text-lg font-semibold text-white truncate">
                            {home?.nombre ?? m.homeTeamId}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <TeamCrest
                            escudo={away?.escudo}
                            sigla={away?.sigla ?? 'VIS'}
                            nombre={away?.nombre ?? 'Visita'}
                            size="sm"
                            surface="dark"
                          />
                          <span className="text-lg font-semibold text-white truncate">
                            {away?.nombre ?? m.awayTeamId}
                          </span>
                        </div>
                      </div>
                      <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between text-sm text-zinc-300 tabular-nums">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                          <Clock className="w-4 h-4 text-[#a5b0ff]" />
                          {m.fecha} · {m.hora}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-400 truncate max-w-[160px]">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          {m.cancha}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeSlide?.type === 'standings' && (
          <div className="max-w-6xl w-full mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#a5b0ff] font-medium">
                  {DISCIPLINE_MAP[activeSlide.disciplineId]?.nombre}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white mt-0.5">
                  Tabla de Posiciones · {activeSlide.groupName}
                </h2>
              </div>
              <span className="text-sm text-zinc-400">
                Clasifican Top {state.configs[activeSlide.disciplineId]?.clasificadosPorGrupo ?? 2}
              </span>
            </div>

            <div className="rounded-3xl border border-white/[0.1] bg-[#0c0d14] overflow-hidden">
              <table className="w-full text-base sm:text-lg">
                <thead>
                  <tr className="border-b border-white/[0.1] text-zinc-400 text-left text-xs uppercase tracking-wider">
                    <th className="py-4 pl-6 pr-3 w-14">#</th>
                    <th className="py-4 px-3">Equipo</th>
                    <th className="py-4 px-3 text-right">PJ</th>
                    <th className="py-4 px-3 text-right">PG</th>
                    <th className="py-4 px-3 text-right">DIF</th>
                    <th className="py-4 pl-3 pr-6 text-right">PTS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {activeStandingsRows.map((row, idx) => {
                    const team = teamMap.get(row.teamId);
                    const qualifies =
                      idx < (state.configs[activeSlide.disciplineId]?.clasificadosPorGrupo ?? 2);
                    return (
                      <tr
                        key={row.teamId}
                        className={qualifies ? 'bg-emerald-500/[0.06]' : ''}
                      >
                        <td className="py-3.5 pl-6 pr-3 font-mono font-bold tabular-nums text-zinc-300">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            <TeamCrest
                              escudo={team?.escudo}
                              sigla={team?.sigla ?? 'EQ'}
                              nombre={row.teamName}
                              size="sm"
                              surface="dark"
                            />
                            <span className="font-semibold text-white">{row.teamName}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-zinc-300">
                          {row.pj}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-zinc-300">
                          {row.pg}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-zinc-300">
                          {row.diferencia > 0 ? `+${row.diferencia}` : row.diferencia}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right font-mono font-bold tabular-nums text-white text-xl">
                          {row.puntos}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeSlide?.type === 'recent_and_scorers' && (
          <div className="max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-5">
              <h2 className="font-display text-3xl font-semibold text-white">
                Últimos Resultados Oficiales
              </h2>
              {recentMatches.length === 0 ? (
                <div className="rounded-3xl border border-white/[0.1] bg-[#0d0e15] p-8 text-zinc-400">
                  Aún no hay resultados finalizados en esta temporada.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {recentMatches.map((m) => {
                    const home = teamMap.get(m.homeTeamId);
                    const away = teamMap.get(m.awayTeamId);
                    const disc = DISCIPLINE_MAP[m.disciplineId];
                    return (
                      <div
                        key={m.id}
                        className="rounded-2xl border border-white/[0.1] bg-[#0d0e16] px-6 py-4 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-xs text-[#a5b0ff]">{disc?.nombreCorto} · {m.fecha}</p>
                          <p className="text-lg font-semibold text-white truncate mt-0.5">
                            {home?.nombre ?? m.homeTeamId} vs {away?.nombre ?? m.awayTeamId}
                          </p>
                        </div>
                        <span className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-white shrink-0">
                          {m.homeScore} - {m.awayScore}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 space-y-5">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-6 h-6 text-amber-300" />
                <h2 className="font-display text-3xl font-semibold text-white">
                  Líderes de Anotación
                </h2>
              </div>
              {topScorers.length === 0 ? (
                <div className="rounded-3xl border border-white/[0.1] bg-[#0d0e15] p-8 text-zinc-400">
                  Sin estadísticas individuales registradas todavía.
                </div>
              ) : (
                <div className="rounded-3xl border border-white/[0.1] bg-[#0d0e16] divide-y divide-white/[0.06]">
                  {topScorers.map((item, idx) => (
                    <div
                      key={item.player.id}
                      className="px-5 py-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-lg font-bold text-[#a5b0ff] w-6 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-base font-semibold text-white truncate">
                            {item.player.nombre} {item.player.apellidoPaterno}
                          </p>
                          <p className="text-xs text-zinc-400 truncate">
                            {teamMap.get(item.player.teamId)?.nombre ?? item.player.carrera} ·{' '}
                            {item.disc?.nombreCorto}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xl font-bold tabular-nums text-white shrink-0">
                        {item.val} <span className="text-xs font-normal text-zinc-400">{item.unit}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Slide Indicator Strip */}
      <footer className="px-6 sm:px-10 py-3.5 border-t border-white/[0.08] bg-[#08080e] flex items-center justify-between text-xs text-zinc-400">
        <span>
          Vista {safeIndex + 1} de {slides.length} · {paused ? 'Rotación en pausa' : 'Rotación automática cada 12s'}
        </span>
        <div className="flex items-center gap-1.5">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlideIndex(idx)}
              aria-label={`Ir a vista ${idx + 1}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === safeIndex ? 'w-8 bg-[#707ef9]' : 'w-2 bg-white/20 hover:bg-white/40'
              }`}
            />
          ))}
        </div>
      </footer>
    </div>
  );
}
