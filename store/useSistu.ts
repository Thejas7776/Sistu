'use client';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type { Block, BillReminder, DepartureStep, Log, SpendingEntry, Status, SkipReason, SkipReasonLog, TimeExperiment } from '@/lib/types';
import { TEMPLATES } from '@/lib/templates';
import { dateKey, daysAgo } from '@/lib/engine';
import { isoLocalDate } from '@/lib/timeExperiment';

interface SistuState {
  blocks: Block[];
  spending: SpendingEntry[];
  billReminders: BillReminder[];
  monthlyBudget: number;
  timeExperiment: TimeExperiment | null;
  departureTime: string;
  departureSteps: DepartureStep[];
  departureChecks: Record<string, string[]>;
  log: Log;
  missReasons: SkipReasonLog;
  startTs: number;
  later: Record<string, number>;
  laterDate: string;
applyTemplate: (key: string) => void;
  addBlock: (block: Omit<Block, 'id'>) => void;
  removeBlock: (id: string) => void;
  updateBlockTime: (id: string, time: string) => void;
  addSpending: (entry: Omit<SpendingEntry, 'id'>) => void;
  removeSpending: (id: string) => void;
  addBillReminder: (bill: Omit<BillReminder, 'id'>) => void;
  removeBillReminder: (id: string) => void;
  markBillPaid: (id: string) => void;
  setMonthlyBudget: (amount: number) => void;
  startTimeExperiment: (experiment: Omit<TimeExperiment, 'startDate'>) => void;
  clearTimeExperiment: () => void;
  setDepartureTime: (time: string) => void;
  addDepartureStep: (step: Omit<DepartureStep, 'id'>) => void;
  updateDepartureStep: (id: string, update: Partial<Omit<DepartureStep, 'id'>>) => void;
  removeDepartureStep: (id: string) => void;
  toggleDepartureStep: (dayKey: string, id: string) => void;
  clearDepartureChecks: (dayKey: string) => void;
  mark: (id: string, status: Status) => void;
  recordSkipReason: (dayKey: string, id: string, reason: SkipReason) => void;
  clearDayProgress: (dayKey: string) => void;
  snooze: (id: string, minutes?: number) => void;
  reset: () => void;
}

let activeAccountId: string | null = null;
const accountStorage: StateStorage = {
  getItem: (name) => {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(activeAccountId ? `${name}::${activeAccountId}` : name);
  },
  setItem: (name, value) => {
    if (typeof localStorage !== 'undefined' && activeAccountId) localStorage.setItem(`${name}::${activeAccountId}`, value);
  },
  removeItem: (name) => {
    if (typeof localStorage !== 'undefined' && activeAccountId) localStorage.removeItem(`${name}::${activeAccountId}`);
  },
};

export const useSistu = create<SistuState>()(
  persist(
    (set, get) => ({
      blocks: [],
      spending: [],
      billReminders: [],
      monthlyBudget: 0,
      timeExperiment: null,
      departureTime: '',
      departureSteps: [],
      departureChecks: {},
      log: {},
      missReasons: {},
      startTs: 0,
      later: {},
      laterDate: '',

      applyTemplate: (key) =>
  set({
    blocks: TEMPLATES[key].blocks.map((b) => ({ ...b, id: crypto.randomUUID() })),
    log: {},
    missReasons: {},
    startTs: daysAgo(0).getTime(),
    later: {},
    laterDate: '',
    timeExperiment: null,
  }),

      addBlock: (details) => {
        const state = get();
        const block: Block = { ...details, id: crypto.randomUUID() };
        set({
          blocks: [...state.blocks, block].sort((a, b) => a.time.localeCompare(b.time)),
          startTs: state.startTs || daysAgo(0).getTime(),
        });
      },

      removeBlock: (id) => {
        const state = get();
        const blocks = state.blocks.filter((block) => block.id !== id);
        const log = Object.fromEntries(
          Object.entries(state.log).map(([day, entries]) => {
            const nextEntries = { ...entries };
            delete nextEntries[id];
            return [day, nextEntries];
          })
        );
        const missReasons = Object.fromEntries(
          Object.entries(state.missReasons).map(([day, reasons]) => {
            const nextReasons = { ...reasons };
            delete nextReasons[id];
            return [day, nextReasons];
          })
        );
        const later = { ...state.later };
        delete later[id];
        set({ blocks, log, missReasons, later, startTs: blocks.length ? state.startTs : 0, timeExperiment: state.timeExperiment?.blockId === id ? null : state.timeExperiment });
      },

      updateBlockTime: (id, time) => set((state) => {
        const later = { ...state.later };
        delete later[id];
        return {
          blocks: state.blocks.map((block) => block.id === id ? { ...block, time } : block).sort((a, b) => a.time.localeCompare(b.time)),
          later,
        };
      }),

      addSpending: (entry) => set((state) => ({ spending: [{ ...entry, id: crypto.randomUUID() }, ...state.spending] })),
      removeSpending: (id) => set((state) => ({ spending: state.spending.filter((entry) => entry.id !== id) })),
      addBillReminder: (bill) => set((state) => ({ billReminders: [...state.billReminders, { ...bill, id: crypto.randomUUID() }].sort((a, b) => a.dueDate.localeCompare(b.dueDate)) })),
      removeBillReminder: (id) => set((state) => ({ billReminders: state.billReminders.filter((bill) => bill.id !== id) })),
      setMonthlyBudget: (amount) => set({ monthlyBudget: Math.max(0, amount) }),
      startTimeExperiment: (experiment) => set({ timeExperiment: { ...experiment, startDate: isoLocalDate(new Date()) } }),
      clearTimeExperiment: () => set({ timeExperiment: null }),
      setDepartureTime: (departureTime) => set({ departureTime }),
      addDepartureStep: (details) => set((state) => ({
        departureSteps: [...state.departureSteps, { ...details, id: crypto.randomUUID() }],
      })),
      updateDepartureStep: (id, update) => set((state) => ({
        departureSteps: state.departureSteps.map((step) => step.id === id ? { ...step, ...update } : step),
      })),
      removeDepartureStep: (id) => set((state) => ({
        departureSteps: state.departureSteps.filter((step) => step.id !== id),
        departureChecks: Object.fromEntries(Object.entries(state.departureChecks).map(([day, checks]) => [day, checks.filter((stepId) => stepId !== id)])),
      })),
      toggleDepartureStep: (dayKey, id) => set((state) => {
        const checks = state.departureChecks[dayKey] ?? [];
        return {
          departureChecks: {
            ...state.departureChecks,
            [dayKey]: checks.includes(id) ? checks.filter((stepId) => stepId !== id) : [...checks, id],
          },
        };
      }),
      clearDepartureChecks: (dayKey) => set((state) => {
        const departureChecks = { ...state.departureChecks };
        delete departureChecks[dayKey];
        return { departureChecks };
      }),

      markBillPaid: (id) => {
        const state = get();
        const bill = state.billReminders.find((item) => item.id === id);
        if (!bill) return;
        const today = new Date();
        const transaction: SpendingEntry = {
          id: crypto.randomUUID(), title: bill.title, category: bill.category,
          amount: bill.amount, date: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
        };
        if (bill.frequency === 'once') {
          set({ spending: [transaction, ...state.spending], billReminders: state.billReminders.filter((item) => item.id !== id) });
          return;
        }
        const months = bill.frequency === 'monthly' ? 1 : bill.frequency === 'quarterly' ? 3 : 12;
        const advance = (iso: string) => {
          const [year, month, day] = iso.split('-').map(Number);
          const targetMonth = month - 1 + months;
          const targetYear = year + Math.floor(targetMonth / 12);
          const normalizedMonth = targetMonth % 12;
          const lastDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
          return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
        };
        let dueDate = advance(bill.dueDate);
        const todayKey = transaction.date;
        while (dueDate <= todayKey) dueDate = advance(dueDate);
        set({
          spending: [transaction, ...state.spending],
          billReminders: state.billReminders.map((item) => item.id === id ? { ...item, dueDate } : item).sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
        });
      },

      mark: (id, status) => {
        const k = dateKey(new Date());
        const log = { ...get().log, [k]: { ...(get().log[k] ?? {}), [id]: status } };
        set({ log });
      },

      recordSkipReason: (dayKey, id, reason) => set((state) => ({
        missReasons: { ...state.missReasons, [dayKey]: { ...(state.missReasons[dayKey] ?? {}), [id]: reason } },
      })),

      clearDayProgress: (dayKey) => set((state) => {
        const log = { ...state.log };
        delete log[dayKey];
        const missReasons = { ...state.missReasons };
        delete missReasons[dayKey];
        const departureChecks = { ...state.departureChecks };
        delete departureChecks[dayKey];
        return { log, missReasons, departureChecks };
      }),

      snooze: (id, minutes = 15) => {
        const now = new Date();
        const k = dateKey(now);
        const base = get().laterDate === k ? get().later : {};
        set({
          laterDate: k,
          later: { ...base, [id]: now.getHours() * 60 + now.getMinutes() + minutes },
        });
      },

      reset: () => set({ blocks: [], log: {}, missReasons: {}, startTs: 0, later: {}, spending: [], billReminders: [], monthlyBudget: 0, timeExperiment: null, departureTime: '', departureSteps: [], departureChecks: {} }),
    }),
    {
      name: 'sistu-v2',
      storage: createJSONStorage(() => accountStorage),
    }
  )
);

export async function activateSistuAccount(userId: string) {
  activeAccountId = null;
  useSistu.getState().reset();

  const legacyKey = 'sistu-v2';
  const migrationKey = 'sistu-account-data-migrated';
  const userKey = `${legacyKey}::${userId}`;
  if (typeof localStorage !== 'undefined' && localStorage.getItem(migrationKey) !== 'yes') {
    const oldData = localStorage.getItem(legacyKey);
    if (oldData && !localStorage.getItem(userKey)) localStorage.setItem(userKey, oldData);
    localStorage.removeItem(legacyKey);
    localStorage.setItem(migrationKey, 'yes');
  }

  activeAccountId = userId;
  await useSistu.persist.rehydrate();
}

export function clearActiveSistuAccount() {
  activeAccountId = null;
  useSistu.getState().reset();
}

export function useHydrated() {
  return useSyncExternalStore(
    (onChange) => useSistu.persist.onFinishHydration(onChange),
    () => useSistu.persist.hasHydrated(),
    () => false
  );
}
