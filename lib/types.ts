export type Kind = 'health' | 'work' | 'study' | 'life';
export type Status = 'done' | 'skip';
export type MoneyCategory = 'petrol' | 'mobile' | 'insurance' | 'bills' | 'groceries' | 'health' | 'home' | 'other';
export type BillFrequency = 'once' | 'monthly' | 'quarterly' | 'yearly';
export type SkipReason = 'too_early' | 'busy' | 'low_energy' | 'forgot';

export interface Block {
  id: string;
  time: string;      // "HH:MM"
  title: string;
  kind: Kind;
  len?: string;
  tiny?: string;     // smaller version after a miss
  critical?: boolean; // e.g. medicine, used later for escalation
}

export type Log = Record<string, Record<string, Status>>; // dateKey -> blockId -> status
export type SkipReasonLog = Record<string, Record<string, SkipReason>>; // dateKey -> blockId -> reason

export interface SpendingEntry {
  id: string;
  title: string;
  category: MoneyCategory;
  amount: number;
  date: string; // YYYY-MM-DD
}

export interface BillReminder {
  id: string;
  title: string;
  category: MoneyCategory;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  frequency: BillFrequency;
}

export interface TimeExperiment {
  blockId: string;
  timeA: string;
  timeB: string;
  startDate: string; // YYYY-MM-DD
}

export interface DepartureStep {
  id: string;
  title: string;
  minutes: number;
  canShorten: boolean;
  blockId?: string;
}
