'use client';
import { useEffect, useRef } from 'react';
import type { Block } from './types';
import { toMin } from './engine';

const CATCH_UP_MIN = 5; // still ring if the minute was missed, up to 5 minutes late
let audio: AudioContext | null = null;

// Runs on the first click/tap: unlocks sound and asks for notification permission.
function unlock() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch { /* audio not supported */ }
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission();
  }
}

function beep() {
  try {
    if (!audio) return;
    if (audio.state === 'suspended') void audio.resume();
    const ctx = audio;
    [0, 0.35, 0.7].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      gain.gain.value = 0.2;
      const t = ctx.currentTime + offset;
      osc.start(t);
      osc.stop(t + 0.25);
    });
  } catch { /* ignore */ }
}

async function notify(title: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
      await reg.showNotification(title, { body: 'Tap to open Śistu', tag: 'sistu-alarm' });
      return;
    }
  } catch { /* fall back below */ }
  try { new Notification(title); } catch { /* ignore */ }
}

export function useAlarm(blocks: Block[], doneIds: Set<string>, later: Record<string, number> = {}) {
  const fired = useRef<Set<string>>(new Set());
  const latest = useRef({ blocks, doneIds, later });

  useEffect(() => {
    latest.current = { blocks, doneIds, later };
  });

  useEffect(() => {
    const events = ['pointerdown', 'keydown'] as const;
    const once = () => {
      unlock();
      events.forEach((e) => window.removeEventListener(e, once));
    };
    events.forEach((e) => window.addEventListener(e, once));

    const check = () => {
      const n = new Date();
      const nowMin = n.getHours() * 60 + n.getMinutes();
      const { blocks, doneIds, later } = latest.current;
      for (const b of blocks) {
        const at = later[b.id] ?? toMin(b.time);
        const late = nowMin - at;
        const stamp = `${n.toDateString()}-${b.id}-${at}`;
        if (late >= 0 && late <= CATCH_UP_MIN && !doneIds.has(b.id) && !fired.current.has(stamp)) {
          fired.current.add(stamp);
          beep();
          void notify(`Śistu: ${b.title}`);
        }
      }
    };

    check();
    const id = setInterval(check, 10000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
      events.forEach((e) => window.removeEventListener(e, once));
    };
  }, []);
}