"""One definition of a full position, shared by applying and the landing page."""

from sqlalchemy import func, or_

from app.models.internship import Internship


def occupies_a_place():
    """Filter for internships that still use one of a position's places."""
    return or_(Internship.status.is_(None), Internship.status != "closed")


def placed_count():
    return func.count(Internship.internship_id)
