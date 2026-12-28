from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Examination(Base):
    """CWIE examination schedule and result for an internship."""

    __tablename__ = "examinations"
    __table_args__ = (
        CheckConstraint(
            "status IN ('scheduled', 'completed', 'cancelled')",
            name="ck_examinations_status",
        ),
        UniqueConstraint(
            "internship_id",
            name="uq_examinations_internship",
        ),
        Index("ix_examinations_student_id", "student_id"),
        Index("ix_examinations_exam_date", "exam_date"),
        Index("ix_examinations_status", "status"),
    )

    examination_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "internships.internship_id",
            name="examinations_internship_id_fkey",
        ),
        nullable=False,
    )
    student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            name="examinations_student_id_fkey",
        ),
        nullable=False,
    )
    exam_date = Column(DateTime(timezone=True), nullable=False)
    location = Column(String(255), nullable=True)
    examiners = Column(Text, nullable=True)
    result = Column(Text, nullable=True)
    grade = Column(String(10), nullable=True)
    status = Column(
        String(20),
        nullable=False,
        default="scheduled",
        server_default="scheduled",
    )
    created_by_staff_id = Column(
        UUID(as_uuid=True),
        ForeignKey(
            "staffs.staff_id",
            name="examinations_created_by_staff_id_fkey",
            ondelete="SET NULL",
        ),
        nullable=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    student = relationship("Student")
    internship = relationship("Internship")
    created_by_staff = relationship("Staff", foreign_keys=[created_by_staff_id])
