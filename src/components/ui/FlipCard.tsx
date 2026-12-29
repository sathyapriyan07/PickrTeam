import { useState, type ReactNode } from 'react';
import './FlipCard.css';

interface FlipCardProps {
  front: ReactNode;
  back: ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function FlipCard({
  front,
  back,
  className = '',
  ariaLabel = 'Flip card',
}: FlipCardProps) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-pressed={flipped}
      className={`flip-card ${className}`}
      onClick={() => setFlipped((value) => !value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setFlipped((value) => !value);
        }
      }}
    >
      <span className={`flip-card__rotor ${flipped ? 'flip-card__rotor--back' : ''}`}>
        <span className="flip-card__face flip-card__face--front">{front}</span>
        <span className="flip-card__face flip-card__face--back">{back}</span>
      </span>
    </div>
  );
}
