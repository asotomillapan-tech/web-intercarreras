import { useState, type FormEvent } from 'react';
import { CheckCircle2, Lock, Send, Star } from 'lucide-react';
import { submitMatchEvaluation } from '../services/repositories/tournamentFeaturesRepository';
import type { Match, Team } from '../types/tournament';

interface DelegateMatchEvaluationCardProps {
  finalizedMatches: Match[];
  teamMap: Map<string, Team>;
  submittedMatchIds: Set<string>;
  onSubmitted: (matchId: string) => void;
}

function RatingSelector({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-300">{label}</span>
        <span className="text-zinc-500 tabular-nums">{value}/5</span>
      </div>
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={`${label}: ${n} de 5`}
            className={`flex-1 py-1.5 rounded-xl border text-xs font-medium tabular-nums transition-colors cursor-pointer flex items-center justify-center gap-1 ${
              n <= value
                ? 'border-[#707ef9] bg-[#707ef9]/20 text-white'
                : 'border-white/[0.08] bg-[#0c0c12] text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Star className={`w-3 h-3 ${n <= value ? 'fill-amber-300 text-amber-300' : ''}`} />
            <span>{n}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function DelegateMatchEvaluationCard({
  finalizedMatches,
  teamMap,
  submittedMatchIds,
  onSubmitted,
}: DelegateMatchEvaluationCardProps) {
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [punctuality, setPunctuality] = useState(5);
  const [court, setCourt] = useState(5);
  const [referee, setReferee] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (finalizedMatches.length === 0) return null;

  const recentMatches = finalizedMatches.slice(0, 6);

  const handleSubmit = async (e: FormEvent, matchId: string) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await submitMatchEvaluation({
        matchId,
        punctualityRating: punctuality,
        courtRating: court,
        refereeRating: referee,
        comment: comment.trim() || undefined,
      });
      onSubmitted(matchId);
      setActiveMatchId(null);
      setComment('');
      setFeedback({
        type: 'ok',
        text: 'Evaluación confidencial registrada. Solo la Organización y la Jefatura de Arbitraje verán los promedios agregados.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo enviar la evaluación.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden">
      <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Evaluación privada post-partido
          </h2>
          <p className="text-xs text-zinc-400">
            Califica puntualidad, estado de cancha y arbitraje en tus encuentros finalizados.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
          <Lock className="w-3.5 h-3.5 text-[#a5b0ff]" />
          <span>Anónima y confidencial</span>
        </span>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`mx-5 mt-4 rounded-2xl border p-3.5 text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
              : 'bg-red-500/10 border-red-500/25 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="divide-y divide-white/[0.06]">
        {recentMatches.map((m) => {
          const home = teamMap.get(m.homeTeamId)?.nombre ?? m.homeTeamId;
          const away = teamMap.get(m.awayTeamId)?.nombre ?? m.awayTeamId;
          const alreadyEvaluated = submittedMatchIds.has(m.id);
          const isOpen = activeMatchId === m.id;

          return (
            <div key={m.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {m.fase} · {m.fecha} · {m.cancha || 'Cancha UFRO'}
                  </p>
                  <p className="text-sm font-medium text-white">
                    {home} {m.homeScore} – {m.awayScore} {away}
                  </p>
                </div>

                {alreadyEvaluated ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Evaluado</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMatchId(isOpen ? null : m.id);
                      setPunctuality(5);
                      setCourt(5);
                      setReferee(5);
                      setComment('');
                      setFeedback(null);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-medium text-zinc-100 cursor-pointer"
                  >
                    {isOpen ? 'Cerrar' : 'Evaluar partido'}
                  </button>
                )}
              </div>

              {isOpen && !alreadyEvaluated && (
                <form
                  onSubmit={(e) => handleSubmit(e, m.id)}
                  className="rounded-2xl border border-white/[0.1] bg-[#11121a] p-4 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <RatingSelector
                      label="Puntualidad"
                      value={punctuality}
                      onChange={setPunctuality}
                    />
                    <RatingSelector
                      label="Estado de cancha"
                      value={court}
                      onChange={setCourt}
                    />
                    <RatingSelector
                      label="Desempeño arbitral"
                      value={referee}
                      onChange={setReferee}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      Observación privada para la organización (opcional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Ej: Iluminación en sector sur baja o buen control disciplinario del árbitro..."
                      className="w-full rounded-xl bg-[#0a0a10] border border-white/[0.12] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#707ef9]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveMatchId(null)}
                      className="px-3.5 py-1.5 rounded-full bg-white/[0.05] text-xs text-zinc-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-[#050507] hover:bg-zinc-200 disabled:opacity-50 text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Enviando...' : 'Enviar evaluación privada'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
