import os
import torch
from transformers import VisionEncoderDecoderModel, TrOCRProcessor
from PIL import Image

MODEL_NAME = "eshangj/TrOCR-Sinhala-finetuned"
CACHE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "model_cache")

class SinhalaTrOCR:
    def __init__(self):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        self.model = None
        self.processor = None

    def _load_model(self):
        if self.model is None:
            import time
            t0 = time.time()
            print(f"[TrOCR] Initialising on device={self.device}")
            self.processor = TrOCRProcessor.from_pretrained(MODEL_NAME, cache_dir=CACHE_DIR)
            self.model = VisionEncoderDecoderModel.from_pretrained(MODEL_NAME, cache_dir=CACHE_DIR)
            self.model.to(self.device)
            self.model.eval()
            print(f"[TrOCR] Model loaded in {time.time()-t0:.1f}s")

    def recognize_batch(self, images: list[Image.Image]) -> list[tuple[str, float]]:
        if not images:
            return []
        self._load_model()
        
        pixel_values = self.processor(images, return_tensors="pt").pixel_values.to(self.device)
        
        with torch.no_grad():
            outputs = self.model.generate(
                pixel_values,
                return_dict_in_generate=True,
                output_scores=True,
                max_new_tokens=128
            )
            
        generated_ids = outputs.sequences
        generated_texts = self.processor.batch_decode(generated_ids, skip_special_tokens=True)
        
        transition_scores = self.model.compute_transition_scores(outputs.sequences, outputs.scores, normalize_logits=True)
        confidences = []
        for scores in transition_scores:
            probs = torch.exp(scores[scores != -float('inf')])
            if len(probs) > 0:
                confidences.append(probs.mean().item())
            else:
                confidences.append(0.0)
                
        return list(zip(generated_texts, confidences))
