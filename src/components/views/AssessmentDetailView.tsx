import { exportEvaluationReport } from '../../utils/evaluationReport';
import React, { useState } from 'react';
import {
  FileDown,
  ArrowLeft,
  AlertCircle,
  Check,
  CheckCircle2,
  Minus,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  CriterionStatus,
  EvaluatedCriterion,
  Milestone,
  PageId,
  Scholarship,
  ScholarshipAssessment,
  ScholarshipDocument,
} from '../../types/scholarship';
import { daysUntil, formatDateVN } from '../../utils/scoring';
import {
  CriterionBadge,
  DeadlineChip,
  DeadlineOrSubmitted,
  StageBadge,
  StatusBadge,
} from '../ui/Badges';
import { PhotoCredit, photoOf, ScholarshipImage } from '../ui/ScholarshipImage';

const INFO_TITLE = 'text-[13px] font-semibold text-ink-900';
const INFO_ITEM = 'flex items-start gap-2 text-[13.5px] leading-relaxed text-ink-800';

/** "Vé máy bay: một lượt đi và về" → the part before the first ": " is the bold name of the item. */
const Point = ({ text }: { text: string }) => {
  const cut = text.indexOf(': ');
  return cut < 0 ? <span>{text}</span> : <span><strong className="font-semibold text-ink-900">{text.slice(0, cut)}:</strong>{text.slice(cut + 1)}</span>;
};

interface AssessmentDetailViewProps {
  studentName: string;
  scholarships: Scholarship[];
  selectedId: string;
  assessments: Record<string, ScholarshipAssessment>;
  documents: ScholarshipDocument[];
  milestones: Milestone[];
  onAddDates: (scholarshipId: string) => Promise<boolean>;
  onNavigate: (page: PageId) => void;
  onRescan: (scholarshipId: string) => Promise<boolean>;
  onAnswer: (scholarshipId: string, criterionId: string, satisfied: boolean | null) => Promise<boolean>;
}

const NOTE_LABELS: Record<string, string> = {
  obligation: 'Nghĩa vụ',
  selection: 'Tiêu chí xét chọn',
  preference: 'Ưu tiên',
  renewal: 'Điều kiện gia hạn',
  informational: 'Thông tin thêm',
};

export const AssessmentDetailView: React.FC<AssessmentDetailViewProps> = ({
  scholarships, studentName,
  selectedId,
  assessments,
  documents,
  milestones,
  onAddDates,
  onNavigate,
  onRescan,
  onAnswer,
}) => {
  const scholarship =
    scholarships.find((s) => s.id === selectedId) ?? scholarships[0];
  const assessment = assessments[scholarship.id];

  const [isScanning, setIsScanning] = useState(false);
  const [exportError, setExportError] = useState('');
  const handleExport = () => {
    setExportError('');
    try { exportEvaluationReport({ scholarship, assessment, studentName }); }
    catch (error) { setExportError(error instanceof Error ? error.message : 'Chưa xuất được báo cáo.'); }
  };

  const handleRunAgent = async () => {
    setIsScanning(true);
    try { await onRescan(scholarship.id); }
    finally { setIsScanning(false); }
  };

  const renderCriterion = (criterion: EvaluatedCriterion) => (
                <div className="flex items-start gap-3">
                  {criterion.notNeeded
                    ? <CheckCircle2 className="h-5 w-5 shrink-0 text-ink-300" />
                    : criterion.status === 'met'
                    ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    : <AlertCircle className={`h-5 w-5 shrink-0 ${criterion.status === 'partial' ? 'text-amber-500' : 'text-rose-600'}`} />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[14px] font-semibold leading-snug text-ink-900">{criterion.label}</span>
                      {criterion.notNeeded
                        ? <span className="shrink-0 rounded-md border border-ink-200 bg-white px-2 py-0.5 text-[11.5px] font-medium text-ink-500">Không cần</span>
                        : <CriterionBadge status={criterion.status} />}
                    </div>
                    {criterion.studentValue && !criterion.notNeeded && !(reasoned && criterion.reasoning?.includes(criterion.studentValue)) && (
                      <div className="mt-1 text-[12.5px] text-ink-600">Hồ sơ của bạn: {criterion.studentValue}</div>
                    )}
                    {reasoned && criterion.reasoning && <p className="mt-1 text-[12.5px] leading-relaxed text-ink-700">{criterion.reasoning}</p>}
                    {criterion.quoteText && (
                      <details className="group mt-2">
                        <summary className="cursor-pointer select-none text-[12px] font-medium text-oxford-700 hover:underline">
                          Căn cứ trong nguồn
                        </summary>
                        <blockquote className="mt-1.5 border-l-2 border-oxford-200 pl-3 text-[12.5px] leading-relaxed text-ink-700">
                          “{criterion.quoteText}”
                          {criterion.quoteTranslation && (
                            <span className="mt-1 block text-ink-500">Dịch: {criterion.quoteTranslation}</span>
                          )}
                        </blockquote>
                      </details>
                    )}
                    {criterion.canAnswer && (
                      <div role="group" aria-label={`Trả lời: ${criterion.label}`} className="mt-2.5 flex flex-wrap items-center gap-2">
                        {([[true, 'Có đáp ứng'], [false, 'Không đáp ứng']] as const).map(([value, label]) => (
                          <button
                            key={label}
                            type="button"
                            aria-pressed={criterion.answer === value}
                            onClick={() => void onAnswer(scholarship.id, criterion.id, value)}
                            className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium ${
                              criterion.answer === value
                                ? 'border-oxford-700 bg-oxford-700 text-white'
                                : 'border-ink-300 bg-white text-ink-700 hover:bg-ink-50'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                        {typeof criterion.answer === 'boolean' && (
                          <button type="button" onClick={() => void onAnswer(scholarship.id, criterion.id, null)} className="px-2 py-1.5 text-[12px] text-ink-500 underline hover:text-ink-900">
                            Bỏ câu trả lời
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
  );
  const questions = assessment.evaluatedCriteria.filter((c) => c.canAnswer);
  const unanswered = questions.filter((c) => c.answer === null || c.answer === undefined).length;

  // All conditions of one scholarship share one source, so it is shown once under the name.
  const sourceText = assessment.evaluatedCriteria[0]?.quoteSource ?? '';
  const sourceUrl = /^https?:\/\//.test(scholarship.officialUrl) ? scholarship.officialUrl : '';
  const isSummary = Boolean(sourceUrl) && sourceText.startsWith('Bản tóm tắt');

  const benefits = scholarship.benefits ?? [];
  const remarks = scholarship.remarks ?? [];
  const info = scholarship.info;
  const notes = scholarship.notes ?? [];
  const keyDates = scholarship.keyDates ?? [];
  const tracked = (item: { date: string; title: string }) =>
    milestones.some((m) => m.scholarshipId === scholarship.id && m.dueDate === item.date && m.title === item.title);
  const upcoming = keyDates.filter((item) => daysUntil(item.date) >= 0);

  // Only approved rules give a reason computed from this profile; the sample data holds fixed example texts.
  const reasoned = Boolean(scholarship.approvedAt);

  const linkedDocs = documents.filter((d) =>
    d.linkedScholarshipIds.includes(scholarship.id)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><button onClick={() => onNavigate('scholarships')} className="inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-[13px] font-medium text-ink-700 hover:bg-ink-50"><ArrowLeft className="h-4 w-4" /> Quay lại Scholarships</button>
        <div className="flex flex-wrap items-center gap-2"><button onClick={handleExport} disabled={isScanning} title="Xuất báo cáo đánh giá PDF" className="inline-flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-[12px] font-medium text-ink-700 hover:bg-ink-50 disabled:opacity-50"><FileDown className="h-4 w-4" /> Export Evaluation Report</button><button
          onClick={handleRunAgent}
          disabled={isScanning}
          className="inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-3.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-oxford-800 disabled:opacity-70"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          {isScanning ? 'Đang đối chiếu...' : 'Đánh giá lại hồ sơ'}
        </button></div>
      </div>

      {exportError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{exportError}</p>}
      {/* Hero Assessment Header */}
      <div className="rounded-xl border border-ink-200/80 bg-white p-6 shadow-card">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <ScholarshipImage scholarship={scholarship} className="h-20 w-20" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={assessment.status} size="md" />
                {scholarship.stage !== 'not_started' && scholarship.stage !== 'submitted' && <StageBadge stage={scholarship.stage} />}
                <DeadlineOrSubmitted stage={scholarship.stage} days={daysUntil(scholarship.deadline)} />
                <span className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-ink-50 px-2.5 py-0.5 font-mono text-[11px] text-ink-600 tabular-nums">
                  <ShieldCheck className="h-3.5 w-3.5 text-oxford-600" />
                  {scholarship.approvedAt ? `Quản trị viên duyệt ${formatDateVN(scholarship.approvedAt)}` : 'Dữ liệu mẫu'}
                </span>
              </div>
              <h2 className="mt-2 font-serif text-[23px] font-medium tracking-tight text-ink-900">
                {scholarship.name}
              </h2>
              <p className="mt-1 text-[13px] text-ink-600">
                {scholarship.organization} · {scholarship.country} · Tài trợ{' '}
                <strong className="font-semibold text-ink-800">{scholarship.fundingValue}</strong>
                {scholarship.acceptanceRate && (
                  <> (Tỷ lệ nhận tham khảo: <span className="font-mono">{scholarship.acceptanceRate}</span>)</>
                )}
              </p>
              {(sourceUrl || sourceText) && (
                <p className="mt-1 break-words text-[12.5px] text-ink-600">
                  Nguồn:{' '}
                  {sourceUrl ? (
                    <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-oxford-700 underline hover:text-oxford-900">
                      {sourceUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                    </a>
                  ) : sourceText}
                  {isSummary && ' (điều kiện trích từ bản tóm tắt tiếng Việt của trang này)'}
                </p>
              )}
              {photoOf(scholarship) && <p className="mt-1 text-[11.5px] text-ink-400"><PhotoCredit scholarship={scholarship} /></p>}
            </div>
          </div>

          {/* Score Block */}
          <div className="flex shrink-0 items-center gap-5 rounded-xl border border-ink-200/80 bg-ink-50/70 px-5 py-4">
            <div className="text-center">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-500">
                Điểm khớp tổng
              </div>
              <div
                className={`mt-1 font-mono text-[38px] font-semibold leading-none tracking-tight tabular-nums ${
                  assessment.status === 'eligible'
                    ? 'text-emerald-700'
                    : assessment.status === 'partial'
                    ? 'text-oxford-700'
                    : 'text-rose-700'
                }`}
              >
                {assessment.overallScore}
                <span className="text-[18px] font-normal text-ink-400">%</span>
              </div>
              <div className="mt-1 text-[11px] font-medium text-ink-600">
                {assessment.verdictLabel}
              </div>
            </div>
            <div className="h-14 w-px bg-ink-200" />
            <div className="space-y-1 text-[12px]">
              <div className="flex items-center justify-between gap-4">
                <span className="text-ink-500">Đạt</span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {assessment.metCount}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-ink-500">Cần xác nhận</span>
                <span className="font-mono font-semibold text-amber-700 tabular-nums">
                  {assessment.partialCount}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-ink-500">Chưa đạt</span>
                <span className="font-mono font-semibold text-rose-700 tabular-nums">
                  {assessment.missingCount}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* About the scholarship */}
      <section className="rounded-xl border border-ink-200/80 bg-white p-6 shadow-card">
        <h3 className="text-[15px] font-semibold text-ink-900">Thông tin học bổng</h3>
        <div className="mt-4 grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {info?.intro && <p className="mb-5 text-[14px] leading-relaxed text-ink-800">{info.intro}</p>}
            <h4 className={INFO_TITLE}>Bạn được nhận</h4>
            {benefits.length > 0 ? (
              <ul className="mt-2.5 space-y-2">
                {benefits.map((item) => (
                  <li key={item} className={INFO_ITEM}><Check className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600" /><Point text={item} /></li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[13.5px] leading-relaxed text-ink-700">{scholarship.summary}</p>}
            {info && info.notCovered.length > 0 && (
              <>
                <h4 className={`mt-6 ${INFO_TITLE}`}>Bạn phải tự lo hoặc cần hỏi lại</h4>
                <ul className="mt-2.5 space-y-2">
                  {info.notCovered.map((item) => (
                    <li key={item} className={INFO_ITEM}><Minus className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-600" /><Point text={item} /></li>
                  ))}
                </ul>
              </>
            )}
            {info && info.steps.length > 0 && (
              <>
                <h4 className={`mt-6 ${INFO_TITLE}`}>Cách nộp đơn</h4>
                <ol className="mt-2.5 list-decimal space-y-2 pl-5 text-[13.5px] leading-relaxed text-ink-800">{info.steps.map((item) => <li key={item}>{item}</li>)}</ol>
              </>
            )}
            {remarks.length > 0 && (
              <>
                <h4 className={`mt-6 ${INFO_TITLE}`}>Lưu ý</h4>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-ink-800">{remarks.map((item) => <li key={item}>{item}</li>)}</ul>
              </>
            )}
          </div>
          <div className="space-y-6">
          <dl className="space-y-2.5 text-[13px]">
            {([['Đơn vị cấp', scholarship.organization], ['Quốc gia', scholarship.country], ['Bậc học', scholarship.degreeLevel.join(', ')],
              ['Loại tài trợ', scholarship.fundingType], ['Mức tài trợ', scholarship.fundingValue], ['Hạn nộp', formatDateVN(scholarship.deadline)]] as const).map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-ink-500">{label}</dt>
                <dd className="text-right font-medium text-ink-900">{value}</dd>
              </div>
            ))}
          </dl>
          {info && info.terms.length > 0 && (
            <div className="border-t border-ink-100 pt-5">
              <h4 className={INFO_TITLE}>Giải thích từ khó</h4>
              <ul className="mt-2.5 space-y-2 text-[13px] leading-relaxed text-ink-700">{info.terms.map((item) => <li key={item}><Point text={item} /></li>)}</ul>
            </div>
          )}
          {info && info.sources.length > 0 && (
            <div className="border-t border-ink-100 pt-5">
              <h4 className={INFO_TITLE}>Thông tin lấy từ</h4>
              <ul className="mt-2 space-y-1 text-[12.5px]">
                {info.sources.map((link) => (
                  <li key={link}><a href={link} target="_blank" rel="noreferrer" className="break-words text-oxford-700 underline underline-offset-2">{new URL(link).hostname.replace(/^www\./, '')}</a></li>
                ))}
              </ul>
            </div>
          )}
          </div>
        </div>
      </section>

      {/* Conditions and side column */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left: conditions */}
        <div className="space-y-3.5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-ink-900">
              Điều kiện
            </h3>
            <span className="text-[12px] text-ink-500">
              Đạt {assessment.metCount}/{assessment.evaluatedCriteria.length} điều kiện
            </span>
          </div>

          {questions.length > 0 && (
            <p className="rounded-lg border border-oxford-100 bg-oxford-50/60 px-4 py-3 text-[12.5px] leading-relaxed text-oxford-900">
              {unanswered > 0
                ? `Còn ${unanswered} điều kiện hồ sơ chưa đủ thông tin để xét, bạn tự chọn câu trả lời ở từng điều kiện.`
                : 'Bạn đã trả lời hết các điều kiện hệ thống không tự xét được.'}{' '}
              Với điều kiện loại trừ như “Không phải…”, “Chưa từng…”, chọn “Có đáp ứng” nếu bạn không thuộc diện đó.
              Câu trả lời do bạn tự xác nhận, hệ thống không kiểm chứng.
            </p>
          )}

          <ul className="divide-y divide-ink-100 rounded-xl border border-ink-200/80 bg-white shadow-card">
            {conditionRows(assessment.evaluatedCriteria).map((row) => row.kind === 'single' ? (
              <li key={row.criterion.id} className="px-5 py-4">{renderCriterion(row.criterion)}</li>
            ) : (
              <li key={row.group} className="px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[14px] font-semibold leading-snug text-ink-900">Chỉ cần đạt một trong {row.options.length} phương án</div>
                    <p className="mt-0.5 text-[12px] text-ink-500">Trong mỗi phương án, phải đạt mọi điều kiện của phương án đó.</p>
                  </div>
                  <CriterionBadge status={row.status} />
                </div>
                <ol className="mt-3 space-y-2.5">
                  {row.options.map((option, index) => (
                    <li key={index} className={`rounded-lg border px-4 py-3 ${option.every((c) => c.notNeeded) ? 'border-ink-100 bg-white opacity-70' : 'border-ink-200/80 bg-ink-50/40'}`}>
                      <div className="mb-2 text-[11.5px] font-semibold uppercase tracking-wide text-ink-500">
                        Phương án {index + 1}{option.every((c) => c.notNeeded) ? ' · không cần xét' : ''}{index < row.options.length - 1 ? ' · hoặc' : ''}
                      </div>
                      <div className="space-y-3">
                        {option.map((criterion) => <div key={criterion.id}>{renderCriterion(criterion)}</div>)}
                      </div>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>

          {notes.length > 0 && (
            <section className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
              <h3 className="text-[15px] font-semibold text-ink-900">Cần biết thêm</h3>
              <p className="mt-0.5 text-[12px] text-ink-500">
                Những điểm này không dùng để tính điểm hay loại hồ sơ.
              </p>
              <ul className="mt-3 divide-y divide-ink-100">
                {notes.map((note, index) => (
                  <li key={index} className="py-3 first:pt-0 last:pb-0">
                    <span className="rounded-md border border-ink-200 bg-ink-50 px-2 py-0.5 text-[11px] font-medium text-ink-700">
                      {NOTE_LABELS[note.type] ?? 'Thông tin thêm'}
                    </span>
                    <div className="mt-1.5 text-[13px] font-medium text-ink-900">{note.text}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Right Sticky Rail */}
        <div className="space-y-5">
          {/* Dates of this scholarship */}
          {keyDates.length > 0 && (
            <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
              <h3 className="text-[14px] font-semibold text-ink-900">Các mốc cần nhớ</h3>
              <ul className="mt-3 space-y-2">
                {keyDates.map((item) => (
                  <li key={`${item.date}-${item.title}`} className="flex items-start justify-between gap-3 text-[12.5px]">
                    <div>
                      <div className="font-mono font-medium text-ink-900 tabular-nums">{formatDateVN(item.date)}</div>
                      <div className="text-ink-600">{item.title}</div>
                    </div>
                    {item.date === scholarship.deadline
                      ? <DeadlineOrSubmitted stage={scholarship.stage} days={daysUntil(item.date)} />
                      : <DeadlineChip days={daysUntil(item.date)} />}
                  </li>
                ))}
              </ul>
              {upcoming.length === 0 ? (
                <p className="mt-3 text-[12px] text-ink-500">Các mốc của đợt này đã qua.</p>
              ) : upcoming.every(tracked) ? (
                <button onClick={() => onNavigate('deadlines')} className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-oxford-700 hover:underline">
                  <Check className="h-3.5 w-3.5" /> Đã có trong Deadline Tracker
                </button>
              ) : (
                <button
                  onClick={() => void onAddDates(scholarship.id)}
                  className="mt-3 w-full rounded-lg border border-oxford-300 bg-oxford-50 px-3 py-2 text-[12px] font-medium text-oxford-800 hover:bg-oxford-100"
                >
                  Thêm các mốc vào Deadline Tracker
                </button>
              )}
            </div>
          )}

          {/* Linked Documents Checklist */}
          {scholarship.requiredDocs.length > 0 && (
          <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-ink-900">Tài liệu yêu cầu</h3>
              <button
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-oxford-700 hover:underline"
              >
                <Upload className="h-3 w-3" /> Quản lý
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {scholarship.requiredDocs.map((cat) => {
                const matched = linkedDocs.find((d) => d.category === cat);
                return (
                  <div
                    key={cat}
                    className="flex items-center justify-between rounded-lg border border-ink-100 bg-ink-50/50 px-3 py-2 text-[12px]"
                  >
                    <span className="font-medium text-ink-800">{cat}</span>
                    {matched ? (
                      matched.scanStatus === 'verified' ? (
                        <span className="font-mono text-[10.5px] font-medium text-emerald-700">
                          Đã xác minh
                        </span>
                      ) : (
                        <span className="font-mono text-[10.5px] font-medium text-amber-700">
                          Cần rà soát
                        </span>
                      )
                    ) : (
                      <span className="font-mono text-[10.5px] font-medium text-rose-600">
                        Chưa liên kết
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          )}

          {/* Priority Action Plan */}
          <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
            <h3 className="text-[14px] font-semibold text-ink-900">
              Khuyến nghị hành động ưu tiên
            </h3>
            {assessment.topActionItems.length === 0 ? (
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-emerald-700">
                Toàn bộ tiêu chí đều đạt chuẩn xác minh! Bạn có thể rà soát cuối cùng và tiến hành nộp hồ sơ.
              </p>
            ) : (
              <ol className="mt-3 space-y-2.5">
                {assessment.topActionItems.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-[12.5px] text-ink-700">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-oxford-50 font-mono text-[10.5px] font-semibold text-oxford-700">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};


type ConditionRow =
  | { kind: 'single'; criterion: EvaluatedCriterion }
  | { kind: 'options'; group: string; status: CriterionStatus; options: EvaluatedCriterion[][] };

/** Options of one OR group shown together, at the place of the group's first condition. */
function conditionRows(criteria: EvaluatedCriterion[]): ConditionRow[] {
  const rows: ConditionRow[] = [];
  const byGroup = new Map<string, Extract<ConditionRow, { kind: 'options' }>>();
  for (const criterion of criteria) {
    const group = criterion.alternativeGroup;
    if (!group || !criterion.alternativeOption) {
      rows.push({ kind: 'single', criterion });
      continue;
    }
    let row = byGroup.get(group);
    if (!row) {
      row = { kind: 'options', group, status: criterion.alternativeStatus ?? criterion.status, options: [] };
      byGroup.set(group, row);
      rows.push(row);
    }
    const index = criterion.alternativeOption - 1;
    while (row.options.length <= index) row.options.push([]);
    row.options[index].push(criterion);
  }
  // An option whose rules were all left out of the screen would show as an empty box.
  for (const row of byGroup.values()) row.options = row.options.filter((option) => option.length > 0);
  return rows;
}
