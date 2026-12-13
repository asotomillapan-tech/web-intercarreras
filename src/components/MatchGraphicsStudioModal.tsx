import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { TournamentState } from '../types/tournament';
import { MatchGraphicsStudio } from './MatchGraphicsStudio';

interface MatchGraphicsStudioModalProps {
  open: boolean;
  state: TournamentState;
  initialMatchId?: string | null;
  restrictToTeamId?: string | null;
  onClose: () => void;
}

export const MatchGraphicsStudioModal: React.FC<MatchGraphicsStudioModalProps> = ({
  open,
  state,
  initialMatchId = null,
  restrictToTeamId = null,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Editor de gráficas de partido"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#08090f] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#a5b0ff]">
              Estudio Gráfico Intercarreras
            </p>
            <h2 className="text-base font-bold text-white">
              Editor de Gráficas · 9:16 Historias &amp; 3:4 Publicaciones
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/[0.1] bg-white/[0.04] p-2 text-slate-300 transition hover:bg-white/[0.1] hover:text-white"
            aria-label="Cerrar editor de gráficas"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6">
          <MatchGraphicsStudio
            state={state}
            initialMatchId={initialMatchId}
            restrictToTeamId={restrictToTeamId}
            compactHeader
          />
        </div>
      </div>
    </div>
  );
};
