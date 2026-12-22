import type { Milestone, Scholarship } from '../types/scholarship';
export type DeadlineTone = 'urgent' | 'future' | 'completed' | 'expired';
export interface DeadlineEvent {
  id: string; scholarship: Scholarship; title: string; date: string;
  kind: 'official' | 'personal'; completed: boolean; main: boolean;
  milestone?: Milestone; time?: string; timeZone?: string;
}
export const localDay = (date = new Date()): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const parseDay = (day: string): Date => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (day: string, amount: number): string => { const date = parseDay(day); date.setDate(date.getDate() + amount); return localDay(date); };
export function daysBetween(day: string, today = localDay()): number {
  const stamp = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((stamp(day) - stamp(today)) / 86400000);
}
export function calendarDays(focus: string, mode: 'month' | 'week' | 'day'): string[] {
  if (mode === 'day') return [focus];
  const first = mode === 'month' ? `${focus.slice(0, 7)}-01` : focus;
  const start = addDays(first, -((parseDay(first).getDay() + 6) % 7));
  return Array.from({ length: mode === 'month' ? 42 : 7 }, (_, index) => addDays(start, index));
}
export function deadlineTone(event: DeadlineEvent, today = localDay()): DeadlineTone {
  if (event.completed) return 'completed';
  const days = daysBetween(event.date, today);
  if (days < 0) return 'expired';
  return days <= 7 ? 'urgent' : 'future';
}
export function buildDeadlineEvents(scholarships: Scholarship[], milestones: Milestone[]): DeadlineEvent[] {
  const events: DeadlineEvent[] = [];
  for (const scholarship of scholarships) {
    const own = milestones.filter((m) => m.scholarshipId === scholarship.id);
    const keys = [...(scholarship.keyDates ?? [])];
    if (!keys.some((key) => key.date === scholarship.deadline)) keys.push({ date: scholarship.deadline, title: 'Hạn nộp học bổng' });
    const unique = keys.filter((key, index) => keys.findIndex((other) => other.date === key.date && other.title === key.title) === index);
    const personal = own.filter((m) => !unique.some((key) => key.date === m.dueDate && key.title === m.title));
    // Keep existing personal work visible even if its scholarship was later unfollowed.
    if (!scholarship.bookmarked && scholarship.stage === 'not_started' && personal.length === 0) continue;
    const mainIndex = unique.findIndex((key) => key.date === scholarship.deadline);
    unique.forEach((key, index) => {
      const milestone = own.find((m) => m.dueDate === key.date && m.title === key.title);
      const main = index === mainIndex;
      events.push({ id: `official:${scholarship.id}:${key.date}:${key.title}`, scholarship, title: key.title, date: key.date, kind: 'official', main,
        completed: main ? scholarship.stage === 'submitted' : Boolean(milestone?.completed), milestone,
        time: key.time ?? (main ? scholarship.deadlineTime : undefined), timeZone: key.timeZone ?? (main ? scholarship.deadlineTimezone : undefined) });
    });
    for (const milestone of personal) events.push({ id: `personal:${milestone.id}`, scholarship, title: milestone.title, date: milestone.dueDate, kind: 'personal', main: false, completed: milestone.completed, milestone });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title, 'vi'));
}