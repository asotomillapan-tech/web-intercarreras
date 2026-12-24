import { Clock, Crown, Medal } from 'lucide-react';
import {
  SPORT_CONFIG,
  countTotyAwards,
  type LeyendasRankingCategory,
} from '../../domain/leyendasEngine';
import {
  buildLeyendasCareerSummaryText,
  buildLeyendasScoreBreakdown,
  type WeeklyPodiumWeek,
} from '../../domain/weeklyRanking';
import type { LeyendasLeaderboardEntry } from '../../types/tournament';
import {
  CareerRankingSummaryModal,
  getIndexTierBadgeClass,
} from '../CareerRankingSummaryModal';
import { WeeklyPodiumsStrip } from '../WeeklyPodiumsStrip';
import { LeyendasTrophyIcon } from '../LeyendasTrophyIcon';

interface LeyendasWeeklyRankingSectionProps {
  weekLabel: string;
  dateRangeLabel?: string;
  countdownLabel?: string;
  rankingScope?: 'week' | 'all';
  onChangeScope?: (scope: 'week' | 'all') => void;
  rankingTab: LeyendasRankingCategory;
  weeklyRanking: LeyendasLeaderboardEntry[];
  previousPodiums?: WeeklyPodiumWeek[];
  weeklyChampionUids?: string[];
  allEntriesForPodium?: LeyendasLeaderboardEntry[];
  inspectedEntry: LeyendasLeaderboardEntry | null;
  onSelectTab: (tab: LeyendasRankingCategory) => void;
  onInspectEntry: (entry: LeyendasLeaderboardEntry | null) => void;
}

function resolveLeyendasDisplayIndex(entry: LeyendasLeaderboardEntry) {
  if (
    typeof entry.careerIndex === 'number' &&
    entry.indexTier &&
    Array.isArray(entry.scoreBreakdown) &&
    entry.scoreBreakdown.length > 0
  ) {
    return {
      careerIndex: entry.careerIndex,
      indexTier: entry.indexTier,
      breakdown: entry.scoreBreakdown,
    };
  }
  const uniqueClubs = new Set((entry.stints ?? []).map((s) => s.team)).size || 1;
  const totyCount =
    typeof entry.totyCount === 'number'
      ? entry.totyCount
      : countTotyAwards(entry.awards ?? []);
  const computed = buildLeyendasScoreBreakdown({
    maxOvr: entry.maxOvr,
    titlesCount: entry.titlesCount,
    awardsCount: entry.awardsCount,
    totyCount,
    caps: entry.capsCount,
    semestersPlayed: entry.semestersPlayed,
    uniqueClubs,
    stats: entry.stats,
    climbedFromThirdToFirst: entry.climbedFromThirdToFirst,
    hasScholarship: entry.hasScholarship,
    postgradStage: entry.postgradStage,
    sportKey: entry.sportKey,
  });
  return {
    careerIndex: entry.careerIndex ?? computed.careerIndex,
    indexTier: entry.indexTier ?? computed.indexTier,
    breakdown: computed.breakdown,
  };
}

function formatStatsSummary(entry: LeyendasLeaderboardEntry): string {
  if (entry.sportKey === 'futbol') {
    return `${entry.stats.g}G · ${entry.stats.a}A`;
  }
  if (entry.sportKey === 'basquet') {
    return `${entry.stats.pts} PTS · ${entry.stats.reb} REB · ${entry.stats.ast} AST`;
  }
  return `${entry.stats.pts} PTS · ${entry.stats.blk} BLQ · ${entry.stats.ace} ACE`;
}

export function LeyendasWeeklyRankingSection({
  weekLabel,
  dateRangeLabel,
  countdownLabel,
  rankingScope = 'week',
  onChangeScope,
  rankingTab,
  weeklyRanking,
  previousPodiums = [],
  weeklyChampionUids = [],
  allEntriesForPodium = [],
  inspectedEntry,
  onSelectTab,
  onInspectEntry,
}: LeyendasWeeklyRankingSectionProps) {
  const inspectedIndex = inspectedEntry
    ? resolveLeyendasDisplayIndex(inspectedEntry)
    : null;

  const inspectedSummary = inspectedEntry
    ? inspectedEntry.summaryText ||
      buildLeyendasCareerSummaryText({
        playerName: inspectedEntry.playerName,
        finalTeam: inspectedEntry.finalTeam,
        career: inspectedEntry.career,
        sportLabel: SPORT_CONFIG[inspectedEntry.sportKey].shortName,
        semestersPlayed: inspectedEntry.semestersPlayed,
        uniqueClubs: new Set((inspectedEntry.stints ?? []).map((s) => s.team)).size || 1,
        titlesCount: inspectedEntry.titlesCount,
        awardsCount: inspectedEntry.awardsCount,
        maxOvr: inspectedEntry.maxOvr,
        statsSummary: formatStatsSummary(inspectedEntry),
      })
    : '';

  return (
    <>
      <section className="rounded-3xl bg-[#0c0c10] border border-white/[0.08] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#a5b0ff]">
                <span>
                  {rankingScope === 'week'
                    ? `Ranking semanal · ${weekLabel}${dateRangeLabel ? ` (${dateRangeLabel})` : ''}`
                    : 'Salón histórico global'}
                </span>
                {rankingScope === 'week' && countdownLabel && (
                  <span className="inline-flex items-center gap-1.5 text-white/60 font-mono text-[11px] tabular-nums">
                    <Clock className="w-3 h-3 text-[#a5b0ff]" />
                    Reinicia lunes 00:00 · {countdownLabel}
                  </span>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-white">
                Top global <span className="font-editorial text-[#c8ceff]">Leyendas</span>
              </h2>
              <p className="text-sm text-white/55">
                Ordenado por Índice de Carrera según logros. Selecciona cualquier fila para ver el
                resumen completo y el desglose.
              </p>
            </div>

            {onChangeScope && (
              <div className="inline-flex items-center gap-1 rounded-full bg-[#111117] border border-white/[0.08] p-1 self-start lg:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeScope('week')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    rankingScope === 'week'
                      ? 'bg-white text-[#050507]'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Esta semana
                </button>
                <button
                  type="button"
                  onClick={() => onChangeScope('all')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    rankingScope === 'all'
                      ? 'bg-white text-[#050507]'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Histórico
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-full bg-[#111117] border border-white/[0.08] p-1 self-start">
            {(
              [
                { id: 'general', label: 'General' },
                { id: 'futbol-h', label: 'F7 Hombres' },
                { id: 'futbol-m', label: 'F7 Mujeres' },
                { id: 'basquet', label: 'Básquet' },
                { id: 'voley', label: 'Voleibol' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  rankingTab === tab.id
                    ? 'bg-[#707ef9] text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {weeklyRanking.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#111117] p-10 text-center space-y-2">
            <Medal className="w-7 h-7 text-[#a5b0ff] mx-auto" />
            <p className="text-lg font-medium text-white">
              {rankingScope === 'week'
                ? 'Aún no hay carreras registradas esta semana'
                : 'Aún no hay carreras registradas'}
            </p>
            <p className="text-xs text-white/55 max-w-md mx-auto">
              Completa una carrera en Leyendas y publícala con tu cuenta de Google para inaugurar el
              Top Global de {weekLabel}. El ranking se reinicia cada lunes a las 00:00 (hora Chile).
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-white/[0.08]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#111117] border-b border-white/[0.08] text-white/50">
                  <th className="py-3.5 px-4 w-12 font-medium">#</th>
                  <th className="py-3.5 px-4 font-medium">Leyenda</th>
                  <th className="py-3.5 px-4 hidden md:table-cell font-medium">
                    Club final · Carrera
                  </th>
                  <th className="py-3.5 px-4 text-right font-medium tabular-nums">Max OVR</th>
                  <th className="py-3.5 px-4 text-right font-medium tabular-nums">Títulos</th>
                  <th className="py-3.5 px-4 text-right font-medium text-white tabular-nums">
                    Índice
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {weeklyRanking.map((entry, idx) => {
                  const idxData = resolveLeyendasDisplayIndex(entry);
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => onInspectEntry(entry)}
                      className="hover:bg-white/[0.04] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 text-sm font-semibold tabular-nums text-[#a5b0ff]">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-medium text-white text-sm truncate">{entry.playerName}</p>
                          {weeklyChampionUids.includes(entry.uid) && (
                            <span
                              title="Campeón de una semana anterior"
                              className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-200 shrink-0"
                            >
                              <Crown className="w-2.5 h-2.5" />
                              Camp.
                            </span>
                          )}
                        </div>
                        <p className="text-white/50 mt-0.5">{entry.legacyTitle}</p>
                      </td>
                      <td className="py-3.5 px-4 hidden md:table-cell text-white/60">
                        <p className="font-medium text-white/90">{entry.finalTeam}</p>
                        <p className="text-white/45 mt-0.5">
                          {entry.career} · {SPORT_CONFIG[entry.sportKey].shortName} ({entry.pos})
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right text-base font-semibold text-white tabular-nums">
                        {entry.maxOvr}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-amber-300 font-medium">
                        {entry.titlesCount}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex flex-col items-end">
                          <span className="text-base font-semibold text-[#c8ceff] tabular-nums leading-tight">
                            {idxData.careerIndex}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full border mt-0.5 leading-none ${getIndexTierBadgeClass(idxData.indexTier)}`}
                          >
                            {idxData.indexTier}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <WeeklyPodiumsStrip
          podiums={previousPodiums}
          title="Podios semanales anteriores (Leyendas UFRO)"
          onSelectEntryId={(id) => {
            const pool = allEntriesForPodium.length > 0 ? allEntriesForPodium : weeklyRanking;
            const found = pool.find((e) => e.id === id);
            if (found) onInspectEntry(found);
          }}
        />
      </section>

      {inspectedEntry && inspectedIndex && (
        <CareerRankingSummaryModal
          open={true}
          ariaLabel={`Resumen de carrera de ${inspectedEntry.playerName}`}
          kicker={inspectedEntry.legacyTitle}
          title={inspectedEntry.playerName}
          subtitle={`${inspectedEntry.finalTeam} · ${inspectedEntry.career} · ${SPORT_CONFIG[inspectedEntry.sportKey].shortName} (${inspectedEntry.pos})`}
          careerIndex={inspectedIndex.careerIndex}
          indexTier={inspectedIndex.indexTier}
          rawScore={inspectedEntry.score}
          weekKey={inspectedEntry.weekKey}
          summaryText={inspectedSummary}
          stats={[
            { label: 'Max OVR', value: String(inspectedEntry.maxOvr), accent: 'primary' },
            { label: 'Títulos', value: String(inspectedEntry.titlesCount), accent: 'amber' },
            { label: 'Producción', value: formatStatsSummary(inspectedEntry) },
            {
              label: 'Trayectoria',
              value: `${inspectedEntry.capsCount} PJ · ${inspectedEntry.semestersPlayed} sem.`,
              accent: 'emerald',
            },
          ]}
          breakdown={inspectedIndex.breakdown}
          trophiesSection={
            inspectedEntry.trophies.length === 0 ? (
              <p className="text-xs text-white/45">Sin títulos registrados.</p>
            ) : (
              <div className="space-y-2">
                {inspectedEntry.trophies.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 text-xs text-white/80">
                    <LeyendasTrophyIcon title={t.title} kind="trophy" size="sm" />
                    <span className="truncate">
                      <strong className="text-white font-medium">{t.title}</strong> ({t.year})
                    </span>
                  </div>
                ))}
              </div>
            )
          }
          awardsSection={
            inspectedEntry.awards.length === 0 ? (
              <p className="text-xs text-white/45">Sin premios individuales registrados.</p>
            ) : (
              <div className="space-y-2">
                {inspectedEntry.awards.map((a) => (
                  <div key={a.id} className="flex items-center gap-2 text-xs text-white/80">
                    <LeyendasTrophyIcon title={a.title} kind="award" size="sm" />
                    <span className="truncate">
                      <strong className="text-white font-medium">{a.title}</strong> ({a.year})
                    </span>
                  </div>
                ))}
              </div>
            )
          }
          trajectorySection={
            <div className="space-y-2 text-xs">
              {inspectedEntry.stints.map((s, idx) => (
                <div
                  key={`${s.team}-${idx}`}
                  className="flex items-center justify-between gap-2 py-1 border-b border-white/[0.05] last:border-b-0"
                >
                  <span className="font-medium text-white/85">
                    {s.team} <span className="text-white/45 font-normal">({s.div})</span>
                  </span>
                  <span className="text-white/45 tabular-nums font-mono">{s.years}</span>
                </div>
              ))}
            </div>
          }
          onClose={() => onInspectEntry(null)}
        />
      )}
    </>
  );
}
