"""Academic-year resolution helpers.

Student and mentor rows are year-scoped, so any lookup by a stable identity
(student code / user id / email) must prefer the row of the current academic
year. Staff, admin and advisor rows are master data and need no ordering.
"""

from sqlalchemy.orm import Query, Session

from app.models.academic_year import AcademicYear


def current_academic_year(db: Session) -> AcademicYear | None:
    """Return the academic year flagged as current, if one exists."""
    return (
        db.query(AcademicYear)
        .filter(AcademicYear.is_current.is_(True))
        .first()
    )


def order_by_current_academic_year(query: Query, model) -> Query:
    """Order ``query`` so the current year comes first, then newest year.

    ``model`` must have an ``academic_year_id`` column (Student, Mentor).
    """
    return (
        query.outerjoin(
            AcademicYear,
            model.academic_year_id == AcademicYear.year_id,
        )
        .order_by(
            AcademicYear.is_current.desc().nullslast(),
            AcademicYear.year_be.desc().nullslast(),
        )
    )
