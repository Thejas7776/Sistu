import type { Block, Log } from './types';

export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export const fmt = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

export const daysAgo = (n: number, from = new Date()) => {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
};

export function stats(blocks: Block[], log: Log, day = new Date()) {
  const l = log[dateKey(day)] ?? {};
  return {
    done: blocks.filter((b) => l[b.id] === 'done').length,
    skipped: blocks.filter((b) => l[b.id] === 'skip').length,
    total: blocks.length,
  };
}

// A day "counts" when at least half of it is done.
export function isKeptDay(blocks: Block[], log: Log, day: Date) {
  const s = stats(blocks, log, day);
  return s.total > 0 && s.done >= Math.ceil(s.total / 2);
}

export function streak(blocks: Block[], log: Log, startTs: number, today = new Date()) {
  let n = 0;
  let i = isKeptDay(blocks, log, daysAgo(0, today)) ? 0 : 1;
  for (; i < 400; i++) {
    const d = daysAgo(i, today);
    if (d.getTime() < startTs) break;
    if (isKeptDay(blocks, log, d)) n++;
    else break;
  }
  return n;
}

// 0 to 1. Recent misses weigh more. This is the hook for a real ML model later.
export function missRisk(block: Block, log: Log, startTs: number, today = new Date()) {
  let total = 0;
  let missed = 0;
  for (let i = 1; i <= 7; i++) {
    const d = daysAgo(i, today);
    if (d.getTime() < startTs) continue;
    const w = 8 - i;
    total += w;
    if (log[dateKey(d)]?.[block.id] !== 'done') missed += w;
  }
  return total ? missed / total : 0;
}

// Never miss twice: offer the small version if yesterday was missed.
export function shouldUseTiny(block: Block, log: Log, startTs: number, today = new Date()) {
  const y = daysAgo(1, today);
  if (y.getTime() < startTs) return false;
  return log[dateKey(y)]?.[block.id] !== 'done';
}

export function nowAndNext(
  blocks: Block[],
  log: Log,
  later: Record<string, number>,
  now = new Date()
) {
  const nm = now.getHours() * 60 + now.getMinutes();
  const today = log[dateKey(now)] ?? {};
  const sorted = [...blocks].sort((a, b) => toMin(a.time) - toMin(b.time));
  let pending: Block | undefined;
  let upcoming: Block | undefined;
  for (const b of sorted) {
    if (today[b.id]) continue;
    const at = later[b.id] ?? toMin(b.time);
    if (at <= nm) pending ??= b;
    else upcoming ??= b;
  }
  return { pending, upcoming };
}