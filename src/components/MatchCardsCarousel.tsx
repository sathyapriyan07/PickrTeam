import type { ComponentType, ReactNode } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { CricketMatch } from '../types/database';
import Carousel from './ui/MatchCarousel.jsx';

interface CarouselProps {
  items: ReactNode[];
  baseWidth: number;
  aspectRatio: number;
  peek: number;
  gap: number;
  frame: boolean;
  effect: string;
  indicator: string;
  arrows: boolean;
  draggable: boolean;
  theme: 'light' | 'dark';
  ariaLabel: string;
  className?: string;
}

const MatchCarousel = Carousel as unknown as ComponentType<CarouselProps>;

export function MatchCardsCarousel({
  matches,
  renderMatch,
  ariaLabel,
}: {
  matches: CricketMatch[];
  renderMatch: (match: CricketMatch) => ReactNode;
  ariaLabel: string;
}) {
  const { isDark } = useTheme();

  return (
    <MatchCarousel
      items={matches.map(renderMatch)}
      baseWidth={460}
      aspectRatio={2.25}
      peek={26}
      gap={16}
      frame={false}
      effect="slide"
      indicator="bars"
      arrows
      draggable
      theme={isDark ? 'dark' : 'light'}
      ariaLabel={ariaLabel}
      className="w-full"
    />
  );
}
