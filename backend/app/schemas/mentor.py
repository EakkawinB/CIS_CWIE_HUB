from datetime import date
from uuid import UUID
from typing import Optional

from pydantic import BaseModel, ConfigDict


class MentorProfileResponse(BaseModel):
    mentor_id: UUID
    user_id: UUID
    academic_year_id: Optional[UUID] = None

    first_name: str
    last_name: str

    phone: Optional[str] = None
    company_id: Optional[UUID] = None

    model_config = ConfigDict(from_attributes=True)


class MentorStudentResponse(BaseModel):
    student_id: int
    student_code: Optional[str] = None
    student_name: str
    email: str
    internship_id: UUID
    company_name: str
    position_name: str
    internship_status: str
    start_date: Optional[date] = None
    end_date: Optional[date] = None