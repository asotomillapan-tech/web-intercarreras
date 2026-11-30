import type { LeyendasTotySelection } from '../../domain/leyendasToty';
import { TeamCrest } from '../TeamCrest';
import {
  TotyCoBrandLockup,
  TotyCrestBadge,
  TotyDoubleShieldFrame,
  TotyWordmark,
} from '../TotyVisuals';

interface LeyendasTotyAwardCardProps {
  selection: LeyendasTotySelection;
  playerName: string;
  onOpenFullLineup?: () => void;
}

/**
 * Official Team of the Year (TOTY) award celebration card inside Leyendas UFRO,
 * built directly from the platform's glacier-cobalt TOTY visual assets.
 */
export function LeyendasTotyAwardCard({
  selection,
  playerName,
  onOpenFullLineup,
}: LeyendasTotyAwardCardProps) {
  return (
    <div
      data-testid="leyendas-toty-award-card"
      className="relative overflow-hidden rounded-3xl toty-stage-bg border border-[#9ec8ff]/35 shadow-[0_24px_60px_-28px_rgba(24,78,224,0.75)] p-5 sm:p-7"
    >
      {/* Official TOTY subtle grain */}
      <div aria-hidden="true" className="absolute inset-0 toty-grain" />

      {/* Official Escudo_TOTY architectural background silhouette */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:flex items-center justify-center absolute right-4 top-1/2 -translate-y-1/2 h-[92%] opacity-30"
      >
        <TotyDoubleShieldFrame className="h-full w-auto" />
      </div>

      <div className="relative z-10 space-y-5">
        {/* Top lockup bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#b8dcff]/20 pb-4">
          <div className="space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#c7e2ff]">
              Premio Oficial · Rendimiento Individual · {selection.year}
            </span>
            <TotyWordmark size="banner" />
          </div>
          <TotyCoBrandLockup compact />
        </div>

        {/* Main TOTY Collector Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8 space-y-2.5">
            <div className="flex items-center gap-3">
              <TeamCrest
                escudo={selection.clubEscudo}
                sigla={selection.clubSigla}
                nombre={selection.clubName}
                size="md"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#9ec8ff]">
                  {selection.positionLabel} ({selection.positionCode}) · {selection.formationLabel}
                </p>
                <h4 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-white truncate">
                  {playerName}
                </h4>
                <p className="text-xs text-[#c7dcff]/80 truncate">
                  {selection.clubName} · {selection.sportLabel} ({selection.divisionLabel})
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#dbeeff]/90 leading-relaxed">
              {selection.narrative}
            </p>

            {selection.wonWithoutTitle && (
              <p className="text-[11px] font-medium text-[#b8dcff] flex items-center gap-1.5">
                <TotyCrestBadge className="h-4 w-auto shrink-0" />
                <span>Mérito individual puro · Elegido en los TOTYs sin necesidad de ganar el campeonato</span>
              </p>
            )}

            {onOpenFullLineup && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenFullLineup}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-[#071130] hover:bg-[#e5f1ff] text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <TotyCrestBadge className="h-4 w-auto" />
                  <span>Ver formación completa TOTY</span>
                </button>
              </div>
            )}
          </div>

          {/* Glacier-ice Individual Rating & Vote Card */}
          <div className="md:col-span-4">
            <div className="toty-collector-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#b8dcff]/15 pb-2.5">
                <div className="flex items-center gap-2">
                  <TotyCrestBadge className="h-6 w-auto" />
                  <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#9ec8ff]">
                    TOTY {selection.year}
                  </span>
                </div>
                <span className="text-xs font-semibold text-white tabular-nums">
                  OVR {selection.playerOvr}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-xl bg-[#050a1e]/75 border border-[#b8dcff]/15 py-2 px-2">
                  <p className="text-[10px] uppercase tracking-wider text-[#9ec8ff]/80">
                    Nota anual
                  </p>
                  <p className="text-2xl font-semibold toty-text-ice tabular-nums leading-tight mt-0.5">
                    {selection.individualRating.toFixed(1)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#050a1e]/75 border border-[#b8dcff]/15 py-2 px-2">
                  <p className="text-[10px] uppercase tracking-wider text-[#9ec8ff]/80">
                    Votos puesto
                  </p>
                  <p className="text-2xl font-semibold text-white tabular-nums leading-tight mt-0.5">
                    {selection.communityVoteShare}%
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#c7dcff]/85 text-center border-t border-[#b8dcff]/15 pt-2 tabular-nums">
                {selection.statHighlight}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
