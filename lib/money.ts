import type { BillReminder, SpendingEntry } from './types';

export interface DailyMoneySnapshot {
  spent: number;
  reservedForBills: number;
  availableAfterBills: number;
  safePerDay: number | null;
  daysLeft: number;
  overLimit: number;
}

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dailyMoneySnapshot(spending: SpendingEntry[], bills: BillReminder[], monthlyBudget: number, now: Date): DailyMoneySnapshot {
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const spent = spending.filter((entry) => entry.date.startsWith(monthKey)).reduce((total, entry) => total + entry.amount, 0);
  const monthEnd = isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const reservedForBills = bills.filter((bill) => bill.dueDate <= monthEnd).reduce((total, bill) => total + bill.amount, 0);
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  const availableAfterBills = monthlyBudget - spent - reservedForBills;

  return {
    spent,
    reservedForBills,
    availableAfterBills,
    safePerDay: monthlyBudget > 0 ? Math.floor(Math.max(0, availableAfterBills) / daysLeft) : null,
    daysLeft,
    overLimit: monthlyBudget > 0 ? Math.max(0, -availableAfterBills) : 0,
  };
}
