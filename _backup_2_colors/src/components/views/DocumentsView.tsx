
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { TranscriptActions, TranscriptReviewPanel } from './TranscriptReviewPanel';
import {
  CheckCircle2,
  Eye,
  FileText,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  DocumentCategory,
  Scholarship,
  ScholarshipDocument,
} from '../../types/scholarship';
import { formatBytes, formatDateVN } from '../../utils/scoring';
import { documentRows } from '../../utils/evidence';
import { ScanBadge } from '../ui/Badges';

interface DocumentsViewProps extends TranscriptActions {
  errorMessage: string;
  documents: ScholarshipDocument[];
  scholarships: Scholarship[];
  onUploadDocument: (file: File, category: DocumentCategory, linkedIds: string[]) => Promise<boolean>;
  onUpdateDocument: (doc: ScholarshipDocument) => Promise<boolean>;
  onDeleteDocument: (id: string) => Promise<boolean>;
}

const CATEGORIES: DocumentCategory[] = [
  'Bảng điểm',
  'Chứng chỉ',
  'CV / Resume',
  'SOP / Essay',
  'Thư giới thiệu',
  'Khác',
];

// These are read by OCR and compared with the profile; the others are only stored.
const isReviewed = (category: DocumentCategory) => category === 'Bảng điểm' || category === 'Chứng chỉ';

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  errorMessage,
  documents,
  scholarships,
  onUploadDocument,
  onUpdateDocument,
  onDeleteDocument,
  onScanTranscript,
  onReplaceTranscript,
  onConfirmTranscript,
  onConfirmCertificate,
  onApplyDocument,
  profile,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'Tất cả' | DocumentCategory>('Tất cả');
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('Bảng điểm');
  const [uploadLinkIds, setUploadLinkIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const uploadingRef = useRef(false);
  const [dragActive, setDragActive] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<ScholarshipDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const knownDocumentIds = useRef(new Set(documents.map((doc) => doc.id)));
  useEffect(() => {
    const addedDocument = documents.find((doc) => isReviewed(doc.category) && !knownDocumentIds.current.has(doc.id));
    knownDocumentIds.current = new Set(documents.map((doc) => doc.id));
    setPreviewDoc((current) => addedDocument ?? (current ? documents.find((doc) => doc.id === current.id) ?? null : null));
  }, [documents]);

  const filteredDocs =
    selectedCategory === 'Tất cả'
      ? documents
      : documents.filter((d) => d.category === selectedCategory);

  const totalSize = documents.reduce((s, d) => s + d.sizeBytes, 0);
  const verifiedCount = documents.filter((d) => d.scanStatus === 'verified').length;
  const reviewCount = documents.filter((d) => d.scanStatus !== 'verified').length;

  const processFiles = async (fileList: FileList | null) => {
    if (!fileList?.length || uploadingRef.current) return;
    uploadingRef.current = true;
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        if (!await onUploadDocument(file, uploadCategory, uploadLinkIds)) break;
      }
    } finally {
      uploadingRef.current = false;
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const toggleLinkId = (id: string) => {
    setUploadLinkIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleVerify = async (doc: ScholarshipDocument) => {
    if (isReviewed(doc.category)) {
      setPreviewDoc(doc);
      return;
    }
    const next: ScholarshipDocument = {
      ...doc,
      scanStatus: doc.scanStatus === 'verified' ? 'needs_review' : 'verified',
    };
    if (await onUpdateDocument(next)) {
      setPreviewDoc((current) => current?.id === doc.id ? next : current);
    }
  };

  return (
    <div className="space-y-6">
      {uploading && <p role="status">Đang tải tài liệu lên server…</p>}
      <p className="text-sm text-ink-500">Tải bảng điểm hoặc chứng chỉ lên, hệ thống đọc rồi so với những gì bạn đã khai trong hồ sơ: trùng, khác, hay có thông tin mới để thêm vào. CV, bài luận và thư giới thiệu chỉ được lưu, không đọc tự động.</p>
      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
          <div className="text-[11.5px] font-medium text-ink-500">Tổng số tài liệu</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-ink-900 tabular-nums">
            {documents.length}
          </div>
          <div className="mt-0.5 text-[11.5px] text-ink-500">
            Dung lượng lưu trữ: {formatBytes(totalSize)}
          </div>
        </div>
        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
          <div className="text-[11.5px] font-medium text-ink-500">Đã xác nhận tài liệu</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-emerald-700 tabular-nums">
            {verifiedCount}
          </div>
          <div className="mt-0.5 text-[11.5px] text-ink-500">
            {documents.filter((d) => documentRows(d, profile).some((row) => row.result !== 'match')).length} tài liệu có điểm khác hoặc mới so với hồ sơ
          </div>
        </div>
        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
          <div className="text-[11.5px] font-medium text-ink-500">Cần kiểm tra / Đang quét</div>
          <div className="mt-1.5 font-mono text-[24px] font-semibold text-amber-700 tabular-nums">
            {reviewCount}
          </div>
          <div className="mt-0.5 text-[11.5px] text-ink-500">
            Mở từng tài liệu để kiểm tra và xác nhận
          </div>
        </div>
      </div>


      {/* Upload Dropzone Card */}
      <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="space-y-3 lg:col-span-2">
            <h2 className="text-[14.5px] font-semibold text-ink-900">Tải lên tài liệu mới</h2>
            <p className="text-[12px] text-ink-500 leading-relaxed">
              Chọn phân loại và gắn thẻ học bổng trước khi kéo thả tệp PDF, DOCX hoặc hình ảnh.
              Bảng điểm và chứng chỉ nên dùng PDF gốc để đọc chính xác nhất.
            </p>
            <div>
              <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                Phân loại tài liệu
              </label>
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
                className="mt-1 w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-[12.5px] focus:border-oxford-500 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                Liên kết học bổng
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {scholarships.map((s) => {
                  const active = uploadLinkIds.includes(s.id);
                  return (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => toggleLinkId(s.id)}
                      className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-oxford-400 bg-oxford-50 text-oxford-800'
                          : 'border-ink-200 bg-white text-ink-500 hover:bg-ink-50'
                      }`}
                    >
                      {s.code}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              processFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all lg:col-span-3 ${
              dragActive
                ? 'border-oxford-500 bg-oxford-50/70'
                : 'border-ink-300/90 bg-ink-50/50 hover:border-oxford-400 hover:bg-oxford-50/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
              className="hidden"
              onChange={(e) => processFiles(e.target.files)}
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-ink-200 bg-white text-oxford-700 shadow-sm">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div className="mt-3 text-[13.5px] font-semibold text-ink-900">
              Kéo thả tệp vào đây hoặc nhấn để chọn từ máy
            </div>
            <div className="mt-1 text-[12px] text-ink-500">
              Hỗ trợ PDF, DOC, DOCX, PNG, JPG · Tối đa 20 MB mỗi tệp
            </div>
          </div>
        </div>
      </div>

      {/* Category Filters + Table */}
      <div className="rounded-xl border border-ink-200/80 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['Tất cả', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  selectedCategory === cat
                    ? 'bg-ink-900 text-white'
                    : 'bg-ink-50 text-ink-600 hover:bg-ink-100 hover:text-ink-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-ink-500 tabular-nums">
            {filteredDocs.length} tệp
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-ink-100 bg-ink-50/60 text-[11px] uppercase tracking-wider text-ink-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">Tài liệu</th>
                <th className="px-3 py-2.5 font-medium">Phân loại</th>
                <th className="px-3 py-2.5 font-medium">Kích thước</th>
                <th className="px-3 py-2.5 font-medium">Ngày tải</th>
                <th className="px-3 py-2.5 font-medium">Học bổng liên kết</th>
                <th className="px-3 py-2.5 font-medium">Trạng thái kiểm tra</th>
                <th className="px-5 py-2.5 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[13px] text-ink-500">
                    Chưa có tài liệu nào trong phân loại này.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-ink-50/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink-200 bg-ink-50 text-ink-600">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="max-w-[260px] truncate font-medium text-ink-900">
                            {doc.name}
                          </div>
                          <div className="font-mono text-[10.5px] text-ink-400 tabular-nums">
                            Độ tin cậy trích xuất: {doc.confidence}%
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-md border border-ink-200 bg-white px-2 py-0.5 text-[11px] font-medium text-ink-700 whitespace-nowrap">
                        {doc.category}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 font-mono text-[12px] text-ink-600 tabular-nums whitespace-nowrap">
                      {formatBytes(doc.sizeBytes)}
                    </td>
                    <td className="px-3 py-3.5 font-mono text-[12px] text-ink-600 tabular-nums whitespace-nowrap">
                      {formatDateVN(doc.uploadedAt)}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex max-w-[180px] flex-wrap gap-1">
                        {doc.linkedScholarshipIds.map((sid) => {
                          const code = scholarships.find((s) => s.id === sid)?.code ?? sid;
                          return (
                            <span
                              key={sid}
                              className="rounded bg-oxford-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-oxford-700"
                            >
                              {code}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <ScanBadge status={doc.scanStatus} />
                      {(() => {
                        const results = documentRows(doc, profile).map((row) => row.result);
                        if (results.length === 0) return null;
                        return results.includes('different') ? <p className="mt-1 text-xs font-medium text-rose-700">Khác với hồ sơ</p>
                          : results.includes('new') ? <p className="mt-1 text-xs font-medium text-oxford-700">Có thông tin mới</p>
                          : <p className="mt-1 text-xs font-medium text-emerald-800">Trùng với hồ sơ</p>;
                      })()}
                      {doc.ocrResult?.status === 'retake_required' && <p className="mt-1 text-xs font-medium text-amber-800">Cần chụp lại</p>}
                      {doc.ocrResult?.status === 'awaiting_review' && <p className="mt-1 text-xs text-blue-800">Chờ bạn xác nhận kết quả</p>}
                      {doc.ocrResult?.status === 'failed' && <p className="mt-1 text-xs text-red-700">OCR chưa hoàn tất — xem chi tiết</p>}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="rounded-md p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900"
                          title="Xem thông tin tài liệu"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => toggleVerify(doc)}
                          className="rounded-md p-1.5 text-ink-500 hover:bg-emerald-50 hover:text-emerald-700"
                          title={
                            isReviewed(doc.category) ? 'Rà soát kết quả OCR' : doc.scanStatus === 'verified'
                              ? 'Đánh dấu cần kiểm tra lại'
                              : 'Xác nhận đã rà soát'
                          }
                        >
                          {isReviewed(doc.category) ? <span className="text-xs">Rà soát</span> : doc.scanStatus === 'verified' ? (
                            <RefreshCw className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          onClick={() => onDeleteDocument(doc.id)}
                          className="rounded-md p-1.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Xóa tài liệu"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/40 p-4 backdrop-blur-[1px]"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thông tin và xác nhận tài liệu"
            className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border border-ink-200 bg-white p-6 shadow-elevated ${isReviewed(previewDoc.category) ? 'max-w-6xl' : 'max-w-lg'}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ScanBadge status={previewDoc.scanStatus} />
                  <span className="font-mono text-[11px] text-ink-500 tabular-nums">
                    Confidence {previewDoc.confidence}%
                  </span>
                </div>
                <h3 className="mt-2 break-all text-[15px] font-semibold text-ink-900">
                  {previewDoc.name}
                </h3>
                <div className="mt-0.5 text-[12px] text-ink-500">
                  {previewDoc.category} · {formatBytes(previewDoc.sizeBytes)} · Tải lên{' '}
                  {formatDateVN(previewDoc.uploadedAt)}
                </div>
              </div>
              <button
                onClick={() => setPreviewDoc(null)}
                className="rounded-md p-1 text-ink-400 hover:bg-ink-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isReviewed(previewDoc.category) && <TranscriptReviewPanel
              key={`${previewDoc.id}:${previewDoc.ocrResult?.runId ?? ''}:${previewDoc.ocrResult?.status ?? ''}`}
              document={previewDoc}
              onScanTranscript={onScanTranscript}
              onReplaceTranscript={onReplaceTranscript}
              onConfirmTranscript={onConfirmTranscript}
              onConfirmCertificate={onConfirmCertificate}
              onApplyDocument={onApplyDocument}
              profile={profile}
            />}
            {errorMessage && <p role="alert" className="mt-4 rounded bg-red-50 p-3 text-sm text-red-800">{errorMessage}</p>}
            <div className="mt-5 space-y-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                  Thông tin nội dung tài liệu
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-700">
                  {previewDoc.extractedSummary}
                </p>
              </div>
              {previewDoc.extractedQuote && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                    Evidence Quote từ tệp
                  </div>
                  <blockquote className="evidence-quote mt-1.5 rounded-r-lg px-4 py-3 font-serif text-[14px] italic leading-relaxed text-ink-800">
                    “{previewDoc.extractedQuote}”
                  </blockquote>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <a href={api.documentDownloadUrl(previewDoc.id)} target="_blank" rel="noreferrer"
                className="rounded-lg border border-ink-200 px-3.5 py-2 text-[12.5px] font-medium">
                Tải tệp gốc
              </a>
              {!isReviewed(previewDoc.category) && <button
                onClick={() => void toggleVerify(previewDoc)}
                className="rounded-lg border border-ink-200 px-3.5 py-2 text-[12.5px] font-medium text-ink-800 hover:bg-ink-50"
              >
                {previewDoc.scanStatus === 'verified'
                  ? 'Đánh dấu cần kiểm tra'
                  : 'Xác nhận hoàn tất'}
              </button>}
              <button
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg bg-ink-900 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-oxford-800"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
