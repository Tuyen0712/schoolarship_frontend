export type PageId =
  | 'personal'
  | 'saved'
  | 'help'
  | 'settings'
  | 'dashboard'
  | 'profile'
  | 'documents'
  | 'scholarships'
  | 'assessment'
  | 'deadlines'
  | 'admin';

export type DegreeLevel = 'Cử nhân' | 'Thạc sĩ' | 'Tiến sĩ';
// Highest level finished or being studied now. Not the same as the level the student applies for.
export type CurrentDegree = 'THPT' | 'Đang học đại học' | 'Cử nhân' | 'Thạc sĩ' | 'Tiến sĩ';
export const CURRENT_DEGREES: CurrentDegree[] = ['THPT', 'Đang học đại học', 'Cử nhân', 'Thạc sĩ', 'Tiến sĩ'];
export type FundingType = 'Toàn phần' | 'Bán phần';
export type EligibilityStatus = 'eligible' | 'partial' | 'ineligible';
export type CriterionStatus = 'met' | 'partial' | 'missing';
export type DocumentCategory =
  | 'Bảng điểm'
  | 'Chứng chỉ'
  | 'CV / Resume'
  | 'SOP / Essay'
  | 'Thư giới thiệu'
  | 'Khác';

export type DocumentScanStatus = 'verified' | 'scanning' | 'needs_review';

export type ApplicationStage =
  | 'not_started'
  | 'preparing'
  | 'reviewing'
  | 'submitted';

export interface AcademicAchievement {
  id: string;
  type: 'publication' | 'award' | 'leadership';
  title: string;
  organization: string;
  year: string;
  note: string;
}

// Optional facts used by the approved rules. Missing means "not filled in", never "no".
export interface ExtraFacts {
  programField?: string | null;
  currentDegree?: CurrentDegree | null;
  ieltsMinSection?: number | null;
  toeflIbtMinSection?: number | null;
  workHours?: number | null;
  classRankTopPercent?: number | null;
  permanentResidenceCountry?: string | null;
  residentInHomeCountry?: boolean | null;
}

export interface StudentProfile {
  avatarVersion?: string | null;
  birthDate?: string | null; // YYYY-MM-DD
  extraFacts?: ExtraFacts;
  fullName: string;
  email: string;
  nationality: string;
  university: string;
  major: string;
  graduationYear: number; // 0: not filled in
  targetDegree: DegreeLevel;
  gpa: number;
  gpaScale: number;
  ielts: number;
  toefl?: number;
  gre?: number;
  workExperienceYears: number;
  researchMonths: number;
  targetFields: string[];
  preferredCountries: string[];
  fundingPreference: FundingType | 'Tất cả';
  researchKeywords: string[];
  bio: string;
  achievements: AcademicAchievement[];
}

export interface ScholarshipDocument {
  ocrResult?: TranscriptOcrResult;
  id: string;
  name: string;
  category: DocumentCategory;
  sizeBytes: number;
  mimeType: string;
  uploadedAt: string;
  linkedScholarshipIds: string[];
  scanStatus: DocumentScanStatus;
  confidence: number;
  extractedSummary: string;
  extractedQuote?: string;
}

export interface TranscriptCourse {
  name: string;
  score: string;
  credits: number | null;
}

export interface TranscriptFields {
  fullName: string;
  university: string;
  gpa: number | null;
  gpaScale: 4 | 10 | 100 | null;
  courses: TranscriptCourse[];
}

export type CertificateType = 'IELTS' | 'TOEFL iBT' | 'GRE' | 'Khác';

export interface CertificateFields {
  fullName: string;
  certificateType: CertificateType;
  issuedOn: string | null; // YYYY-MM-DD
  overall: number | null;
  sections: Record<string, number | null>;
  title: string;
  organization: string;
  achievementType: AcademicAchievement['type'];
}

export interface DocumentCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export interface TranscriptOcrResult {
  evidenceLevel?: 'matched' | 'self_declared';
  checks?: DocumentCheck[];
  achievementId?: string | null;
  status?: 'processing' | 'awaiting_review' | 'retake_required' | 'failed' | 'confirmed';
  runId?: string;
  message?: string;
  rawText?: string;
  // Transcript or certificate, according to the category of the document.
  fields?: Partial<TranscriptFields> & Partial<CertificateFields>;
  reviewedFields?: (Partial<TranscriptFields> & Partial<CertificateFields>) | null;
  warnings?: string[];
  pages?: { page: number; confidence: number; issues: string[] }[];
  confidence?: number;
  confirmedAt?: string | null;
}

export interface EvidenceCriterion {
  id: string;
  label: string;
  category: 'gpa' | 'language' | 'experience' | 'degree' | 'document' | 'other';
  weight: number;
  requiredSummary: string;
  requiredDocCategory?: DocumentCategory;
  minGpa?: number;
  minIelts?: number;
  minExperienceYears?: number;
  allowedDegrees?: DegreeLevel[];
  quoteText: string;
  quoteTranslation?: string | null;
  quoteSource: string;
  quoteSection: string;
  agentReasoningMet: string;
  agentReasoningPartial: string;
  agentReasoningMissing: string;
  actionIfNotMet: string;
}

export interface ScholarshipNote {
  type: string;
  text: string;
  quote: string;
  quoteVi?: string | null;
}

export interface Scholarship {
  benefits?: string[];
  remarks?: string[];
  info?: { intro: string; notCovered: string[]; steps: string[]; terms: string[]; sources: string[] };
  notes?: ScholarshipNote[]; // Worth knowing, never used in the assessment
  keyDates?: { date: string; title: string; time?: string; timeZone?: string }[];
  id: string;
  code: string;
  name: string;
  organization: string;
  country: string;
  region: string;
  degreeLevel: DegreeLevel[];
  fundingType: FundingType;
  fundingValue: string;
  stipendMonthly: string;
  deadline: string; // YYYY-MM-DD
  deadlineTime?: string;
  deadlineTimezone?: string;
  cycle: string;
  fields: string[];
  requiredDocs: DocumentCategory[];
  summary: string;
  officialUrl: string;
  acceptanceRate: string;
  medianGpa: number;
  medianIelts: number;
  lastScannedAt: string;
  agentConfidence: number;
  approvedAt?: string | null;
  bookmarked: boolean;
  stage: ApplicationStage;
  criteria: EvidenceCriterion[];
}

export interface ScholarshipSubmission {
  id: string;
  title: string;
  sourceUrl?: string | null;
  status: 'queued' | 'processing' | 'awaiting_review' | 'needs_admin' | 'failed' | 'approved' | 'rejected' | 'published';
  message: string;
  scholarshipId?: string | null;
  createdAt: string;
}

export interface Milestone {
  id: string;
  scholarshipId: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
  ownerNote: string;
}

export interface EvaluatedCriterion extends EvidenceCriterion {
  status: CriterionStatus;
  score: number; // 0..100
  weightedPoints: number;
  studentValue: string;
  reasoning: string;
  matchedDocName?: string;
  canAnswer?: boolean;
  answer?: boolean | null;
  /** Set when the condition is one option of an OR group: one option is enough, every condition of that option must hold. */
  alternativeGroup?: string | null;
  alternativeOption?: number | null;
  alternativeOptions?: number;
  alternativeStatus?: CriterionStatus | null;
  /** Another option of the same OR group is already met, so this one does not have to be. */
  notNeeded?: boolean;
}

export interface ScholarshipAssessment {
  scholarshipId: string;
  overallScore: number; // 0..100
  status: EligibilityStatus;
  verdictLabel: string;
  metCount: number;
  partialCount: number;
  missingCount: number;
  missingDocs: DocumentCategory[];
  verifiedDocsCount: number;
  evaluatedCriteria: EvaluatedCriterion[];
  topActionItems: string[];
}
