import { useRef, useState, type ReactNode } from 'react';

const TAP_SLOP_PX = 10;
const TURN_PX = 48;

/** 左右になぞると前後へめくる。canTurn が false の向きには、少しだけ動いて戻る。 */
export function Swipe({
  canTurn,
  onTurn,
  children,
}: {
  canTurn: (step: 1 | -1) => boolean;
  onTurn: (step: 1 | -1) => void;
  children: ReactNode;
}) {
  const start = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  const stepOf = (dx: number) => (dx < 0 ? 1 : -1);

  return (
    <div
      className="swipe"
      style={offset === 0 ? undefined : { transform: `translateX(${offset}px)`, transition: 'none' }}
      onPointerDown={(event) => {
        if (event.isPrimary) start.current = event.clientX;
      }}
      onPointerMove={(event) => {
        if (start.current === null) return;
        const dx = event.clientX - start.current;
        if (offset === 0 && Math.abs(dx) < TAP_SLOP_PX) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setOffset(canTurn(stepOf(dx)) ? dx : dx / 5);
      }}
      onPointerUp={(event) => {
        if (start.current === null) return;
        const dx = event.clientX - start.current;
        start.current = null;
        setOffset(0);
        if (Math.abs(dx) >= TURN_PX && canTurn(stepOf(dx))) onTurn(stepOf(dx));
      }}
      onPointerCancel={() => {
        start.current = null;
        setOffset(0);
      }}
    >
      {children}
    </div>
  );
}
