"""Exam rooms, rounds, sessions, committees, slots and exam files (R2, R8, module 8a).

Rows of a session that was published are never deleted: removing a member or
cancelling keeps them, with the reason. Cross-table rules (a slot inside its
session, one person in one place) live in ``exam_service``.
"""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID, ExcludeConstraint
from sqlalchemy.orm import relationship

from app.database import Base


def _id_column():
    return Column(UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()"))


def _stamp():
    return Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class Room(Base):
    __tablename__ = "rooms"
    __table_args__ = (
        CheckConstraint("capacity > 0", name="ck_rooms_capacity"),
        CheckConstraint("is_online OR capacity IS NOT NULL", name="ck_rooms_capacity_given"),
        CheckConstraint("NOT is_online OR meeting_url IS NOT NULL", name="ck_rooms_online_link"),
    )

    room_id = _id_column()
    room_code = Column(String(50), nullable=False)
    building = Column(String(255))
    capacity = Column(Integer)
    equipment = Column(Text)
    is_online = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    meeting_url = Column(String(500))
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at = _stamp()
    updated_at = _stamp()


Index("uq_rooms_room_code", func.lower(Room.room_code), unique=True)


class ExaminationRound(Base):
    """A round of one year's exam; the highest order is the final round."""

    __tablename__ = "examination_rounds"
    __table_args__ = (
        CheckConstraint("round_order > 0", name="ck_examination_rounds_order"),
        UniqueConstraint("academic_year_id", "round_order", name="uq_examination_rounds_year_order"),
    )

    round_id = _id_column()
    academic_year_id = Column(
        UUID(as_uuid=True),
        ForeignKey("academic_years.year_id", name="examination_rounds_academic_year_id_fkey"),
        nullable=False,
    )
    name = Column(String(100), nullable=False)
    round_order = Column(Integer, nullable=False)
    created_at = _stamp()
    updated_at = _stamp()


class ExamSession(Base):
    """One room at one date and time, with its committee."""

    __tablename__ = "exam_sessions"
    __table_args__ = (
        CheckConstraint("end_time > start_time", name="ck_exam_sessions_time"),
        CheckConstraint("status IN ('draft', 'published', 'cancelled')", name="ck_exam_sessions_status"),
        CheckConstraint("status <> 'published' OR published_at IS NOT NULL", name="ck_exam_sessions_published"),
        CheckConstraint("status <> 'cancelled' OR cancel_reason IS NOT NULL", name="ck_exam_sessions_cancelled"),
        # What a slot points at, so that its round cannot disagree with its session's.
        UniqueConstraint("exam_session_id", "examination_round_id", name="uq_exam_sessions_id_round"),
        ExcludeConstraint(
            (Column("room_id"), "="),
            (text("tsrange(exam_date + start_time, exam_date + end_time)"), "&&"),
            where=text("status <> 'cancelled'"),
            using="gist",
            name="ex_exam_sessions_room_overlap",
        ).ddl_if(dialect="postgresql"),
        Index("ix_exam_sessions_examination_round_id", "examination_round_id"),
        Index("ix_exam_sessions_room_id", "room_id"),
        Index("ix_exam_sessions_exam_date", "exam_date"),
    )

    exam_session_id = _id_column()
    examination_round_id = Column(
        UUID(as_uuid=True),
        ForeignKey("examination_rounds.round_id", name="exam_sessions_examination_round_id_fkey"),
        nullable=False,
    )
    room_id = Column(
        UUID(as_uuid=True), ForeignKey("rooms.room_id", name="exam_sessions_room_id_fkey"), nullable=False
    )
    exam_date = Column(Date, nullable=False)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    status = Column(String(20), nullable=False, default="draft", server_default="draft")
    published_at = Column(DateTime(timezone=True))
    cancel_reason = Column(Text)
    created_at = _stamp()
    updated_at = _stamp()

    round = relationship("ExaminationRound")
    room = relationship("Room")
    members = relationship("ExamCommittee", order_by="ExamCommittee.assigned_at", back_populates="session",
                           cascade="all, delete-orphan")
    slots = relationship("ExamSlot", order_by="ExamSlot.start_time", back_populates="session",
                         cascade="all, delete-orphan")


class ExamCommittee(Base):
    """Who sits on a session. A removed member stays, so what they did stays theirs."""

    __tablename__ = "exam_committees"
    __table_args__ = (
        CheckConstraint("committee_role IN ('chair', 'member')", name="ck_exam_committees_role"),
        CheckConstraint(
            "(removed_at IS NULL AND removed_reason IS NULL) OR "
            "(removed_at IS NOT NULL AND removed_reason IS NOT NULL)",
            name="ck_exam_committees_removed",
        ),
        Index("uq_exam_committees_active_user", "exam_session_id", "user_id", unique=True,
              postgresql_where=text("removed_at IS NULL"), sqlite_where=text("removed_at IS NULL")),
        Index("uq_exam_committees_one_chair", "exam_session_id", unique=True,
              postgresql_where=text("removed_at IS NULL AND committee_role = 'chair'"),
              sqlite_where=text("removed_at IS NULL AND committee_role = 'chair'")),
        Index("ix_exam_committees_exam_session_id", "exam_session_id"),
        Index("ix_exam_committees_user_id", "user_id"),
        Index("ix_exam_committees_removed_by", "removed_by"),
    )

    committee_id = _id_column()
    exam_session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("exam_sessions.exam_session_id", name="exam_committees_exam_session_id_fkey",
                   ondelete="CASCADE"),
        nullable=False,
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("users.user_id", name="exam_committees_user_id_fkey"), nullable=False
    )
    committee_role = Column(String(10), nullable=False)
    assigned_at = _stamp()
    removed_at = Column(DateTime(timezone=True))
    removed_reason = Column(Text)
    removed_by = Column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", name="exam_committees_removed_by_fkey", ondelete="SET NULL"),
    )

    session = relationship("ExamSession", back_populates="members")


class ExamSlot(Base):
    """One student's time inside a session."""

    __tablename__ = "exam_slots"
    __table_args__ = (
        ForeignKeyConstraint(
            ["exam_session_id", "examination_round_id"],
            ["exam_sessions.exam_session_id", "exam_sessions.examination_round_id"],
            name="exam_slots_session_round_fkey",
            ondelete="CASCADE",
        ),
        CheckConstraint("end_time > start_time", name="ck_exam_slots_time"),
        CheckConstraint("status IN ('scheduled', 'cancelled')", name="ck_exam_slots_status"),
        CheckConstraint("status <> 'cancelled' OR cancel_reason IS NOT NULL", name="ck_exam_slots_cancelled"),
        # Times carry no date of their own; any fixed day makes them comparable ranges.
        ExcludeConstraint(
            (Column("exam_session_id"), "="),
            (text("tsrange(DATE '2000-01-01' + start_time, DATE '2000-01-01' + end_time)"), "&&"),
            where=text("status <> 'cancelled'"),
            using="gist",
            name="ex_exam_slots_overlap",
        ).ddl_if(dialect="postgresql"),
        # A student sits once per round; a cancelled time frees it.
        Index("uq_exam_slots_internship_round", "internship_id", "examination_round_id", unique=True,
              postgresql_where=text("status <> 'cancelled'"), sqlite_where=text("status <> 'cancelled'")),
        Index("ix_exam_slots_exam_session_id", "exam_session_id", "examination_round_id"),
        Index("ix_exam_slots_internship_id", "internship_id"),
    )

    slot_id = _id_column()
    exam_session_id = Column(UUID(as_uuid=True), nullable=False)
    examination_round_id = Column(UUID(as_uuid=True), nullable=False)
    internship_id = Column(
        UUID(as_uuid=True),
        ForeignKey("internships.internship_id", name="exam_slots_internship_id_fkey"),
        nullable=False,
    )
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    status = Column(String(20), nullable=False, default="scheduled", server_default="scheduled")
    cancel_reason = Column(Text)
    created_at = _stamp()
    updated_at = _stamp()

    session = relationship("ExamSession", back_populates="slots")
    internship = relationship("Internship")
    documents = relationship("ExamDocument", order_by="ExamDocument.uploaded_at", cascade="all, delete-orphan")


class ExamDocument(Base):
    """A file a student hands in for their slot, in the private bucket."""

    __tablename__ = "exam_documents"
    __table_args__ = (Index("ix_exam_documents_slot_id", "slot_id"),)

    document_id = _id_column()
    slot_id = Column(
        UUID(as_uuid=True),
        ForeignKey("exam_slots.slot_id", name="exam_documents_slot_id_fkey", ondelete="CASCADE"),
        nullable=False,
    )
    file_path = Column(String(500), nullable=False)
    file_name = Column(String(255), nullable=False)
    uploaded_at = _stamp()
