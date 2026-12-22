import React, { useState } from 'react';
import type { CertificateFields, CertificateType, StudentProfile } from '../../types/scholarship';
import { compareWithProfile } from '../../utils/evidence';
import { ComparisonList } from '../ui/ComparisonList';

const SECTIONS: Record<CertificateType, [string, string][]> = {
  IELTS: [['listening', 'Listening'], ['reading', 'Reading'], ['writing', 'Writing'], ['speaking', 'Speaking']],
  'TOEFL iBT': [['reading', 'Reading'], ['listening', 'Listening'], ['speaking', 'Speaking'], ['writing', 'Writing']],
  GRE: [['verbal', 'Verbal'], ['quantitative', 'Quantitative']],
  'Khác': [],
};
const SCALE: Record<CertificateType, { total: [number, number]; part: [number, number]; step: string }> = {
  IELTS: { total: [0, 9], part: [0, 9], step: '0.5' },
  'TOEFL iBT': { total: [0, 120], part: [0, 30], step: '1' },
  GRE: { total: [260, 340], part: [130, 170], step: '1' },
  'Khác': { total: [0, 0], part: [0, 0], step: '1' },
};
const INPUT = 'w-full rounded border border-ink-300 bg-white px-3 py-2 text-sm disabled:bg-ink-50';

interface Props {
  initial?: Partial<CertificateFields> | null;
  warnings: string[];
  editable: boolean;
  profile: StudentProfile;
  onConfirm: (fields: CertificateFields) => void;
}

export function CertificateForm({ initial, warnings, editable, profile, onConfirm }: Props) {
  const [draft, setDraft] = useState<CertificateFields>(() => ({
    fullName: initial?.fullName ?? '', certificateType: initial?.certificateType ?? 'IELTS', issuedOn: initial?.issuedOn ?? null,
    overall: initial?.overall ?? null, sections: { ...initial?.sections }, title: initial?.title ?? '',
    organization: initial?.organization ?? '', achievementType: initial?.achievementType ?? 'award',
  }));
  const [acknowledged, setAcknowledged] = useState(false);
  const change = (patch: Partial<CertificateFields>) => { setAcknowledged(false); setDraft((current) => ({ ...current, ...patch })); };
  const number = (value: string) => (value === '' ? null : Number(value));
  const kind = draft.certificateType;
  const scale = SCALE[kind];
  const isTest = kind !== 'Khác';

  const rows = compareWithProfile('Chứng chỉ', draft, profile);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (editable && acknowledged) onConfirm(draft);
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <h4 className="font-semibold">Thông tin cần xác nhận</h4>
      {warnings.map((warning) => <p key={warning} className="text-xs text-amber-800">{warning}</p>)}
      <fieldset disabled={!editable} className="space-y-3">
        <label className="block text-sm">Loại chứng chỉ
          <select value={kind} onChange={(e) => change({ certificateType: e.target.value as CertificateType, overall: null, sections: {} })} className={INPUT}>
            <option value="IELTS">IELTS</option><option value="TOEFL iBT">TOEFL iBT</option><option value="GRE">GRE</option>
            <option value="Khác">Giải thưởng / chứng nhận khác</option>
          </select>
        </label>
        <label className="block text-sm">Họ tên trên tài liệu
          <input required maxLength={150} value={draft.fullName} onChange={(e) => change({ fullName: e.target.value })} className={INPUT} />
        </label>
        {isTest ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Điểm tổng
              <input required type="number" min={scale.total[0]} max={scale.total[1]} step={scale.step} value={draft.overall ?? ''} onChange={(e) => change({ overall: number(e.target.value) })} className={INPUT} />
            </label>
            {SECTIONS[kind].map(([key, label]) => (
              <label key={key} className="text-sm">{label}
                <input type="number" min={scale.part[0]} max={scale.part[1]} step={scale.step} value={draft.sections[key] ?? ''} onChange={(e) => change({ sections: { ...draft.sections, [key]: number(e.target.value) } })} className={INPUT} />
              </label>
            ))}
          </div>
        ) : (
          <>
            <label className="block text-sm">Tên giải thưởng / chứng nhận
              <input required maxLength={300} value={draft.title} onChange={(e) => change({ title: e.target.value })} className={INPUT} />
            </label>
            <label className="block text-sm">Đơn vị cấp
              <input required maxLength={255} value={draft.organization} onChange={(e) => change({ organization: e.target.value })} className={INPUT} />
            </label>
            <label className="block text-sm">Xếp vào nhóm
              <select value={draft.achievementType} onChange={(e) => change({ achievementType: e.target.value as CertificateFields['achievementType'] })} className={INPUT}>
                <option value="award">Giải thưởng</option><option value="publication">Công bố khoa học</option><option value="leadership">Lãnh đạo</option>
              </select>
            </label>
          </>
        )}
        <label className="block text-sm">{isTest ? 'Ngày thi' : 'Ngày cấp'}
          <input required type="date" min="1990-01-01" value={draft.issuedOn ?? ''} onChange={(e) => change({ issuedOn: e.target.value || null })} className={INPUT} />
        </label>
        {editable && rows.length > 0 && (
          <div className="rounded border border-ink-200 p-3">
            <p className="mb-2 text-sm font-medium">So với hồ sơ bạn đã khai</p>
            <ComparisonList rows={rows} />
          </div>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input required type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
          Tôi đã đối chiếu tất cả thông tin với bản gốc
        </label>
        {editable && <button disabled={!acknowledged} type="submit" className="rounded bg-ink-900 px-4 py-2 text-sm text-white disabled:opacity-50">Kiểm chứng và xác nhận</button>}
      </fieldset>
    </form>
  );
}
