from fastapi import APIRouter, HTTPException
from database import get_connection
from models import RecordCreate, RecordUpdate, RecordResponse, StatsResponse

router = APIRouter(prefix="/api/records", tags=["records"])


def row_to_dict(row) -> dict:
    return dict(row)


@router.get("/", response_model=list[RecordResponse])
def get_all_records():
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM records ORDER BY created_at DESC"
    ).fetchall()
    conn.close()
    return [row_to_dict(r) for r in rows]


@router.get("/stats", response_model=StatsResponse)
def get_stats():
    conn = get_connection()
    total_voice = conn.execute(
        "SELECT COUNT(*) FROM records WHERE source='voice'"
    ).fetchone()[0]
    total_scans = conn.execute(
        "SELECT COUNT(*) FROM records WHERE source='scan'"
    ).fetchone()[0]
    pending = conn.execute(
        "SELECT COUNT(*) FROM records WHERE status='pending'"
    ).fetchone()[0]
    synced = conn.execute(
        "SELECT COUNT(*) FROM records WHERE status='synced'"
    ).fetchone()[0]
    conn.close()
    return StatsResponse(
        total_voice_records=total_voice,
        total_forms_scanned=total_scans,
        pending_count=pending,
        synced_count=synced,
    )


@router.get("/{record_id}", response_model=RecordResponse)
def get_record(record_id: int):
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM records WHERE id=?", (record_id,)
    ).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Record not found")
    return row_to_dict(row)


@router.post("/", response_model=RecordResponse, status_code=201)
def create_record(record: RecordCreate):
    conn = get_connection()
    cursor = conn.execute(
        """INSERT INTO records
           (name, region, raw_transcript, current_residence, work_location, occupation, status, source, form_data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            record.name,
            record.region,
            record.raw_transcript,
            record.current_residence,
            record.work_location,
            record.occupation,
            record.status,
            record.source,
            record.form_data_json,
        ),
    )
    conn.commit()
    new_id = cursor.lastrowid
    row = conn.execute("SELECT * FROM records WHERE id=?", (new_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@router.patch("/{record_id}", response_model=RecordResponse)
def update_record(record_id: int, record: RecordUpdate):
    conn = get_connection()
    existing = conn.execute(
        "SELECT * FROM records WHERE id=?", (record_id,)
    ).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Record not found")

    updates = record.model_dump(exclude_none=True)
    if not updates:
        conn.close()
        return row_to_dict(existing)

    set_clause = ", ".join(f"{k}=?" for k in updates)
    values = list(updates.values()) + [record_id]
    conn.execute(f"UPDATE records SET {set_clause} WHERE id=?", values)
    conn.commit()
    row = conn.execute("SELECT * FROM records WHERE id=?", (record_id,)).fetchone()
    conn.close()
    return row_to_dict(row)


@router.delete("/{record_id}", status_code=204)
def delete_record(record_id: int):
    conn = get_connection()
    existing = conn.execute(
        "SELECT id FROM records WHERE id=?", (record_id,)
    ).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Record not found")
    conn.execute("DELETE FROM records WHERE id=?", (record_id,))
    conn.commit()
    conn.close()
