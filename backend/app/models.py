import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    CHAR,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# Enum definitions matching database/schema.sql
DegreeLevelEnum = SAEnum("Cử nhân", "Thạc sĩ", "Tiến sĩ", name="degree_level", create_type=False)
FundingTypeEnum = SAEnum("Toàn phần", "Bán phần", name="funding_type", create_type=False)
FundingPrefEnum = SAEnum("Toàn phần", "Bán phần", "Tất cả", name="funding_pref", create_type=False)
EligibilityStatusEnum = SAEnum("eligible", "partial", "ineligible", name="eligibility_status", create_type=False)
CriterionCategoryEnum = SAEnum("gpa", "language", "experience", "degree", "document", "other", name="criterion_category", create_type=False)
CriterionStatusEnum = SAEnum("met", "partial", "missing", name="criterion_status", create_type=False)
DocumentCategoryEnum = SAEnum(
    "Bảng điểm",
    "Chứng chỉ",
    "CV / Resume",
    "SOP / Essay",
    "Thư giới thiệu",
    "Khác",
    name="document_category",
    create_type=False,
)
DocumentScanStatusEnum = SAEnum("verified", "scanning", "needs_review", name="document_scan_status", create_type=False)
ApplicationStageEnum = SAEnum("not_started", "preparing", "reviewing", "submitted", name="application_stage", create_type=False)
AchievementTypeEnum = SAEnum("publication", "award", "leadership", name="achievement_type", create_type=False)
MilestonePriorityEnum = SAEnum("high", "medium", "low", name="milestone_priority", create_type=False)


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    nationality: Mapped[str] = mapped_column(String(100), default="Việt Nam")
    university: Mapped[str] = mapped_column(String(255), nullable=False)
    major: Mapped[str] = mapped_column(String(255), nullable=False)
    graduation_year: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    target_degree: Mapped[str] = mapped_column(DegreeLevelEnum, default="Thạc sĩ")
    birth_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    gpa: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    gpa_scale: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("4.00"))
    ielts: Mapped[Optional[Decimal]] = mapped_column(Numeric(2, 1), nullable=True)
    toefl: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    gre: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    work_experience_years: Mapped[Decimal] = mapped_column(Numeric(4, 1), default=Decimal("0.0"))
    research_months: Mapped[int] = mapped_column(SmallInteger, default=0)
    funding_preference: Mapped[str] = mapped_column(FundingPrefEnum, default="Toàn phần")
    target_fields: Mapped[List[str]] = mapped_column(ARRAY(Text), default=list)
    preferred_countries: Mapped[List[str]] = mapped_column(ARRAY(Text), default=list)
    research_keywords: Mapped[List[str]] = mapped_column(ARRAY(Text), default=list)
    bio: Mapped[str] = mapped_column(Text, default="")
    avatar_path: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    extra_facts: Mapped[Dict[str, Any]] = mapped_column(JSONB, default=dict, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    achievements: Mapped[List["AcademicAchievement"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    documents: Mapped[List["Document"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )
    milestones: Mapped[List["Milestone"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )


class UserAccount(Base):
    __tablename__ = "user_accounts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    password_hash: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    google_id: Mapped[Optional[str]] = mapped_column(String(255), unique=True, nullable=True)
    facebook_id: Mapped[Optional[str]] = mapped_column(String(255), unique=True, nullable=True)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AdminAction(Base):
    """Who did what on the admin page."""

    __tablename__ = "admin_actions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    account_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("user_accounts.id", ondelete="SET NULL"), nullable=True)
    account_email: Mapped[str] = mapped_column(String(255), nullable=False)
    draft_id: Mapped[str] = mapped_column(String(80), nullable=False)
    action: Mapped[str] = mapped_column(String(30), nullable=False)
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class UserSession(Base):
    __tablename__ = "user_sessions"

    token_hash: Mapped[str] = mapped_column(CHAR(64), primary_key=True)
    account_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_accounts.id", ondelete="CASCADE"), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AcademicAchievement(Base):
    __tablename__ = "academic_achievements"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(AchievementTypeEnum, nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    organization: Mapped[str] = mapped_column(String(255), nullable=False)
    year: Mapped[str] = mapped_column(String(20), nullable=False)
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    profile: Mapped["StudentProfile"] = relationship(back_populates="achievements")


class Scholarship(Base):
    __tablename__ = "scholarships"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    organization: Mapped[str] = mapped_column(String(255), nullable=False)
    country: Mapped[str] = mapped_column(String(100), nullable=False)
    region: Mapped[str] = mapped_column(String(100), nullable=False)
    degree_levels: Mapped[List[str]] = mapped_column(ARRAY(DegreeLevelEnum), default=list)
    funding_type: Mapped[str] = mapped_column(FundingTypeEnum, nullable=False)
    funding_value: Mapped[str] = mapped_column(String(100), nullable=False)
    stipend_monthly: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    deadline: Mapped[date] = mapped_column(Date, nullable=False)
    cycle: Mapped[str] = mapped_column(String(30), nullable=False)
    fields: Mapped[List[str]] = mapped_column(ARRAY(Text), default=list)
    required_docs: Mapped[List[str]] = mapped_column(ARRAY(DocumentCategoryEnum), default=list)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    official_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    acceptance_rate: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    median_gpa: Mapped[Optional[Decimal]] = mapped_column(Numeric(3, 2), nullable=True)
    median_ielts: Mapped[Optional[Decimal]] = mapped_column(Numeric(2, 1), nullable=True)
    agent_confidence: Mapped[int] = mapped_column(SmallInteger, default=90)
    # AND/OR rules approved by an admin. None: use the weighted criteria below.
    rule_set: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSONB(none_as_null=True), nullable=True)
    last_scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    criteria: Mapped[List["ScholarshipCriterion"]] = relationship(
        back_populates="scholarship",
        cascade="all, delete-orphan",
        order_by="ScholarshipCriterion.sort_order",
    )


class ScholarshipCriterion(Base):
    __tablename__ = "scholarship_criteria"
    __table_args__ = (UniqueConstraint("scholarship_id", "criterion_key"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    scholarship_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarships.id", ondelete="CASCADE"), nullable=False
    )
    criterion_key: Mapped[str] = mapped_column(String(64), nullable=False)
    label: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(CriterionCategoryEnum, nullable=False)
    weight: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    required_summary: Mapped[str] = mapped_column(Text, nullable=False)
    required_doc_category: Mapped[Optional[str]] = mapped_column(DocumentCategoryEnum, nullable=True)
    min_gpa: Mapped[Optional[Decimal]] = mapped_column(Numeric(3, 2), nullable=True)
    min_ielts: Mapped[Optional[Decimal]] = mapped_column(Numeric(2, 1), nullable=True)
    min_experience_years: Mapped[Optional[Decimal]] = mapped_column(Numeric(4, 1), nullable=True)
    allowed_degrees: Mapped[Optional[List[str]]] = mapped_column(ARRAY(DegreeLevelEnum), nullable=True)
    quote_text: Mapped[str] = mapped_column(Text, nullable=False)
    quote_source: Mapped[str] = mapped_column(String(255), nullable=False)
    quote_section: Mapped[str] = mapped_column(String(255), nullable=False)
    agent_reasoning_met: Mapped[str] = mapped_column(Text, nullable=False)
    agent_reasoning_partial: Mapped[str] = mapped_column(Text, nullable=False)
    agent_reasoning_missing: Mapped[str] = mapped_column(Text, nullable=False)
    action_if_not_met: Mapped[str] = mapped_column(Text, nullable=False)
    sort_order: Mapped[int] = mapped_column(SmallInteger, default=0)

    scholarship: Mapped["Scholarship"] = relationship(back_populates="criteria")


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(DocumentCategoryEnum, nullable=False)
    storage_path: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(150), nullable=False)
    scan_status: Mapped[str] = mapped_column(DocumentScanStatusEnum, default="scanning")
    confidence: Mapped[int] = mapped_column(SmallInteger, default=0)
    extracted_summary: Mapped[str] = mapped_column(Text, default="")
    extracted_quote: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ocr_result: Mapped[Dict[str, Any]] = mapped_column(JSONB, default=dict, server_default="{}")
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    profile: Mapped["StudentProfile"] = relationship(back_populates="documents")
    scholarship_links: Mapped[List["DocumentScholarshipLink"]] = relationship(
        back_populates="document", cascade="all, delete-orphan"
    )


class DocumentScholarshipLink(Base):
    __tablename__ = "document_scholarship_links"

    document_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True
    )
    scholarship_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarships.id", ondelete="CASCADE"), primary_key=True
    )
    linked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    document: Mapped["Document"] = relationship(back_populates="scholarship_links")


class StudentScholarshipTracking(Base):
    __tablename__ = "student_scholarship_tracking"

    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), primary_key=True
    )
    scholarship_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarships.id", ondelete="CASCADE"), primary_key=True
    )
    bookmarked: Mapped[bool] = mapped_column(Boolean, default=False)
    stage: Mapped[str] = mapped_column(ApplicationStageEnum, default="not_started")
    notes: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class StudentAnswer(Base):
    """What the student says about a condition the profile cannot settle."""

    __tablename__ = "student_answers"

    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), primary_key=True
    )
    scholarship_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarships.id", ondelete="CASCADE"), primary_key=True
    )
    rule_hash: Mapped[str] = mapped_column(CHAR(32), primary_key=True)
    satisfied: Mapped[bool] = mapped_column(Boolean, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Milestone(Base):
    __tablename__ = "milestones"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    scholarship_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarships.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    priority: Mapped[str] = mapped_column(MilestonePriorityEnum, default="medium")
    completed: Mapped[bool] = mapped_column(Boolean, default=False)
    owner_note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    profile: Mapped["StudentProfile"] = relationship(back_populates="milestones")


class Assessment(Base):
    __tablename__ = "assessments"
    __table_args__ = (UniqueConstraint("profile_id", "scholarship_id"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    scholarship_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarships.id", ondelete="CASCADE"), nullable=False
    )
    overall_score: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    status: Mapped[str] = mapped_column(EligibilityStatusEnum, nullable=False)
    verdict_label: Mapped[str] = mapped_column(String(120), nullable=False)
    met_count: Mapped[int] = mapped_column(SmallInteger, default=0)
    partial_count: Mapped[int] = mapped_column(SmallInteger, default=0)
    missing_count: Mapped[int] = mapped_column(SmallInteger, default=0)
    verified_docs_count: Mapped[int] = mapped_column(SmallInteger, default=0)
    agent_confidence: Mapped[int] = mapped_column(SmallInteger, default=90)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    criterion_results: Mapped[List["AssessmentCriterionResult"]] = relationship(
        back_populates="assessment", cascade="all, delete-orphan"
    )


class AssessmentCriterionResult(Base):
    __tablename__ = "assessment_criteria_results"
    __table_args__ = (UniqueConstraint("assessment_id", "criterion_id"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assessment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("assessments.id", ondelete="CASCADE"), nullable=False
    )
    criterion_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarship_criteria.id", ondelete="CASCADE"), nullable=False
    )
    matched_document_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("documents.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(CriterionStatusEnum, nullable=False)
    score: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    weighted_points: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0.00"))
    student_value: Mapped[str] = mapped_column(String(255), default="")
    reasoning: Mapped[str] = mapped_column(Text, nullable=False)

    assessment: Mapped["Assessment"] = relationship(back_populates="criterion_results")


class ScholarshipSubmission(Base):
    """A scholarship suggested by a student. The extracted rules stay in the draft until an admin approves them."""

    __tablename__ = "scholarship_submissions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("student_profiles.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    source_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    storage_path: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source_key: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    draft_id: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="queued")
    message: Mapped[str] = mapped_column(Text, default="")
    scholarship_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("scholarships.id", ondelete="SET NULL"), nullable=True
    )
    added_by_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
