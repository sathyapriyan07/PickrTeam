import { useState } from 'react';
import { useNationalityFlagMap } from '../hooks/useQueries';
import { sanitizeUrl } from '../lib/constants';

interface NationalityFlagProps {
  nationality?: string | null;
  flagUrl?: string | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-3.5 h-2.5 rounded-[2px]',
  sm: 'w-4 h-3 rounded-[2.5px]',
  md: 'w-5 h-3.5 rounded-[3px]',
};

export function NationalityFlag({
  nationality,
  flagUrl: explicitFlagUrl,
  size = 'sm',
  className = '',
}: NationalityFlagProps) {
  const flagMap = useNationalityFlagMap();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const normalized = nationality?.trim().toLowerCase() ?? '';
  const rawUrl = explicitFlagUrl ?? (normalized ? flagMap.get(normalized) : undefined);
  const resolvedUrl = sanitizeUrl(rawUrl);

  if (!resolvedUrl || failedUrl === resolvedUrl) {
    return null;
  }

  return (
    <img
      src={resolvedUrl}
      alt={nationality ? `${nationality} flag` : 'Flag'}
      title={nationality ?? undefined}
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(resolvedUrl)}
      className={`${SIZE_CLASSES[size]} object-cover border border-black/15 dark:border-white/20 shrink-0 inline-block ${className}`}
    />
  );
}
