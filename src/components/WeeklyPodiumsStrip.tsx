import { Crown, Medal } from 'lucide-react';
import type { WeeklyPodiumWeek } from '../domain/weeklyRanking';
import { getIndexTierBadgeClass } from './CareerRankingSummaryModal';

interface WeeklyPodiumsStripProps {
  podiums: WeeklyPodiumWeek[];
  title?: string;
  onSelectEntryId?: (id: string) => void;
}

const RANK_STYLE: Record<1 | 2 | 3, string> = {
  1: 'text-amber-300 border-amber-400/40 bg-amber-400/10',
  2: 'text-zinc-200 border-zinc-400/35 bg-white/[0.06]',
  3: 'text-orange-300 border-orange-400/35 bg-orange-400/10',
};

export function WeeklyPodiumsStrip({
  podiums,
  title = 'Podios de semanas anteriores',
  onSelectEntryId,
}: WeeklyPodiumsStripProps) {
  if (!podiums || podiums.length === 0) return null;

  return (
    <div className="border-t border-white/[0.08] bg-[#09090d] p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Crown className="w-3.5 h-3.5 text-amber-300" />
          <span>{title}</span>
        </div>
        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-[0.06em]">
          Archivo oficial
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {podiums.slice(0, 4).map((wk) => (
          <div
            key={wk.weekKey}
            className="rounded-xl border border-white/[0.07] bg-[#111117] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.06]">
              <span className="text-[11px] font-mono font-medium text-[#a5b0ff]">{wk.label}</span>
              <span className="text-[10px] text-zinc-500">Top {wk.entries.length}</span>
            </div>
            <div className="space-y-1.5">
              {wk.entries.map((e) => (
                <button
                  key={`${wk.weekKey}-${e.id}`}
                  type="button"
                  onClick={() => onSelectEntryId?.(e.id)}
                  className="w-full flex items-center justify-between gap-2 text-left px-2 py-1.5 rounded-lg hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full border text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${RANK_STYLE[e.rank]}`}
                    >
                      {e.rank === 1 ? <Medal className="w-3 h-3" /> : e.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{e.name}</p>
                      <p className="text-[10px] text-zinc-500 truncate">{e.clubName}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`hidden sm:inline text-[9px] px-1.5 py-0.5 rounded-full border ${getIndexTierBadgeClass(e.indexTier)}`}
                    >
                      {e.indexTier}
                    </span>
                    <span className="text-xs font-mono font-semibold text-[#c8ceff] tabular-nums">
                      {e.careerIndex}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
