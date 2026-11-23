'use client';

import { useMemo, useState, type FormEvent } from 'react';
import type { BillFrequency, BillReminder, MoneyCategory, SpendingEntry } from '@/lib/types';
import { dailyMoneySnapshot } from '@/lib/money';

const categories: { value: MoneyCategory; label: string }[] = [
  { value: 'petrol', label: 'Petrol / fuel' },
  { value: 'mobile', label: 'Mobile recharge' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'bills', label: 'Bills' },
  { value: 'groceries', label: 'Groceries' },
  { value: 'health', label: 'Health / medicine' },
  { value: 'home', label: 'Home' },
  { value: 'other', label: 'Other' },
];

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const todayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dateLabel = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const categoryName = (value: MoneyCategory) => categories.find((category) => category.value === value)?.label ?? 'Other';

function SpendingForm({ onSave, onCancel, now }: { onSave: (item: Omit<SpendingEntry, 'id'>) => void; onCancel: () => void; now: Date }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MoneyCategory>('petrol');
  const [amount, setAmount] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Number(amount) <= 0) return;
    onSave({ title: title.trim() || categoryName(category), category, amount: Number(amount), date: todayKey(now) });
  }
  return <form className="money-form" onSubmit={submit}>
    <label>Description<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Example: fuel refill" maxLength={60} /></label>
    <div className="money-form-row"><label>Type<select value={category} onChange={(event) => setCategory(event.target.value as MoneyCategory)}>{categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Amount (₹)<input type="number" min="1" step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" /></label></div>
    <div className="money-form-actions"><button className="button-secondary" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save expense</button></div>
  </form>;
}

function BillForm({ onSave, onCancel, now }: { onSave: (item: Omit<BillReminder, 'id'>) => void; onCancel: () => void; now: Date }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<MoneyCategory>('mobile');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(todayKey(now));
  const [frequency, setFrequency] = useState<BillFrequency>('monthly');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Number(amount) <= 0) return;
    onSave({ title: title.trim() || categoryName(category), category, amount: Number(amount), dueDate, frequency });
  }
  return <form className="money-form" onSubmit={submit}>
    <label>Payment name<input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Example: phone recharge" maxLength={60} /></label>
    <div className="money-form-row"><label>Type<select value={category} onChange={(event) => setCategory(event.target.value as MoneyCategory)}>{categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Expected amount (₹)<input type="number" min="1" step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" /></label></div>
    <div className="money-form-row"><label>Next due date<input required type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label><label>Repeats<select value={frequency} onChange={(event) => setFrequency(event.target.value as BillFrequency)}><option value="once">One time</option><option value="monthly">Monthly</option><option value="quarterly">Every 3 months</option><option value="yearly">Yearly</option></select></label></div>
    <div className="money-form-actions"><button className="button-secondary" type="button" onClick={onCancel}>Cancel</button><button className="button-primary" type="submit">Save payment</button></div>
  </form>;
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
  const [form, setForm] = useState<'spend' | 'bill' | null>(null);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(monthlyBudget ? String(monthlyBudget) : '');
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthSpending = useMemo(() => spending.filter((item) => item.date.startsWith(monthKey)), [spending, monthKey]);
  const moneySnapshot = dailyMoneySnapshot(spending, billReminders, monthlyBudget, now);
  const spent = moneySnapshot.spent;
  const upcoming = [...billReminders].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const today = todayKey(now);
  const nextWeek = todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
  const dueSoon = upcoming.filter((item) => item.dueDate >= today && item.dueDate <= nextWeek).length;
  const monthName = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const budgetProgress = monthlyBudget ? Math.min(100, Math.round(((spent + moneySnapshot.reservedForBills) / monthlyBudget) * 100)) : 0;

  function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSetBudget(Number(budgetInput) || 0);
    setEditingBudget(false);
  }

  return <section className="money-page">
    <div className="money-title-row"><div><span className="eyebrow">YOUR MONEY</span><h1>Monthly expenses</h1><p>{monthName}</p></div><div className="money-actions"><button className="button-secondary" onClick={() => setForm(form === 'spend' ? null : 'spend')}>＋ Log spending</button><button className="button-primary" onClick={() => setForm(form === 'bill' ? null : 'bill')}>＋ Add payment</button></div></div>

    {form && <section className="money-form-card"><div className="money-form-heading"><h2>{form === 'spend' ? 'Record spending' : 'Add a payment reminder'}</h2><button className="close-form" aria-label="Close form" onClick={() => setForm(null)}>×</button></div>{form === 'spend' ? <SpendingForm now={now} onSave={(item) => { onAddSpending(item); setForm(null); }} onCancel={() => setForm(null)} /> : <BillForm now={now} onSave={(item) => { onAddBill(item); setForm(null); }} onCancel={() => setForm(null)} />}</section>}

    <div className="money-summary-grid">
      <section className="money-summary-card spent-summary"><span className="summary-label">SPENT THIS MONTH</span><strong>{money.format(spent)}</strong><small>{monthSpending.length} recorded {monthSpending.length === 1 ? 'expense' : 'expenses'}</small></section>
      <section className="money-summary-card budget-summary"><div className="budget-heading"><span className="summary-label">MONTHLY LIMIT</span><button type="button" aria-label={monthlyBudget ? 'Edit monthly limit' : 'Set monthly limit'} onClick={() => { setBudgetInput(monthlyBudget ? String(monthlyBudget) : ''); setEditingBudget((value) => !value); }}><span aria-hidden="true">{monthlyBudget ? '✎' : '+'}</span>{monthlyBudget ? 'Edit' : 'Set limit'}</button></div>{editingBudget ? <form className="budget-form" onSubmit={saveBudget}><label className="sr-only" htmlFor="monthly-budget">Monthly spending limit in rupees</label><span>₹</span><input id="monthly-budget" type="number" min="0" step="1" value={budgetInput} onChange={(event) => setBudgetInput(event.target.value)} placeholder="Enter limit" autoFocus /><button type="submit">Save</button></form> : <><strong>{monthlyBudget ? money.format(monthlyBudget) : 'Not set'}</strong><small>{monthlyBudget ? `${money.format(Math.max(0, moneySnapshot.availableAfterBills))} left after listed bills` : 'Set a limit to track spending'}</small>{monthlyBudget > 0 && <div className="budget-track"><span className={budgetProgress >= 100 ? 'over-budget' : ''} style={{ width: `${budgetProgress}%` }} /></div>}</>}</section>
      <section className="money-summary-card due-summary"><span className="summary-label">PAYMENTS DUE SOON</span><strong>{dueSoon}</strong><small>{dueSoon === 1 ? 'payment due in 7 days' : 'payments due in 7 days'}</small></section>
      <section className="money-summary-card daily-safe-summary"><span className="summary-label">SAFE TO SPEND / DAY</span><strong>{moneySnapshot.safePerDay === null ? 'Set limit' : money.format(moneySnapshot.safePerDay)}</strong><small>{moneySnapshot.safePerDay === null ? 'Add a monthly limit for a daily guide' : moneySnapshot.overLimit ? `${money.format(moneySnapshot.overLimit)} over after bills` : `${moneySnapshot.daysLeft} days · bills set aside`}</small></section>
    </div>

    <div className="money-lists-grid">
      <section className="money-list-card"><div className="money-list-heading"><div><h2>Upcoming payments</h2><p>Recharge, insurance, bills and more</p></div><span className="list-count">{upcoming.length}</span></div>
        {upcoming.length ? <div className="money-list">{upcoming.map((bill) => {
          const overdue = bill.dueDate < todayKey(now);
          const dueToday = bill.dueDate === todayKey(now);
          return <article className="bill-row" key={bill.id}><div className={`bill-date ${overdue ? 'is-overdue' : ''}`}><b>{new Date(`${bill.dueDate}T00:00:00`).getDate()}</b><span>{new Date(`${bill.dueDate}T00:00:00`).toLocaleDateString('en-IN', { month: 'short' })}</span></div><div className="bill-info"><b>{bill.title}</b><span>{categoryName(bill.category)} · {bill.frequency === 'once' ? 'One time' : bill.frequency === 'monthly' ? 'Monthly' : bill.frequency === 'quarterly' ? 'Every 3 months' : 'Yearly'}</span><small className={overdue ? 'overdue-text' : ''}>{overdue ? 'Overdue' : dueToday ? 'Due today' : `Due ${dateLabel(bill.dueDate)}`}</small></div><b className="bill-amount">{money.format(bill.amount)}</b><div className="bill-controls"><button className="paid-button" onClick={() => onMarkPaid(bill.id)}>Paid</button><button className="remove-money-button" aria-label={`Delete ${bill.title}`} onClick={() => { if (window.confirm(`Delete the payment reminder for “${bill.title}”?`)) onRemoveBill(bill.id); }}>×</button></div></article>;
        })}</div> : <div className="money-empty"><span>+</span><b>No payments added</b><p>Add recharge, insurance, rent, or a bill and Sistu will show when it’s due.</p><button onClick={() => setForm('bill')}>Add your first payment</button></div>}
      </section>

      <section className="money-list-card"><div className="money-list-heading"><div><h2>Spending this month</h2><p>Log fuel, groceries, and other purchases</p></div><span className="list-count">{monthSpending.length}</span></div>
        {monthSpending.length ? <div className="money-list">{monthSpending.slice().sort((a, b) => b.date.localeCompare(a.date)).map((item) => <article className="spend-row" key={item.id}><span className={`spend-category category-${item.category}`}>{item.category === 'petrol' ? 'Fuel' : item.category === 'mobile' ? 'Mobile' : item.category === 'insurance' ? 'Insurance' : item.category === 'bills' ? 'Bill' : item.category === 'groceries' ? 'Groceries' : item.category === 'health' ? 'Health' : item.category === 'home' ? 'Home' : 'Other'}</span><div className="spend-info"><b>{item.title}</b><span>{dateLabel(item.date)}</span></div><b className="spend-amount">{money.format(item.amount)}</b><button className="remove-money-button" aria-label={`Delete ${item.title} expense`} onClick={() => { if (window.confirm(`Delete the ${money.format(item.amount)} expense “${item.title}”?`)) onRemoveSpending(item.id); }}>×</button></article>)}</div> : <div className="money-empty"><span>₹</span><b>No spending recorded yet</b><p>Log a fuel fill or another expense to see where your money goes this month.</p><button onClick={() => setForm('spend')}>Log your first expense</button></div>}
      </section>
    </div>
    <p className="money-privacy-note">Your money details are saved in this browser on this device.</p>
  </section>;
}
