'use client';

import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { vibrate } from '@/lib/feedback';

const THRESHOLD = 90;

export default function SwipeCard({
  children, onSwipeRight, onSwipeLeft, rightLabel = '✓ Done', leftLabel = 'Skip', disabled = false, radius = 20,
}: {
  children: ReactNode;
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  rightLabel?: string;
  leftLabel?: string;
  disabled?: boolean;
  radius?: number;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const active = useRef(false);
  const crossed = useRef(false);

  function down(e: PointerEvent<HTMLDivElement>) {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('input, select, textarea')) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    active.current = false;
    crossed.current = false;
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!active.current) {
      if (Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.5) {
        active.current = true;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (Math.abs(my) > 12) {
        start.current = null;
        return;
      } else {
        return;
      }
    }
    setDx(mx);
    const past = Math.abs(mx) >= THRESHOLD;
    if (past && !crossed.current) vibrate(8);
    crossed.current = past;
  }

  function end(e: PointerEvent<HTMLDivElement>) {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    start.current = null;
    if (!active.current) return;
    active.current = false;
    setDragging(false);
    const final = dx;
    setDx(0);
    if (final >= THRESHOLD) onSwipeRight?.();
    else if (final <= -THRESHOLD) onSwipeLeft?.();
  }

  function cancel() {
    start.current = null;
    active.current = false;
    setDragging(false);
    setDx(0);
  }

  return (
    <div
      className={`swipe-wrap ${dragging ? 'dragging' : ''}`}
      data-noswipe
      style={{ borderRadius: radius }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={cancel}
    >
      <div className="swipe-bg swipe-right" style={{ opacity: Math.min(Math.max(dx, 0) / THRESHOLD, 1) }}>{rightLabel}</div>
      <div className="swipe-bg swipe-left" style={{ opacity: Math.min(Math.max(-dx, 0) / THRESHOLD, 1) }}>{leftLabel}</div>
      <div
        className="swipe-front"
        style={{
          transform: `translateX(${dx}px) rotate(${dx / 45}deg)`,
          transition: dragging ? 'none' : 'transform .3s cubic-bezier(.2,.8,.2,1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}