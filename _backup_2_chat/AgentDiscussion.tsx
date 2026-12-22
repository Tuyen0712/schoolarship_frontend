import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, ChevronDown, MessagesSquare, RotateCcw, Search } from 'lucide-react';
import type { AdminDraft, ConditionNode } from '../../api/client';

type Item = AdminDraft['discussion'][number];
type Filter = 'review' | 'resolved' | 'withdrawn' | 'all';
const STATUS: Record<string, { label: string; hint: string; tone: string; rank: number }> = {
  needs_human: { label: 'Cần người quyết định', hint: 'Các agent chưa thống nhất. Đối chiếu điều kiện với nguồn trước khi duyệt.', tone: 'border-rose-200 bg-rose-50 text-rose-800', rank: 0 },
  accepted_unverified: { label: 'Đã sửa, cần kiểm tra lại', hint: 'Thay đổi đã được chấp nhận nhưng chưa được kiểm tra lại.', tone: 'border-amber-200 bg-amber-50 text-amber-800', rank: 1 },
  rejected: { label: 'Extractor chưa đồng ý', hint: 'Extractor không chấp nhận góp ý này. Cần xem lại nhận xét và đề xuất.', tone: 'border-amber-200 bg-amber-50 text-amber-800', rank: 2 },
  open: { label: 'Chưa kết luận', hint: 'Góp ý chưa có kết luận xử lý.', tone: 'border-amber-200 bg-amber-50 text-amber-800', rank: 3 },
  resolved: { label: 'Đã xử lý', hint: 'Góp ý đã được ghi nhận là xử lý xong trong trao đổi của agent.', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800', rank: 5 },
  withdrawn: { label: 'Critic đã rút góp ý', hint: 'Critic đã rút lại nhận xét này; giữ lại để bạn tra cứu ngữ cảnh.', tone: 'border-ink-200 bg-ink-100 text-ink-600', rank: 6 },
};
const statusOf = (item: Item) => STATUS[item.status] ?? { label: item.status || 'Chưa xác định', hint: 'Cần xem nội dung để xác định cách xử lý.', tone: 'border-ink-200 bg-ink-100 text-ink-600', rank: 4 };
const category = (item: Item): Filter => item.status === 'resolved' ? 'resolved' : item.status === 'withdrawn' ? 'withdrawn' : 'review';
const sourceLabel = (value: string) => ({ critic: 'Critic · Phản biện', python: 'Python · Kiểm tra tự động', extractor: 'Extractor · Đọc nguồn' }[value] ?? value);
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
function rulesOf(node: ConditionNode): Extract<ConditionNode, { kind: 'rule' }>[] {
  return node.kind === 'rule' ? [node] : node.kind === 'group' ? node.members.flatMap(rulesOf) : [];
}
export function AgentDiscussion({ draft }: { draft: AdminDraft }) {
  const sorted = useMemo(() => [...draft.discussion].sort((a, b) => statusOf(a).rank - statusOf(b).rank), [draft.discussion]);
  const [filter, setFilter] = useState<Filter>(() => sorted.some((item) => category(item) === 'review') ? 'review' : 'all');
  const [source, setSource] = useState('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(sorted[0] ? [sorted[0].id] : []));
  const rules = rulesOf(draft.tree);
  const sources = [...new Set(draft.discussion.map((item) => item.source))];
  const counts = { review: 0, resolved: 0, withdrawn: 0, all: draft.discussion.length };
  draft.discussion.forEach((item) => counts[category(item)]++);
  const shown = sorted.filter((item) => (filter === 'all' || category(item) === filter) && (source === 'all' || item.source === source)
    && plain([item.detail, item.suggestion, item.id, item.type, sourceLabel(item.source), statusOf(item).label, ...(item.ruleIds ?? []), ...rules.filter((rule) => item.ruleIds?.includes(rule.id)).map((rule) => rule.text)].join(' ')).includes(plain(query.trim())));
  const allExpanded = shown.length > 0 && shown.every((item) => expanded.has(item.id));
  const toggle = (id: string) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const reset = () => { setFilter('all'); setQuery(''); setSource('all'); };
  if (!draft.discussion.length) return null;
  return <section className="overflow-hidden rounded-xl border border-ink-200 bg-white shadow-card" aria-labelledby="agent-discussion-heading">
    <header className="border-b border-ink-100 p-5 sm:p-6"><div className="flex items-center gap-2"><MessagesSquare className="h-5 w-5 text-oxford-700" /><h2 id="agent-discussion-heading" className="text-base font-semibold text-ink-900">Trao đổi giữa các agent</h2><span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs text-ink-600">{draft.discussion.length}</span></div><p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-ink-500">Xem các điểm chưa thống nhất trước, sau đó đối chiếu với điều kiện gốc. Mở từng góp ý để đọc nhận xét và đề xuất xử lý.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3" role="group" aria-label="Lọc theo kết quả trao đổi">{([
        { id: 'review', title: 'Cần xem lại', description: 'Chưa thống nhất hoặc chưa kiểm lại', icon: AlertTriangle, color: 'text-amber-700' },
        { id: 'resolved', title: 'Đã xử lý', description: 'Đã có kết luận trong trao đổi', icon: CheckCircle2, color: 'text-emerald-700' },
        { id: 'withdrawn', title: 'Đã rút góp ý', description: 'Giữ lại để tra cứu ngữ cảnh', icon: RotateCcw, color: 'text-ink-500' },
      ] as const).map(({ id, title, description, icon: Icon, color }) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(filter === id ? 'all' : id)} className={`rounded-lg border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 ${filter === id ? 'border-oxford-500 bg-oxford-50' : 'border-ink-200 hover:bg-ink-50'}`}><span className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-[13px] font-medium text-ink-800"><Icon className={`h-4 w-4 ${color}`} />{title}</span><span className="text-lg font-semibold tabular-nums text-ink-900">{counts[id]}</span></span><span className="mt-1 block text-[11px] text-ink-500">{description}</span></button>)}</div>
    </header>
    <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 px-5 py-4 sm:px-6"><label className="relative min-w-[180px] flex-1"><span className="sr-only">Tìm góp ý hoặc điều kiện</span><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-400" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm nội dung, đề xuất, điều kiện…" className="w-full rounded-lg border border-ink-200 bg-white py-2 pl-9 pr-3 text-[13px] focus:outline-none focus:ring-2 focus:ring-oxford-500" /></label><label><span className="sr-only">Nguồn góp ý</span><select value={source} onChange={(event) => setSource(event.target.value)} className="max-w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px] text-ink-700"><option value="all">Tất cả nguồn góp ý</option>{sources.map((value) => <option key={value} value={value}>{sourceLabel(value)}</option>)}</select></label><button onClick={reset} className="text-xs font-medium text-oxford-700 underline">Xem tất cả</button></div>
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-6"><p role="status" className="text-xs text-ink-500">{shown.length}/{draft.discussion.length} góp ý · {filter === 'review' ? 'Cần xem lại' : filter === 'resolved' ? 'Đã xử lý' : filter === 'withdrawn' ? 'Đã rút' : 'Tất cả'} · ưu tiên điểm chưa thống nhất</p><button disabled={!shown.length} onClick={() => setExpanded((current) => { const next = new Set(current); shown.forEach((item) => allExpanded ? next.delete(item.id) : next.add(item.id)); return next; })} className="text-xs font-medium text-ink-600 hover:underline disabled:opacity-40">{allExpanded ? 'Thu gọn tất cả' : 'Mở tất cả'}</button></div>
    <div className="space-y-3 px-5 pb-5 sm:px-6 sm:pb-6">{shown.map((item) => {
      const status = statusOf(item);
      const preview = item.detail.trim().replace(/\s+/g, ' ') || 'Góp ý chưa có nội dung chi tiết';
      return <details key={item.id} open={expanded.has(item.id)} className="group rounded-lg border border-ink-200">
        <summary onClick={(event) => { event.preventDefault(); toggle(item.id); }} className="flex cursor-pointer list-none items-start gap-3 rounded-lg p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 [&::-webkit-details-marker]:hidden"><ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-ink-400 transition-transform ${expanded.has(item.id) ? 'rotate-180' : ''}`} /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium text-ink-500">{sourceLabel(item.source)}</span><span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${status.tone}`}>{status.label}</span></span><span className="mt-2 block break-words text-[14px] font-medium leading-relaxed text-ink-900">{preview.length > 155 ? `${preview.slice(0, 155)}…` : preview}</span>{item.ruleIds?.length ? <span className="mt-1 block text-[11px] text-ink-400">Liên quan {item.ruleIds.length} điều kiện</span> : null}</span></summary>
        <div className="space-y-4 border-t border-ink-100 p-4 sm:px-5"><p className="text-xs leading-relaxed text-ink-500">{status.hint}</p><div className="grid gap-5 lg:grid-cols-2"><div><h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Nhận xét</h3><p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-7 text-ink-800">{item.detail || 'Chưa có nội dung nhận xét.'}</p></div><div className="rounded-lg bg-ink-50 p-4"><h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Đề xuất xử lý</h3><p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-7 text-ink-800">{item.suggestion || 'Chưa có đề xuất cụ thể. Hãy đối chiếu nhận xét với nguồn và điều kiện liên quan.'}</p></div></div>
          {!!item.ruleIds?.length && <div className="border-t border-ink-100 pt-3"><h3 className="mb-2 text-xs font-semibold text-ink-600">Điều kiện liên quan</h3><div className="flex flex-wrap gap-2">{item.ruleIds.map((id) => { const rule = rules.find((candidate) => candidate.id === id); return rule ? <button key={id} onClick={() => { const target = document.getElementById(`admin-rule-${id}`); target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} className="inline-flex max-w-full items-start gap-2 rounded-lg border border-ink-200 px-3 py-2 text-left text-xs text-oxford-700 hover:bg-ink-50"><span className="break-words">{rule.text || id}</span><ArrowUpRight className="h-3.5 w-3.5 shrink-0" /></button> : <span key={id} className="rounded-lg bg-ink-100 px-3 py-2 text-xs text-ink-500">{id} · không còn trong bộ điều kiện</span>; })}</div></div>}
          <p className="break-all text-[11px] text-ink-400">Mã góp ý: {item.id}{item.type ? ` · Loại: ${item.type}` : ''}</p>
        </div>
      </details>;
    })}{!shown.length && <div className="rounded-lg border border-dashed border-ink-200 px-5 py-10 text-center"><p className="text-sm text-ink-600">Không có góp ý phù hợp với bộ lọc.</p><button onClick={reset} className="mt-2 text-xs font-medium text-oxford-700 underline">Xóa bộ lọc và xem tất cả</button></div>}</div>
  </section>;
}