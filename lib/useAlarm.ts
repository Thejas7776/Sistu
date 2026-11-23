'use client';
import { useEffect, useRef } from 'react';
import type { Block } from './types';
import { toMin } from './engine';

export function useAlarm(blocks: Block[], doneIds: Set<string>, later: Record<string, number> = {}) {
  const fired = useRef('');
  useEffect(() => {
    const id = setInterval(() => {
      const n = new Date();
      const nm = n.getHours() * 60 + n.getMinutes();
      for (const b of blocks) {
        const at = later[b.id] ?? toMin(b.time);
        const stamp = `${n.toDateString()}-${b.id}-${at}`;
        if (at === nm && !doneIds.has(b.id) && fired.current !== stamp) {
          fired.current = stamp;
          try {
            const ctx = new AudioContext();
            const o = ctx.createOscillator();
            o.connect(ctx.destination);
            o.frequency.value = 880;
            o.start();
            o.stop(ctx.currentTime + 0.5);
          } catch {}
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(`Śistu: ${b.title}`);
          }
        }
      }
    }, 15000);
    return () => clearInterval(id);
  }, [blocks, doneIds, later]);
}
