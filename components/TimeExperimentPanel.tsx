'use client';

import { useState } from 'react';
import type { Block, Log, TimeExperiment } from '@/lib/types';
import { experimentDayIndex, experimentResults } from '@/lib/timeExperiment';
import { fmt } from '@/lib/engine';

function alternateTime(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  const next = (hours * 60 + minutes + 8 * 60) % (24 * 60);
  return `${String(Math.floor(next / 60)).padStart(2, '0')}:${String(next % 60).padStart(2, '0')}`;
}

export default function TimeExperimentPanel({ blocks, log, now, experiment, onStart, onUseTime, onStop }: {
  blocks: Block[];
  log: Log;
  now: Date;
  experiment: TimeExperiment | null;
  onStart: (blockId: string, timeA: string, timeB: string) => void;
  onUseTime: (blockId: string, time: string) => void;
  onStop: () => void;
}) {
  const eligible = blocks.filter((block) => !block.critical && !/meds?|medicine|medication|tablet|pill|dose|prescription|insulin/i.test(block.title));
  const [open, setOpen] = useState(false);
  const [blockId, setBlockId] = useState(eligible[0]?.id ?? '');
  const selected = eligible.find((block) => block.id === blockId) ?? eligible[0];
  const [timeA, setTimeA] = useState(selected?.time ?? '07:00');
  const [timeB, setTimeB] = useState(alternateTime(selected?.time ?? '07:00'));

  if (experiment) {
    const dayIndex = experimentDayIndex(experiment.startDate, now);
    const isComplete = dayIndex >= 14;
    const progress = Math.min(100, Math.max(0, Math.round((Math.min(dayIndex + 1, 14) / 14) * 100)));
    const todayTime = dayIndex >= 0 && dayIndex < 14 ? (dayIndex % 2 === 0 ? experiment.timeA : experiment.timeB) : experiment.timeA;
    const result = isComplete ? experimentResults(experiment, log) : null;
    const winner = result ? (result.doneA > result.doneB ? experiment.timeA : result.doneB > result.doneA ? experiment.timeB : null) : null;
    const title = blocks.find((block) => block.id === experiment.blockId)?.title ?? 'This task';

    if (result) return <section className="time-experiment experiment-result">
      <div className="experiment-heading"><div><span className="eyebrow">YOUR 14-DAY TIME TEST</span><h2>Here’s what worked</h2></div><button className="experiment-close" aria-label="Dismiss time test results" onClick={onStop}>×</button></div>
      <p className="experiment-result-title">{title}</p>
      <div className="experiment-comparison"><div><span>{fmt(experiment.timeA)}</span><b>{result.doneA}/7</b><small>days completed</small></div><div><span>{fmt(experiment.timeB)}</span><b>{result.doneB}/7</b><small>days completed</small></div></div>
      <p className="experiment-summary">{winner ? `You completed this task more often at ${fmt(winner)}.` : 'Both times worked equally well. Choose the one you prefer.'}</p>
      <div className="experiment-actions">{winner && <button className="button-primary" onClick={() => onUseTime(experiment.blockId, winner)}>Use {fmt(winner)} every day</button>}<button className="button-secondary" onClick={onStop}>{winner ? 'Keep current time' : 'Done'}</button></div>
    </section>;

    return <section className="time-experiment">
      <div className="experiment-heading"><div><span className="eyebrow">FIND YOUR BEST TIME</span><h2>Time test in progress</h2></div><span className="experiment-day">Day {Math.min(Math.max(dayIndex + 1, 1), 14)} of 14</span></div>
      <p className="experiment-result-title">{title}</p>
      <p className="experiment-description">Today you’re trying it at <b>{fmt(todayTime)}</b>. Mark it done as usual; unmarked days count as not completed.</p>
      <div className="experiment-progress"><span style={{ width: `${progress}%` }} /></div>
      <button className="experiment-text-button" onClick={onStop}>Stop the test</button>
    </section>;
  }

  return <section className="time-experiment">
    <div className="experiment-heading"><div><span className="eyebrow">A SMALL PERSONAL EXPERIMENT</span><h2>Find your best time</h2></div><span className="experiment-spark" aria-hidden="true">↗</span></div>
    <p className="experiment-description">Try one habit at two different times. After 14 days, see which time you completed it more often.</p>
    {!eligible.length ? <p className="experiment-empty">Add a daily task first to try this.</p> : open ? <form className="experiment-form" onSubmit={(event) => { event.preventDefault(); if (selected && timeA !== timeB) { onStart(selected.id, timeA, timeB); setOpen(false); } }}>
      <label>Choose a task<select value={selected?.id ?? ''} onChange={(event) => { const next = eligible.find((block) => block.id === event.target.value); setBlockId(event.target.value); if (next) { setTimeA(next.time); setTimeB(alternateTime(next.time)); } }}>{eligible.map((block) => <option key={block.id} value={block.id}>{block.title}</option>)}</select></label>
      <div className="experiment-time-row"><label>Try time A<input type="time" value={timeA} onChange={(event) => setTimeA(event.target.value)} /></label><span>then</span><label>Try time B<input type="time" value={timeB} onChange={(event) => setTimeB(event.target.value)} /></label></div>
      <p className="experiment-note">Sistu alternates the times daily. Your normal schedule returns after the test.</p>
      <div className="experiment-actions"><button className="button-secondary" type="button" onClick={() => setOpen(false)}>Cancel</button><button className="button-primary" type="submit" disabled={!selected || timeA === timeB}>Start 14-day test</button></div>
    </form> : <button className="experiment-open-button" onClick={() => { if (selected) { setBlockId(selected.id); setTimeA(selected.time); setTimeB(alternateTime(selected.time)); } setOpen(true); }}>Set up a time test</button>}
  </section>;
}
