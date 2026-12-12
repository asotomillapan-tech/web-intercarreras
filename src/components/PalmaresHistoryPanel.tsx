import { useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Check,
  Flame,
  Link2,
  Search,
  Trophy,
  TrendingUp,
} from 'lucide-react';
import {
  computeCareerMultiSeasonComparison,
  computeHistoricalScorers,
  computeSeasonHonors,
} from '../domain/palmaresEngine';
import type { SportType, TournamentState } from '../types/tournament';
import { TeamCrest } from './TeamCrest';

interface PalmaresHistoryPanelProps {
  fullState: TournamentState;
  availableSeasons: string[];
  viewingSeason: string;
  activeSeason: string;
  onSelectSeason: (season: string) => void;
  onInspectTeam: (teamId: string) => void;
}

export function PalmaresHistoryPanel({
  fullState,
  availableSeasons,
  viewingSeason,
  activeSeason,
  onSelectSeason,
  onInspectTeam,
}: PalmaresHistoryPanelProps) {
  const [selectedSeasonTab, setSelectedSeasonTab] = useState<string>(viewingSeason);
  const [sportFilter, setSportFilter] = useState<SportType | 'ALL'>('ALL');
  const [careerQuery, setCareerQuery] = useState('');
  const [copiedSeasonUrl, setCopiedSeasonUrl] = useState(false);

  const effectiveSeason = availableSeasons.includes(selectedSeasonTab)
    ? selectedSeasonTab
    : availableSeasons[0] || viewingSeason;

  const honors = useMemo(
    () => computeSeasonHonors(fullState, effectiveSeason),
    [fullState, effectiveSeason]
  );

  const historicalScorers = useMemo(
    () => computeHistoricalScorers(fullState, availableSeasons, sportFilter),
    [fullState, availableSeasons, sportFilter]
  );

  const careerComparison = useMemo(() => {
    const all = computeCareerMultiSeasonComparison(fullState, availableSeasons);
    const q = careerQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((row) => row.carrera.toLowerCase().includes(q));
  }, [fullState, availableSeasons, careerQuery]);

  const handleCopySeasonUrl = async () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/tabla-posiciones?temporada=${encodeURIComponent(
      effectiveSeason
    )}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSeasonUrl(true);
      window.setTimeout(() => setCopiedSeasonUrl(false), 2400);
    } catch {
      // Fallback ignored silently inside restricted iframes
    }
  };

  return (
    <div className="space-y-10">
      {/* Season Header + Direct Shareable Season URL */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#a5b0ff] font-medium">
            <Trophy className="w-4 h-4" />
            <span>Palmarés Oficial e Historial Intercarreras UFRO</span>
          </div>
          <h2 className="text-2xl font-medium tracking-[-0.025em] text-white">
            Vitrina de Campeones y Comparativa entre Temporadas
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Revisa campeones y líderes por disciplina, goleadores históricos y la evolución de cada carrera año a año.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableSeasons.map((yr) => {
            const isSelected = effectiveSeason === yr;
            const isArchive = yr !== activeSeason;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setSelectedSeasonTab(yr);
                  onSelectSeason(yr);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium tabular-nums border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#707ef9] text-white border-[#707ef9]'
                    : 'bg-white/[0.03] text-zinc-300 border-white/[0.1] hover:text-white'
                }`}
              >
                {isArchive && <Archive className="w-3 h-3" />}
                <span>{isArchive ? `Archivo ${yr}` : `Temporada ${yr}`}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => void handleCopySeasonUrl()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-white/[0.14] hover:bg-white/[0.06] text-xs text-zinc-200 transition-colors cursor-pointer"
          >
            {copiedSeasonUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">Enlace ?temporada={effectiveSeason} copiado</span>
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 text-[#a5b0ff]" />
                <span>Compartir enlace {effectiveSeason}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 1. Vitrina de Campeones / Líderes por Disciplina */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-medium text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-[#a5b0ff]" />
            <span>Cuadro de Honor · Temporada {effectiveSeason}</span>
          </h3>
          <span className="text-xs text-zinc-400 tabular-nums">
            {honors.length} {honors.length === 1 ? 'disciplina' : 'disciplinas'}
          </span>
        </div>

        {honors.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-8 text-center text-xs text-zinc-400">
            Aún no hay equipos ni resultados registrados en la Temporada {effectiveSeason}.
            Selecciona el Archivo Histórico para explorar campañas anteriores.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {honors.map((item) => (
              <div
                key={item.disciplineId}
                className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#a5b0ff] font-medium truncate">
                      {item.disciplineName}
                    </span>
                    <span className="text-zinc-500 shrink-0 tabular-nums">
                      {item.finishedMatches} PJ
                    </span>
                  </div>

                  {item.champion ? (
                    <button
                      type="button"
                      onClick={() => onInspectTeam(item.champion!.id)}
                      className="w-full text-left flex items-center gap-3 p-2.5 -mx-2.5 rounded-xl hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <TeamCrest
                        escudo={item.champion.escudo}
                        sigla={item.champion.sigla}
                        nombre={item.champion.nombre}
                        size="sm"
                        surface="dark"
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-[0.14em] text-amber-300 font-medium">
                          {item.isOfficialFinal ? 'Campeón Oficial' : 'Líder de Temporada'}
                        </p>
                        <p className="text-sm font-semibold text-white truncate">
                          {item.champion.nombre}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {item.champion.carrera}
                        </p>
                      </div>
                    </button>
                  ) : (
                    <p className="text-xs text-zinc-500">Por definir</p>
                  )}

                  {item.runnerUp && (
                    <p className="text-xs text-zinc-400">
                      <span className="text-zinc-500">
                        {item.isOfficialFinal ? 'Subcampeón:' : '2° lugar:'}
                      </span>{' '}
                      <span className="text-zinc-200">{item.runnerUp.nombre}</span>
                      {item.finalScoreLabel && (
                        <span className="text-zinc-500 tabular-nums"> ({item.finalScoreLabel})</span>
                      )}
                    </p>
                  )}
                </div>

                {item.topScorer && (
                  <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                        Máx. anotador/a
                      </p>
                      <p className="text-zinc-200 font-medium truncate">{item.topScorer.name}</p>
                    </div>
                    <span className="text-sm font-semibold text-[#c8ceff] tabular-nums shrink-0">
                      {item.topScorer.value} {item.topScorer.metricLabel}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Goleadores y Anotadores Históricos */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-medium text-white flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#a5b0ff]" />
            <span>Anotadores Históricos Acumulados</span>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'futbol7', label: 'Fútbol 7' },
                { id: 'basquetbol', label: 'Básquetbol 5x5' },
                { id: 'basquetbol3x3', label: 'Básquet 3x3' },
                { id: 'voleibol', label: 'Voleibol' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSportFilter(opt.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  sportFilter === opt.id
                    ? 'bg-white text-[#050507] border-white'
                    : 'bg-white/[0.03] text-zinc-400 border-white/[0.08] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] overflow-hidden">
          {historicalScorers.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500">
              Sin estadísticas de anotación registradas para este filtro.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Jugador/a</th>
                    <th className="py-3 px-4">Carrera</th>
                    <th className="py-3 px-4">Temporadas</th>
                    <th className="py-3 px-4 text-right">Asist.</th>
                    <th className="py-3 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {historicalScorers.slice(0, 12).map((row, idx) => (
                    <tr key={row.key} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 text-zinc-500 tabular-nums font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-white">{row.playerName}</p>
                        <p className="text-[11px] text-zinc-500 truncate max-w-[220px]">
                          {row.teams.join(' · ')}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-zinc-300">{row.carrera}</td>
                      <td className="py-3 px-4 text-zinc-400 tabular-nums">
                        {row.seasons.join(', ')}
                      </td>
                      <td className="py-3 px-4 text-right text-zinc-400 tabular-nums">
                        {row.assists}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#c8ceff] tabular-nums">
                        {row.primaryValue} {row.metricLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 3. Evolución y Comparativa por Carrera UFRO */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-lg font-medium text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#a5b0ff]" />
            <span>Comparativa de Carreras UFRO por Temporada</span>
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={careerQuery}
              onChange={(e) => setCareerQuery(e.target.value)}
              placeholder="Filtrar carrera UFRO..."
              className="w-full rounded-full bg-[#0b0c12] border border-white/[0.1] pl-9 pr-4 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0b0c12] overflow-hidden">
          {careerComparison.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500">
              No se encontraron carreras con participación registrada.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                  <tr>
                    <th className="py-3 px-4">Carrera UFRO</th>
                    {availableSeasons.map((yr) => (
                      <th key={yr} className="py-3 px-4 text-center tabular-nums">
                        {yr} (G-E-P)
                      </th>
                    ))}
                    <th className="py-3 px-4 text-right">Victorias</th>
                    <th className="py-3 px-4 text-right">% Triunfo</th>
                    <th className="py-3 px-4 text-right">Títulos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {careerComparison.slice(0, 20).map((row) => (
                    <tr key={row.carrera} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 font-medium text-white">{row.carrera}</td>
                      {availableSeasons.map((yr) => {
                        const snap = row.bySeason[yr];
                        return (
                          <td
                            key={yr}
                            className="py-3 px-4 text-center tabular-nums text-zinc-300"
                          >
                            {snap ? (
                              <span>
                                {snap.wins}-{snap.draws}-{snap.losses}
                                <span className="text-[10px] text-zinc-500 ml-1">
                                  ({snap.teamsCount} eq.)
                                </span>
                              </span>
                            ) : (
                              <span className="text-zinc-600">—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-3 px-4 text-right tabular-nums text-zinc-200 font-medium">
                        {row.totalWins}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-zinc-300">
                        {row.winRatePct}%
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-amber-300">
                        {row.totalTitles > 0 ? row.totalTitles : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
