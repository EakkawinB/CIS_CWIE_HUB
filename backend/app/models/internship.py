import uuid
from sqlalchemy import CheckConstraint, Column, Date, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Internship(Base):
    __tablename__ = "internships"
    __table_args__ = (
        CheckConstraint("status IN ('placed', 'closed', 'cancelled')", name="ck_internships_status"),
        CheckConstraint(
            "(status = 'placed' AND closed_at IS NULL AND closed_by_staff_id IS NULL) OR "
            "(status IN ('closed', 'cancelled') AND closed_at IS NOT NULL AND closed_by_staff_id IS NOT NULL)",
            name="ck_internships_closure_metadata",
        ),
        CheckConstraint("status <> 'cancelled' OR cancel_reason IS NOT NULL", name="ck_internships_cancel_reason"),
        CheckConstraint(
            "start_date IS NULL OR end_date IS NULL OR end_date >= start_date", name="ck_internships_date_range"
        ),
        # One placement per student row (one per academic year); a cancelled one does not count.
        Index(
            "uq_internships_one_active_per_student", "student_id", unique=True,
            postgresql_where=text("status <> 'cancelled'"), sqlite_where=text("status <> 'cancelled'"),
        ),
        Index("ix_internships_student_id", "student_id"),
        Index("ix_internships_position_id", "position_id"),
    )

    internship_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    application_id = Column(
        UUID(as_uuid=True),
        ForeignKey("student_applications.application_id"),
        nullable=False,
        unique=True,
    )

    student_id = Column(
        Integer,
        ForeignKey("students.id"),
        nullable=False
    )

    position_id = Column(
        UUID(as_uuid=True),
        ForeignKey("positions.position_id"),
        nullable=False,
    )

    status = Column(
        String(50),
        nullable=False,
        default="placed"
    )

    start_date = Column(Date)

    end_date = Column(Date)

    placed_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    closed_at = Column(DateTime(timezone=True))

    closed_by_staff_id = Column(
        UUID(as_uuid=True),
        ForeignKey("staffs.staff_id"),
        nullable=True,
    )

    # Why staff cancelled it before it started (R35).
    cancel_reason = Column(Text)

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

    student = relationship(
        "Student",
        backref="internships"
    )

    position = relationship(
        "Position",
        foreign_keys=[position_id],
    )

    application = relationship(
        "StudentApplication",
        back_populates="internship",
        uselist=False,
    )
