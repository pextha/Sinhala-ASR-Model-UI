import os
from transformers import VisionEncoderDecoderModel, TrOCRProcessor

MODEL_NAME = "eshangj/TrOCR-Sinhala-finetuned"
CACHE_DIR = os.path.join(os.path.dirname(__file__), "model_cache")

def main():
    print(f"Downloading {MODEL_NAME} to {CACHE_DIR}...")
    os.makedirs(CACHE_DIR, exist_ok=True)
    TrOCRProcessor.from_pretrained(MODEL_NAME, cache_dir=CACHE_DIR)
    VisionEncoderDecoderModel.from_pretrained(MODEL_NAME, cache_dir=CACHE_DIR)
    print("Download complete.")

if __name__ == "__main__":
    main()
