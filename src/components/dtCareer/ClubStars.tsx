import { Star } from 'lucide-react';
import { computeClubStarRating, formatStarRatingLabel } from '../../domain/dtCareer/playStyles';
import type { DtClub } from '../../domain/dtCareer/types';

interface ClubStarsProps {
  strengthOvr: number;
  allClubs?: ReadonlyArray<Pick<DtClub, 'strengthOvr'>>;
  size?: 'xs' | 'sm' | 'md';
  showNumeric?: boolean;
  className?: string;
}

export function ClubStars({
  strengthOvr,
  allClubs,
  size = 'sm',
  showNumeric = true,
  className = '',
}: ClubStarsProps) {
  const rating = computeClubStarRating(strengthOvr, allClubs);
  const iconSize = size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${className}`}
      aria-label={`Nivel del club: ${formatStarRatingLabel(rating)} de 5 estrellas`}
      title={`Calificación global: ${formatStarRatingLabel(rating)} / 5.0 ★`}
    >
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((idx) => {
          const fill = rating >= idx ? 'full' : rating >= idx - 0.5 ? 'half' : 'empty';
          return (
            <span key={idx} className={`relative inline-flex ${iconSize}`}>
              <Star className={`${iconSize} text-zinc-700`} strokeWidth={1.75} />
              {fill === 'full' && (
                <Star
                  className={`${iconSize} text-amber-400 fill-amber-400 absolute inset-0`}
                  strokeWidth={1.75}
                />
              )}
              {fill === 'half' && (
                <span className="absolute inset-0 overflow-hidden w-1/2">
                  <Star
                    className={`${iconSize} text-amber-400 fill-amber-400`}
                    strokeWidth={1.75}
                  />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {showNumeric && (
        <span className="text-[11px] font-mono tabular-nums text-amber-200/90">
          {formatStarRatingLabel(rating)}
        </span>
      )}
    </span>
  );
}
