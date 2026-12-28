"""
Statistics router - the counts shown on the admin dashboard.
Admin only; the public landing page shows no statistics.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.core.academic_year import current_academic_year
from app.core.dependencies import require_permission
from app.core.rbac import PERM_ADMIN_DASHBOARD_ACCESS
from app.database import get_db
from app.models.student import Student
from app.models.advisor import Advisor
from app.models.company import Company
from app.models.document import Document
from app.models.user import User

router = APIRouter(
    prefix="/statistics",
    tags=["Statistics"]
)


class StatisticsResponse:
    """Response model for statistics endpoint"""
    def __init__(self, total_students: int, total_advisors: int, total_companies: int, completion_rate: float):
        self.total_students = total_students
        self.total_advisors = total_advisors
        self.total_companies = total_companies
        self.completion_rate = completion_rate


@router.get(
    "/overview",
    response_model=dict
)
def get_statistics_overview(
    db: Session = Depends(get_db),
    current_user=Depends(require_permission(PERM_ADMIN_DASHBOARD_ACCESS)),
):
    """
    Counts for the admin dashboard.
    Returns:
    - total_students: Count of active students
    - total_advisors: Count of active advisors
    - total_companies: Count of active companies
    - completion_rate: Percentage of students with submitted documents
    """
    
    # Students are year-scoped: only count the current academic year so the
    # same person is not counted once per year.
    active_year = current_academic_year(db)

    students_query = db.query(func.count(Student.student_id)).filter(
        Student.is_active == True
    )
    if active_year is not None:
        students_query = students_query.filter(
            Student.academic_year_id == active_year.year_id
        )
    total_students = students_query.scalar() or 0
    
    # Get total active advisors
    # NOTE: public.advisors has no is_active column; the account state
    # lives on public.users.is_active.
    total_advisors = db.query(func.count(Advisor.advisor_id)).join(
        User, Advisor.user_id == User.user_id
    ).filter(
        User.is_active == True
    ).scalar() or 0
    
    # Get total active companies
    total_companies = db.query(func.count(Company.company_id)).filter(
        Company.is_active == True
    ).scalar() or 0
    
    # Calculate completion rate: students with documents / total students
    documents_query = db.query(func.count(func.distinct(Document.student_id)))
    if active_year is not None:
        documents_query = documents_query.join(
            Student, Document.student_id == Student.id
        ).filter(Student.academic_year_id == active_year.year_id)
    students_with_documents = documents_query.scalar() or 0
    
    completion_rate = 0
    if total_students > 0:
        completion_rate = min(100, int((students_with_documents / total_students) * 100))
    
    return {
        "total_students": total_students,
        "total_advisors": total_advisors,
        "total_companies": total_companies,
        "completion_rate": completion_rate
    }
