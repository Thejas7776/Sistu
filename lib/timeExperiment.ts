import type { Log, TimeExperiment } from './types';
import { dateKey } from './engine';

export function experimentDayIndex(startDate: string, today: Date) {
  const [year, month, day] = startDate.split('-').map(Number);
  const startOrdinal = Date.UTC(year, month - 1, day) / 86_400_000;
  const todayOrdinal = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000;
  return todayOrdinal - startOrdinal;
}

export function experimentResults(experiment: TimeExperiment, log: Log) {
  let doneA = 0;
  let doneB = 0;
  const [year, month, day] = experiment.startDate.split('-').map(Number);
  for (let index = 0; index < 14; index += 1) {
    const date = new Date(year, month - 1, day + index);
    const completed = log[dateKey(date)]?.[experiment.blockId] === 'done';
    if (completed && index % 2 === 0) doneA += 1;
    if (completed && index % 2 === 1) doneB += 1;
  }
  return { doneA, doneB, totalEach: 7 };
}

export function isoLocalDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
