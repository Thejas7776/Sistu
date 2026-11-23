import { describe, it, expect } from 'vitest';
import { streak, dateKey, daysAgo } from './engine';
import type { Block, Log } from './types';

const blocks: Block[] = [
  { id: 'a', time: '06:00', title: 'Yoga', kind: 'health' },
  { id: 'b', time: '10:00', title: 'Work', kind: 'work' },
];

describe('streak', () => {
  it('counts consecutive kept days', () => {
    const log: Log = {};
    for (let i = 0; i < 3; i++) log[dateKey(daysAgo(i))] = { a: 'done' };
    expect(streak(blocks, log, daysAgo(10).getTime())).toBe(3);
  });
  it('stops at a missed day', () => {
    const log: Log = {
      [dateKey(daysAgo(0))]: { a: 'done' },
      [dateKey(daysAgo(1))]: {},
      [dateKey(daysAgo(2))]: { a: 'done' },
    };
    expect(streak(blocks, log, daysAgo(10).getTime())).toBe(1);
  });
});