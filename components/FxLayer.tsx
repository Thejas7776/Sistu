'use client';

import { useEffect, useRef } from 'react';
import { ripple } from '@/lib/feedback';

export default function FxLayer({ onSwipeTab }: { onSwipeTab: (direction: 1 | -1) => void }) {
  const callback = useRef(onSwipeTab);
  useEffect(() => { callback.current = onSwipeTab; });

  useEffect(() => {
    let touch: { x: number; y: number; t: number } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest('button, a, summary, [role="button"]')) ripple(e.clientX, e.clientY);
    };
    const onTouchStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.touches.length !== 1 || target?.closest('[data-noswipe], input, select, textarea, svg, .rescue-dialog')) { touch = null; return; }
      touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!touch) return;
      const dx = e.changedTouches[0].clientX - touch.x;
      const dy = e.changedTouches[0].clientY - touch.y;
      const fast = Date.now() - touch.t < 700;
      touch = null;
      if (fast && Math.abs(dx) > 90 && Math.abs(dy) < 50) callback.current(dx < 0 ? 1 : -1);
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  return null;
}