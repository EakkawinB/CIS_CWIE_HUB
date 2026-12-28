from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Index,
    Integer,
    SmallInteger,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.database import Base


class AcademicYear(Base):
    """Academic year used to scope student and mentor records.

    Staff, admin and advisor records are master data and are NOT scoped by
    this table. Only students and mentors keep one row per academic year.
    """

    __tablename__ = "academic_years"
    __table_args__ = (
        UniqueConstraint("year_be", name="uq_academic_years_year_be"),
        # At most one row may be the current academic year.
        Index(
            "uq_academic_years_one_current",
            "is_current",
            unique=True,
            postgresql_where=text("is_current"),
        ),
    )

    year_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    year_be = Column(Integer, nullable=False)
    year_ce = Column(Integer, nullable=False)
    semester = Column(SmallInteger, nullable=False, server_default="1")
    is_current = Column(Boolean, nullable=False, server_default=text("false"))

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

    students = relationship("Student", back_populates="academic_year")
    mentors = relationship("Mentor", back_populates="academic_year")
