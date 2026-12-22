import { AgentDiscussion } from './AgentDiscussion';
import { SourcePanel, showQuote } from '../admin/SourcePanel';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, Ban, CheckCircle2, ChevronRight, CircleHelp, FilePlus2, GitBranch, History, Link2, MessagesSquare,
  Pencil, RotateCcw, ShieldAlert, ShieldCheck, Trash2, UserCheck, XCircle,
} from 'lucide-react';
import { LoadingScreen } from '../ui/LoadingScreen';
import { adminApi, AdminDraft, AdminDraftRow, AdminFields, AdminState, ConditionNode, TrustLevel } from '../../api/client';

const STATES: Record<AdminState, { label: string; tone: string }> = {
  reading: { label: 'Đang đọc', tone: 'bg-sky-50 text-sky-800 border-sky-200' },
  draft: { label: 'Chờ duyệt', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  failed: { label: 'Không đọc được nguồn', tone: 'bg-rose-50 text-rose-800 border-rose-200' },
  error: { label: 'Lỗi hệ thống', tone: 'bg-rose-50 text-rose-800 border-rose-200' },
  broken: { label: 'Bản nháp hỏng', tone: 'bg-rose-50 text-rose-800 border-rose-200' },
  approved: { label: 'Đã duyệt', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Đã từ chối', tone: 'bg-ink-100 text-ink-700 border-ink-200' },
  withdrawn: { label: 'Đã gỡ', tone: 'bg-ink-100 text-ink-700 border-ink-200' },
};
const TRUST: Record<TrustLevel, string> = {
  official: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  check: 'bg-amber-50 text-amber-800 border-amber-200',
  risk: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
};
const FILTERS: { id: string; label: string; states: AdminState[] | null }[] = [
  { id: 'open', label: 'Cần xử lý', states: ['reading', 'draft', 'failed', 'error', 'broken'] },
  { id: 'approved', label: 'Đã duyệt', states: ['approved'] },
  { id: 'closed', label: 'Từ chối hoặc gỡ', states: ['rejected', 'withdrawn'] },
  { id: 'all', label: 'Tất cả', states: null },
];
// Warnings come from review_points as sentences; their opening words say what kind they are.
const WARNING_KINDS: { prefix: string; label: string; multiAgent: boolean }[] = [
  { prefix: 'Hai agent còn bất đồng', label: 'Extractor và Critic bất đồng', multiAgent: true },
  { prefix: 'Critic đã rút góp ý', label: 'Critic đã rút góp ý', multiAgent: true },
  { prefix: 'Đã sửa nhưng chưa được kiểm lại', label: 'Sửa rồi, chưa kiểm lại', multiAgent: true },
  { prefix: 'Câu chưa có luật', label: 'Câu nguồn chưa có luật', multiAgent: false },
  { prefix: 'Còn thiếu', label: 'Thiếu thông tin', multiAgent: false },
];
const LEVELS = [{ id: 'bachelor', label: 'Cử nhân' }, { id: 'master', label: 'Thạc sĩ' }, { id: 'phd', label: 'Tiến sĩ' }] as const;
const ACTIONS: Record<string, string> = {
  add: 'Thêm học bổng', set: 'Nhập thông tin', approve: 'Duyệt', reject: 'Từ chối',
  'rule:manual': 'Chuyển luật sang người xét', 'rule:delete': 'Xóa luật', 'rule:text': 'Sửa câu hiện cho sinh viên',
};

const formatTime = (value: string | null) => value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const sourceName = (location: string) => {
  try { return new URL(location).hostname.replace(/^www\./, ''); } catch { return location || '—'; }
};
const warningKind = (text: string) => WARNING_KINDS.find((kind) => text.startsWith(kind.prefix))
  ?? (/ngoại lệ|loại oan/i.test(text) ? { label: 'Ngoại lệ có thể bị bỏ', multiAgent: false } : { label: 'Cần đọc lại', multiAgent: false });

function Chip({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] font-medium ${className}`}>{children}</span>;
}

/** List of drafts, one draft in detail, or the form to add a scholarship. */
export function AdminView({ onScholarshipsChanged }: { onScholarshipsChanged: () => void }) {
  const [rows, setRows] = useState<AdminDraftRow[] | null>(null);
  const [filter, setFilter] = useState('open');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setRows(await adminApi.drafts()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không tải được danh sách.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Suggestions are read in the background; check again until they are done.
  useEffect(() => {
    if (openId || !rows?.some((row) => row.state === 'reading')) return;
    const timer = window.setInterval(() => { void adminApi.drafts().then(setRows).catch(() => undefined); }, 10000);
    return () => window.clearInterval(timer);
  }, [rows, openId]);

  if (openId) return <DraftDetail id={openId} onBack={() => { setOpenId(null); void load(); }} onPublished={onScholarshipsChanged} />;
  const shown = (rows ?? []).filter((row) => FILTERS.find((f) => f.id === filter)?.states?.includes(row.state) ?? true);
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, (rows ?? []).filter((row) => f.states?.includes(row.state) ?? true).length]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink-900">Duyệt học bổng</h1>
          <p className="mt-1 max-w-2xl text-[13px] text-ink-500">
            Học bổng do sinh viên gửi hoặc quản trị viên thêm chỉ đến tay sinh viên sau khi được duyệt ở đây. Mỗi bản nháp đã qua Extractor, Python kiểm tra và Critic khi cần.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px] font-medium text-ink-700 hover:bg-ink-50">
            <RotateCcw className="h-4 w-4" /> Tải lại
          </button>
          <button onClick={() => setAdding((value) => !value)} className="inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-3 py-2 text-[13px] font-medium text-white hover:bg-ink-800">
            <FilePlus2 className="h-4 w-4" /> Thêm học bổng
          </button>
        </div>
      </div>
      {adding && <AddScholarship onDone={() => { setAdding(false); void load(); }} />}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-[13px] text-rose-800">{error}</p>}
      <div role="tablist" className="flex flex-wrap gap-1.5">
        {FILTERS.map((item) => (
          <button key={item.id} role="tab" aria-selected={filter === item.id} onClick={() => setFilter(item.id)}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${filter === item.id ? 'bg-oxford-50 text-oxford-800' : 'text-ink-600 hover:bg-ink-100'}`}>
            {item.label} <span className="ml-1 font-mono text-[11px] text-ink-400">{counts[item.id] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-ink-200/80 bg-white shadow-card">
        <table className="w-full min-w-[860px] text-left text-[13px]">
          <thead className="border-b border-ink-100 bg-ink-50/60 text-[11.5px] uppercase tracking-wide text-ink-500">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Học bổng</th><th className="px-4 py-2.5 font-semibold">Nguồn</th>
              <th className="px-4 py-2.5 font-semibold">Người gửi</th><th className="px-4 py-2.5 font-semibold">Ngày gửi</th>
              <th className="px-4 py-2.5 font-semibold">Trạng thái</th><th className="px-4 py-2.5 font-semibold">Độ tin cậy nguồn</th>
              <th className="px-4 py-2.5 font-semibold">Điểm cần xem</th><th />
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {shown.map((row) => {
              const canOpen = !['reading', 'failed', 'error', 'broken'].includes(row.state);
              return (
                <React.Fragment key={row.id}>
                <tr onClick={() => canOpen && setOpenId(row.id)} className={canOpen ? 'cursor-pointer hover:bg-ink-50/70' : ''}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink-900">{row.name || row.title}</div>
                    <div className="font-mono text-[11px] text-ink-400">{row.id}</div>
                    {row.message && <div className="mt-1 text-[12px] text-rose-700">{row.message}</div>}
                  </td>
                  <td className="px-4 py-3 text-ink-600"><span className="inline-flex items-center gap-1"><Link2 className="h-3.5 w-3.5 text-ink-400" />{sourceName(row.location)}</span></td>
                  <td className="px-4 py-3 text-ink-600">{row.byAdmin ? <span className="text-ink-500">Quản trị viên{row.submitter ? ` (${row.submitter})` : ''}</span> : row.submitter || 'Sinh viên'}</td>
                  <td className="px-4 py-3 text-ink-600">{formatTime(row.submittedAt)}</td>
                  <td className="px-4 py-3"><Chip className={STATES[row.state]?.tone ?? STATES.draft.tone}>{STATES[row.state]?.label ?? row.state}</Chip>
                    {row.published && <div className="mt-1 text-[11px] text-emerald-700">Đang hiện cho sinh viên</div>}
                    {row.state === 'approved' && !row.published && <div className="mt-1 text-[11px] font-medium text-rose-700">Chưa hiện cho sinh viên: mở để điền thông tin còn thiếu</div>}</td>
                  <td className="px-4 py-3">{row.trustLevel ? <Chip className={TRUST[row.trustLevel]}>{row.trustLabel}</Chip> : <span className="text-ink-400">—</span>}</td>
                  <td className="px-4 py-3">
                    {canOpen ? <span className="flex gap-1.5">
                      {row.errors > 0 && <Chip className="border-rose-200 bg-rose-50 text-rose-800">{row.errors} lỗi</Chip>}
                      {row.warnings > 0 && <Chip className="border-amber-200 bg-amber-50 text-amber-800">{row.warnings} cần đọc</Chip>}
                      {!row.errors && !row.warnings && <span className="text-ink-400">Không có</span>}
                    </span> : <span className="text-ink-400">—</span>}
                  </td>
                  <td className="px-3 py-3 text-ink-300">{canOpen && <ChevronRight className="h-4 w-4" />}</td>
                </tr>
                {!canOpen && (row.progress || row.state === 'error' || row.state === 'failed') && <tr className="bg-ink-50/40"><td colSpan={8} className="px-4 pb-3 pt-0"><RunProgress row={row} onRetried={load} /></td></tr>}
                </React.Fragment>
              );
            })}
            {rows && !shown.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-ink-500">Không có học bổng nào ở mục này.</td></tr>}
            {!rows && <tr><td colSpan={8} className="px-4 py-10 text-center text-ink-500">{loading ? 'Đang tải…' : 'Chưa tải được danh sách.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AddScholarship({ onDone }: { onDone: () => void }) {
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError('');
    try { await adminApi.add(url, file); onDone(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Chưa gửi được.'); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3 rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
      <div className="text-[14px] font-semibold text-ink-900">Thêm học bổng từ link hoặc PDF</div>
      <p className="text-[12.5px] text-ink-500">Hệ thống đọc nguồn ở chế độ nền (thường 1–3 phút), rồi bản nháp hiện trong danh sách với trạng thái "Chờ duyệt". Chưa có gì đến tay sinh viên cho tới khi bạn duyệt.</p>
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://trang-chinh-thuc-cua-hoc-bong..." disabled={Boolean(file)}
          className="rounded-lg border border-ink-200 px-3 py-2 text-[13px] focus:border-oxford-400 focus:outline-none" />
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-ink-300 px-3 py-2 text-[13px] text-ink-600 hover:bg-ink-50">
          <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          {file ? file.name : 'hoặc chọn tệp PDF'}
        </label>
      </div>
      {error && <p role="alert" className="text-[13px] text-rose-700">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy || (!url.trim() && !file)} className="rounded-lg bg-ink-900 px-3 py-2 text-[13px] font-medium text-white disabled:opacity-50">{busy ? 'Đang gửi…' : 'Bắt đầu đọc'}</button>
        {file && <button type="button" onClick={() => setFile(null)} className="rounded-lg px-3 py-2 text-[13px] text-ink-600 hover:bg-ink-100">Bỏ tệp</button>}
      </div>
    </form>
  );
}

function DraftDetail({ id, onBack, onPublished }: { id: string; onBack: () => void; onPublished: () => void }) {
  const [draft, setDraft] = useState<AdminDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    adminApi.draft(id).then(setDraft).catch((err) => setError(err instanceof Error ? err.message : 'Không tải được bản nháp.'));
  }, [id]);
  /** Every change goes through the admin tool; the page shows what the tool returns. */
  const act = async (action: () => Promise<AdminDraft>, done: string) => {
    setBusy(true); setError(''); setNotice('');
    try { setDraft(await action()); setNotice(done); return true; }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thực hiện được.'); return false; }
    finally { setBusy(false); }
  };

  if (!draft) return (
    <div className="space-y-4">
      <BackButton onBack={onBack} />
      {error ? <p className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p> : <LoadingScreen inline message="Dữ liệu học bổng đang được chuẩn bị ngay đây…" />}
    </div>
  );
  const fields = draft.adminFields;
  return (
    <fieldset disabled={busy} className="m-0 min-w-0 space-y-5 border-0 p-0">
      <BackButton onBack={onBack} />
      <header className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight text-ink-900">{draft.name || 'Chưa có tên học bổng'}</h1>
            <p className="mt-1 text-[13px] text-ink-600">{[draft.provider, draft.country, draft.deadlines && `Hạn: ${draft.deadlines}`].filter(Boolean).join(' · ') || 'Chưa có đơn vị, quốc gia, hạn nộp'}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip className={STATES[draft.status]?.tone ?? STATES.draft.tone}>{STATES[draft.status]?.label ?? draft.status}</Chip>
            {draft.published && <Chip className="border-emerald-200 bg-emerald-50 text-emerald-800">Đang hiện cho sinh viên</Chip>}
            {draft.status === 'approved' && !draft.published && <Chip className="border-rose-200 bg-rose-50 text-rose-800">Chưa hiện cho sinh viên</Chip>}
            <Chip className="border-ink-200 bg-ink-50 text-ink-700">{draft.criticUsed ? 'Extractor + Python + Critic' : 'Extractor + Python'}</Chip>
          </div>
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-[12.5px] text-ink-600 md:grid-cols-2">
          <div><dt className="inline text-ink-400">Nguồn: </dt><dd className="inline break-all">{draft.source.location.startsWith('http')
            ? <a href={draft.source.location} target="_blank" rel="noreferrer noopener" className="text-oxford-700 underline">{draft.source.location}</a> : draft.source.location}</dd></div>
          <div><dt className="inline text-ink-400">Người gửi: </dt><dd className="inline">{draft.submitted ? `Sinh viên ${draft.submitter}` : `Quản trị viên ${draft.submitter}`.trim()}</dd></div>
          <div><dt className="inline text-ink-400">Mã bản nháp: </dt><dd className="inline font-mono">{draft.id}</dd></div>
          <div><dt className="inline text-ink-400">Tạo lúc: </dt><dd className="inline">{formatTime(draft.createdAt)}</dd></div>
        </dl>
        {draft.rejectReason && draft.status === 'rejected' && <p className="mt-3 rounded-lg bg-ink-50 p-3 text-[13px] text-ink-700">Lý do từ chối (sinh viên đọc được): {draft.rejectReason}</p>}
      </header>

      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-[13px] text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="whitespace-pre-line rounded-lg bg-rose-50 p-3 text-[13px] text-rose-800">{error}</p>}

      <ReviewPoints draft={draft} />
      {draft.trust && <TrustBlock trust={draft.trust} submitted={draft.submitted} />}

      <section className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><GitBranch className="h-4 w-4 text-ink-500" /> Điều kiện và câu nguồn</h2>
        <p className="mt-1 text-[12.5px] text-ink-500">Mỗi luật: câu sinh viên đọc, điều Python sẽ kiểm tra, và câu trích nguyên văn. Bấm vào câu trích để xem nó trong văn bản nguồn bên phải, cùng các câu xung quanh. Khung tím là nhóm "HOẶC", chỗ hệ thống hay sai nhất: kiểm tra kỹ mọi ngoại lệ "trừ khi", "hoặc" trong nguồn đã có nhánh ở đây.</p>
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0"><Tree node={draft.tree} root onRule={(ruleId, action, text) => act(() => adminApi.changeRule(draft.id, ruleId, action, text),
            action === 'delete' ? `Đã xóa luật ${ruleId}. Duyệt lại để áp dụng.` : action === 'manual' ? `Luật ${ruleId} chuyển sang người xét.` : `Đã sửa câu của ${ruleId}.`)} /></div>
          <SourcePanel document={draft.document} tree={draft.tree} />
        </div>
        {draft.others.length > 0 && <div className="mt-5">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-ink-500">Thông tin khác, không dùng để loại</div>
          <ul className="mt-2 space-y-1.5 text-[13px] text-ink-700">{draft.others.map((item) => <li key={item.id}><span className="font-mono text-[11px] text-ink-400">{item.type}</span> {item.text}</li>)}</ul>
        </div>}
      </section>

      <FieldsForm draft={draft} onSave={(change) => act(() => adminApi.setFields(draft.id, change), 'Đã lưu thông tin. Duyệt lại để áp dụng.')} />
      <AgentDiscussion key={draft.id} draft={draft} />
      <Decision draft={draft} onApprove={async (acceptWarnings, sourceChecked) => {
        if (await act(() => adminApi.approve(draft.id, acceptWarnings, sourceChecked), 'Đã duyệt và đưa lên website.')) onPublished();
      }} onReject={(reason) => act(() => adminApi.reject(draft.id, reason), 'Đã từ chối. Sinh viên sẽ thấy lý do trong mục Đề xuất học bổng.').then((ok) => { if (ok) onPublished(); })} />
      {draft.history.length > 0 && <section className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><History className="h-4 w-4 text-ink-500" /> Lịch sử thao tác</h2>
        <ul className="mt-3 space-y-1.5 text-[12.5px] text-ink-700">
          {draft.history.map((item, index) => <li key={index}><span className="text-ink-400">{formatTime(item.at)}</span> · <span className="font-medium">{item.by}</span> · {ACTIONS[item.action] ?? item.action}{item.detail && <span className="text-ink-500">: {item.detail}</span>}</li>)}
        </ul>
      </section>}
    </fieldset>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return <button onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-ink-50"><ArrowLeft className="h-4 w-4" /> Danh sách chờ duyệt</button>;
}

function ReviewPoints({ draft }: { draft: AdminDraft }) {
  const { errors, warnings } = draft.points;
  if (!errors.length && !warnings.length) return (
    <section className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-[13px] text-emerald-800">
      <CheckCircle2 className="h-4 w-4" /> Không có điểm nào cần xem. Vẫn nên đọc lướt các điều kiện trước khi duyệt.
    </section>
  );
  return (
    <section className="rounded-xl border border-amber-200 bg-white p-5 shadow-card">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><AlertTriangle className="h-4 w-4 text-amber-600" /> Điểm cần xem</h2>
      <p className="mt-1 text-[12.5px] text-ink-500">Tính lại từ bản nháp hiện tại, đúng các kiểm tra mà bước duyệt dùng. Nhãn "hai agent" là chỗ Extractor và Critic chưa thống nhất.</p>
      {errors.length > 0 && <div className="mt-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-rose-700">Phải sửa trước khi duyệt ({errors.length})</div>
        <ul className="mt-2 space-y-1.5">{errors.map((text, index) => <li key={index} className="flex gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-900"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{text}</li>)}</ul>
      </div>}
      {warnings.length > 0 && <div className="mt-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-amber-700">Nên đọc lại ({warnings.length})</div>
        <ul className="mt-2 space-y-1.5">{warnings.map((text, index) => {
          const kind = warningKind(text);
          return <li key={index} className="flex flex-wrap items-start gap-2 rounded-lg bg-amber-50/70 px-3 py-2 text-[13px] text-ink-800">
            <Chip className={kind.multiAgent ? 'border-violet-200 bg-violet-50 text-violet-800' : 'border-amber-200 bg-white text-amber-800'}>{kind.multiAgent ? 'Hai agent · ' : ''}{kind.label}</Chip>
            <span className="min-w-0 flex-1">{text}</span>
          </li>;
        })}</ul>
      </div>}
    </section>
  );
}

function TrustBlock({ trust, submitted }: { trust: NonNullable<AdminDraft['trust']>; submitted: boolean }) {
  const Icon = trust.level === 'official' ? ShieldCheck : ShieldAlert;
  return (
    <section className={`rounded-xl border bg-white p-5 shadow-card ${trust.level === 'risk' ? 'border-rose-300' : 'border-ink-200/80'}`}>
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><Icon className="h-4 w-4 text-ink-500" /> Độ tin cậy của nguồn <Chip className={TRUST[trust.level]}>{trust.label}</Chip></h2>
      <ul className="mt-3 space-y-1 text-[13px] text-ink-700">
        {trust.signals.map((item, index) => <li key={index}><span className={item.kind === 'risk' ? 'font-semibold text-rose-700' : item.kind === 'good' ? 'text-emerald-700' : 'text-amber-700'}>{item.kind === 'good' ? '+' : item.kind === 'risk' ? '!' : '?'}</span> {item.text}{item.quote && <span className="text-ink-500">: "{item.quote}"</span>}</li>)}
      </ul>
      <p className="mt-2 text-[12px] text-ink-500">Các tín hiệu này do quy tắc tính, không do LLM. Nguồn "chính thức" chưa chứng minh học bổng có thật{submitted ? '; học bổng sinh viên gửi phải được bạn tự kiểm tra trang của đơn vị cấp' : ''}.</p>
    </section>
  );
}

function Tree({ node, root = false, onRule }: { node: ConditionNode; root?: boolean; onRule: (ruleId: string, action: 'manual' | 'delete' | 'text', text?: string) => Promise<boolean> }) {
  if (node.kind === 'broken') return <p className="rounded-lg bg-rose-50 p-3 text-[13px] text-rose-800">Lỗi cây điều kiện: {node.id} không tồn tại hoặc lặp vòng</p>;
  if (node.kind === 'rule') return <RuleCard rule={node} onRule={onRule} />;
  const children = node.members.map((member) => <Tree key={member.id} node={member} onRule={onRule} />);
  if (node.operator === 'OR') return (
    <div className="rounded-xl border-2 border-violet-200 bg-violet-50/40 p-3">
      <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-violet-800">
        <GitBranch className="h-3.5 w-3.5" /> Hoặc: chỉ cần đạt một trong {node.members.length} nhánh <span className="font-mono font-normal normal-case text-violet-500">{node.id}</span>
      </div>
      <div className="space-y-2">{node.members.map((member, index) => (
        <div key={member.id}>
          {index > 0 && <div className="my-1 text-center text-[11px] font-semibold uppercase tracking-widest text-violet-500">hoặc</div>}
          <Tree node={member} onRule={onRule} />
        </div>
      ))}</div>
    </div>
  );
  if (root) return <div className="space-y-2.5">{children}</div>;
  return (
    <div className="rounded-xl border border-ink-200 bg-ink-50/40 p-3">
      <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-500">Đạt tất cả <span className="font-mono font-normal normal-case text-ink-400">{node.id}</span></div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function RuleCard({ rule, onRule }: { rule: Extract<ConditionNode, { kind: 'rule' }>; onRule: (ruleId: string, action: 'manual' | 'delete' | 'text', text?: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(rule.text);
  const manual = rule.operator === 'manual';
  return (
    <div id={`admin-rule-${rule.id}`} tabIndex={-1} className="scroll-mt-24 rounded-lg border border-ink-200/80 bg-white p-3.5 focus:outline-none focus:ring-2 focus:ring-oxford-500">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {editing ? <div className="flex flex-wrap gap-2">
            <input value={text} onChange={(event) => setText(event.target.value)} maxLength={250} className="min-w-[240px] flex-1 rounded-lg border border-ink-200 px-2.5 py-1.5 text-[13px]" />
            <button onClick={() => void onRule(rule.id, 'text', text).then((ok) => ok && setEditing(false))} disabled={text.trim().length < 5} className="rounded-lg bg-ink-900 px-2.5 py-1.5 text-[12.5px] text-white disabled:opacity-50">Lưu</button>
            <button onClick={() => { setEditing(false); setText(rule.text); }} className="rounded-lg px-2.5 py-1.5 text-[12.5px] text-ink-600 hover:bg-ink-100">Hủy</button>
          </div> : <div className="text-[13.5px] font-medium text-ink-900">{rule.text}</div>}
          <div className={`mt-1 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[12px] ${manual ? 'bg-amber-50 text-amber-800' : 'bg-ink-100 text-ink-700'}`}>
            {manual ? <UserCheck className="h-3.5 w-3.5" /> : <CircleHelp className="h-3.5 w-3.5" />}Python kiểm tra: {rule.check}
          </div>
        </div>
        <span className="font-mono text-[11px] text-ink-400">{rule.id}</span>
      </div>
      <button type="button" onClick={() => showQuote(rule.quote, rule.id)} title="Xem câu này trong văn bản nguồn"
        className="group mt-2 block w-full border-l-2 border-ink-200 pl-3 text-left text-[12.5px] italic text-ink-600 hover:border-amber-400 hover:bg-amber-50/60">
        "{rule.quote}"
        <span className="ml-1.5 whitespace-nowrap text-[11.5px] not-italic text-oxford-700 opacity-70 group-hover:opacity-100">↗ xem trong nguồn</span>
        {rule.translation && <span className="block not-italic text-ink-500">Dịch: {rule.translation}</span>}
      </button>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {!editing && <button onClick={() => setEditing(true)} className="inline-flex items-center gap-1 rounded-md border border-ink-200 px-2 py-1 text-[12px] text-ink-700 hover:bg-ink-50"><Pencil className="h-3.5 w-3.5" /> Sửa câu cho sinh viên</button>}
        {!manual && <button onClick={() => void onRule(rule.id, 'manual')} className="inline-flex items-center gap-1 rounded-md border border-ink-200 px-2 py-1 text-[12px] text-ink-700 hover:bg-ink-50"><UserCheck className="h-3.5 w-3.5" /> Chuyển sang người xét</button>}
        <button onClick={() => { if (window.confirm(`Xóa luật ${rule.id} khỏi bộ luật? Luật này sẽ không còn được kiểm tra.`)) void onRule(rule.id, 'delete'); }}
          className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[12px] text-rose-700 hover:bg-rose-50"><Trash2 className="h-3.5 w-3.5" /> Xóa luật</button>
      </div>
    </div>
  );
}

function FieldsForm({ draft, onSave }: { draft: AdminDraft; onSave: (change: AdminFields) => Promise<boolean> }) {
  const typed = draft.adminFields;
  const [values, setValues] = useState({
    name: typed.name ?? '', provider: typed.provider ?? '', country: typed.country ?? '', deadline: typed.deadlines ?? '',
    fundingValue: typed.fundingValue ?? '', region: typed.region ?? '', funding: (typed.funding as 'full' | 'partial' | undefined) ?? '',
  });
  const [levels, setLevels] = useState<string[]>((typed.level ?? '').split(',').map((item) => item.trim()).filter(Boolean));
  const [milestones, setMilestones] = useState(draft.milestones);
  const changedMilestones = useMemo(() => JSON.stringify(milestones) !== JSON.stringify(draft.milestones), [milestones, draft.milestones]);
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues({ ...values, [key]: event.target.value });
  const save = () => onSave({
    ...Object.fromEntries(Object.entries(values).filter(([key, value]) => key !== 'funding' && value.trim())),
    funding: (values.funding || null) as AdminFields['funding'], level: levels as AdminFields['level'],
    milestones: changedMilestones ? milestones.filter((item) => item.date.trim() && item.title.trim()) : null,
  });
  const input = 'w-full rounded-lg border border-ink-200 px-2.5 py-1.5 text-[13px] focus:border-oxford-400 focus:outline-none';
  return (
    <section className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
      <h2 className="text-[15px] font-semibold text-ink-900">Thông tin nguồn không có</h2>
      <p className="mt-1 text-[12.5px] text-ink-500">Để trống ô nào thì giữ giá trị đang có (trích từ nguồn: {draft.name || '—'}; {draft.provider || '—'}; {draft.country || '—'}; hạn {draft.deadlines || '—'}).</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="text-[12.5px] text-ink-600">Tên học bổng<input className={input} value={values.name} onChange={set('name')} /></label>
        <label className="text-[12.5px] text-ink-600">Đơn vị cấp<input className={input} value={values.provider} onChange={set('provider')} /></label>
        <label className="text-[12.5px] text-ink-600">Quốc gia<input className={input} value={values.country} onChange={set('country')} /></label>
        <label className="text-[12.5px] text-ink-600">Hạn nộp (dd/mm/yyyy)<input className={input} value={values.deadline} onChange={set('deadline')} placeholder="15/01/2027" /></label>
        <label className="text-[12.5px] text-ink-600">Loại tài trợ<select className={input} value={values.funding} onChange={set('funding')}>
          <option value="">Chưa chọn</option><option value="full">Toàn phần</option><option value="partial">Bán phần</option></select></label>
        <label className="text-[12.5px] text-ink-600">Mức tài trợ<input className={input} value={values.fundingValue} onChange={set('fundingValue')} placeholder="18.000 GBP/năm" /></label>
        <label className="text-[12.5px] text-ink-600">Khu vực<input className={input} value={values.region} onChange={set('region')} placeholder="Châu Âu" /></label>
        <fieldset className="text-[12.5px] text-ink-600"><legend>Bậc học</legend><div className="mt-1.5 flex gap-3">{LEVELS.map((level) => (
          <label key={level.id} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={levels.includes(level.id)}
            onChange={(event) => setLevels(event.target.checked ? [...levels, level.id] : levels.filter((item) => item !== level.id))} />{level.label}</label>
        ))}</div></fieldset>
      </div>
      <div className="mt-4">
        <div className="text-[12.5px] font-medium text-ink-700">Các mốc thời gian khác</div>
        <div className="mt-2 space-y-2">{milestones.map((item, index) => (
          <div key={index} className="flex gap-2">
            <input className={`${input} max-w-[130px]`} value={item.date} placeholder="15/01/2027" onChange={(event) => setMilestones(milestones.map((m, i) => i === index ? { ...m, date: event.target.value } : m))} />
            <input className={input} value={item.title} placeholder="Nộp hồ sơ vào trường" onChange={(event) => setMilestones(milestones.map((m, i) => i === index ? { ...m, title: event.target.value } : m))} />
            <button type="button" onClick={() => setMilestones(milestones.filter((_, i) => i !== index))} aria-label="Bỏ mốc" className="rounded-lg px-2 text-ink-400 hover:bg-ink-100"><Ban className="h-4 w-4" /></button>
          </div>
        ))}</div>
        <button type="button" onClick={() => setMilestones([...milestones, { date: '', title: '' }])} className="mt-2 text-[12.5px] text-oxford-700 underline">Thêm mốc</button>
      </div>
      <button onClick={() => void save()} className="mt-4 rounded-lg bg-ink-900 px-3 py-2 text-[13px] font-medium text-white">Lưu thông tin</button>
    </section>
  );
}

function Decision({ draft, onApprove, onReject }: { draft: AdminDraft; onApprove: (acceptWarnings: boolean, sourceChecked: boolean) => Promise<void>; onReject: (reason: string) => Promise<void> }) {
  const [accept, setAccept] = useState(false);
  const [sourceChecked, setSourceChecked] = useState(false);
  const [reason, setReason] = useState('');
  const { errors, warnings } = draft.points;
  const ready = !errors.length && (!warnings.length || accept) && (!draft.submitted || sourceChecked);
  return (
    <section className="grid gap-4 rounded-xl border border-ink-300 bg-white p-5 shadow-card md:grid-cols-2">
      <div>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Duyệt</h2>
        <p className="mt-1 text-[12.5px] text-ink-500">Duyệt thì học bổng hiện ngay cho sinh viên, kèm các điều kiện ở trên.{draft.published ? ' Bản đang hiện sẽ được thay bằng bản này.' : ''}</p>
        {errors.length > 0 && <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-[12.5px] text-rose-800">Còn {errors.length} lỗi phải sửa. Sửa luật ở trên (chuyển sang người xét hoặc xóa), hoặc sửa draft.json rồi tải lại.</p>}
        {warnings.length > 0 && <label className="mt-3 flex items-start gap-2 text-[13px] text-ink-800"><input type="checkbox" className="mt-0.5" checked={accept} onChange={(event) => setAccept(event.target.checked)} />Đã đọc {warnings.length} điểm cần xem và đồng ý</label>}
        {draft.submitted && <label className="mt-2 flex items-start gap-2 text-[13px] text-ink-800"><input type="checkbox" className="mt-0.5" checked={sourceChecked} onChange={(event) => setSourceChecked(event.target.checked)} />Đã tự kiểm tra trang chính thức của đơn vị cấp: học bổng này có thật</label>}
        <button disabled={!ready} onClick={() => void onApprove(accept, sourceChecked)} className="mt-3 rounded-lg bg-emerald-700 px-4 py-2 text-[13px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">Duyệt và đưa lên website</button>
      </div>
      <div>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900"><XCircle className="h-4 w-4 text-rose-600" /> Từ chối</h2>
        <p className="mt-1 text-[12.5px] text-ink-500">Sinh viên gửi học bổng này sẽ đọc lý do trong mục "Đề xuất học bổng".{draft.published ? ' Học bổng sẽ bị gỡ khỏi website.' : ''}</p>
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} rows={3} placeholder="Ví dụ: Không tìm thấy học bổng này trên trang chính thức của trường."
          className="mt-3 w-full rounded-lg border border-ink-200 px-2.5 py-2 text-[13px] focus:border-oxford-400 focus:outline-none" />
        <div className="flex items-center justify-between text-[11.5px] text-ink-400"><span>Từ 5 đến 300 ký tự</span><span>{reason.trim().length}/300</span></div>
        <button disabled={reason.trim().length < 5} onClick={() => void onReject(reason.trim())} className="mt-2 rounded-lg border border-rose-300 px-4 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40">Từ chối</button>
      </div>
    </section>
  );
}

/** While a source is read: the step the tool is on and whether it is waiting for the model. After it stopped: why, and a way to try again. */
function RunProgress({ row, onRetried }: { row: AdminDraftRow; onRetried: () => Promise<void> | void }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  // A run from before progress was recorded has no log: it can still be run again.
  const progress = row.progress ?? { step: 'không rõ (chạy trước khi có nhật ký)', last: '', stopped: null, error: null, updatedAt: null, tail: [] };
  const now = Date.now();
  const minutes = (from: number | null) => (from == null ? null : Math.max(0, Math.round((now - from) / 60000)));
  const running = minutes(row.submittedAt ? Date.parse(row.submittedAt) : null);
  const quiet = minutes(progress.updatedAt != null ? progress.updatedAt * 1000 : null);
  const waiting = /HTTP (429|503|500)|chờ \d+ giây/.test(progress.last);
  const retry = async () => {
    setBusy(true); setFailure('');
    try { await adminApi.retry(row.id); await onRetried(); }
    catch (err) { setFailure(err instanceof Error ? err.message : 'Chưa chạy lại được.'); }
    finally { setBusy(false); }
  };
  if (row.state === 'reading') return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[12.5px] text-sky-900">
      <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-sky-600" /></span>
      <span>Đang ở bước: <b>{progress.step}</b></span>
      {running != null && <span className="text-sky-700">· đã chạy {running} phút</span>}
      {waiting && <span className="w-full text-amber-800">Gemini đang bận hoặc giới hạn tốc độ ({progress.last}). Hệ thống tự chờ rồi gọi lại, không cần làm gì.</span>}
      {!waiting && quiet != null && quiet >= 5 && <span className="w-full text-sky-800">Đã {quiet} phút chưa sang bước mới: một lần gọi Gemini với tài liệu dài có thể mất vài phút.</span>}
    </div>
  );
  return (
    <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-[12.5px] text-rose-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p>Dừng ở bước: <b>{progress.step}</b></p>
          {progress.stopped && <p>Lý do: {progress.stopped}</p>}
          {progress.error && <p className="break-words font-mono text-[11.5px] text-rose-800">{progress.error}</p>}
        </div>
        <button type="button" disabled={busy} onClick={(event) => { event.stopPropagation(); void retry(); }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ink-900 px-3 py-1.5 text-[12.5px] font-medium text-white disabled:opacity-50">
          <RotateCcw className="h-3.5 w-3.5" />{busy ? 'Đang gửi…' : 'Chạy lại'}
        </button>
      </div>
      {failure && <p className="mt-1 text-rose-700">{failure}</p>}
      {progress.tail.length > 0 && <details className="mt-1.5">
        <summary className="cursor-pointer text-[12px] text-rose-700">Xem nhật ký</summary>
        <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-white/80 p-2 font-mono text-[11px] text-ink-700">{progress.tail.join('\n')}</pre>
      </details>}
    </div>
  );
}
