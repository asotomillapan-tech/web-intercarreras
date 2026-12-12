import { useState } from 'react';

interface PlayerAvatarIdentityProps {
  src?: string | null;
  playerName: string;
  dorsal?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function isSafeImageSrc(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return true;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|avif);base64,/i.test(trimmed)) {
    return true;
  }
  return false;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarIdentityProps['size']>, string> = {
  sm: 'w-11 h-11 rounded-xl',
  md: 'w-16 h-16 rounded-2xl',
  lg: 'w-28 h-28 rounded-2xl',
  xl: 'w-40 h-44 sm:w-44 sm:h-48 rounded-2xl',
};

/**
 * Displays the player's official photo for identity verification, or a clean
 * single-ink monochrome SVG portrait silhouette when no photo is registered.
 */
export function PlayerAvatarIdentity({
  src,
  playerName,
  dorsal,
  size = 'lg',
  className = '',
}: PlayerAvatarIdentityProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const canRenderPhoto = isSafeImageSrc(src) && !imgFailed;

  if (canRenderPhoto) {
    return (
      <div
        className={`relative overflow-hidden border border-white/[0.12] bg-[#0e0f16] shrink-0 ${SIZE_CLASSES[size]} ${className}`}
      >
        <img
          src={src}
          alt={`Fotografía oficial de ${playerName}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  // Single-ink monochrome SVG identity silhouette ("modelo vacío de una tinta")
  return (
    <div
      role="img"
      aria-label={`Silueta de identidad sin fotografía registrada para ${playerName}`}
      className={`relative overflow-hidden border border-white/[0.14] bg-[#0e0f16] text-zinc-300 flex items-center justify-center shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      <svg
        viewBox="0 0 160 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        {/* Subtle registration frame corners in a single ink tone */}
        <path
          d="M16 30V18H28M132 18H144V30M16 150V162H28M132 162H144V150"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Monochrome head contour */}
        <circle
          cx="80"
          cy="64"
          r="25"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeOpacity="0.88"
        />
        {/* Subtle brow / ear ink accents for crisp passport silhouette */}
        <path
          d="M55 62C52.5 62 51 64.5 51 67.5C51 70.5 52.5 73 55 73M105 62C107.5 62 109 64.5 109 67.5C109 70.5 107.5 73 105 73"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeOpacity="0.55"
        />
        {/* Neck & athletic jersey shoulders (single-ink continuous stroke) */}
        <path
          d="M69 87V97C69 101 66 104 62 106L36 117C28 120.5 23 128 23 137V156H137V137C137 128 132 120.5 124 117L98 106C94 104 91 101 91 97V87"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.88"
        />
        {/* V-neck jersey detail */}
        <path
          d="M63 106L80 122L97 106"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity="0.55"
        />
        {/* Subtle jersey number line if provided */}
        {typeof dorsal === 'number' && dorsal > 0 && (
          <text
            x="80"
            y="146"
            textAnchor="middle"
            fill="currentColor"
            fillOpacity="0.5"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontSize="16"
            fontWeight="700"
          >
            #{dorsal}
          </text>
        )}
      </svg>
    </div>
  );
}
