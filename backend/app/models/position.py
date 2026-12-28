import uuid
from sqlalchemy import CheckConstraint, Column, Date, ForeignKey, Index, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base


class Position(Base):
    __tablename__ = "positions"
    __table_args__ = (
        Index("ix_positions_status", "status"),
        Index("ix_positions_proposed_by_student_id", "proposed_by_student_id"),
        CheckConstraint("capacity IS NULL OR capacity >= 1", name="ck_positions_capacity"),
    )

    position_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    company_id = Column(
        UUID(as_uuid=True),
        ForeignKey("companies.company_id"),
        nullable=True,
        index=True,
    )

    position_name = Column(
        String(100),
        nullable=False
    )

    description = Column(String)

    requirements = Column(JSONB)
    salary = Column(Numeric(10, 2))
    project_topic = Column(String)
    capacity = Column(Integer)
    start_date = Column(Date)
    end_date = Column(Date)
    status = Column(String(20), default="open")

    application_deadline = Column(Date)

    job_field_id = Column(
        UUID(as_uuid=True),
        ForeignKey("job_fields.job_field_id", name="positions_job_field_id_fkey", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    required_skills = Column(Text)

    # Set for a position created from a student's company proposal: only that
    # student may see or apply to it.
    proposed_by_student_id = Column(
        Integer,
        ForeignKey(
            "students.id",
            name="positions_proposed_by_student_id_fkey",
            ondelete="RESTRICT",
        ),
        nullable=True,
    )

    company = relationship("Company", back_populates="positions")
