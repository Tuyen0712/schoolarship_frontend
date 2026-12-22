import { formatPreferredDate } from './preferences';
import {
  CriterionStatus,
  DocumentCategory,
  EligibilityStatus,
  EvaluatedCriterion,
  Scholarship,
  ScholarshipAssessment,
  ScholarshipDocument,
  StudentProfile,
} from '../types/scholarship';

export function daysUntil(dateStr: string): number {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [year, month, day] = dateStr.split('T')[0].split('-').map(Number);
  return Math.round((Date.UTC(year, month - 1, day) - today) / 86400000);
}

/** Open scholarships first, nearest deadline on top; closed ones last, most recently closed first. */
export function byDeadline(a: Scholarship, b: Scholarship): number {
  const [left, right] = [daysUntil(a.deadline), daysUntil(b.deadline)];
  if ((left < 0) !== (right < 0)) return left < 0 ? 1 : -1;
  return left < 0 ? right - left : left - right;
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Every typed word must appear; accents and capitals do not matter. */
export function matchesSearch(s: Scholarship, query: string): boolean {
  const text = plain([s.name, s.organization, s.country, s.code, ...s.degreeLevel, ...s.fields].join(' '));
  return plain(query).split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

/** Same rule as backend/app/services/tracking.py. */
export const isFollowed = (s: Scholarship): boolean => s.bookmarked || s.stage !== 'not_started';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateVN(dateStr: string): string { return formatPreferredDate(dateStr); }

/** A new account: nothing that the rules could use has been entered. */
export const isEmptyProfile = (profile: StudentProfile): boolean => !profile.university.trim() && !profile.gpa && !profile.ielts;

export function computeProfileCompleteness(profile: StudentProfile): number {
  const checks = [
    Boolean(profile.fullName.trim()),
    Boolean(profile.email.trim()),
    Boolean(profile.university.trim()),
    Boolean(profile.major.trim()),
    profile.gpa > 0,
    profile.ielts > 0,
    profile.workExperienceYears > 0,
    profile.targetFields.length > 0,
    profile.preferredCountries.length > 0,
    profile.bio.trim().length > 20,
    profile.achievements.length >= 2,
    Boolean(profile.gre && profile.gre > 0),
  ];
  const passed = checks.filter(Boolean).length;
  return Math.round((passed / checks.length) * 100);
}

export function evaluateScholarship(
  scholarship: Scholarship,
  profile: StudentProfile,
  documents: ScholarshipDocument[]
): ScholarshipAssessment {
  const normalizedGpa = profile.gpaScale === 4.0 ? profile.gpa : (profile.gpa / profile.gpaScale) * 4.0;
  const linkedDocs = documents.filter((d) =>
    d.linkedScholarshipIds.includes(scholarship.id)
  );

  const totalWeight = scholarship.criteria.reduce((sum, c) => sum + c.weight, 0) || 100;

  const evaluatedCriteria: EvaluatedCriterion[] = scholarship.criteria.map((criterion) => {
    let status: CriterionStatus = 'met';
    let score = 100;
    let studentValue = '';
    let matchedDocName: string | undefined;

    if (criterion.category === 'gpa') {
      const min = criterion.minGpa ?? 3.0;
      studentValue = `${profile.gpa.toFixed(2)} / ${profile.gpaScale.toFixed(1)}`;
      if (normalizedGpa >= min) {
        status = 'met';
        score = normalizedGpa >= scholarship.medianGpa ? 100 : 88;
      } else if (normalizedGpa >= min - 0.25) {
        status = 'partial';
        score = 62;
      } else {
        status = 'missing';
        score = 30;
      }
    } else if (criterion.category === 'language') {
      const min = criterion.minIelts ?? 6.5;
      studentValue = `IELTS ${profile.ielts.toFixed(1)}`;
      if (profile.ielts >= min) {
        status = 'met';
        score = profile.ielts >= scholarship.medianIelts ? 100 : 90;
      } else if (profile.ielts >= min - 0.5) {
        status = 'partial';
        score = 60;
      } else {
        status = 'missing';
        score = 25;
      }
    } else if (criterion.category === 'experience') {
      const min = criterion.minExperienceYears ?? 1.0;
      studentValue = `${profile.workExperienceYears.toFixed(1)} năm KN · ${profile.researchMonths} tháng lab`;
      if (profile.workExperienceYears >= min) {
        status = 'met';
        score = 100;
      } else if (profile.workExperienceYears >= min - 0.4) {
        status = 'partial';
        score = 65;
      } else {
        status = 'missing';
        score = 28;
      }
    } else if (criterion.category === 'degree') {
      const allowed = criterion.allowedDegrees ?? ['Thạc sĩ', 'Tiến sĩ'];
      studentValue = `${profile.targetDegree} (${profile.nationality})`;
      if (allowed.includes(profile.targetDegree)) {
        status = 'met';
        score = 100;
      } else {
        status = 'missing';
        score = 0;
      }
    } else if (criterion.category === 'document') {
      const neededCat = criterion.requiredDocCategory;
      const matchingLinked = linkedDocs.find((d) => d.category === neededCat);
      const matchingAny = documents.find((d) => d.category === neededCat);
      const chosen = matchingLinked ?? matchingAny;
      if (matchingLinked) {
        matchedDocName = matchingLinked.name;
        if (matchingLinked.scanStatus === 'verified') {
          status = 'met';
          score = 100;
          studentValue = `Đã xác minh (${matchingLinked.confidence}%)`;
        } else {
          status = 'partial';
          score = 68;
          studentValue =
            matchingLinked.scanStatus === 'scanning' ? 'Đang quét OCR' : 'Cần kiểm tra';
        }
      } else if (chosen) {
        matchedDocName = chosen.name;
        status = 'partial';
        score = 52;
        studentValue = 'Có tệp nhưng chưa liên kết';
      } else {
        status = 'missing';
        score = 10;
        studentValue = 'Chưa tải lên';
      }
    }

    const reasoning =
      status === 'met'
        ? criterion.agentReasoningMet
        : status === 'partial'
        ? criterion.agentReasoningPartial
        : criterion.agentReasoningMissing;

    const weightedPoints = Number(((score * criterion.weight) / totalWeight).toFixed(1));

    return {
      ...criterion,
      status,
      score,
      weightedPoints,
      studentValue,
      reasoning,
      matchedDocName,
    };
  });

  const overallScore = Math.round(
    evaluatedCriteria.reduce((sum, c) => sum + c.weightedPoints, 0)
  );

  const metCount = evaluatedCriteria.filter((c) => c.status === 'met').length;
  const partialCount = evaluatedCriteria.filter((c) => c.status === 'partial').length;
  const missingCount = evaluatedCriteria.filter((c) => c.status === 'missing').length;

  let status: EligibilityStatus = 'partial';
  let verdictLabel = 'Cần bổ sung minh chứng';

  if (overallScore >= 85 && missingCount === 0) {
    status = 'eligible';
    verdictLabel = 'Khuyến nghị nộp hồ sơ';
  } else if (overallScore < 65 || missingCount >= 2) {
    status = 'ineligible';
    verdictLabel = 'Cần cải thiện điều kiện';
  }

  const missingDocs: DocumentCategory[] = scholarship.requiredDocs.filter(
    (cat) => !linkedDocs.some((d) => d.category === cat)
  );

  const verifiedDocsCount = linkedDocs.filter(
    (d) => d.scanStatus === 'verified'
  ).length;

  const topActionItems = evaluatedCriteria
    .filter((c) => c.status !== 'met')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .map((c) => c.actionIfNotMet);

  return {
    scholarshipId: scholarship.id,
    overallScore,
    status,
    verdictLabel,
    metCount,
    partialCount,
    missingCount,
    missingDocs,
    verifiedDocsCount,
    evaluatedCriteria,
    topActionItems,
  };
}
