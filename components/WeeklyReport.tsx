import type { BillReminder, Block, Log, MoneyCategory, SkipReason, SkipReasonLog, SpendingEntry } from '@/lib/types';
import { dateKey, daysAgo } from '@/lib/engine';
import { isoLocalDate } from '@/lib/timeExperiment';

const weekCss = `
.week-report { display: grid; gap: 16px; max-width: 760px; }
.week-head h1, .week-empty h1 { margin: 6px 0 4px; font-size: 26px; letter-spacing: -.035em; }
.week-head p, .week-empty p { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
.week-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.week-card { display: grid; gap: 6px; align-content: start; padding: 20px; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); box-shadow: 0 6px 20px #24284908; }
.week-card p { margin: 0; color: var(--muted); font-size: 13px; }
.week-label { color: var(--purple); font-size: 11px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.week-big { font-size: 34px; letter-spacing: -.04em; color: var(--ink); }
.week-note { padding-top: 8px; border-top: 1px solid var(--line); color: var(--ink) !important; }
.week-up { color: #14795a; font-weight: 700; }
.week-down { color: #b4472f; font-weight: 700; }
.week-tips ul { margin: 4px 0 0; padding-left: 18px; display: grid; gap: 8px; font-size: 14px; line-height: 1.5; }
.week-empty { padding: 28px; border: 1px dashed var(--line); border-radius: 18px; background: var(--surface); }
.week-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
@media (max-width: 640px) { .week-grid { grid-template-columns: 1fr; } .week-big { font-size: 30px; } }
`;

// ---------- Report logic ----------
interface TaskRate { id: string; title: string; done: number; possible: number; rate: number }

interface WeeklyReportData {
  hasData: boolean;
  habits: {
    done: number;
    total: number;
    percent: number;
    previousPercent: number | null;
    best: TaskRate | null;
    hardest: TaskRate | null;
  };
  topReason: { reason: SkipReason; count: number; taskTitle?: string } | null;
  money: {
    spent: number;
    previousSpent: number;
    topCategory: { category: MoneyCategory; amount: number } | null;
    billsDueSoon: BillReminder[];
  };
  tips: string[];
}

const reasonTips: Record<SkipReason, (task?: string) => string> = {
  too_early: (t) => `${t ? `“${t}”` : 'Some tasks'} often feel too early. Try moving it 30–60 minutes later.`,
  busy: (t) => `${t ? `“${t}”` : 'A task'} clashes with a busy time. Pick a slot that is usually free.`,
  low_energy: (t) => `${t ? `“${t}”` : 'A task'} is hard when you are tired. Do the smaller version on low-energy days.`,
  forgot: (t) => `${t ? `“${t}”` : 'A task'} gets forgotten. Put it right after something you already do every day.`,
};

function windowRates(blocks: Block[], log: Log, startTs: number, now: Date, from: number, length: number) {
  const rates = new Map<string, TaskRate>();
  for (const b of blocks) rates.set(b.id, { id: b.id, title: b.title, done: 0, possible: 0, rate: 0 });
  for (let i = from; i < from + length; i++) {
    const day = daysAgo(i, now);
    if (day.getTime() < startTs) continue;
    const entries = log[dateKey(day)] ?? {};
    for (const b of blocks) {
      const r = rates.get(b.id)!;
      r.possible += 1;
      if (entries[b.id] === 'done') r.done += 1;
    }
  }
  const list = [...rates.values()].map((r) => ({ ...r, rate: r.possible ? r.done / r.possible : 0 }));
  const done = list.reduce((t, r) => t + r.done, 0);
  const total = list.reduce((t, r) => t + r.possible, 0);
  return { list, done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

function sumSpending(spending: SpendingEntry[], now: Date, from: number, length: number) {
  const dates = new Set(Array.from({ length }, (_, i) => isoLocalDate(daysAgo(from + i, now))));
  const inRange = spending.filter((s) => dates.has(s.date));
  const byCategory = new Map<MoneyCategory, number>();
  for (const s of inRange) byCategory.set(s.category, (byCategory.get(s.category) ?? 0) + s.amount);
  const top = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    spent: inRange.reduce((t, s) => t + s.amount, 0),
    topCategory: top ? { category: top[0], amount: top[1] } : null,
  };
}

export function weeklyReport(
  blocks: Block[], log: Log, missReasons: SkipReasonLog, spending: SpendingEntry[],
  bills: BillReminder[], startTs: number, now = new Date()
): WeeklyReportData {
  const thisWeek = windowRates(blocks, log, startTs, now, 0, 7);
  const lastWeek = windowRates(blocks, log, startTs, now, 7, 7);

  // Only rank tasks that had at least 3 chances this week, so one day does not decide.
  const ranked = thisWeek.list.filter((r) => r.possible >= 3).sort((a, b) => b.rate - a.rate);
  const best = ranked[0] && ranked[0].done > 0 ? ranked[0] : null;
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : null;
  const hardest = worst && worst.rate < 0.6 && worst.id !== best?.id ? worst : null;

  const reasonCounts = new Map<SkipReason, number>();
  const reasonTasks = new Map<SkipReason, Map<string, number>>();
  for (let i = 0; i < 7; i++) {
    for (const [blockId, reason] of Object.entries(missReasons[dateKey(daysAgo(i, now))] ?? {})) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
      const m = reasonTasks.get(reason) ?? new Map<string, number>();
      m.set(blockId, (m.get(blockId) ?? 0) + 1);
      reasonTasks.set(reason, m);
    }
  }
  const topEntry = [...reasonCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  let topReason: WeeklyReportData['topReason'] = null;
  if (topEntry && topEntry[1] >= 2) {
    const taskId = [...(reasonTasks.get(topEntry[0])?.entries() ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0];
    topReason = { reason: topEntry[0], count: topEntry[1], taskTitle: blocks.find((b) => b.id === taskId)?.title };
  }

  const money = sumSpending(spending, now, 0, 7);
  const prevMoney = sumSpending(spending, now, 7, 7);
  const weekAheadIso = isoLocalDate(daysAgo(-7, now));
  const billsDueSoon = bills.filter((b) => b.dueDate <= weekAheadIso).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const tips: string[] = [];
  if (topReason) tips.push(reasonTips[topReason.reason](topReason.taskTitle));
  if (hardest) tips.push(`“${hardest.title}” was done ${hardest.done} of ${hardest.possible} days. Try shrinking it to a 5-minute version.`);
  if (billsDueSoon.length) tips.push(`${billsDueSoon.length} bill${billsDueSoon.length > 1 ? 's are' : ' is'} due within a week. Pay early so it is not forgotten.`);
  if (prevMoney.spent > 0 && money.spent > prevMoney.spent * 1.25) tips.push('You spent noticeably more than last week. Check the top category below.');
  if (!tips.length && thisWeek.total) tips.push('Nothing needs fixing this week. Keep the same routine.');

  return {
    hasData: thisWeek.total > 0 || money.spent > 0,
    habits: {
      done: thisWeek.done, total: thisWeek.total, percent: thisWeek.percent,
      previousPercent: lastWeek.total ? lastWeek.percent : null, best, hardest,
    },
    topReason,
    money: { spent: money.spent, previousSpent: prevMoney.spent, topCategory: money.topCategory, billsDueSoon },
    tips: tips.slice(0, 3),
  };
}

// ---------- Screen ----------
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const categoryName: Record<MoneyCategory, string> = {
  petrol: 'Fuel', mobile: 'Mobile', insurance: 'Insurance', bills: 'Bills',
  groceries: 'Groceries', health: 'Health', home: 'Home', other: 'Other',
};
const reasonName: Record<SkipReason, string> = {
  too_early: 'Too early', busy: 'Busy', low_energy: 'Low energy', forgot: 'Forgot',
};

export default function WeeklyReport({ blocks, log, missReasons, spending, billReminders, startTs, now, onOpenDay, onOpenMoney }: {
  blocks: Block[]; log: Log; missReasons: SkipReasonLog; spending: SpendingEntry[]; billReminders: BillReminder[];
  startTs: number; now: Date; onOpenDay: () => void; onOpenMoney: () => void;
}) {
  const r = weeklyReport(blocks, log, missReasons, spending, billReminders, startTs, now);
  const diff = r.habits.previousPercent === null ? null : r.habits.percent - r.habits.previousPercent;
  const moneyDiff = r.money.spent - r.money.previousSpent;

  if (!r.hasData) {
    return (
      <section className="week-report week-empty" aria-label="Weekly report">
        <style>{weekCss}</style>
        <span className="eyebrow">YOUR WEEK</span>
        <h1>Your report will appear here</h1>
        <p>Mark a few tasks as done and log an expense. After a day or two, this page will show what is working and what to change.</p>
        <div className="week-actions">
          <button className="button-primary" onClick={onOpenDay}>Go to My day</button>
          <button className="button-secondary" onClick={onOpenMoney}>Open Money</button>
        </div>
      </section>
    );
  }

  return (
    <section className="week-report" aria-label="Weekly report">
      <style>{weekCss}</style>
      <div className="week-head">
        <span className="eyebrow">LAST 7 DAYS</span>
        <h1>Your week in short</h1>
        <p>Simple facts from your own tasks and spending.</p>
      </div>

      <div className="week-grid">
        <article className="week-card">
          <span className="week-label">Habits</span>
          <strong className="week-big">{r.habits.percent}%</strong>
          <p>{r.habits.done} of {r.habits.total} tasks done</p>
          {diff !== null && <small className={diff >= 0 ? 'week-up' : 'week-down'}>{diff === 0 ? 'Same as last week' : `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)}% vs last week`}</small>}
          {r.habits.best && <p className="week-note">Best: <b>{r.habits.best.title}</b> ({r.habits.best.done}/{r.habits.best.possible} days)</p>}
          {r.habits.hardest && <p className="week-note">Hardest: <b>{r.habits.hardest.title}</b> ({r.habits.hardest.done}/{r.habits.hardest.possible} days)</p>}
          {r.topReason && <p className="week-note">Most common reason for skipping: <b>{reasonName[r.topReason.reason]}</b> ({r.topReason.count} times)</p>}
        </article>

        <article className="week-card">
          <span className="week-label">Money</span>
          <strong className="week-big">{inr.format(r.money.spent)}</strong>
          <p>spent in 7 days</p>
          {r.money.previousSpent > 0 && <small className={moneyDiff <= 0 ? 'week-up' : 'week-down'}>{moneyDiff === 0 ? 'Same as last week' : `${moneyDiff > 0 ? '▲ ' : '▼ '}${inr.format(Math.abs(moneyDiff))} vs last week`}</small>}
          {r.money.topCategory && <p className="week-note">Most spent on: <b>{categoryName[r.money.topCategory.category]}</b> ({inr.format(r.money.topCategory.amount)})</p>}
          {r.money.billsDueSoon.length > 0 && <p className="week-note">Bills due soon: <b>{r.money.billsDueSoon.map((b) => b.title).join(', ')}</b></p>}
        </article>
      </div>

      {r.tips.length > 0 && (
        <article className="week-card week-tips">
          <span className="week-label">What to try next</span>
          <ul>{r.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
        </article>
      )}
    </section>
  );
}