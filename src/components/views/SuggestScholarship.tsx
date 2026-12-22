import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Plus, X } from 'lucide-react';
import { api } from '../../api/client';
import type { ScholarshipSubmission } from '../../types/scholarship';
import { formatDateVN } from '../../utils/scoring';

const STATUS: Record<ScholarshipSubmission['status'], { label: string; className: string }> = {
  queued: { label: 'Đã nhận, đang chờ đọc', className: 'border-oxford-200 bg-oxford-50 text-oxford-800' },
  processing: { label: 'Hệ thống đang đọc', className: 'border-oxford-200 bg-oxford-50 text-oxford-800' },
  awaiting_review: { label: 'Chờ xét duyệt', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  needs_admin: { label: 'Chờ xét duyệt', className: 'border-amber-200 bg-amber-50 text-amber-800' },
  failed: { label: 'Không đọc được', className: 'border-rose-200 bg-rose-50 text-rose-800' },
  approved: { label: 'Đã duyệt, sắp lên trang', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  rejected: { label: 'Không được duyệt', className: 'border-rose-200 bg-rose-50 text-rose-800' },
  published: { label: 'Đã có trên trang', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
};

interface Props { onOpenAssessment: (id: string) => void; knownIds: string[]; historyOnly?: boolean }

export function SuggestScholarship({ onOpenAssessment, knownIds, historyOnly = false }: Props) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'link' | 'pdf'>('link');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<ScholarshipSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const sendingRef = useRef(false);

  const load = useCallback(async () => {
    try { setItems(await api.submissions()); setLoadError(''); }
    catch { setLoadError('Không tải được lịch sử đề xuất. Vui lòng thử lại.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (historyOnly) void load(); }, [load, historyOnly]);
  const reading = items.some((item) => item.status === 'queued' || item.status === 'processing');
  useEffect(() => {
    if (!reading) return undefined;
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [reading, load]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  const start = () => { setSent(false); setError(''); setUrl(''); setFile(null); setOpen(true); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sendingRef.current) return;
    if (mode === 'pdf' && (!file || !/\.pdf$/i.test(file.name) || file.size > 20 * 1024 * 1024)) {
      setError('Chọn một tệp PDF, tối đa 20 MB.');
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setError('');
    try {
      await api.submitScholarship(url.trim(), mode === 'pdf' ? file : null);
      setSent(true);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa gửi được, bạn thử lại nhé.');
    } finally { sendingRef.current = false; setSending(false); }
  };
  const input = 'mt-1 w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-[13px] focus:border-oxford-500 focus:outline-none';

  return (
    <>
      {!historyOnly && <div className="flex flex-col justify-between gap-3 rounded-xl border border-ink-200/80 bg-white px-5 py-4 shadow-card sm:flex-row sm:items-center">
        <div>
          <h2 className="text-[14.5px] font-semibold text-ink-900">Biết một học bổng chưa có ở đây?</h2>
          <p className="mt-0.5 text-[12.5px] text-ink-500">Gửi link hoặc tệp PDF. Chúng tôi kiểm tra rồi mới đưa lên trang.</p>
        </div>
        <button onClick={start} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink-900 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-oxford-800">
          <Plus className="h-3.5 w-3.5" /> Đề xuất học bổng
        </button>
      </div>}
      {historyOnly && loading && <p role="status">Đang tải lịch sử đề xuất…</p>}
      {historyOnly && loadError && <p role="alert">{loadError} <button className="underline" onClick={() => void load()}>Thử lại</button></p>}
      {historyOnly && !loading && !loadError && items.length === 0 && <p className="rounded-xl border border-ink-200 bg-white p-6 text-sm text-ink-500">Bạn chưa gửi đề xuất học bổng nào.</p>}
      {historyOnly && items.length > 0 && (
        <details open className="rounded-xl border border-ink-200/80 bg-white px-5 py-3.5 shadow-card">
          <summary className="cursor-pointer text-[13px] font-medium text-ink-800">Học bổng bạn đã gửi ({items.length})</summary>
          <ul className="mt-3 divide-y divide-ink-100">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="break-words text-[13px] font-medium text-ink-900">{item.title}</div>
                  <div className="mt-0.5 text-[11.5px] text-ink-500">Gửi ngày {formatDateVN(item.createdAt)}</div>
                  {item.message && <p className="mt-1 text-[12px] text-ink-600">Lý do: {item.message}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${STATUS[item.status].className}`}>{STATUS[item.status].label}</span>
                  {item.status === 'published' && item.scholarshipId && knownIds.includes(item.scholarshipId) && (
                    <button onClick={() => onOpenAssessment(item.scholarshipId!)} className="text-[12px] font-medium text-oxford-700 underline">Xem</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/40 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Đề xuất học bổng" onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-ink-200 bg-white p-6 shadow-elevated">
            {sent ? (
              <div role="status" className="py-4 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h3 className="mt-3 text-[18px] font-semibold text-ink-900">Cảm ơn bạn!</h3>
                <p className="mx-auto mt-2 max-w-sm text-[13.5px] leading-relaxed text-ink-600">
                  Hệ thống đang đọc học bổng này. Sau đó chúng tôi sẽ kiểm tra độ uy tín của nguồn và xét duyệt trước khi đưa lên trang. Bạn theo dõi tại My Profile → Học bổng đã đề xuất.
                </p>
                <button autoFocus onClick={() => setOpen(false)} className="mt-5 rounded-lg bg-ink-900 px-5 py-2 text-[13px] font-medium text-white hover:bg-oxford-800">Đóng</button>
              </div>
            ) : (
              <form onSubmit={submit}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-[17px] font-semibold text-ink-900">Đề xuất học bổng</h3>
                  <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="rounded-md p-1 text-ink-400 hover:bg-ink-100"><X className="h-4 w-4" /></button>
                </div>
                <div className="mt-4 flex rounded-lg border border-ink-200 bg-ink-50 p-0.5" role="group" aria-label="Cách gửi">
                  {([['link', 'Link trang web'], ['pdf', 'Tệp PDF']] as const).map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={mode === value} onClick={() => { setMode(value); setError(''); }}
                      className={`flex-1 rounded-md px-3 py-1.5 text-[12.5px] font-medium ${mode === value ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'}`}>{label}</button>
                  ))}
                </div>
                {mode === 'pdf' && (
                  <label className="mt-4 block text-[12.5px] font-medium text-ink-700">Tệp PDF của học bổng
                    <input type="file" accept=".pdf,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={input} />
                  </label>
                )}
                <label className="mt-4 block text-[12.5px] font-medium text-ink-700">{mode === 'link' ? 'Link trang học bổng' : 'Link trang chính thức (nếu có)'}
                  <input autoFocus={mode === 'link'} type="url" required={mode === 'link'} maxLength={2000} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} className={input} />
                </label>
                <p className="mt-2 text-[12px] leading-relaxed text-ink-500">
                  {mode === 'link' ? 'Nên gửi trang của chính đơn vị cấp học bổng và đúng trang ghi điều kiện, để được duyệt nhanh hơn.' : 'PDF phải là bản có chữ bôi đen được. Có link trang chính thức thì chúng tôi kiểm tra nguồn nhanh hơn.'}
                </p>
                {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800">{error}</p>}
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-[12.5px] text-ink-600 hover:bg-ink-100">Hủy</button>
                  <button type="submit" disabled={sending} className="rounded-lg bg-ink-900 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-oxford-800 disabled:opacity-60">{sending ? 'Đang gửi…' : 'Gửi học bổng'}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
