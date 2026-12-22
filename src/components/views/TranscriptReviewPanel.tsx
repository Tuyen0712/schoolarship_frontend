import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import type { CertificateFields, ScholarshipDocument, StudentProfile, TranscriptFields } from '../../types/scholarship';
import { ApplyKey, compareWithProfile, documentRows } from '../../utils/evidence';
import { ComparisonList } from '../ui/ComparisonList';
import { CertificateForm } from './CertificateForm';

export interface TranscriptActions {
  onScanTranscript: (id: string) => Promise<boolean>;
  onReplaceTranscript: (id: string, file: File) => Promise<boolean>;
  onConfirmTranscript: (id: string, runId: string, fields: TranscriptFields) => Promise<boolean>;
  onConfirmCertificate: (id: string, runId: string, fields: CertificateFields) => Promise<boolean>;
  onApplyDocument: (id: string, key: ApplyKey) => Promise<boolean>;
  profile: StudentProfile;
}

interface Props extends TranscriptActions { document: ScholarshipDocument }

export function TranscriptReviewPanel({ document: doc, onScanTranscript, onReplaceTranscript, onConfirmTranscript, onConfirmCertificate, onApplyDocument, profile }: Props) {
  const isTranscript = doc.category === 'Bảng điểm';
  const label = isTranscript ? 'bảng điểm' : 'chứng chỉ';
  const ocr = doc.ocrResult ?? {};
  const initial = ocr.reviewedFields ?? ocr.fields;
  const [draft, setDraft] = useState<TranscriptFields>(() => ({
    fullName: initial?.fullName ?? '', university: initial?.university ?? '',
    gpa: initial?.gpa ?? null, gpaScale: initial?.gpaScale ?? null,
    courses: initial?.courses?.map((course) => ({ ...course })) ?? [],
  }));
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const operationLock = useRef(false);
  const reviewable = ocr.status === 'awaiting_review';
  const confirmed = ocr.status === 'confirmed';
  const processing = ocr.status === 'processing';
  const preview = api.documentPreviewUrl(doc.id, ocr.runId);
  const isPdf = doc.name.toLowerCase().endsWith('.pdf');
  const isImage = /\.(png|jpe?g)$/i.test(doc.name);

  // The panel is mounted again after confirming; show the comparison, not the end of the form.
  const topRef = useRef<HTMLElement>(null);
  useEffect(() => { if (confirmed) topRef.current?.scrollIntoView({ block: 'start' }); }, [confirmed]);

  const perform = async (action: () => Promise<boolean>) => {
    if (operationLock.current) return;
    operationLock.current = true;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thực hiện được thao tác.'); }
    finally { operationLock.current = false; setBusy(false); }
  };
  const replace = (file?: File) => {
    if (!file) return;
    if (!/\.(pdf|png|jpe?g)$/i.test(file.name) || file.size === 0 || file.size > 20 * 1024 * 1024) {
      setError('Chọn ảnh PNG/JPG hoặc PDF không rỗng, tối đa 20 MB.');
      return;
    }
    void perform(() => onReplaceTranscript(doc.id, file));
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!reviewable || !ocr.runId || !acknowledged) return;
    if (!draft.fullName.trim() || !draft.university.trim() || draft.gpa === null || draft.gpaScale === null ||
        !Number.isFinite(draft.gpa) || draft.gpa < 0 || draft.gpa > draft.gpaScale) {
      setError('Điền đầy đủ họ tên, trường, GPA và thang điểm hợp lệ.');
      return;
    }
    if (draft.courses.some((course) => !course.name.trim() || !course.score.trim() ||
        (course.credits !== null && (!Number.isFinite(course.credits) || course.credits < 0 || course.credits > 50)))) {
      setError('Kiểm tra tên môn, điểm và tín chỉ ở từng dòng. Xóa dòng trống nếu không sử dụng.');
      return;
    }
    void perform(() => onConfirmTranscript(doc.id, ocr.runId!, draft));
  };
  const inputClass = 'w-full rounded border border-ink-300 bg-white px-3 py-2 text-sm disabled:bg-ink-50';

  return (
    <section ref={topRef} className="mt-5 space-y-4" aria-label={`Rà soát ${label}`} aria-busy={busy}>
      <div role="status" className={`rounded-lg p-4 text-sm ${ocr.status === 'retake_required' ? 'bg-amber-50 text-amber-900' : 'bg-blue-50 text-blue-900'}`}>
        <strong>{confirmed ? 'Đã xác nhận thông tin' : ocr.status === 'retake_required' ? `Cần chụp lại ${label}` : ocr.status === 'failed' ? 'Chưa đọc được tài liệu' : processing ? `Đang đọc ${label}` : reviewable ? 'Kiểm tra kết quả trước khi xác nhận' : 'Tài liệu chưa được đọc'}</strong>
        <p className="mt-1">{confirmed ? 'Kết quả bên dưới là thông tin bạn đã xác nhận. Để chỉnh sửa, hãy quét lại hoặc thay tệp.' : ocr.message ?? 'Nhấn Đọc tài liệu hoặc tải lên bản chụp/PDF mới.'}</p>
        {processing && <p className="mt-1">Đóng cửa sổ này và chọn Tải lại dữ liệu sau khi xử lý xong. Nếu trạng thái bị treo, có thể thử quét lại sau 90 giây.</p>}
        
        {ocr.pages?.map((page) => <div key={page.page} className="mt-2">
          Trang {page.page}: điểm tin cậy OCR {page.confidence}/100.
          {page.issues.map((issue) => <p key={issue}>• {issue}</p>)}
        </div>)}
        <p className="mt-2">Điểm tin cậy chỉ là tín hiệu của OCR, không đảm bảo đọc đúng. Luôn đối chiếu toàn bộ bản gốc.</p>
      </div>
      {confirmed && (
        <div className="rounded-lg border border-ink-300 p-4">
          <h4 className="mb-3 font-semibold">So với hồ sơ bạn đã khai</h4>
          <ComparisonList rows={documentRows(doc, profile)} onApply={(key) => void perform(() => onApplyDocument(doc.id, key))} />
        </div>
      )}
      {confirmed && (ocr.checks?.length ?? 0) > 0 && (
        <ul className="space-y-1.5 rounded-lg border border-ink-200 p-4 text-sm" aria-label="Kết quả đối chiếu">
          {ocr.checks!.map((check) => (
            <li key={check.label} className={check.ok ? 'text-emerald-800' : 'text-amber-800'}>
              <strong className="font-semibold">{check.ok ? '✓' : '!'} {check.label}:</strong> {check.detail}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <fieldset disabled={busy} className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void perform(() => onScanTranscript(doc.id))} className="rounded border px-3 py-2 text-sm">
          {busy ? 'Đang xử lý…' : confirmed ? 'Quét lại để sửa thông tin' : 'Đọc / quét lại tài liệu'}
        </button>
        <button type="button" onClick={() => uploadRef.current?.click()} className="rounded border px-3 py-2 text-sm">Tải bản rõ hơn</button>
        <button type="button" onClick={() => cameraRef.current?.click()} className="rounded border px-3 py-2 text-sm">Chụp lại ảnh</button>
        <input ref={uploadRef} type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => { replace(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={cameraRef} type="file" accept="image/jpeg,image/png" capture="environment" className="hidden" onChange={(e) => { replace(e.target.files?.[0]); e.target.value = ''; }} />
      </fieldset>
      <p className="text-xs text-ink-500">Chụp đủ bốn góc, đặt máy song song trang giấy, lấy nét vào chữ và tránh bóng/lóa. PDF tối đa 3 trang mỗi tệp. Chụp lại sẽ thay tệp của tài liệu này và giữ các học bổng đã liên kết.</p>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <h4 className="font-semibold">Bản gốc để đối chiếu</h4>
          {isPdf ? <iframe title="Tài liệu gốc" src={preview} className="h-[560px] w-full rounded border" />
            : isImage && !previewFailed ? <img src={preview} alt="Tài liệu gốc" onError={() => setPreviewFailed(true)} className="max-h-[560px] w-full rounded border object-contain" />
            : <p className="text-sm">Không xem trước được tệp. Hãy tải bản gốc hoặc thay bằng ảnh/PDF.</p>}
          <a href={api.documentDownloadUrl(doc.id)} target="_blank" rel="noreferrer" className="text-sm underline">Tải bản gốc để xem đầy đủ</a>
          {ocr.rawText && <details className="rounded border p-3">
            <summary className="cursor-pointer text-sm">Văn bản OCR chưa chỉnh sửa</summary>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs">{ocr.rawText}</pre>
          </details>}
        </div>
        {isTranscript ? <form onSubmit={submit} className="space-y-3">
          <h4 className="font-semibold">Thông tin cần xác nhận</h4>
          {ocr.warnings?.map((warning) => <p key={warning} className="text-xs text-amber-800">{warning}</p>)}
          {!reviewable && !confirmed && <p className="text-sm">Chỉ xác nhận khi đã đọc được tài liệu đủ rõ. Hãy xử lý thông báo phía trên rồi quét lại.</p>}
          <fieldset disabled={!reviewable || busy} className="space-y-3">
            <label className="block text-sm">Họ tên trên bảng điểm
              <input required maxLength={150} value={draft.fullName} onChange={(e) => { setAcknowledged(false); setDraft({ ...draft, fullName: e.target.value }); }} className={inputClass} />
            </label>
            <label className="block text-sm">Trường / cơ sở đào tạo
              <input required maxLength={255} value={draft.university} onChange={(e) => { setAcknowledged(false); setDraft({ ...draft, university: e.target.value }); }} className={inputClass} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">GPA tích lũy
                <input required type="number" min={0} max={draft.gpaScale ?? 100} step="0.01" value={draft.gpa ?? ''}
                  onChange={(e) => { setAcknowledged(false); setDraft({ ...draft, gpa: e.target.value === '' ? null : Number(e.target.value) }); }} className={inputClass} />
              </label>
              <label className="text-sm">Thang điểm
                <select required value={draft.gpaScale ?? ''} onChange={(e) => { setAcknowledged(false); setDraft({ ...draft, gpaScale: e.target.value ? Number(e.target.value) as 4 | 10 | 100 : null }); }} className={inputClass}>
                  <option value="">Chọn theo bản gốc</option><option value="4">4</option><option value="10">10</option><option value="100">100</option>
                </select>
              </label>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Môn học — kiểm tra tên, tín chỉ và điểm</p>
              {draft.courses.length === 0 && <p className="text-xs">Chưa nhận diện được dòng môn học. Có thể bổ sung thủ công từ bản gốc.</p>}
              {draft.courses.map((course, index) => <div key={index} className="grid grid-cols-12 gap-1 rounded border p-2">
                <input aria-label={`Tên môn ${index + 1}`} required maxLength={200} value={course.name} className={`${inputClass} col-span-12`}
                  onChange={(e) => { setAcknowledged(false); setDraft({ ...draft, courses: draft.courses.map((c, i) => i === index ? { ...c, name: e.target.value } : c) }); }} />
                <input aria-label={`Tín chỉ môn ${index + 1}`} placeholder="Tín chỉ" type="number" min={0} max={50} step="0.1" value={course.credits ?? ''} className={`${inputClass} col-span-5`}
                  onChange={(e) => { setAcknowledged(false); setDraft({ ...draft, courses: draft.courses.map((c, i) => i === index ? { ...c, credits: e.target.value === '' ? null : Number(e.target.value) } : c) }); }} />
                <input aria-label={`Điểm môn ${index + 1}`} required maxLength={30} placeholder="Điểm" value={course.score} className={`${inputClass} col-span-5`}
                  onChange={(e) => { setAcknowledged(false); setDraft({ ...draft, courses: draft.courses.map((c, i) => i === index ? { ...c, score: e.target.value } : c) }); }} />
                <button type="button" aria-label={`Xóa môn ${index + 1}`} className="col-span-2 text-sm text-red-700"
                  onClick={() => { setAcknowledged(false); setDraft({ ...draft, courses: draft.courses.filter((_, i) => i !== index) }); }}>Xóa</button>
              </div>)}
              <button type="button" disabled={draft.courses.length >= 200} className="text-sm underline"
                onClick={() => { setAcknowledged(false); setDraft({ ...draft, courses: [...draft.courses, { name: '', credits: null, score: '' }] }); }}>+ Thêm môn học</button>
            </div>
            {reviewable && draft.gpa !== null && draft.gpaScale !== null && (
              <div className="rounded border border-ink-200 p-3">
                <p className="mb-2 text-sm font-medium">So với hồ sơ bạn đã khai</p>
                <ComparisonList rows={compareWithProfile('Bảng điểm', draft, profile)} />
              </div>
            )}
            <label className="flex items-start gap-2 text-sm"><input required type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />Tôi đã đối chiếu tất cả thông tin với bản gốc và sửa các nội dung sai hoặc còn thiếu</label>
            {reviewable && <button disabled={!acknowledged || busy} type="submit" className="rounded bg-ink-900 px-4 py-2 text-sm text-white disabled:opacity-50">Xác nhận thông tin bảng điểm</button>}
          </fieldset>
        </form> : <CertificateForm initial={initial} warnings={ocr.warnings ?? []} editable={reviewable && !busy}
          profile={profile} onConfirm={(fields) => void perform(() => onConfirmCertificate(doc.id, ocr.runId!, fields))} />}
      </div>
    </section>
  );
}
