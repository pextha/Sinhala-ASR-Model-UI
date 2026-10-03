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

    client = genai.Client(api_key=api_key)
    
    prompt = (
        f"ප්රශ්නය: {field_label}\n"
        f"පරිශීලකයාගේ කතා පිළිතුර (raw transcript): {raw_asr_text}\n\n"
        "ඉහත පිළිතුරෙන් ප්රශ්නයට අදාළ පිළිතුර විතරක් උපුටාගෙන (ප්රශ්නය නැවත කීම, filler words, කතා විලාසය ඉවත් කරලා), "
        "එය විධිමත් ලිඛිත සිංහල භාෂාවට පරිවර්තනය කරන්න, රාජ්ය ආයතන ෆෝරමයකට සුදුසු විදිහට. "
        "IMPORTANT: If the transcript does not clearly contain an answer to the question, return an empty string for the answer rather than guessing. "
        "පිළිතුරක් නැත්නම් හිස් string එකක් return කරන්න.\n\n"
        "JSON විදිහට පිළිතුර දෙන්න: {\"answer\": \"...\"}"
    )

    try:
        response = client.models.generate_content(
            model='gemini-3.5-flash-lite',
            contents=prompt,
        )
        # Parse the JSON response
        text = response.text
        # Cleanup in case the model returns markdown JSON block
        if "```json" in text:
            text = text.split("```json")[1].split("```")[0].strip()
        elif "```" in text:
            text = text.split("```")[1].strip()
            
        result = json.loads(text)
        return {"answer": result.get("answer", "")}
    except Exception as e:
        print(f"Error calling Gemini: {e}")
        return {"error": str(e)}
