import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Circle, ExternalLink, Plus, Search, Trash2, X } from 'lucide-react';
import { ApplicationStage, Milestone, Scholarship } from '../../types/scholarship';
import { formatDateVN, isFollowed, matchesSearch } from '../../utils/scoring';
import { StageLabel } from '../ui/Badges';
import { addDays, buildDeadlineEvents, calendarDays, DeadlineEvent, deadlineTone, DeadlineTone, daysBetween, localDay, parseDay } from '../../utils/deadlines';

interface DeadlineTrackerViewProps {
  scholarships: Scholarship[]; milestones: Milestone[];
  onUpdateStage: (id: string, stage: ApplicationStage) => void;
  onUnfollow: (id: string) => void; onAddDates: (id: string) => void;
  onToggleMilestone: (id: string) => void; onAddMilestone: (m: Milestone) => Promise<boolean>;
  onDeleteMilestone: (id: string) => void; onOpenAssessment: (id: string) => void;
}
const STAGES: ApplicationStage[] = ['not_started', 'preparing', 'reviewing', 'submitted'];
const TONES: Record<DeadlineTone, { label: string; style: string; dot: string }> = {
  urgent: { label: 'Sắp đến hạn (0–7 ngày)', style: 'border-rose-200 bg-rose-50 text-rose-800', dot: 'bg-rose-500' },
  future: { label: 'Trong tương lai', style: 'border-amber-200 bg-amber-50 text-amber-900', dot: 'bg-amber-400' },
  completed: { label: 'Đã hoàn thành', style: 'border-emerald-200 bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  expired: { label: 'Đã hết hạn / đã đóng', style: 'border-ink-200 bg-ink-100 text-ink-600', dot: 'bg-ink-400' },
};
const control = 'min-h-10 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-700 focus:outline-none focus:ring-2 focus:ring-oxford-500';
const card = 'rounded-xl border border-ink-200 bg-white';
const remaining = (event: DeadlineEvent, today: string) => event.completed ? 'Đã hoàn thành' : daysBetween(event.date, today) < 0 ? `Quá hạn ${Math.abs(daysBetween(event.date, today))} ngày` : daysBetween(event.date, today) === 0 ? 'Hạn hôm nay' : `Còn ${daysBetween(event.date, today)} ngày`;

export const DeadlineTrackerView: React.FC<DeadlineTrackerViewProps> = ({ scholarships, milestones, onUpdateStage, onUnfollow, onAddDates, onToggleMilestone, onAddMilestone, onDeleteMilestone, onOpenAssessment }) => {
  const [today, setToday] = useState(localDay);
  useEffect(() => { const timer = window.setInterval(() => setToday(localDay()), 60000); return () => window.clearInterval(timer); }, []);
  const [mode, setMode] = useState<'month' | 'week' | 'day'>('month');
  const [focus, setFocus] = useState(today);
  const [monthFilter, setMonthFilter] = useState(today.slice(0, 7));
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState('all');
  const [toneFilter, setToneFilter] = useState('all');
  const [kind, setKind] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSchId, setNewSchId] = useState('');
  const [newDate, setNewDate] = useState(today);
  const [newPriority, setNewPriority] = useState<Milestone['priority']>('medium');
  const [newNote, setNewNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [filterSelectedDay, setFilterSelectedDay] = useState(false);
  const managementRef = useRef<HTMLElement>(null);
  const events = buildDeadlineEvents(scholarships, milestones);
  const tracked = scholarships.filter((s) => isFollowed(s) || events.some((event) => event.scholarship.id === s.id && event.kind === 'personal'));
  const filtered = events.filter((event) => (matchesSearch(event.scholarship, query) || event.title.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')))
    && (stage === 'all' || (stage === 'saved' ? event.scholarship.bookmarked : event.scholarship.stage === stage))
    && (toneFilter === 'all' || deadlineTone(event, today) === toneFilter)
    && (kind === 'all' || event.kind === kind));
  const managed = filtered.filter((event) => filterSelectedDay ? event.date === focus : !monthFilter || event.date.startsWith(monthFilter)).sort((a, b) => {
    const activeA = !a.completed && daysBetween(a.date, today) >= 0;
    const activeB = !b.completed && daysBetween(b.date, today) >= 0;
    if (activeA !== activeB) return activeA ? -1 : 1;
    return activeA ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
  });


  const days = calendarDays(focus, mode);
  const selectedScholarship = scholarships.find((s) => s.id === newSchId);
  const moveFocus = (value: string, updateMonth = true) => { setFocus(value); setFilterSelectedDay(false); if (updateMonth) setMonthFilter(value.slice(0, 7)); };
  const movePeriod = (direction: number) => {
    if (mode === 'month') { const date = parseDay(`${focus.slice(0, 7)}-01`); date.setMonth(date.getMonth() + direction); moveFocus(localDay(date)); }
    else moveFocus(addDays(focus, direction * (mode === 'week' ? 7 : 1)));
  };
  const startAdd = () => { setNewSchId(tracked[0]?.id ?? ''); setNewDate(focus < today ? today : focus); setFormError(''); setShowAdd(true); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (savingRef.current) return;
    if (!newTitle.trim() || !selectedScholarship || !newDate) { setFormError('Vui lòng chọn học bổng, tên công việc và ngày hoàn thành.'); return; }
    if (newDate < today) { setFormError('Hạn cá nhân mới không được trước hôm nay.'); return; }
    if (events.some((item) => item.scholarship.id === newSchId && item.date === newDate && item.title === newTitle.trim())) { setFormError('Mốc này đã có trong lịch. Hãy chọn tên hoặc ngày khác.'); return; }
    setFormError(''); savingRef.current = true; setSaving(true);
    try {
      const saved = await onAddMilestone({ id: `ms-${Date.now()}`, scholarshipId: newSchId, title: newTitle.trim(), dueDate: newDate, priority: newPriority, completed: false, ownerNote: newNote.trim() });
      if (!saved) { setFormError('Chưa lưu được hạn cá nhân. Vui lòng thử lại.'); return; }
      moveFocus(newDate); setStage('all'); setToneFilter('all'); setKind('all'); setQuery(''); setShowAdd(false); setNewTitle(''); setNewNote('');
    } catch { setFormError('Không lưu được hạn cá nhân. Vui lòng kiểm tra kết nối và thử lại.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  const EventCard = ({ event }: { event: DeadlineEvent }) => {
    const tone = TONES[deadlineTone(event, today)];
    const source = /^https?:\/\//i.test(event.scholarship.officialUrl) ? event.scholarship.officialUrl : '';
    return <article className="rounded-lg border border-ink-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><span className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">{event.kind === 'official' ? 'Official Deadline · Hạn chính thức' : 'Personal Deadline · Hạn cá nhân'}</span><h4 className="mt-1 text-sm font-semibold">{event.title}</h4><button onClick={() => onOpenAssessment(event.scholarship.id)} className="mt-1 text-left text-sm text-oxford-700 hover:underline">{event.scholarship.name}</button></div><span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${tone.style}`}>{remaining(event, today)}</span></div>
      <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2"><div><dt className="text-ink-500">Trường / Tổ chức</dt><dd className="mt-1 text-ink-800">{event.scholarship.organization}</dd></div><div><dt className="text-ink-500">Ngày đến hạn</dt><dd className="mt-1 font-medium">{formatDateVN(event.date)}</dd></div><div><dt className="text-ink-500">Giờ và múi giờ</dt><dd className="mt-1">{event.time || 'Chưa cung cấp giờ'} · {event.timeZone || 'Chưa cung cấp múi giờ'}</dd></div><div><dt className="text-ink-500">Trạng thái ứng tuyển</dt><dd className="mt-1">{StageLabel[event.scholarship.stage]}</dd></div></dl>
      {event.milestone?.ownerNote && <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-600">{event.milestone.ownerNote}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-ink-100 pt-3">
        {source ? <a className="inline-flex items-center gap-1 text-xs font-medium text-oxford-700 hover:underline" href={source} target="_blank" rel="noopener noreferrer">Nguồn chính thức<ExternalLink className="h-3 w-3" /><span className="sr-only"> (mở tab mới)</span></a> : <span className="text-xs text-ink-500">Chưa có nguồn chính thức</span>}
        {event.kind === 'personal' && event.milestone && <><button onClick={() => onToggleMilestone(event.milestone!.id)} className="inline-flex items-center gap-1 text-xs text-ink-700">{event.completed ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4" />}{event.completed ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}</button><button aria-label={`Xóa hạn cá nhân: ${event.title}`} onClick={() => { if (window.confirm(`Xóa hạn cá nhân “${event.title}”?`)) onDeleteMilestone(event.milestone!.id); }} className="inline-flex items-center gap-1 text-xs text-rose-700"><Trash2 className="h-3.5 w-3.5" />Xóa</button></>}
        {event.kind === 'official' && !event.main && event.milestone && <button onClick={() => onToggleMilestone(event.milestone!.id)} className="text-xs font-medium text-ink-700 underline">{event.completed ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}</button>}
        {event.kind === 'official' && !event.main && !event.milestone && daysBetween(event.date, today) >= 0 && <button onClick={() => onAddDates(event.scholarship.id)} className="text-xs text-oxford-700 underline">Thêm mốc để theo dõi hoàn thành</button>}
        <label className="ml-auto flex items-center gap-2 text-xs text-ink-500">Hồ sơ<select aria-label={`Trạng thái ứng tuyển ${event.scholarship.name}`} value={event.scholarship.stage} onChange={(e) => onUpdateStage(event.scholarship.id, e.target.value as ApplicationStage)} className="max-w-full rounded border border-ink-200 bg-white p-1.5 text-xs text-ink-700">{STAGES.map((value) => <option key={value} value={value}>{StageLabel[value]}</option>)}</select></label>
      </div>
    </article>;
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-semibold">Deadline Tracker</h2><p className="mt-1 max-w-2xl text-sm text-ink-500">Lịch học bổng đã lưu, đang ứng tuyển và các công việc cá nhân cần hoàn thành.</p></div><button onClick={startAdd} disabled={!tracked.length} className="inline-flex items-center gap-2 rounded-lg bg-ink-900 px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"><Plus className="h-4 w-4" />Thêm hạn cá nhân</button></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{(Object.keys(TONES) as DeadlineTone[]).map((tone) => <div key={tone} className={`${card} p-4`}><p className="flex items-center gap-2 text-xs text-ink-500"><span className={`h-2 w-2 rounded-full ${TONES[tone].dot}`} />{TONES[tone].label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{events.filter((event) => deadlineTone(event, today) === tone).length}</p></div>)}</div>
    {showAdd && <form onSubmit={submit} className={`${card} space-y-4 p-5`} aria-label="Thêm hạn cá nhân"><div className="flex items-center justify-between"><h3 className="font-semibold">Personal Deadline — Hạn cá nhân</h3><button type="button" aria-label="Đóng biểu mẫu" onClick={() => setShowAdd(false)}><X className="h-5 w-5" /></button></div><div className="grid gap-4 sm:grid-cols-2"><label className="space-y-1 text-xs text-ink-600"><span>Học bổng</span><select required className={`${control} w-full`} value={newSchId} onChange={(e) => setNewSchId(e.target.value)}>{tracked.map((scholarship) => <option key={scholarship.id} value={scholarship.id}>{scholarship.name}</option>)}</select></label><label className="space-y-1 text-xs text-ink-600"><span>Công việc cần hoàn thành</span><input autoFocus required maxLength={300} className={`${control} w-full`} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Ví dụ: Hoàn thiện bài luận" /></label><label className="space-y-1 text-xs text-ink-600"><span>Ngày hoàn thành dự kiến</span><input required type="date" min={today} className={`${control} w-full`} value={newDate} onChange={(e) => setNewDate(e.target.value)} /></label><label className="space-y-1 text-xs text-ink-600"><span>Mức ưu tiên</span><select className={`${control} w-full`} value={newPriority} onChange={(e) => setNewPriority(e.target.value as Milestone['priority'])}><option value="high">Cao</option><option value="medium">Trung bình</option><option value="low">Thấp</option></select></label></div><label className="block space-y-1 text-xs text-ink-600"><span>Ghi chú</span><textarea maxLength={2000} className={`${control} w-full`} rows={2} value={newNote} onChange={(e) => setNewNote(e.target.value)} /></label>{selectedScholarship && <div className="flex flex-wrap items-center gap-3 text-xs text-ink-500"><span>Hạn chính thức: {formatDateVN(selectedScholarship.deadline)}</span>{daysBetween(selectedScholarship.deadline, today) >= 3 && <button type="button" className="text-oxford-700 underline" onClick={() => setNewDate(addDays(selectedScholarship.deadline, -3))}>Đặt trước hạn 3 ngày</button>}{newDate >= selectedScholarship.deadline && <span className="text-amber-700">Mốc này không sớm hơn hạn chính thức. Hãy kiểm tra lại kế hoạch của bạn.</span>}</div>}{formError && <p role="alert" className="text-sm text-rose-700">{formError}</p>}<div className="flex justify-end gap-3"><button type="button" onClick={() => setShowAdd(false)} className={control}>Hủy</button><button type="submit" disabled={saving} className="rounded-lg bg-oxford-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? 'Đang lưu…' : 'Lưu hạn cá nhân'}</button></div></form>}
    <section aria-label="Bộ lọc deadline" className={`${card} grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5`}><label className="text-xs text-ink-500">Tìm kiếm<span className="relative mt-1 block"><Search className="absolute left-3 top-3 h-4 w-4" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Học bổng, công việc…" className={`${control} w-full pl-9`} /></span></label><label className="text-xs text-ink-500">Tháng<input type="month" value={monthFilter} onChange={(e) => { setFilterSelectedDay(false); setMonthFilter(e.target.value); if (e.target.value) setFocus(`${e.target.value}-01`); }} className={`${control} mt-1 w-full`} /></label><label className="text-xs text-ink-500">Trạng thái hồ sơ<select value={stage} onChange={(e) => setStage(e.target.value)} className={`${control} mt-1 w-full`}><option value="all">Tất cả hồ sơ</option><option value="saved">Đã lưu</option>{STAGES.map((value) => <option key={value} value={value}>{StageLabel[value]}</option>)}</select></label><label className="text-xs text-ink-500">Tình trạng deadline<select value={toneFilter} onChange={(e) => setToneFilter(e.target.value)} className={`${control} mt-1 w-full`}><option value="all">Tất cả tình trạng</option>{Object.entries(TONES).map(([value, tone]) => <option key={value} value={value}>{tone.label}</option>)}</select></label><label className="text-xs text-ink-500">Loại deadline<select value={kind} onChange={(e) => setKind(e.target.value)} className={`${control} mt-1 w-full`}><option value="all">Tất cả loại</option><option value="official">Official Deadline</option><option value="personal">Personal Deadline</option></select></label><div className="flex flex-wrap gap-4 sm:col-span-2 xl:col-span-5"><button onClick={() => { setFilterSelectedDay(false); setMonthFilter(''); }} className="text-xs text-oxford-700 underline">Xem tất cả tháng trong danh sách</button><button onClick={() => { setQuery(''); setStage('all'); setToneFilter('all'); setKind('all'); moveFocus(today); }} className="text-xs text-ink-500 underline">Đặt lại bộ lọc</button></div></section>
    {tracked.length === 0 && <p className={`${card} p-6 text-center text-sm text-ink-500`}>Chưa có học bổng được theo dõi. Hãy lưu học bổng hoặc chuyển trạng thái sang đang chuẩn bị để xem deadline tại đây.</p>}
    <div className="min-w-0">
      <section className={`${card} min-w-0 overflow-hidden`} aria-labelledby="calendar-heading"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 p-4"><div><h3 id="calendar-heading" className="flex items-center gap-2 font-semibold"><CalendarDays className="h-4 w-4" />Lịch deadline</h3><p className="mt-1 text-sm text-ink-500">{mode === 'month' ? `Tháng ${focus.slice(5, 7)} / ${focus.slice(0, 4)}` : mode === 'week' ? `${formatDateVN(days[0])} – ${formatDateVN(days[6])}` : formatDateVN(focus)}</p></div><div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg bg-ink-100 p-1">{(['month', 'week', 'day'] as const).map((value) => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)} className={`rounded px-2.5 py-1 text-xs ${mode === value ? 'bg-white font-semibold text-ink-900 shadow-sm' : 'text-ink-500'}`}>{value === 'month' ? 'Tháng' : value === 'week' ? 'Tuần' : 'Ngày'}</button>)}</div><button onClick={() => movePeriod(-1)} aria-label="Kỳ trước" className="rounded border border-ink-200 p-1.5"><ChevronLeft className="h-4 w-4" /></button><button onClick={() => moveFocus(today)} className="px-1 text-xs font-medium">Hôm nay</button><button onClick={() => movePeriod(1)} aria-label="Kỳ sau" className="rounded border border-ink-200 p-1.5"><ChevronRight className="h-4 w-4" /></button></div></div>
        <div className="overflow-x-auto"><div className={mode === 'day' ? '' : 'min-w-[560px]'}>{mode !== 'day' && <div className="grid grid-cols-7 border-b border-ink-100 bg-ink-50 text-center text-xs text-ink-500">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((name) => <div key={name} className="py-2">{name}</div>)}</div>}<div className={`grid ${mode === 'day' ? 'grid-cols-1' : 'grid-cols-7'}`}>{days.map((day) => { const items = filtered.filter((event) => event.date === day); return <button key={day} onClick={() => { moveFocus(day, day.slice(0, 7) !== focus.slice(0, 7)); setFilterSelectedDay(true); requestAnimationFrame(() => managementRef.current?.scrollIntoView({ block: 'start' })); }} aria-pressed={focus === day} aria-label={`${formatDateVN(day)}, ${items.length} sự kiện`} className={`min-h-28 min-w-0 border-b border-r border-ink-100 p-2 text-left align-top focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oxford-500 ${focus === day ? 'bg-oxford-50 ring-1 ring-inset ring-oxford-500' : day.slice(0, 7) !== focus.slice(0, 7) ? 'bg-ink-50' : 'bg-white hover:bg-ink-50'}`}><span className={`mb-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full text-xs ${day === today ? 'bg-oxford-700 text-white' : 'text-ink-600'}`}>{Number(day.slice(-2))}</span><span className="block space-y-1">{items.slice(0, mode === 'month' ? 2 : 5).map((event) => <span key={event.id} title={`${event.title} · ${event.scholarship.name} · ${TONES[deadlineTone(event, today)].label}`} className={`block truncate rounded border px-1.5 py-1 text-[10px] ${TONES[deadlineTone(event, today)].style}`}>{event.kind === 'personal' ? '◇ ' : ''}{event.scholarship.code} · {event.title}</span>)}{items.length > (mode === 'month' ? 2 : 5) && <span className="block text-[10px] text-ink-500">+{items.length - (mode === 'month' ? 2 : 5)} sự kiện</span>}{mode === 'day' && !items.length && <span className="block text-xs text-ink-500">Không có deadline trong ngày này.</span>}</span></button>; })}</div></div></div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 p-4">{Object.values(TONES).map((tone) => <span key={tone.label} className="inline-flex items-center gap-1.5 text-[10px] text-ink-500"><span className={`h-2 w-2 rounded-full ${tone.dot}`} />{tone.label}</span>)}</div>
      </section>
    </div>
    <section ref={managementRef} className={`${card} scroll-mt-20 overflow-hidden`} aria-labelledby="management-heading"><div className="border-b border-ink-100 p-5"><h3 id="management-heading" className="font-semibold">Deadline Management</h3><p className="mt-1 text-xs text-ink-500">{managed.length} deadline {monthFilter ? `trong tháng ${monthFilter.slice(5)}/${monthFilter.slice(0, 4)}` : 'trong tất cả tháng'} · sắp xếp gần nhất trước.</p>{filterSelectedDay && <button onClick={() => setFilterSelectedDay(false)} className="mt-2 text-xs text-oxford-700 underline">Bỏ lọc theo ngày</button>}</div><div className="divide-y divide-ink-100">{managed.map((event) => <details key={event.id} className="p-4"><summary className="cursor-pointer text-sm"><span className={`mr-2 inline-block h-2 w-2 rounded-full ${TONES[deadlineTone(event, today)].dot}`} /><span className="font-medium">{event.scholarship.name}</span><span className="ml-2 text-xs text-ink-500">{formatDateVN(event.date)} · {event.kind === 'official' ? 'Chính thức' : 'Cá nhân'} · {event.title} · {remaining(event, today)}</span></summary><div className="mt-3"><EventCard event={event} /></div></details>)}{!managed.length && <p className="p-6 text-sm text-ink-500">Không có deadline khớp bộ lọc tháng và trạng thái đã chọn.</p>}</div></section>
  </div>;
};