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
  const accentColor = teamColor && /^#[\da-f]{6}$/i.test(teamColor) ? teamColor : '#A34A35';

  return (
    <div
      className={`relative isolate flex items-stretch overflow-hidden border-l-4 border-[#D8D7D0] bg-[#E8E7E1] normal-nums dark:border-[#3B433C] dark:bg-[#202720] ${className}`}
      style={{ borderLeftColor: accentColor }}
    >
      <div className="relative z-20 flex min-w-0 flex-1 flex-col justify-center px-3 py-3 sm:px-4">
        <div className="line-clamp-2 font-display text-base font-semibold leading-tight text-[#20251F] dark:text-[#F1EEE5] sm:text-xl">
          {givenNames}{surname && ` ${surname}`}
        </div>
        <div className="mt-2 truncate text-xs font-medium text-[#626B63] dark:text-[#B5BDB2] sm:text-sm">
          {role}
        </div>
      </div>
      <div className="relative z-10 h-full w-[42%] shrink-0 overflow-hidden bg-[#DEDED7] dark:bg-[#282F29]">
        <img
          src={imageSrc}
          alt={`${name} player portrait`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-full w-full object-contain object-bottom"
        />
      </div>
    </div>
  );
}
