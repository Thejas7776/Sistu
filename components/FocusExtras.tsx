'use client';

import type { Block, Log } from '@/lib/types';
import { dateKey, daysAgo, fmt, toMin } from '@/lib/engine';

const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;

const css = `
.fxe { display: grid; gap: 16px; margin-top: auto; padding-top: 22px; color: #fff; }
.fxe-top { display: flex; align-items: center; gap: 16px; padding: 14px; border: 1px solid #ffffff22; border-radius: 16px; background: #ffffff0f; }
.fxe-ring { position: relative; flex: none; width: 72px; height: 72px; }
.fxe-ring svg { display: block; width: 100%; height: 100%; transform: rotate(-90deg); }
.fxe-ring-bg { fill: none; stroke: #ffffff26; stroke-width: 6; }
.fxe-ring-fg { fill: none; stroke: #d8f274; stroke-width: 6; stroke-linecap: round; transition: stroke-dashoffset .6s ease; }
.fxe-ring-pulse { fill: none; stroke: #d8f274; stroke-width: 2; transform-box: fill-box; transform-origin: center; animation: fxe-pulse 2s ease-out infinite; }
@keyframes fxe-pulse { 0% { transform: scale(.85); opacity: .8; } 100% { transform: scale(1.25); opacity: 0; } }
.fxe-ring-text { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; line-height: 1.1; }
.fxe-ring-text b { font-size: 15px; font-variant-numeric: tabular-nums; }
.fxe-ring-text small { color: #ffffffaa; font-size: 9px; letter-spacing: .06em; }
.fxe-top-copy { display: grid; gap: 3px; min-width: 0; }
.fxe-top-copy b { font-size: 14px; }
.fxe-top-copy span { color: #ffffffb3; font-size: 12px; }
.fxe-label { color: #d8f274; font-size: 10px; font-weight: 800; letter-spacing: .1em; }
.fxe-list { display: grid; gap: 6px; }
.fxe-item { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 12px; background: #ffffff0d; font-size: 13px; }
.fxe-item time { flex: none; min-width: 64px; color: #d8f274; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
.fxe-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fxe-week { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.fxe-dots { display: flex; gap: 8px; }
.fxe-dot { display: grid; place-items: center; width: 26px; height: 26px; border: 1.5px solid #ffffff44; border-radius: 50%; font-size: 10px; font-weight: 800; color: #ffffffaa; }
.fxe-dot.on { border-color: #d8f274; background: #d8f274; color: #17343b; }
.fxe-dot.today { box-shadow: 0 0 0 3px #d8f27455; }
.fxe-quote { margin: 0; color: #ffffffa6; font-size: 12px; font-style: italic; }
@media (prefers-reduced-motion: reduce) { .fxe-ring-pulse { animation: none; opacity: 0; } .fxe-ring-fg { transition: none; } }
`;

const QUOTES = [
  'Small steps still move you forward.',
  'Start with two minutes. Momentum does the rest.',
  'Done is better than perfect.',
  'Show up today, and tomorrow gets easier.',
  'You do not need a perfect day, just the next task.',
  'A tiny win now beats a big plan later.',
  'Keep the streak, one task at a time.',
];

export default function FocusExtras({ tasks, log, now, currentId, currentMinute, streakDays }: {
  tasks: Block[];
  log: Log;
  now: Date;
  currentId: string;
  currentMinute: number;
  streakDays: number;
}) {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const diff = currentMinute - nowMin;
  const todayLog = log[dateKey(now)] ?? {};

  const window = 120;
  const progress = diff <= 0 ? 1 : 1 - Math.min(diff, window) / window;
  const ringLabel = diff <= 0 ? 'NOW' : diff < 60 ? `${diff}m` : `${Math.floor(diff / 60)}h${String(diff % 60).padStart(2, '0')}`;
  const headline = diff <= 0 ? 'It is time. Start small.' : diff < 15 ? 'Almost time. Get ready.' : 'You have time before this task.';
  const sub = diff <= 0 ? 'Even 2 minutes counts today.' : 'The ring fills as the task gets closer.';

  const next = tasks
    .filter((task) => task.id !== currentId && !todayLog[task.id])
    .sort((a, b) => toMin(a.time) - toMin(b.time))
    .slice(0, 3);

  const week = Array.from({ length: 7 }, (_, index) => {
    const day = daysAgo(6 - index, now);
    const entries = log[dateKey(day)] ?? {};
    const done = Object.values(entries).filter((status) => status === 'done').length;
    return { label: day.toLocaleDateString(undefined, { weekday: 'narrow' }), done: done > 0, today: index === 6 };
  });

  const quote = QUOTES[Math.floor(now.getTime() / 86400000) % QUOTES.length];

  return (
    <div className="fxe">
      <style>{css}</style>

      <div className="fxe-top">
        <div className="fxe-ring" aria-hidden="true">
          <svg viewBox="0 0 72 72">
            <circle className="fxe-ring-bg" cx="36" cy="36" r={RING_R} />
            <circle className="fxe-ring-fg" cx="36" cy="36" r={RING_R} strokeDasharray={RING_C} strokeDashoffset={RING_C * (1 - progress)} />
            <circle className="fxe-ring-pulse" cx="36" cy="36" r={RING_R + 2} />
          </svg>
          <div className="fxe-ring-text"><b>{ringLabel}</b><small>{diff <= 0 ? 'DUE' : 'TO GO'}</small></div>
        </div>
        <div className="fxe-top-copy">
          <b>{headline}</b>
          <span>{sub}</span>
        </div>
      </div>

      {next.length > 0 && <div>
        <span className="fxe-label">COMING AFTER THIS</span>
        <div className="fxe-list" style={{ marginTop: 8 }}>
          {next.map((task) => <div className="fxe-item" key={task.id}><time>{fmt(task.time)}</time><span>{task.title}</span></div>)}
        </div>
      </div>}

      <div className="fxe-week">
        <div>
          <span className="fxe-label">LAST 7 DAYS</span>
          <div className="fxe-dots" style={{ marginTop: 8 }}>
            {week.map((day, index) => <span key={index} className={`fxe-dot ${day.done ? 'on' : ''} ${day.today ? 'today' : ''}`}>{day.done ? '✓' : day.label}</span>)}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className="fxe-label">STREAK</span>
          <div style={{ marginTop: 6, fontSize: 22, fontWeight: 800 }}>{streakDays}<small style={{ marginLeft: 4, fontSize: 11, color: '#ffffffaa' }}>days</small></div>
        </div>
      </div>

      <p className="fxe-quote">“{quote}”</p>
    </div>
  );
}