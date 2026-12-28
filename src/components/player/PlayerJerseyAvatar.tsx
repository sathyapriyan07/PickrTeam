import { useState, type CSSProperties } from 'react';
import { DEFAULT_PLAYER_CARD_IMAGE, sanitizeUrl } from '../../lib/constants';

export interface PlayerJerseyAvatarProps {
  name: string;
  avatarUrl?: string | null;
  jerseyUrl?: string | null;
  teamColor?: string | null;
  className?: string;
  showBackdrop?: boolean;
  stretch?: boolean;
  avatarScale?: number;
  avatarOffsetY?: number;
  jerseyScale?: number;
  jerseyOffsetY?: number;
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.length === 1
    ? parts[0].slice(0, 1).toUpperCase()
    : `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
}

export function PlayerJerseyAvatar({
  name,
  avatarUrl,
  jerseyUrl,
  teamColor,
  className = '',
  showBackdrop = true,
  stretch = false,
  avatarScale = 1.08,
  avatarOffsetY = 0,
  jerseyScale = 1,
  jerseyOffsetY = 0,
}: PlayerJerseyAvatarProps) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [failedJerseyUrl, setFailedJerseyUrl] = useState<string | null>(null);
  const [failedPlaceholder, setFailedPlaceholder] = useState(false);
  const safeAvatarUrl = sanitizeUrl(avatarUrl);
  const safeJerseyUrl = sanitizeUrl(jerseyUrl);
  const accentColor =
    teamColor && /^#[0-9A-Fa-f]{6}$/.test(teamColor) ? teamColor : '#007AFF';
  const showAvatar = Boolean(safeAvatarUrl && failedAvatarUrl !== safeAvatarUrl);
  const showJersey = Boolean(safeJerseyUrl && failedJerseyUrl !== safeJerseyUrl);
  const avatarStyle: CSSProperties = {
    top: `calc(4% + ${avatarOffsetY}px)`,
    transform: `translate(-50%, 9%) scale(${avatarScale})`,
  };
  const jerseyStyle: CSSProperties = {
    transform: `translateY(${jerseyOffsetY}px) scale(${jerseyScale})`,
  };
  const jerseyImageStyle: CSSProperties = {
    ...jerseyStyle,
    clipPath: 'polygon(0 0, 40% 0, 50% 8%, 60% 0, 100% 0, 100% 100%, 0 100%)',
  };
  const avatarImageStyle: CSSProperties = {
    maskImage: 'linear-gradient(to bottom, black 86%, transparent 100%)',
    WebkitMaskImage: 'linear-gradient(to bottom, black 86%, transparent 100%)',
  };

  return (
    <div
      role="img"
      aria-label={`${name} player portrait`}
      className={`relative isolate ${stretch ? 'h-full w-full' : 'aspect-square'} overflow-hidden ${className}`}
      style={showBackdrop ? { backgroundColor: `${accentColor}18` } : undefined}
    >
      {showBackdrop && (
        <div
          className="absolute inset-0 z-0"
          style={{ backgroundColor: `${accentColor}18` }}
        />
      )}
      <div className="absolute inset-x-0 bottom-0 top-[22%] z-20 flex items-end justify-center">
        {showJersey ? (
          <img
            src={safeJerseyUrl ?? undefined}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailedJerseyUrl(safeJerseyUrl)}
            className="h-full max-w-[94%] object-contain object-bottom"
            style={jerseyImageStyle}
          />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            className="h-[82%] w-[82%] object-contain"
            style={jerseyStyle}
          >
            <path
              d="M31 13 42 8c3 5 7 8 12 8s9-3 12-8l11 5 14 13-9 13-9-6v48H27V33l-9 6-9-13 22-13Z"
              fill={accentColor}
            />
            <path
              d="M42 9c2 8 6 12 12 12s10-4 12-12"
              fill="none"
              stroke="white"
              strokeOpacity=".7"
              strokeWidth="3"
            />
          </svg>
        )}
      </div>
      <div
        className="absolute left-1/2 z-10 aspect-square w-[73%]"
        style={avatarStyle}
      >
        {showAvatar || !failedPlaceholder ? (
          <img
            src={showAvatar ? safeAvatarUrl ?? undefined : DEFAULT_PLAYER_CARD_IMAGE}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => {
              if (showAvatar) setFailedAvatarUrl(safeAvatarUrl);
              else setFailedPlaceholder(true);
            }}
            className="h-full w-full bg-transparent object-contain object-bottom"
            style={avatarImageStyle}
          />
        ) : (
          <div
            className="flex h-full w-full items-end justify-center bg-transparent pb-[12%] font-semibold text-[#1D1D1F] dark:text-white"
          >
            {initialsFor(name)}
          </div>
        )}
      </div>
    </div>
  );
}
