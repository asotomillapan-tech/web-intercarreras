import type { ReactNode } from 'react';
import { Award, Shield, Sparkles, Trophy, X } from 'lucide-react';
import type {
  CareerIndexTier,
  RankingBreakdownCategory,
  RankingIndexBreakdownItem,
} from '../domain/weeklyRanking';

export interface CareerSummaryStatPill {
  label: string;
  value: string;
  accent?: 'primary' | 'amber' | 'emerald' | 'neutral';
}

interface CareerRankingSummaryModalProps {
  open: boolean;
  ariaLabel: string;
  kicker: string;
  title: string;
  subtitle: string;
  headerBadge?: ReactNode;
  careerIndex: number;
  indexTier: CareerIndexTier;
  rawScore: number;
  weekKey: string;
  summaryText: string;
  stats: CareerSummaryStatPill[];
  breakdown: RankingIndexBreakdownItem[];
  trophiesSection?: ReactNode;
  awardsSection?: ReactNode;
  trajectorySection?: ReactNode;
  onClose: () => void;
}

const CATEGORY_BAR_STYLES: Record<RankingBreakdownCategory, string> = {
  titles: 'bg-amber-400',
  performance: 'bg-[#707ef9]',
  awards: 'bg-purple-400',
  progression: 'bg-emerald-400',
  milestones: 'bg-sky-400',
};

const TIER_STYLES: Record<CareerIndexTier, string> = {
  'Leyenda UFRO': 'border-amber-400/40 bg-amber-400/10 text-amber-200',
  Élite: 'border-[#707ef9]/50 bg-[#707ef9]/15 text-[#c8ceff]',
  Referente: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200',
  Consolidado: 'border-sky-400/35 bg-sky-400/10 text-sky-200',
  Promesa: 'border-white/15 bg-white/[0.05] text-white/75',
};

export function getIndexTierBadgeClass(tier: CareerIndexTier): string {
  return TIER_STYLES[tier] ?? TIER_STYLES.Promesa;
}

export function CareerRankingSummaryModal({
  open,
  ariaLabel,
  kicker,
  title,
  subtitle,
  headerBadge,
  careerIndex,
  indexTier,
  rawScore,
  weekKey,
  summaryText,
  stats,
  breakdown,
  trophiesSection,
  awardsSection,
  trajectorySection,
  onClose,
}: CareerRankingSummaryModalProps) {
  if (!open) return null;

  const clampedIndex = Math.max(0, Math.min(1000, Math.round(careerIndex)));
  const progressPct = Math.max(2, Math.round((clampedIndex / 1000) * 100));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-3xl bg-[#0c0c10] border border-white/[0.1] max-w-2xl w-full overflow-hidden my-auto shadow-2xl"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-start justify-between gap-4 bg-[#09090d]">
          <div className="flex items-start gap-3.5 min-w-0">
            {headerBadge && <div className="shrink-0 mt-0.5">{headerBadge}</div>}
            <div className="min-w-0">
              <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#a5b0ff] truncate">
                {kicker} · {weekKey}
              </p>
              <h3 className="text-2xl font-medium tracking-[-0.03em] text-white mt-0.5 truncate">
                {title}
              </h3>
              <p className="text-xs text-white/55 mt-1 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resumen de carrera"
            className="p-2 rounded-full bg-white/[0.04] hover:bg-white/[0.1] text-white/70 hover:text-white cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[76vh] overflow-y-auto">
          {/* Índice de Carrera hero card */}
          <div className="rounded-2xl border border-[#707ef9]/25 bg-gradient-to-br from-[#707ef9]/[0.1] to-[#111117] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#c8ceff] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Índice de Carrera</span>
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl font-semibold tracking-tight text-white tabular-nums">
                    {clampedIndex}
                  </span>
                  <span className="text-sm text-white/45 font-mono tabular-nums">/ 1000</span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${getIndexTierBadgeClass(indexTier)}`}
                >
                  {indexTier}
                </span>
                <span className="text-xs text-white/55 font-mono tabular-nums">
                  {rawScore.toLocaleString('es-CL')} pts totales
                </span>
              </div>
            </div>
            <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#707ef9] via-[#a5b0ff] to-amber-300 transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-white/75 leading-relaxed">{summaryText}</p>
          </div>

          {/* Key Stats strip */}
          {stats.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {stats.map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-white/[0.07] bg-[#111117] px-3 py-2.5"
                >
                  <p className="text-[10px] uppercase tracking-[0.06em] text-white/45 truncate">
                    {s.label}
                  </p>
                  <p
                    className={`text-sm sm:text-base font-semibold tabular-nums mt-0.5 truncate ${
                      s.accent === 'amber'
                        ? 'text-amber-300'
                        : s.accent === 'emerald'
                          ? 'text-emerald-300'
                          : s.accent === 'primary'
                            ? 'text-[#c8ceff]'
                            : 'text-white'
                    }`}
                  >
                    {s.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Breakdown of Achievements */}
          {breakdown.length > 0 && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111117] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#a5b0ff]" />
                  <span>Desglose por logros</span>
                </h4>
                <span className="text-[11px] text-white/45">Aporte al índice</span>
              </div>
              <div className="space-y-2.5">
                {breakdown.map((item) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-white/90">{item.label}</span>
                        {item.valueLabel && (
                          <span className="text-white/45 ml-2">{item.valueLabel}</span>
                        )}
                      </div>
                      <span className="font-mono text-[#c8ceff] tabular-nums shrink-0">
                        +{item.points.toLocaleString('es-CL')} ({item.weightPct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${CATEGORY_BAR_STYLES[item.category] ?? 'bg-[#707ef9]'}`}
                        style={{ width: `${Math.max(4, Math.min(100, item.weightPct))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Trophies & Awards grid */}
          {(trophiesSection || awardsSection) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {trophiesSection && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#111117] p-4 space-y-2.5">
                  <h4 className="text-sm font-medium text-white flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-300" />
                    <span>Palmarés</span>
                  </h4>
                  {trophiesSection}
                </div>
              )}
              {awardsSection && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#111117] p-4 space-y-2.5">
                  <h4 className="text-sm font-medium text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-purple-300" />
                    <span>Premios individuales</span>
                  </h4>
                  {awardsSection}
                </div>
              )}
            </div>
          )}

          {/* Trajectory / Clubs */}
          {trajectorySection && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111117] p-4 space-y-2.5">
              <h4 className="text-sm font-medium text-white flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-sky-300" />
                <span>Trayectoria</span>
              </h4>
              {trajectorySection}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
