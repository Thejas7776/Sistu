import type { Block } from './types';

type T = Omit<Block, 'id'>;

export const TEMPLATES: Record<string, { name: string; desc: string; blocks: T[] }> = {
  office: {
    name: 'Office worker',
    desc: 'Yoga, focus blocks, calm evening',
    blocks: [
      { time: '06:00', title: 'Yoga', kind: 'health', len: '20 min', tiny: 'Yoga 5 min' },
      { time: '07:00', title: 'Get ready and breakfast', kind: 'life' },
      { time: '10:00', title: 'Start office work', kind: 'work' },
      { time: '13:00', title: 'Lunch break', kind: 'life' },
      { time: '15:30', title: 'Stretch and drink water', kind: 'health', len: '5 min' },
      { time: '18:30', title: 'Leave work, take 3 slow breaths', kind: 'life', len: '3 min' },
      { time: '22:00', title: 'Go to sleep', kind: 'life' },
    ],
  },
  student: {
    name: 'Student',
    desc: 'Study blocks with breaks',
    blocks: [
      { time: '06:00', title: 'Wake up and exercise', kind: 'health', tiny: 'Walk 5 min' },
      { time: '09:00', title: 'Study: block 1', kind: 'study', len: '90 min', tiny: 'Study 20 min' },
      { time: '11:00', title: 'Short break', kind: 'life', len: '15 min' },
      { time: '14:00', title: 'Revise notes', kind: 'study', len: '45 min', tiny: 'Revise 10 min' },
      { time: '19:00', title: 'Study: block 2', kind: 'study', len: '60 min', tiny: 'Study 15 min' },
      { time: '22:00', title: 'Go to sleep', kind: 'life' },
    ],
  },
  health: {
    name: 'Health routine',
    desc: 'Medicines, walk, checks',
    blocks: [
      { time: '08:00', title: 'Morning tablet', kind: 'health', critical: true },
      { time: '09:00', title: 'Check blood pressure or sugar', kind: 'health', len: '5 min' },
      { time: '17:00', title: 'Evening walk', kind: 'health', len: '30 min', tiny: 'Walk 10 min' },
      { time: '20:00', title: 'Night tablet', kind: 'health', critical: true },
      { time: '22:00', title: 'Go to sleep', kind: 'life' },
    ],
  },
};