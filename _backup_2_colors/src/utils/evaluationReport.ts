import type { Scholarship, ScholarshipAssessment } from '../types/scholarship';
export interface EvaluationReportInput { scholarship: Scholarship; assessment: ScholarshipAssessment; studentName: string; generatedAt?: Date }
const escape = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const statusLabels = { eligible: 'Đủ điều kiện', partial: 'Cần xác nhận thêm', ineligible: 'Có điều kiện chưa đạt' };
const criterionLabels = { met: 'Đã đạt', partial: 'Cần xác nhận thêm', missing: 'Chưa đạt / còn thiếu' };
export function buildEvaluationReport({ scholarship, assessment, studentName, generatedAt = new Date() }: EvaluationReportInput): string {
  const hasCriteria = assessment.evaluatedCriteria.length > 0;
  const source = /^https?:\/\//i.test(scholarship.officialUrl) ? `<a href="${escape(scholarship.officialUrl)}" rel="noreferrer">${escape(scholarship.officialUrl)}</a>` : 'Chưa có nguồn chính thức';
  const list = (items: string[], empty: string) => items.length ? `<ul>${items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>` : `<p class="muted">${escape(empty)}</p>`;
  const criteria = assessment.evaluatedCriteria.map((criterion, index) => `<article class="criterion"><h3>${index + 1}. ${escape(criterion.label)}</h3><p class="status">${escape(criterion.notNeeded ? 'Không cần — đã đáp ứng phương án thay thế' : criterionLabels[criterion.status])}</p>
    ${criterion.alternativeGroup ? `<p class="muted">Nhóm điều kiện thay thế: ${escape(criterion.alternativeGroup)} · Phương án ${escape(criterion.alternativeOption ?? '—')}. Chỉ cần đáp ứng đầy đủ một phương án trong nhóm.</p>` : ''}
    ${criterion.requiredSummary ? `<p><strong>Yêu cầu:</strong> ${escape(criterion.requiredSummary)}</p>` : ''}
    ${criterion.studentValue && !criterion.notNeeded ? `<p><strong>Hồ sơ:</strong> ${escape(criterion.studentValue)}</p>` : ''}
    ${criterion.reasoning && scholarship.approvedAt ? `<p><strong>Nhận định:</strong> ${escape(criterion.reasoning)}</p>` : ''}
    ${criterion.matchedDocName ? `<p><strong>Tài liệu đối chiếu:</strong> ${escape(criterion.matchedDocName)}</p>` : ''}
    ${criterion.quoteText ? `<blockquote>${escape(criterion.quoteText)}${criterion.quoteTranslation ? `<p>Bản dịch: ${escape(criterion.quoteTranslation)}</p>` : ''}</blockquote>` : ''}
    ${criterion.quoteSource || criterion.quoteSection ? `<p class="muted">Nguồn: ${escape(criterion.quoteSource)}${criterion.quoteSection ? ` · ${escape(criterion.quoteSection)}` : ''}</p>` : ''}
  </article>`).join('');
  return `<!doctype html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(`ScholarLens_Evaluation_${scholarship.code}_${generatedAt.toISOString().slice(0, 10)}`)}</title><style>
    @page{size:A4;margin:18mm 16mm}*{box-sizing:border-box}body{margin:0;background:#eef1f5;color:#182c3d;font:14px/1.65 Arial,"Segoe UI",sans-serif}.toolbar{position:sticky;top:0;background:#182c3d;color:#fff;padding:14px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}.toolbar p{margin:0;font-size:13px}.toolbar button{border:0;border-radius:6px;background:#fff;color:#182c3d;padding:11px 18px;cursor:pointer;font-weight:600;white-space:nowrap}main{max-width:210mm;margin:24px auto;padding:18mm 16mm;background:white}h1{font-size:25px;line-height:1.3;margin:8px 0 18px}h2{font-size:18px;border-bottom:1px solid #dce3e9;padding-bottom:8px;margin-top:27px}h3{font-size:15px;margin:0 0 4px}p{margin:7px 0}a{color:#243d86;overflow-wrap:anywhere}.brand{letter-spacing:2px;font-size:12px;font-weight:bold}.muted{color:#5c6b78;font-size:12px}.summary{border:1px solid #dce3e9;padding:16px;margin:20px 0}.score{font-size:23px;font-weight:bold}.status{font-size:13px;font-weight:bold}.criterion{border-bottom:1px solid #e4e8ed;padding:16px 0;overflow-wrap:anywhere}blockquote{border-left:3px solid #c7d2de;margin:12px 0;padding:4px 14px;color:#526273}li{margin:5px 0}footer{border-top:1px solid #dce3e9;margin-top:30px;padding-top:12px;font-size:11px;color:#5c6b78}.notice{background:#f5f3ea;padding:12px;border-left:3px solid #a68a43}h2,h3{break-after:avoid}header,.summary,footer{break-inside:avoid}@media print{body{background:#fff;font-size:10.5pt}.toolbar{display:none}main{margin:0;padding:0;max-width:none}a{color:inherit}h1{font-size:20pt}h2{font-size:14pt}h3{font-size:11pt}.criterion{break-inside:auto}.notice{background:none}}@media(max-width:600px){main{padding:24px;margin:0}.toolbar{flex-wrap:wrap}}
    </style></head><body><div class="toolbar"><p>Chọn “Lưu dưới dạng PDF / Save as PDF” trong hộp thoại in để tải báo cáo.</p><button id="print-report" type="button">In / Lưu PDF</button></div><main>
    <header><div class="brand">SCHOLARLENS</div><h1>Báo cáo đánh giá học bổng</h1><p><strong>Người dùng:</strong> ${escape(studentName || 'Chưa cập nhật tên')}</p><p class="muted">Thời điểm xuất: ${escape(generatedAt.toLocaleString('vi-VN'))} · ${escape(Intl.DateTimeFormat().resolvedOptions().timeZone)}</p></header>
    <h2>Thông tin học bổng</h2><h3>${escape(scholarship.name)}</h3><p>${escape(scholarship.organization)} · ${escape(scholarship.country)}</p><p><strong>Hạn nộp:</strong> ${escape(scholarship.deadline)}${scholarship.deadlineTime ? ` · ${escape(scholarship.deadlineTime)}` : ''}${scholarship.deadlineTimezone ? ` ${escape(scholarship.deadlineTimezone)}` : ''}</p><p><strong>Tài trợ:</strong> ${escape(scholarship.fundingValue)}</p><p><strong>Nguồn chính thức:</strong> ${source}</p>
    ${!scholarship.approvedAt ? '<p class="notice">Dữ liệu mẫu / chưa được quản trị viên duyệt. Kết quả này không phải xác nhận điều kiện thực tế.</p>' : ''}
    <section class="summary"><h3>Kết quả tổng quan</h3><p class="score">${hasCriteria ? `${escape(assessment.overallScore)}% điểm khớp` : 'Chưa đủ dữ liệu đánh giá'}</p><p>${hasCriteria ? escape(assessment.verdictLabel || statusLabels[assessment.status]) : 'Học bổng chưa có tiêu chí để đối chiếu.'}</p>${hasCriteria ? `<p>Đã đạt: ${escape(assessment.metCount)} · Cần xác nhận: ${escape(assessment.partialCount)} · Chưa đạt / còn thiếu: ${escape(assessment.missingCount)}</p>` : ''}<p class="muted">Điểm khớp thể hiện mức độ đáp ứng điều kiện, không phải xác suất trúng tuyển.</p></section>
    <h2>Chi tiết từng điều kiện</h2>${hasCriteria ? criteria : '<p class="muted">Chưa có tiêu chí đánh giá.</p>'}
    <h2>Tài liệu còn thiếu</h2>${list(assessment.missingDocs, hasCriteria ? 'Không ghi nhận tài liệu còn thiếu trong kết quả đánh giá hiện tại.' : 'Chưa có đủ dữ liệu để xác định tài liệu còn thiếu.')}
    <h2>Công việc đề xuất</h2>${list(assessment.topActionItems, 'Chưa có công việc đề xuất trong kết quả hiện tại.')}
    <footer>Báo cáo phản ánh dữ liệu tại thời điểm xuất. Đánh giá có sự hỗ trợ của AI, chỉ mang tính tham khảo và không bảo đảm trúng tuyển hay được cấp học bổng. Luôn xác minh điều kiện và thời hạn với đơn vị cấp học bổng chính thức.<br>ScholarLens · Phiên bản 1.0.0</footer>
    </main></body></html>`;
}
export function exportEvaluationReport(input: EvaluationReportInput): void {
  const html = buildEvaluationReport(input);
  const reportWindow = window.open('', '_blank');
  if (!reportWindow) throw new Error('Trình duyệt đang chặn cửa sổ báo cáo. Hãy cho phép cửa sổ bật lên và bấm xuất lại.');
  try {
    reportWindow.opener = null;
    reportWindow.document.open(); reportWindow.document.write(html); reportWindow.document.close();
    const print = () => { if (!reportWindow.closed) { reportWindow.focus(); reportWindow.print(); } };
    reportWindow.document.getElementById('print-report')?.addEventListener('click', print);
    // The toolbar remains available if the user cancels the first print dialog.
    reportWindow.setTimeout(print, 350);
  } catch {
    reportWindow.close();
    throw new Error('Không mở được báo cáo. Vui lòng thử lại trên trình duyệt hỗ trợ in PDF.');
  }
}