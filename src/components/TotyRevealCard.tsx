import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  getCleanTotySurnames,
  getTotyCardDisplayName,
  isRenderableRevealCardImage,
  TOTY_EMPTY_CARD_IMAGE,
  type TotyRevealCardItem,
} from '../domain/totyRevealEngine';
import type { TotyRevealBlankCard, TotyRevealCardAccent } from '../types/tournament';

const ACCENT_DROP_SHADOW: Record<TotyRevealCardAccent, string> = {
  ice: 'drop-shadow-[0_22px_38px_rgba(88,150,255,0.44)]',
  cobalt: 'drop-shadow-[0_22px_38px_rgba(37,99,235,0.48)]',
  gold: 'drop-shadow-[0_22px_38px_rgba(245,194,107,0.42)]',
  obsidian: 'drop-shadow-[0_22px_38px_rgba(148,163,184,0.34)]',
};

export interface TotyBlankCardArtworkProps {
  card: TotyRevealBlankCard;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Editable blank TOTY card used in the /toty intro parade and Admin preview.
 * Renders as a floating 3:4 transparent shield using either the admin-uploaded
 * custom image (with zero overlay) or the official TOTY_VACIO base artwork.
 */
export function TotyBlankCardArtwork({
  card,
  size = 'md',
  className = '',
}: TotyBlankCardArtworkProps) {
  const hasCustomImage = isRenderableRevealCardImage(card.customImageUrl);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [card.customImageUrl]);

  const sizeDims =
    size === 'xs'
      ? 'w-[78px] aspect-[3/4]'
      : size === 'sm'
        ? 'w-[132px] aspect-[3/4]'
        : size === 'lg'
          ? 'w-[228px] sm:w-[270px] aspect-[3/4]'
          : 'w-[174px] sm:w-[216px] aspect-[3/4]';

  const shadowClass = ACCENT_DROP_SHADOW[card.accentTone] ?? ACCENT_DROP_SHADOW.ice;
  const showCustom = hasCustomImage && !imgFailed;

  return (
    <div
      className={`relative select-none flex items-center justify-center ${sizeDims} ${shadowClass} ${className}`}
    >
      <img
        src={showCustom ? card.customImageUrl : TOTY_EMPTY_CARD_IMAGE}
        alt={card.label}
        onError={() => {
          if (showCustom) setImgFailed(true);
        }}
        draggable={false}
        className="w-full h-full object-contain pointer-events-none"
      />

      {/* When using the default TOTY_VACIO shield, show clean position label above the built-in UFRO isotipo */}
      {!showCustom && size !== 'xs' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[17%] bottom-[17%] text-center flex flex-col items-center"
        >
          <p
            className={`font-bold uppercase tracking-[0.12em] text-[#edf5ff] truncate max-w-full drop-shadow-[0_2px_10px_rgba(3,7,22,0.95)] ${
              size === 'sm' ? 'text-[10px]' : size === 'lg' ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
            }`}
          >
            {card.label}
          </p>
          {size !== 'sm' && (
            <p className="text-[10px] sm:text-[11px] font-editorial italic text-[#b8dcff]/90 truncate max-w-full drop-shadow-[0_1px_6px_rgba(3,7,22,0.95)] mt-0.5">
              {card.subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function getSurnameSizeClass(surname: string, isSpotlight: boolean): string {
  const len = surname.trim().length;
  if (isSpotlight) {
    if (len >= 13) return 'text-lg sm:text-2xl tracking-[0.04em]';
    if (len >= 10) return 'text-xl sm:text-[26px] tracking-[0.05em]';
    return 'text-2xl sm:text-[32px] tracking-[0.06em]';
  }
  if (len >= 13) return 'text-[11px] sm:text-[13px] tracking-[0.03em]';
  if (len >= 10) return 'text-xs sm:text-[15px] tracking-[0.04em]';
  return 'text-[13px] sm:text-[17px] tracking-[0.05em]';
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
 * Interactive TOTY player collector card (exact 3:4 floating transparent shield).
 *
 * Rendering contract:
 * 1. Revealed + custom player card uploaded: renders ONLY the custom transparent artwork
 *    with ZERO text, crests, or badges overlaid on top.
 * 2. Revealed + no custom card: renders TOTY_VACIO.png as the shield base and places ONLY
 *    the player's first name (never middle name) and team name cleanly above the built-in UFRO isotipo.
 * 3. Sealed (!revealed): renders a dimmed TOTY_VACIO.png shield with the position label
 *    and "Toca para revelar" hint until tapped.
 */
export function TotyWinnerCollectorCard({
  item,
  revealed,
  variant,
  isSelected = false,
  onSelect,
}: TotyWinnerCollectorCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [customCardFailed, setCustomCardFailed] = useState(false);

  useEffect(() => {
    setCustomCardFailed(false);
  }, [item.customCardUrl]);

  const player = item.player;
  const team = item.team;
  const isSpotlight = variant === 'spotlight';
  const showRevealedFace = isSpotlight || revealed;
  const hasCustomCard = Boolean(
    item.customCardUrl && isRenderableRevealCardImage(item.customCardUrl) && !customCardFailed
  );

  const handlePointerMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!isSpotlight) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 9).toFixed(2)),
      ry: Number((px * 11).toFixed(2)),
    });
  };

  const handlePointerLeave = () => {
    if (isSpotlight) {
      setTilt({ rx: 0, ry: 0 });
    }
  };

  const containerClasses = isSpotlight
    ? 'w-full max-w-[300px] sm:max-w-[360px] lg:max-w-[400px] aspect-[3/4]'
    : 'w-full aspect-[3/4]';

  const cardNameText = getTotyCardDisplayName(player);
  const fullAltName = player
    ? [player.nombre, getCleanTotySurnames(player)].filter(Boolean).join(' ').trim()
    : '';
  const teamDisplayName = team ? team.nombre.trim() : player?.carrera?.trim() || '';

  const content = (
    <div
      ref={cardRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      style={
        isSpotlight
          ? {
              transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }
          : undefined
      }
      className={`group relative select-none flex items-center justify-center transition-all duration-300 ${containerClasses} ${
        showRevealedFace
          ? isSpotlight
            ? 'drop-shadow-[0_32px_64px_rgba(37,99,235,0.48)]'
            : 'drop-shadow-[0_18px_32px_rgba(15,42,136,0.52)] group-hover:drop-shadow-[0_24px_42px_rgba(88,150,255,0.56)]'
          : 'drop-shadow-[0_16px_28px_rgba(4,10,30,0.72)] group-hover:drop-shadow-[0_22px_38px_rgba(59,130,246,0.48)]'
      } ${isSelected ? 'scale-[1.02]' : ''}`}
    >
      {!showRevealedFace ? (
        /* Sealed Mystery Card before tapping */
        <>
          <img
            src={TOTY_EMPTY_CARD_IMAGE}
            alt={`Carta TOTY sellada · ${item.positionLabel}`}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none brightness-[0.62] saturate-[0.82] transition-all duration-300 group-hover:brightness-[0.82] group-hover:saturate-100"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[17%] bottom-[17.5%] top-[20%] flex flex-col items-center justify-end pb-1 text-center"
          >
            <span className="toty-text-ice text-lg sm:text-2xl font-bold uppercase tracking-[0.18em] drop-shadow-[0_4px_14px_rgba(3,7,22,0.95)] tabular-nums">
              {item.shortCode}
            </span>
            <p className="mt-1 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#dbeeff]/92 truncate max-w-full drop-shadow-[0_2px_8px_rgba(3,7,22,0.95)]">
              {item.positionLabel}
            </p>
            <p className="mt-1 text-[10px] sm:text-xs font-editorial italic text-[#9ec8ff] drop-shadow-[0_2px_8px_rgba(3,7,22,0.95)]">
              Toca para revelar
            </p>
          </div>
        </>
      ) : hasCustomCard ? (
        /* Revealed Custom Player Card: ZERO text, crests, or badges overlaid on the image */
        <img
          src={item.customCardUrl}
          alt={
            fullAltName
              ? `Carta TOTY de ${fullAltName}`
              : `Carta TOTY ${item.positionLabel}`
          }
          onError={() => setCustomCardFailed(true)}
          draggable={false}
          className="w-full h-full object-contain pointer-events-none"
        />
      ) : (
        /* Revealed Fallback Card using TOTY_VACIO.png + ONLY First Name & Team above built-in UFRO isotipo */
        <>
          <img
            src={TOTY_EMPTY_CARD_IMAGE}
            alt={
              fullAltName
                ? `Carta TOTY base de ${fullAltName}`
                : `Carta TOTY ${item.positionLabel}`
            }
            draggable={false}
            className="w-full h-full object-contain pointer-events-none"
          />

          <div className="pointer-events-none absolute inset-x-[17%] bottom-[16.2%] text-center flex flex-col items-center justify-end">
            {player ? (
              <>
                <p
                  className={`font-bold uppercase leading-[1.06] text-[#edf5ff] truncate max-w-full drop-shadow-[0_3px_14px_rgba(2,6,20,0.98)] ${getSurnameSizeClass(
                    cardNameText,
                    isSpotlight
                  )}`}
                >
                  {cardNameText}
                </p>
                {teamDisplayName && (
                  <p
                    className={`mt-1 uppercase font-semibold tracking-[0.12em] text-[#c7e2ff] truncate max-w-full drop-shadow-[0_2px_10px_rgba(2,6,20,0.98)] ${
                      isSpotlight ? 'text-xs sm:text-sm' : 'text-[9px] sm:text-[11px]'
                    }`}
                  >
                    {teamDisplayName}
                  </p>
                )}
              </>
            ) : (
              <>
                <p
                  className={`font-bold uppercase tracking-[0.1em] text-[#edf5ff]/90 truncate max-w-full drop-shadow-[0_2px_10px_rgba(2,6,20,0.98)] ${
                    isSpotlight ? 'text-lg sm:text-xl' : 'text-xs sm:text-sm'
                  }`}
                >
                  SIN VOTOS
                </p>
                <p
                  className={`mt-0.5 uppercase tracking-[0.14em] text-[#b8dcff]/80 truncate max-w-full drop-shadow-[0_2px_8px_rgba(2,6,20,0.98)] ${
                    isSpotlight ? 'text-xs' : 'text-[9px] sm:text-[10px]'
                  }`}
                >
                  {item.positionLabel}
                </p>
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
        className="w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b8dcff] rounded-3xl cursor-pointer text-left"
      >
        {content}
      </button>
    );
  }

  return content;
}
