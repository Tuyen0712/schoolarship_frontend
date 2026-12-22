import { CriterionBadge } from '../ui/Badges';
import type { CriterionStatus } from '../../types/scholarship';

// An invented scholarship, labelled as an example: it shows what a result looks like, not a real requirement.
const ROWS: { label: string; own: string; source: string; status: CriterionStatus }[] = [
  { label: 'GPA từ 3.2 trên 4.0', own: 'Bảng điểm của bạn: 3.45', source: 'Minimum GPA of 3.2 on a 4.0 scale', status: 'met' },
  { label: 'IELTS từ 6.5, không kỹ năng nào dưới 6.0', own: 'Tổng 7.0, kỹ năng Viết 5.5', source: 'Overall 6.5 with no band below 6.0', status: 'missing' },
  { label: 'Ít nhất 1 năm kinh nghiệm', own: 'Bạn khai 14 tháng, chưa có giấy xác nhận', source: 'At least one year of relevant work experience', status: 'partial' },
  { label: 'Tốt nghiệp trong 6 năm gần đây', own: 'Tốt nghiệp năm 2025', source: 'Degree completed within the last six years', status: 'met' },
];

export function ConditionSample() {
  return (
    <figure className="rounded-xl border border-ink-300 bg-white">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-ink-200 px-5 py-4 text-[15px] sm:px-6"><span className="font-semibold text-ink-900">Học bổng thạc sĩ toàn phần</span><span className="text-ink-500">Ví dụ minh họa</span></figcaption>
      <ul className="divide-y divide-ink-200 px-5 sm:px-6">
        {ROWS.map((row) => (
          <li key={row.label} className="py-4">
            <div className="flex items-start justify-between gap-4 text-[15px]"><span className="font-medium text-ink-900">{row.label}</span><CriterionBadge status={row.status} /></div>
            <p className="mt-0.5 text-[14px] text-ink-700">{row.own}</p>
            <p className="mt-1 text-[14px] text-ink-500" lang="en">“{row.source}”</p>
          </li>
        ))}
      </ul>
    </figure>
  );
}
