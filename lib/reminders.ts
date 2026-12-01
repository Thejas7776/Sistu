// Put this file at: lib/reminders.ts
// Browser reminders. They work while the app's tab is open (even in the background).

type ReminderTask = { title: string; time: string; len?: string };

let timers: ReturnType<typeof setTimeout>[] = [];

export function canNotify() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function askPermission(): Promise<boolean> {
  if (!canNotify()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

function show(task: ReminderTask) {
  const body = task.len ? `Time to start (${task.len})` : 'Time to start';
  try {
    new Notification(task.title, { body });
  } catch {
    // Some phones only allow notifications through a service worker. Skip quietly.
  }
}

export function scheduleReminders(tasks: ReminderTask[]) {
  if (!canNotify() || Notification.permission !== 'granted') return;
  timers.forEach(clearTimeout);
  timers = [];

  const now = new Date();
  for (const task of tasks) {
    const [h, m] = task.time.split(':').map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) continue;
    const at = new Date();
    at.setHours(h, m, 0, 0);
    const wait = at.getTime() - now.getTime();
    if (wait > 0) timers.push(setTimeout(() => show(task), wait));
  }
}