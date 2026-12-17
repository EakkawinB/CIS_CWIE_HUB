"""pin the search_path of fn_user_roles_exclusive

Revision ID: e1f4b8c26a97
Revises: c7e2a91f4b35
Create Date: 2026-12-17 00:00:00.000000

The Supabase security advisor reports ``function_search_path_mutable`` for the
function behind the ``user_roles`` constraint trigger (revision d3f9a2b6c814).
Without a pinned ``search_path`` the unqualified ``user_roles`` inside it is
looked up through the caller's path. ``pg_temp`` is named last so a temporary
table cannot take its place. The function body and the trigger are unchanged.
"""
from typing import Sequence, Union

from alembic import op


revision: str = "e1f4b8c26a97"
down_revision: Union[str, Sequence[str], None] = "c7e2a91f4b35"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER FUNCTION public.fn_user_roles_exclusive() SET search_path = public, pg_temp")


def downgrade() -> None:
    op.execute("ALTER FUNCTION public.fn_user_roles_exclusive() RESET search_path")
