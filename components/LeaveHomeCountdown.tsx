'use client';

import { useState, type FormEvent } from 'react';
import { dateKey, fmt } from '@/lib/engine';
import type { Block, DepartureStep, Log } from '@/lib/types';
import { useSistu } from '@/store/useSistu';

const medicineWords = /meds?|medicine|medication|tablet|pill|dose|prescription|insulin/i;

function minutesFor(block: Block) {
  const label = block.len?.toLowerCase() ?? '';
  const amount = Number(label.match(/\d+/)?.[0]);
  if (!amount) return 10;
  return /hour|hr/.test(label) ? amount * 60 : amount;
}

function shortDuration(minutes: number) {
  return Math.max(1, Math.floor(minutes * 0.6));
}

function durationLabel(minutes: number) {
  return `${minutes} min`;
}

function countdownLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const extraMinutes = minutes % 60;
  return extraMinutes ? `${hours}h ${extraMinutes}m` : `${hours}h`;
}

function localTimeToday(time: string, now: Date) {
  const date = new Date(now);
  const [hours, minutes] = time.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

function LeaveStepForm({
  onSave,
  onCancel,
  initial,
}: {
  onSave: (title: string, minutes: number, canShorten: boolean) => void;
  onCancel?: () => void;
  initial?: DepartureStep;
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [minutes, setMinutes] = useState(String(initial?.minutes ?? 10));
  const [essential, setEssential] = useState(initial ? !initial.canShorten : false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    const length = Number(minutes);
    if (!cleanTitle || !Number.isFinite(length) || length < 1 || length > 240) return;
    onSave(cleanTitle, length, !essential && !medicineWords.test(cleanTitle));
  }

  return (
    <form className="leave-step-form" onSubmit={submit}>
      <label className="leave-step-title">Checklist step
        <input autoFocus maxLength={60} required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Pack your bag" />
      </label>
      <label className="leave-step-duration">Minutes
        <input type="number" min="1" max="240" required value={minutes} onChange={(event) => setMinutes(event.target.value)} />
      </label>
      <label className="leave-step-essential"><input type="checkbox" checked={essential} onChange={(event) => setEssential(event.target.checked)} /><span><b>Must keep full time</b><small>Medicine steps are always kept at full time.</small></span></label>
      <div className="leave-step-form-actions">
        {onCancel && <button type="button" className="leave-plain-button" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="leave-save-button">{initial ? 'Save step' : 'Add step'}</button>
      </div>
    </form>
  );
}

export default function LeaveHomeCountdown({
  blocks,
  log,
  now,
  onMarkTaskDone,
}: {
  blocks: Block[];
  log: Log;
  now: Date;
  onMarkTaskDone: (id: string) => void;
}) {
  const {
    departureTime,
    departureSteps,
    departureChecks,
    setDepartureTime,
    addDepartureStep,
    updateDepartureStep,
    removeDepartureStep,
    toggleDepartureStep,
    clearDepartureChecks,
  } = useSistu();
  const [timeDraft, setTimeDraft] = useState(departureTime);
  const [editingTime, setEditingTime] = useState(!departureTime);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [blockToAdd, setBlockToAdd] = useState('');
  const [quickModeDate, setQuickModeDate] = useState('');

  const todayKey = dateKey(now);
  const quickMode = quickModeDate === todayKey;
  const leaveAt = departureTime ? localTimeToday(departureTime, now) : null;
  if (leaveAt && leaveAt.getTime() < now.getTime()) leaveAt.setDate(leaveAt.getDate() + 1);
  const planDayKey = leaveAt ? dateKey(leaveAt) : todayKey;
  const plannedLog = log[planDayKey] ?? {};
  const checks = departureChecks[planDayKey] ?? [];
  const linkedIds = new Set(departureSteps.map((step) => step.blockId).filter(Boolean));
  const availableBlocks = blocks.filter((block) => !linkedIds.has(block.id));
  const isStepDone = (step: DepartureStep) => checks.includes(step.id)
    || Boolean(step.blockId && blocks.some((block) => block.id === step.blockId) && plannedLog[step.blockId] === 'done');

  const minutesUntilLeave = leaveAt ? Math.ceil((leaveAt.getTime() - now.getTime()) / 60000) : 0;
  const remainingSteps = departureSteps.filter((step) => !isStepDone(step));
  const standardMinutes = remainingSteps.reduce((sum, step) => sum + step.minutes, 0);
  const quickMinutes = remainingSteps.reduce((sum, step) => sum + (step.canShorten ? shortDuration(step.minutes) : step.minutes), 0);
  const scheduledMinutes = quickMode ? quickMinutes : standardMinutes;
  const normalPlanBehind = Boolean(leaveAt && minutesUntilLeave >= 0 && standardMinutes > minutesUntilLeave);
  const behind = Boolean(leaveAt && minutesUntilLeave >= 0 && scheduledMinutes > minutesUntilLeave);
  const lateBy = Math.max(0, scheduledMinutes - Math.max(0, minutesUntilLeave));

  let cursor = leaveAt?.getTime() ?? 0;
  const slots = new Map<string, { start: number; end: number; minutes: number }>();
  [...remainingSteps].reverse().forEach((step) => {
    const length = quickMode && step.canShorten ? shortDuration(step.minutes) : step.minutes;
    const end = cursor;
    const start = end - length * 60000;
    slots.set(step.id, { start, end, minutes: length });
    cursor = start;
  });
  const routineStartsAt = cursor;
  const firstActive = remainingSteps.find((step) => {
    const slot = slots.get(step.id);
    return slot && now.getTime() >= slot.start && now.getTime() < slot.end;
  });
  const highlightId = behind ? remainingSteps[0]?.id : (firstActive ?? remainingSteps.find((step) => slots.get(step.id)!.start > now.getTime()))?.id;
  const completedCount = departureSteps.length - remainingSteps.length;
  const resettableChecks = checks.filter((id) => {
    const step = departureSteps.find((item) => item.id === id);
    return !step?.blockId || planDayKey !== todayKey || !blocks.some((block) => block.id === step.blockId);
  });

  function saveTime(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!timeDraft) return;
    setDepartureTime(timeDraft);
    setEditingTime(false);
    setQuickModeDate('');
  }

  function addManualStep(title: string, minutes: number, canShorten: boolean) {
    addDepartureStep({ title, minutes, canShorten });
    setShowAddForm(false);
    setQuickModeDate('');
  }

  function addBlockStep(block: Block) {
    addDepartureStep({
      title: block.title,
      minutes: minutesFor(block),
      canShorten: !block.critical && !medicineWords.test(block.title),
      blockId: block.id,
    });
    setBlockToAdd('');
    setQuickModeDate('');
  }

  return (
    <section className="leave-card" aria-labelledby="leave-card-title">
      <div className="leave-card-heading">
        <div><span className="leave-kicker">A CALMER MORNING</span><h2 id="leave-card-title">Leave-Home Countdown</h2><p>Plan backwards from the time you need to leave.</p></div>
        <span className="leave-clock-mark" aria-hidden="true">↗</span>
      </div>

      {!departureTime || editingTime ? <form className="leave-time-form" onSubmit={saveTime}>
        <label htmlFor="leave-time">What time do you need to leave?</label>
        <div className="leave-time-controls"><input id="leave-time" required type="time" value={timeDraft} onChange={(event) => setTimeDraft(event.target.value)} /><button className="leave-save-button" type="submit">{departureTime ? 'Save time' : 'Start my plan'}</button></div>
        <small>This repeats each day; change it whenever your routine changes.</small>
        {departureTime && <button type="button" className="leave-plain-button leave-cancel-time" onClick={() => { setTimeDraft(departureTime); setEditingTime(false); }}>Cancel</button>}
      </form> : <>
        <div className="leave-dashboard">
          <div className="leave-time-tile"><span>NEXT DEPARTURE</span><strong>{fmt(departureTime)}</strong><small>{planDayKey === todayKey ? 'Today' : 'Tomorrow'}</small><button onClick={() => { setTimeDraft(departureTime); setEditingTime(true); }}>Change time</button></div>
          <div className={`leave-count-tile ${behind ? 'is-tight' : ''}`} aria-live="polite">
            <span>TIME LEFT</span>
            <strong>{countdownLabel(minutesUntilLeave)}</strong>
            <small>until you head out</small>
          </div>
          <div className="leave-duration-tile"><span>ROUTINE TIME</span><strong>{scheduledMinutes} min</strong><small>{remainingSteps.length ? `${completedCount} of ${departureSteps.length} checked` : departureSteps.length ? 'You are ready to go' : 'Add your first step'}</small></div>
        </div>

        {departureSteps.length > 0 && leaveAt && <div className={`leave-plan-status ${behind ? 'is-late' : ''}`}>
          <span className="leave-status-mark" aria-hidden="true">{behind ? '↗' : '✓'}</span>
          <div><b>{remainingSteps.length === 0 ? 'You’re ready to go.' : behind ? quickMode ? `${lateBy} min short, even with quick times.` : `${lateBy} min behind your full routine.` : normalPlanBehind && quickMode ? `Quick plan fits. Start at ${fmt(new Date(routineStartsAt).toTimeString().slice(0, 5))}.` : quickMode ? `Quick plan: start at ${fmt(new Date(routineStartsAt).toTimeString().slice(0, 5))}.` : normalPlanBehind ? `${lateBy} min behind your full routine.` : `Start at ${fmt(new Date(routineStartsAt).toTimeString().slice(0, 5))}.`}</b>
            <small>{remainingSteps.length === 0 ? 'Your checklist is complete for this departure.' : behind ? quickMode ? 'Even the shorter plan needs more time. Adjust a step or your leave time; must-do steps stay full length.' : 'Quick times may help. Must-do steps, including medicines, keep their full time.' : quickMode ? 'You chose shorter estimates; must-do steps remain unchanged.' : normalPlanBehind ? `Quick times save ${standardMinutes - quickMinutes} min. Must-do steps stay full length.` : `Sistu scheduled ${standardMinutes} minutes of steps backwards from your leave time.`}</small>
          </div>
          {(normalPlanBehind && quickMinutes < standardMinutes || quickMode) && <button className="leave-quick-button" onClick={() => setQuickModeDate((active) => active === todayKey ? '' : todayKey)}>{quickMode ? 'Use full times' : `Use quick times · save ${standardMinutes - quickMinutes} min`}</button>}
        </div>}

        {departureSteps.length === 0 ? <div className="leave-empty-state"><b>Make your own get-out-the-door list.</b><span>Add a task from My Day or build a personal checklist. Sistu will show when to start.</span></div> : <div className="leave-timeline" aria-label="Your routine, planned backwards from departure">
          <div className="leave-timeline-heading"><span>YOUR BACKWARDS PLAN</span><span>{remainingSteps.length ? `${remainingSteps.length} steps left` : 'Ready to leave'}</span></div>
          {departureSteps.map((step, index) => {
            const done = isStepDone(step);
            const slot = slots.get(step.id);
            const linked = Boolean(step.blockId && blocks.some((block) => block.id === step.blockId));
            const editing = editingStepId === step.id;
            return <div className={`leave-step ${done ? 'is-done' : ''} ${highlightId === step.id ? 'is-now' : ''}`} key={step.id}>
              <button className="leave-check" aria-label={`${done ? 'Undo completion for' : 'Complete for'} this departure: ${step.title}`} aria-pressed={done} disabled={done && linked && planDayKey === todayKey} onClick={() => { if (linked && planDayKey === todayKey) { if (!done) { toggleDepartureStep(planDayKey, step.id); if (step.blockId) onMarkTaskDone(step.blockId); } return; } toggleDepartureStep(planDayKey, step.id); }}>{done ? '✓' : ''}</button>
              <span className="leave-step-index">{String(index + 1).padStart(2, '0')}</span>
              <div className="leave-step-copy"><b>{step.title}</b><small>{done ? 'Done for this departure' : `${slot ? fmt(new Date(slot.start).toTimeString().slice(0, 5)) : '—'} · ${slot ? fmt(new Date(slot.end).toTimeString().slice(0, 5)) : ''}`}{!done && slot ? ` · ${durationLabel(slot.minutes)}` : ''}{quickMode && !done && step.canShorten && slot ? ` (from ${durationLabel(step.minutes)})` : ''}{linked ? planDayKey === todayKey ? ' · also checks My Day' : ' · linked from My Day' : ''}</small></div>
              <div className="leave-step-actions"><button aria-label={`Edit ${step.title}`} title="Edit step" onClick={() => setEditingStepId(editing ? null : step.id)}>{editing ? '×' : '✎'}</button><button aria-label={`Remove ${step.title}`} title="Remove step" onClick={() => { if (window.confirm(`Remove “${step.title}” from your departure checklist?`)) removeDepartureStep(step.id); }}>−</button></div>
              {editing && <div className="leave-step-edit"><LeaveStepForm initial={step} onCancel={() => setEditingStepId(null)} onSave={(title, minutes, canShorten) => { updateDepartureStep(step.id, { title, minutes, canShorten }); setEditingStepId(null); setQuickModeDate(''); }} /></div>}
            </div>;
          })}
          {resettableChecks.length > 0 && <button className="leave-reset-button" onClick={() => clearDepartureChecks(planDayKey)}>Reset extra checklist ticks</button>}
        </div>}

        <div className="leave-add-area">
          <div className="leave-add-actions">
            <button className="leave-add-button" onClick={() => setShowAddForm((open) => !open)} aria-expanded={showAddForm}><span aria-hidden="true">+</span> Add checklist step</button>
            {availableBlocks.length > 0 && <div className="leave-import-controls"><select aria-label="Choose a My Day task" value={blockToAdd} onChange={(event) => setBlockToAdd(event.target.value)}><option value="">Add from My Day…</option>{availableBlocks.map((block) => <option key={block.id} value={block.id}>{block.title} · {block.len ? `${minutesFor(block)} min` : '10 min estimate'}</option>)}</select><button disabled={!blockToAdd} onClick={() => { const block = availableBlocks.find((item) => item.id === blockToAdd); if (block) addBlockStep(block); }}>Add task</button></div>}
          </div>
          {showAddForm && <LeaveStepForm onCancel={() => setShowAddForm(false)} onSave={addManualStep} />}
          {departureSteps.length === 0 && <div className="leave-quick-starts"><span>Quick start</span>{[['Get ready', 15], ['Breakfast', 10], ['Pack my bag', 5]].map(([title, minutes]) => <button key={title} onClick={() => addDepartureStep({ title: String(title), minutes: Number(minutes), canShorten: true })}>+ {title} · {minutes}m</button>)}</div>}
          {departureSteps.some((step) => step.canShorten) && <small className="leave-shortening-note">Quick times are suggestions you can choose; only the estimates change.</small>}
        </div>
      </>}
    </section>
  );
}
