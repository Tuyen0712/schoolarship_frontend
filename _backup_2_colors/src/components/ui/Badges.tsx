import React from 'react';
import {
  ApplicationStage,
  CriterionStatus,
  DocumentScanStatus,
  EligibilityStatus,
} from '../../types/scholarship';

export const StatusBadge: React.FC<{ status: EligibilityStatus; size?: 'sm' | 'md' }> = ({
  status,
  size = 'sm',
}) => {
  const styles =
    status === 'eligible'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
      : status === 'partial'
      ? 'bg-amber-50 text-amber-700 border-amber-200/80'
      : 'bg-rose-50 text-rose-700 border-rose-200/80';

  const dot =
    status === 'eligible'
      ? 'bg-emerald-500'
      : status === 'partial'
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const label =
    status === 'eligible'
      ? 'Đủ điều kiện'
      : status === 'partial'
      ? 'Cần xác nhận'
      : 'Chưa đủ';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${styles}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
};

export const CriterionBadge: React.FC<{ status: CriterionStatus }> = ({ status }) => {
  const cfg =
    status === 'met'
      ? { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', label: 'Đạt' }
      : status === 'partial'
      ? { cls: 'bg-amber-50 text-amber-700 border-amber-200/80', label: 'Cần xác nhận' }
      : { cls: 'bg-rose-50 text-rose-700 border-rose-200/80', label: 'Chưa đạt' };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
};

export const ScanBadge: React.FC<{ status: DocumentScanStatus }> = ({ status }) => {
  const cfg =
    status === 'verified'
      ? { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80', label: 'Đã xác minh' }
      : status === 'scanning'
      ? { cls: 'bg-oxford-50 text-oxford-700 border-oxford-200', label: 'Đang quét OCR' }
      : { cls: 'bg-amber-50 text-amber-700 border-amber-200/80', label: 'Cần kiểm tra' };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
};

export const StageLabel: Record<ApplicationStage, string> = {
  not_started: 'Chưa bắt đầu',
  preparing: 'Đang chuẩn bị',
  reviewing: 'Đang rà soát',
  submitted: 'Đã nộp',
};

export const StageBadge: React.FC<{ stage: ApplicationStage }> = ({ stage }) => {
  const cls =
    stage === 'submitted'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : stage === 'reviewing'
      ? 'bg-oxford-50 text-oxford-700 border-oxford-200'
      : stage === 'preparing'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-ink-100 text-ink-600 border-ink-200';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls}`}
    >
      {StageLabel[stage]}
    </span>
  );
};

export const Monogram: React.FC<{ code: string; className?: string }> = ({
  code,
  className = '',
}) => (
  <div
    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-ink-200/80 bg-ink-50 font-serif text-[11px] font-semibold text-ink-800 ${code.length > 3 ? 'tracking-tight' : 'tracking-wider'} ${className}`}
  >
    {code}
  </div>
);

/** After applying, the days left no longer matter. */
export const DeadlineOrSubmitted: React.FC<{ stage: ApplicationStage; days: number }> = ({ stage, days }) =>
  stage === 'submitted' ? <StageBadge stage="submitted" /> : <DeadlineChip days={days} />;

export const DeadlineChip: React.FC<{ days: number }> = ({ days }) => {
  if (days < 0) {
    return (
      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-ink-100 px-2 py-0.5 font-mono text-[11px] font-medium text-ink-500 tabular-nums">
        Đã đóng
      </span>
    );
  }
  if (days <= 15) {
    return (
      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-medium text-rose-700 tabular-nums">
        Còn {days} ngày
      </span>
    );
  }
  if (days <= 45) {
    return (
      <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-700 tabular-nums">
        Còn {days} ngày
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-ink-200 bg-ink-50 px-2 py-0.5 font-mono text-[11px] font-medium text-ink-600 tabular-nums">
      Còn {days} ngày
    </span>
  );
};
