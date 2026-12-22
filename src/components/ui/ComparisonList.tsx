import React from 'react';
import type { ApplyKey, Comparison, ComparisonRow } from '../../utils/evidence';

export const RESULT: Record<Comparison, { label: string; className: string }> = {
  match: { label: 'Trùng khớp', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  different: { label: 'Khác nhau', className: 'border-rose-200 bg-rose-50 text-rose-800' },
  new: { label: 'Mới', className: 'border-oxford-200 bg-oxford-50 text-oxford-800' },
};

const ACTION: Record<ApplyKey, { new: string; different: string }> = {
  university: { new: 'Thêm trường vào hồ sơ', different: 'Sửa trường theo tài liệu' },
  gpa: { new: 'Thêm GPA vào hồ sơ', different: 'Sửa GPA theo tài liệu' },
  score: { new: 'Thêm điểm vào hồ sơ', different: 'Sửa điểm theo tài liệu' },
  achievement: { new: 'Thêm vào mục Thành tích', different: 'Thêm vào mục Thành tích' },
};

interface Props { rows: ComparisonRow[]; onApply?: (key: ApplyKey) => void }

/** Declared value next to the value in the document. Without onApply it is only a preview. */
export function ComparisonList({ rows, onApply }: Props) {
  if (rows.length === 0) return null;
  const keys = [...new Set(rows.map((row) => row.key))];
  return (
    <div className="space-y-4">
      {keys.map((key) => {
        const group = rows.filter((row) => row.key === key);
        const result = group.some((row) => row.result === 'different') ? 'different' : group.some((row) => row.result === 'new') ? 'new' : 'match';
        return (
          <div key={key} className="space-y-2">
            {group.map((row) => (
              <div key={row.label} className="flex items-start justify-between gap-3 text-[13px]">
                <div className="min-w-0">
                  <div className="font-semibold text-ink-900">{row.label}</div>
                  <div className="mt-0.5 break-words text-ink-600">
                    {row.result === 'match' ? row.found : <>Bạn khai: {row.declared ?? 'chưa có'}<br />Tài liệu ghi: <strong className="font-semibold text-ink-900">{row.found}</strong></>}
                  </div>
                </div>
                <span className={`shrink-0 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium ${RESULT[row.result].className}`}>{RESULT[row.result].label}</span>
              </div>
            ))}
            {onApply && result !== 'match' && (
              <button type="button" onClick={() => onApply(key)} className="rounded-lg border border-oxford-300 bg-white px-3 py-1.5 text-[12px] font-medium text-oxford-800 hover:bg-oxford-50">
                {ACTION[key][result]}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
