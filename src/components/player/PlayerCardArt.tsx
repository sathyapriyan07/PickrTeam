import { useState } from 'react';
import { sanitizeUrl } from '../../lib/constants';

const PLAYER_CARD_FALLBACK_IMAGE = '/assets/placeholder.png';

interface PlayerCardArtProps {
  name: string;
  role: string;
  avatarUrl?: string | null;
  teamColor?: string | null;
  className?: string;
}

export function PlayerCardArt({
  name,
  role,
  avatarUrl,
  teamColor,
  className = '',
}: PlayerCardArtProps) {
  const normalImage = sanitizeUrl(avatarUrl);
  const [imageFailed, setImageFailed] = useState(false);
  const imageSrc = normalImage && !imageFailed ? normalImage : PLAYER_CARD_FALLBACK_IMAGE;
  const nameParts = name.trim().split(/\s+/).filter(Boolean);
  const surname = nameParts.length > 1 ? nameParts.pop() : '';
  const givenNames = nameParts.join(' ');
  const surnameColor = teamColor && /^#[\da-f]{6}$/i.test(teamColor) ? teamColor : '#FFFFFF';

  return (
    <div
      className={`relative isolate flex items-stretch overflow-hidden normal-nums ${className}`}
      style={{
        backgroundColor: '#1C1C1C',
      }}
    >
      <div className="relative z-20 flex min-w-0 flex-1 flex-col justify-center px-3 py-2 sm:px-4">
        <div className="line-clamp-2 font-['Legend'] text-sm uppercase leading-[0.98] text-white [-webkit-text-stroke:0.35px_currentColor] sm:text-lg">
          {givenNames}{surname && ' '}<span style={{ color: surnameColor }}>{surname}</span>
        </div>
        <div className="mt-1 truncate text-[10px] font-semibold text-white/90 sm:text-xs">
          {role}
        </div>
      </div>
      <div className="relative z-10 h-full w-[42%] shrink-0 overflow-hidden">
        <img
          src={imageSrc}
          alt={`${name} player portrait`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-full w-full object-contain object-bottom transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
    </div>
  );
}
