import os
import sys
import json
import io
import cgi
from http.server import HTTPServer, BaseHTTPRequestHandler
from PIL import Image

# Global models
det_model = None
det_processor = None
rec_model = None
rec_processor = None
dictionary = None
has_hunspell = False

def load_models():
    global det_model, det_processor, rec_model, rec_processor, dictionary, has_hunspell
    print("[SuryaWorker] Loading models... (This may take a minute)", flush=True)
    from surya.model.detection.model import load_model as load_det_model, load_processor as load_det_proc
    from surya.model.recognition.model import load_model as load_rec_model
    from surya.model.recognition.processor import load_processor as load_rec_proc
    
    det_model = load_det_model()
    det_processor = load_det_proc()
    rec_model = load_rec_model()
    rec_processor = load_rec_proc()
    
    sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(__file__))))
    try:
        from correct_confusions import load_dictionary
        dictionary = load_dictionary()
        has_hunspell = True
    except Exception as e:
        print(f"[SuryaWorker] Failed to load Hunspell: {e}", flush=True)
    
    print("[SuryaWorker] Models loaded successfully! Ready to accept requests.", flush=True)

class SuryaHandler(BaseHTTPRequestHandler):
    def _send_response(self, code, data):
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode('utf-8'))

    def do_GET(self):
        if self.path == "/health":
            self._send_response(200, {"status": "ok"})
        else:
            self._send_response(404, {"error": "Not Found"})

    def do_POST(self):
        if self.path == "/ocr":
            try:
                ctype, pdict = cgi.parse_header(self.headers.get('content-type'))
                if ctype == 'multipart/form-data':
                    pdict['boundary'] = bytes(pdict['boundary'], "utf-8")
                    fields = cgi.parse_multipart(self.rfile, pdict)
                    image_bytes = fields.get('file')[0]
                else:
                    content_length = int(self.headers.get('Content-Length', 0))
                    image_bytes = self.rfile.read(content_length)

                image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
                
                from surya.ocr import run_ocr
                predictions = run_ocr(
                    [image], 
                    [["si", "en"]], 
                    det_model, 
                    det_processor, 
                    rec_model, 
                    rec_processor
                )
                
                result = predictions[0]
                extracted_fields = []
                
                for line in result.text_lines:
                    text = line.text
                    if has_hunspell:
                        from correct_confusions import correct_text
                        text, _ = correct_text(text, dictionary)
                        
                    extracted_fields.append({
                        "text": text,
                        "confidence": line.confidence,
                        "bbox": line.polygon,
                        "script": "sinhala"
                    })
                    
                self._send_response(200, {"success": True, "fields": extracted_fields})
            except Exception as e:
                self._send_response(500, {"error": str(e)})
        else:
            self._send_response(404, {"error": "Not Found"})

def main():
    load_models()
    port = 8001
    server = HTTPServer(('127.0.0.1', port), SuryaHandler)
    print(f"[SuryaWorker] Server listening on http://127.0.0.1:{port}", flush=True)
    server.serve_forever()

if __name__ == "__main__":
    main()
