import { useEffect, useState } from 'react';
import { Loader2, Lock, MapPin, RefreshCw, Star } from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  fetchMatchEvaluations,
  type MatchEvaluationsSummaryResponse,
} from '../services/repositories/tournamentFeaturesRepository';

interface AdminEvaluationsSummaryPanelProps {
  temporada: string;
}

export function AdminEvaluationsSummaryPanel({ temporada }: AdminEvaluationsSummaryPanelProps) {
  const [data, setData] = useState<MatchEvaluationsSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMatchEvaluations(temporada);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las evaluaciones.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [temporada]);

  const summary = data?.summary;
  const evaluations = data?.evaluations ?? [];

  return (
    <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#a5b0ff] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>Calidad Interna · Temporada {temporada}</span>
          </p>
          <h2 className="font-display text-2xl font-medium tracking-[-0.02em] text-white mt-1">
            Evaluaciones post-partido de{' '}
            <span className="font-editorial text-[#c8ceff]">delegados</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Promedios confidenciales de puntualidad, canchas y arbitraje. Las identidades de los equipos se mantienen anonimizadas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs text-zinc-200 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-500/10 border border-red-500/25 p-4 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Cargando métricas privadas de calidad...</span>
        </div>
      ) : !summary || summary.total === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#101016] p-8 text-center text-xs text-zinc-400">
          Aún no existen evaluaciones post-partido registradas en la temporada {temporada}.
        </div>
      ) : (
        <>
          {/* KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
              <p className="text-[11px] text-zinc-500">Evaluaciones recibidas</p>
              <p className="text-2xl font-display font-medium text-white tabular-nums mt-1">
                {summary.total}
              </p>
            </div>
            <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
              <p className="text-[11px] text-zinc-500">Puntualidad</p>
              <p className="text-2xl font-display font-medium text-emerald-300 tabular-nums mt-1 flex items-center gap-1.5">
                <span>{summary.avgPunctuality.toFixed(1)}</span>
                <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
              </p>
            </div>
            <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
              <p className="text-[11px] text-zinc-500">Estado de canchas</p>
              <p className="text-2xl font-display font-medium text-[#a5b0ff] tabular-nums mt-1 flex items-center gap-1.5">
                <span>{summary.avgCourt.toFixed(1)}</span>
                <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
              </p>
            </div>
            <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4">
              <p className="text-[11px] text-zinc-500">Desempeño arbitral</p>
              <p className="text-2xl font-display font-medium text-white tabular-nums mt-1 flex items-center gap-1.5">
                <span>{summary.avgReferee.toFixed(1)}</span>
                <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
              </p>
            </div>
          </div>

          {/* Breakdown by Discipline & Court */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-white/[0.08] bg-[#101016] p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-400">
                Promedio por disciplina
              </h3>
              <div className="divide-y divide-white/[0.06] text-xs">
                {summary.byDiscipline.map((row) => (
                  <div
                    key={row.disciplineId}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-medium text-white">
                        {DISCIPLINE_MAP[row.disciplineId]?.nombreCorto ?? row.disciplineId}
                      </p>
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        {row.count} evaluación{row.count !== 1 ? 'es' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums text-[11px]">
                      <span className="text-zinc-300">Punt: {row.avgPunctuality.toFixed(1)}</span>
                      <span className="text-zinc-300">Cancha: {row.avgCourt.toFixed(1)}</span>
                      <span className="text-[#c8ceff] font-medium">
                        Arb: {row.avgReferee.toFixed(1)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#101016] p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-400">
                Estado reportado por cancha
              </h3>
              <div className="divide-y divide-white/[0.06] text-xs">
                {summary.byCourt.map((row) => (
                  <div
                    key={row.cancha}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-1.5 text-zinc-200 truncate">
                      <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      <span className="truncate">{row.cancha}</span>
                    </span>
                    <div className="flex items-center gap-3 tabular-nums text-[11px] shrink-0">
                      <span className="text-zinc-400">{row.count} rep.</span>
                      <span
                        className={`font-medium ${
                          row.avgCourt < 3 ? 'text-red-300' : 'text-emerald-300'
                        }`}
                      >
                        Cancha {row.avgCourt.toFixed(1)}/5
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent anonymized comments */}
          {evaluations.some((ev) => Boolean(ev.comment)) && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-400">
                Comentarios confidenciales recientes
              </h3>
              <div className="space-y-2">
                {evaluations
                  .filter((ev) => Boolean(ev.comment))
                  .slice(0, 12)
                  .map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-2xl border border-white/[0.06] bg-[#101016] px-4 py-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span>
                          {DISCIPLINE_MAP[ev.disciplineId]?.nombreCorto ?? ev.disciplineId} ·{' '}
                          {ev.cancha || 'Cancha UFRO'}
                          {ev.refereeName ? ` · Árbitro: ${ev.refereeName}` : ''}
                        </span>
                        <span className="tabular-nums text-zinc-400">
                          P:{ev.punctualityRating} · C:{ev.courtRating} · A:{ev.refereeRating}
                        </span>
                      </div>
                      <p className="text-zinc-200 leading-relaxed">"{ev.comment}"</p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
