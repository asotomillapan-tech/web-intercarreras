import { useRef, useState, type MouseEvent } from 'react';
import { formatDorsalLabel } from '../domain/attendanceEngine';
import { isRenderableRevealCardImage, type TotyRevealCardItem } from '../domain/totyRevealEngine';
import type { TotyRevealBlankCard, TotyRevealCardAccent } from '../types/tournament';
import { TeamCrest } from './TeamCrest';
import { TotyCrestBadge, TotyDoubleShieldFrame } from './TotyVisuals';

const ACCENT_SURFACE_CLASSES: Record<
  TotyRevealCardAccent,
  {
    bg: string;
    border: string;
    glow: string;
    tagText: string;
  }
> = {
  ice: {
    bg: 'bg-[radial-gradient(circle_at_50%_18%,rgba(147,197,253,0.34),rgba(15,42,136,0.72)_48%,rgba(6,11,29,0.96)_100%)]',
    border: 'border-[#b8dcff]/35',
    glow: 'shadow-[0_24px_60px_-20px_rgba(88,150,255,0.48)]',
    tagText: 'text-[#dbeeff]',
  },
  cobalt: {
    bg: 'bg-[radial-gradient(circle_at_50%_15%,rgba(59,130,246,0.42),rgba(13,34,114,0.82)_50%,rgba(5,9,24,0.98)_100%)]',
    border: 'border-[#7eb2ff]/40',
    glow: 'shadow-[0_24px_60px_-20px_rgba(37,99,235,0.52)]',
    tagText: 'text-[#b8dcff]',
  },
  gold: {
    bg: 'bg-[radial-gradient(circle_at_50%_18%,rgba(251,191,36,0.28),rgba(20,38,104,0.8)_50%,rgba(6,10,26,0.98)_100%)]',
    border: 'border-amber-200/35',
    glow: 'shadow-[0_24px_60px_-20px_rgba(245,194,107,0.34)]',
    tagText: 'text-amber-100',
  },
  obsidian: {
    bg: 'bg-[radial-gradient(circle_at_50%_18%,rgba(148,163,184,0.22),rgba(12,24,68,0.84)_50%,rgba(4,7,18,0.98)_100%)]',
    border: 'border-white/25',
    glow: 'shadow-[0_24px_60px_-20px_rgba(148,163,184,0.28)]',
    tagText: 'text-slate-200',
  },
};

export interface TotyBlankCardArtworkProps {
  card: TotyRevealBlankCard;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Official editable blank TOTY card used in the /toty intro parade and Admin preview.
 * Renders either the admin-uploaded custom card artwork or the official TOTY shield collector design.
 */
export function TotyBlankCardArtwork({
  card,
  size = 'md',
  className = '',
}: TotyBlankCardArtworkProps) {
  const palette = ACCENT_SURFACE_CLASSES[card.accentTone] ?? ACCENT_SURFACE_CLASSES.ice;
  const hasCustomImage = isRenderableRevealCardImage(card.customImageUrl);
  const [imgFailed, setImgFailed] = useState(false);

  const sizeDims =
    size === 'xs'
      ? 'w-[76px] h-[112px] rounded-xl p-2'
      : size === 'sm'
        ? 'w-[120px] h-[176px] rounded-2xl p-3'
        : size === 'lg'
          ? 'w-[220px] sm:w-[252px] h-[324px] sm:h-[372px] rounded-[26px] p-5'
          : 'w-[172px] sm:w-[208px] h-[254px] sm:h-[308px] rounded-[22px] p-4';

  return (
    <div
      className={`relative overflow-hidden border select-none flex flex-col justify-between ${palette.bg} ${palette.border} ${palette.glow} ${sizeDims} ${className}`}
    >
      {/* Subtle diagonal glass sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.03)_36%,transparent_58%,rgba(139,186,255,0.08)_100%)]"
      />

      {hasCustomImage && !imgFailed ? (
        <>
          <img
            src={card.customImageUrl}
            alt={card.label}
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-[#050919]/90 via-[#050919]/35 to-transparent"
          />
          <div className="relative z-10 flex items-center justify-between">
            <span
              className={`font-semibold tracking-[0.2em] uppercase tabular-nums ${palette.tagText} ${
                size === 'xs' ? 'text-[8px]' : 'text-[10px]'
              }`}
            >
              {card.positionTag}
            </span>
            <TotyCrestBadge className={size === 'xs' ? 'h-3.5 w-auto opacity-90' : 'h-5 w-auto opacity-90'} />
          </div>
          <div className="relative z-10 text-center">
            <p
              className={`font-semibold tracking-[0.14em] uppercase text-white truncate ${
                size === 'xs' ? 'text-[8px]' : size === 'sm' ? 'text-[10px]' : 'text-xs'
              }`}
            >
              {card.label}
            </p>
            {size !== 'xs' && (
              <p className="text-[10px] text-[#b8dcff]/80 truncate mt-0.5">{card.subtitle}</p>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Official TOTY double shield geometry centered behind */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-2.5 opacity-90"
          >
            <TotyDoubleShieldFrame className="h-full w-auto max-w-full" />
          </div>

          <div className="relative z-10 flex items-center justify-between">
            <span
              className={`font-semibold tracking-[0.22em] uppercase tabular-nums ${palette.tagText} ${
                size === 'xs' ? 'text-[8px]' : 'text-[10px]'
              }`}
            >
              {card.positionTag}
            </span>
            <span
              className={`font-medium tracking-[0.18em] uppercase text-[#b8dcff]/65 tabular-nums ${
                size === 'xs' ? 'text-[7px]' : 'text-[9px]'
              }`}
            >
              UFRO
            </span>
          </div>

          <div className="relative z-10 flex flex-col items-center justify-center my-auto">
            <TotyCrestBadge
              className={
                size === 'xs'
                  ? 'h-6 w-auto drop-shadow-[0_6px_14px_rgba(139,186,255,0.35)]'
                  : size === 'sm'
                    ? 'h-10 w-auto drop-shadow-[0_8px_18px_rgba(139,186,255,0.35)]'
                    : size === 'lg'
                      ? 'h-16 w-auto drop-shadow-[0_12px_28px_rgba(139,186,255,0.45)]'
                      : 'h-12 sm:h-14 w-auto drop-shadow-[0_10px_24px_rgba(139,186,255,0.42)]'
              }
            />
          </div>

          <div className="relative z-10 text-center space-y-0.5">
            <p
              className={`toty-text-ice font-semibold tracking-[0.16em] uppercase truncate ${
                size === 'xs' ? 'text-[8px]' : size === 'sm' ? 'text-[10px]' : 'text-xs sm:text-sm'
              }`}
            >
              {card.label}
            </p>
            {size !== 'xs' && (
              <p className="text-[10px] text-[#b8dcff]/75 truncate font-editorial italic">
                {card.subtitle}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function getPlayerInitials(nombre: string, apellidoPaterno: string): string {
  const first = nombre.trim().charAt(0).toUpperCase();
  const last = apellidoPaterno.trim().charAt(0).toUpperCase();
  return `${first}${last}` || 'UF';
}

export interface TotyWinnerCollectorCardProps {
  item: TotyRevealCardItem;
  temporada: string;
  revealed: boolean;
  variant: 'grid' | 'spotlight';
  isSelected?: boolean;
  onSelect?: () => void;
}

/**
 * Interactive TOTY player collector card using the official UFRO TOTY shield,
 * glacier ice-blue palette, team crest, and player identity.
 */
export function TotyWinnerCollectorCard({
  item,
  temporada,
  revealed,
  variant,
  isSelected = false,
  onSelect,
}: TotyWinnerCollectorCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [photoFailed, setPhotoFailed] = useState(false);

  const player = item.player;
  const team = item.team;
  const hasPhoto = Boolean(player?.fotografia && !photoFailed);

  const handlePointerMove = (e: MouseEvent<HTMLDivElement>) => {
    if (variant !== 'spotlight') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 10).toFixed(2)),
      ry: Number((px * 12).toFixed(2)),
    });
  };

  const handlePointerLeave = () => {
    if (variant === 'spotlight') {
      setTilt({ rx: 0, ry: 0 });
    }
  };

  const isSpotlight = variant === 'spotlight';
  const showRevealedFace = isSpotlight || revealed;

  const containerClasses = isSpotlight
    ? 'w-full max-w-[330px] sm:max-w-[360px] aspect-[1404/2040] rounded-[30px] p-6 sm:p-7'
    : 'w-full aspect-[1404/1980] rounded-[24px] p-4 sm:p-5';

  const content = (
    <div
      ref={cardRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      style={
        isSpotlight
          ? {
              transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }
          : undefined
      }
      className={`group relative overflow-hidden border text-left flex flex-col justify-between transition-colors duration-300 ${containerClasses} ${
        showRevealedFace
          ? 'bg-[radial-gradient(circle_at_50%_14%,rgba(92,163,255,0.34),rgba(13,34,114,0.82)_44%,rgba(5,9,26,0.98)_100%)] border-[#b8dcff]/38 shadow-[0_28px_72px_-24px_rgba(56,125,255,0.58)]'
          : 'bg-[radial-gradient(circle_at_50%_20%,rgba(45,95,220,0.28),rgba(9,20,62,0.86)_52%,rgba(4,8,22,0.98)_100%)] border-[#b8dcff]/22 hover:border-[#b8dcff]/45 shadow-[0_20px_50px_-24px_rgba(12,35,112,0.72)]'
      } ${isSelected ? 'ring-2 ring-[#dbeeff]/80' : ''}`}
    >
      {/* Official TOTY shield frame overlay */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${
          showRevealedFace ? 'p-3 opacity-85' : 'p-4 opacity-95 group-hover:opacity-100'
        }`}
      >
        <TotyDoubleShieldFrame className="h-full w-auto max-w-full" />
      </div>

      {/* Metallic top diagonal sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.03)_34%,transparent_56%,rgba(139,186,255,0.1)_100%)]"
      />

      {!showRevealedFace ? (
        /* Sealed mystery face before reveal */
        <>
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#dbeeff] tabular-nums">
              {item.shortCode}
            </span>
            <span className="text-[10px] font-medium tracking-[0.18em] uppercase text-[#8bbaff]/75 tabular-nums">
              {temporada}
            </span>
          </div>

          <div className="relative z-10 flex flex-col items-center justify-center text-center my-auto px-2">
            <TotyCrestBadge className="h-14 sm:h-16 w-auto opacity-95 drop-shadow-[0_10px_24px_rgba(120,180,255,0.45)] transition-transform duration-300 group-hover:scale-105" />
            <p className="mt-4 text-[11px] font-semibold tracking-[0.2em] uppercase text-[#dbeeff]/90">
              {item.positionLabel}
            </p>
            <p className="mt-1 text-xs font-editorial italic text-[#8bbaff]/85">
              Toca para revelar
            </p>
          </div>

          <div className="relative z-10 flex items-center justify-center">
            <span className="text-[10px] tracking-[0.24em] uppercase text-[#b8dcff]/65">
              TOTY UFRO
            </span>
          </div>
        </>
      ) : (
        /* Revealed TOTY Collector Card */
        <>
          {/* Top header: position code + dorsal + TOTY isotipo */}
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="flex flex-col">
              <span
                className={`toty-text-ice font-bold tracking-[0.14em] uppercase leading-none tabular-nums ${
                  isSpotlight ? 'text-xl sm:text-2xl' : 'text-sm sm:text-base'
                }`}
              >
                {item.shortCode}
              </span>
              {player && (
                <span
                  className={`mt-1 font-semibold text-[#b8dcff]/85 tabular-nums ${
                    isSpotlight ? 'text-xs' : 'text-[10px]'
                  }`}
                >
                  {formatDorsalLabel(player.dorsal)}
                </span>
              )}
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <TotyCrestBadge className={isSpotlight ? 'h-9 w-auto' : 'h-6 w-auto'} />
              {team && (
                <TeamCrest
                  escudo={team.escudo}
                  sigla={team.sigla}
                  nombre={team.nombre}
                  size={isSpotlight ? 'sm' : 'xs'}
                  className="bg-[#060d24]/80 border-[#b8dcff]/30"
                />
              )}
            </div>
          </div>

          {/* Center portrait / monogram */}
          <div className="relative z-10 flex flex-col items-center justify-center my-auto py-2">
            {player ? (
              <div
                className={`relative rounded-full overflow-hidden border border-[#b8dcff]/45 bg-[#071130]/90 flex items-center justify-center shadow-[0_16px_40px_rgba(4,10,30,0.75)] ${
                  isSpotlight ? 'w-32 h-32 sm:w-36 sm:h-36' : 'w-16 h-16 sm:w-20 sm:h-20'
                }`}
              >
                {hasPhoto ? (
                  <img
                    src={player.fotografia}
                    alt={`${player.nombre} ${player.apellidoPaterno}`}
                    onError={() => setPhotoFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span
                    className={`toty-text-ice font-editorial italic font-semibold select-none ${
                      isSpotlight ? 'text-4xl sm:text-5xl' : 'text-xl sm:text-2xl'
                    }`}
                  >
                    {getPlayerInitials(player.nombre, player.apellidoPaterno)}
                  </span>
                )}
              </div>
            ) : (
              <div
                className={`rounded-full border border-dashed border-[#b8dcff]/30 bg-[#071130]/70 flex items-center justify-center ${
                  isSpotlight ? 'w-28 h-28' : 'w-16 h-16'
                }`}
              >
                <TotyCrestBadge className="h-8 w-auto opacity-55" />
              </div>
            )}
          </div>

          {/* Bottom nameplate */}
          <div className="relative z-10 text-center space-y-1">
            <div
              aria-hidden="true"
              className="mx-auto h-px w-16 bg-gradient-to-r from-transparent via-[#b8dcff]/55 to-transparent mb-2"
            />
            {player ? (
              <>
                <p
                  className={`font-editorial italic text-[#dbeeff]/85 leading-tight truncate ${
                    isSpotlight ? 'text-base sm:text-lg' : 'text-xs'
                  }`}
                >
                  {player.nombre}
                </p>
                <p
                  className={`toty-text-ice font-bold uppercase tracking-[0.08em] leading-tight truncate ${
                    isSpotlight ? 'text-2xl sm:text-[28px]' : 'text-sm sm:text-base'
                  }`}
                >
                  {player.apellidoPaterno}
                </p>
                <p
                  className={`text-[#b8dcff]/80 truncate ${
                    isSpotlight ? 'text-xs pt-1' : 'text-[10px]'
                  }`}
                >
                  {team ? team.nombre : player.carrera}
                </p>
                {isSpotlight && (
                  <p className="pt-2 text-[10px] tracking-[0.24em] uppercase text-[#8bbaff]/75 tabular-nums">
                    TOTY {temporada} · {item.votes} {item.votes === 1 ? 'voto' : 'votos'}
                  </p>
                )}
              </>
            ) : (
              <>
                <p
                  className={`font-semibold uppercase tracking-[0.12em] text-[#dbeeff]/85 ${
                    isSpotlight ? 'text-base' : 'text-xs'
                  }`}
                >
                  Sin votos aún
                </p>
                <p className="text-[11px] text-[#8bbaff]/70 truncate">{item.positionLabel}</p>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (onSelect && !isSpotlight) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className="w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8dcff] rounded-[24px] cursor-pointer text-left"
      >
        {content}
      </button>
    );
  }

  return content;
}
