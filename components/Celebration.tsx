'use client';

import { useEffect, useState } from 'react';

type Cheer = { id: number; kind: 'win' | 'all' | 'streak'; title: string; sub: string };

const MILESTONES = [3, 7, 14, 30, 60, 100];
const WINS = ['Nice one!', 'Great, keep going!', 'You are on a roll!', 'One more down!'];
const COLORS = ['#16786f', '#d8f274', '#f4b942', '#ef6f6c', '#7b61ff'];

const css = `
.cele-confetti { position: fixed; inset: 0; z-index: 60; overflow: hidden; pointer-events: none; }
.cele-piece { position: absolute; top: -12px; border-radius: 2px; opacity: 0; animation: cele-fall var(--dur) ease-in var(--delay) forwards; }
@keyframes cele-fall {
  0% { transform: translateY(0) rotate(0deg); opacity: 1; }
  100% { transform: translateY(108vh) rotate(var(--rot)); opacity: .9; }
}
.cele-toast { position: fixed; left: 50%; bottom: 24px; z-index: 61; display: grid; gap: 2px; min-width: 240px; max-width: calc(100vw - 32px); padding: 14px 20px; border-radius: 16px; background: var(--purple-dark); color: #fff; text-align: center; box-shadow: 0 12px 34px #0000003a; animation: cele-pop .35s cubic-bezier(.2,1.4,.4,1) both; }
.cele-toast b { font-size: 16px; letter-spacing: -.02em; }
.cele-toast span { font-size: 13px; color: var(--mint); }
.cele-toast.cele-big { background: var(--purple); }
.cele-toast.cele-big b { font-size: 19px; }
@keyframes cele-pop {
  0% { transform: translateX(-50%) translateY(24px) scale(.85); opacity: 0; }
  100% { transform: translateX(-50%) translateY(0) scale(1); opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .cele-confetti { display: none; }
  .cele-toast { animation: none; transform: translateX(-50%); }
}
`;

export default function Celebration({ done, total, streakDays }: { done: number; total: number; streakDays: number }) {
  const [prev, setPrev] = useState({ done, streakDays });
  const [cheer, setCheer] = useState<Cheer | null>(null);

  // React the moment the numbers change (no cheer on first load).
  if (prev.done !== done || prev.streakDays !== streakDays) {
    setPrev({ done, streakDays });
    const id = (cheer?.id ?? 0) + 1;
    const allDone = total > 0 && done === total && done > prev.done;
    const milestone = streakDays > prev.streakDays && MILESTONES.includes(streakDays);

    if (allDone) {
      setCheer({ id, kind: 'all', title: 'Day complete! 🎉', sub: milestone ? `${streakDays}-day streak 🔥` : 'Every task done. Enjoy your evening.' });
    } else if (milestone) {
      setCheer({ id, kind: 'streak', title: `${streakDays}-day streak! 🔥`, sub: 'Small steps are adding up.' });
    } else if (done > prev.done) {
      setCheer({ id, kind: 'win', title: WINS[done % WINS.length], sub: `${done} of ${total} done` });
    } else if (done < prev.done) {
      setCheer(null);
    }
  }

  useEffect(() => {
    if (!cheer) return;
    if (cheer.kind !== 'win') {
      try { navigator.vibrate?.(60); } catch { /* not supported */ }
    }
    const timer = setTimeout(() => setCheer(null), cheer.kind === 'win' ? 2600 : 4800);
    return () => clearTimeout(timer);
  }, [cheer]);

  if (!cheer) return null;
  const big = cheer.kind !== 'win';

  return (
    <>
      <style>{css}</style>
      {big && (
        <div className="cele-confetti" aria-hidden="true" key={`c-${cheer.id}`}>
          {Array.from({ length: 40 }, (_, i) => (
            <span
              key={i}
              className="cele-piece"
              style={{
                left: `${(i * 53 + 7) % 100}%`,
                width: 6 + (i % 3) * 3,
                height: 10 + (i % 4) * 3,
                background: COLORS[i % COLORS.length],
                ['--delay' as string]: `${(i % 9) * 0.06}s`,
                ['--dur' as string]: `${1.8 + (i % 5) * 0.25}s`,
                ['--rot' as string]: `${(i * 47) % 360 + 360}deg`,
              }}
            />
          ))}
        </div>
      )}
      <div className={`cele-toast ${big ? 'cele-big' : ''}`} role="status" aria-live="polite" key={`t-${cheer.id}`}>
        <b>{cheer.title}</b>
        <span>{cheer.sub}</span>
      </div>
    </>
  );
}