export interface DisplayPreferences { theme: 'light' | 'dark' | 'system'; dateFormat: 'dd/mm/yyyy' | 'mm/dd/yyyy' | 'yyyy-mm-dd'; timeZone: string; hour12: boolean; deadlineReminders: boolean }
export const DEFAULT_PREFERENCES: DisplayPreferences = { theme: 'system', dateFormat: 'dd/mm/yyyy', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh', hour12: false, deadlineReminders: true };
export function readPreferences(): DisplayPreferences {
  try {
    const value = JSON.parse(localStorage.getItem('scholarlens:display') || '{}');
    const next = { ...DEFAULT_PREFERENCES, ...value };
    if (!['light', 'dark', 'system'].includes(next.theme)) next.theme = 'system';
    if (!['dd/mm/yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd'].includes(next.dateFormat)) next.dateFormat = 'dd/mm/yyyy';
    try { new Intl.DateTimeFormat('vi', { timeZone: next.timeZone }); } catch { next.timeZone = DEFAULT_PREFERENCES.timeZone; }
    return next;
  } catch { return DEFAULT_PREFERENCES; }
}
export function formatPreferredDate(value: string): string {
  const preferences = readPreferences();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: dateOnly ? 'UTC' : preferences.timeZone, day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const d = part('day'), m = part('month'), y = part('year');
  return preferences.dateFormat === 'yyyy-mm-dd' ? `${y}-${m}-${d}` : preferences.dateFormat === 'mm/dd/yyyy' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}