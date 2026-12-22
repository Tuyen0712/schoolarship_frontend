import { Avatar } from '../ui/Avatar';
import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Edit3,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AcademicAchievement,
  CURRENT_DEGREES,
  CurrentDegree,
  DegreeLevel,
  ExtraFacts,
  PageId,
  ScholarshipDocument,
  StudentProfile,
} from '../../types/scholarship';
import type { ApplyKey } from '../../utils/evidence';
import { AvatarEditor } from '../ui/AvatarEditor';
import { TagInput } from '../ui/TagInput';
import { EvidenceSection } from './EvidenceSection';
import { computeProfileCompleteness, formatDateVN, isEmptyProfile } from '../../utils/scoring';

interface ProfileViewProps {
  documents: ScholarshipDocument[];
  onApplyDocument: (id: string, key: ApplyKey) => Promise<boolean>;
  onNavigate: (page: PageId) => void;
  onChangeAvatar: (file: File | null) => Promise<boolean>;
  profile: StudentProfile;
  onUpdateProfile: (next: StudentProfile) => Promise<boolean>;
  onAddAchievement: (item: AcademicAchievement) => Promise<boolean>;
  onDeleteAchievement: (id: string) => Promise<boolean>;
}

// Codes shared with the extraction rules (program_field).
const PROGRAM_FIELDS: Record<string, string> = {
  medicine: 'Y khoa', dentistry: 'Nha khoa', pharmacy: 'Dược', nursing: 'Điều dưỡng', public_health: 'Y tế công cộng',
  law: 'Luật', business: 'Kinh doanh', economics: 'Kinh tế', education: 'Giáo dục', engineering: 'Kỹ thuật',
  computer_science: 'Khoa học máy tính', agriculture: 'Nông nghiệp', arts: 'Nghệ thuật', other: 'Ngành khác',
};
const FIELD_SUGGESTIONS = ['Trí tuệ nhân tạo', 'Machine Learning', 'Data Science', 'Khoa học máy tính', 'An toàn thông tin', 'Kỹ thuật điện', 'Kinh tế', 'Quản trị kinh doanh',
  'Tài chính', 'Chính sách công', 'Luật', 'Giáo dục', 'Y tế công cộng', 'Môi trường', 'Phát triển bền vững', 'Truyền thông'];
const COUNTRY_SUGGESTIONS = ['Vương quốc Anh', 'Hoa Kỳ', 'Úc', 'Canada', 'New Zealand', 'Đức', 'Pháp', 'Hà Lan', 'Thụy Điển', 'Thụy Sĩ', 'Phần Lan', 'Ý', 'Tây Ban Nha',
  'Nhật Bản', 'Hàn Quốc', 'Trung Quốc', 'Singapore', 'Thổ Nhĩ Kỳ'];
const FACT_LABEL = 'text-[11px] font-medium uppercase tracking-wider text-ink-500';
const FACT_INPUT = 'mt-1 w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-[13px] focus:border-oxford-500 focus:outline-none';

export const ProfileView: React.FC<ProfileViewProps> = ({ profile, documents, onApplyDocument, onNavigate, onChangeAvatar, onUpdateProfile, onAddAchievement, onDeleteAchievement }) => {
  const isNew = isEmptyProfile(profile);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<StudentProfile>(profile);
  const [savedToast, setSavedToast] = useState(false);
  const [newAch, setNewAch] = useState({
    type: 'award' as AcademicAchievement['type'],
    title: '',
    organization: '',
    year: '2026',
    note: '',
  });
  const [showAddAch, setShowAddAch] = useState(false);

  const completeness = computeProfileCompleteness(profile);

  const startEdit = () => {
    setDraft(profile);
    setEditing(true);
  };

  const handleSave = async () => {
    if (!await onUpdateProfile(draft)) return;
    setEditing(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2600);
  };

  const handleAddAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAch.title.trim()) return;
    const item: AcademicAchievement = {
      id: `ach-${Date.now()}`,
      type: newAch.type,
      title: newAch.title.trim(),
      organization: newAch.organization.trim() || 'Đơn vị học thuật',
      year: newAch.year.trim() || '2026',
      note: newAch.note.trim(),
    };
    if (!await onAddAchievement(item)) return;
    setNewAch({ type: 'award', title: '', organization: '', year: '2026', note: '' });
    setShowAddAch(false);
  };

  const handleDeleteAchievement = async (id: string) => {
    await onDeleteAchievement(id);
  };

  const formProfile = editing ? draft : profile;

  const setFact = (patch: ExtraFacts) =>
    setDraft((current) => ({ ...current, extraFacts: { ...current.extraFacts, ...patch } }));
  const facts = formProfile.extraFacts ?? {};
  const numberFacts: { label: string; value?: number | null; min: number; max: number; step: string; unit: string; save: (value: number | null) => void }[] = [
    { label: 'TOEFL iBT tổng', value: formProfile.toefl, min: 0, max: 120, step: '1', unit: '/ 120', save: (value) => setDraft((current) => ({ ...current, toefl: value ?? undefined })) },
    { label: 'IELTS: kỹ năng thấp nhất', value: facts.ieltsMinSection, min: 0.5, max: 9, step: '0.5', unit: '/ 9', save: (value) => setFact({ ieltsMinSection: value }) },
    { label: 'TOEFL: kỹ năng thấp nhất', value: facts.toeflIbtMinSection, min: 1, max: 30, step: '1', unit: '/ 30', save: (value) => setFact({ toeflIbtMinSection: value }) },
    { label: 'Tổng số giờ làm việc', value: facts.workHours, min: 0, max: 200000, step: '1', unit: 'giờ', save: (value) => setFact({ workHours: value }) },
    { label: 'Thứ hạng: thuộc nhóm đầu', value: facts.classRankTopPercent, min: 0.1, max: 100, step: '0.1', unit: '% của khóa', save: (value) => setFact({ classRankTopPercent: value }) },
  ];

  return (
    <div className="space-y-6">
      {/* Header Dossier Card */}
      <div className="rounded-xl border border-ink-200/80 bg-white p-6 shadow-card">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-start gap-4">
            {editing ? <AvatarEditor name={profile.fullName} version={profile.avatarVersion} onChange={onChangeAvatar} /> : <Avatar name={profile.fullName} version={profile.avatarVersion} className="h-16 w-16 text-xl" />}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-[22px] font-medium tracking-tight text-ink-900">
                  {profile.fullName}
                </h2>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 tabular-nums">
                  Hoàn thiện {completeness}%
                </span>
                {savedToast && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ink-900 px-2.5 py-0.5 text-[11px] font-medium text-white">
                    <Check className="h-3 w-3" /> Đã lưu & cập nhật điểm khớp
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13px] text-ink-600">
                {[profile.major, profile.university].filter(Boolean).join(' · ') || 'Chưa có trường và ngành học'}
              </p>
              <p className="mt-1 text-[12px] text-ink-500">
                {isNew
                  ? 'Hồ sơ chưa có thông tin học tập. Chọn Chỉnh sửa hồ sơ khi bạn muốn bổ sung.'
                  : 'Thông tin hồ sơ đã lưu. Bạn có thể chỉnh sửa khi cần cập nhật.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {editing ? (
              <>
                <button
                  onClick={() => setEditing(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-[12.5px] font-medium text-ink-700 hover:bg-ink-50"
                >
                  <X className="h-3.5 w-3.5" /> Hủy
                </button>
                <button
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-oxford-700 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-oxford-800"
                >
                  <Check className="h-3.5 w-3.5" /> Lưu hồ sơ
                </button>
              </>
            ) : (
              <button
                onClick={startEdit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink-900 px-4 py-2 text-[12.5px] font-medium text-white hover:bg-oxford-800"
              >
                <Edit3 className="h-3.5 w-3.5" /> Chỉnh sửa hồ sơ
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Academic Metrics */}
          <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
            <h3 className="text-[14.5px] font-semibold text-ink-900">
              Chỉ số học thuật & Kinh nghiệm
            </h3>
            <p className="mt-0.5 text-[12px] text-ink-500">
              Dữ liệu định lượng dùng trực tiếp trong ma trận chấm điểm điều kiện
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  GPA tích lũy (thang {formProfile.gpaScale.toFixed(1)})
                </label>
                {editing ? (
                  <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={draft.gpaScale}
                    value={draft.gpa}
                    onChange={(e) => setDraft({ ...draft, gpa: Number(e.target.value) })}
                    className="mt-1.5 w-full min-w-0 rounded-lg border border-ink-300 px-3 py-2 font-mono text-[14px] focus:border-oxford-500 focus:outline-none focus:ring-2 focus:ring-oxford-100"
                  />
                  <select
                    aria-label="Thang điểm GPA"
                    value={draft.gpaScale}
                    onChange={(e) => setDraft({ ...draft, gpaScale: Number(e.target.value) })}
                    className="mt-1.5 shrink-0 rounded-lg border border-ink-300 bg-white px-2 py-2 font-mono text-[13px] focus:border-oxford-500 focus:outline-none focus:ring-2 focus:ring-oxford-100"
                  >
                    {[...new Set([4, 10, 100, draft.gpaScale])].map((scale) => <option key={scale} value={scale}>/ {scale}</option>)}
                  </select>
                  </div>
                ) : (
                  <div className="mt-1.5 font-mono text-[20px] font-semibold text-ink-900 tabular-nums">
                    {profile.gpa ? profile.gpa.toFixed(2) : '—'}{' '}
                    <span className="text-[12px] font-normal text-ink-400">
                      / {profile.gpaScale.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  IELTS Academic
                </label>
                {editing ? (
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="9"
                    value={draft.ielts}
                    onChange={(e) => setDraft({ ...draft, ielts: Number(e.target.value) })}
                    className="mt-1.5 w-full rounded-lg border border-ink-300 px-3 py-2 font-mono text-[14px] focus:border-oxford-500 focus:outline-none focus:ring-2 focus:ring-oxford-100"
                  />
                ) : (
                  <div className="mt-1.5 font-mono text-[20px] font-semibold text-ink-900 tabular-nums">
                    {profile.ielts ? profile.ielts.toFixed(1) : '—'}{' '}
                    <span className="text-[12px] font-normal text-ink-400">Overall</span>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  GRE General
                </label>
                {editing ? (
                  <input
                    type="number"
                    min="260"
                    max="340"
                    value={draft.gre ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        gre: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    className="mt-1.5 w-full rounded-lg border border-ink-300 px-3 py-2 font-mono text-[14px] focus:border-oxford-500 focus:outline-none focus:ring-2 focus:ring-oxford-100"
                  />
                ) : (
                  <div className="mt-1.5 font-mono text-[20px] font-semibold text-ink-900 tabular-nums">
                    {profile.gre ?? '—'}{' '}
                    <span className="text-[12px] font-normal text-ink-400">/ 340</span>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  Kinh nghiệm làm việc
                </label>
                {editing ? (
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="20"
                    value={draft.workExperienceYears}
                    onChange={(e) =>
                      setDraft({ ...draft, workExperienceYears: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full rounded-lg border border-ink-300 px-3 py-2 font-mono text-[14px] focus:border-oxford-500 focus:outline-none focus:ring-2 focus:ring-oxford-100"
                  />
                ) : (
                  <div className="mt-1.5 font-mono text-[20px] font-semibold text-ink-900 tabular-nums">
                    {profile.workExperienceYears.toFixed(1)}{' '}
                    <span className="text-[12px] font-normal text-ink-400">năm</span>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  Nghiên cứu tại Lab
                </label>
                {editing ? (
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={draft.researchMonths}
                    onChange={(e) =>
                      setDraft({ ...draft, researchMonths: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full rounded-lg border border-ink-300 px-3 py-2 font-mono text-[14px] focus:border-oxford-500 focus:outline-none focus:ring-2 focus:ring-oxford-100"
                  />
                ) : (
                  <div className="mt-1.5 font-mono text-[20px] font-semibold text-ink-900 tabular-nums">
                    {profile.researchMonths}{' '}
                    <span className="text-[12px] font-normal text-ink-400">tháng</span>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  Bậc dự tuyển
                </label>
                {editing ? (
                  <select
                    value={draft.targetDegree}
                    onChange={(e) =>
                      setDraft({ ...draft, targetDegree: e.target.value as DegreeLevel })
                    }
                    className="mt-1.5 w-full rounded-lg border border-ink-300 bg-white px-3 py-2 text-[13.5px] focus:border-oxford-500 focus:outline-none focus:ring-2 focus:ring-oxford-100"
                  >
                    <option value="Cử nhân">Cử nhân</option>
                    <option value="Thạc sĩ">Thạc sĩ</option>
                    <option value="Tiến sĩ">Tiến sĩ</option>
                  </select>
                ) : (
                  <div className="mt-1.5 text-[18px] font-semibold text-ink-900">
                    {profile.targetDegree}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Academic Details & Research Interests */}
          <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
            <h3 className="text-[14.5px] font-semibold text-ink-900">
              Thông tin cơ bản & Định hướng nghiên cứu
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  Họ và tên
                </label>
                {editing ? (
                  <input
                    value={draft.fullName}
                    onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-ink-300 px-3 py-2 text-[13px] focus:border-oxford-500 focus:outline-none"
                  />
                ) : (
                  <div className="mt-1 text-[13.5px] font-medium text-ink-900">
                    {profile.fullName}
                  </div>
                )}
              </div>
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  Email liên hệ
                </label>
                {editing ? (
                  <input
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-ink-300 px-3 py-2 text-[13px] focus:border-oxford-500 focus:outline-none"
                  />
                ) : (
                  <div className="mt-1 text-[13.5px] text-ink-800">{profile.email}</div>
                )}
              </div>
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  Trường đại học
                </label>
                {editing ? (
                  <input
                    value={draft.university}
                    onChange={(e) => setDraft({ ...draft, university: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-ink-300 px-3 py-2 text-[13px] focus:border-oxford-500 focus:outline-none"
                  />
                ) : (
                  <div className="mt-1 text-[13.5px] text-ink-800">{profile.university || '—'}</div>
                )}
              </div>
              <div>
                <label htmlFor="major" className={FACT_LABEL}>Ngành đang học</label>
                {editing
                  ? <input id="major" maxLength={255} value={draft.major} onChange={(e) => setDraft({ ...draft, major: e.target.value })} className={FACT_INPUT} />
                  : <div className="mt-1 text-[13.5px] text-ink-800">{profile.major || '—'}</div>}
              </div>
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                  Quốc tịch & Năm tốt nghiệp
                </label>
                {editing ? (
                  <div className="flex gap-2">
                    <input
                      aria-label="Quốc tịch"
                      placeholder="Ví dụ: Việt Nam"
                      maxLength={100}
                      value={draft.nationality}
                      onChange={(e) => setDraft({ ...draft, nationality: e.target.value })}
                      className={`${FACT_INPUT} min-w-0`}
                    />
                    <input
                      aria-label="Năm tốt nghiệp"
                      placeholder="Năm"
                      type="number"
                      min="1990"
                      max="2100"
                      value={draft.graduationYear || ''}
                      onChange={(e) => setDraft({ ...draft, graduationYear: Number(e.target.value) })}
                      className={`${FACT_INPUT} max-w-[110px] font-mono`}
                    />
                  </div>
                ) : (
                  <div className="mt-1 text-[13.5px] text-ink-800">
                    {profile.nationality || 'Chưa nhập quốc tịch'} · {profile.graduationYear ? `Tốt nghiệp ${profile.graduationYear}` : 'chưa nhập năm tốt nghiệp'}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4">
              <label className="text-[11px] font-medium uppercase tracking-wider text-ink-500">
                Tóm tắt định hướng học thuật
              </label>
              {editing ? (
                <textarea
                  rows={3}
                  value={draft.bio}
                  onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-ink-300 px-3 py-2 text-[13px] focus:border-oxford-500 focus:outline-none"
                />
              ) : (
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-700">{profile.bio}</p>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-ink-100 pt-4 sm:grid-cols-2">
              {([
                { id: 'target-fields', label: 'Lĩnh vực mục tiêu', key: 'targetFields', placeholder: 'Ví dụ: Machine Learning', suggestions: FIELD_SUGGESTIONS },
                { id: 'preferred-countries', label: 'Quốc gia ưu tiên', key: 'preferredCountries', placeholder: 'Ví dụ: Thụy Điển', suggestions: COUNTRY_SUGGESTIONS },
              ] as const).map((item) => (
                <div key={item.id}>
                  <label htmlFor={editing ? item.id : undefined} className={FACT_LABEL}>{item.label}</label>
                  {editing ? (
                    <TagInput id={item.id} values={draft[item.key]} placeholder={item.placeholder} suggestions={item.suggestions}
                      onChange={(values) => setDraft((current) => ({ ...current, [item.key]: values }))} />
                  ) : profile[item.key].length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {profile[item.key].map((value) => (
                        <span key={value} className="rounded-md border border-oxford-200 bg-oxford-50 px-2 py-0.5 text-[11.5px] font-medium text-oxford-800">{value}</span>
                      ))}
                    </div>
                  ) : <div className="mt-1 text-[13.5px] text-ink-800">—</div>}
                </div>
              ))}
            </div>
          </div>

          {/* Facts used by the approved scholarship rules */}
          <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
            <h3 className="text-[14.5px] font-semibold text-ink-900">Thông tin xét điều kiện học bổng</h3>
            <p className="mt-0.5 text-[12px] text-ink-500">
              Không bắt buộc. Mục để trống được hiểu là chưa có thông tin, không phải không đạt.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="birth-date" className={FACT_LABEL}>Ngày sinh</label>
                {editing
                  ? <input id="birth-date" type="date" min="1920-01-01" value={draft.birthDate ?? ''} onChange={(e) => setDraft({ ...draft, birthDate: e.target.value || null })} className={FACT_INPUT} />
                  : <div className="mt-1 text-[13.5px] text-ink-800">{profile.birthDate ? formatDateVN(profile.birthDate) : '—'}</div>}
              </div>
              <div>
                <label htmlFor="current-degree" className={FACT_LABEL}>Trình độ hiện tại</label>
                {editing
                  ? <select id="current-degree" value={facts.currentDegree ?? ''} onChange={(e) => setFact({ currentDegree: (e.target.value || null) as CurrentDegree | null })} className={FACT_INPUT}>
                      <option value="">Chưa chọn</option>
                      {CURRENT_DEGREES.map((level) => <option key={level} value={level}>{level}</option>)}
                    </select>
                  : <div className="mt-1 text-[13.5px] text-ink-800">{facts.currentDegree ?? '—'}</div>}
              </div>
              <div>
                <label htmlFor="program-field" className={FACT_LABEL}>Ngành dự tuyển</label>
                {editing
                  ? <select id="program-field" value={facts.programField ?? ''} onChange={(e) => setFact({ programField: e.target.value || null })} className={FACT_INPUT}>
                      <option value="">Chưa chọn</option>
                      {Object.entries(PROGRAM_FIELDS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                    </select>
                  : <div className="mt-1 text-[13.5px] text-ink-800">{facts.programField ? PROGRAM_FIELDS[facts.programField] ?? facts.programField : '—'}</div>}
              </div>
              <div>
                <label htmlFor="residence" className={FACT_LABEL}>Nước thường trú</label>
                {editing
                  ? <input id="residence" maxLength={100} placeholder="Ví dụ: Việt Nam" value={facts.permanentResidenceCountry ?? ''} onChange={(e) => setFact({ permanentResidenceCountry: e.target.value.trim() ? e.target.value : null })} className={FACT_INPUT} />
                  : <div className="mt-1 text-[13.5px] text-ink-800">{facts.permanentResidenceCountry ?? '—'}</div>}
              </div>
              <div>
                <label htmlFor="resident-home" className={FACT_LABEL}>Đang cư trú ở nước mình</label>
                {editing
                  ? <select id="resident-home" value={facts.residentInHomeCountry == null ? '' : String(facts.residentInHomeCountry)} onChange={(e) => setFact({ residentInHomeCountry: e.target.value ? e.target.value === 'true' : null })} className={FACT_INPUT}>
                      <option value="">Chưa chọn</option><option value="true">Có</option><option value="false">Không</option>
                    </select>
                  : <div className="mt-1 text-[13.5px] text-ink-800">{facts.residentInHomeCountry == null ? '—' : facts.residentInHomeCountry ? 'Có' : 'Không'}</div>}
              </div>
              {numberFacts.map((item, index) => (
                <div key={item.label}>
                  <label htmlFor={`fact-${index}`} className={FACT_LABEL}>{item.label}</label>
                  {editing
                    ? <input id={`fact-${index}`} type="number" min={item.min} max={item.max} step={item.step} value={item.value ?? ''} onChange={(e) => item.save(e.target.value === '' ? null : Number(e.target.value))} className={FACT_INPUT} />
                    : <div className="mt-1 text-[13.5px] text-ink-800">{item.value == null ? '—' : `${item.value} ${item.unit}`}</div>}
                </div>
              ))}
            </div>
          </div>

          {/* Achievements */}
          <div className="rounded-xl border border-ink-200/80 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[14.5px] font-semibold text-ink-900">
                  Thành tích, Công bố & Hoạt động lãnh đạo
                </h3>
                <p className="text-[12px] text-ink-500">
                  Minh chứng định tính tăng sức nặng cho bài luận và phỏng vấn
                </p>
              </div>
              <button
                onClick={() => setShowAddAch((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-[12px] font-medium text-ink-800 hover:border-oxford-300 hover:text-oxford-700"
              >
                <Plus className="h-3.5 w-3.5" /> Thêm mục
              </button>
            </div>

            {showAddAch && (
              <form
                onSubmit={handleAddAchievement}
                className="mt-4 rounded-xl border border-oxford-200 bg-oxford-50/40 p-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <select
                    value={newAch.type}
                    onChange={(e) =>
                      setNewAch({ ...newAch, type: e.target.value as AcademicAchievement['type'] })
                    }
                    className="rounded-lg border border-ink-300 bg-white px-2.5 py-2 text-[12.5px]"
                  >
                    <option value="publication">Công bố khoa học</option>
                    <option value="award">Giải thưởng</option>
                    <option value="leadership">Lãnh đạo</option>
                  </select>
                  <input
                    required
                    placeholder="Tiêu đề thành tích..."
                    value={newAch.title}
                    onChange={(e) => setNewAch({ ...newAch, title: e.target.value })}
                    className="rounded-lg border border-ink-300 bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    placeholder="Tổ chức / Hội nghị"
                    value={newAch.organization}
                    onChange={(e) => setNewAch({ ...newAch, organization: e.target.value })}
                    className="rounded-lg border border-ink-300 bg-white px-3 py-2 text-[12.5px] sm:col-span-2"
                  />
                  <input
                    placeholder="Năm"
                    value={newAch.year}
                    onChange={(e) => setNewAch({ ...newAch, year: e.target.value })}
                    className="rounded-lg border border-ink-300 bg-white px-3 py-2 font-mono text-[12.5px]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddAch(false)}
                    className="rounded-lg px-3 py-1.5 text-[12px] text-ink-600 hover:bg-ink-100"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-oxford-700 px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-oxford-800"
                  >
                    Thêm vào hồ sơ
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 divide-y divide-ink-100">
              {profile.achievements.map((a) => {
                const Icon =
                  a.type === 'publication'
                    ? BookOpen
                    : a.type === 'award'
                    ? Award
                    : Users;
                return (
                  <div key={a.id} className="flex items-start justify-between gap-3 py-3.5">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink-200 bg-ink-50 text-ink-600">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-[13px] font-semibold text-ink-900">{a.title}</div>
                        <div className="mt-0.5 text-[12px] text-ink-600">
                          {a.organization} ·{' '}
                          <span className="font-mono text-[11.5px] text-ink-500">{a.year}</span>
                        </div>
                        {a.note && (
                          <div className="mt-1 text-[11.5px] text-ink-500">{a.note}</div>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteAchievement(a.id)}
                      className="rounded-md p-1.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Xóa mục"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <EvidenceSection profile={profile} documents={documents} onApplyDocument={onApplyDocument} onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  );
};
