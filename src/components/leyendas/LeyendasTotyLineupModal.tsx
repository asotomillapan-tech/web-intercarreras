import { X, Users, Sparkles } from 'lucide-react';
import type {
  LeyendasTotyLineupSlot,
  LeyendasTotySelection,
} from '../../domain/leyendasToty';
import { TeamCrest } from '../TeamCrest';
import {
  TotyCoBrandLockup,
  TotyCrestBadge,
  TotyDoubleShieldFrame,
  TotyWordmark,
} from '../TotyVisuals';

interface LeyendasTotyLineupModalProps {
  selection: LeyendasTotySelection;
  lineup: LeyendasTotyLineupSlot[];
  playerName: string;
  onClose: () => void;
}

/**
 * Full-screen official Gala TOTY lineup modal using the platform's glacier-cobalt pitch
 * (`.toty-pitch-bg`, `.toty-collector-card`, `TotyWordmark`, `TotyCoBrandLockup`).
 */
export function LeyendasTotyLineupModal({
  selection,
  lineup,
  playerName,
  onClose,
}: LeyendasTotyLineupModalProps) {
  // Group slots by tactical row (0 = attack/front -> bottom = keeper/libero)
  const rowIndices = Array.from(new Set(lineup.map((s) => s.row))).sort((a, b) => a - b);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Formación completa TOTY ${selection.year}`}
      data-testid="leyendas-toty-lineup-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md overflow-y-auto"
    >
      <div className="relative w-full max-w-4xl my-auto overflow-hidden rounded-3xl toty-stage-bg border border-[#9ec8ff]/40 shadow-[0_32px_90px_-24px_rgba(24,78,224,0.85)]">
        <div aria-hidden="true" className="absolute inset-0 toty-grain" />

        {/* Architectural shield watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:flex items-center justify-center absolute -right-8 top-1/2 -translate-y-1/2 h-[88%] opacity-20"
        >
          <TotyDoubleShieldFrame className="h-full w-auto" />
        </div>

        <div className="relative z-10 p-5 sm:p-7 space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#b8dcff]/20 pb-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.2em] text-[#c7e2ff]">
                <span>Gala Oficial TOTY {selection.year}</span>
                <span aria-hidden="true" className="text-[#7fa8e8]">•</span>
                <span>{selection.sportLabel}</span>
                <span aria-hidden="true" className="text-[#7fa8e8]">•</span>
                <span>{selection.formationLabel}</span>
              </div>
              <TotyWordmark size="banner" />
            </div>

            <div className="flex items-center gap-3">
              <TotyCoBrandLockup compact />
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar formación TOTY"
                className="h-10 w-10 rounded-xl bg-[#050a1e]/75 hover:bg-[#0b1638] border border-[#b8dcff]/25 text-[#dbeeff] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Pitch / Court Tactical Stage */}
          <div className="relative rounded-2xl toty-pitch-bg border border-[#9ec8ff]/25 p-4 sm:p-6 overflow-hidden">
            {/* Subtle court/pitch markings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-4 rounded-xl border border-[#b8dcff]/15"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-4 right-4 top-1/2 h-px bg-[#b8dcff]/15"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-[#b8dcff]/15"
            />

            <div className="relative z-10 space-y-4">
              {rowIndices.map((rowIdx) => {
                const slots = lineup.filter((s) => s.row === rowIdx);
                return (
                  <div
                    key={rowIdx}
                    className="flex flex-wrap items-stretch justify-center gap-3 sm:gap-4"
                  >
                    {slots.map((slot) => (
                      <div
                        key={slot.slotId}
                        className={`w-[152px] sm:w-[190px] rounded-2xl p-3 transition-transform ${
                          slot.isPlayer
                            ? 'toty-collector-card ring-2 ring-[#9ec8ff] shadow-[0_14px_38px_-10px_rgba(120,185,255,0.65)] scale-[1.02]'
                            : 'bg-[#050b21]/85 border border-[#b8dcff]/20 backdrop-blur-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className={`text-[10px] font-mono uppercase tracking-[0.14em] px-1.5 py-0.5 rounded ${
                              slot.isPlayer
                                ? 'bg-[#9ec8ff]/20 text-white font-semibold'
                                : 'bg-white/5 text-[#9ec8ff]'
                            }`}
                          >
                            {slot.positionCode}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-[#c7e2ff] tabular-nums">
                              {slot.rating.toFixed(1)}
                            </span>
                            <span className="text-xs font-bold text-white bg-[#132968] border border-[#9ec8ff]/35 px-1.5 py-0.5 rounded tabular-nums">
                              {slot.ovr}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <TeamCrest
                            escudo={slot.clubEscudo}
                            sigla={slot.clubSigla}
                            nombre={slot.clubName}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-white truncate">
                              {slot.playerName}
                            </p>
                            <p className="text-[11px] text-[#b8dcff]/80 truncate">
                              {slot.clubName}
                            </p>
                          </div>
                        </div>

                        {slot.statLine && (
                          <p
                            data-testid="toty-slot-statline"
                            className="mt-2 pt-1.5 border-t border-[#b8dcff]/15 text-[10px] text-[#c7e2ff]/90 truncate tabular-nums"
                          >
                            {slot.statLine}
                          </p>
                        )}

                        {slot.isPlayer && (
                          <div className="mt-1.5 pt-1.5 border-t border-[#b8dcff]/20 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[#dbeeff]">
                            <span className="inline-flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-[#9ec8ff]" />
                              Tú · {selection.communityVoteShare}% votos
                            </span>
                            <TotyCrestBadge className="h-3.5 w-auto" />
                          </div>
                        )}

                        {!slot.isPlayer && slot.isRival && (
                          <div className="mt-1.5 pt-1.5 border-t border-amber-400/25 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-amber-200">
                            <span>Rival generacional</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-[#c7dcff]/85">
              <Users className="w-4 h-4 text-[#9ec8ff] shrink-0" />
              <span>
                {playerName} comparte el {selection.formationLabel} oficial de {selection.divisionLabel} elegido por rendimiento real fecha a fecha.
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white text-[#071130] hover:bg-[#e5f1ff] text-xs font-semibold transition-colors cursor-pointer"
            >
              Volver al resumen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
