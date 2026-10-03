import sqlite3
import json
import os
import hashlib
from gtts import gTTS

# Connect to database
db_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'sinhala_asr.db')
conn = sqlite3.connect(db_path)
conn.row_factory = sqlite3.Row
cursor = conn.cursor()

# Get all templates
try:
    cursor.execute("SELECT fields_json FROM form_templates")
    rows = cursor.fetchall()
except sqlite3.OperationalError:
    # Table might not exist yet, let's create and seed it
    import database
    database.init_db()
    cursor.execute("INSERT INTO form_templates (title, fields_json) VALUES (?, ?)", 
                   ("Sample Form", json.dumps(["සම්පූර්ණ නම", "උපන් දිනය", "ලිපිනය", "රැකියාව", "මාසික ආදායම", "ඔබ විවාහකද?"])))
    conn.commit()
    cursor.execute("SELECT fields_json FROM form_templates")
    rows = cursor.fetchall()
    
conn.close()

# Extract unique fields
unique_fields = set()
for row in rows:
    fields = json.loads(row['fields_json'])
    for field in fields:
        unique_fields.add(field.strip())

# Create audio dir in frontend/public
audio_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), 'frontend', 'public', 'audio', 'fields')
os.makedirs(audio_dir, exist_ok=True)

print(f"Found {len(unique_fields)} unique fields. Generating TTS...")
for field in unique_fields:
    if not field: continue
    # Use SHA256 hash so the browser can natively match it via Web Crypto API
    filename = hashlib.sha256(field.encode('utf-8')).hexdigest() + ".mp3"
    filepath = os.path.join(audio_dir, filename)
    if not os.path.exists(filepath):
        try:
            tts = gTTS(text=field, lang='si', slow=False)
            tts.save(filepath)
            print(f"Generated: {field} -> {filename}")
        except Exception as e:
            print(f"Failed to generate for {field}: {e}")
    else:
        print(f"Skipped (exists): {field} -> {filename}")

print("\nDone generating audio files.")
