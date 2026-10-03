import json
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database import get_connection

router = APIRouter(prefix="/api/templates", tags=["templates"])

class TemplateCreate(BaseModel):
    title: str
    fields: list[str]

class TemplateResponse(BaseModel):
    id: int
    title: str
    fields: list[str]
    created_at: str

@router.post("/", response_model=TemplateResponse)
def create_template(template: TemplateCreate):
    conn = get_connection()
    cursor = conn.cursor()
    fields_json = json.dumps(template.fields, ensure_ascii=False)
    
    cursor.execute(
        "INSERT INTO form_templates (title, fields_json) VALUES (?, ?)",
        (template.title, fields_json)
    )
    new_id = cursor.lastrowid
    conn.commit()
    conn.close()
    
    return get_template(new_id)

@router.get("/", response_model=list[TemplateResponse])
def get_templates():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM form_templates ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()
    
    results = []
    for row in rows:
        results.append(TemplateResponse(
            id=row["id"],
            title=row["title"],
            fields=json.loads(row["fields_json"]),
            created_at=row["created_at"]
        ))
    return results

@router.get("/{template_id}", response_model=TemplateResponse)
def get_template(template_id: int):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM form_templates WHERE id = ?", (template_id,))
    row = cursor.fetchone()
    conn.close()
    
    if not row:
        raise HTTPException(status_code=404, detail="Template not found")
        
    return TemplateResponse(
        id=row["id"],
        title=row["title"],
        fields=json.loads(row["fields_json"]),
        created_at=row["created_at"]
    )
