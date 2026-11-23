'use client';

import { useEffect, useState } from 'react';

const sprintLength = 10 * 60;

export default function FocusSprint({ task }: { task: string }) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [pausedSeconds, setPausedSeconds] = useState<number | null>(null);
  const [clock, setClock] = useState(0);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    if (endsAt === null) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setClock(current);
      if (current >= endsAt) {
        setEndsAt(null);
        setPausedSeconds(null);
        setComplete(true);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [endsAt]);

  const remaining = endsAt === null
    ? pausedSeconds ?? sprintLength
    : Math.max(0, Math.ceil((endsAt - clock) / 1000));

  const progress = Math.round(((sprintLength - remaining) / sprintLength) * 100);
  const time = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;

  function start() {
    const startAt = Date.now();
    setClock(startAt);
    setEndsAt(startAt + remaining * 1000);
    setPausedSeconds(null);
    setComplete(false);
  }

  function pause() {
    const seconds = Math.max(0, Math.ceil(((endsAt ?? Date.now()) - Date.now()) / 1000));
    setPausedSeconds(seconds);
    setEndsAt(null);
  }

  function stop() {
    setEndsAt(null);
    setPausedSeconds(null);
    setComplete(false);
  }

  return <div className="focus-sprint" aria-live="polite">
    {complete ? <><span className="sprint-complete-mark">✓</span><div className="sprint-copy"><b>10 minutes, well spent.</b><span>Ready to finish “{task}”?</span></div><button className="sprint-text-button" onClick={() => setComplete(false)}>Back to task</button></>
      : endsAt !== null || pausedSeconds !== null ? <><span className="sprint-clock">{time}</span><div className="sprint-copy"><b>{endsAt !== null ? 'Focus sprint in progress' : 'Sprint paused'}</b><span>{endsAt !== null ? `Stay with “${task}”` : 'Pick it up when you’re ready'}</span><span className="sprint-progress"><i style={{ width: `${progress}%` }} /></span></div>{endsAt !== null ? <button className="sprint-text-button" onClick={pause}>Pause</button> : <button className="sprint-text-button" onClick={start}>Resume</button>}<button className="sprint-stop-button" aria-label="Stop focus sprint" onClick={stop}>×</button></>
      : <><span className="sprint-icon">10</span><div className="sprint-copy"><b>Need help getting started?</b><span>Try one focused 10-minute sprint.</span></div><button className="sprint-start-button" onClick={start}>Start</button></>}
  </div>;
}
