import type { AcademicAchievement, ApplicationStage, CertificateFields, DocumentCategory, Milestone,
  Scholarship, ScholarshipAssessment, ScholarshipDocument, ScholarshipSubmission, StudentProfile, TranscriptFields } from '../types/scholarship';

const API_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');

// Translate field names only; preserve IDs, enum values and dates.
function mapKeys(value: unknown, mapper: (key: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => mapKeys(item, mapper));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [mapper(key), mapKeys(item, mapper)]));
  }
  return value;
}
const camel = (key: string) => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
const snake = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

export interface Account { id: string; email: string; isAdmin?: boolean }
export interface AuthProviders { google: boolean; facebook: boolean; startUrl: string }
/** Sent on window when the server no longer knows this session. */
export const SESSION_ENDED = 'scholarlens:session-ended';

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 60000);
  const multipart = body instanceof FormData;
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method, signal: controller.signal, credentials: 'include',
      headers: body !== undefined && !multipart ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(mapKeys(body, snake)),
    });
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(SESSION_ENDED));
      const payload = await response.json().catch(() => null);
      const detail = payload?.detail;
      throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail)
        ? detail.map((item: { loc?: string[]; msg?: string; type?: string }) => item.loc?.includes('email') ? 'Email chưa đúng'
          : item.type === 'value_error' ? String(item.msg).replace(/^Value error, /, '') : `${item.loc?.join('.')}: ${item.msg}`).join('; ')
        : `Yêu cầu thất bại (HTTP ${response.status}).`);
    }
    if (response.status === 204) return undefined as T;
    return mapKeys(await response.json(), camel) as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Server chưa phản hồi kịp. Hãy tải lại dữ liệu để kiểm tra trước khi gửi lại thao tác.');
    }
    if (error instanceof TypeError) throw new Error('Mất kết nối với server. Hãy tải lại dữ liệu để kiểm tra trước khi gửi lại thao tác.');
    throw error;
  } finally { window.clearTimeout(timeout); }
}

export interface DashboardSummary {
  totalScholarships: number; fullFundingCount: number;
  eligibleCount: number; partialCount: number; ineligibleCount: number;
  averageMatchScore: number; verifiedDocsCount: number; totalDocsCount: number;
  nearestDeadlineDays: number | null; nearestScholarshipCode: string | null;
  topMatchScholarshipId: string | null; topMatchName: string | null; topMatchScore: number | null;
}
type ProfileResponse = Omit<StudentProfile, 'ielts' | 'toefl' | 'gre' | 'graduationYear'> & {
  graduationYear: number | null;
  ielts: number | null; toefl: number | null; gre: number | null;
};
type ScholarshipResponse = Omit<Scholarship, 'degreeLevel' | 'criteria' | 'stipendMonthly' |
  'officialUrl' | 'acceptanceRate' | 'medianGpa' | 'medianIelts'> & {
  degreeLevels: Scholarship['degreeLevel']; stipendMonthly: string | null;
  officialUrl: string | null; acceptanceRate: string | null;
  medianGpa: number | null; medianIelts: number | null;
};
export interface WorkspaceData {
  profile: StudentProfile; documents: ScholarshipDocument[];
  scholarships: Scholarship[]; milestones: Milestone[];
  assessments: Record<string, ScholarshipAssessment>; summary: DashboardSummary;
}

export async function loadWorkspace(): Promise<WorkspaceData> {
  // Complete persisted evaluations before reading summary and tracking.
  const evaluations = await request<ScholarshipAssessment[]>('/assessments');
  const [profile, documents, scholarships, milestones, summary] = await Promise.all([
    request<ProfileResponse>('/profile'), request<ScholarshipDocument[]>('/documents'),
    request<ScholarshipResponse[]>('/scholarships'), request<Milestone[]>('/milestones'),
    request<DashboardSummary>('/dashboard/summary'),
  ]);
  const assessments = Object.fromEntries(evaluations.map((item) => [item.scholarshipId, item]));
  if (scholarships.some((item) => !assessments[item.id])) throw new Error('Danh sách học bổng vừa thay đổi. Vui lòng tải lại dữ liệu.');
  return {
    profile: { ...profile, graduationYear: profile.graduationYear ?? 0, ielts: profile.ielts ?? 0, toefl: profile.toefl ?? undefined, gre: profile.gre ?? undefined },
    documents, milestones, assessments, summary,
    scholarships: scholarships.map((item) => ({ ...item,
      degreeLevel: item.degreeLevels, stipendMonthly: item.stipendMonthly ?? '',
      officialUrl: item.officialUrl ?? '', acceptanceRate: item.acceptanceRate ?? '',
      medianGpa: item.medianGpa ?? 0, medianIelts: item.medianIelts ?? 0,
      criteria: assessments[item.id].evaluatedCriteria,
    })),
  };
}

// ---------- Admin page (only for accounts marked with python -m app.accounts make-admin) ----------
export type AdminState = 'reading' | 'failed' | 'error' | 'draft' | 'approved' | 'rejected' | 'withdrawn' | 'broken';
export type TrustLevel = 'official' | 'check' | 'risk';
export interface AdminDraftRow {
  id: string; name: string | null; title: string; location: string; state: AdminState; message: string;
  submittedAt: string | null; submitter: string; byAdmin: boolean; published: boolean;
  trustLevel: TrustLevel | null; trustLabel: string | null; errors: number; warnings: number;
  /** While the source is read, or after reading stopped: what the tool last said. */
  progress?: { step: string; last: string; stopped: string | null; error: string | null; updatedAt: number | null; tail: string[] } | null;
}
export type ConditionNode =
  | { kind: 'rule'; id: string; text: string; check: string; field: string; operator: string; values: string[]; quote: string; translation: string | null }
  | { kind: 'group'; id: string; operator: 'AND' | 'OR'; members: ConditionNode[] }
  | { kind: 'broken'; id: string };
export interface AdminDraft {
  id: string; status: AdminState; createdAt: string | null; submitted: boolean; rejectReason: string | null; published: boolean;
  source: { location: string; retrievedAt?: string; focus?: string; pages?: string | null };
  name: string | null; provider: string | null; country: string | null; deadlines: string | null;
  adminFields: Record<string, string>; milestones: { date: string; title: string }[];
  trust: { level: TrustLevel; label: string; signals: { kind: 'good' | 'check' | 'risk'; text: string; quote: string }[] } | null;
  points: { errors: string[]; warnings: string[] };
  tree: ConditionNode;
  others: { id: string; type: string; text: string; quote: string }[];
  discussion: DiscussionItem[];
  criticUsed: boolean; document: string; submitter: string;
  history: { at: string; by: string; action: string; detail: string }[];
}
/** One piece of feedback and what followed: the Extractor's replies and the Critic's reviews, each tagged with its round. */
export interface DiscussionItem {
  id: string; source: string; type: string; status: string; detail: string; suggestion: string | null; ruleIds: string[] | null;
  round?: number | null; evidenceQuote?: string;
  replies?: { round: number; decision: 'accepted' | 'rejected' | 'no_reply' | string; reason: string; applied?: boolean | null; evidenceQuote?: string | null; grounded?: boolean | null }[];
  reviews?: { round: number; verdict: 'resolved' | 'withdrawn' | 'still_open' | string; explanation: string; overruled?: string | null }[];
}
export interface AdminFields {
  name?: string; provider?: string; country?: string; deadline?: string; level?: ('bachelor' | 'master' | 'phd')[];
  funding?: 'full' | 'partial' | null; fundingValue?: string; region?: string; milestones?: { date: string; title: string }[] | null;
}
export const adminApi = {
  drafts: () => request<AdminDraftRow[]>('/admin/drafts'),
  draft: (id: string) => request<AdminDraft>(`/admin/drafts/${encodeURIComponent(id)}`),
  changeRule: (id: string, ruleId: string, action: 'manual' | 'delete' | 'text', text?: string) =>
    request<AdminDraft>(`/admin/drafts/${encodeURIComponent(id)}/rules/${encodeURIComponent(ruleId)}`, 'POST', { action, text }),
  setFields: (id: string, fields: AdminFields) => request<AdminDraft>(`/admin/drafts/${encodeURIComponent(id)}/fields`, 'POST', fields),
  approve: (id: string, acceptWarnings: boolean, sourceChecked: boolean) =>
    request<AdminDraft>(`/admin/drafts/${encodeURIComponent(id)}/approve`, 'POST', { acceptWarnings, sourceChecked }),
  retry: (id: string) => request<{ id: string }>(`/admin/drafts/${encodeURIComponent(id)}/retry`, 'POST'),
  reject: (id: string, reason: string) => request<AdminDraft>(`/admin/drafts/${encodeURIComponent(id)}/reject`, 'POST', { reason }),
  add: (url: string, file: File | null) => {
    const form = new FormData();
    if (url.trim()) form.append('url', url.trim());
    if (file) form.append('file', file);
    return request<{ id: string }>('/admin/drafts', 'POST', form);
  },
};

export const api = {
  /** null: nobody is signed in. Other problems are thrown. */
  me: async (): Promise<Account | null> => {
    const response = await fetch(`${API_URL}/auth/me`, { credentials: 'include' }).catch(() => null);
    if (response?.status === 401) return null;
    if (!response?.ok) throw new Error((await response?.json().catch(() => null))?.detail ?? 'Chưa kết nối được với server. Hãy kiểm tra backend rồi thử lại.');
    return mapKeys(await response.json(), camel) as Account;
  },
  providers: () => request<AuthProviders>('/auth/providers'),
  login: (email: string, password: string) => request<Account>('/auth/login', 'POST', { email, password }),
  register: (fullName: string, email: string, password: string) => request<Account>('/auth/register', 'POST', { fullName, email, password }),
  logout: () => request('/auth/logout', 'POST'),
  avatarUrl: (version: string) => `${API_URL}/profile/avatar?v=${encodeURIComponent(version)}`,
  setAvatar: (file: File | null) => {
    if (!file) return request('/profile/avatar', 'DELETE');
    const form = new FormData();
    form.append('file', file);
    return request('/profile/avatar', 'PUT', form);
  },
  documentPreviewUrl: (id: string, revision = '') => `${API_URL}/documents/${encodeURIComponent(id)}/preview?v=${encodeURIComponent(revision)}`,
  scanTranscript: (id: string) => request(`/documents/${id}/ocr`, 'POST'),
  confirmTranscript: (id: string, runId: string, fields: TranscriptFields) =>
    request(`/documents/${id}/confirm-transcript`, 'POST', { runId, fields, acknowledged: true }),
  confirmCertificate: (id: string, runId: string, fields: CertificateFields) =>
    request(`/documents/${id}/confirm-certificate`, 'POST', { runId, fields, acknowledged: true }),
  applyDocument: (id: string, part: string) => request(`/documents/${id}/apply`, 'POST', { part }),
  replaceTranscript: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request(`/documents/${id}/replace`, 'POST', form);
  },
  documentDownloadUrl: (id: string) => `${API_URL}/documents/${encodeURIComponent(id)}/download`,
  updateProfile: (profile: StudentProfile) => {
    const { fullName, email, nationality, university, major, graduationYear,
      targetDegree, gpa, gpaScale, ielts, toefl, gre, workExperienceYears,
      researchMonths, targetFields, preferredCountries, fundingPreference,
      researchKeywords, bio, birthDate, extraFacts } = profile;
    return request('/profile', 'PUT', { fullName, email, nationality, university, major,
      graduationYear: graduationYear || null, targetDegree, gpa, gpaScale, ielts, toefl: toefl ?? null,
      gre: gre ?? null, workExperienceYears, researchMonths, targetFields,
      preferredCountries, fundingPreference, researchKeywords, bio,
      birthDate: birthDate || null, extraFacts: extraFacts ?? {} });
  },
  addAchievement: ({ id: _id, ...item }: AcademicAchievement) => request('/profile/achievements', 'POST', item),
  deleteAchievement: (id: string) => request(`/profile/achievements/${id}`, 'DELETE'),
  updateTracking: (id: string, payload: { bookmarked?: boolean; stage?: ApplicationStage }) => request(`/scholarships/${id}/tracking`, 'PATCH', payload),
  rescan: (id: string) => request(`/assessments/${id}/rescan`, 'POST'),
  answerCondition: (scholarshipId: string, criterionId: string, satisfied: boolean | null) =>
    request(`/assessments/${scholarshipId}/answers/${criterionId}`, 'PUT', { satisfied }),
  uploadDocument: (file: File, category: DocumentCategory, linkedIds: string[]) => {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);
    form.append('linked_scholarship_ids', JSON.stringify(linkedIds));
    return request('/documents/upload', 'POST', form);
  },
  updateDocument: (doc: ScholarshipDocument) => request(`/documents/${doc.id}`, 'PATCH', {
    category: doc.category, scanStatus: doc.scanStatus, linkedScholarshipIds: doc.linkedScholarshipIds,
  }),
  deleteDocument: (id: string) => request(`/documents/${id}`, 'DELETE'),
  submissions: () => request<ScholarshipSubmission[]>('/submissions'),
  submitScholarship: (url: string, file: File | null) => {
    const form = new FormData();
    form.append('url', url);
    if (file) form.append('file', file);
    return request<ScholarshipSubmission>('/submissions', 'POST', form);
  },
  addMilestone: ({ id: _id, completed: _completed, ...item }: Milestone) => request('/milestones', 'POST', item),
  addScholarshipDates: (scholarshipId: string) => request(`/milestones/from-scholarship/${scholarshipId}`, 'POST'),
  toggleMilestone: (id: string, completed: boolean) => request(`/milestones/${id}`, 'PATCH', { completed }),
  deleteMilestone: (id: string) => request(`/milestones/${id}`, 'DELETE'),
};
