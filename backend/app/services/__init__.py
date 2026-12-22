"""Public Service Layer Facade cho ScholarLens.

Cả FastAPI routers (giao diện) lẫn batch/CLI pipeline đều đi qua lớp này:
    from app.services import evaluate_student, ingest_document
"""

from app.services.document_service import (
    delete_document,
    ingest_document,
    ingest_uploaded_file,
    list_documents,
    update_document,
)
from app.services.scoring import compute_profile_completeness, evaluate_and_persist
from app.services.student_service import (
    ResourceNotFoundError,
    evaluate_scholarship_for_student,
    evaluate_student,
    get_dashboard_summary,
    rescan_scholarship_for_student,
)

__all__ = [
    "ResourceNotFoundError",
    "compute_profile_completeness",
    "evaluate_and_persist",
    "evaluate_student",
    "evaluate_scholarship_for_student",
    "rescan_scholarship_for_student",
    "get_dashboard_summary",
    "list_documents",
    "ingest_document",
    "ingest_uploaded_file",
    "update_document",
    "delete_document",
]
