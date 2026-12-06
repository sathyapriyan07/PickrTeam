import { ROLE_META } from '../lib/constants';
import type { PlayerRole } from '../types/database';

interface RoleBadgeProps {
  role: PlayerRole;
  size?: 'sm' | 'md';
}

export function RoleBadge({ role, size = 'md' }: RoleBadgeProps) {
  const meta = ROLE_META[role];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-semibold tracking-wide whitespace-nowrap shrink-0 ${
        size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{ backgroundColor: meta.bg, color: meta.text }}
      title={meta.fullName}
    >
      <span
        className={`rounded-full shrink-0 ${size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2'}`}
        style={{ backgroundColor: meta.dot }}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}
