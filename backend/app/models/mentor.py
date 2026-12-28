import uuid
from sqlalchemy import Column, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Mentor(Base):
    __tablename__ = "mentors"
    # Mentor records are year-scoped: one row per academic year, same as
    # students. Staff / admin / advisor are master data and are not scoped.
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "academic_year_id",
            name="uq_mentors_user_id_academic_year",
        ),
    )

    mentor_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id"),
        nullable=False
    )

    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "academic_years.year_id",
            name="mentors_academic_year_id_fkey",
            ondelete="RESTRICT",
        ),
        nullable=False,
        index=True,
    )

    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)

    phone = Column(String(50))
    job_title = Column(String(150))

    # External company this mentor supervises. Nullable because existing
    # mentors were created before the company link existed; a mentor without
    # a company simply has no scoped students/API data until staff assigns it.
    company_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "companies.company_id",
            name="mentors_company_id_fkey",
            ondelete="SET NULL",
        ),
        nullable=True,
        index=True,
    )

    created_at = Column(DateTime(timezone=True))
    updated_at = Column(DateTime(timezone=True))

    user = relationship(
        "User",
        backref="mentor"
    )

    company = relationship("Company")

    academic_year = relationship("AcademicYear", back_populates="mentors")
