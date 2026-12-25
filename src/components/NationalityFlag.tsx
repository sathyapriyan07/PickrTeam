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
  xs: 'h-2.5 w-auto',
  sm: 'h-3 w-auto',
  md: 'h-3.5 w-auto',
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
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(resolvedUrl)}
      className={`${SIZE_CLASSES[size]} object-contain shrink-0 inline-block ${className}`}
    />
  );
}
