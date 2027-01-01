"""grading scheme, grade thresholds, rubrics, evaluation window and scores

Revision ID: b1d4f7a9c3e6
Revises: a7c3e9d1f5b2
Create Date: 2027-01-01 00:00:00.000000

Module 8b (R1, R12). NOT run on CIS_CWIE Hub: that needs Night's own approval,
after a backup.

Only adds. The old ``evaluations`` table is left as it is. Each existing year
gets the R1 seed (weights 70/30, thresholds A 80 to D 50); the exam pass mark
and pass rule stay empty while questions 1 and 2 of the module 8 plan are
open. Downgrade stops once anything differs from that seed.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "b1d4f7a9c3e6"
down_revision: Union[str, Sequence[str], None] = "a7c3e9d1f5b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# R1 seed.
WEIGHTS = (70, 30)
THRESHOLDS = (("A", 80), ("B+", 75), ("B", 70), ("C+", 65), ("C", 60), ("D+", 55), ("D", 50))
SEED_ROWS = ", ".join(f"('{grade}', {minimum})" for grade, minimum in THRESHOLDS)

# (evaluation table, its key, who it belongs to, that table, that key, score table)
SCORED = (
    ("mentor_final_evaluations", "mentor_evaluation_id", "mentor_id", "mentors", "mentor_id",
     "mentor_evaluation_criterion_scores", "mentor_scores"),
    ("advisor_final_evaluations", "advisor_evaluation_id", "advisor_id", "advisors", "advisor_id",
     "advisor_evaluation_criterion_scores", "advisor_scores"),
    ("examination_committee_evaluations", "committee_evaluation_id", "committee_id", "exam_committees",
     "committee_id", "examination_committee_criterion_scores", "committee_scores"),
)
# In the order they are created.
TABLES = ("grading_schemes", "grade_thresholds", "evaluation_criteria") + tuple(
    table for row in SCORED for table in (row[0], row[5]))


def _refuse(condition: str, why: str) -> None:
    op.execute(
        f"DO $$ BEGIN IF EXISTS ({condition}) THEN "
        f"RAISE EXCEPTION 'b1d4f7a9c3e6 cannot be downgraded: {why}'; END IF; END $$"
    )


def _id(name: str) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"),
                     nullable=False)


def _uuid(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, postgresql.UUID(as_uuid=True), nullable=nullable)


def _stamp(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


def _table(name: str, *items) -> None:
    op.create_table(name, *items)
    # The API is the only way in; PostgREST gets nothing (no policy).
    op.execute(f"ALTER TABLE {name} ENABLE ROW LEVEL SECURITY")


def _evaluation_tables(table, key, owner, owner_table, owner_key, scores, short) -> None:
    # A mentor or advisor evaluates a placement; a committee member scores one slot.
    committee = owner == "committee_id"
    subject, subject_table = ("slot_id", "exam_slots") if committee else ("internship_id", "internships")
    prefix = "committee_evaluations" if committee else table
    unique = f"uq_{table}_one" if not committee else "uq_committee_evaluations_one"
    items = [
        _id(key),
        _uuid(subject),
        _uuid(owner),
        sa.Column("status", sa.String(10), server_default="draft", nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True)),
        sa.Column("reopened_at", sa.DateTime(timezone=True)),
        _stamp("created_at"),
        _stamp("updated_at"),
    ]
    if not committee:  # (Q40) committee members leave no comment
        items.append(sa.Column("comment", sa.Text()))
    _table(
        table,
        *items,
        sa.PrimaryKeyConstraint(key, name=f"{table}_pkey"),
        sa.ForeignKeyConstraint([subject], [f"{subject_table}.{subject}"], name=f"{prefix}_{subject}_fkey"),
        sa.ForeignKeyConstraint([owner], [f"{owner_table}.{owner_key}"], name=f"{prefix}_{owner}_fkey"),
        sa.CheckConstraint("status IN ('draft', 'submitted')", name=f"ck_{table}_status"),
        sa.CheckConstraint("status <> 'submitted' OR submitted_at IS NOT NULL", name=f"ck_{table}_submitted"),
        sa.UniqueConstraint(subject, owner, name=unique),
    )
    op.create_index(f"ix_{table}_{owner}", table, [owner])

    _table(
        scores,
        _id("id"),
        _uuid(key),
        _uuid("criterion_id"),
        sa.Column("score", sa.Numeric(8, 2), nullable=False),
        sa.PrimaryKeyConstraint("id", name=f"{scores}_pkey"),
        sa.ForeignKeyConstraint([key], [f"{table}.{key}"], name=f"{short}_evaluation_id_fkey", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["criterion_id"], ["evaluation_criteria.criterion_id"],
                                name=f"{short}_criterion_id_fkey"),
        sa.CheckConstraint("score >= 0", name=f"ck_{scores}_score"),
        sa.UniqueConstraint(key, "criterion_id", name=f"uq_{scores}_criterion"),
    )
    op.create_index(f"ix_{scores}_criterion_id", scores, ["criterion_id"])


def upgrade() -> None:
    _table(
        "grading_schemes",
        _id("grading_scheme_id"),
        _uuid("academic_year_id"),
        sa.Column("mentor_weight", sa.Numeric(5, 2), nullable=False),
        sa.Column("advisor_weight", sa.Numeric(5, 2), nullable=False),
        sa.Column("exam_pass_mark", sa.Numeric(5, 2)),
        sa.Column("exam_pass_rule", sa.String(20)),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.PrimaryKeyConstraint("grading_scheme_id", name="grading_schemes_pkey"),
        sa.ForeignKeyConstraint(["academic_year_id"], ["academic_years.year_id"],
                                name="grading_schemes_academic_year_id_fkey"),
        sa.UniqueConstraint("academic_year_id", name="uq_grading_schemes_academic_year"),
        sa.CheckConstraint("mentor_weight >= 0 AND advisor_weight >= 0 AND mentor_weight + advisor_weight = 100",
                           name="ck_grading_schemes_weights"),
        sa.CheckConstraint("exam_pass_mark BETWEEN 0 AND 100", name="ck_grading_schemes_pass_mark"),
        sa.CheckConstraint("exam_pass_rule IN ('each_round', 'average_of_rounds', 'final_round_only')",
                           name="ck_grading_schemes_pass_rule"),
    )

    _table(
        "grade_thresholds",
        _id("id"),
        _uuid("grading_scheme_id"),
        sa.Column("grade", sa.String(5), nullable=False),
        sa.Column("min_score", sa.Numeric(5, 2), nullable=False),
        sa.PrimaryKeyConstraint("id", name="grade_thresholds_pkey"),
        sa.ForeignKeyConstraint(["grading_scheme_id"], ["grading_schemes.grading_scheme_id"],
                                name="grade_thresholds_grading_scheme_id_fkey", ondelete="CASCADE"),
        sa.UniqueConstraint("grading_scheme_id", "grade", name="uq_grade_thresholds_scheme_grade"),
        sa.CheckConstraint("min_score BETWEEN 0 AND 100", name="ck_grade_thresholds_min_score"),
    )

    _table(
        "evaluation_criteria",
        _id("criterion_id"),
        _uuid("academic_year_id"),
        sa.Column("evaluation_type", sa.String(10), nullable=False),
        _uuid("examination_round_id", nullable=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("max_score", sa.Numeric(8, 2), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        _stamp("created_at"),
        _stamp("updated_at"),
        sa.PrimaryKeyConstraint("criterion_id", name="evaluation_criteria_pkey"),
        sa.ForeignKeyConstraint(["academic_year_id"], ["academic_years.year_id"],
                                name="evaluation_criteria_academic_year_id_fkey"),
        sa.ForeignKeyConstraint(["examination_round_id"], ["examination_rounds.round_id"],
                                name="evaluation_criteria_examination_round_id_fkey"),
        sa.CheckConstraint("evaluation_type IN ('mentor', 'advisor', 'committee')",
                           name="ck_evaluation_criteria_type"),
        sa.CheckConstraint("(evaluation_type = 'committee') = (examination_round_id IS NOT NULL)",
                           name="ck_evaluation_criteria_round"),
        sa.CheckConstraint("max_score > 0", name="ck_evaluation_criteria_max_score"),
    )
    op.create_index("uq_evaluation_criteria_year_name", "evaluation_criteria",
                    ["academic_year_id", "evaluation_type", sa.text("lower(name)")], unique=True,
                    postgresql_where=sa.text("examination_round_id IS NULL"))
    op.create_index("uq_evaluation_criteria_round_name", "evaluation_criteria",
                    ["examination_round_id", sa.text("lower(name)")], unique=True,
                    postgresql_where=sa.text("examination_round_id IS NOT NULL"))
    op.create_index("ix_evaluation_criteria_academic_year_id", "evaluation_criteria", ["academic_year_id"])
    op.create_index("ix_evaluation_criteria_examination_round_id", "evaluation_criteria", ["examination_round_id"])

    for row in SCORED:
        _evaluation_tables(*row)

    op.add_column("cwie_settings", sa.Column("evaluation_opens_at", sa.DateTime(timezone=True)))
    op.add_column("cwie_settings", sa.Column("evaluation_closes_at", sa.DateTime(timezone=True)))
    op.create_check_constraint("ck_cwie_settings_evaluation_window", "cwie_settings",
                               "evaluation_closes_at > evaluation_opens_at")

    op.execute(
        "INSERT INTO grading_schemes (academic_year_id, mentor_weight, advisor_weight) "
        f"SELECT year_id, {WEIGHTS[0]}, {WEIGHTS[1]} FROM academic_years"
    )
    op.execute(
        "INSERT INTO grade_thresholds (grading_scheme_id, grade, min_score) "
        "SELECT s.grading_scheme_id, seed.grade, seed.min_score FROM grading_schemes s "
        f"CROSS JOIN (VALUES {SEED_ROWS}) AS seed (grade, min_score)"
    )


def downgrade() -> None:
    for row in SCORED:
        _refuse(f"SELECT 1 FROM {row[0]}", f"{row[0]} holds rows")
    _refuse("SELECT 1 FROM evaluation_criteria", "evaluation_criteria holds rows")
    _refuse(
        f"SELECT 1 FROM grading_schemes WHERE mentor_weight <> {WEIGHTS[0]} OR advisor_weight <> {WEIGHTS[1]} "
        "OR exam_pass_mark IS NOT NULL OR exam_pass_rule IS NOT NULL",
        "a grading scheme was changed",
    )
    _refuse(f"SELECT 1 FROM grade_thresholds WHERE (grade, min_score) NOT IN (VALUES {SEED_ROWS})",
            "a grade threshold was changed")
    _refuse("SELECT 1 FROM cwie_settings "
            "WHERE evaluation_opens_at IS NOT NULL OR evaluation_closes_at IS NOT NULL",
            "the evaluation window is set")

    op.drop_constraint("ck_cwie_settings_evaluation_window", "cwie_settings", type_="check")
    op.drop_column("cwie_settings", "evaluation_closes_at")
    op.drop_column("cwie_settings", "evaluation_opens_at")
    # Dropping a table drops its indexes, constraints and row level security.
    for table in reversed(TABLES):
        op.drop_table(table)
