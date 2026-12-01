'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { BillFrequency, BillReminder, MoneyCategory, SpendingEntry } from '@/lib/types';
import { dailyMoneySnapshot } from '@/lib/money';
import { celebrateDone, vibrate } from '@/lib/feedback';
import SwipeCard from '@/components/SwipeCard';

const C = 180;
const R = 112;
const CIRC = 2 * Math.PI * R;

const CATS: { value: MoneyCategory; label: string; icon: string; color: string }[] = [
  { value: 'groceries', label: 'Groceries', icon: '🛒', color: '#8bd36f' },
  { value: 'petrol', label: 'Fuel', icon: '⛽', color: '#e0a21f' },
  { value: 'mobile', label: 'Mobile', icon: '📱', color: '#7fd1c7' },
  { value: 'bills', label: 'Bills', icon: '🧾', color: '#ff8a6b' },
  { value: 'health', label: 'Health', icon: '💊', color: '#ff7fa8' },
  { value: 'home', label: 'Home', icon: '🏠', color: '#c59bff' },
  { value: 'insurance', label: 'Insurance', icon: '🛡️', color: '#8aa7ff' },
  { value: 'other', label: 'Other', icon: '•', color: '#9fb0aa' },
];

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];
const LIMIT_CHIPS = [10000, 20000, 30000, 50000];

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const catOf = (value: MoneyCategory) => CATS.find((item) => item.value === value) ?? CATS[CATS.length - 1];
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

function daysUntil(dueDate: string, now: Date) {
  const due = new Date(`${dueDate}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due.getTime() - today.getTime()) / 86400000);
}

function dueText(days: number) {
  if (days < 0) return `Overdue by ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days`;
}

function frequencyText(frequency: BillFrequency) {
  return frequency === 'once' ? 'One time' : frequency === 'monthly' ? 'Monthly' : frequency === 'quarterly' ? 'Every 3 months' : 'Yearly';
}

function dayLabel(value: string, now: Date) {
  if (value === iso(now)) return 'Today';
  if (value === iso(addDays(now, -1))) return 'Yesterday';
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function point(index: number, total: number, r: number): [number, number] {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return [C + r * Math.cos(angle), C + r * Math.sin(angle)];
}

function useCountUp(target: number) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    const began = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const progress = Math.min(1, (time - began) / 600);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(start + (target - start) * eased);
      from.current = next;
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

const css = `
.mn { display: grid; gap: 20px; padding-bottom: 12px; }
.mn-rise { animation: mn-rise .6s cubic-bezier(.2, .8, .2, 1) both; }
@keyframes mn-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }

.mn-hero { position: relative; display: grid; grid-template-columns: 1.05fr .95fr; align-items: center; gap: 18px; overflow: hidden; padding: 32px; border-radius: 28px; color: #fff; background: radial-gradient(circle at 85% 15%, #2a7d73 0%, transparent 55%), linear-gradient(135deg, #0f3b3d 0%, #17494a 55%, #11302f 100%); box-shadow: 0 24px 60px #17343b40; }
.mn-kicker { display: inline-flex; align-items: center; gap: 8px; color: #d8f274; font-size: 11px; font-weight: 800; letter-spacing: .14em; }
.mn-kicker i { width: 8px; height: 8px; border-radius: 50%; background: #d8f274; animation: mn-blink 1.6s ease-in-out infinite; }
@keyframes mn-blink { 50% { opacity: .25; transform: scale(.7); } }
.mn-hero h1 { margin: 12px 0 8px; font-size: clamp(28px, 4.6vw, 44px); line-height: 1.04; letter-spacing: -.045em; }
.mn-note { margin: 0; max-width: 430px; padding: 10px 14px; border-radius: 14px; background: #ffffff14; color: #ffffffd9; font-size: 14px; line-height: 1.45; }
.mn-note.warn { background: #e0a21f2e; color: #ffe9b8; }
.mn-limit { display: grid; gap: 10px; margin-top: 16px; }
.mn-limit-row { display: flex; align-items: center; gap: 8px; max-width: 430px; padding: 5px 5px 5px 14px; border: 1.5px solid #ffffff33; border-radius: 16px; background: #ffffff12; }
.mn-limit-row span { color: #d8f274; font-size: 18px; font-weight: 800; }
.mn-limit-row input { flex: 1; min-width: 0; min-height: 42px; border: 0; background: transparent; color: #fff; font-size: 18px; font-weight: 700; outline: none; }
.mn-limit-row input::placeholder { color: #ffffff66; }
.mn-limit-row button { min-height: 42px; padding: 0 16px; border: 0; border-radius: 12px; background: #d8f274; color: #17343b; font-size: 14px; font-weight: 800; cursor: pointer; }
.mn-limit-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.mn-limit-chips button { padding: 6px 12px; border: 1px solid #ffffff33; border-radius: 99px; background: transparent; color: #fff; font-size: 12px; font-weight: 700; cursor: pointer; }
.mn-limit-chips button:hover { background: #ffffff1f; }
.mn-edit { margin-top: 14px; padding: 7px 14px; border: 1px solid #ffffff33; border-radius: 99px; background: #ffffff10; color: #fff; font-size: 12px; font-weight: 700; cursor: pointer; }
.mn-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; max-width: 460px; margin-top: 18px; }
.mn-stat { display: grid; gap: 3px; padding: 12px; border: 1px solid #ffffff1f; border-radius: 16px; background: #ffffff0d; }
.mn-stat small { color: #ffffffa6; font-size: 10px; font-weight: 800; letter-spacing: .08em; }
.mn-stat b { font-size: 16px; font-variant-numeric: tabular-nums; }
.mn-streak { display: inline-block; margin-top: 14px; padding: 7px 14px; border-radius: 99px; background: #d8f27422; color: #d8f274; font-size: 12px; font-weight: 800; }

.mn-ring { position: relative; width: min(100%, 340px); margin: 0 auto; aspect-ratio: 1; }
.mn-ring svg { display: block; width: 100%; height: 100%; overflow: visible; }
.mn-ring-track { fill: none; stroke: #ffffff1f; stroke-width: 12; }
.mn-ring-spent { fill: none; stroke: #d8f274; stroke-width: 12; stroke-linecap: round; transition: stroke-dasharray .8s cubic-bezier(.2, .8, .2, 1); }
.mn-ring-bills { fill: none; stroke: #e0a21f; stroke-width: 12; transition: stroke-dasharray .8s cubic-bezier(.2, .8, .2, 1), stroke-dashoffset .8s cubic-bezier(.2, .8, .2, 1); }
.mn-ring-over { stroke: #ff8a6b; }
.mn-day { stroke: #ffffff40; stroke-width: 2; stroke-linecap: round; }
.mn-day.past { stroke: #ffffff99; }
.mn-day.today { stroke: #d8f274; stroke-width: 4; }
.mn-pulse { fill: none; stroke: #d8f274; stroke-width: 2; transform-box: fill-box; transform-origin: center; animation: mn-pulse 2s ease-out infinite; }
@keyframes mn-pulse { 0% { transform: scale(.7); opacity: .9; } 100% { transform: scale(2.6); opacity: 0; } }
.mn-center { position: absolute; inset: 0; display: grid; place-content: center; gap: 3px; padding: 0 64px; text-align: center; pointer-events: none; }
.mn-center small { color: #d8f274; font-size: 11px; font-weight: 800; letter-spacing: .12em; }
.mn-center b { font-size: clamp(30px, 7vw, 42px); letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
.mn-center span { color: #ffffffb3; font-size: 12px; }

.mn-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }
.mn-col { display: grid; gap: 20px; }
.mn-card { display: grid; gap: 16px; padding: 22px; border: 1px solid #dce6e2; border-radius: 24px; background: #fff; box-shadow: 0 10px 30px #17343b12; }
.mn-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.mn-head h2 { margin: 0; color: #17343b; font-size: 20px; letter-spacing: -.03em; }
.mn-head p { margin: 3px 0 0; color: #666b80; font-size: 12px; }
.mn-add-btn { padding: 8px 14px; border: 0; border-radius: 12px; background: #17343b; color: #fff; font-size: 12px; font-weight: 800; cursor: pointer; }

.mn-quick { position: relative; }
.mn-amount { position: relative; display: flex; align-items: baseline; justify-content: center; gap: 4px; padding: 12px 0 4px; color: #17343b; font-size: 46px; font-weight: 800; letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
.mn-amount.empty { color: #c3d0cb; }
.mn-flash { position: absolute; left: 50%; top: 0; color: #16786f; font-size: 20px; font-weight: 800; pointer-events: none; animation: mn-float 1.1s ease-out forwards; }
@keyframes mn-float { from { opacity: 1; transform: translate(-50%, 0); } to { opacity: 0; transform: translate(-50%, -46px); } }
.mn-cats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.mn-cat { display: grid; justify-items: center; gap: 4px; padding: 10px 4px; border: 1.5px solid #dce6e2; border-radius: 14px; background: #f6faf8; color: #4a5a60; font-size: 11px; font-weight: 700; cursor: pointer; transition: all .15s ease; }
.mn-cat span { font-size: 18px; }
.mn-cat.on { border-color: #0f5c55; background: #0f5c55; color: #fff; transform: translateY(-2px); }
.mn-pad { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.mn-key { min-height: 46px; border: 0; border-radius: 14px; background: #f3f7f4; color: #17343b; font-size: 20px; font-weight: 700; cursor: pointer; transition: transform .1s ease, background .15s ease; }
.mn-key:active { transform: scale(.94); background: #dce6e2; }
.mn-field { display: grid; gap: 6px; color: #17343b; font-size: 12px; font-weight: 700; }
.mn-field input, .mn-field select { min-height: 44px; padding: 0 12px; border: 1.5px solid #dce6e2; border-radius: 12px; background: #fff; color: #17343b; font-size: 14px; font-weight: 600; outline: none; }
.mn-field input:focus, .mn-field select:focus { border-color: #16786f; box-shadow: 0 0 0 4px #16786f1f; }
.mn-seg { display: flex; gap: 6px; }
.mn-seg button { flex: 1; min-height: 38px; border: 1.5px solid #dce6e2; border-radius: 10px; background: #f6faf8; color: #4a5a60; font-size: 12px; font-weight: 700; cursor: pointer; }
.mn-seg button.on { border-color: #0f5c55; background: #0f5c55; color: #fff; }
.mn-submit { min-height: 50px; border: 0; border-radius: 16px; background: linear-gradient(135deg, #16786f, #0f5c55); color: #fff; font-size: 15px; font-weight: 800; cursor: pointer; box-shadow: 0 10px 24px #16786f55; }
.mn-submit:disabled { opacity: .45; cursor: default; box-shadow: none; }

.mn-bills { display: grid; gap: 10px; }
.mn-bill { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 12px; padding: 12px 14px; border: 1.5px solid #dce6e2; border-radius: 16px; background: #fff; }
.mn-bill-date { display: grid; place-items: center; width: 46px; height: 50px; border-radius: 13px; background: #e8f3ee; color: #0f5c55; line-height: 1.1; }
.mn-bill-date b { font-size: 18px; }
.mn-bill-date span { font-size: 10px; font-weight: 800; text-transform: uppercase; }
.mn-bill-date.late { background: #fff0d6; color: #a86a00; }
.mn-bill-info { display: grid; gap: 2px; min-width: 0; }
.mn-bill-info b { overflow: hidden; color: #17343b; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.mn-bill-info span { color: #666b80; font-size: 12px; }
.mn-bill-info small { color: #16786f; font-size: 11px; font-weight: 800; }
.mn-bill-info small.late { color: #a86a00; }
.mn-bill-amount { color: #17343b; font-size: 15px; font-variant-numeric: tabular-nums; }
.mn-bill-btns { display: flex; align-items: center; gap: 6px; }
.mn-paid { min-height: 34px; padding: 0 12px; border: 0; border-radius: 10px; background: #16786f; color: #fff; font-size: 12px; font-weight: 800; cursor: pointer; }
.mn-x { width: 28px; height: 28px; border: 0; border-radius: 50%; background: transparent; color: #8a94a0; font-size: 18px; cursor: pointer; }
.mn-x:hover { background: #f3f7f4; color: #17343b; }
.mn-hint { margin: 0; color: #8a94a0; font-size: 11px; text-align: center; }
.mn-billform { display: grid; gap: 12px; padding: 14px; border: 1.5px dashed #b9c9c4; border-radius: 18px; background: #f6faf8; }
.mn-two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.mn-actions { display: flex; justify-content: flex-end; gap: 8px; }
.mn-ghost { min-height: 42px; padding: 0 16px; border: 0; background: transparent; color: #666b80; font-size: 13px; font-weight: 700; cursor: pointer; }
.mn-save { min-height: 42px; padding: 0 20px; border: 0; border-radius: 12px; background: #0f5c55; color: #fff; font-size: 13px; font-weight: 800; cursor: pointer; }

.mn-bars { display: grid; gap: 12px; }
.mn-bar { display: grid; gap: 6px; }
.mn-bar-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #17343b; font-size: 13px; font-weight: 700; }
.mn-bar-top span { color: #666b80; font-weight: 600; font-variant-numeric: tabular-nums; }
.mn-bar-track { height: 10px; overflow: hidden; border-radius: 99px; background: #edf2ef; }
.mn-bar-fill { height: 100%; border-radius: 99px; animation: mn-grow .8s cubic-bezier(.2, .8, .2, 1) both; }
@keyframes mn-grow { from { width: 0; } }

.mn-list { display: grid; gap: 8px; }
.mn-spend { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 14px; background: #f6faf8; }
.mn-spend-icon { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; font-size: 17px; }
.mn-spend b { display: block; overflow: hidden; color: #17343b; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.mn-spend span.d { color: #666b80; font-size: 12px; }
.mn-spend-amt { color: #17343b; font-size: 14px; font-variant-numeric: tabular-nums; }
.mn-more { justify-self: center; border: 0; background: transparent; color: #0f5c55; font-size: 13px; font-weight: 700; text-decoration: underline; cursor: pointer; }
.mn-empty { display: grid; justify-items: center; gap: 6px; padding: 22px 12px; border: 1.5px dashed #c3d0cb; border-radius: 16px; color: #666b80; font-size: 13px; text-align: center; }
.mn-empty b { color: #17343b; font-size: 15px; }
.mn-empty p { margin: 0; }
.mn-note-small { margin: 0; color: #8a94a0; font-size: 12px; text-align: center; }

@media (max-width: 860px) {
  .mn-hero { grid-template-columns: 1fr; padding: 24px 18px; }
  .mn-grid { grid-template-columns: 1fr; }
  .mn-card { padding: 18px 16px; }
  .mn-bill { grid-template-columns: auto minmax(0, 1fr) auto; }
  .mn-bill-btns { grid-column: 1 / -1; justify-content: flex-end; }
}
@media (prefers-reduced-motion: reduce) {
  .mn-rise, .mn-pulse, .mn-kicker i, .mn-bar-fill, .mn-flash { animation: none; }
}
`;

function QuickAdd({ now, onAdd }: { now: Date; onAdd: (item: Omit<SpendingEntry, 'id'>) => void }) {
  const [digits, setDigits] = useState('');
  const [category, setCategory] = useState<MoneyCategory>('groceries');
  const [note, setNote] = useState('');
  const [offset, setOffset] = useState(0);
  const [flash, setFlash] = useState<{ key: number; text: string } | null>(null);
  const amount = Number(digits) || 0;

  function press(key: string) {
    vibrate(6);
    if (key === '⌫') { setDigits((value) => value.slice(0, -1)); return; }
    setDigits((value) => {
      if (!value && key.startsWith('0')) return value;
      return (value + key).slice(0, 7);
    });
  }

  function save() {
    if (amount <= 0) return;
    onAdd({ title: note.trim() || catOf(category).label, category, amount, date: iso(addDays(now, -offset)) });
    vibrate(12);
    setFlash({ key: Date.now(), text: `−${money.format(amount)}` });
    setDigits('');
    setNote('');
  }

  return (
    <section className="mn-card mn-quick mn-rise" aria-label="Log spending">
      <div className="mn-head"><div><h2>Log spending</h2><p>Two taps and it is saved</p></div></div>
      <div className={`mn-amount ${amount ? '' : 'empty'}`} aria-live="polite">
        {flash && <span key={flash.key} className="mn-flash">{flash.text}</span>}
        ₹{amount.toLocaleString('en-IN')}
      </div>
      <div className="mn-cats">
        {CATS.map((item) => <button key={item.value} type="button" aria-pressed={category === item.value} className={`mn-cat ${category === item.value ? 'on' : ''}`} onClick={() => setCategory(item.value)}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
      </div>
      <div className="mn-pad">
        {KEYS.map((key) => <button key={key} type="button" className="mn-key" aria-label={key === '⌫' ? 'Delete last digit' : key} onClick={() => press(key)}>{key}</button>)}
      </div>
      <label className="mn-field">Note <span style={{ color: '#8a94a0', fontWeight: 500 }}>optional</span>
        <input value={note} maxLength={60} placeholder="For example, fuel refill" onChange={(event) => setNote(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); save(); } }} />
      </label>
      <div className="mn-seg">
        <button type="button" aria-pressed={offset === 0} className={offset === 0 ? 'on' : ''} onClick={() => setOffset(0)}>Today</button>
        <button type="button" aria-pressed={offset === 1} className={offset === 1 ? 'on' : ''} onClick={() => setOffset(1)}>Yesterday</button>
      </div>
      <button type="button" className="mn-submit" disabled={amount <= 0} onClick={save}>Add expense</button>
    </section>
  );
}

function BillForm({ now, onSave, onCancel }: { now: Date; onSave: (item: Omit<BillReminder, 'id'>) => void; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MoneyCategory>('mobile');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(iso(now));
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Number(amount) <= 0) return;
    onSave({ title: title.trim() || catOf(category).label, category, amount: Number(amount), dueDate, frequency });
  }

  return (
    <form className="mn-billform" onSubmit={submit}>
      <label className="mn-field">Payment name
        <input required value={title} maxLength={60} placeholder="For example, phone recharge" onChange={(event) => setTitle(event.target.value)} />
      </label>
      <div className="mn-two">
        <label className="mn-field">Type
          <select value={category} onChange={(event) => setCategory(event.target.value as MoneyCategory)}>{CATS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
        </label>
        <label className="mn-field">Amount (₹)
          <input required type="number" min="1" step="1" inputMode="numeric" value={amount} placeholder="0" onChange={(event) => setAmount(event.target.value)} />
        </label>
      </div>
      <div className="mn-two">
        <label className="mn-field">Next due date
          <input required type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label className="mn-field">Repeats
          <select value={frequency} onChange={(event) => setFrequency(event.target.value as BillFrequency)}>
            <option value="once">One time</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Every 3 months</option>
            <option value="yearly">Yearly</option>
          </select>
        </label>
      </div>
      <div className="mn-actions">
        <button type="button" className="mn-ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="mn-save">Save payment</button>
      </div>
    </form>
  );
}

export default function MoneyPanel({ spending, billReminders, monthlyBudget, onAddSpending, onRemoveSpending, onAddBill, onRemoveBill, onMarkPaid, onSetBudget, now }: {
  spending: SpendingEntry[];
  billReminders: BillReminder[];
  monthlyBudget: number;
  onAddSpending: (item: Omit<SpendingEntry, 'id'>) => void;
  onRemoveSpending: (id: string) => void;
  onAddBill: (item: Omit<BillReminder, 'id'>) => void;
  onRemoveBill: (id: string) => void;
  onMarkPaid: (id: string) => void;
  onSetBudget: (amount: number) => void;
  now: Date;
}) {
  const [showBillForm, setShowBillForm] = useState(false);
  const [editingLimit, setEditingLimit] = useState(false);
  const [limitInput, setLimitInput] = useState(monthlyBudget ? String(monthlyBudget) : '');
  const [showAll, setShowAll] = useState(false);

  const hasBudget = monthlyBudget > 0;
  const today = iso(now);
  const monthKey = today.slice(0, 7);
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthName = now.toLocaleDateString('en-IN', { month: 'long' });

  const snap = dailyMoneySnapshot(spending, billReminders, monthlyBudget, now);
  const monthSpending = useMemo(() => spending.filter((item) => item.date.startsWith(monthKey)), [spending, monthKey]);
  const todaySpent = monthSpending.filter((item) => item.date === today).reduce((total, item) => total + item.amount, 0);
  const dayAllowance = hasBudget ? Math.floor(Math.max(0, snap.availableAfterBills + todaySpent) / snap.daysLeft) : 0;
  const leftToday = dayAllowance - todaySpent;
  const shownLeft = useCountUp(Math.max(0, leftToday));
  const avgPerDay = Math.round(snap.spent / dayOfMonth);

  const spentFrac = hasBudget ? Math.min(1, snap.spent / monthlyBudget) : 0;
  const billFrac = hasBudget ? Math.min(1 - spentFrac, snap.reservedForBills / monthlyBudget) : 0;
  const overall = hasBudget ? (snap.spent + snap.reservedForBills) / monthlyBudget : 0;

  let note = 'Set a monthly limit and Śistu will tell you what is safe to spend each day.';
  let warn = false;
  if (hasBudget) {
    if (snap.overLimit > 0) {
      note = `You are ${money.format(snap.overLimit)} over your limit after bills. Pause non-essentials for now.`;
      warn = true;
    } else if (snap.spent === 0) {
      note = 'Log your first expense and Śistu will show your pace.';
    } else {
      const pace = snap.spent / dayOfMonth;
      const room = monthlyBudget - snap.reservedForBills;
      const crossDay = pace > 0 ? Math.ceil(room / pace) : Infinity;
      if (crossDay <= daysInMonth) {
        note = `At this pace you will cross your limit around ${crossDay} ${now.toLocaleDateString('en-IN', { month: 'short' })}.`;
        warn = true;
      } else {
        note = 'You are on track this month. Keep it up.';
      }
    }
  }

  const streakDays = useMemo(() => {
    if (!spending.length) return 0;
    const dates = new Set(spending.map((item) => item.date));
    const earliest = spending.reduce((min, item) => (item.date < min ? item.date : min), spending[0].date);
    let count = 0;
    for (let i = 0; i < 400; i++) {
      const key = iso(addDays(now, -i));
      if (key < earliest || dates.has(key)) break;
      count++;
    }
    return count;
  }, [spending, now]);

  const byCategory = CATS.map((item) => ({ ...item, total: monthSpending.filter((entry) => entry.category === item.value).reduce((sum, entry) => sum + entry.amount, 0) }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  const recent = monthSpending.slice().sort((a, b) => b.date.localeCompare(a.date));
  const visibleRecent = showAll ? recent : recent.slice(0, 6);
  const bills = [...billReminders].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  function saveLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSetBudget(Number(limitInput) || 0);
    setEditingLimit(false);
  }

  return (
    <section className="mn">
      <style>{css}</style>

      <div className="mn-hero mn-rise">
        <div>
          <span className="mn-kicker"><i />YOUR MONEY · {monthName.toUpperCase()}</span>
          <h1>{hasBudget ? 'Spend with a clear head.' : 'Know what is safe to spend.'}</h1>
          <p className={`mn-note ${warn ? 'warn' : ''}`}>{note}</p>

          {!hasBudget || editingLimit ? (
            <form className="mn-limit" onSubmit={saveLimit}>
              <div className="mn-limit-row">
                <span>₹</span>
                <input type="number" min="0" step="1" inputMode="numeric" value={limitInput} placeholder="Monthly limit" aria-label="Monthly spending limit in rupees" onChange={(event) => setLimitInput(event.target.value)} />
                <button type="submit">{hasBudget ? 'Save' : 'Set my limit'}</button>
              </div>
              <div className="mn-limit-chips">
                {LIMIT_CHIPS.map((value) => <button key={value} type="button" onClick={() => setLimitInput(String(value))}>{money.format(value)}</button>)}
              </div>
            </form>
          ) : (
            <button type="button" className="mn-edit" onClick={() => { setLimitInput(String(monthlyBudget)); setEditingLimit(true); }}>Monthly limit {money.format(monthlyBudget)} · Edit</button>
          )}

          <div className="mn-stats">
            <div className="mn-stat"><small>SPENT</small><b>{money.format(snap.spent)}</b></div>
            <div className="mn-stat"><small>FOR BILLS</small><b>{money.format(snap.reservedForBills)}</b></div>
            <div className="mn-stat"><small>AVG / DAY</small><b>{money.format(avgPerDay)}</b></div>
          </div>
          {streakDays > 1 && <span className="mn-streak">✦ {streakDays} no-spend days in a row</span>}
        </div>

        <div className="mn-ring">
          <svg viewBox="0 0 360 360" aria-hidden="true">
            <circle className="mn-ring-track" cx={C} cy={C} r={R} />
            {hasBudget && billFrac > 0 && <circle className="mn-ring-bills" cx={C} cy={C} r={R} strokeDasharray={`${billFrac * CIRC} ${CIRC}`} strokeDashoffset={-spentFrac * CIRC} transform={`rotate(-90 ${C} ${C})`} />}
            {hasBudget && spentFrac > 0 && <circle className={`mn-ring-spent ${overall > 1 ? 'mn-ring-over' : ''}`} cx={C} cy={C} r={R} strokeDasharray={`${spentFrac * CIRC} ${CIRC}`} transform={`rotate(-90 ${C} ${C})`} />}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const isToday = day === dayOfMonth;
              const [x1, y1] = point(index + 0.5, daysInMonth, R + (isToday ? 14 : 20));
              const [x2, y2] = point(index + 0.5, daysInMonth, R + (isToday ? 32 : 28));
              return <line key={day} className={`mn-day ${day < dayOfMonth ? 'past' : ''} ${isToday ? 'today' : ''}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
            })}
            {(() => {
              const [x, y] = point(dayOfMonth - 0.5, daysInMonth, R + 44);
              return <g><circle className="mn-pulse" cx={x} cy={y} r={5} /><circle cx={x} cy={y} r={5} fill="#d8f274" /></g>;
            })()}
          </svg>
          <div className="mn-center">
            {hasBudget ? <>
              <small>{leftToday >= 0 ? 'LEFT TODAY' : 'OVER TODAY BY'}</small>
              <b>{money.format(leftToday >= 0 ? shownLeft : Math.abs(leftToday))}</b>
              <span>of {money.format(dayAllowance)} for today</span>
            </> : <>
              <small>SAFE TO SPEND</small>
              <b>₹ —</b>
              <span>Set a limit to begin</span>
            </>}
          </div>
        </div>
      </div>

      <div className="mn-grid">
        <div className="mn-col">
          <QuickAdd now={now} onAdd={onAddSpending} />

          <section className="mn-card mn-rise" aria-label="Recent spending">
            <div className="mn-head"><div><h2>Recent spending</h2><p>{monthSpending.length} {monthSpending.length === 1 ? 'expense' : 'expenses'} in {monthName}</p></div></div>
            {recent.length ? <>
              <div className="mn-list">
                {visibleRecent.map((item) => {
                  const cat = catOf(item.category);
                  return (
                    <article className="mn-spend" key={item.id}>
                      <span className="mn-spend-icon" style={{ background: `${cat.color}33` }} aria-hidden="true">{cat.icon}</span>
                      <div><b>{item.title}</b><span className="d">{dayLabel(item.date, now)} · {cat.label}</span></div>
                      <b className="mn-spend-amt">{money.format(item.amount)}</b>
                      <button type="button" className="mn-x" aria-label={`Delete ${item.title} expense`} onClick={() => { if (window.confirm(`Delete the ${money.format(item.amount)} expense “${item.title}”?`)) onRemoveSpending(item.id); }}>×</button>
                    </article>
                  );
                })}
              </div>
              {recent.length > 6 && <button type="button" className="mn-more" onClick={() => setShowAll((open) => !open)}>{showAll ? 'Show less' : `Show all ${recent.length}`}</button>}
            </> : <div className="mn-empty"><b>Nothing logged yet</b><p>Use the number pad above to add your first expense.</p></div>}
          </section>
        </div>

        <div className="mn-col">
          <section className="mn-card mn-rise" aria-label="Upcoming payments">
            <div className="mn-head">
              <div><h2>Upcoming payments</h2><p>Recharge, insurance, rent and more</p></div>
              <button type="button" className="mn-add-btn" onClick={() => setShowBillForm((open) => !open)}>{showBillForm ? 'Close' : '+ Add'}</button>
            </div>
            {showBillForm && <BillForm now={now} onSave={(item) => { onAddBill(item); setShowBillForm(false); }} onCancel={() => setShowBillForm(false)} />}
            {bills.length ? <>
              <div className="mn-bills">
                {bills.map((bill) => {
                  const days = daysUntil(bill.dueDate, now);
                  const late = days < 0;
                  const due = new Date(`${bill.dueDate}T00:00:00`);
                  return (
                    <SwipeCard key={bill.id} radius={16} rightLabel="✓ Paid" leftLabel="Delete"
                      onSwipeRight={() => { onMarkPaid(bill.id); celebrateDone(); }}
                      onSwipeLeft={() => { if (window.confirm(`Delete the payment reminder for “${bill.title}”?`)) onRemoveBill(bill.id); }}>
                      <article className="mn-bill">
                        <div className={`mn-bill-date ${late ? 'late' : ''}`}><b>{due.getDate()}</b><span>{due.toLocaleDateString('en-IN', { month: 'short' })}</span></div>
                        <div className="mn-bill-info"><b>{bill.title}</b><span>{catOf(bill.category).label} · {frequencyText(bill.frequency)}</span><small className={late ? 'late' : ''}>{dueText(days)}</small></div>
                        <b className="mn-bill-amount">{money.format(bill.amount)}</b>
                        <div className="mn-bill-btns">
                          <button type="button" className="mn-paid" onClick={(event) => { onMarkPaid(bill.id); celebrateDone(event.clientX, event.clientY); }}>Paid</button>
                          <button type="button" className="mn-x" aria-label={`Delete ${bill.title}`} onClick={() => { if (window.confirm(`Delete the payment reminder for “${bill.title}”?`)) onRemoveBill(bill.id); }}>×</button>
                        </div>
                      </article>
                    </SwipeCard>
                  );
                })}
              </div>
              <p className="mn-hint">Swipe a payment right to mark it paid, left to delete it.</p>
            </> : !showBillForm && <div className="mn-empty"><b>No payments added</b><p>Add recharge, insurance or rent and Śistu will set the money aside and show when it is due.</p></div>}
          </section>

          <section className="mn-card mn-rise" aria-label="Where your money went">
            <div className="mn-head"><div><h2>Where it went</h2><p>{monthName} by category</p></div></div>
            {byCategory.length ? <div className="mn-bars">
              {byCategory.map((item) => (
                <div className="mn-bar" key={item.value}>
                  <div className="mn-bar-top"><span style={{ color: '#17343b', fontWeight: 700 }}>{item.icon} {item.label}</span><span>{money.format(item.total)} · {Math.round((item.total / snap.spent) * 100)}%</span></div>
                  <div className="mn-bar-track"><div className="mn-bar-fill" style={{ width: `${Math.round((item.total / snap.spent) * 100)}%`, background: item.color }} /></div>
                </div>
              ))}
            </div> : <div className="mn-empty"><b>No spending yet</b><p>Your categories will appear here as you log expenses.</p></div>}
          </section>
        </div>
      </div>

      <p className="mn-note-small">Your money details are saved in this browser on this device.</p>
    </section>
  );
}