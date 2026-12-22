from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models import (
    Assessment,
    AssessmentCriterionResult,
    Document,
    Scholarship,
    StudentAnswer,
    StudentProfile,
)
from app.schemas import AssessmentOut, EvaluatedCriterionOut
from app.services.rules import evaluate_rule_set


def compute_profile_completeness(profile: StudentProfile) -> int:
    checks = [
        bool(profile.full_name and profile.full_name.strip()),
        bool(profile.email and profile.email.strip()),
        bool(profile.university and profile.university.strip()),
        bool(profile.major and profile.major.strip()),
        float(profile.gpa or 0) > 0,
        float(profile.ielts or 0) > 0,
        float(profile.work_experience_years or 0) > 0,
        len(profile.target_fields or []) > 0,
        len(profile.preferred_countries or []) > 0,
        len((profile.bio or "").strip()) > 20,
        len(profile.achievements or []) >= 2,
        bool(profile.gre and profile.gre > 0),
    ]
    return round((sum(checks) / len(checks)) * 100)


def evaluate_and_persist(
    db: Session,
    profile: StudentProfile,
    scholarship: Scholarship,
    documents: List[Document],
) -> AssessmentOut:
    gpa_scale = float(profile.gpa_scale or 4.0)
    raw_gpa = float(profile.gpa or 0.0)
    normalized_gpa = raw_gpa if gpa_scale == 4.0 else (raw_gpa / gpa_scale) * 4.0
    ielts = float(profile.ielts or 0.0)
    work_exp = float(profile.work_experience_years or 0.0)
    median_gpa = float(scholarship.median_gpa or 3.5)
    median_ielts = float(scholarship.median_ielts or 7.0)

    linked_docs: List[Document] = [
        d for d in documents if any(lnk.scholarship_id == scholarship.id for lnk in d.scholarship_links)
    ]

    criteria = sorted(scholarship.criteria, key=lambda c: c.sort_order)
    total_weight = sum(c.weight for c in criteria) or 100

    # Approved rules decide by their AND/OR tree; the weighted score below is only for hand-made criteria.
    judged = None
    if scholarship.rule_set:
        rows = db.query(StudentAnswer.rule_hash, StudentAnswer.satisfied).filter(
            StudentAnswer.profile_id == profile.id, StudentAnswer.scholarship_id == scholarship.id)
        judged = evaluate_rule_set(scholarship.rule_set, profile, scholarship, answers=dict(row._tuple() for row in rows))

    translations = {rule["key"]: rule.get("quote_vi") for rule in (scholarship.rule_set or {}).get("rules", [])}
    eval_items: List[EvaluatedCriterionOut] = []
    matched_doc_ids: Dict[UUID, Optional[UUID]] = {}

    for c in criteria:
        status = "met"
        score = 100
        student_value = ""
        matched_doc: Optional[Document] = None

        if judged:
            item = judged["items"][c.criterion_key]
            status, student_value = item["status"], item["student_value"]
            score = {"met": 100, "partial": 50, "missing": 0}[status]

        elif c.category == "gpa":
            min_gpa = float(c.min_gpa or 3.0)
            student_value = f"{raw_gpa:.2f} / {gpa_scale:.1f}"
            if normalized_gpa >= min_gpa:
                status = "met"
                score = 100 if normalized_gpa >= median_gpa else 88
            elif normalized_gpa >= min_gpa - 0.25:
                status = "partial"
                score = 62
            else:
                status = "missing"
                score = 30

        elif c.category == "language":
            min_ielts = float(c.min_ielts or 6.5)
            student_value = f"IELTS {ielts:.1f}" if ielts > 0 else "Chưa cập nhật"
            if ielts >= min_ielts:
                status = "met"
                score = 100 if ielts >= median_ielts else 90
            elif ielts >= min_ielts - 0.5:
                status = "partial"
                score = 60
            else:
                status = "missing"
                score = 25

        elif c.category == "experience":
            min_exp = float(c.min_experience_years or 1.0)
            student_value = f"{work_exp:.1f} năm KN · {profile.research_months} tháng lab"
            if work_exp >= min_exp:
                status = "met"
                score = 100
            elif work_exp >= min_exp - 0.4:
                status = "partial"
                score = 65
            else:
                status = "missing"
                score = 28

        elif c.category == "degree":
            allowed = c.allowed_degrees or ["Thạc sĩ", "Tiến sĩ"]
            student_value = f"{profile.target_degree} ({profile.nationality})"
            if profile.target_degree in allowed:
                status = "met"
                score = 100
            else:
                status = "missing"
                score = 0

        elif c.category == "document":
            needed_cat = c.required_doc_category
            matched_linked = next((d for d in linked_docs if d.category == needed_cat), None)
            matched_any = next((d for d in documents if d.category == needed_cat), None)
            if matched_linked:
                matched_doc = matched_linked
                if matched_linked.scan_status == "verified":
                    status = "met"
                    score = 100
                    student_value = f"Đã xác minh ({matched_linked.confidence}%)"
                else:
                    status = "partial"
                    score = 68
                    student_value = "Đang quét OCR" if matched_linked.scan_status == "scanning" else "Cần kiểm tra"
            elif matched_any:
                matched_doc = matched_any
                status = "partial"
                score = 52
                student_value = "Có tệp nhưng chưa liên kết"
            else:
                status = "missing"
                score = 10
                student_value = "Chưa tải lên"

        reasoning = (
            c.agent_reasoning_met
            if status == "met"
            else c.agent_reasoning_partial
            if status == "partial"
            else c.agent_reasoning_missing
        )
        if judged:
            reasoning = judged["items"][c.criterion_key]["reasoning"]
        weighted_points = round((score * c.weight) / total_weight, 1)
        matched_doc_ids[c.id] = matched_doc.id if matched_doc else None

        eval_items.append(
            EvaluatedCriterionOut(
                id=c.id,
                criterion_key=c.criterion_key,
                label=c.label,
                category=c.category,
                weight=c.weight,
                required_summary=c.required_summary,
                required_doc_category=c.required_doc_category,
                agent_reasoning_met=c.agent_reasoning_met,
                agent_reasoning_partial=c.agent_reasoning_partial,
                agent_reasoning_missing=c.agent_reasoning_missing,
                quote_text=c.quote_text,
                quote_translation=translations.get(c.criterion_key),
                quote_source=c.quote_source,
                quote_section=c.quote_section,
                action_if_not_met=c.action_if_not_met,
                status=status,
                score=score,
                weighted_points=weighted_points,
                student_value=student_value,
                reasoning=reasoning,
                matched_doc_name=matched_doc.name if matched_doc else None,
                can_answer=bool(judged) and judged["items"][c.criterion_key]["can_answer"],
                answer=judged["items"][c.criterion_key]["answer"] if judged else None,
                **({key: judged["items"][c.criterion_key][key] for key in
                    ("alternative_group", "alternative_option", "alternative_options", "alternative_status", "not_needed")} if judged else {}),
            )
        )

    overall_score = round(sum(item.weighted_points for item in eval_items)) if eval_items else 0
    met_count = sum(1 for item in eval_items if item.status == "met")
    partial_count = sum(1 for item in eval_items if item.status == "partial")
    missing_count = sum(1 for item in eval_items if item.status == "missing")

    if judged:
        overall_score, overall_status, verdict_label = judged["score"], judged["status"], judged["verdict"]
    elif not eval_items:
        # No criteria means "not known yet", not "refused".
        overall_status, verdict_label = "partial", "Chưa có dữ liệu tiêu chí"
    elif overall_score >= 85 and missing_count == 0:
        overall_status = "eligible"
        verdict_label = "Khuyến nghị nộp hồ sơ"
    elif overall_score < 65 or missing_count >= 2:
        overall_status = "ineligible"
        verdict_label = "Cần cải thiện điều kiện"
    else:
        overall_status = "partial"
        verdict_label = "Cần bổ sung minh chứng"

    linked_categories = {d.category for d in linked_docs}
    missing_docs = [cat for cat in (scholarship.required_docs or []) if cat not in linked_categories]
    verified_docs_count = sum(1 for d in linked_docs if d.scan_status == "verified")
    top_actions = [
        item.action_if_not_met
        for item in sorted(eval_items, key=lambda x: x.weight, reverse=True)
        if item.status != "met"
    ][:4]

    now = datetime.now(timezone.utc)

    # Upsert assessment snapshot in DB
    existing = (
        db.query(Assessment)
        .filter(Assessment.profile_id == profile.id, Assessment.scholarship_id == scholarship.id)
        .first()
    )
    if existing:
        existing.overall_score = overall_score
        existing.status = overall_status
        existing.verdict_label = verdict_label
        existing.met_count = met_count
        existing.partial_count = partial_count
        existing.missing_count = missing_count
        existing.verified_docs_count = verified_docs_count
        existing.agent_confidence = scholarship.agent_confidence
        existing.evaluated_at = now
        existing.criterion_results.clear()
        db.flush()
        assessment_row = existing
    else:
        assessment_row = Assessment(
            profile_id=profile.id,
            scholarship_id=scholarship.id,
            overall_score=overall_score,
            status=overall_status,
            verdict_label=verdict_label,
            met_count=met_count,
            partial_count=partial_count,
            missing_count=missing_count,
            verified_docs_count=verified_docs_count,
            agent_confidence=scholarship.agent_confidence,
            evaluated_at=now,
        )
        db.add(assessment_row)
        db.flush()

    for item in eval_items:
        db.add(
            AssessmentCriterionResult(
                assessment_id=assessment_row.id,
                criterion_id=item.id,
                matched_document_id=matched_doc_ids.get(item.id),
                status=item.status,
                score=item.score,
                weighted_points=Decimal(str(item.weighted_points)),
                student_value=item.student_value,
                reasoning=item.reasoning,
            )
        )
    db.commit()

    return AssessmentOut(
        scholarship_id=scholarship.id,
        scholarship_code=scholarship.code,
        scholarship_name=scholarship.name,
        overall_score=overall_score,
        status=overall_status,
        verdict_label=verdict_label,
        met_count=met_count,
        partial_count=partial_count,
        missing_count=missing_count,
        missing_docs=missing_docs,
        verified_docs_count=verified_docs_count,
        agent_confidence=scholarship.agent_confidence,
        evaluated_at=now,
        evaluated_criteria=eval_items,
        top_action_items=top_actions,
    )
