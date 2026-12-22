import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Bot, CheckCircle2, ChevronDown, Cpu, MessagesSquare, RotateCcw, ScanSearch, Search, ShieldAlert } from 'lucide-react';
import type { AdminDraft, ConditionNode } from '../../api/client';
import { showQuote } from '../admin/SourcePanel';

type Item = AdminDraft['discussion'][number];
type Filter = 'review' | 'resolved' | 'withdrawn' | 'reminder' | 'all';
const STATUS: Record<string, { label: string; hint: string; tone: string; rank: number }> = {
  needs_human: { label: 'Cần người quyết định', hint: 'Hết số vòng mà hai agent vẫn chưa thống nhất. Đối chiếu điều kiện với nguồn trước khi duyệt.', tone: 'border-rose-200 bg-rose-50 text-rose-800', rank: 0 },
  accepted_unverified: { label: 'Đã sửa, chờ bạn kiểm tra', hint: 'A1 đã sửa nhưng hết vòng nên A2 chưa kiểm tra lại. Nên xem luật liên quan.', tone: 'border-amber-200 bg-amber-50 text-amber-800', rank: 1 },
  rejected: { label: 'Extractor chưa đồng ý', hint: 'Extractor không chấp nhận góp ý này. Cần xem lại nhận xét và đề xuất.', tone: 'border-amber-200 bg-amber-50 text-amber-800', rank: 2 },
  open: { label: 'Chưa kết luận', hint: 'Góp ý chưa có kết luận xử lý.', tone: 'border-amber-200 bg-amber-50 text-amber-800', rank: 3 },
  resolved: { label: 'Đã xử lý', hint: 'Đã sửa xong và được kiểm tra lại.', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800', rank: 5 },
  withdrawn: { label: 'A2 đã rút góp ý', hint: 'A2 chấp nhận lý do của A1 và rút góp ý; bộ luật giữ nguyên. Nên đọc lại cho chắc.', tone: 'border-ink-200 bg-ink-100 text-ink-600', rank: 6 },
};
// Python's reminder about a sentence no rule uses: it cannot judge the answer, so what matters is what A1 said.
const lastDecision = (item: Item) => item.replies?.[item.replies.length - 1]?.decision ?? 'no_reply';
const addedRule = (item: Item) => item.status === 'answered' && lastDecision(item) === 'accepted';
const REMINDER = {
  added: { label: 'A1 đã thêm luật', hint: '', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800', rank: 5 },
  dismissed: { label: 'A1: không phải điều kiện', hint: '', tone: 'border-sky-200 bg-sky-50 text-sky-800', rank: 4 },
};
const statusOf = (item: Item) => item.status === 'answered' ? (addedRule(item) ? REMINDER.added : REMINDER.dismissed) : STATUS[item.status] ?? { label: item.status || 'Chưa xác định', hint: 'Cần xem nội dung để xác định cách xử lý.', tone: 'border-ink-200 bg-ink-100 text-ink-600', rank: 4 };
const category = (item: Item): Filter => item.status === 'answered' && !addedRule(item) ? 'reminder' : item.status === 'resolved' || addedRule(item) ? 'resolved' : item.status === 'withdrawn' ? 'withdrawn' : 'review';
const sourceLabel = (value: string) => ({ critic: 'A2 · Critic phản biện', python: 'Python · Kiểm tra tự động', audit: 'Kiểm tra chéo', extractor: 'A1 · Extractor đọc nguồn' }[value] ?? value);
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
  const counts = { review: 0, resolved: 0, withdrawn: 0, reminder: 0, all: draft.discussion.length };
  draft.discussion.forEach((item) => counts[category(item)]++);
  const shown = sorted.filter((item) => (filter === 'all' || category(item) === filter) && (source === 'all' || item.source === source)
    && plain([item.detail, item.suggestion, item.id, item.type, sourceLabel(item.source), statusOf(item).label, ...(item.ruleIds ?? []), ...rules.filter((rule) => item.ruleIds?.includes(rule.id)).map((rule) => rule.text)].join(' ')).includes(plain(query.trim())));
  const allExpanded = shown.length > 0 && shown.every((item) => expanded.has(item.id));
  const toggle = (id: string) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const reset = () => { setFilter('all'); setQuery(''); setSource('all'); };
  if (!draft.discussion.length) return null;
  return <section className="overflow-hidden rounded-xl border border-ink-200 bg-white shadow-card" aria-labelledby="agent-discussion-heading">
    <header className="border-b border-ink-100 p-5 sm:p-6"><div className="flex items-center gap-2"><MessagesSquare className="h-5 w-5 text-oxford-700" /><h2 id="agent-discussion-heading" className="text-base font-semibold text-ink-900">Trao đổi giữa các agent</h2><span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs text-ink-600">{draft.discussion.length}</span></div><p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-ink-500">Xem các điểm chưa thống nhất trước, sau đó đối chiếu với điều kiện gốc. Mở từng góp ý để xem cuộc trao đổi: bên nêu vấn đề → A1 trả lời và sửa → A2 kiểm tra lại. Nhãn màu cho biết mỗi bước đã làm gì.</p><Legend items={draft.discussion} />
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="Lọc theo kết quả trao đổi">{([
        { id: 'review', title: 'Cần xem lại', description: 'Chờ quản trị viên kiểm tra', icon: AlertTriangle, color: 'text-amber-700' },
        { id: 'resolved', title: 'Đã xử lý', description: 'Đã có kết luận trong trao đổi', icon: CheckCircle2, color: 'text-emerald-700' },
        { id: 'withdrawn', title: 'Đã rút góp ý', description: 'Giữ lại để tra cứu ngữ cảnh', icon: RotateCcw, color: 'text-ink-500' },
        { id: 'reminder', title: 'Lời nhắc của Python', description: 'Câu A1 cho là không phải điều kiện', icon: Cpu, color: 'text-slate-500' },
      ] as const).map(({ id, title, description, icon: Icon, color }) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(filter === id ? 'all' : id)} className={`rounded-lg border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 ${filter === id ? 'border-oxford-500 bg-oxford-50' : 'border-ink-200 hover:bg-ink-50'}`}><span className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-[13px] font-medium text-ink-800"><Icon className={`h-4 w-4 ${color}`} />{title}</span><span className="text-lg font-semibold tabular-nums text-ink-900">{counts[id]}</span></span><span className="mt-1 block text-[11px] text-ink-500">{description}</span></button>)}</div>
    </header>
    <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 px-5 py-4 sm:px-6"><label className="relative min-w-[180px] flex-1"><span className="sr-only">Tìm góp ý hoặc điều kiện</span><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-400" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm nội dung, đề xuất, điều kiện…" className="w-full rounded-lg border border-ink-200 bg-white py-2 pl-9 pr-3 text-[13px] focus:outline-none focus:ring-2 focus:ring-oxford-500" /></label><label><span className="sr-only">Nguồn góp ý</span><select value={source} onChange={(event) => setSource(event.target.value)} className="max-w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px] text-ink-700"><option value="all">Tất cả nguồn góp ý</option>{sources.map((value) => <option key={value} value={value}>{sourceLabel(value)}</option>)}</select></label><button onClick={reset} className="text-xs font-medium text-oxford-700 underline">Xem tất cả</button></div>
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 sm:px-6"><p role="status" className="text-xs text-ink-500">{shown.length}/{draft.discussion.length} góp ý · {filter === 'review' ? 'Cần xem lại' : filter === 'resolved' ? 'Đã xử lý' : filter === 'withdrawn' ? 'Đã rút' : filter === 'reminder' ? 'Lời nhắc' : 'Tất cả'} · ưu tiên điểm chưa thống nhất</p><button disabled={!shown.length} onClick={() => setExpanded((current) => { const next = new Set(current); shown.forEach((item) => allExpanded ? next.delete(item.id) : next.add(item.id)); return next; })} className="text-xs font-medium text-ink-600 hover:underline disabled:opacity-40">{allExpanded ? 'Thu gọn tất cả' : 'Mở tất cả'}</button></div>
    <div className="space-y-3 px-5 pb-5 sm:px-6 sm:pb-6">{shown.map((item) => {
      const status = statusOf(item);
      const preview = item.detail.trim().replace(/\s+/g, ' ') || 'Góp ý chưa có nội dung chi tiết';
      return <details key={item.id} open={expanded.has(item.id)} className="group rounded-lg border border-ink-200">
        <summary onClick={(event) => { event.preventDefault(); toggle(item.id); }} className="flex cursor-pointer list-none items-start gap-3 rounded-lg p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 [&::-webkit-details-marker]:hidden"><ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-ink-400 transition-transform ${expanded.has(item.id) ? 'rotate-180' : ''}`} /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="text-[13px] font-semibold text-ink-800">{TYPES[item.type] ?? item.type}</span><span className="text-xs text-ink-500">· {sourceLabel(item.source)} nêu</span><span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${status.tone}`}>{status.label}</span></span><span className="mt-2 block break-words text-[14px] font-medium leading-relaxed text-ink-900">{preview.length > 155 ? `${preview.slice(0, 155)}…` : preview}</span>{item.ruleIds?.length ? <span className="mt-1 block text-[11px] text-ink-400">Liên quan {item.ruleIds.length} điều kiện</span> : null}</span></summary>
        <div className="space-y-4 border-t border-ink-100 p-4 sm:px-5"><Conversation item={item} /><Verify item={item} rules={rules} />
          {!!item.ruleIds?.length && <div className="border-t border-ink-100 pt-3"><h3 className="mb-2 text-xs font-semibold text-ink-600">Điều kiện liên quan</h3><div className="flex flex-wrap gap-2">{item.ruleIds.map((id) => { const rule = rules.find((candidate) => candidate.id === id); return rule ? <button key={id} onClick={() => { const target = document.getElementById(`admin-rule-${id}`); target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} className="inline-flex max-w-full items-start gap-2 rounded-lg border border-ink-200 px-3 py-2 text-left text-xs text-oxford-700 hover:bg-ink-50"><span className="break-words">{rule.text || id}</span><ArrowUpRight className="h-3.5 w-3.5 shrink-0" /></button> : <span key={id} className="rounded-lg bg-ink-100 px-3 py-2 text-xs text-ink-500">{id} · không còn trong bộ điều kiện</span>; })}</div></div>}
          <p className="break-all text-[11px] text-ink-400">Mã góp ý: {item.id}{item.type ? ` · Loại: ${item.type}` : ''}{item.round ? ` · Nêu ở vòng ${item.round}` : ''}</p>
        </div>
      </details>;
    })}{!shown.length && <div className="rounded-lg border border-dashed border-ink-200 px-5 py-10 text-center"><p className="text-sm text-ink-600">Không có góp ý phù hợp với bộ lọc.</p><button onClick={reset} className="mt-2 text-xs font-medium text-oxford-700 underline">Xóa bộ lọc và xem tất cả</button></div>}</div>
  </section>;
}

/* ---------- The conversation inside one piece of feedback ---------- */

type Speaker = 'a1' | 'a2' | 'python' | 'audit' | 'system';
const SPEAKERS: Record<Speaker, { name: string; role: string; avatar: string; bubble: string; icon: React.ElementType }> = {
  a1: { name: 'A1 · Extractor', role: 'trích xuất luật', avatar: 'bg-oxford-700 text-white', bubble: 'border-oxford-200 bg-oxford-50/70', icon: Bot },
  a2: { name: 'A2 · Critic', role: 'phản biện', avatar: 'bg-amber-500 text-white', bubble: 'border-amber-200 bg-amber-50/70', icon: ScanSearch },
  python: { name: 'Python', role: 'kiểm tra tự động', avatar: 'bg-slate-600 text-white', bubble: 'border-slate-200 bg-slate-50', icon: Cpu },
  audit: { name: 'Kiểm tra chéo', role: 'so bảng điều kiện của A2 với bộ luật', avatar: 'bg-teal-600 text-white', bubble: 'border-teal-200 bg-teal-50/70', icon: ScanSearch },
  system: { name: 'Hệ thống', role: 'quy tắc chặn', avatar: 'bg-rose-600 text-white', bubble: 'border-rose-200 bg-rose-50/70', icon: ShieldAlert },
};
const TYPES: Record<string, string> = {
  missing_condition: 'Thiếu điều kiện', missing_rule: 'Thiếu luật', missing_exception: 'Thiếu ngoại lệ',
  condition_without_rule: 'Điều kiện chưa có luật', one_rule_for_several_conditions: 'Một luật gộp nhiều điều kiện',
  rule_does_not_match_condition: 'Luật không khớp điều kiện', wrong_field: 'Sai trường dữ liệu',
  wrong_operator_or_value: 'Sai phép so sánh hoặc giá trị', wrong_operator: 'Sai phép so sánh',
  wrong_condition_type: 'Sai loại (bắt buộc / ưu tiên)', wrong_logic: 'Sai logic AND / OR',
  over_interpretation: 'Suy diễn quá tài liệu', unsupported_rule: 'Luật không có trong tài liệu', extra_rule: 'Luật thừa',
  uncovered_clause: 'Đoạn văn chưa được dùng', invented_scale: 'Tự đặt thang điểm', ungrounded_quote: 'Trích dẫn không có thật',
  invalid_rule: 'Luật không hợp lệ', invalid_tree: 'Cây điều kiện không hợp lệ', orphan_rule: 'Luật nằm ngoài cây',
};
const REPLY_TAGS: Record<string, { label: string; tone: string }> = {
  applied: { label: 'Đồng ý · đã sửa luật', tone: 'bg-emerald-100 text-emerald-800' },
  unchanged: { label: 'Đồng ý · nhưng luật chưa đổi', tone: 'bg-amber-100 text-amber-800' },
  rejected: { label: 'Từ chối sửa', tone: 'bg-rose-100 text-rose-800' },
  no_reply: { label: 'Không trả lời', tone: 'bg-ink-100 text-ink-700' },
};
const REVIEW_TAGS: Record<string, { label: string; tone: string }> = {
  resolved: { label: 'Xác nhận đã xử lý', tone: 'bg-emerald-100 text-emerald-800' },
  withdrawn: { label: 'Rút lại góp ý', tone: 'bg-amber-100 text-amber-800' },
  still_open: { label: 'Chưa ổn · yêu cầu sửa tiếp', tone: 'bg-rose-100 text-rose-800' },
};
const raiser = (item: Item): Speaker => item.source === 'python' ? 'python' : item.source === 'audit' ? 'audit' : 'a2';

interface Message { round: number; order: number; speaker: Speaker; tag: { label: string; tone: string }; text: string; quote?: string; extra?: string; note?: string }

function messages(item: Item): Message[] {
  const list: Message[] = [{
    round: item.round ?? 1, order: 0, speaker: raiser(item),
    tag: { label: item.type === 'uncovered_clause' ? 'Nhắc' : item.source === 'python' ? 'Báo lỗi' : 'Góp ý', tone: 'bg-ink-900 text-white' },
    ...(item.type === 'uncovered_clause'
      ? { text: 'Câu này trong tài liệu chưa được luật nào dùng. Nó có phải điều kiện sinh viên phải đáp ứng không?', quote: item.detail }
      : { text: item.detail || 'Chưa có nội dung nhận xét.', quote: item.evidenceQuote || undefined }), extra: item.suggestion ? `Đề xuất: ${item.suggestion}` : undefined,
  }];
  // In each round A2 reviews first, then A1 answers what was sent to it.
  for (const review of item.reviews ?? []) {
    const overruled = review.overruled && review.verdict === 'still_open';
    list.push({
      round: review.round, order: 1, speaker: overruled ? 'system' : 'a2',
      tag: overruled ? { label: 'Không cho đóng · gửi lại A1', tone: 'bg-rose-100 text-rose-800' } : REVIEW_TAGS[review.verdict] ?? { label: review.verdict, tone: 'bg-ink-100 text-ink-700' },
      text: review.explanation,
      note: overruled ? `A2 định "${(REVIEW_TAGS[review.overruled!] ?? { label: review.overruled }).label}", nhưng hệ thống thấy lý do chưa đủ.` : undefined,
    });
  }
  for (const reply of item.replies ?? []) {
    const key = reply.decision === 'accepted' ? (reply.applied ? 'applied' : 'unchanged') : reply.decision;
    list.push({
      round: reply.round, order: 2, speaker: 'a1',
      tag: item.type === 'uncovered_clause' && key === 'rejected' ? { label: 'Không phải điều kiện', tone: 'bg-sky-100 text-sky-800' }
        : item.type === 'uncovered_clause' && key === 'applied' ? { label: 'Là điều kiện · đã thêm luật', tone: 'bg-emerald-100 text-emerald-800' }
        : REPLY_TAGS[key] ?? { label: reply.decision, tone: 'bg-ink-100 text-ink-700' },
      text: reply.reason || '(không nêu lý do)', quote: reply.evidenceQuote || undefined,
      note: reply.grounded === false ? 'Câu trích của A1 không có trong tài liệu.' : undefined,
    });
  }
  return list.sort((a, b) => a.round - b.round || a.order - b.order);
}

function Conversation({ item }: { item: Item }) {
  const list = messages(item);
  let lastRound = 0;
  return (
    <div className="space-y-3">
      {list.map((message, index) => {
        const divider = message.round !== lastRound;
        lastRound = message.round;
        return (
          <React.Fragment key={index}>
            {divider && <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400"><span className="h-px flex-1 bg-ink-100" />Vòng {message.round}<span className="h-px flex-1 bg-ink-100" /></div>}
            <Bubble message={message} />
          </React.Fragment>
        );
      })}
      {list.length === 1 && item.source !== 'python' && <p className="text-[12px] text-ink-400">Chưa có lời đáp nào được ghi lại cho góp ý này.</p>}
    </div>
  );
}

function Bubble({ message }: { message: Message }) {
  const who = SPEAKERS[message.speaker];
  const Icon = who.icon;
  const right = message.speaker === 'a1';
  return (
    <div className={`flex gap-2.5 ${right ? 'flex-row-reverse' : ''}`}>
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${who.avatar}`} title={`${who.name} (${who.role})`}><Icon className="h-4 w-4" /></span>
      <div className={`min-w-0 max-w-[85%] rounded-xl border px-3.5 py-2.5 ${who.bubble} ${right ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] font-semibold text-ink-900">{who.name}</span>
          <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${message.tag.tone}`}>{message.tag.label}</span>
        </div>
        <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-800">{message.text}</p>
        {message.quote && <button type="button" onClick={() => showQuote(message.quote!)} title="Xem câu này trong văn bản nguồn"
          className="group mt-1.5 block w-full border-l-2 border-ink-300 pl-2.5 text-left text-[12.5px] italic text-ink-600 hover:border-amber-400 hover:bg-amber-50/60">
          “{message.quote}”<span className="ml-1.5 whitespace-nowrap text-[11.5px] not-italic text-oxford-700 opacity-60 group-hover:opacity-100">↗ xem trong nguồn</span>
        </button>}
        {message.extra && <p className="mt-1.5 text-[12.5px] text-ink-600">{message.extra}</p>}
        {message.note && <p className="mt-1.5 text-[12px] font-medium text-rose-700">{message.note}</p>}
      </div>
    </div>
  );
}

function Legend({ items }: { items: Item[] }) {
  const speakers = (['a1', 'a2', 'python', 'audit'] as Speaker[]).filter((speaker) => speaker === 'a1' || items.some((item) => raiser(item) === speaker));
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
      {speakers.map((speaker) => {
        const who = SPEAKERS[speaker]; const Icon = who.icon;
        return <span key={speaker} className="inline-flex items-center gap-1.5 text-[12px] text-ink-600"><span className={`grid h-5 w-5 place-items-center rounded-full ${who.avatar}`}><Icon className="h-3 w-3" /></span><b className="font-semibold text-ink-800">{who.name}</b>{who.role}</span>;
      })}
    </div>
  );
}

/* ---------- Who has to check what, once the agents have stopped ---------- */

type Rule = Extract<ConditionNode, { kind: 'rule' }>;
const words = (value: string) => new Set(plain(value).split(/[^a-z0-9]+/).filter((word) => word.length > 2));
function sameSentence(a: string, b: string) {
  if (!a.trim() || !b.trim()) return false;
  if (plain(a).includes(plain(b)) || plain(b).includes(plain(a))) return true;
  const left = words(a), right = words(b);
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared >= 4 && shared / Math.min(left.size, right.size) >= 0.6;
}
/** Rules named in the feedback, and rules quoting the same sentence (a rule A1 added has no id in the feedback). */
function rulesFor(item: Item, rules: Rule[]): Rule[] {
  const quotes = [item.evidenceQuote ?? '', ...(item.replies ?? []).map((reply) => reply.evidenceQuote ?? '')];
  return rules.filter((rule) => item.ruleIds?.includes(rule.id) || quotes.some((quote) => sameSentence(rule.quote, quote)));
}
const shorten = (value: string, size = 140) => { const text = value.trim().replace(/\s+/g, ' '); return text.length > size ? `${text.slice(0, size)}…` : text; };

interface Check { who: string; whoTone: string; what: string; steps: string[] }

function checkFor(item: Item): Check {
  const lastReply = item.replies?.[item.replies.length - 1];
  const raisedBy = item.source === 'python' ? 'Python' : item.source === 'audit' ? 'Kiểm tra chéo' : 'A2';
  const you = 'bg-rose-600 text-white';
  switch (item.status) {
    case 'needs_human':
      return { who: 'Bạn (quản trị viên)', whoTone: you,
        what: `Ai đúng: ${raisedBy} cho rằng "${shorten(item.detail)}"${lastReply ? `, còn A1 trả lời "${shorten(lastReply.reason)}"` : ''}.`,
        steps: ['Đọc câu trích trong tài liệu ở trên (bản gốc ở mục "Văn bản nguồn").',
          `Nếu ${raisedBy} đúng: sửa luật bên dưới bằng "Sửa câu cho sinh viên", hoặc "Chuyển sang người xét" nếu không viết được thành luật.`,
          'Nếu A1 đúng: giữ nguyên luật.'] };
    case 'accepted_unverified':
      return { who: 'Bạn (quản trị viên)', whoTone: you,
        what: 'Luật A1 vừa sửa có đúng với câu trích không. A1 đã sửa nhưng hết số vòng, nên A2 chưa được đọc lại bản sửa.',
        steps: ['Mở luật liên quan bên dưới và so với câu trích.',
          'Kiểm tra ba điểm: đúng ngưỡng hoặc giá trị, đúng loại (bắt buộc hay ưu tiên), đúng nhóm VÀ / HOẶC.',
          'Nếu sai: sửa hoặc chuyển sang người xét. Nếu đúng: không cần làm gì thêm.'] };
    case 'withdrawn':
      return { who: 'Bạn (nên xem, không bắt buộc)', whoTone: 'bg-amber-500 text-white',
        what: `Lý do A1 không sửa có hợp lý không${lastReply ? `: "${shorten(lastReply.reason)}"` : ''}. A2 đã đồng ý và rút góp ý, nên bộ luật giữ nguyên.`,
        steps: ['Đọc câu trích: nếu nó thật sự là một điều kiện sinh viên phải đáp ứng mà chưa có luật, hãy thêm hoặc chuyển sang người xét.'] };
    case 'rejected':
    case 'open':
      return { who: 'Bạn (quản trị viên)', whoTone: you, what: `Góp ý chưa có kết luận: "${shorten(item.detail)}".`,
        steps: ['Đọc câu trích và quyết định có cần sửa luật hay không.'] };
    case 'answered':
      if (addedRule(item)) return { who: 'Không bắt buộc', whoTone: 'bg-emerald-600 text-white',
        what: 'Python nhận thấy câu này chưa có luật nào dùng; A1 đồng ý đó là điều kiện và đã thêm luật. Luật mới nằm trong danh sách điều kiện như mọi luật khác.', steps: [] };
      return { who: 'Bạn (lướt qua là đủ)', whoTone: 'bg-sky-600 text-white',
        what: `Câu này có thật sự không phải điều kiện không. Python chỉ biết câu chưa có luật nào dùng, không tự hiểu được nội dung; A1 trả lời${lastReply?.reason ? ` "${shorten(lastReply.reason)}"` : ' mà không nêu lý do'}. Phần lớn những câu này là giới thiệu, quyền lợi hay cách nộp hồ sơ, nên thường không cần làm gì.`,
        steps: ['Đọc câu trích: nếu nó đòi hỏi gì ở sinh viên (tuổi, bằng cấp, điểm, quốc tịch, ngôn ngữ, kinh nghiệm…) thì đó là điều kiện bị bỏ sót.',
          'Khi đó, chuyển sang người xét hoặc báo để chạy lại; nếu không thì bỏ qua.'] };
    default:
      return { who: item.source === 'python' ? 'Python đã kiểm tra lại' : 'A2 đã kiểm tra lại', whoTone: 'bg-emerald-600 text-white',
        what: item.source === 'python' ? 'Python chạy lại bước kiểm tra và lỗi không còn nữa.' : 'A2 đã đọc bản sửa của A1 và xác nhận đã xử lý xong.', steps: [] };
  }
}

function Verify({ item, rules }: { item: Item; rules: Rule[] }) {
  const status = statusOf(item);
  const check = checkFor(item);
  const related = check.steps.length ? rulesFor(item, rules) : [];
  const jump = (id: string) => {
    const target = document.getElementById(`admin-rule-${id}`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return (
    <div className={`rounded-lg border px-4 py-3 ${status.tone}`}>
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <b>Kết quả: {status.label}</b>
        <span className="opacity-60">·</span>
        <span>Ai kiểm tra:</span>
        <span className={`rounded px-1.5 py-0.5 text-[11.5px] font-semibold ${check.whoTone}`}>{check.who}</span>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-800"><b className="text-ink-900">{check.steps.length ? 'Cần xác minh: ' : ''}</b>{check.what}</p>
      {check.steps.length > 0 && (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[12.5px] leading-relaxed text-ink-700">
          {check.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      )}
      {check.steps.length > 0 && item.type !== 'uncovered_clause' && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
          <span className="font-medium text-ink-700">Luật cần xem:</span>
          {related.length ? related.map((rule) => (
            <button key={rule.id} type="button" onClick={() => jump(rule.id)}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-ink-200 bg-white px-2 py-1 text-left text-oxford-700 hover:bg-ink-50">
              <span className="break-words">{rule.text || rule.id}</span><ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          )) : <span className="text-ink-600">không tìm thấy luật nào trích câu này. Có thể điều kiện vẫn chưa có luật: hãy so với danh sách điều kiện.</span>}
        </div>
      )}
    </div>
  );
}
