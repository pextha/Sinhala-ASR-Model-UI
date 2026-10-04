import os
import json
from google import genai

def extract_answer_from_voice(field_label: str, raw_asr_text: str) -> dict:
    """
    Uses Gemini API to extract and formalize a specific answer from a raw transcript.
    """
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        return {"error": "GEMINI_API_KEY environment variable is not set."}

    if not raw_asr_text or not raw_asr_text.strip():
        return {"answer": ""}

    client = genai.Client(api_key=api_key)
    
    prompt = (
        f"පෝරමයේ ප්‍රශ්නය/ක්ෂේත්‍රය: \"{field_label}\"\n"
        f"පරිශීලකයා පැවසූ පිළිතුර (Raw Transcript): \"{raw_asr_text}\"\n\n"
        "කාර්යය:\n"
        "ඉහත පරිශීලකයාගේ පිළිතුරෙන් අදාළ ප්‍රශ්නයට ගැලපෙන පිළිතුර පමණක් උපුටාගෙන, "
        "රාජ්‍ය ආයතන ෆෝරමයකට සුදුසු විධිමත් ලිඛිත සිංහලෙන් හෝ නිවැරදි ආකෘතියෙන් (උදා: දිනයක් නම් 2024-01-01 හෝ 2024 ජනවාරි 01, "
        "නමක් නම් නිවැරදි නම, අංකයක් නම් පැහැදිලි අංකය) සකස් කරන්න.\n"
        "වැදගත්: පරිශීලකයා ප්‍රශ්නයට අදාළව කිසිවක් පවසා නැත්නම් පමණක් හිස් string (\"\") එකක් දෙන්න. "
        "පරිශීලකයා සෘජුවම පිළිතුර පමණක් පැවසුවද එය අදාළ පිළිතුර ලෙස ගන්න.\n\n"
        "JSON ආකෘතියෙන් පමණක් පිළිතුර ලබාදෙන්න:\n"
        "{\"answer\": \"...\"}"
    )

    models_to_try = ['gemini-3.5-flash-lite', 'gemini-3.5-flash']
    for model_name in models_to_try:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            text = (response.text or "").strip()
            if "```json" in text:
                text = text.split("```json")[1].split("```")[0].strip()
            elif "```" in text:
                text = text.split("```")[1].strip()
                
            result = json.loads(text)
            ans = result.get("answer", "").strip()
            if not ans and raw_asr_text.strip():
                ans = raw_asr_text.strip()
            return {"answer": ans}
        except Exception as e:
            print(f"[Voice NLP] Error with {model_name}: {e}")
            continue

    return {"answer": raw_asr_text.strip()}
