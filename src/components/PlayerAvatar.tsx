import { useState } from 'react';
import { DEFAULT_PLAYER_CARD_IMAGE, sanitizeUrl } from '../lib/constants';

interface PlayerAvatarProps {
  name: string;
  imageUrl?: string | null;
  accentHex?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  bare?: boolean;
  fallbackToPlayerPlaceholder?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'XI';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function PlayerAvatar({
  name,
  imageUrl,
  accentHex = '#007AFF',
  size = 'md',
  bare = false,
  fallbackToPlayerPlaceholder = false,
}: PlayerAvatarProps) {
  const [failed, setFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const safeSrc = sanitizeUrl(imageUrl);
  const src =
    safeSrc && !failed
      ? safeSrc
      : fallbackToPlayerPlaceholder && !fallbackFailed
      ? DEFAULT_PLAYER_CARD_IMAGE
      : null;
  const usingPlaceholder = src === DEFAULT_PLAYER_CARD_IMAGE;

  const dims =
    size === 'sm'
      ? 'w-9 h-9 text-xs'
      : size === 'lg'
      ? 'w-14 h-14 text-base'
      : size === 'xl'
      ? 'w-16 h-16 sm:w-20 sm:h-20 text-base sm:text-lg'
      : 'w-11 h-11 text-sm';

  if (src) {
    if (bare) {
      return (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => {
            if (usingPlaceholder) setFallbackFailed(true);
            else setFailed(true);
          }}
          className={`${dims} shrink-0 object-contain object-bottom select-none ${
            usingPlaceholder ? 'bg-[#243247] dark:bg-black' : ''
          }`}
        />
      );
    }

    return (
      <div
        className={`${dims} shrink-0 rounded-xl border border-black/[0.08] bg-[#F5F5F7] overflow-hidden flex items-end justify-center`}
      >
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => {
            if (usingPlaceholder) setFallbackFailed(true);
            else setFailed(true);
          }}
          className={`w-full h-full object-contain object-bottom ${
            usingPlaceholder ? 'bg-[#243247] dark:bg-black' : ''
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`${
        bare ? 'w-12 h-12 sm:w-14 sm:h-14 mb-1 sm:mb-2 text-sm sm:text-base' : dims
      } shrink-0 rounded-xl border border-black/[0.08] flex items-center justify-center font-display text-white select-none shadow-xs`}
      style={{ backgroundColor: accentHex === '#FFE500' ? '#007AFF' : accentHex }}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
}
