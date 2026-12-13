import { useEffect, useState } from 'react';
import { Check, Clock, Link2, Loader2, X } from 'lucide-react';
import { DISCIPLINE_MAP } from '../data/ufroSeed';
import {
  fetchPlayerLinkRequests,
  reviewPlayerLinkRequest,
} from '../services/repositories/tournamentFeaturesRepository';
import type { PlayerLinkRequest } from '../types/tournament';

interface PlayerLinkRequestsPanelProps {
  teamIdFilter?: string;
  onApproved?: () => void;
}

export function PlayerLinkRequestsPanel({
  teamIdFilter,
  onApproved,
}: PlayerLinkRequestsPanelProps) {
  const [requests, setRequests] = useState<PlayerLinkRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPlayerLinkRequests()
      .then((list) => {
        if (!active) return;
        const filtered = teamIdFilter
          ? list.filter((r) => r.teamId === teamIdFilter)
          : list;
        setRequests(filtered);
      })
      .catch(() => {
        // Non-blocking
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [teamIdFilter]);

  const pending = requests.filter((r) => r.status === 'pendiente');

  const handleReview = async (id: string, action: 'approve' | 'reject') => {
    setFeedback(null);
    setBusyId(id);
    try {
      const updated = await reviewPlayerLinkRequest(id, { action });
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setFeedback({
        type: 'ok',
        text:
          action === 'approve'
            ? `Vinculación aprobada para ${updated.playerName}.`
            : `Solicitud rechazada para ${updated.playerName}.`,
      });
      if (action === 'approve') {
        onApproved?.();
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo procesar la solicitud.',
      });
    } finally {
      setBusyId(null);
    }
  };

  if (loading && requests.length === 0) return null;
  if (pending.length === 0 && !feedback) return null;

  return (
    <div className="rounded-3xl border border-[#707ef9]/25 bg-[#0c0c10] overflow-hidden">
      <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link2 className="w-4 h-4 text-[#a5b0ff]" />
          <div>
            <h2 className="text-sm font-semibold text-white">
              Solicitudes de enlace de jugadores ({pending.length})
            </h2>
            <p className="text-xs text-zinc-400">
              Verifica la identidad de tus deportistas para activar su Panel de Jugador.
            </p>
          </div>
        </div>
        {loading && <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`mx-5 mt-4 rounded-2xl border p-3 text-xs ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
              : 'bg-red-500/10 border-red-500/25 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {pending.length > 0 && (
        <div className="divide-y divide-white/[0.06]">
          {pending.map((req) => {
            const isBusy = busyId === req.id;
            return (
              <div
                key={req.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-white font-medium">
                    {req.userDisplayName}{' '}
                    <span className="text-zinc-400 font-normal">({req.userEmail})</span>
                  </p>
                  <p className="text-[#c8ceff]">
                    Solicita ficha: <strong>{req.playerName}</strong> · {req.teamName} (
                    {DISCIPLINE_MAP[req.disciplineId]?.nombreCorto})
                  </p>
                  {req.note && (
                    <p className="text-zinc-400 italic">"{req.note}"</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleReview(req.id, 'approve')}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Aprobar</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleReview(req.id, 'reject')}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/25 text-red-200 font-medium cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Rechazar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pending.length === 0 && (
        <div className="px-5 py-4 text-xs text-zinc-400 flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-zinc-500" />
          <span>No quedan solicitudes pendientes de revisión.</span>
        </div>
      )}
    </div>
  );
}
