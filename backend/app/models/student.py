from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.advisor_assignment import AdvisorStudentAssignment


class Student(Base):
    __tablename__ = "students"
    # Student records are year-scoped: one row per academic year. The same
    # person may therefore have several rows, one per academic_year_id.
    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "academic_year_id",
            name="uq_students_student_id_academic_year",
        ),
        UniqueConstraint(
            "user_id",
            "academic_year_id",
            name="uq_students_user_id_academic_year",
        ),
    )

    # NOTE: the physical primary key of public.students is the integer `id`.
    # `student_id` is the human readable student code (e.g. 6504062663117).
    id = Column(
        Integer,
        primary_key=True,
    )

    student_id = Column(String(20))

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id"),
        nullable=True,
    )

    email = Column(
        String(255),
        nullable=False,
        index=True,
    )

    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "academic_years.year_id",
            name="students_academic_year_id_fkey",
            ondelete="RESTRICT",
        ),
        nullable=False,
        index=True,
    )

    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)

    major = Column(String(100))
    year = Column(Integer)
    gpax = Column(Float)
    phone = Column(String(50))

    is_active = Column(
        Boolean,
        default=True,
    )

    company_id = Column(
        UUID(as_uuid=True),
        ForeignKey("companies.company_id"),
        nullable=True,
    )

    # English name for the EN interface (revision c7e2a91f4b35); NULL until the roster has it.
    first_name_en = Column(String(100), nullable=True)
    last_name_en = Column(String(100), nullable=True)
    # R3: derived from the latest row of student_registrations, written in the same transaction.
    eligibility_status = Column(
        String(20),
        nullable=False,
        default="not_registered",
        server_default="not_registered",
        index=True,
    )
    created_at = Column(DateTime(timezone=True))
    updated_at = Column(DateTime(timezone=True))

    user = relationship("User", backref="student")
    company = relationship("Company", back_populates="students")
    academic_year = relationship("AcademicYear", back_populates="students")

    advisor_assignments = relationship(
        "AdvisorStudentAssignment",
        back_populates="student",
        foreign_keys=[AdvisorStudentAssignment.student_id],
    )