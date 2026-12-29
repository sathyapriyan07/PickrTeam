import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent, type ReactNode, type CSSProperties } from 'react';
import { animate, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import './FlipCard.css';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const snap = (degrees: number) => Math.round(degrees / 180) * 180;
const isBack = (degrees: number) => Math.abs(Math.round(degrees / 180)) % 2 === 1;

interface FlipCardProps {
  front: ReactNode;
  back: ReactNode;
  axis?: 'x' | 'y';
  width?: number | string;
  height?: number | string;
  radius?: number;
  background?: string;
  color?: string;
  className?: string;
  ariaLabel?: string;
}

export function FlipCard({
  front,
  back,
  axis = 'y',
  width = '100%',
  height = 360,
  radius = 18,
  background = '#1c1c1e',
  color = '#f5f5f5',
  className = '',
  ariaLabel = 'Flip player card',
}: FlipCardProps) {
  const reduce = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const [dragging, setDragging] = useState(false);
  const grip = useRef<{ id: number; x: number; y: number; base: number; moved: boolean } | null>(null);
  const spin = useRef<ReturnType<typeof animate> | null>(null);
  const target = useRef(0);
  const turn = useMotionValue(0);
  const tiltX = useSpring(0, { stiffness: 240, damping: 24, mass: 0.6 });
  const tiltY = useSpring(0, { stiffness: 240, damping: 24, mass: 0.6 });
  const lift = useSpring(1, { stiffness: 320, damping: 26 });
  const sheen = useSpring(0, { stiffness: 320, damping: 26 });
  const gx = useSpring(50, { stiffness: 240, damping: 24, mass: 0.6 });
  const gy = useSpring(50, { stiffness: 240, damping: 24, mass: 0.6 });
  const sumX = useTransform([turn, tiltX], ([t, x]) => Number(t) + Number(x));
  const sumY = useTransform([turn, tiltY], ([t, y]) => Number(t) + Number(y));
  const turnY = useMotionTemplate`perspective(1100px) scale(${lift}) rotateX(${tiltX}deg) rotateY(${sumY}deg)`;
  const turnX = useMotionTemplate`perspective(1100px) scale(${lift}) rotateY(${tiltY}deg) rotateX(${sumX}deg)`;
  const facing = useTransform(turn, (value) => Math.abs(Math.cos((value * Math.PI) / 180)));
  const spread = useTransform(facing, (value) => 0.08 + 0.92 * value);
  const shade = useTransform(facing, (value) => 0.1 + 0.9 * value * value);
  const gxPct = useMotionTemplate`${gx}%`;
  const gyPct = useMotionTemplate`${gy}%`;

  useEffect(() => () => spin.current?.stop(), []);

  const settle = (degrees: number, velocity = 0) => {
    spin.current?.stop();
    target.current = degrees;
    if (reduce) turn.jump(degrees);
    else spin.current = animate(turn, degrees, { type: 'spring', stiffness: 170, damping: 20, velocity, restDelta: 0.05 });
    setFlipped(isBack(degrees));
  };
  const flip = () => settle(isBack(target.current) ? target.current - 180 : target.current + 180);
  const rest = () => { tiltX.set(0); tiltY.set(0); sheen.set(0); lift.set(1); };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || grip.current) return;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* capture can fail after unmount */ }
    spin.current?.stop();
    grip.current = { id: event.pointerId, x: event.clientX, y: event.clientY, base: turn.get(), moved: false };
    if (!reduce) lift.set(0.985);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = grip.current;
    if (current?.id === event.pointerId) {
      const delta = axis === 'x' ? event.clientY - current.y : event.clientX - current.x;
      if (!current.moved) {
        if (Math.abs(delta) < 6 || reduce) return;
        current.moved = true;
        setDragging(true);
        tiltX.set(0); tiltY.set(0); sheen.set(0); lift.set(1.03);
      }
      const rect = event.currentTarget.getBoundingClientRect();
      const span = Math.max(1, axis === 'x' ? rect.height : rect.width);
      turn.set(current.base + (axis === 'x' ? -1 : 1) * (delta / span) * 180);
      return;
    }
    if (reduce || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const py = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    tiltX.set((0.5 - py) * 24); tiltY.set((px - 0.5) * 24);
    gx.set(px * 100); gy.set(py * 100); sheen.set(1);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const current = grip.current;
    if (!current || current.id !== event.pointerId) return;
    grip.current = null;
    try { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* capture may already be released */ }
    setDragging(false);
    const value = turn.get();
    if (!current.moved) { flip(); return; }
    settle(cancelled ? target.current : snap(value));
    if (event.pointerType === 'touch' || !event.currentTarget.matches(':hover')) rest();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) { event.preventDefault(); flip(); }
  };

  const rotorStyle = { transform: axis === 'x' ? turnX : turnY, '--fc-gx': gxPct, '--fc-gy': gyPct, '--fc-sheen': sheen } as const;

  return (
    <div
      role="button" tabIndex={0} aria-pressed={flipped} aria-label={ariaLabel}
      className={`flip-card${className ? ` ${className}` : ''}`} data-axis={axis} data-dragging={dragging ? '' : undefined}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={(event) => onPointerUp(event)} onPointerCancel={(event) => onPointerUp(event, true)}
      onLostPointerCapture={(event) => { if (grip.current) onPointerUp(event, true); }}
      onPointerEnter={(event) => { if (!reduce && event.pointerType !== 'touch') lift.set(1.03); }}
      onPointerLeave={() => { if (!grip.current) rest(); }} onKeyDown={onKeyDown} onDragStart={(event) => event.preventDefault()}
      style={{ '--fc-w': typeof width === 'number' ? `${width}px` : width, '--fc-h': typeof height === 'number' ? `${height}px` : height, '--fc-radius': `${radius}px`, '--fc-bg': background, '--fc-ink': color } as CSSProperties}
    >
      <motion.span className="flip-card__shadow" aria-hidden="true" style={axis === 'x' ? { scaleY: spread, opacity: shade } : { scaleX: spread, opacity: shade }} />
      <motion.div className="flip-card__rotor" style={reduce ? undefined : rotorStyle}>
        <div className="flip-card__face flip-card__face--front" aria-hidden={flipped} inert={flipped}>{front}<span className="flip-card__glare" aria-hidden="true" /></div>
        <div className="flip-card__face flip-card__face--back" aria-hidden={!flipped} inert={!flipped}>{back}<span className="flip-card__glare" aria-hidden="true" /></div>
      </motion.div>
    </div>
  );
}
