"""Read-only logical backup of the Supabase Postgres database.

``pg_dump`` is not installed on this development machine, so this script
produces an equivalent logical backup entirely from the client side:

* ``<prefix>_schema.sql.gz`` -- tables, columns, defaults, constraints,
  indexes and sequences rebuilt from ``pg_catalog``.
* ``<prefix>_data.sql.gz``   -- ``COPY ... FROM stdin`` blocks for every table,
  streamed with ``COPY ... TO STDOUT`` (no server-side files are read).
* ``<prefix>_manifest.txt``  -- row counts and per-table content checksums so
  the pre/post-migration state can be compared byte for byte.

The database URL is resolved with ``app.core.db_url.get_database_url`` so the
backup always targets exactly the same database Alembic will migrate.

Usage (run from ``backend/``)::

    python scripts/db_backup.py
    python scripts/db_backup.py --out-dir backups --prefix pre_upgrade

The output files are git-ignored (``*.sql.gz``).
"""

from __future__ import annotations

import argparse
import gzip
import io
import sys
from datetime import datetime, timezone
from pathlib import Path

import psycopg2

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.db_url import get_database_url  # noqa: E402

SCHEMA = "public"


def normalize_database_url(url: str) -> str:
    """Return a psycopg2-compatible Postgres URL.

    SQLAlchemy URLs can carry a driver suffix such as
    ``postgresql+psycopg://``; psycopg2 expects the plain
    ``postgresql://`` scheme. Credentials, host, database and query
    parameters are preserved unchanged.
    """
    scheme, separator, rest = url.partition("://")
    if not separator:
        return url
    base, plus, _driver = scheme.partition("+")
    if plus and base in {"postgres", "postgresql"}:
        return f"{base}://{rest}"
    return url


def connect():
    """Open a single connection using the same URL Alembic resolves."""
    conn = psycopg2.connect(
        normalize_database_url(get_database_url()),
        connect_timeout=20,
    )
    conn.set_session(readonly=True, autocommit=False)
    return conn


def fetch_tables(cur) -> list[str]:
    cur.execute(
        """
        SELECT c.relname
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = %s AND c.relkind IN ('r', 'p')
        ORDER BY c.relname
        """,
        (SCHEMA,),
    )
    return [row[0] for row in cur.fetchall()]


def fetch_sequences(cur) -> list[dict]:
    cur.execute(
        """
        SELECT s.relname AS seq,
               format_type(sq.seqtypid, NULL) AS data_type,
               sq.seqstart,
               sq.seqmin,
               sq.seqmax,
               sq.seqincrement,
               sq.seqcycle,
               sq.seqcache,
               t.relname AS owner_table,
               a.attname AS owner_column
        FROM pg_class s
        JOIN pg_sequence sq ON sq.seqrelid = s.oid
        JOIN pg_namespace n ON n.oid = s.relnamespace
        LEFT JOIN pg_depend d
               ON d.objid = s.oid AND d.classid = 'pg_class'::regclass
              AND d.deptype IN ('a', 'i')
        LEFT JOIN pg_class t ON t.oid = d.refobjid
        LEFT JOIN pg_attribute a
               ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
        WHERE n.nspname = %s
        ORDER BY s.relname
        """,
        (SCHEMA,),
    )
    keys = (
        "seq",
        "data_type",
        "start",
        "min",
        "max",
        "increment",
        "cycle",
        "cache",
        "owner_table",
        "owner_column",
    )
    return [dict(zip(keys, row)) for row in cur.fetchall()]


def fetch_columns(cur, table: str) -> list[dict]:
    cur.execute(
        """
        SELECT a.attname,
               format_type(a.atttypid, a.atttypmod) AS coltype,
               a.attnotnull,
               pg_get_expr(d.adbin, d.adrelid) AS default_expr,
               a.attidentity,
               a.attgenerated
        FROM pg_attribute a
        LEFT JOIN pg_attrdef d
               ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = %s::regclass
          AND a.attnum > 0
          AND NOT a.attisdropped
        ORDER BY a.attnum
        """,
        (f"{SCHEMA}.{table}",),
    )
    keys = ("name", "coltype", "notnull", "default", "identity", "generated")
    return [dict(zip(keys, row)) for row in cur.fetchall()]


def fetch_constraints(cur, table: str) -> list[tuple[str, str]]:
    cur.execute(
        """
        SELECT conname, pg_get_constraintdef(oid)
        FROM pg_constraint
        WHERE conrelid = %s::regclass
        ORDER BY conname
        """,
        (f"{SCHEMA}.{table}",),
    )
    return cur.fetchall()


def fetch_indexes(cur, table: str) -> list[str]:
    """Indexes that are not the implementation of a constraint."""
    cur.execute(
        """
        SELECT pg_get_indexdef(i.indexrelid)
        FROM pg_index i
        WHERE i.indrelid = %s::regclass
          AND NOT EXISTS (
              SELECT 1 FROM pg_constraint c WHERE c.conindid = i.indexrelid
          )
        ORDER BY 1
        """,
        (f"{SCHEMA}.{table}",),
    )
    return [row[0] for row in cur.fetchall()]


def render_schema(cur) -> str:
    """Rebuild restorable DDL for the whole public schema."""
    out: list[str] = []
    out.append("-- Logical schema backup of schema public")
    out.append(f"-- Generated: {datetime.now(timezone.utc).isoformat()}")
    out.append("SET client_encoding = 'UTF8';")
    out.append("SET standard_conforming_strings = on;")
    out.append("")

    for seq in fetch_sequences(cur):
        cycle = "CYCLE" if seq["cycle"] else "NO CYCLE"
        out.append(
            f'CREATE SEQUENCE {SCHEMA}."{seq["seq"]}" '
            f"AS {seq['data_type']} "
            f"INCREMENT BY {seq['increment']} "
            f"MINVALUE {seq['min']} MAXVALUE {seq['max']} "
            f"START WITH {seq['start']} CACHE {seq['cache']} {cycle};"
        )
        if seq["owner_table"]:
            out.append(
                f"ALTER SEQUENCE {SCHEMA}.\"{seq['seq']}\" OWNED BY "
                f'{SCHEMA}."{seq["owner_table"]}"."{seq["owner_column"]}";'
            )
        out.append("")

    for table in fetch_tables(cur):
        parts: list[str] = []
        for col in fetch_columns(cur, table):
            piece = f'    "{col["name"]}" {col["coltype"]}'
            if col["identity"]:
                kind = "ALWAYS" if col["identity"] == "a" else "BY DEFAULT"
                piece += f" GENERATED {kind} AS IDENTITY"
            if col["generated"]:
                piece += " GENERATED"
            if col["default"]:
                piece += f" DEFAULT {col['default']}"
            if col["notnull"]:
                piece += " NOT NULL"
            parts.append(piece)
        out.append(f'CREATE TABLE {SCHEMA}."{table}" (')
        out.append(",\n".join(parts))
        out.append(");")
        out.append("")

        for name, definition in fetch_constraints(cur, table):
            out.append(
                f'ALTER TABLE ONLY {SCHEMA}."{table}" '
                f'ADD CONSTRAINT "{name}" {definition};'
            )
        for indexdef in fetch_indexes(cur, table):
            out.append(f"{indexdef};")
        out.append("")

    return "\n".join(out) + "\n"


def checksum(cur, table: str) -> tuple[int, str]:
    """Row count plus an order-independent md5 of the table contents."""
    cur.execute(
        """
        SELECT count(*), coalesce(md5(string_agg(h, '' ORDER BY h)), '')
        FROM (SELECT md5(t::text) AS h FROM {table} t) s
        """.format(table=f'{SCHEMA}."{table}"')
    )
    rows, digest = cur.fetchone()
    return int(rows), digest


def dump_data(cur, out_path: Path) -> list[tuple[str, int, str]]:
    """Stream every table as a ``COPY ... FROM stdin`` block."""
    manifest: list[tuple[str, int, str]] = []
    with gzip.open(out_path, "wt", encoding="utf-8", newline="\n") as fh:
        fh.write("-- Logical data backup (COPY blocks)\n")
        fh.write(f"-- Generated: {datetime.now(timezone.utc).isoformat()}\n")
        fh.write("BEGIN;\n")
        for table in fetch_tables(cur):
            rows, digest = checksum(cur, table)
            manifest.append((table, rows, digest))
            buffer = io.StringIO()
            cur.copy_expert(
                f'COPY (SELECT * FROM {SCHEMA}."{table}") TO STDOUT WITH CSV',
                buffer,
            )
            payload = buffer.getvalue()
            fh.write(f'\nCOPY {SCHEMA}."{table}" FROM stdin WITH CSV;\n')
            if payload:
                fh.write(payload if payload.endswith("\n") else payload + "\n")
            fh.write("\\.\n")
        for seq in fetch_sequences(cur):
            cur.execute(f'SELECT last_value FROM {SCHEMA}."{seq["seq"]}"')
            last = cur.fetchone()[0]
            fh.write(f"SELECT setval('{SCHEMA}.\"{seq['seq']}\"', {int(last)});\n")
        fh.write("COMMIT;\n")
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Logical Supabase backup")
    parser.add_argument("--out-dir", default="backups")
    parser.add_argument("--prefix", default=None)
    args = parser.parse_args()

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    prefix = args.prefix or f"backup_{stamp}"
    out_dir = (BACKEND_DIR / args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    schema_path = out_dir / f"{prefix}_schema.sql.gz"
    data_path = out_dir / f"{prefix}_data.sql.gz"
    manifest_path = out_dir / f"{prefix}_manifest.txt"

    conn = connect()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT current_database(), version()")
            database, version = cur.fetchone()
            cur.execute("SELECT version_num FROM alembic_version")
            revision = cur.fetchone()[0]

            schema_sql = render_schema(cur)
            with gzip.open(
                schema_path, "wt", encoding="utf-8", newline="\n"
            ) as fh:
                fh.write(schema_sql)

            manifest = dump_data(cur, data_path)
        conn.rollback()
    finally:
        conn.close()

    lines = [
        f"database : {database}",
        f"server   : {version.split(',')[0]}",
        f"revision : {revision}",
        f"taken_at : {datetime.now(timezone.utc).isoformat()}",
        f"schema   : {schema_path.name}",
        f"data     : {data_path.name}",
        "",
        f"{'rows':>8}  {'md5':<32}  table",
    ]
    total = 0
    for table, rows, digest in manifest:
        total += rows
        lines.append(f"{rows:>8}  {digest:<32}  {table}")
    lines.append(f"{total:>8}  {'':<32}  TOTAL")
    manifest_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print("\n".join(lines))
    print(f"\nBackup written to {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
