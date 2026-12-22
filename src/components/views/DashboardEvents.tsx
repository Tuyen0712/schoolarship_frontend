import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Milestone, Scholarship } from '../../types/scholarship';
import { buildDeadlineEvents, daysBetween, deadlineTone, localDay } from '../../utils/deadlines';
import { formatDateVN } from '../../utils/scoring';
interface Props { scholarships: Scholarship[]; milestones: Milestone[]; onOpenAssessment: (id: string) => void; onOpenCalendar: () => void }
const dots = { urgent: 'bg-rose-500', future: 'bg-amber-400', completed: 'bg-emerald-500', expired: 'bg-ink-400' };
export function DashboardEvents({ scholarships, milestones, onOpenAssessment, onOpenCalendar }: Props) {
  const [today, setToday] = useState(localDay);
  useEffect(() => { const timer = window.setInterval(() => setToday(localDay()), 60000); return () => window.clearInterval(timer); }, []);
  const events = buildDeadlineEvents(scholarships, milestones);
  const [mode, setMode] = useState<'today' | 'upcoming'>(() => events.some((event) => event.date === today) ? 'today' : 'upcoming');
  const todayEvents = events.filter((event) => event.date === today);
  const upcoming = events.filter((event) => !event.completed && daysBetween(event.date, today) >= 0);
  const items = mode === 'today' ? todayEvents : upcoming;
  return <section className="flex min-w-0 flex-col rounded-xl border border-ink-200/80 bg-white shadow-card" aria-labelledby="dashboard-events-heading">
    <header className="shrink-0 border-b border-ink-100 px-5 py-4"><h2 id="dashboard-events-heading" className="text-[14.5px] font-semibold text-ink-900">{mode === 'today' ? `Sự kiện ngày ${formatDateVN(today)}` : 'Sự kiện sắp tới'}</h2><p className="mt-0.5 text-[12px] text-ink-500">Các hạn nộp và công việc cần nhớ</p></header>
    <div className="mx-5 mt-3 flex shrink-0 gap-5 border-b border-ink-100" role="group" aria-label="Khoảng thời gian sự kiện">{(['today', 'upcoming'] as const).map((value) => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)} className={`border-b-2 pb-2 text-[12px] font-medium ${mode === value ? 'border-oxford-700 text-oxford-700' : 'border-transparent text-ink-500 hover:text-ink-800'}`}>{value === 'today' ? 'Hôm nay' : 'Sắp tới'} <span className="ml-1 text-[11px] text-ink-400">{value === 'today' ? todayEvents.length : upcoming.length}</span></button>)}</div>
    <div className="flex-1 px-5" role="region" aria-label="Danh sách sự kiện">
      {items.length ? <ul className="divide-y divide-ink-100">{items.map((event) => {
        const days = daysBetween(event.date, today);
        const status = event.completed ? 'Đã xong' : days === 0 ? 'Hôm nay' : `Còn ${days} ngày`;
        return <li key={event.id}><button onClick={() => onOpenAssessment(event.scholarship.id)} title={`${event.scholarship.name} · ${event.title}`} className="flex w-full items-start gap-3 rounded py-3 text-left hover:bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oxford-500"><span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dots[deadlineTone(event, today)]}`} /><span className="min-w-0 flex-1"><span className="block break-words text-[12.5px] font-medium text-ink-800">{event.scholarship.name}</span>{!event.main && <span className="mt-0.5 block break-words text-[11px] text-ink-500">{event.title}</span>}<span className="mt-1 block text-[11.5px] text-ink-500">{formatDateVN(event.date)} · {status}{event.time ? ` · ${event.time}` : ''}{event.timeZone ? ` ${event.timeZone}` : ''}</span></span></button></li>;
      })}</ul> : <p className="py-8 text-[12px] leading-relaxed text-ink-500">{mode === 'today' ? 'Không có sự kiện hôm nay.' : 'Chưa có sự kiện sắp tới.'}</p>}
    </div>
    <footer className="shrink-0 border-t border-ink-100 px-5 py-3"><button onClick={onOpenCalendar} className="inline-flex items-center gap-2 text-[12px] font-medium text-oxford-700 hover:underline">Xem lịch đầy đủ<ArrowRight className="h-3.5 w-3.5" /></button></footer>
  </section>;
}