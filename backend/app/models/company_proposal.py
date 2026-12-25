import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, Date, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


def _fk(column: str, target: str, ondelete: str = "RESTRICT") -> ForeignKey:
    return ForeignKey(target, name=f"company_proposals_{column}_fkey", ondelete=ondelete)


class CompanyProposal(Base):
    """A company a student asks department staff to add (R12). One waits at a time (R32)."""

    __tablename__ = "company_proposals"
    __table_args__ = (
        CheckConstraint("status IN ('pending', 'approved', 'rejected', 'cancelled')", name="ck_company_proposals_status"),
        CheckConstraint("end_date >= start_date", name="ck_company_proposals_date_range"),
        CheckConstraint("status <> 'rejected' OR review_note IS NOT NULL", name="ck_company_proposals_reject_note"),
        CheckConstraint("status <> 'approved' OR position_id IS NOT NULL", name="ck_company_proposals_approved_position"),
    )

    proposal_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
                         server_default=text("gen_random_uuid()"))
    student_id = Column(Integer, _fk("student_id", "students.id"), nullable=False, index=True)
    academic_year_id = Column(UUID(as_uuid=True), _fk("academic_year_id", "academic_years.year_id"),
                              nullable=False, index=True)

    company_name = Column(String(200), nullable=False)
    address = Column(Text, nullable=False)
    province = Column(String(100), nullable=False)
    website = Column(String(300))
    position_name = Column(String(100), nullable=False)
    job_field_id = Column(UUID(as_uuid=True), _fk("job_field_id", "job_fields.job_field_id"), index=True)
    job_description = Column(Text, nullable=False)
    contact_name = Column(String(200), nullable=False)
    contact_email = Column(String(255), nullable=False)
    contact_phone = Column(String(50), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    attachment_path = Column(String(500))

    status = Column(String(20), nullable=False, default="pending", server_default="pending", index=True)
    review_note = Column(Text)
    reviewed_by = Column(UUID(as_uuid=True), _fk("reviewed_by", "users.user_id", "SET NULL"), index=True)
    reviewed_at = Column(DateTime(timezone=True))
    # What approval created or linked.
    company_id = Column(UUID(as_uuid=True), _fk("company_id", "companies.company_id"), index=True)
    position_id = Column(UUID(as_uuid=True), _fk("position_id", "positions.position_id"), index=True)
    created_at = Column(DateTime(timezone=True), nullable=False,
                        default=lambda: datetime.now(timezone.utc), server_default=func.now())


Index(
    "uq_company_proposals_one_pending_per_student",
    CompanyProposal.student_id,
    unique=True,
    postgresql_where=text("status = 'pending'"),
    sqlite_where=text("status = 'pending'"),
)
