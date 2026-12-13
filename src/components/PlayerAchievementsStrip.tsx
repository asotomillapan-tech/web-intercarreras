import {
  Award,
  CheckCircle2,
  Flame,
  Heart,
  Layers,
  QrCode,
  Shield,
  Star,
  Trophy,
} from 'lucide-react';
import type {
  AchievementIconKey,
  AchievementTier,
  ProfileAchievement,
} from '../domain/achievementsEngine';

interface PlayerAchievementsStripProps {
  achievements: ProfileAchievement[];
  heading?: string;
  compact?: boolean;
}

const TIER_STYLES: Record<
  AchievementTier,
  { border: string; iconBg: string; iconColor: string; metricColor: string }
> = {
  gold: {
    border: 'border-amber-400/25 bg-amber-500/[0.04]',
    iconBg: 'bg-amber-400/15 border-amber-400/30',
    iconColor: 'text-amber-300',
    metricColor: 'text-amber-200',
  },
  indigo: {
    border: 'border-[#707ef9]/30 bg-[#707ef9]/[0.06]',
    iconBg: 'bg-[#707ef9]/15 border-[#707ef9]/35',
    iconColor: 'text-[#a5b0ff]',
    metricColor: 'text-[#c8ceff]',
  },
  emerald: {
    border: 'border-emerald-400/25 bg-emerald-500/[0.04]',
    iconBg: 'bg-emerald-500/15 border-emerald-400/30',
    iconColor: 'text-emerald-300',
    metricColor: 'text-emerald-200',
  },
  neutral: {
    border: 'border-white/[0.08] bg-[#101016]',
    iconBg: 'bg-white/[0.05] border-white/[0.12]',
    iconColor: 'text-zinc-300',
    metricColor: 'text-zinc-300',
  },
};

function renderIcon(icon: AchievementIconKey, className: string) {
  switch (icon) {
    case 'trophy':
      return <Trophy className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'check':
      return <CheckCircle2 className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'qr':
      return <QrCode className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'award':
    default:
      return <Award className={className} />;
  }
}

export function PlayerAchievementsStrip({
  achievements,
  heading = 'Logros e insignias automáticas',
  compact = false,
}: PlayerAchievementsStripProps) {
  if (achievements.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
          {heading}
        </h3>
        <span className="text-[11px] text-zinc-500 tabular-nums">
          {achievements.length} obtenido{achievements.length !== 1 ? 's' : ''}
        </span>
      </div>
      <div
        className={`grid gap-3 ${
          compact
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {achievements.map((item) => {
          const style = TIER_STYLES[item.tier];
          return (
            <div
              key={item.id}
              className={`rounded-2xl border p-3.5 flex items-start gap-3 transition-colors ${style.border}`}
            >
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${style.iconBg}`}
              >
                {renderIcon(item.icon, `w-4 h-4 ${style.iconColor}`)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-white truncate">{item.title}</p>
                  <span
                    className={`text-[11px] font-medium tabular-nums shrink-0 ${style.metricColor}`}
                  >
                    {item.metricLabel}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
