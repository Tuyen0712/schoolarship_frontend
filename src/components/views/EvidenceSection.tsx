import React from 'react';
import type { PageId, ScholarshipDocument, StudentProfile } from '../../types/scholarship';
import { ApplyKey, ComparisonRow, confirmedDocuments, documentRows } from '../../utils/evidence';
import { ComparisonList } from '../ui/ComparisonList';

interface Props {
  profile: StudentProfile;
  documents: ScholarshipDocument[];
  onApplyDocument: (id: string, key: ApplyKey) => Promise<boolean>;
  onNavigate: (page: PageId) => void;
}

/** Everything the student declared, next to the newest confirmed document about it. */
export function EvidenceSection({ profile, documents, onApplyDocument, onNavigate }: Props) {
  const seen = new Set<string>();
  const checked: { doc: ScholarshipDocument; rows: ComparisonRow[] }[] = [];
  for (const doc of confirmedDocuments(documents)) {
    const fields = doc.ocrResult!.reviewedFields!;
    // An older transcript or an older test of the same kind says nothing about today's value.
    const topic = doc.category === 'Bảng điểm' ? doc.category : fields.certificateType === 'Khác' ? doc.id : String(fields.certificateType);
    if (seen.has(topic)) continue;
    seen.add(topic);
    checked.push({ doc, rows: documentRows(doc, profile) });
  }
  const backedTitles = new Set(checked.flatMap(({ rows }) => rows.filter((row) => row.key === 'achievement').map((row) => row.declared)));
  const missing = [
    Boolean(profile.gpa) && !seen.has('Bảng điểm') && `Trường và GPA ${profile.gpa} / ${profile.gpaScale}`,
    Boolean(profile.ielts) && !seen.has('IELTS') && `IELTS ${profile.ielts}`,
    Boolean(profile.toefl) && !seen.has('TOEFL iBT') && `TOEFL iBT ${profile.toefl}`,
    Boolean(profile.gre) && !seen.has('GRE') && `GRE ${profile.gre}`,
    ...profile.achievements.filter((item) => !backedTitles.has(item.title)).map((item) => item.title),
  ].filter((item): item is string => Boolean(item));

  return (
    <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
      <h3 className="text-[14.5px] font-semibold text-ink-900">Đối chiếu với tài liệu</h3>
      <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">So sánh những gì bạn khai với tài liệu đã tải lên và xác nhận.</p>
      <div className="mt-4 divide-y divide-ink-100">
        {checked.map(({ doc, rows }) => (
          <div key={doc.id} className="py-4 first:pt-0">
            <ComparisonList rows={rows} onApply={(key) => void onApplyDocument(doc.id, key)} />
            <div className="mt-2 break-all text-[11.5px] text-ink-500">Theo tệp {doc.name}</div>
          </div>
        ))}
        {missing.length > 0 && (
          <div className="py-4 first:pt-0">
            <div className="text-[13px] font-semibold text-ink-900">Chưa có tài liệu</div>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] text-ink-600">{missing.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        )}
      </div>
      <button type="button" onClick={() => onNavigate('documents')} className="mt-1 text-[12.5px] font-medium text-oxford-700 underline">Tải tài liệu lên để đối chiếu</button>
    </div>
  );
}
