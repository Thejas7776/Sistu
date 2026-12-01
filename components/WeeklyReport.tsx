'use client';

import { useMemo, useState } from 'react';
import type { BillReminder, Block, Log, SkipReason, SkipReasonLog, SpendingEntry } from '@/lib/types';
import { dateKey, daysAgo, fmt, streak } from '@/lib/engine';

type Mark = 'done' | 'skip' | 'miss' | 'pending' | 'na';

type DayInfo = {
  date: Date;
  key: string;
  tracked: boolean;
  isToday: boolean;
  done: number;
  skipped: number;
  total: number;
  pct: number;
  marks: Record<string, Mark>;
};

const C = 180;
const R = 118;
const SEG = 360 / 7;
const GAP = 9;

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

const REASON_LABEL: Record<SkipReason, string> = {
  too_early: 'Too early',
  busy: 'Busy',
  low_energy: 'Low energy',
  forgot: 'Forgot',
};

const REASON_ADVICE: Record<SkipReason, string> = {
  too_early: 'Try comparing two time slots before changing your routine.',
  busy: 'A different time may fit your day better. You can test two slots.',
  low_energy: 'When this task comes up, try its smaller version to get started.',
  forgot: 'Keep this task at a time you already check your phone.',
};

const MARK_TEXT: Record<Mark, string> = {
  done: 'Done',
  skip: 'Skipped',
  miss: 'Missed',
  pending: 'Still to do',
  na: 'Before you started',
};

function polar(deg: number, r: number): [number, number] {
  const angle = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(angle), C + r * Math.sin(angle)];
}

function arc(from: number, to: number, r: number) {
  const [x1, y1] = polar(from, r);
  const [x2, y2] = polar(to, r);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const css = `
.wk { display: grid; gap: 20px; padding-bottom: 12px; }
.wk-rise { animation: wk-rise .6s cubic-bezier(.2, .8, .2, 1) both; }
@keyframes wk-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }

.wk-hero { position: relative; display: grid; grid-template-columns: 1.05fr .95fr; align-items: center; gap: 18px; overflow: hidden; padding: 32px; border-radius: 28px; color: #fff; background: radial-gradient(circle at 85% 15%, #2a7d73 0%, transparent 55%), linear-gradient(135deg, #0f3b3d 0%, #17494a 55%, #11302f 100%); box-shadow: 0 24px 60px #17343b40; }
.wk-kicker { display: inline-flex; align-items: center; gap: 8px; color: #d8f274; font-size: 11px; font-weight: 800; letter-spacing: .14em; }
.wk-kicker i { width: 8px; height: 8px; border-radius: 50%; background: #d8f274; animation: wk-blink 1.6s ease-in-out infinite; }
@keyframes wk-blink { 50% { opacity: .25; transform: scale(.7); } }
.wk-hero h1 { margin: 12px 0 10px; font-size: clamp(28px, 4.6vw, 44px); line-height: 1.04; letter-spacing: -.045em; }
.wk-note { margin: 0; max-width: 440px; padding: 10px 14px; border-radius: 14px; background: #ffffff14; color: #ffffffd9; font-size: 14px; line-height: 1.45; }
.wk-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; max-width: 460px; margin-top: 18px; }
.wk-stat { display: grid; gap: 3px; padding: 12px; border: 1px solid #ffffff1f; border-radius: 16px; background: #ffffff0d; }
.wk-stat small { color: #ffffffa6; font-size: 10px; font-weight: 800; letter-spacing: .08em; }
.wk-stat b { font-size: 17px; font-variant-numeric: tabular-nums; }
.wk-open { margin-top: 16px; padding: 9px 16px; border: 1px solid #ffffff33; border-radius: 99px; background: #ffffff10; color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; }
.wk-open:hover { background: #ffffff22; }

.wk-ring { position: relative; width: min(100%, 340px); margin: 0 auto; aspect-ratio: 1; }
.wk-ring svg { display: block; width: 100%; height: 100%; overflow: visible; }
.wk-seg-track { fill: none; stroke: #ffffff1f; stroke-width: 16; stroke-linecap: round; }
.wk-seg-fill { fill: none; stroke: #d8f274; stroke-width: 16; stroke-linecap: round; transition: stroke-width .2s ease; animation: wk-draw .9s cubic-bezier(.2, .8, .2, 1) both; }
.wk-seg-fill.sel { stroke-width: 22; }
.wk-seg-hit { fill: none; stroke: transparent; stroke-width: 40; cursor: pointer; }
@keyframes wk-draw { from { opacity: 0; } to { opacity: 1; } }
.wk-day-label { fill: #ffffffb3; font-size: 12px; font-weight: 800; pointer-events: none; }
.wk-day-label.today { fill: #d8f274; }
.wk-center { position: absolute; inset: 0; display: grid; place-content: center; gap: 3px; padding: 0 64px; text-align: center; pointer-events: none; }
.wk-center small { color: #d8f274; font-size: 11px; font-weight: 800; letter-spacing: .12em; }
.wk-center b { font-size: clamp(40px, 9vw, 58px); line-height: 1; letter-spacing: -.05em; font-variant-numeric: tabular-nums; }
.wk-center span { color: #ffffffb3; font-size: 12px; }

.wk-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.wk-day { display: grid; justify-items: center; gap: 6px; padding: 10px 4px; border: 1.5px solid #dce6e2; border-radius: 16px; background: #fff; color: #17343b; cursor: pointer; transition: transform .15s ease, border-color .15s ease, background .15s ease; }
.wk-day:hover { transform: translateY(-2px); }
.wk-day.on { border-color: #0f5c55; background: #0f5c55; color: #fff; transform: translateY(-2px); }
.wk-day small { font-size: 11px; font-weight: 800; opacity: .75; }
.wk-day b { font-size: 15px; font-variant-numeric: tabular-nums; }
.wk-day-bar { width: 70%; height: 6px; overflow: hidden; border-radius: 99px; background: #dce6e2; }
.wk-day.on .wk-day-bar { background: #ffffff33; }
.wk-day-bar span { display: block; height: 100%; border-radius: 99px; background: #16786f; }
.wk-day.on .wk-day-bar span { background: #d8f274; }

.wk-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.wk-col { display: grid; gap: 20px; }
.wk-card { display: grid; gap: 14px; padding: 22px; border: 1px solid #dce6e2; border-radius: 24px; background: #fff; box-shadow: 0 10px 30px #17343b12; }
.wk-head h2 { margin: 0; color: #17343b; font-size: 20px; letter-spacing: -.03em; }
.wk-head p { margin: 3px 0 0; color: #666b80; font-size: 12px; }

.wk-list { display: grid; gap: 8px; }
.wk-item { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 14px; background: #f6faf8; }
.wk-item time { min-width: 62px; color: #0f5c55; font-size: 12px; font-weight: 800; font-variant-numeric: tabular-nums; }
.wk-item b { overflow: hidden; color: #17343b; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.wk-chip { padding: 4px 10px; border-radius: 99px; font-size: 11px; font-weight: 800; }
.wk-chip.done { background: #dff3e6; color: #0f5c55; }
.wk-chip.skip { background: #eceff1; color: #5b676d; }
.wk-chip.miss { background: #fff0d6; color: #a86a00; }
.wk-chip.pending { background: #e6f0ff; color: #2f5fb3; }
.wk-chip.na { background: #f3f7f4; color: #8a94a0; }

.wk-habit { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px solid #edf2ef; }
.wk-habit:last-child { border-bottom: 0; }
.wk-habit b { overflow: hidden; color: #17343b; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.wk-dots { display: flex; gap: 5px; }
.wk-dot { width: 14px; height: 14px; border-radius: 50%; background: #e4ebe8; }
.wk-dot.done { background: #16786f; }
.wk-dot.skip { background: #aab5ba; }
.wk-dot.miss { background: #f0b45a; }
.wk-dot.pending { border: 2px solid #16786f; background: #fff; }
.wk-count { min-width: 30px; color: #666b80; font-size: 12px; font-weight: 800; text-align: right; font-variant-numeric: tabular-nums; }
.wk-legend { display: flex; flex-wrap: wrap; gap: 12px; color: #666b80; font-size: 11px; }
.wk-legend span { display: inline-flex; align-items: center; gap: 5px; }

.wk-insights { display: grid; gap: 10px; }
.wk-insight { display: grid; gap: 3px; padding: 14px; border-radius: 16px; background: #f6faf8; }
.wk-insight small { color: #0f5c55; font-size: 10px; font-weight: 800; letter-spacing: .1em; }
.wk-insight b { color: #17343b; font-size: 15px; }
.wk-insight span { color: #666b80; font-size: 13px; line-height: 1.4; }
.wk-block { padding: 16px; border-radius: 18px; background: #fff7e6; }
.wk-block small { color: #a86a00; }

.wk-money { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.wk-money div { display: grid; gap: 3px; padding: 14px; border-radius: 16px; background: #f6faf8; }
.wk-money small { color: #666b80; font-size: 10px; font-weight: 800; letter-spacing: .08em; }
.wk-money b { color: #17343b; font-size: 20px; font-variant-numeric: tabular-nums; }
.wk-link { justify-self: start; padding: 0; border: 0; background: transparent; color: #0f5c55; font-size: 13px; font-weight: 800; text-decoration: underline; cursor: pointer; }
.wk-empty { padding: 18px; border: 1.5px dashed #c3d0cb; border-radius: 16px; color: #666b80; font-size: 13px; text-align: center; }

@media (max-width: 860px) {
  .wk-hero { grid-template-columns: 1fr; padding: 24px 18px; }
  .wk-grid { grid-template-columns: 1fr; }
  .wk-card { padding: 18px 16px; }
  .wk-days { gap: 5px; }
}
@media (prefers-reduced-motion: reduce) {
  .wk-rise, .wk-seg-fill, .wk-kicker i { animation: none; }
}
`;

export default function WeeklyReport({ blocks, log, missReasons, spending, billReminders, startTs, now, onOpenDay, onOpenMoney }: {
  blocks: Block[];
  log: Log;
  missReasons: SkipReasonLog;
  spending: SpendingEntry[];
  billReminders: BillReminder[];
  startTs: number;
  now: Date;
  onOpenDay: () => void;
  onOpenMoney: () => void;
}) {
  const [selected, setSelected] = useState(6);
  const todayKey = dateKey(now);

  const { week, lastScore } = useMemo(() => {
    function build(offset: number): DayInfo[] {
      const result: DayInfo[] = [];
      for (let i = 0; i < 7; i++) {
        const date = daysAgo(offset + 6 - i, now);
        const key = dateKey(date);
        const entries = log[key] ?? {};
        const tracked = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59).getTime() >= startTs;
        const marks: Record<string, Mark> = {};
        let done = 0;
        let skipped = 0;
        for (const block of blocks) {
          const entry = entries[block.id];
          let mark: Mark;
          if (!tracked) mark = 'na';
          else if (entry === 'done') mark = 'done';
          else if (entry === 'skip') mark = 'skip';
          else mark = key === todayKey ? 'pending' : 'miss';
          marks[block.id] = mark;
          if (mark === 'done') done += 1;
          if (mark === 'skip') skipped += 1;
        }
        const total = tracked ? blocks.length : 0;
        result.push({ date, key, tracked, isToday: key === todayKey, done, skipped, total, pct: total ? done / total : 0, marks });
      }
      return result;
    }
    function score(days: DayInfo[]) {
      let done = 0;
      let total = 0;
      for (const day of days) { done += day.done; total += day.total; }
      return total ? Math.round((done / total) * 100) : null;
    }
    const thisWeek = build(0);
    return { week: thisWeek, lastScore: score(build(7)), thisScore: score(thisWeek) };
  }, [blocks, log, startTs, now, todayKey]);

  const totalDone = week.reduce((sum, day) => sum + day.done, 0);
  const totalPlanned = week.reduce((sum, day) => sum + day.total, 0);
  const score = totalPlanned ? Math.round((totalDone / totalPlanned) * 100) : 0;
  const hasData = totalPlanned > 0;
  const streakDays = streak(blocks, log, startTs, now);

  const trackedDays = week.filter((day) => day.tracked);
  const bestDay = trackedDays.reduce<DayInfo | null>((best, day) => (day.done > 0 && (!best || day.pct > best.pct) ? day : best), null);
  const pastDays = trackedDays.filter((day) => !day.isToday && day.total > 0);
  const toughDay = pastDays.reduce<DayInfo | null>((worst, day) => (!worst || day.pct < worst.pct ? day : worst), null);
  const showTough = toughDay && bestDay && toughDay.key !== bestDay.key && toughDay.pct < 1;

  const habits = blocks.map((block) => {
    let doneCount = 0;
    let trackedCount = 0;
    let slipCount = 0;
    for (const day of week) {
      const mark = day.marks[block.id];
      if (mark !== 'na') trackedCount += 1;
      if (mark === 'done') doneCount += 1;
      if (mark === 'skip' || mark === 'miss') slipCount += 1;
    }
    return { block, doneCount, trackedCount, slipCount };
  }).sort((a, b) => a.block.time.localeCompare(b.block.time));

  const reliable = habits.filter((item) => item.doneCount > 0).sort((a, b) => b.doneCount - a.doneCount)[0];
  const needsCare = habits.filter((item) => item.slipCount > 0).sort((a, b) => b.slipCount - a.slipCount)[0];

  const reasonCounts: Record<SkipReason, number> = { too_early: 0, busy: 0, low_energy: 0, forgot: 0 };
  for (const day of week) {
    for (const reason of Object.values(missReasons[day.key] ?? {})) reasonCounts[reason] += 1;
  }
  const topReason = (Object.keys(reasonCounts) as SkipReason[]).sort((a, b) => reasonCounts[b] - reasonCounts[a])[0];
  const hasReason = reasonCounts[topReason] > 0;

  const weekKeys = new Set(week.map((day) => day.key));
  const weekSpent = spending.filter((item) => weekKeys.has(item.date)).reduce((sum, item) => sum + item.amount, 0);
  const today = iso(now);
  const nextWeek = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
  const dueSoon = billReminders.filter((bill) => bill.dueDate >= today && bill.dueDate <= nextWeek).length;

  const rangeLabel = `${week[0].date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${week[6].date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  const delta = lastScore === null ? null : score - lastScore;

  let headline = 'Your week starts here.';
  let note = 'Finish a task today and your week will start to take shape.';
  if (hasData && totalDone > 0) {
    if (score >= 80) { headline = 'Strong week. Your routine is working.'; note = 'You are showing up almost every day. Keep the same rhythm.'; }
    else if (score >= 50) { headline = 'A steady week. Keep building.'; note = 'More than half your tasks are done. One small win a day adds up.'; }
    else { headline = 'A slower week. One small win restarts it.'; note = 'Pick just one task today and finish it. That is enough.'; }
    if (delta !== null && delta !== 0) note = `${delta > 0 ? `Up ${delta}%` : `Down ${Math.abs(delta)}%`} from last week. ${note}`;
  }

  const picked = week[selected];
  const sortedBlocks = [...blocks].sort((a, b) => a.time.localeCompare(b.time));

  return (
    <section className="wk">
      <style>{css}</style>

      <div className="wk-hero wk-rise">
        <div>
          <span className="wk-kicker"><i />YOUR WEEK · {rangeLabel.toUpperCase()}</span>
          <h1>{headline}</h1>
          <p className="wk-note">{note}</p>
          <div className="wk-stats">
            <div className="wk-stat"><small>TASKS DONE</small><b>{totalDone}<span style={{ color: '#ffffffa6', fontSize: 12 }}> / {totalPlanned}</span></b></div>
            <div className="wk-stat"><small>STREAK</small><b>{streakDays} {streakDays === 1 ? 'day' : 'days'}</b></div>
            <div className="wk-stat"><small>BEST DAY</small><b>{bestDay ? bestDay.date.toLocaleDateString('en-IN', { weekday: 'short' }) : '—'}</b></div>
          </div>
          <button type="button" className="wk-open" onClick={onOpenDay}>← Back to My day</button>
        </div>

        <div className="wk-ring">
          <svg viewBox="0 0 360 360" role="group" aria-label="Your week, one segment for each day">
            {week.map((day, index) => {
              const from = index * SEG + GAP / 2;
              const to = (index + 1) * SEG - GAP / 2;
              const fillTo = from + (to - from) * day.pct;
              const [lx, ly] = polar((from + to) / 2, R + 30);
              return (
                <g key={day.key}>
                  <path className="wk-seg-track" d={arc(from, to, R)} />
                  {day.pct > 0 && <path className={`wk-seg-fill ${selected === index ? 'sel' : ''}`} d={arc(from, Math.max(fillTo, from + 0.5), R)} />}
                  <path className="wk-seg-hit" d={arc(from, to, R)} onClick={() => setSelected(index)} />
                  <text className={`wk-day-label ${day.isToday ? 'today' : ''}`} x={lx} y={ly} dy={4} textAnchor="middle">{day.date.toLocaleDateString('en-IN', { weekday: 'narrow' })}</text>
                </g>
              );
            })}
          </svg>
          <div className="wk-center">
            <small>WEEK SCORE</small>
            <b>{hasData ? `${score}%` : '—'}</b>
            <span>{delta === null ? 'First week on Śistu' : delta === 0 ? 'Same as last week' : `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}% vs last week`}</span>
          </div>
        </div>
      </div>

      <div className="wk-days wk-rise" role="group" aria-label="Choose a day">
        {week.map((day, index) => (
          <button key={day.key} type="button" aria-pressed={selected === index} className={`wk-day ${selected === index ? 'on' : ''}`} onClick={() => setSelected(index)}>
            <small>{day.isToday ? 'Today' : day.date.toLocaleDateString('en-IN', { weekday: 'short' })}</small>
            <b>{day.tracked ? `${day.done}/${day.total}` : '–'}</b>
            <div className="wk-day-bar"><span style={{ width: `${Math.round(day.pct * 100)}%` }} /></div>
          </button>
        ))}
      </div>

      <div className="wk-grid">
        <div className="wk-col">
          <section className="wk-card wk-rise" aria-label="Day detail">
            <div className="wk-head">
              <h2>{picked.isToday ? 'Today' : picked.date.toLocaleDateString('en-IN', { weekday: 'long' })}</h2>
              <p>{picked.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}{picked.tracked ? ` · ${picked.done} of ${picked.total} done` : ''}</p>
            </div>
            {sortedBlocks.length ? <div className="wk-list">
              {sortedBlocks.map((block) => {
                const mark = picked.marks[block.id] ?? 'na';
                return <div className="wk-item" key={block.id}><time>{fmt(block.time)}</time><b>{block.title}</b><span className={`wk-chip ${mark}`}>{MARK_TEXT[mark]}</span></div>;
              })}
            </div> : <div className="wk-empty">No tasks in your plan yet.</div>}
          </section>

          <section className="wk-card wk-rise" aria-label="Habit grid">
            <div className="wk-head"><h2>Your habits this week</h2><p>Oldest day on the left, today on the right</p></div>
            {habits.length ? <div>
              {habits.map(({ block, doneCount, trackedCount }) => (
                <div className="wk-habit" key={block.id}>
                  <b>{block.title}</b>
                  <div className="wk-dots">{week.map((day) => <span key={day.key} className={`wk-dot ${day.marks[block.id] ?? 'na'}`} title={`${day.date.toLocaleDateString('en-IN', { weekday: 'short' })}: ${MARK_TEXT[day.marks[block.id] ?? 'na']}`} />)}</div>
                  <span className="wk-count">{doneCount}/{trackedCount}</span>
                </div>
              ))}
              <div className="wk-legend" style={{ marginTop: 10 }}>
                <span><i className="wk-dot done" /> Done</span>
                <span><i className="wk-dot skip" /> Skipped</span>
                <span><i className="wk-dot miss" /> Missed</span>
                <span><i className="wk-dot pending" /> Today</span>
              </div>
            </div> : <div className="wk-empty">Add a task and your habits will show up here.</div>}
          </section>
        </div>

        <div className="wk-col">
          <section className="wk-card wk-rise" aria-label="What to notice">
            <div className="wk-head"><h2>What to notice</h2><p>Simple patterns from your week</p></div>
            {hasData && (bestDay || reliable || needsCare) ? <div className="wk-insights">
              {bestDay && <div className="wk-insight"><small>BEST DAY</small><b>{bestDay.date.toLocaleDateString('en-IN', { weekday: 'long' })}</b><span>{bestDay.done} of {bestDay.total} tasks done. Notice what made that day easy.</span></div>}
              {showTough && toughDay && <div className="wk-insight"><small>TOUGHEST DAY</small><b>{toughDay.date.toLocaleDateString('en-IN', { weekday: 'long' })}</b><span>{toughDay.done} of {toughDay.total} done. A lighter plan on this day may help.</span></div>}
              {reliable && <div className="wk-insight"><small>MOST RELIABLE</small><b>{reliable.block.title}</b><span>Done {reliable.doneCount} of {reliable.trackedCount} days. This habit is sticking.</span></div>}
              {needsCare && needsCare.block.id !== reliable?.block.id && <div className="wk-insight"><small>NEEDS A LITTLE CARE</small><b>{needsCare.block.title}</b><span>Slipped on {needsCare.slipCount} {needsCare.slipCount === 1 ? 'day' : 'days'}. Try a smaller version or a new time.</span></div>}
            </div> : <div className="wk-empty">Finish a few tasks and your best day and habits will show up here.</div>}
          </section>

          {hasReason && <section className="wk-card wk-rise" aria-label="What got in the way">
            <div className="wk-head"><h2>What got in the way</h2><p>From your quick check-ins</p></div>
            <div className="wk-insight wk-block"><small>MOST COMMON BLOCKER</small><b>{REASON_LABEL[topReason]} · {reasonCounts[topReason]} {reasonCounts[topReason] === 1 ? 'time' : 'times'}</b><span>{REASON_ADVICE[topReason]}</span></div>
          </section>}

          <section className="wk-card wk-rise" aria-label="Money this week">
            <div className="wk-head"><h2>Money this week</h2><p>Last 7 days</p></div>
            <div className="wk-money">
              <div><small>SPENT</small><b>{money.format(weekSpent)}</b></div>
              <div><small>PAYMENTS DUE</small><b>{dueSoon}</b></div>
            </div>
            <button type="button" className="wk-link" onClick={onOpenMoney}>Open Money →</button>
          </section>
        </div>
      </div>
    </section>
  );
}