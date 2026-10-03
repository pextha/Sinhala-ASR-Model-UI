import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "sinhala_asr.db")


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
            created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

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
