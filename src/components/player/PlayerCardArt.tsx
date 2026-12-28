import { useState } from 'react';
import { DEFAULT_PLAYER_CARD_IMAGE, sanitizeUrl } from '../../lib/constants';

interface PlayerCardArtProps {
  name: string;
  role: string;
  avatarUrl?: string | null;
  className?: string;
}

export function PlayerCardArt({
  name,
  role,
  avatarUrl,
  className = '',
}: PlayerCardArtProps) {
  const normalImage = sanitizeUrl(avatarUrl);
  const [imageFailed, setImageFailed] = useState(false);
  const imageSrc = normalImage && !imageFailed ? normalImage : DEFAULT_PLAYER_CARD_IMAGE;

  return (
    <div
      className={`relative isolate overflow-hidden ${className}`}
      style={{
        backgroundColor: '#1C1C1C',
        clipPath: 'polygon(0 0, 100% 0, 100% 96%, 96% 100%, 0 100%)',
      }}
    >
      <img
        src={imageSrc}
        alt={`${name} player portrait`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImageFailed(true)}
        className="absolute inset-x-0 bottom-0 z-10 h-[94%] w-full object-contain object-bottom transition-transform duration-200 group-hover:scale-[1.03]"
      />
      <div className="absolute inset-x-0 bottom-0 z-20 h-[48%] bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 z-30 px-2.5 pb-2.5 pt-7 sm:px-3.5 sm:pb-3 sm:pt-10">
        <div className="line-clamp-2 font-['Legend'] text-sm uppercase leading-[0.98] text-white drop-shadow [-webkit-text-stroke:0.35px_currentColor] sm:text-lg">
          {name}
        </div>
        <div className="mt-1 truncate text-[10px] font-semibold text-white/90 sm:text-xs">
          {role}
        </div>
      </div>
    </div>
  );
}
