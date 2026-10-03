import os
import sys
import json
from PIL import Image

def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: script.py <image_path> <output_json_path>"}))
        sys.exit(1)
        
    image_path = sys.argv[1]
    out_path = sys.argv[2]
    
    def write_output(data):
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
            
    try:
        from surya.model.detection.model import load_model as load_det_model, load_processor as load_det_proc
        from surya.model.recognition.model import load_model as load_rec_model
        from surya.model.recognition.processor import load_processor as load_rec_proc
        from surya.ocr import run_ocr
        
        # Load models
        det_model = load_det_model()
        det_processor = load_det_proc()
        rec_model = load_rec_model()
        rec_processor = load_rec_proc()
        
        # Open image
        image = Image.open(image_path).convert("RGB")
        
        # Run OCR
        predictions = run_ocr(
            [image], 
            [["si", "en"]], 
            det_model, 
            det_processor, 
            rec_model, 
            rec_processor
        )
        
        result = predictions[0]
        
        # Try to apply Hunspell if correct_confusions is available
        sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(__file__))))
        try:
            from correct_confusions import load_dictionary, correct_text
            dictionary = load_dictionary()
            has_hunspell = True
        except Exception as e:
            has_hunspell = False
            
        fields = []
        for line in result.text_lines:
            text = line.text
            if has_hunspell:
                text, _ = correct_text(text, dictionary)
                
            fields.append({
                "text": text,
                "confidence": line.confidence,
                "bbox": line.polygon,
                "script": "sinhala"
            })
            
        write_output({
            "success": True,
            "fields": fields
        })
        
    except Exception as e:
        write_output({"error": str(e)})
        sys.exit(1)

if __name__ == "__main__":
    main()
