import json
import jiwer
import re
import sys

sys.stdout.reconfigure(encoding='utf-8')

with open('gemini_comparison_results.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

crop_details = data['crop_details']
print(f"Total crops logged: {len(crop_details)}")

def clean_dots(text):
    if not text:
        return ''
    # Strip repeated dots (dots >= 2) and trailing dots/colons
    t = re.sub(r'\.{2,}', '', text)
    t = re.sub(r'[\.\:\_\-]+\s*$', '', t)
    t = t.replace(' ', '').replace('\n', '').strip()
    return t

raw_cer_flash_list = []
raw_cer_lite_list = []
clean_cer_flash_list = []
clean_cer_lite_list = []

print("="*70)
for idx, c in enumerate(crop_details, 1):
    gt = c['gt']
    gt_clean = gt.replace(' ', '').replace('\n', '')
    
    flash_txt = c['flash']['text'] or ''
    lite_txt = c['lite']['text'] or ''
    
    # Raw as logged
    flash_raw = flash_txt.replace(' ', '').replace('\n', '')
    lite_raw = lite_txt.replace(' ', '').replace('\n', '')
    
    cer_flash_raw = jiwer.cer(gt_clean, flash_raw) if gt_clean and flash_raw else 1.0
    cer_lite_raw = jiwer.cer(gt_clean, lite_raw) if gt_clean and lite_raw else 1.0
    
    # Clean without dots
    gt_no_dots = clean_dots(gt)
    flash_no_dots = clean_dots(flash_txt)
    lite_no_dots = clean_dots(lite_txt)
    
    cer_flash_clean = jiwer.cer(gt_no_dots, flash_no_dots) if gt_no_dots and flash_no_dots else 1.0
    cer_lite_clean = jiwer.cer(gt_no_dots, lite_no_dots) if gt_no_dots and lite_no_dots else 1.0
    
    raw_cer_flash_list.append(cer_flash_raw)
    raw_cer_lite_list.append(cer_lite_raw)
    clean_cer_flash_list.append(cer_flash_clean)
    clean_cer_lite_list.append(cer_lite_clean)
    
    img_name = c.get('image', f'crop_{idx}')
    print(f"\n[Crop {idx}] {img_name}")
    print(f"  Ground Truth: {gt}")
    print(f"  Flash Pred:   {flash_txt}")
    print(f"  Lite Pred:    {lite_txt}")
    print(f"  Raw CER:   Flash={cer_flash_raw:.4f} ({cer_flash_raw*100:.1f}%), Lite={cer_lite_raw:.4f} ({cer_lite_raw*100:.1f}%)")
    print(f"  Clean CER: Flash={cer_flash_clean:.4f} ({cer_flash_clean*100:.2f}%), Lite={cer_lite_clean:.4f} ({cer_lite_clean*100:.2f}%)")

print("\n" + "="*70)
print("FINAL SUMMARY COMPARISON:")
print(f"1. RAW AS LOGGED IN JSON (JiWER ratio where 1.0 = 100%):")
print(f"   - Gemini 2.5 Flash:      ratio = {sum(raw_cer_flash_list)/len(raw_cer_flash_list):.4f} -> {sum(raw_cer_flash_list)/len(raw_cer_flash_list)*100:.2f}%")
print(f"   - Gemini 2.5 Flash-Lite: ratio = {sum(raw_cer_lite_list)/len(raw_cer_lite_list):.4f} -> {sum(raw_cer_lite_list)/len(raw_cer_lite_list)*100:.2f}%")

print(f"\n2. CLEAN TEXT-ONLY CER (With repeated dotted guide-lines removed):")
print(f"   - Gemini 2.5 Flash:      ratio = {sum(clean_cer_flash_list)/len(clean_cer_flash_list):.4f} -> {sum(clean_cer_flash_list)/len(clean_cer_flash_list)*100:.2f}%")
print(f"   - Gemini 2.5 Flash-Lite: ratio = {sum(clean_cer_lite_list)/len(clean_cer_lite_list):.4f} -> {sum(clean_cer_lite_list)/len(clean_cer_lite_list)*100:.2f}%")
