'use client';

import { useMemo, useState, type MouseEvent } from 'react';
import { fmt } from '@/lib/engine';
import { celebrateDone } from '@/lib/feedback';
import { askPermission, scheduleReminders } from '@/lib/reminders';
import type { Kind } from '@/lib/types';

type Draft = { id: string; title: string; time: string; kind: Kind; len?: string };
type Launch = { title: string; time: string; kind: Kind; len?: string };

const C = 180;
const R = 118;
const CIRC = 2 * Math.PI * R;
const GLYPH: Record<Kind, string> = { health: '♥', work: '▣', study: '✎', life: '✦' };
const KINDS: { value: Kind; label: string }[] = [
  { value: 'life', label: 'Personal' },
  { value: 'health', label: 'Health' },
  { value: 'work', label: 'Work' },
  { value: 'study', label: 'Study' },
];

const GOALS: { key: string; icon: string; name: string; desc: string; color: string; tasks: { title: string; at: number; kind: Kind; len?: string }[] }[] = [
  { key: 'health', icon: '♥', name: 'Health', desc: 'Water and a walk', color: '#8bd36f', tasks: [
    { title: 'Drink water', at: 60, kind: 'health' },
    { title: 'Walk', at: 720, kind: 'health', len: '20 min' },
  ] },
  { key: 'work', icon: '▣', name: 'Work', desc: 'Plan and get it done', color: '#d8f274', tasks: [
    { title: 'Plan my day', at: 30, kind: 'work', len: '10 min' },
    { title: 'Main task', at: 180, kind: 'work', len: '1 hr' },
  ] },
  { key: 'study', icon: '✎', name: 'Study', desc: 'Study and read', color: '#e0a21f', tasks: [
    { title: 'Study', at: 240, kind: 'study', len: '30 min' },
    { title: 'Read', at: 720, kind: 'study', len: '15 min' },
  ] },
  { key: 'life', icon: '✦', name: 'Personal', desc: 'Rest and free time', color: '#7fd1c7', tasks: [
    { title: 'Break', at: 300, kind: 'life', len: '10 min' },
    { title: 'Free time', at: 840, kind: 'life', len: '30 min' },
  ] },
];

const WAKE_CHIPS = ['05:30', '06:30', '07:30', '08:30'];
const STEPS = ['Goals', 'Day start', 'Your orbit'];

function point(min: number, r: number): [number, number] {
  const a = (min / 1440) * Math.PI * 2 - Math.PI / 2;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
}

function toMinutes(time: string): number | null {
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function toTime(min: number) {
  const safe = Math.max(0, Math.min(1410, min));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

const css = `
.ob2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 20px; align-items: stretch; padding-bottom: 12px; }
.ob2-rise { animation: ob2-rise .6s cubic-bezier(.2, .8, .2, 1) both; }
@keyframes ob2-rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }

.ob2-stage-panel, .ob2-panel { min-width: 0; }
.ob2-stage-panel { position: relative; display: grid; align-content: start; gap: 12px; overflow: hidden; padding: 30px; border-radius: 28px; color: #fff; background: radial-gradient(circle at 80% 12%, #2a7d73 0%, transparent 55%), linear-gradient(145deg, #0f3b3d 0%, #17494a 55%, #11302f 100%); box-shadow: 0 24px 60px #17343b40; }
.ob2-kicker { display: inline-flex; align-items: center; gap: 8px; color: #d8f274; font-size: 11px; font-weight: 800; letter-spacing: .14em; }
.ob2-kicker i { width: 8px; height: 8px; border-radius: 50%; background: #d8f274; animation: ob2-blink 1.6s ease-in-out infinite; }
@keyframes ob2-blink { 50% { opacity: .25; transform: scale(.7); } }
.ob2-stage-panel h1 { margin: 0; font-size: clamp(28px, 4.4vw, 44px); line-height: 1.04; letter-spacing: -.045em; }
.ob2-stage-panel h1 em { color: #d8f274; font-style: normal; }
.ob2-stage-panel p { margin: 0; max-width: 420px; color: #ffffffbf; font-size: 14px; line-height: 1.55; }

.ob2-stage { position: relative; width: min(100%, 350px); margin: 6px auto 0; aspect-ratio: 1; }
.ob2-stage svg { display: block; width: 100%; height: 100%; overflow: visible; }
.ob2-center { position: absolute; inset: 0; display: grid; place-content: center; gap: 2px; padding: 0 70px; text-align: center; pointer-events: none; }
.ob2-count { font-size: clamp(38px, 9vw, 56px); font-weight: 800; line-height: 1; letter-spacing: -.05em; font-variant-numeric: tabular-nums; }
.ob2-count-label { color: #ffffffc4; font-size: 12px; }
.ob2-hint { margin-top: 4px; color: #d8f274; font-size: 11px; font-weight: 800; letter-spacing: .06em; }
.ob2-track { fill: none; stroke: #ffffff1f; stroke-width: 10; }
.ob2-elapsed { fill: none; stroke: #d8f274; stroke-width: 10; stroke-linecap: round; opacity: .45; }
.ob2-tick { stroke: #ffffff33; stroke-width: 1.5; }
.ob2-hour { fill: #ffffff99; font-size: 11px; font-weight: 700; }
.ob2-hand { stroke: #ffffff55; stroke-width: 2; stroke-linecap: round; }
.ob2-spin { transform-origin: 180px 180px; animation: ob2-spin 40s linear infinite; }
@keyframes ob2-spin { to { transform: rotate(360deg); } }
.ob2-node { transition: transform .6s cubic-bezier(.2, 1.2, .4, 1); }
.ob2-pop { transform-box: fill-box; transform-origin: center; animation: ob2-pop .5s cubic-bezier(.2, 1.6, .4, 1) both; }
@keyframes ob2-pop { from { transform: scale(0); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.ob2-glyph { fill: #17343b; font-size: 13px; font-weight: 800; pointer-events: none; }

.ob2-panel { display: grid; align-content: start; gap: 18px; padding: 26px; border: 1px solid #dce6e2; border-radius: 28px; background: #fff; box-shadow: 0 10px 30px #17343b12; }
.ob2-steps { display: flex; gap: 8px; margin: 0; padding: 0; list-style: none; }
.ob2-steps li { display: flex; align-items: center; gap: 7px; flex: 1; padding: 8px 10px; border-radius: 12px; background: #f3f7f4; color: #8a94a0; font-size: 12px; font-weight: 700; transition: all .25s ease; }
.ob2-steps li span { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: #dce6e2; color: #4a5a60; font-size: 11px; }
.ob2-steps li.on { background: #0f5c55; color: #fff; }
.ob2-steps li.on span { background: #d8f274; color: #17343b; }
.ob2-steps li.done { background: #e8f3ee; color: #0f5c55; }
.ob2-steps li.done span { background: #16786f; color: #fff; }

.ob2-slide { display: grid; gap: 16px; animation: ob2-slide .35s cubic-bezier(.2, .8, .2, 1) both; }
@keyframes ob2-slide { from { opacity: 0; transform: translateX(18px); } to { opacity: 1; transform: none; } }
.ob2-slide h2 { margin: 0; color: #17343b; font-size: 26px; letter-spacing: -.035em; }
.ob2-slide > p { margin: -8px 0 0; color: #666b80; font-size: 14px; }

.ob2-goals { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.ob2-goal { position: relative; display: grid; gap: 8px; padding: 16px; border: 2px solid #dce6e2; border-radius: 20px; background: #fff; text-align: left; cursor: pointer; transition: transform .2s cubic-bezier(.2, 1.3, .4, 1), border-color .2s ease, box-shadow .2s ease, background .2s ease; }
.ob2-goal:hover { transform: translateY(-3px); box-shadow: 0 14px 30px #17343b1c; }
.ob2-goal.on { border-color: #16786f; background: #f1f9f5; transform: translateY(-3px); box-shadow: 0 14px 30px #16786f2e; }
.ob2-goal-icon { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 14px; color: #17343b; font-size: 18px; font-weight: 800; }
.ob2-goal b { color: #17343b; font-size: 15px; }
.ob2-goal small { color: #666b80; font-size: 12px; line-height: 1.35; }
.ob2-goal-check { position: absolute; top: 12px; right: 12px; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: #16786f; color: #fff; font-size: 12px; transform: scale(0); transition: transform .25s cubic-bezier(.2, 1.6, .4, 1); }
.ob2-goal.on .ob2-goal-check { transform: scale(1); }

.ob2-wake { display: flex; flex-wrap: wrap; gap: 8px; }
.ob2-chip { min-height: 44px; padding: 0 18px; border: 2px solid #dce6e2; border-radius: 14px; background: #f6faf8; color: #4a5a60; font-size: 15px; font-weight: 800; font-variant-numeric: tabular-nums; cursor: pointer; transition: all .15s ease; }
.ob2-chip.on { border-color: #0f5c55; background: #0f5c55; color: #fff; transform: translateY(-2px); }
.ob2-field { display: grid; gap: 7px; min-width: 0; color: #17343b; font-size: 12px; font-weight: 700; }
.ob2-field input[type='time'], .ob2-field input[type='text'] { box-sizing: border-box; width: 100%; min-width: 0; min-height: 46px; padding: 0 14px; border: 1.5px solid #dce6e2; border-radius: 14px; background: #fff; color: #17343b; font-size: 16px; font-weight: 600; outline: none; transition: border-color .15s ease, box-shadow .15s ease; }
.ob2-field input:focus { border-color: #16786f; box-shadow: 0 0 0 4px #16786f1f; }

.ob2-list { display: grid; gap: 8px; max-height: 300px; overflow-y: auto; padding-right: 2px; }
.ob2-row { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; padding: 11px 14px; border: 1.5px solid #dce6e2; border-radius: 16px; background: #fff; text-align: left; cursor: pointer; transition: all .18s ease; }
.ob2-row:hover { border-color: #16786f; }
.ob2-row.off { opacity: .45; background: #f6faf8; }
.ob2-row-dot { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 11px; background: #e8f3ee; color: #0f5c55; font-size: 14px; font-weight: 800; }
.ob2-row b { display: block; color: #17343b; font-size: 14px; }
.ob2-row small { color: #666b80; font-size: 12px; }
.ob2-toggle { position: relative; width: 40px; height: 24px; border-radius: 99px; background: #c3d0cb; transition: background .2s ease; }
.ob2-toggle::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .25s cubic-bezier(.2, 1.4, .4, 1); }
.ob2-row:not(.off) .ob2-toggle { background: #16786f; }
.ob2-row:not(.off) .ob2-toggle::after { transform: translateX(16px); }
.ob2-empty { padding: 18px; border: 1.5px dashed #c3d0cb; border-radius: 16px; color: #666b80; font-size: 13px; text-align: center; }

.ob2-add { display: grid; gap: 10px; padding: 14px; border: 1.5px dashed #b9c9c4; border-radius: 18px; background: #f6faf8; }
.ob2-add-row { display: grid; grid-template-columns: minmax(0, 1fr) 120px; gap: 10px; }
.ob2-seg { display: flex; flex-wrap: wrap; gap: 6px; }
.ob2-seg button { min-height: 34px; padding: 0 12px; border: 1.5px solid #dce6e2; border-radius: 10px; background: #fff; color: #4a5a60; font-size: 12px; font-weight: 700; cursor: pointer; transition: all .15s ease; }
.ob2-seg button.on { border-color: #0f5c55; background: #0f5c55; color: #fff; }
.ob2-add-btn { min-height: 40px; border: 0; border-radius: 12px; background: #17343b; color: #fff; font-size: 13px; font-weight: 800; cursor: pointer; }
.ob2-add-btn:disabled { opacity: .45; cursor: default; }

.ob2-nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 4px; }
.ob2-back { min-height: 46px; padding: 0 16px; border: 0; background: transparent; color: #666b80; font-size: 14px; font-weight: 700; cursor: pointer; }
.ob2-skip { border: 0; background: transparent; color: #0f5c55; font-size: 13px; font-weight: 700; text-decoration: underline; cursor: pointer; }
.ob2-next { min-height: 52px; padding: 0 28px; border: 0; border-radius: 16px; background: linear-gradient(135deg, #16786f, #0f5c55); color: #fff; font-size: 16px; font-weight: 800; cursor: pointer; box-shadow: 0 10px 24px #16786f55; transition: transform .15s ease, box-shadow .15s ease; }
.ob2-next:hover { transform: translateY(-2px); box-shadow: 0 14px 30px #16786f66; }
.ob2-next:disabled { opacity: .5; cursor: default; transform: none; box-shadow: none; }
.ob2-launch { flex: 1; }
.ob2-note { margin: 0; color: #8a94a0; font-size: 12px; text-align: center; }

@media (max-width: 860px) {
  .ob2 { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .ob2-stage-panel { padding: 22px 18px; border-radius: 24px; }
  .ob2-panel { padding: 20px 16px; border-radius: 24px; }
  .ob2-stage { width: min(100%, 300px); }
}
@media (max-width: 520px) {
  .ob2-stage-panel p { font-size: 13px; }
  .ob2-center { padding: 0 64px; }
  .ob2-steps { gap: 6px; }
  .ob2-steps li { justify-content: center; gap: 5px; padding: 8px 4px; font-size: 11px; }
  .ob2-steps li span { flex: none; width: 18px; height: 18px; }
  .ob2-slide h2 { font-size: 22px; }
  .ob2-goals { gap: 10px; }
  .ob2-goal { padding: 14px 12px; }
  .ob2-add-row { grid-template-columns: minmax(0, 1fr); }
  .ob2-nav { flex-direction: column-reverse; align-items: stretch; }
  .ob2-nav > * { flex: none; width: 100%; }
  .ob2-back, .ob2-skip { min-height: 44px; text-align: center; }
}
@media (prefers-reduced-motion: reduce) {
  .ob2-rise, .ob2-spin, .ob2-pop, .ob2-slide, .ob2-kicker i { animation: none; }
}
`;

export default function Onboarding({ now, onLaunch }: {
  now: Date;
  onLaunch: (tasks: Launch[]) => void;
}) {
  const [step, setStep] = useState(0);
  const [goals, setGoals] = useState<string[]>([]);
  const [wake, setWake] = useState('06:30');
  const [off, setOff] = useState<string[]>([]);
  const [custom, setCustom] = useState<Draft[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [customTime, setCustomTime] = useState('12:00');
  const [customKind, setCustomKind] = useState<Kind>('life');

  const wakeMin = toMinutes(wake) ?? 390;

  const all = useMemo<Draft[]>(() => {
    const fromGoals = GOALS.filter((goal) => goals.includes(goal.key)).flatMap((goal) =>
      goal.tasks.map((task) => ({ id: `${goal.key}-${task.title}`, title: task.title, time: toTime(wakeMin + task.at), kind: task.kind, len: task.len })),
    );
    return [...fromGoals, ...custom];
  }, [goals, wakeMin, custom]);

  const active = all.filter((draft) => !off.includes(draft.id));

  const nodes = useMemo(() => {
    const sorted = [...active].sort((a, b) => (toMinutes(a.time) ?? 0) - (toMinutes(b.time) ?? 0));
    const result: { draft: Draft; x: number; y: number }[] = [];
    let last = -999;
    let inner = false;
    for (const draft of sorted) {
      const minute = toMinutes(draft.time) ?? 0;
      inner = minute - last < 40 ? !inner : false;
      last = minute;
      const [x, y] = point(minute, inner ? R - 34 : R);
      result.push({ draft, x, y });
    }
    return result;
  }, [active]);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [handX, handY] = point(nowMin, R - 20);
  const [nowX, nowY] = point(nowMin, R);
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const hint = step === 0 ? 'PICK WHAT MATTERS' : step === 1 ? 'SHAPING YOUR DAY' : 'READY WHEN YOU ARE';

  function toggleGoal(key: string) {
    setGoals((list) => (list.includes(key) ? list.filter((item) => item !== key) : [...list, key]));
  }

  function toggleTask(id: string) {
    setOff((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  }

  function addCustom() {
    const title = customTitle.trim();
    if (!title || !customTime) return;
    setCustom((list) => [...list, { id: `custom-${Date.now()}`, title, time: customTime, kind: customKind }]);
    setCustomTitle('');
  }

  async function launch(event: MouseEvent<HTMLButtonElement>) {
    if (!active.length) return;
    celebrateDone(event.clientX, event.clientY);
    const tasks = active.map(({ title, time, kind, len }) => ({ title, time, kind, len }));
    if (await askPermission()) scheduleReminders(tasks);
    onLaunch(tasks);
  }

  return (
    <div className="ob2">
      <style>{css}</style>

      <section className="ob2-stage-panel ob2-rise">
        <span className="ob2-kicker"><i />WELCOME TO ŚISTU</span>
        <h1>{greeting}.<br />Let’s build your <em>day</em>.</h1>
        <p>Your whole day lives on one circle. Choose what matters and watch it land on your orbit.</p>

        <div className="ob2-stage" aria-hidden="true">
          <svg viewBox="0 0 360 360">
            <circle cx={C} cy={C} r={R + 34} fill="#d8f27409" />
            <circle className="ob2-track" cx={C} cy={C} r={R} />
            <circle className="ob2-elapsed" cx={C} cy={C} r={R} strokeDasharray={`${(nowMin / 1440) * CIRC} ${CIRC}`} transform={`rotate(-90 ${C} ${C})`} />
            {Array.from({ length: 24 }, (_, h) => {
              const [x1, y1] = point(h * 60, R + 12);
              const [x2, y2] = point(h * 60, R + (h % 6 === 0 ? 21 : 16));
              return <line key={h} className="ob2-tick" x1={x1} y1={y1} x2={x2} y2={y2} />;
            })}
            {([[0, '12a'], [360, '6a'], [720, '12p'], [1080, '6p']] as const).map(([m, label]) => {
              const [x, y] = point(m, R + 36);
              return <text key={label} className="ob2-hour" x={x} y={y} dy={4} textAnchor="middle">{label}</text>;
            })}
            <g className="ob2-spin">
              <circle cx={C} cy={C - R - 52} r={3} fill="#ffffff66" />
              <circle cx={C + R + 52} cy={C} r={2} fill="#d8f27499" />
              <circle cx={C - 40} cy={C + R + 52} r={2.5} fill="#ffffff55" />
            </g>
            <line className="ob2-hand" x1={C} y1={C} x2={handX} y2={handY} />
            <circle cx={nowX} cy={nowY} r={6} fill="#fff" />
            {nodes.map(({ draft, x, y }) => (
              <g key={draft.id} className="ob2-node" style={{ transform: `translate(${x}px, ${y}px)` }}>
                <g className="ob2-pop">
                  <circle r={15} fill="#d8f274" stroke="#ffffff" strokeWidth={3} />
                  <text className="ob2-glyph" dy={5} textAnchor="middle">{GLYPH[draft.kind]}</text>
                </g>
              </g>
            ))}
          </svg>
          <div className="ob2-center">
            <span className="ob2-count">{active.length}</span>
            <span className="ob2-count-label">{active.length === 1 ? 'task on your orbit' : 'tasks on your orbit'}</span>
            <span className="ob2-hint">{hint}</span>
          </div>
        </div>
      </section>

      <section className="ob2-panel ob2-rise" style={{ animationDelay: '.1s' }} aria-label="Build your daily plan">
        <ol className="ob2-steps" aria-label="Progress">
          {STEPS.map((label, index) => (
            <li key={label} className={index === step ? 'on' : index < step ? 'done' : ''}><span>{index < step ? '✓' : index + 1}</span>{label}</li>
          ))}
        </ol>

        {step === 0 && <div className="ob2-slide" key="goals">
          <h2>What do you want more of?</h2>
          <p>Pick as many as you like. Śistu will add simple tasks for each one.</p>
          <div className="ob2-goals">
            {GOALS.map((goal) => (
              <button key={goal.key} type="button" aria-pressed={goals.includes(goal.key)} className={`ob2-goal ${goals.includes(goal.key) ? 'on' : ''}`} onClick={() => toggleGoal(goal.key)}>
                <span className="ob2-goal-check" aria-hidden="true">✓</span>
                <span className="ob2-goal-icon" style={{ background: goal.color }} aria-hidden="true">{goal.icon}</span>
                <b>{goal.name}</b>
                <small>{goal.desc}</small>
              </button>
            ))}
          </div>
          <div className="ob2-nav">
            <button type="button" className="ob2-skip" onClick={() => setStep(2)}>Skip, I’ll add my own</button>
            <button type="button" className="ob2-next" onClick={() => setStep(goals.length ? 1 : 2)}>Next →</button>
          </div>
        </div>}

        {step === 1 && <div className="ob2-slide" key="wake">
          <h2>When does your day start?</h2>
          <p>Your tasks shift to fit. You can change any of them later.</p>
          <div className="ob2-wake">
            {WAKE_CHIPS.map((chip) => <button key={chip} type="button" aria-pressed={wake === chip} className={`ob2-chip ${wake === chip ? 'on' : ''}`} onClick={() => setWake(chip)}>{fmt(chip)}</button>)}
          </div>
          <label className="ob2-field">Or choose your own time
            <input type="time" value={wake} onChange={(event) => setWake(event.target.value)} />
          </label>
          <div className="ob2-nav">
            <button type="button" className="ob2-back" onClick={() => setStep(0)}>← Back</button>
            <button type="button" className="ob2-next" onClick={() => setStep(2)}>See my orbit →</button>
          </div>
        </div>}

        {step === 2 && <div className="ob2-slide" key="orbit">
          <h2>Your orbit is ready</h2>
          <p>Switch off anything you don’t want, or add your own.</p>
          {all.length ? <div className="ob2-list">
            {[...all].sort((a, b) => (toMinutes(a.time) ?? 0) - (toMinutes(b.time) ?? 0)).map((draft) => (
              <button key={draft.id} type="button" aria-pressed={!off.includes(draft.id)} className={`ob2-row ${off.includes(draft.id) ? 'off' : ''}`} onClick={() => toggleTask(draft.id)}>
                <span className="ob2-row-dot" aria-hidden="true">{GLYPH[draft.kind]}</span>
                <span><b>{draft.title}</b><small>{fmt(draft.time)}{draft.len ? ` · ${draft.len}` : ''}</small></span>
                <span className="ob2-toggle" aria-hidden="true" />
              </button>
            ))}
          </div> : <div className="ob2-empty">Nothing here yet. Add your first task below.</div>}

          <div className="ob2-add">
            <div className="ob2-add-row">
              <label className="ob2-field">Add your own
                <input type="text" maxLength={80} value={customTitle} placeholder="For example, take a walk" onChange={(event) => setCustomTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustom(); } }} />
              </label>
              <label className="ob2-field">Time
                <input type="time" value={customTime} onChange={(event) => setCustomTime(event.target.value)} />
              </label>
            </div>
            <div className="ob2-seg">
              {KINDS.map((item) => <button key={item.value} type="button" aria-pressed={customKind === item.value} className={customKind === item.value ? 'on' : ''} onClick={() => setCustomKind(item.value)}>{GLYPH[item.value]} {item.label}</button>)}
            </div>
            <button type="button" className="ob2-add-btn" disabled={!customTitle.trim() || !customTime} onClick={addCustom}>+ Add to my orbit</button>
          </div>

          <div className="ob2-nav">
            <button type="button" className="ob2-back" onClick={() => setStep(goals.length ? 1 : 0)}>← Back</button>
            <button type="button" className="ob2-next ob2-launch" disabled={!active.length} onClick={launch}>Launch my day ↗</button>
          </div>
          <p className="ob2-note">Add a medicine reminder only if you want one. Śistu never prescribes medicine.</p>
        </div>}
      </section>
    </div>
  );
}