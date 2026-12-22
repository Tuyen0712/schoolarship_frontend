import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  DegreeLevel,
  FundingType,
  Scholarship,
} from '../../types/scholarship';
import { byDeadline, daysUntil, matchesSearch, formatDateVN } from '../../utils/scoring';
import { ScholarshipImage } from '../ui/ScholarshipImage';
import { DeadlineOrSubmitted, StageBadge } from '../ui/Badges';
import { SuggestScholarship } from './SuggestScholarship';

interface ScholarshipsViewProps {
  scholarships: Scholarship[];
  globalSearch: string;
  onGlobalSearchChange: (v: string) => void;
  onToggleBookmark: (id: string) => void;
  onOpenAssessment: (id: string) => void;
}

export const ScholarshipsView: React.FC<ScholarshipsViewProps> = ({
  scholarships,
  globalSearch,
  onGlobalSearchChange,
  onToggleBookmark,
  onOpenAssessment,
}) => {
  const [countryFilter, setCountryFilter] = useState<string>('Tất cả');
  const [fundingFilter, setFundingFilter] = useState<'Tất cả' | FundingType>('Tất cả');
  const [degreeFilter, setDegreeFilter] = useState<'Tất cả' | DegreeLevel>('Tất cả');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [sortBy, setSortBy] = useState<'deadline' | 'name'>('deadline');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const countries = useMemo(
    () => ['Tất cả', ...Array.from(new Set(scholarships.map((s) => s.country)))],
    [scholarships]
  );

  const filtered = useMemo(() => {
    return scholarships
      .filter((s) => {
        if (countryFilter !== 'Tất cả' && s.country !== countryFilter) return false;
        if (fundingFilter !== 'Tất cả' && s.fundingType !== fundingFilter) return false;
        if (degreeFilter !== 'Tất cả' && !s.degreeLevel.includes(degreeFilter)) return false;
        if (onlyBookmarked && !s.bookmarked) return false;
        if (!matchesSearch(s, globalSearch)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name, 'vi');
        return byDeadline(a, b);
      });
  }, [
    scholarships,
    globalSearch,
    countryFilter,
    fundingFilter,
    degreeFilter,
    onlyBookmarked,
    sortBy,
  ]);

  const resetFilters = () => {
    onGlobalSearchChange('');
    setCountryFilter('Tất cả');
    setFundingFilter('Tất cả');
    setDegreeFilter('Tất cả');
    setOnlyBookmarked(false);
    setSortBy('deadline');
  };

  return (
    <div className="space-y-5">
      <SuggestScholarship onOpenAssessment={onOpenAssessment} knownIds={scholarships.map((s) => s.id)} />

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
              <input
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Lọc theo tên, tổ chức, ngành..."
                className="h-9 w-full rounded-lg border border-ink-200 bg-ink-50/60 pl-8 pr-3 text-[12.5px] focus:border-oxford-400 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="h-9 rounded-lg border border-ink-200 bg-white px-2.5 text-[12.5px] text-ink-700 focus:border-oxford-400 focus:outline-none"
            >
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c === 'Tất cả' ? 'Mọi quốc gia' : c}
                </option>
              ))}
            </select>

            <select
              value={fundingFilter}
              onChange={(e) => setFundingFilter(e.target.value as 'Tất cả' | FundingType)}
              className="h-9 rounded-lg border border-ink-200 bg-white px-2.5 text-[12.5px] text-ink-700 focus:border-oxford-400 focus:outline-none"
            >
              <option value="Tất cả">Mọi tài trợ</option>
              <option value="Toàn phần">Toàn phần</option>
              <option value="Bán phần">Bán phần</option>
            </select>

            <select
              value={degreeFilter}
              aria-label="Bậc học"
              onChange={(e) => setDegreeFilter(e.target.value as 'Tất cả' | DegreeLevel)}
              className="h-9 rounded-lg border border-ink-200 bg-white px-2.5 text-[12.5px] text-ink-700 focus:border-oxford-400 focus:outline-none"
            >
              <option value="Tất cả">Mọi bậc học</option>
              <option value="Cử nhân">Cử nhân</option>
              <option value="Thạc sĩ">Thạc sĩ</option>
              <option value="Tiến sĩ">Tiến sĩ</option>
            </select>

            <button
              onClick={() => setOnlyBookmarked((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors ${
                onlyBookmarked
                  ? 'border-oxford-300 bg-oxford-50 text-oxford-800'
                  : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${onlyBookmarked ? 'fill-current' : ''}`} />
              Đã lưu
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 lg:justify-end">
            <div className="flex items-center gap-1.5 text-[12px] text-ink-500">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'deadline' | 'name')}
                className="h-9 rounded-lg border border-ink-200 bg-white px-2.5 text-[12.5px] text-ink-700 focus:border-oxford-400 focus:outline-none"
              >
                <option value="deadline">Hạn nộp gần nhất</option>
                <option value="name">Tên A–Z</option>
              </select>
            </div>

            <div className="flex rounded-lg border border-ink-200 bg-ink-50 p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`rounded-md p-1.5 ${
                  viewMode === 'grid'
                    ? 'bg-white text-ink-900 shadow-sm'
                    : 'text-ink-500 hover:text-ink-800'
                }`}
                aria-label="Chế độ thẻ"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`rounded-md p-1.5 ${
                  viewMode === 'table'
                    ? 'bg-white text-ink-900 shadow-sm'
                    : 'text-ink-500 hover:text-ink-800'
                }`}
                aria-label="Chế độ bảng"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-2.5 text-[11.5px] text-ink-500">
          <span>
            Hiển thị <strong className="font-mono text-ink-900 tabular-nums">{filtered.length}</strong> /{' '}
            {scholarships.length} chương trình học bổng
          </span>
          {(countryFilter !== 'Tất cả' ||
            fundingFilter !== 'Tất cả' ||
            degreeFilter !== 'Tất cả' ||
            onlyBookmarked ||
            globalSearch) && (
            <button
              onClick={resetFilters}
              className="font-medium text-oxford-700 hover:underline"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink-300 bg-white px-6 py-14 text-center">
          <div className="text-[14px] font-semibold text-ink-800">
            Không tìm thấy học bổng phù hợp bộ lọc
          </div>
          <p className="mt-1 text-[12.5px] text-ink-500">
            Thử mở rộng quốc gia, mức tài trợ hoặc xóa từ khóa tìm kiếm.
          </p>
          <button
            onClick={resetFilters}
            className="mt-4 rounded-lg bg-ink-900 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-oxford-800"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((s) => {
            return (
              <div
                key={s.id}
                className="flex flex-col justify-between rounded-xl border border-ink-200/80 bg-white p-5 shadow-card transition-all hover:border-oxford-300 hover:shadow-elevated"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <ScholarshipImage scholarship={s} className="h-12 w-12" />
                      <div className="min-w-0">
                        <h3 className="text-[14.5px] font-semibold leading-snug text-ink-900">
                          {s.name}
                        </h3>
                        <p className="mt-0.5 text-[12px] text-ink-500">
                          {s.organization} · {s.country}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => onToggleBookmark(s.id)}
                      className={`rounded-lg p-1.5 transition-colors ${
                        s.bookmarked
                          ? 'text-oxford-700 hover:bg-oxford-50'
                          : 'text-ink-300 hover:bg-ink-100 hover:text-ink-600'
                      }`}
                      aria-label="Lưu học bổng"
                    >
                      <Bookmark className={`h-4 w-4 ${s.bookmarked ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <p className="mt-3 line-clamp-2 text-[12.5px] leading-relaxed text-ink-600">
                    {s.summary}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md border border-oxford-200 bg-oxford-50 px-2 py-0.5 text-[11px] font-medium text-oxford-800">
                      {s.degreeLevel.join(', ')}
                    </span>
                    <span className="rounded-md border border-ink-200 bg-ink-50 px-2 py-0.5 text-[11px] font-medium text-ink-700">
                      {s.fundingType}
                    </span>
                    <span className="rounded-md border border-ink-200 bg-white px-2 py-0.5 font-mono text-[11px] text-ink-600 tabular-nums">
                      {s.fundingValue}
                    </span>
                    {s.stage !== 'not_started' && s.stage !== 'submitted' && <StageBadge stage={s.stage} />}
                    <DeadlineOrSubmitted stage={s.stage} days={daysUntil(s.deadline)} />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-3">
                  <div className="text-[11.5px] text-ink-500">
                    Hạn nộp:{' '}
                    <span className="font-mono font-medium text-ink-800 tabular-nums">
                      {formatDateVN(s.deadline)}
                    </span>
                  </div>
                  <button
                    onClick={() => onOpenAssessment(s.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-ink-900 px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-oxford-700"
                  >
                    Xem đánh giá
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-ink-200/80 bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-ink-100 bg-ink-50/70 text-[11px] uppercase tracking-wider text-ink-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Học bổng</th>
                  <th className="px-3 py-3 font-medium">Quốc gia</th>
                  <th className="px-3 py-3 font-medium">Tài trợ</th>
                  <th className="px-3 py-3 font-medium">Bậc học</th>
                  <th className="px-3 py-3 font-medium">Hạn nộp</th>
                  <th className="px-5 py-3 text-right font-medium">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {filtered.map((s) => {
                  return (
                    <tr key={s.id} className="hover:bg-ink-50/60">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <ScholarshipImage scholarship={s} className="h-12 w-12" />
                          <div>
                            <div className="font-semibold text-ink-900">{s.name}</div>
                            <div className="text-[11px] text-ink-500">{s.organization}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-ink-700 whitespace-nowrap">{s.country}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <div className="text-ink-800">{s.fundingType}</div>
                        <div className="font-mono text-[11px] text-ink-500 tabular-nums">
                          {s.fundingValue}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-ink-700 whitespace-nowrap">{s.degreeLevel.join(', ')}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <DeadlineOrSubmitted stage={s.stage} days={daysUntil(s.deadline)} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => onOpenAssessment(s.id)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-ink-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-ink-800 hover:border-oxford-300 hover:text-oxford-700"
                        >
                          Đánh giá
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
