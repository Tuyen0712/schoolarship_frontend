import { DashboardEvents } from './DashboardEvents';
import React from 'react';
import type { DashboardSummary } from '../../api/client';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSearch,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Milestone,
  PageId,
  Scholarship,
  ScholarshipAssessment,
  ScholarshipDocument,
  StudentProfile,
} from '../../types/scholarship';
import { byDeadline, daysUntil, formatDateVN, isFollowed } from '../../utils/scoring';
import { ScholarshipImage } from '../ui/ScholarshipImage';
import { DeadlineChip, StageBadge, StatusBadge } from '../ui/Badges';

interface DashboardViewProps {
  summary: DashboardSummary;
  profile: StudentProfile;
  scholarships: Scholarship[];
  assessments: Record<string, ScholarshipAssessment>;
  documents: ScholarshipDocument[]; milestones: Milestone[];
  onNavigate: (page: PageId) => void;
  onSelectScholarship: (id: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  profile,
  scholarships,
  assessments,
  documents, milestones,
  onNavigate,
  onSelectScholarship,
}) => {
  // Everything below is about the scholarships the student follows; with none chosen yet, about all of them.
  const followed = scholarships.filter(isFollowed);
  const focus = followed.length > 0 ? followed : scholarships;
  const assessmentList = focus.map((s) => ({
    scholarship: s,
    assessment: assessments[s.id],
  }));

  const eligibleCount = assessmentList.filter((item) => item.assessment.status === 'eligible').length;
  const partialCount = assessmentList.filter((item) => item.assessment.status === 'partial').length;
  const ineligibleCount = assessmentList.filter((item) => item.assessment.status === 'ineligible').length;
  const judged = assessmentList.filter((item) => item.assessment.evaluatedCriteria.length > 0);
  const avgScore = judged.length
    ? Math.round(judged.reduce((sum, item) => sum + item.assessment.overallScore, 0) / judged.length) : 0;

  const shownScholarships = [...focus].sort(byDeadline);
  const nearest = shownScholarships.find((s) => s.stage !== 'submitted' && daysUntil(s.deadline) >= 0);

  // Suggest only what the student can still apply for.
  const topMatch = assessmentList
    .filter(({ scholarship, assessment }) => scholarship.stage !== 'submitted' && daysUntil(scholarship.deadline) >= 0
      && assessment.status !== 'ineligible' && assessment.evaluatedCriteria.length > 0)
    .sort((a, b) => b.assessment.overallScore - a.assessment.overallScore)[0];

  const verifiedDocs = summary.verifiedDocsCount;
  const reviewDocs = documents.filter((d) => d.scanStatus !== 'verified').length;

  const barData = assessmentList
    .map(({ scholarship, assessment }) => ({
      id: scholarship.id,
      name: scholarship.code,
      fullName: scholarship.name,
      score: assessment.overallScore,
      status: assessment.status,
    }))
    .sort((a, b) => b.score - a.score);

  const pieData = [
    { name: 'Đủ điều kiện', value: eligibleCount, color: '#059669' },
    { name: 'Cần xác nhận thêm', value: partialCount, color: '#D97706' },
    { name: 'Có điều kiện chưa đạt', value: ineligibleCount, color: '#DC2626' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {followed.length === 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-oxford-200/80 bg-oxford-50/60 p-4 text-[13px] text-oxford-900 sm:flex-row sm:items-center">
          <p>Bạn chưa chọn học bổng quan tâm nên trang này đang tổng hợp tất cả học bổng.</p>
          <button onClick={() => onNavigate('deadlines')} className="shrink-0 rounded-lg bg-ink-900 px-3.5 py-2 text-[12px] font-medium text-white hover:bg-oxford-800">
            Chọn học bổng quan tâm
          </button>
        </div>
      )}
      {!nearest && followed.some((s) => s.stage !== 'submitted') && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
          Các học bổng bạn quan tâm mà chưa nộp đều đã đóng đơn. Hãy chọn thêm học bổng còn hạn để theo dõi.
        </p>
      )}
      {/* Agent Intelligence Brief Banner */}
      {topMatch && (
        <div className="overflow-hidden rounded-xl border border-oxford-200/80 bg-white shadow-card">
          <div className="flex flex-col justify-between gap-4 border-l-4 border-l-oxford-700 bg-gradient-to-r from-oxford-50/70 via-white to-white p-5 md:flex-row md:items-center">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-oxford-700">
                <Sparkles className="h-3.5 w-3.5" />
                Agent Intelligence Brief · Cập nhật theo hồ sơ thực tế
              </div>
              <p className="text-[14px] leading-relaxed text-ink-800 max-w-3xl">
                Với hồ sơ <strong className="font-semibold text-ink-900">{profile.fullName}</strong>{' '}
                (GPA <span className="font-mono font-medium tabular-nums">{profile.gpa ? profile.gpa.toFixed(2) : 'chưa nhập'}</span>,{' '}
                IELTS <span className="font-mono font-medium tabular-nums">{profile.ielts ? profile.ielts.toFixed(1) : 'chưa nhập'}</span>),{' '}
                <strong className="font-semibold text-ink-900">{topMatch.scholarship.name}</strong> đang là lựa chọn
                khớp cao nhất trong các học bổng {followed.length > 0 ? 'bạn quan tâm' : ''} còn hạn (<span className="font-mono font-semibold text-oxford-700 tabular-nums">{topMatch.assessment.overallScore}%</span>).{' '}
                {reviewDocs > 0 ? (
                  <>
                    Hệ thống phát hiện <strong className="font-semibold text-amber-700">{reviewDocs} tài liệu</strong> cần rà soát
                    trước khi nộp vòng sớm.
                  </>
                ) : documents.length === 0 ? (
                  <>Bạn chưa tải tài liệu nào lên để đối chiếu.</>
                ) : (
                  <>Toàn bộ tài liệu đã tải lên đều ở trạng thái xác minh OCR.</>
                )}
              </p>
            </div>
            <button
              onClick={() => {
                onSelectScholarship(topMatch.scholarship.id);
                onNavigate('assessment');
              }}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-ink-900 px-4 py-2.5 text-[12.5px] font-medium text-white transition-colors hover:bg-oxford-800"
            >
              Xem đánh giá & Evidence
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}


      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-ink-500">{followed.length > 0 ? 'Học bổng quan tâm' : 'Tất cả học bổng'}</span>
            <Target className="h-4 w-4 text-ink-400" />
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tracking-tight text-ink-900 tabular-nums">
            {focus.length}
          </div>
          <div className="mt-1 text-[11.5px] text-ink-500">
            {focus.filter((s) => s.fundingType === 'Toàn phần').length} chương trình toàn phần
          </div>
        </div>

        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-ink-500">Đủ điều kiện</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tracking-tight text-emerald-700 tabular-nums">
            {eligibleCount}
          </div>
          <div className="mt-1 text-[11.5px] text-ink-500">
            {partialCount} chương trình cần xác nhận thêm
          </div>
        </div>

        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-ink-500">Tỷ lệ khớp TB</span>
            <TrendingUp className="h-4 w-4 text-oxford-600" />
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tracking-tight text-oxford-700 tabular-nums">
            {avgScore}%
          </div>
          <div className="mt-1 text-[11.5px] text-ink-500">
            Trung bình tỷ lệ điều kiện đã đạt
          </div>
        </div>

        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-ink-500">Tài liệu xác minh</span>
            <FileSearch className="h-4 w-4 text-ink-400" />
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tracking-tight text-ink-900 tabular-nums">
            {verifiedDocs}
            <span className="text-[15px] font-normal text-ink-400">/{summary.totalDocsCount}</span>
          </div>
          <div className="mt-1 text-[11.5px] text-ink-500">
            {reviewDocs > 0 ? `${reviewDocs} tệp chờ rà soát` : 'Sẵn sàng nộp hồ sơ'}
          </div>
        </div>

        <div className="rounded-xl border border-ink-200/80 bg-white p-4 shadow-card sm:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-ink-500">Hạn nộp gần nhất</span>
            <Clock className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 font-mono text-[26px] font-semibold tracking-tight text-rose-700 tabular-nums">
            {nearest ? `${daysUntil(nearest.deadline)} ngày` : '—'}
          </div>
          <div className="mt-1 truncate text-[11.5px] text-ink-500">
            {nearest ? `${nearest.code} · ${formatDateVN(nearest.deadline)}` : 'Không còn học bổng nào cần nộp'}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Match score bar chart */}
        <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-semibold text-ink-900">
                Điểm phù hợp theo chương trình học bổng
              </h2>
              <p className="text-[12px] text-ink-500">
                Tỷ lệ điều kiện đã đạt; kết luận dựa trên từng điều kiện, không theo điểm · Nhấn cột để xem chi tiết
              </p>
            </div>
            <button
              onClick={() => onNavigate('scholarships')}
              className="text-[12px] font-medium text-oxford-700 hover:text-oxford-900"
            >
              Xem tất cả →
            </button>
          </div>
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 10, right: 34, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="rounded-lg border border-ink-200 bg-white px-3 py-2 shadow-elevated">
                        <div className="text-[12px] font-semibold text-ink-900">{row.fullName}</div>
                        <div className="mt-1 font-mono text-[12px] text-oxford-700 tabular-nums">
                          Độ khớp: {row.score}%
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="score"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={44}
                  className="cursor-pointer"
                  onClick={(data) => {
                    if (data?.id) {
                      onSelectScholarship(data.id);
                      onNavigate('assessment');
                    }
                  }}
                >
                  {barData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.status === 'eligible'
                          ? '#059669'
                          : entry.status === 'partial'
                          ? '#4338CA'
                          : '#DC2626'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status distribution donut */}
        <div className="h-[384px] rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
          <div className="mb-2">
            <h2 className="text-[14.5px] font-semibold text-ink-900">
              Phân bổ trạng thái đủ điều kiện
            </h2>
            <p className="text-[12px] text-ink-500">Tổng hợp từ {focus.length} học bổng{followed.length > 0 ? ' bạn quan tâm' : ''}</p>
          </div>
          <div className="relative h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={80}
                  paddingAngle={pieData.length > 1 ? 3 : 0}
                  strokeWidth={0}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) => [`${value} học bổng`, 'Số lượng']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-[24px] font-semibold text-ink-900 tabular-nums">
                {focus.length}
              </span>
              <span className="text-[10.5px] text-ink-500">Chương trình</span>
            </div>
          </div>
          <div className="mt-2 space-y-2 border-t border-ink-100 pt-3">
            {[
              { label: 'Đủ điều kiện', count: eligibleCount, color: 'bg-emerald-600' },
              { label: 'Cần xác nhận thêm', count: partialCount, color: 'bg-amber-500' },
              { label: 'Có điều kiện chưa đạt', count: ineligibleCount, color: 'bg-rose-600' },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between text-[12px]">
                <div className="flex items-center gap-2 text-ink-600">
                  <span className={`h-2.5 w-2.5 rounded-sm ${row.color}`} />
                  {row.label}
                </div>
                <span className="font-mono font-semibold text-ink-900 tabular-nums">{row.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
        {/* Priority Scholarships */}
        <div className="min-w-0 rounded-xl border border-ink-200/80 bg-white shadow-card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
            <div>
              <h2 className="text-[14.5px] font-semibold text-ink-900">{followed.length > 0 ? 'Học bổng tôi đang quan tâm' : 'Học bổng sắp đến hạn'}</h2>
              <p className="text-[12px] text-ink-500">
                Xếp theo thời hạn nộp hồ sơ gần nhất
              </p>
            </div>
            <button
              onClick={() => onNavigate('deadlines')}
              className="text-[12px] font-medium text-oxford-700 hover:text-oxford-900"
            >
              Mở Tracker →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-ink-100 bg-ink-50/60 text-[11px] uppercase tracking-wider text-ink-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Chương trình</th>
                  <th className="px-2.5 py-2.5 font-medium">Khớp</th>
                  <th className="px-2.5 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-2.5 py-2.5 font-medium">Tiến độ</th>
                  <th className="px-4 py-2.5 text-right font-medium">Hạn nộp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {(followed.length > 0 ? shownScholarships : shownScholarships.slice(0, 5)).map((s) => {
                  const assessment = assessments[s.id];
                  return (
                    <tr
                      key={s.id}
                      onClick={() => {
                        onSelectScholarship(s.id);
                        onNavigate('assessment');
                      }}
                      className="cursor-pointer transition-colors hover:bg-ink-50/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <ScholarshipImage scholarship={s} className="h-10 w-10" />
                          <div className="min-w-0 max-w-[240px]">
                            <div className="truncate font-medium text-ink-900">{s.name}</div>
                            <div className="truncate text-[11px] text-ink-500">{s.country} · {s.fundingType}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-2.5 py-3 font-mono font-semibold text-ink-900 tabular-nums whitespace-nowrap">
                        {assessment.overallScore}%
                      </td>
                      <td className="px-2.5 py-3">
                        <StatusBadge status={assessment.status} />
                      </td>
                      <td className="px-2.5 py-3">
                        <StageBadge stage={s.stage} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {s.stage === 'submitted' ? <span className="font-mono text-[11.5px] text-ink-500">{formatDateVN(s.deadline)}</span> : <DeadlineChip days={daysUntil(s.deadline)} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      <DashboardEvents scholarships={scholarships} milestones={milestones} onOpenAssessment={(id) => { onSelectScholarship(id); onNavigate('assessment'); }} onOpenCalendar={() => onNavigate('deadlines')} />
      </div>
    </div>
  );
};
