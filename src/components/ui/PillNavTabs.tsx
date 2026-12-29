import type { MouseEvent, ReactNode } from 'react';
import { useTheme } from '../../context/ThemeContext';
import PillNav from './PillNav.jsx';

export interface PillNavTabItem {
  key: string;
  label: string;
  icon?: ReactNode;
}

export function PillNavTabs({
  items,
  selectedKey,
  onSelectionChange,
  ariaLabel,
  className,
  collapse = 'auto',
  size = 'sm',
  surface = 'glass',
}: {
  items: PillNavTabItem[];
  selectedKey: string;
  onSelectionChange: (key: string) => void;
  ariaLabel: string;
  className?: string;
  collapse?: 'auto' | 'always' | 'never';
  size?: 'sm' | 'md' | 'lg';
  surface?: 'glass' | 'solid' | 'none';
}) {
  const { isDark } = useTheme();
  const navItems = items.map((item) => ({
    label: item.label,
    href: `#${encodeURIComponent(item.key)}`,
    icon: item.icon,
  }));

  return (
    <PillNav
      logo={undefined}
      items={navItems}
      activeHref={`#${encodeURIComponent(selectedKey)}`}
      onItemClick={(item: { href: string }, _index: number, event: MouseEvent) => {
        event.preventDefault();
        const selected = items.find((candidate) => `#${encodeURIComponent(candidate.key)}` === item.href);
        if (selected) onSelectionChange(selected.key);
      }}
      theme={isDark ? 'dark' : 'light'}
      layout="joined"
      size={size}
      surface={surface}
      intro={false}
      collapse={collapse}
      ariaLabel={ariaLabel}
      className={className}
      barColor={undefined}
      highlightColor={undefined}
      highlightTextColor={undefined}
      textColor={undefined}
      onMenuToggle={undefined}
      style={undefined}
    />
  );
}
