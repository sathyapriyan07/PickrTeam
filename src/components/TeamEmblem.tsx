import { useState } from 'react';
import { sanitizeUrl } from '../lib/constants';
import type { Team } from '../types/database';

interface TeamEmblemProps {
  team: Pick<Team, 'name' | 'short_code' | 'color_hex' | 'logo_url'>;
  size?: 'sm' | 'md' | 'lg' | 'responsive';
  bare?: boolean;
}

export function TeamEmblem({ team, size = 'md', bare = false }: TeamEmblemProps) {
  const [failed, setFailed] = useState(false);
  const logoUrl = sanitizeUrl(team.logo_url);
  const dimensions =
    size === 'sm'
      ? 'w-10 h-10 text-xs'
      : size === 'lg'
      ? 'w-20 h-20 sm:w-24 sm:h-24 text-2xl'
      : size === 'responsive'
      ? 'w-14 h-14 sm:w-24 sm:h-24 text-base sm:text-2xl'
      : 'w-14 h-14 text-base';

  if (logoUrl && !failed) {
    return (
      <img
        src={logoUrl}
        alt={`${team.name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dimensions} shrink-0 object-contain ${bare ? '' : 'rounded-full'}`}
      />
    );
  }

  return (
    <div
      aria-label={`${team.name} emblem`}
      className={`${dimensions} shrink-0 flex items-center justify-center font-display font-semibold ${
        bare ? 'text-[#6E6E73] dark:text-[#A1A1AA]' : 'rounded-full text-white shadow-sm'
      }`}
      style={bare ? undefined : { backgroundColor: team.color_hex || '#2563EB' }}
    >
      {team.short_code.slice(0, 4)}
    </div>
  );
}
