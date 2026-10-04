import sqlite3
import os

DATABASE_PATH = os.getenv("DATABASE_PATH")
if DATABASE_PATH:
    DB_PATH = DATABASE_PATH
else:
    DATA_DIR = os.getenv("DATA_DIR", os.path.dirname(__file__))
    DB_PATH = os.path.join(DATA_DIR, "sinhala_asr.db")

# Ensure directory for DB exists (needed if mounted at /app/data or /data)
os.makedirs(os.path.dirname(os.path.abspath(DB_PATH)), exist_ok=True)


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create database tables if they don't exist."""
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS records (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            name        TEXT NOT NULL DEFAULT 'Unknown',
            region      TEXT NOT NULL DEFAULT 'Unknown',
            raw_transcript  TEXT,
            current_residence TEXT,
            work_location     TEXT,
            occupation        TEXT,
            status      TEXT NOT NULL DEFAULT 'pending',
            source      TEXT NOT NULL DEFAULT 'voice',
            form_data_json    TEXT,
            created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # Column migration for existing databases
    try:
        cursor.execute("ALTER TABLE records ADD COLUMN form_data_json TEXT")
    except Exception:
        pass

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS scan_results (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id   INTEGER REFERENCES records(id) ON DELETE CASCADE,
            field_count INTEGER DEFAULT 0,
            raw_text    TEXT,
            created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS form_templates (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            title       TEXT NOT NULL,
            fields_json TEXT NOT NULL,
            created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    conn.commit()
    conn.close()
    print("[DB] Database initialized at:", DB_PATH)
