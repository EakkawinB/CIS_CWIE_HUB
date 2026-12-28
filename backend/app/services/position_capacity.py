"""How many places of a position are used (R7). Counted on every check, never stored.

Confirmed places (internships) close a position to new applications, on the apply
and landing paths. Open offers also count toward the offer limit and the staff
"taken" figure.
"""

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.application import StudentApplication
from app.models.internship import Internship


def not_cancelled():
    """Filter for internships that happened or will: a cancelled one is history (R35)."""
    return Internship.status != "cancelled"


def occupies_a_place():
    """Filter for internships that still use one of a position's places."""
    return Internship.status.not_in(("closed", "cancelled"))


def placed_count():
    return func.count(Internship.internship_id)


def places_taken(db: Session, position_ids: list) -> dict:
    """Open offers plus internships, per position."""
    offered = (
        db.query(StudentApplication.position_id, func.count())
        .filter(StudentApplication.status == "placement_offered", StudentApplication.position_id.in_(position_ids))
        .group_by(StudentApplication.position_id)
    )
    placed = (
        db.query(Internship.position_id, placed_count())
        .filter(occupies_a_place(), Internship.position_id.in_(position_ids))
        .group_by(Internship.position_id)
    )
    taken: dict = {}
    for position_id, count in [*offered.all(), *placed.all()]:
        taken[position_id] = taken.get(position_id, 0) + count
    return taken
