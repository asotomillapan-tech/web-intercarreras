import { useState } from 'react';
import { Bookmark, CheckCircle2, Eye, Radar } from 'lucide-react';
import type { DtCareerState } from '../../../domain/dtCareer/types';
import {
  getPlayerScoutDisplay,
  getShortlistAlerts,
} from '../../../domain/dtCareer/fc27Features';

interface DtFc27ScoutingBarProps {
  state: DtCareerState;
  onStartScout: (playerId: string) => { ok: boolean; reason?: string };
  onToggleShortlist: (playerId: string) => void;
}

export function DtFc27ScoutingBar({
  state,
  onStartScout,
  onToggleShortlist,
}: DtFc27ScoutingBarProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'EXTERNAL' | 'SHORTLIST'>('EXTERNAL');

  const activeScouts = (state.scoutingAssignments ?? []).filter((a) => !a.completed);
  const shortlistIds = new Set(state.shortlistPlayerIds ?? []);
  const alerts = getShortlistAlerts(state);

  const candidates = state.players
    .filter((p) => {
      if (p.teamId === state.userClubId) return false;
      if (filterMode === 'SHORTLIST') return shortlistIds.has(p.id);
      return true;
    })
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 12);

  return (
    <div className="rounded-2xl bg-[#0c0c10] border border-white/[0.08] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radar className="w-4 h-4 text-[#a5b0ff]" />
          <div>
            <h3 className="text-sm font-semibold text-white">
              Red de Ojeadores y Preselección
            </h3>
            <p className="text-[11px] text-zinc-400">
              Los jugadores externos muestran rangos hasta completar el informe de scouting.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('EXTERNAL')}
            className={`px-3 py-1.5 rounded-full text-[11px] font-medium border cursor-pointer ${
              filterMode === 'EXTERNAL'
                ? 'bg-white text-[#050507] border-white'
                : 'bg-[#111117] text-zinc-300 border-white/[0.08]'
            }`}
          >
            Ojeo rápido
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('SHORTLIST')}
            className={`px-3 py-1.5 rounded-full text-[11px] font-medium border cursor-pointer ${
              filterMode === 'SHORTLIST'
                ? 'bg-white text-[#050507] border-white'
                : 'bg-[#111117] text-zinc-300 border-white/[0.08]'
            }`}
          >
            Preselección ({shortlistIds.size})
          </button>
        </div>
      </div>

      {activeScouts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeScouts.map((a) => (
            <div
              key={a.id}
              className="px-3 py-1.5 rounded-xl bg-sky-500/12 border border-sky-400/30 text-[11px] text-sky-200 inline-flex items-center gap-1.5"
            >
              <Eye className="w-3 h-3" />
              <span>{a.playerName}</span>
              <span className="font-mono text-sky-300">· {a.daysRemaining}d</span>
            </div>
          ))}
        </div>
      )}

      {alerts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {alerts.slice(0, 4).map((al) => (
            <span
              key={`${al.playerId}-${al.kind}`}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/12 border border-amber-400/30 text-amber-200"
            >
              {al.playerName}: {al.label}
            </span>
          ))}
        </div>
      )}

      {feedback && (
        <p className="text-xs px-3 py-2 rounded-xl bg-white/[0.06] text-zinc-200 border border-white/[0.1]">
          {feedback}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
        {candidates.map((p) => {
          const disp = getPlayerScoutDisplay(state, p);
          const isShort = shortlistIds.has(p.id);
          const clubName =
            p.teamId === 'FREE_AGENT'
              ? 'Libre'
              : state.clubs.find((c) => c.id === p.teamId)?.sigla ?? 'EXT';
          return (
            <div
              key={p.id}
              className="rounded-xl bg-[#111117] border border-white/[0.08] p-3 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{p.name}</p>
                  <p className="text-[11px] text-zinc-400">
                    {clubName} · {p.position} · {p.age} años
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleShortlist(p.id)}
                  aria-label="Preseleccionar"
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    isShort
                      ? 'bg-amber-400/20 border-amber-300/40 text-amber-300'
                      : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${isShort ? 'fill-amber-300' : ''}`} />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className="text-zinc-200">
                  OVR {disp.ovrLabel} {disp.exact ? '' : '(est.)'}
                </span>
                <span className="text-[#c8ceff]">POT {disp.potLabel}</span>
              </div>
              {disp.exact ? (
                <span className="inline-flex items-center justify-center gap-1 py-1 text-[10px] font-medium text-emerald-300 bg-emerald-500/10 rounded-lg">
                  <CheckCircle2 className="w-3 h-3" /> Informe completo
                </span>
              ) : disp.inProgress ? (
                <span className="text-center py-1 text-[10px] text-sky-300 bg-sky-500/10 rounded-lg">
                  Ojeando ({disp.daysRemaining}d restantes)
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const res = onStartScout(p.id);
                    setFeedback(
                      res.ok
                        ? `Ojeador enviado a seguir a ${p.name}.`
                        : res.reason ?? 'No se pudo asignar ojeador.'
                    );
                  }}
                  className="w-full py-1.5 rounded-lg bg-[#707ef9] hover:bg-[#5f6ef5] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Enviar ojeador
                </button>
              )}
            </div>
          );
        })}
        {candidates.length === 0 && (
          <p className="text-xs text-zinc-500 col-span-full text-center py-4">
            Aún no hay jugadores en tu preselección. Marca el ícono de marcador para seguir objetivos.
          </p>
        )}
      </div>
    </div>
  );
}
