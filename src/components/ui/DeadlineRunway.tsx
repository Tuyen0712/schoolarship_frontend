import { useEffect, useRef, useState } from 'react';
import type { Milestone, Scholarship } from '../../types/scholarship';
import { addDays, localDay } from '../../utils/deadlines';
import { daysUntil, formatDateVN } from '../../utils/scoring';

interface Props { scholarships: Scholarship[]; milestones: Milestone[]; onOpen: (id: string) => void }

const LABEL_WIDTH = 188;
const LANE = 52;
const HORIZON = 150; // Later deadlines are counted below the line instead of squeezing the near ones together.

/** Deadlines placed at their true distance from today, with the student's own unfinished tasks as ticks on the line. */
export function DeadlineRunway({ scholarships, milestones, onOpen }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const open = scholarships
    .filter((s) => s.stage !== 'submitted' && daysUntil(s.deadline) >= 0)
    .map((s) => ({ scholarship: s, days: daysUntil(s.deadline) }))
    .sort((a, b) => a.days - b.days);
  const near = open.filter((item) => item.days <= HORIZON);
  const later = open.length - near.length;
  if (open.length === 0) return null;

  const span = Math.max(30, ...near.map((item) => item.days));
  // The last label still has to fit to the right of its mark.
  const x = (days: number) => (days / span) * Math.max(0, width - LABEL_WIDTH);
  // Right to left, each label below every later one it would touch, so no stem ever runs through a label.
  const placed: { scholarship: Scholarship; days: number; left: number; lane: number }[] = [];
  for (const item of [...near].reverse()) {
    const left = x(item.days);
    const lane = placed.reduce((lowest, other) => (other.left < left + LABEL_WIDTH ? Math.max(lowest, other.lane + 1) : lowest), 0);
    placed.unshift({ ...item, left, lane });
  }
  const laneCount = Math.max(1, ...placed.map((item) => item.lane + 1));

  const today = localDay();
  const visibleDays = width > LABEL_WIDTH ? Math.floor((width / (width - LABEL_WIDTH)) * span) : span;
  const months = Array.from({ length: visibleDays }, (_, i) => ({ day: addDays(today, i + 1), days: i + 1 }))
    .filter(({ day, days }) => day.endsWith('-01') && x(days) > 64 && x(days) < width - 60);
  const ids = new Set(scholarships.map((s) => s.id));
  const tasks = milestones.filter((m) => !m.completed && ids.has(m.scholarshipId) && daysUntil(m.dueDate) >= 0 && daysUntil(m.dueDate) <= visibleDays
    && !near.some((item) => item.scholarship.id === m.scholarshipId && item.scholarship.deadline === m.dueDate));

  return (
    <section aria-labelledby="runway-heading" className="rounded-xl border border-ink-200 bg-white px-5 pb-4 pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="runway-heading" className="text-[16px] font-semibold text-ink-900">Các hạn nộp phía trước</h2>
        {tasks.length > 0 && <p className="flex items-center gap-2 text-[13px] text-ink-500"><span aria-hidden="true" className="h-2.5 w-0.5 bg-ink-400" />Việc bạn cần xong trước hạn</p>}
      </div>
      <div ref={box} className="relative mt-4" style={{ height: 34 + laneCount * LANE }}>
        {width > 0 && <>
          <span className="absolute left-0 top-0 text-[12px] font-semibold text-ink-900">Hôm nay</span>
          {months.map(({ day, days }) => <span key={day} className="absolute top-0 text-[12px] text-ink-500" style={{ left: x(days) }}>Tháng {Number(day.slice(5, 7))}</span>)}
          <div className="absolute inset-x-0 top-[26px] h-px bg-ink-300" />
          <span aria-hidden="true" className="absolute left-0 top-[20px] h-[13px] w-[3px] bg-ink-900" />
          {months.map(({ day, days }) => <span key={day} aria-hidden="true" className="absolute top-[20px] h-[6px] w-px bg-ink-300" style={{ left: x(days) }} />)}
          {tasks.map((task) => <span key={task.id} title={`${task.title}, ${formatDateVN(task.dueDate)}`} className="absolute top-[21px] h-[11px] w-0.5 bg-ink-400" style={{ left: x(daysUntil(task.dueDate)) }} />)}
          <ul>
            {placed.map(({ scholarship, days, left, lane }) => {
              const tone = days <= 15 ? { mark: 'bg-rose-500', text: 'text-rose-700' } : days <= 45 ? { mark: 'bg-amber-500', text: 'text-amber-700' } : { mark: 'bg-oxford-500', text: 'text-oxford-700' };
              return (
                <li key={scholarship.id}>
                  <span aria-hidden="true" className={`absolute w-0.5 ${tone.mark}`} style={{ left, top: 22, height: 14 + lane * LANE + 38 }} />
                  <button onClick={() => onOpen(scholarship.id)} title={scholarship.name} className="absolute rounded pl-2 pr-1 text-left hover:bg-ink-50" style={{ left: left + 2, top: 34 + lane * LANE, width: LABEL_WIDTH - 10 }}>
                    <span className="block truncate text-[13px] font-medium leading-5 text-ink-900">{scholarship.name}</span>
                    <span className={`block text-[13px] leading-5 ${tone.text}`}><span className="font-semibold">{days === 0 ? 'Hôm nay' : `${days} ngày`}</span><span className="ml-2 text-ink-500">{formatDateVN(scholarship.deadline)}</span></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>}
      </div>
      {later > 0 && <p className="mt-2 text-[13px] text-ink-500">Còn {later} học bổng có hạn xa hơn {HORIZON} ngày.</p>}
    </section>
  );
}
