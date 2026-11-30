
'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSistu, useHydrated } from '@/store/useSistu';
import { TEMPLATES } from '@/lib/templates';
import {
  dateKey,
  daysAgo,
  fmt,
  nowAndNext,
  streak,
  shouldUseTiny,
  stats,
  toMin,
} from '@/lib/engine';
import { useAlarm } from '@/lib/useAlarm';

import MoneyPanel from '@/components/MoneyPanel';
import FocusSprint from '@/components/FocusSprint';
import TimeExperimentPanel from '@/components/TimeExperimentPanel';
import LeaveHomeCountdown from '@/components/LeaveHomeCountdown';
import AuthGate from '@/components/AuthGate';
import WeeklyReport from '@/components/WeeklyReport';
import Celebration from '@/components/Celebration';
import DayOrbit, {
  OrbitToggle,
  type OrbitView,
} from '@/components/DayOrbit';
import SwipeCard from '@/components/SwipeCard';
import FxLayer from '@/components/FxLayer';
import FocusExtras from '@/components/FocusExtras';

import { celebrateDone, vibrate } from '@/lib/feedback';
import { experimentDayIndex } from '@/lib/timeExperiment';
import { dailyMoneySnapshot } from '@/lib/money';

import type {
  BillReminder,
  Kind,
  SkipReason,
  SpendingEntry,
} from '@/lib/types';

const kinds: { value: Kind; label: string }[] = [
  { value: 'life', label: 'Personal' },
  { value: 'health', label: 'Health' },
  { value: 'work', label: 'Work' },
  { value: 'study', label: 'Study' },
];

const skipReasonOptions: { value: SkipReason; label: string }[] = [
  { value: 'too_early', label: 'Too early' },
  { value: 'busy', label: 'Busy' },
  { value: 'low_energy', label: 'Low energy' },
  { value: 'forgot', label: 'Forgot' },
];

const skipReasonAdvice: Record<SkipReason, string> = {
  too_early: 'Try comparing two time slots before changing your routine.',
  busy: 'A different time may fit your day better. You can test two slots.',
  low_energy: 'When this task comes up, try its smaller version to get started.',
  forgot: 'Keep this task at a time you already check your phone.',
};

const moneyFormat = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function daysUntil(date: string, now: Date) {
  const due = new Date(`${date}T00:00:00`);
  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  return Math.round(
    (due.getTime() - today.getTime()) / 86400000
  );
}

function suggestedTime(now: Date) {
  const date = new Date(now);

  date.setMinutes(
    Math.ceil((date.getMinutes() + 10) / 15) * 15,
    0,
    0
  );

  return `${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes()
  ).padStart(2, '0')}`;
}

function TaskForm({
  defaultTime,
  onSave,
  onCancel,
}: {
  defaultTime: string;
  onSave: (
    title: string,
    time: string,
    kind: Kind,
    len?: string
  ) => void;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(defaultTime);
  const [kind, setKind] = useState<Kind>('life');
  const [duration, setDuration] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanTitle = title.trim();

    if (!cleanTitle) return;

    onSave(cleanTitle, time, kind, duration || undefined);
    setTitle('');
  }

  return (
    <form className="task-form" onSubmit={submit}>
      <label className="form-title">
        Task name
        <input
          maxLength={80}
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="For example, take a walk"
        />
      </label>

      <div className="form-row">
        <label>
          Time
          <input
            required
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
        </label>

        <label>
          Category
          <select
            value={kind}
            onChange={(event) =>
              setKind(event.target.value as Kind)
            }
          >
            {kinds.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Duration <span className="optional-label">optional</span>
          <select
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
          >
            <option value="">Not set</option>
            {[5, 10, 15, 20, 30, 45, 60, 90].map((minutes) => (
              <option key={minutes} value={`${minutes} min`}>
                {minutes} min
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="form-actions">
        {onCancel && (
          <button
            className="button-secondary"
            type="button"
            onClick={onCancel}
          >
            Cancel
          </button>
        )}

        <button className="button-primary" type="submit">
          Add task
        </button>
      </div>
    </form>
  );
}

function HomeContent() {
  const hydrated = useHydrated();

  const {
    blocks,
    log,
    missReasons,
    later,
    laterDate,
    startTs,
    applyTemplate,
    addBlock,
    removeBlock,
    updateBlockTime,
    mark,
    recordSkipReason,
    clearDayProgress,
    snooze,
    spending,
    billReminders,
    monthlyBudget,
    addSpending,
    removeSpending,
    addBillReminder,
    removeBillReminder,
    markBillPaid,
    setMonthlyBudget,
    timeExperiment,
    startTimeExperiment,
    clearTimeExperiment,
  } = useSistu();

  const [now, setNow] = useState<Date | null>(null);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [section, setSection] = useState<'day' | 'week' | 'money'>('day');
  const [view, setView] = useState<OrbitView>('orbit');
  const [toolsOpen, setToolsOpen] = useState(false);

  const [dismissedSuggestionId, setDismissedSuggestionId] =
    useState<string | null>(null);

  const [skipPrompt, setSkipPrompt] = useState<{
    blockId: string;
    title: string;
    dayKey: string;
  } | null>(null);

  const [rescueOpen, setRescueOpen] = useState(false);

  const [rescueSelection, setRescueSelection] = useState<{
    blockId: string;
    dayKey: string;
  } | null>(null);

  const timeExperimentRef = useRef<HTMLDivElement>(null);
  const scheduleRef = useRef<HTMLElement>(null);

  const experimentDay =
    now && timeExperiment
      ? experimentDayIndex(timeExperiment.startDate, now)
      : -1;

  const experimentIsActive = Boolean(
    timeExperiment &&
    experimentDay >= 0 &&
    experimentDay < 14
  );

  const timedBlocks = useMemo(
    () =>
      experimentIsActive && timeExperiment
        ? blocks.map((block) =>
            block.id === timeExperiment.blockId
              ? {
                  ...block,
                  time:
                    experimentDay % 2 === 0
                      ? timeExperiment.timeA
                      : timeExperiment.timeB,
                }
              : block
          )
        : blocks,
    [blocks, experimentDay, experimentIsActive, timeExperiment]
  );

  const todayKey = now ? dateKey(now) : '';

  const activeLater = useMemo(
    () => (laterDate === todayKey ? later : {}),
    [later, laterDate, todayKey]
  );

  useEffect(() => {
    const updateTime = () => setNow(new Date());

    updateTime();

    const id = setInterval(updateTime, 30000);

    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!rescueOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRescueOpen(false);
      }
    };

    window.addEventListener('keydown', closeOnEscape);

    return () =>
      window.removeEventListener('keydown', closeOnEscape);
  }, [rescueOpen]);

  const doneIds = useMemo(() => {
    if (!now) return new Set<string>();

    return new Set(
      Object.keys(log[dateKey(now)] ?? {})
    );
  }, [log, now]);

  useAlarm(timedBlocks, doneIds, activeLater);

  if (!hydrated || !now) return null;

  const tabOrder = ['day', 'week', 'money'] as const;

  const swipeTab = (direction: 1 | -1) => {
    setSection((current) => {
      const nextIndex = Math.min(
        2,
        Math.max(0, tabOrder.indexOf(current) + direction)
      );

      return tabOrder[nextIndex];
    });
  };

  const topbar = (
    <>
      <FxLayer onSwipeTab={swipeTab} />

      <header className="topbar">
        <a className="brand" href="#" aria-label="Sistu home">
          <span className="brand-mark">s</span>
          <span>śistu</span>
        </a>

        <nav className="main-nav" aria-label="Main sections">
          <button
            className={section === 'day' ? 'active' : ''}
            onClick={() => setSection('day')}
          >
            My day
          </button>

          <button
            className={section === 'week' ? 'active' : ''}
            onClick={() => setSection('week')}
          >
            Week
          </button>

          <button
            className={section === 'money' ? 'active' : ''}
            onClick={() => setSection('money')}
          >
            Money
          </button>
        </nav>
      </header>
    </>
  );

  if (section === 'week') {
    return (
      <main className="app-shell dashboard-shell">
        {topbar}

        <WeeklyReport
          blocks={blocks}
          log={log}
          missReasons={missReasons}
          spending={spending}
          billReminders={billReminders}
          startTs={startTs}
          now={now}
          onOpenDay={() => setSection('day')}
          onOpenMoney={() => setSection('money')}
        />
      </main>
    );
  }

  if (section === 'money') {
    return (
      <main className="app-shell dashboard-shell">
        {topbar}

        <MoneyPanel
          spending={spending}
          billReminders={billReminders}
          monthlyBudget={monthlyBudget}
          onAddSpending={(item: Omit<SpendingEntry, 'id'>) =>
            addSpending(item)
          }
          onRemoveSpending={removeSpending}
          onAddBill={(bill: Omit<BillReminder, 'id'>) =>
            addBillReminder(bill)
          }
          onRemoveBill={removeBillReminder}
          onMarkPaid={markBillPaid}
          onSetBudget={setMonthlyBudget}
          now={now}
        />
      </main>
    );
  }

  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const addTask = (
    title: string,
    time: string,
    kind: Kind,
    len?: string
  ) => {
    addBlock({ title, time, kind, len });
    setShowTaskForm(false);
  };

  const markDone = (
    id: string,
    point?: { clientX: number; clientY: number }
  ) => {
    mark(id, 'done');
    celebrateDone(point?.clientX, point?.clientY);
  };

  if (!blocks.length) {
    return (
      <main className="app-shell onboarding-shell">
        {topbar}

        <section className="welcome-copy">
          <span className="eyebrow">GET STARTED</span>
          <h1>Build your daily plan</h1>
          <p>
            Choose a simple daily habit for your health and discipline.
            Add a medicine reminder only if you want one; the app does not
            prescribe medicine.
          </p>
        </section>

        <section
          className="builder-card"
          aria-label="Add your first daily task"
        >
          <div className="card-heading">
            <div>
              <span className="step-label">YOUR FIRST TASK</span>
              <h2>Add a task</h2>
            </div>
            <span className="step-number">01</span>
          </div>

          <TaskForm
            defaultTime={suggestedTime(now)}
            onSave={addTask}
          />
        </section>

        <section className="starter-section" aria-label="Sample routines">
          <div className="starter-heading">
            <h2>Or start with a sample plan</h2>
            <span>You can add more tasks later</span>
          </div>

          <div className="starter-list">
            {Object.entries(TEMPLATES).map(([key, template]) => (
              <button
                key={key}
                className="starter-option"
                onClick={() => {
                  applyTemplate(key);

                  if ('Notification' in window) {
                    Notification.requestPermission();
                  }
                }}
              >
                <span className="starter-dot" aria-hidden="true" />

                <span className="starter-text">
                  <b>{template.name}</b>
                  <small>{template.desc}</small>
                </span>

                <span className="starter-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  const moneySnapshot = dailyMoneySnapshot(
    spending,
    billReminders,
    monthlyBudget,
    now
  );

  const nearestBill = [...billReminders].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate)
  )[0];

  const nearestBillDays = nearestBill
    ? daysUntil(nearestBill.dueDate, now)
    : null;

  const nearestBillTiming =
    nearestBillDays === null
      ? ''
      : nearestBillDays < 0
        ? `overdue by ${Math.abs(nearestBillDays)} days`
        : nearestBillDays === 0
          ? 'due today'
          : nearestBillDays === 1
            ? 'due tomorrow'
            : `due in ${nearestBillDays} days`;

  const laterMap = activeLater;

  const { pending, upcoming } = nowAndNext(
    timedBlocks,
    log,
    laterMap,
    now
  );

  const scheduledCurrent = pending ?? upcoming;
  const todayLog = log[todayKey] ?? {};

  const rescueCurrent =
    rescueSelection?.dayKey === todayKey
      ? timedBlocks.find(
          (block) =>
            block.id === rescueSelection.blockId &&
            !todayLog[block.id]
        )
      : undefined;

  const current = rescueCurrent ?? scheduledCurrent;
  const isRescuePick = Boolean(rescueCurrent);

  const rescueCandidates = timedBlocks
    .filter((block) => !todayLog[block.id])
    .sort(
      (a, b) =>
        Number(Boolean(b.critical)) -
          Number(Boolean(a.critical)) ||
        Number(b.kind === 'health') -
          Number(a.kind === 'health') ||
        a.time.localeCompare(b.time)
    );

  const tiny = current
    ? shouldUseTiny(current, log, startTs, now)
    : false;

  const todayStats = stats(blocks, log, now);

  const sorted = [...timedBlocks].sort((a, b) =>
    a.time.localeCompare(b.time)
  );

  const progress = todayStats.total
    ? Math.round((todayStats.done / todayStats.total) * 100)
    : 0;

  const frictionInsight = (() => {
    const counts: Record<SkipReason, number> = {
      too_early: 0,
      busy: 0,
      low_energy: 0,
      forgot: 0,
    };

    const taskCounts: Partial<
      Record<SkipReason, Record<string, number>>
    > = {};

    for (let dayIndex = 0; dayIndex < 14; dayIndex++) {
      const key = dateKey(daysAgo(dayIndex, now));

      Object.entries(missReasons[key] ?? {}).forEach(
        ([blockId, reason]) => {
          counts[reason] += 1;

          const byTask =
            taskCounts[reason] ?? (taskCounts[reason] = {});

          byTask[blockId] = (byTask[blockId] ?? 0) + 1;
        }
      );
    }

    const top = skipReasonOptions
      .map((option) => ({
        ...option,
        count: counts[option.value],
      }))
      .sort((a, b) => b.count - a.count)[0];

    const topTaskId = Object.entries(
      taskCounts[top.value] ?? {}
    ).sort((a, b) => b[1] - a[1])[0]?.[0];

    const taskTitle = blocks.find(
      (block) => block.id === topTaskId
    )?.title;

    return top.count >= 2
      ? { ...top, taskTitle }
      : null;
  })();

  const frictionNeedsTimeTest =
    frictionInsight?.value === 'too_early' ||
    frictionInsight?.value === 'busy';

  const frictionActionText = frictionNeedsTimeTest
    ? timeExperiment
      ? 'View time test'
      : 'Test two times'
    : 'Review your plan';

  const onFrictionAction = () => {
    if (frictionNeedsTimeTest) {
      setToolsOpen(true);

      window.setTimeout(() => {
        timeExperimentRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 120);
    } else {
      scheduleRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  };

  const missedRecently = current
    ? Array.from({ length: 7 }, (_, index) =>
        daysAgo(index + 1, now)
      ).filter((day) => {
        if (day.getTime() < startTs) return false;

        return log[dateKey(day)]?.[current.id] !== 'done';
      }).length
    : 0;

  const isMedicineTask = current
    ? /meds?|medicine|medication|tablet|pill|dose|prescription|insulin/i.test(
        current.title
      )
    : false;

  const currentMinute = current
    ? toMin(
        laterMap[current.id] !== undefined
          ? `${String(
              Math.floor(laterMap[current.id] / 60) % 24
            ).padStart(2, '0')}:${String(
              laterMap[current.id] % 60
            ).padStart(2, '0')}`
          : current.time
      )
    : 0;

  const suggestedMinute = Math.max(
    currentMinute + 60,
    pending
      ? now.getHours() * 60 + now.getMinutes() + 30
      : currentMinute + 60
  );

  const canSuggestTime = Boolean(
    current &&
      !timeExperiment &&
      !current.critical &&
      !isMedicineTask &&
      missedRecently >= 3 &&
      suggestedMinute <= 22 * 60 &&
      dismissedSuggestionId !== current.id
  );

  const suggestedTimeLabel = `${String(
    Math.floor(suggestedMinute / 60)
  ).padStart(2, '0')}:${String(
    suggestedMinute % 60
  ).padStart(2, '0')}`;

  return (
    <main className="app-shell dashboard-shell">
      {topbar}

      <Celebration
        done={todayStats.done}
        total={todayStats.total}
        streakDays={streak(blocks, log, startTs, now)}
      />

      <section className="day-heading">
        <div>
          <span className="eyebrow">YOUR DAILY PLAN</span>

          <h1>
            {now.getHours() < 12
              ? 'Good morning'
              : now.getHours() < 18
                ? 'Good afternoon'
                : 'Good evening'}
          </h1>

          <p>{dateLabel} · One step at a time</p>
        </div>

        <div className="streak-pill">
          <span aria-hidden="true">✦</span>
          <b>{streak(blocks, log, startTs, now)}</b>
          <small>day streak</small>
        </div>
      </section>

      <section
        className="progress-card"
        aria-label={`${todayStats.done} of ${todayStats.total} tasks complete`}
      >
        <div className="progress-copy">
          <div>
            <b>Today’s progress</b>
            <span>
              {todayStats.done} of {todayStats.total} tasks done
            </span>
          </div>

          <div className="progress-actions">
            <strong>{progress}%</strong>

            {(todayStats.done > 0 || todayStats.skipped > 0) && (
              <button
                className="progress-reset"
                onClick={() => {
                  if (
                    window.confirm(
                      'Clear today’s Done and Skipped marks? Your daily tasks will stay in the plan.'
                    )
                  ) {
                    const key = dateKey(now);

                    clearDayProgress(key);

                    if (skipPrompt?.dayKey === key) {
                      setSkipPrompt(null);
                    }

                    if (rescueSelection?.dayKey === key) {
                      setRescueSelection(null);
                    }
                  }
                }}
              >
                Reset today
              </button>
            )}
          </div>
        </div>

        <div className="progress-track">
          <span style={{ width: `${progress}%` }} />
        </div>
      </section>

      {skipPrompt && (
        <section
          className="skip-reason-card"
          aria-labelledby="skip-reason-title"
        >
          <div className="skip-reason-copy">
            <span>QUICK CHECK-IN · OPTIONAL</span>

            <b id="skip-reason-title">
              What got in the way of “{skipPrompt.title}”?
            </b>

            <small>
              Your answers help Sistu spot a better daily rhythm.
            </small>
          </div>

          <div className="skip-reason-options">
            {skipReasonOptions.map((option) => (
              <button
                className="skip-reason-option"
                key={option.value}
                onClick={() => {
                  recordSkipReason(
                    skipPrompt.dayKey,
                    skipPrompt.blockId,
                    option.value
                  );

                  setSkipPrompt(null);
                }}
              >
                {option.label}
              </button>
            ))}

            <button
              className="skip-reason-dismiss"
              onClick={() => setSkipPrompt(null)}
            >
              Not now
            </button>
          </div>
        </section>
      )}

      {showTaskForm && (
        <section
          className="builder-card dashboard-builder"
          aria-label="Add a daily task"
        >
          <div className="card-heading">
            <div>
              <span className="step-label">NEW DAILY TASK</span>
              <h2>Add to your plan</h2>
            </div>

            <span className="step-number">+</span>
          </div>

          <TaskForm
            defaultTime={suggestedTime(now)}
            onSave={addTask}
            onCancel={() => setShowTaskForm(false)}
          />
        </section>
      )}

      <div className="dashboard-grid">
        <SwipeCard
          disabled={!current}
          onSwipeRight={() => {
            if (!current) return;

            markDone(current.id);

            if (isRescuePick) {
              setRescueSelection(null);
            }
          }}
          onSwipeLeft={() => {
            if (!current) return;

            mark(current.id, 'skip');
            vibrate(10);

            setSkipPrompt({
              blockId: current.id,
              title: current.title,
              dayKey: todayKey,
            });

            if (isRescuePick) {
              setRescueSelection(null);
            }
          }}
        >
          <section className="focus-panel" aria-live="polite">
            {current ? (
              <>
                <div className="focus-heading">
                  <span className="focus-status">
                    <i />
                    {isRescuePick
                      ? 'YOUR PICK'
                      : pending
                        ? 'UP NEXT'
                        : 'COMING UP'}
                  </span>

                  <span className="focus-time">
                    {fmt(
                      laterMap[current.id] !== undefined
                        ? `${String(
                            Math.floor(laterMap[current.id] / 60) % 24
                          ).padStart(2, '0')}:${String(
                            laterMap[current.id] % 60
                          ).padStart(2, '0')}`
                        : current.time
                    )}
                  </span>
                </div>

                <span className="category-tag">
                  {kinds.find(
                    (item) => item.value === current.kind
                  )?.label ?? 'Personal'}
                </span>

                <h2>{current.title}</h2>

                <p className="focus-description">
                  {current.len ? `${current.len} · ` : ''}
                  {isRescuePick
                    ? 'You brought this task forward. Your regular plan is unchanged.'
                    : pending
                      ? 'This is the next task in your plan.'
                      : 'You have time before this task.'}
                </p>

                <FocusSprint
                  key={current.id}
                  task={current.title}
                />

                {tiny && (
                  <div className="small-step">
                    <b>Make it smaller if you need to.</b>
                    <span>
                      {current.tiny ??
                        'Just 2 minutes is enough for today.'}
                    </span>
                  </div>
                )}

                <div className="focus-actions">
                  <button
                    className="button-primary"
                    onClick={(event) => {
                      markDone(current.id, event);

                      if (isRescuePick) {
                        setRescueSelection(null);
                      }
                    }}
                  >
                    ✓ <span>Mark done</span>
                  </button>

                  <button
                    className="button-secondary"
                    onClick={() => {
                      snooze(current.id);

                      if (isRescuePick) {
                        setRescueSelection(null);
                      }
                    }}
                  >
                    Later 15 min
                  </button>

                  <button
                    className="skip-button"
                    onClick={() => {
                      mark(current.id, 'skip');

                      setSkipPrompt({
                        blockId: current.id,
                        title: current.title,
                        dayKey: todayKey,
                      });

                      if (isRescuePick) {
                        setRescueSelection(null);
                      }
                    }}
                  >
                    Skip
                  </button>

                  {isRescuePick ? (
                    <>
                      <button
                        className="rescue-trigger"
                        onClick={() => setRescueOpen(true)}
                      >
                        Choose another task
                        <span aria-hidden="true">↗</span>
                      </button>

                      <button
                        className="rescue-return"
                        onClick={() => setRescueSelection(null)}
                      >
                        Back to normal schedule
                      </button>
                    </>
                  ) : (
                    <button
                      className="rescue-trigger"
                      onClick={() => setRescueOpen(true)}
                    >
                      Day got messy? Pick one task
                      <span aria-hidden="true">↗</span>
                    </button>
                  )}
                </div>

                <FocusExtras
                  tasks={sorted}
                  log={log}
                  now={now}
                  currentId={current.id}
                  currentMinute={currentMinute}
                  streakDays={streak(blocks, log, startTs, now)}
                />
              </>
            ) : (
              <div className="complete-state">
                <span className="complete-mark">
                  {todayStats.skipped ? '↗' : '✓'}
                </span>

                <span className="focus-status">
                  {todayStats.skipped ? 'PLAN REVIEW' : 'ALL DONE'}
                </span>

                <h2>
                  {todayStats.skipped
                    ? 'That’s the end of today’s list.'
                    : 'You finished today’s plan.'}
                </h2>

                <p>
                  {todayStats.skipped
                    ? `${todayStats.done} done · ${todayStats.skipped} skipped. Use Reset today above if you want to try again.`
                    : 'Nice work. Take a break until tomorrow.'}
                </p>
              </div>
            )}
          </section>
        </SwipeCard>

        <section
          ref={scheduleRef}
          className="schedule-panel"
          aria-label="Today's tasks"
        >
          <div className="schedule-heading">
            <div>
              <span className="eyebrow">YOUR TASKS</span>
              <h2>Daily schedule</h2>
            </div>

            <div className="schedule-tools">
              <OrbitToggle value={view} onChange={setView} />

              <button
                className="add-task-button"
                onClick={() =>
                  setShowTaskForm((open) => !open)
                }
                aria-expanded={showTaskForm}
              >
                <span aria-hidden="true">+</span> Add task
              </button>
            </div>
          </div>

          {view === 'orbit' ? (
            <DayOrbit
              blocks={sorted}
              log={log}
              now={now}
              currentId={current?.id}
              onDone={(id) => markDone(id)}
              onMove={(id, time) => {
                updateBlockTime(id, time);
                vibrate(12);
              }}
              onSkip={(block) => {
                mark(block.id, 'skip');

                setSkipPrompt({
                  blockId: block.id,
                  title: block.title,
                  dayKey: todayKey,
                });
              }}
            />
          ) : (
            <div className="task-list">
              {sorted.map((block) => {
                const status = log[dateKey(now)]?.[block.id];
                const isCurrent = block.id === current?.id;
                const isDone = status === 'done';
                const isSkipped = status === 'skip';

                return (
                  <SwipeCard
                    key={block.id}
                    radius={12}
                    disabled={isDone || isSkipped}
                    onSwipeRight={() => markDone(block.id)}
                    onSwipeLeft={() => {
                      mark(block.id, 'skip');
                      vibrate(10);

                      setSkipPrompt({
                        blockId: block.id,
                        title: block.title,
                        dayKey: todayKey,
                      });
                    }}
                  >
                    <div
                      className={`task-row ${
                        isCurrent ? 'is-current' : ''
                      } ${isDone ? 'is-done' : ''} ${
                        isSkipped ? 'is-skipped' : ''
                      }`}
                    >
                      <time>{fmt(block.time)}</time>

                      <span
                        className="task-marker"
                        aria-hidden="true"
                      >
                        {isDone ? '✓' : isSkipped ? '–' : ''}
                      </span>

                      <div className="task-row-copy">
                        <b>{block.title}</b>

                        <span>
                          {kinds.find(
                            (item) => item.value === block.kind
                          )?.label ?? 'Personal'}
                          {block.len ? ` · ${block.len}` : ''}
                        </span>
                      </div>

                      <span className="task-state">
                        {isDone
                          ? 'Done'
                          : isSkipped
                            ? 'Skipped'
                            : isCurrent
                              ? isRescuePick
                                ? 'Focus now'
                                : 'Next'
                              : 'Planned'}
                      </span>

                      <button
                        className="remove-task-button"
                        type="button"
                        aria-label={`Delete ${block.title}`}
                        title="Delete task"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete “${block.title}” and its saved completion history?`
                            )
                          ) {
                            removeBlock(block.id);

                            if (
                              skipPrompt?.blockId === block.id
                            ) {
                              setSkipPrompt(null);
                            }
                          }
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </SwipeCard>
                );
              })}
            </div>
          )}

          <p className="schedule-note">
            Tasks repeat daily. Swipe a task right to finish it, left to skip it.
          </p>
        </section>
      </div>

      <section
        className="money-strip"
        aria-label="Daily spending guide"
      >
        <span className="money-strip-icon" aria-hidden="true">
          ₹
        </span>

        <div className="money-strip-text">
          {monthlyBudget > 0 ? (
            <>
              <b>
                {moneyFormat.format(
                  moneySnapshot.safePerDay ?? 0
                )}{' '}
                <span>available today</span>
              </b>

              <small>
                {moneySnapshot.overLimit > 0
                  ? `${moneyFormat.format(
                      moneySnapshot.overLimit
                    )} above your limit`
                  : `${moneySnapshot.daysLeft} days left this month`}
                {nearestBill
                  ? ` · ${nearestBill.title} ${nearestBillTiming}`
                  : ''}
              </small>
            </>
          ) : (
            <>
              <b>Set a monthly limit</b>
              <small>Get a simple daily spending guide</small>
            </>
          )}
        </div>

        <button onClick={() => setSection('money')}>
          {monthlyBudget > 0 ? 'Open Money' : 'Set up'}
          <span aria-hidden="true">→</span>
        </button>
      </section>

      {frictionInsight && (
        <section
          className="friction-insight"
          aria-live="polite"
        >
          <span className="friction-mark" aria-hidden="true">
            ↗
          </span>

          <div className="friction-copy">
            <span>A REAL-LIFE PATTERN · LAST 14 DAYS</span>

            <b>
              “{frictionInsight.label}” is your most common blocker
            </b>

            <small>
              Seen {frictionInsight.count} times
              {frictionInsight.taskTitle
                ? `, most often on “${frictionInsight.taskTitle}”.`
                : '.'}{' '}
              {skipReasonAdvice[frictionInsight.value]}
            </small>
          </div>

          <button
            className="friction-action"
            onClick={onFrictionAction}
          >
            {frictionActionText}
          </button>
        </section>
      )}

      {canSuggestTime && current && (
        <section className="pattern-suggestion">
          <span
            className="suggestion-mark"
            aria-hidden="true"
          >
            ↗
          </span>

          <div className="suggestion-copy">
            <span>PERSONAL RHYTHM SUGGESTION</span>

            <b>
              “{current.title}” wasn’t completed on{' '}
              {missedRecently} of the last 7 days.
            </b>

            <small>
              Try moving its daily time to{' '}
              {fmt(suggestedTimeLabel)}. This changes its time every day.
            </small>
          </div>

          <button
            className="suggestion-action"
            onClick={() => {
              updateBlockTime(current.id, suggestedTimeLabel);
              setDismissedSuggestionId(current.id);
            }}
          >
            Try this time
          </button>

          <button
            className="suggestion-dismiss"
            aria-label="Dismiss suggestion"
            onClick={() =>
              setDismissedSuggestionId(current.id)
            }
          >
            ×
          </button>
        </section>
      )}

      <details
        className="more-tools"
        open={toolsOpen}
        onToggle={(event) =>
          setToolsOpen(event.currentTarget.open)
        }
      >
        <summary>
          <span>
            More tools
            <small>Leave-home checklist · Time test</small>
          </span>
        </summary>

        <div className="more-tools-body">
          <LeaveHomeCountdown
            blocks={blocks}
            log={log}
            now={now}
            onMarkTaskDone={(id) => mark(id, 'done')}
          />

          <div ref={timeExperimentRef}>
            <TimeExperimentPanel
              blocks={blocks}
              log={log}
              now={now}
              experiment={timeExperiment}
              onStart={(blockId, timeA, timeB) =>
                startTimeExperiment({
                  blockId,
                  timeA,
                  timeB,
                })
              }
              onUseTime={(blockId, time) => {
                updateBlockTime(blockId, time);
                clearTimeExperiment();
              }}
              onStop={clearTimeExperiment}
            />
          </div>
        </div>
      </details>

      {rescueOpen && (
        <div
          className="rescue-backdrop"
          onClick={() => setRescueOpen(false)}
        >
          <section
            className="rescue-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rescue-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="rescue-dialog-heading">
              <div>
                <span>REAL LIFE HAPPENS</span>
                <h2 id="rescue-title">Save one useful win</h2>
              </div>

              <button
                aria-label="Close rescue plan"
                onClick={() => setRescueOpen(false)}
              >
                ×
              </button>
            </div>

            <p className="rescue-intro">
              Choose one unfinished task to bring forward.
              Health and essential tasks appear first.
              Your schedule stays unchanged.
            </p>

            {rescueCandidates.length ? (
              <div className="rescue-task-list">
                {rescueCandidates.map((block) => (
                  <button
                    className="rescue-task-option"
                    key={block.id}
                    onClick={() => {
                      setRescueSelection({
                        blockId: block.id,
                        dayKey: todayKey,
                      });

                      setRescueOpen(false);
                    }}
                  >
                    <span className="rescue-task-tag">
                      {block.critical
                        ? 'ESSENTIAL'
                        : kinds.find(
                            (item) => item.value === block.kind
                          )?.label ?? 'Personal'}
                    </span>

                    <b>{block.title}</b>

                    <small>
                      {fmt(block.time)}
                      {block.len ? ` · ${block.len}` : ''}
                    </small>

                    <span className="rescue-task-go">
                      Focus this →
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rescue-empty">
                Everything is marked for today. You can reset
                today’s progress if you want to try again.
              </div>
            )}

            <button
              className="rescue-close-button"
              onClick={() => setRescueOpen(false)}
            >
              Back to My Day
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

export default function Home() {
  return (
    <AuthGate>
      <HomeContent />
    </AuthGate>
  );
}
