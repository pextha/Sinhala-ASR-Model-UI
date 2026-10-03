import os
from dotenv import load_dotenv
load_dotenv()

import sys
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from services.voice_nlp import extract_answer_from_voice

print("\n\n=== TEST 1: GARBLED TRANSCRIPT TEST ===")
garbled_tests = [
    {
        "type": "Partial words",
        "field_label": "සම්පූර්ණ නම (Full Name)",
        "raw_asr_text": "මගෙ නම ත අම්..."
    },
    {
        "type": "Nonsensical fragments",
        "field_label": "වයස (Age)",
        "raw_asr_text": "පාරෙ ගියා බස් එකේ එතකොට විස්සක්"
    },
    {
        "type": "Irrelevant answer",
        "field_label": "උපන් දිනය (DOB)",
        "raw_asr_text": "නෑ මම ගෙදර නෙමෙයි හිටියේ"
    },
    {
        "type": "Wrong words",
        "field_label": "ඔබ විවාහකද? (Married?)",
        "raw_asr_text": "බත් කෑවා"
    },
    {
        "type": "Total gibberish",
        "field_label": "මාසික ආදායම (Income)",
        "raw_asr_text": "හ්ම් ආ ඇ අ හරි"
    }
]

for test in garbled_tests:
    print(f"\n[{test['type']}] Field: {test['field_label']}")
    print(f"Raw Answer: {test['raw_asr_text']}")
    res = extract_answer_from_voice(test['field_label'], test['raw_asr_text'])
    print(f"Extraction: '{res.get('answer', '')}'")


print("\n\n=== TEST 2: NATURAL SPEECH PATTERNS TEST ===")
natural_tests = [
    {
        "type": "Self-correction",
        "field_label": "සම්පූර්ණ නම",
        "raw_asr_text": "මගේ නම... නැහැ, කියන්නම් මගේ සම්පූර්ණ නම කමල් කුමාර"
    },
    {
        "type": "Trailing off",
        "field_label": "ලිපිනය",
        "raw_asr_text": "මම ඉන්නේ නොම්බර විසි පහ ගාලු පාර කොළඹ තුන... ඔව් එච්චරයි..."
    },
    {
        "type": "Repeated words",
        "field_label": "වයස",
        "raw_asr_text": "මගේ වයස වයස අවුරුදු තිස් දෙකයි තිස් දෙකයි"
    },
    {
        "type": "Mild disfluency (Umm, ah)",
        "field_label": "රැකියාව",
        "raw_asr_text": "ආ මම කරන්නේ... ම්ම්... ගුරුවරයෙක් විදිහට වැඩ කරන්නේ"
    },
    {
        "type": "Excessive context",
        "field_label": "මාසික ආදායම",
        "raw_asr_text": "දැන් ඉතින් බඩු මිල එක්ක අමාරුයි ඒ වුනාට මට මාසෙකට රුපියල් ලක්ෂයක් විතර හම්බෙනවා මහන්සි වුනොත්"
    }
]

for test in natural_tests:
    print(f"\n[{test['type']}] Field: {test['field_label']}")
    print(f"Raw Answer: {test['raw_asr_text']}")
    res = extract_answer_from_voice(test['field_label'], test['raw_asr_text'])
    print(f"Extraction: '{res.get('answer', '')}'")
