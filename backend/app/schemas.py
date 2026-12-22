from datetime import date, datetime
from typing import Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StrictBool, model_validator

DegreeLevel = Literal["Cử nhân", "Thạc sĩ", "Tiến sĩ"]
# Codes of program_field in the field catalog of the extraction project, plus "other".
ProgramField = Literal["medicine", "dentistry", "pharmacy", "nursing", "public_health", "law", "business", "economics", "education",
                       "engineering", "computer_science", "agriculture", "arts", "other"]
FundingType = Literal["Toàn phần", "Bán phần"]
FundingPref = Literal["Toàn phần", "Bán phần", "Tất cả"]
EligibilityStatus = Literal["eligible", "partial", "ineligible"]
CriterionStatus = Literal["met", "partial", "missing"]
DocumentCategory = Literal[
    "Bảng điểm",
    "Chứng chỉ",
    "CV / Resume",
    "SOP / Essay",
    "Thư giới thiệu",
    "Khác",
]
DocumentScanStatus = Literal["verified", "scanning", "needs_review"]
ApplicationStage = Literal["not_started", "preparing", "reviewing", "submitted"]
AchievementType = Literal["publication", "award", "leadership"]
MilestonePriority = Literal["high", "medium", "low"]


# -------- Accounts --------
class LoginIn(BaseModel):
    email: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class RegisterIn(BaseModel):
    full_name: str = Field(max_length=150)
    email: EmailStr = Field(max_length=255)
    password: str = Field(max_length=128)

    @model_validator(mode="after")
    def validate_account(self):
        self.full_name = " ".join(self.full_name.split())
        if not self.full_name:
            raise ValueError("Hãy nhập họ tên")
        if len(self.password) < 8:
            raise ValueError("Mật khẩu cần ít nhất 8 ký tự")
        return self


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    email: str
    is_admin: bool = False


class ProvidersOut(BaseModel):
    google: bool
    facebook: bool
    start_url: str


# -------- Profile & Achievements --------
class AchievementCreate(BaseModel):
    type: AchievementType
    title: str = Field(..., min_length=1, max_length=300)
    organization: str = Field(..., min_length=1, max_length=255)
    year: str = Field(..., max_length=20)
    note: str = ""


class AchievementOut(AchievementCreate):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    profile_id: UUID
    created_at: datetime


class ExtraFacts(BaseModel):
    """Optional facts, named as in the rules. Empty means "not filled in", never "no"."""
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    program_field: Optional[ProgramField] = None
    # Highest level finished or being studied now; the target level is a separate field.
    current_degree: Optional[Literal["THPT", "Đang học đại học", "Cử nhân", "Thạc sĩ", "Tiến sĩ"]] = None
    ielts_min_section: Optional[float] = Field(default=None, gt=0, le=9, allow_inf_nan=False)
    toefl_ibt_min_section: Optional[float] = Field(default=None, gt=0, le=30, allow_inf_nan=False)
    work_hours: Optional[float] = Field(default=None, ge=0, le=200000, allow_inf_nan=False)
    class_rank_top_percent: Optional[float] = Field(default=None, gt=0, le=100, allow_inf_nan=False)
    permanent_residence_country: Optional[str] = Field(default=None, min_length=1, max_length=100)
    resident_in_home_country: Optional[bool] = None


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    nationality: Optional[str] = Field(default=None, max_length=100)
    university: Optional[str] = None
    major: Optional[str] = None
    graduation_year: Optional[int] = Field(default=None, ge=1990, le=2100)
    target_degree: Optional[DegreeLevel] = None
    birth_date: Optional[date] = None
    gpa: Optional[float] = Field(default=None, ge=0, le=100)
    gpa_scale: Optional[float] = Field(default=None, gt=0, le=100)
    ielts: Optional[float] = Field(default=None, ge=0, le=9.0)
    toefl: Optional[int] = Field(default=None, ge=0, le=120)
    gre: Optional[int] = Field(default=None, ge=260, le=340)
    work_experience_years: Optional[float] = Field(default=None, ge=0, le=30)
    research_months: Optional[int] = Field(default=None, ge=0, le=240)
    funding_preference: Optional[FundingPref] = None
    target_fields: Optional[List[str]] = None
    preferred_countries: Optional[List[str]] = None
    research_keywords: Optional[List[str]] = None
    bio: Optional[str] = None
    extra_facts: Optional[ExtraFacts] = None

    @model_validator(mode="after")
    def validate_birth_date(self):
        if self.birth_date and not date(1920, 1, 1) <= self.birth_date <= date.today():
            raise ValueError("Ngày sinh không hợp lệ")
        return self


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    full_name: str
    email: str
    nationality: str
    university: str
    major: str
    graduation_year: Optional[int] = None
    target_degree: DegreeLevel
    birth_date: Optional[date] = None
    gpa: float
    gpa_scale: float
    ielts: Optional[float] = None
    toefl: Optional[int] = None
    gre: Optional[int] = None
    work_experience_years: float
    research_months: int
    funding_preference: FundingPref
    target_fields: List[str]
    preferred_countries: List[str]
    research_keywords: List[str]
    bio: str
    extra_facts: ExtraFacts = Field(default_factory=ExtraFacts)
    completeness: int = 0
    avatar_version: Optional[str] = None  # Changes with every new picture; None: no picture
    achievements: List[AchievementOut] = []
    updated_at: datetime


# -------- Documents --------
class TranscriptCourse(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=200)
    score: str = Field(min_length=1, max_length=30)
    credits: Optional[float] = Field(default=None, ge=0, le=50, allow_inf_nan=False)


class TranscriptFields(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    full_name: str = Field(min_length=1, max_length=150)
    university: str = Field(min_length=1, max_length=255)
    gpa: float = Field(ge=0, le=100, allow_inf_nan=False)
    gpa_scale: Literal[4, 10, 100]
    courses: List[TranscriptCourse] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def validate_gpa(self):
        if self.gpa > self.gpa_scale:
            raise ValueError("GPA không được lớn hơn thang điểm")
        return self


class TranscriptConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    run_id: UUID
    fields: TranscriptFields
    acknowledged: Literal[True]


class CertificateFields(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    full_name: str = Field(min_length=1, max_length=150)
    certificate_type: Literal["IELTS", "TOEFL iBT", "GRE", "Khác"]
    issued_on: date
    overall: Optional[float] = Field(default=None, allow_inf_nan=False)
    sections: Dict[Literal["listening", "reading", "writing", "speaking", "verbal", "quantitative"], Optional[float]] = Field(default_factory=dict)
    title: str = Field(default="", max_length=300)
    organization: str = Field(default="", max_length=255)
    achievement_type: AchievementType = "award"

    @model_validator(mode="after")
    def validate_scores(self):
        if not date(1990, 1, 1) <= self.issued_on <= date.today():
            raise ValueError("Ngày thi hoặc ngày cấp không hợp lệ")
        if self.certificate_type == "Khác":
            if not self.title or not self.organization:
                raise ValueError("Cần tên giải thưởng hoặc chứng nhận và đơn vị cấp")
            self.overall, self.sections = None, {}
            return self
        self.title = self.organization = ""
        low, high, part_low, part_high, step, names = {
            "IELTS": (0, 9, 0, 9, 0.5, {"listening", "reading", "writing", "speaking"}),
            "TOEFL iBT": (0, 120, 0, 30, 1, {"listening", "reading", "writing", "speaking"}),
            "GRE": (260, 340, 130, 170, 1, {"verbal", "quantitative"})}[self.certificate_type]
        parts = {name: value for name, value in self.sections.items() if value is not None}
        if self.overall is None or not low <= self.overall <= high or self.overall % step:
            raise ValueError(f"Điểm tổng {self.certificate_type} phải từ {low} đến {high}")
        if set(parts) - names or any(not part_low <= value <= part_high or value % step for value in parts.values()):
            raise ValueError(f"Điểm từng phần {self.certificate_type} phải từ {part_low} đến {part_high}")
        self.sections = parts
        return self


class CertificateConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    run_id: UUID
    fields: CertificateFields
    acknowledged: Literal[True]


class DocumentApply(BaseModel):
    """Copy one part of a confirmed document to the profile."""
    model_config = ConfigDict(extra="forbid")
    part: Literal["university", "gpa", "score", "achievement"]


class DocumentUpdate(BaseModel):
    category: Optional[DocumentCategory] = None
    scan_status: Optional[DocumentScanStatus] = None
    confidence: Optional[int] = Field(default=None, ge=0, le=100)
    extracted_summary: Optional[str] = None
    extracted_quote: Optional[str] = None
    linked_scholarship_ids: Optional[List[UUID]] = None


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    profile_id: UUID
    name: str
    category: DocumentCategory
    size_bytes: int
    mime_type: str
    scan_status: DocumentScanStatus
    confidence: int
    extracted_summary: str
    extracted_quote: Optional[str] = None
    linked_scholarship_ids: List[UUID] = []
    ocr_result: dict = Field(default_factory=dict)
    uploaded_at: datetime


# -------- Scholarships --------
class TrackingUpdate(BaseModel):
    bookmarked: Optional[bool] = None
    stage: Optional[ApplicationStage] = None
    notes: Optional[str] = None


class ScholarshipNote(BaseModel):
    type: str
    text: str
    quote: str
    quote_vi: Optional[str] = None


class KeyDate(BaseModel):
    date: date
    title: str


class ScholarshipInfo(BaseModel):
    """Plain-language description typed by the admin; empty parts are hidden."""

    intro: str = ""
    not_covered: List[str] = []
    steps: List[str] = []
    terms: List[str] = []
    sources: List[str] = []


class ScholarshipOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    code: str
    name: str
    organization: str
    country: str
    region: str
    degree_levels: List[DegreeLevel]
    funding_type: FundingType
    funding_value: str
    stipend_monthly: Optional[str] = None
    deadline: date
    days_remaining: int = 0
    cycle: str
    fields: List[str]
    required_docs: List[DocumentCategory]
    summary: str
    official_url: Optional[str] = None
    acceptance_rate: Optional[str] = None
    median_gpa: Optional[float] = None
    median_ielts: Optional[float] = None
    agent_confidence: int
    benefits: List[str] = []
    remarks: List[str] = []
    info: ScholarshipInfo = ScholarshipInfo()
    notes: List[ScholarshipNote] = []
    key_dates: List[KeyDate] = []
    approved_at: Optional[datetime] = None  # When an admin approved the rules; None for demo data
    last_scanned_at: datetime
    bookmarked: bool = False
    stage: ApplicationStage = "not_started"
    overall_score: Optional[int] = None
    eligibility_status: Optional[EligibilityStatus] = None


class SubmissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    title: str
    source_url: Optional[str] = None
    status: Literal["queued", "processing", "awaiting_review", "needs_admin", "failed", "approved", "rejected", "published"]
    message: str
    scholarship_id: Optional[UUID] = None
    created_at: datetime


# -------- Assessments & Evidence Quotes --------
class EvaluatedCriterionOut(BaseModel):
    id: UUID
    criterion_key: str
    label: str
    category: str
    weight: int
    required_summary: str
    required_doc_category: Optional[DocumentCategory] = None
    agent_reasoning_met: str
    agent_reasoning_partial: str
    agent_reasoning_missing: str
    quote_text: str
    quote_translation: Optional[str] = None
    quote_source: str
    quote_section: str
    action_if_not_met: str
    status: CriterionStatus
    score: int
    weighted_points: float
    student_value: str
    reasoning: str
    matched_doc_name: Optional[str] = None
    can_answer: bool = False
    answer: Optional[bool] = None
    # Set when the rule is one option of an OR group: options with the same number must all hold, one option is enough.
    alternative_group: Optional[str] = None
    alternative_option: Optional[int] = None
    alternative_options: int = 0
    alternative_status: Optional[CriterionStatus] = None
    not_needed: bool = False  # Another option of the same OR group is already met.


class AnswerUpdate(BaseModel):
    """true: meets the condition, false: does not, null: remove the answer."""
    model_config = ConfigDict(extra="forbid")
    satisfied: Optional[StrictBool]


class AssessmentOut(BaseModel):
    scholarship_id: UUID
    scholarship_code: str
    scholarship_name: str
    overall_score: int
    status: EligibilityStatus
    verdict_label: str
    met_count: int
    partial_count: int
    missing_count: int
    missing_docs: List[str]
    verified_docs_count: int
    agent_confidence: int
    evaluated_at: datetime
    evaluated_criteria: List[EvaluatedCriterionOut]
    top_action_items: List[str]


# -------- Milestones (Deadline Tracker) --------
class MilestoneCreate(BaseModel):
    scholarship_id: UUID
    title: str = Field(..., min_length=1, max_length=300)
    due_date: date
    priority: MilestonePriority = "medium"
    owner_note: str = ""


class MilestoneUpdate(BaseModel):
    title: Optional[str] = None
    due_date: Optional[date] = None
    priority: Optional[MilestonePriority] = None
    completed: Optional[bool] = None
    owner_note: Optional[str] = None


class MilestoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    profile_id: UUID
    scholarship_id: UUID
    title: str
    due_date: date
    priority: MilestonePriority
    completed: bool
    owner_note: str
    updated_at: datetime


# -------- Dashboard --------
class DashboardSummaryOut(BaseModel):
    total_scholarships: int
    full_funding_count: int
    eligible_count: int
    partial_count: int
    ineligible_count: int
    average_match_score: int
    verified_docs_count: int
    total_docs_count: int
    nearest_deadline_days: Optional[int] = None
    nearest_scholarship_code: Optional[str] = None
    top_match_scholarship_id: Optional[UUID] = None
    top_match_name: Optional[str] = None
    top_match_score: Optional[int] = None
