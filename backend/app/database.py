from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base

from app.core.db_url import get_database_url


engine = create_engine(
    get_database_url(),
    pool_pre_ping=True,
    connect_args={
        "sslmode": "require"
    }
)


SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)


Base = declarative_base()



def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()



def test_connection():

    try:
        with engine.connect() as connection:

            result = connection.execute(text("SELECT 1"))

            print(
                "[ok] Supabase connected:",
                result.fetchone()
            )

    except Exception as e:

        print(
            "[error] database:",
            e
        )