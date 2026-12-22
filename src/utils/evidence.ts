import type { AcademicAchievement, CertificateFields, DocumentCategory, ScholarshipDocument, StudentProfile, TranscriptFields } from '../types/scholarship';

/** What "apply" changes in the profile. A test score and its lowest section belong together. */
export type ApplyKey = 'university' | 'gpa' | 'score' | 'achievement';
export type Comparison = 'match' | 'different' | 'new';
export interface ComparisonRow { key: ApplyKey; label: string; declared: string | null; found: string; result: Comparison }
export type DocumentFields = Partial<TranscriptFields> & Partial<CertificateFields>;

const words = (text: string) => new Set(text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().match(/[a-z0-9]+/g) ?? []);

/** "Đại học Bách khoa Hà Nội (HUST)" and "Dai hoc Bach khoa Ha Noi" are the same school. */
export function sameText(left: string, right: string): boolean {
  const [a, b] = [words(left), words(right)];
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  return small.size > 0 && [...small].every((word) => large.has(word)) && small.size * 2 >= large.size;
}

export function findAchievement(title: string, achievements: AcademicAchievement[], linkedId?: string | null) {
  return achievements.find((item) => item.id === linkedId) ?? achievements.find((item) => sameText(item.title, title));
}

/** Compare what a document says with what the student declared. Empty fields of the document are left out. */
export function compareWithProfile(category: DocumentCategory, fields: DocumentFields, profile: StudentProfile, linkedId?: string | null): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  const add = (key: ApplyKey, label: string, declared: string | null, found: string, same: boolean) =>
    rows.push({ key, label, declared, found, result: declared === null ? 'new' : same ? 'match' : 'different' });

  if (category === 'Bảng điểm') {
    if (fields.university) add('university', 'Trường', profile.university || null, fields.university, sameText(profile.university, fields.university));
    if (typeof fields.gpa === 'number' && fields.gpaScale) {
      add('gpa', 'GPA', profile.gpa ? `${profile.gpa} / ${profile.gpaScale}` : null, `${fields.gpa} / ${fields.gpaScale}`,
        fields.gpa === profile.gpa && fields.gpaScale === profile.gpaScale);
    }
    return rows;
  }
  if (category !== 'Chứng chỉ') return rows;
  const type = fields.certificateType;
  if (type === 'Khác') {
    if (fields.title) {
      const known = findAchievement(fields.title, profile.achievements, linkedId);
      add('achievement', 'Thành tích', known?.title ?? null, fields.title, true);
    }
    return rows;
  }
  if (!type || typeof fields.overall !== 'number') return rows;
  const declared = { IELTS: profile.ielts, 'TOEFL iBT': profile.toefl, GRE: profile.gre }[type];
  add('score', type, declared ? String(declared) : null, String(fields.overall), declared === fields.overall);
  const sections = Object.values(fields.sections ?? {}).filter((value): value is number => typeof value === 'number');
  if (type !== 'GRE' && sections.length === 4) {
    const lowest = type === 'IELTS' ? profile.extraFacts?.ieltsMinSection : profile.extraFacts?.toeflIbtMinSection;
    add('score', `${type}: kỹ năng thấp nhất`, lowest == null ? null : String(lowest), String(Math.min(...sections)), lowest === Math.min(...sections));
  }
  return rows;
}

/** Confirmed documents, newest first. */
export function confirmedDocuments(documents: ScholarshipDocument[]): ScholarshipDocument[] {
  return documents
    .filter((doc) => doc.ocrResult?.status === 'confirmed' && doc.ocrResult.reviewedFields)
    .sort((a, b) => (b.ocrResult?.confirmedAt ?? '').localeCompare(a.ocrResult?.confirmedAt ?? ''));
}

export const documentRows = (doc: ScholarshipDocument, profile: StudentProfile): ComparisonRow[] =>
  doc.ocrResult?.status === 'confirmed' && doc.ocrResult.reviewedFields
    ? compareWithProfile(doc.category, doc.ocrResult.reviewedFields, profile, doc.ocrResult.achievementId) : [];
