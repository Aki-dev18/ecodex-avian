import sys
import os
import json
import warnings

# Keep warnings out of stdout so Node.js only receives valid JSON
warnings.filterwarnings("ignore")
os.environ["TRANSFORMERS_VERBOSITY"] = "error"

from transformers import AutoImageProcessor, AutoModelForImageClassification
from PIL import Image
import torch

MODEL_NAME = "chriamue/bird-species-classifier"

def predict(image_path):
    processor = AutoImageProcessor.from_pretrained(MODEL_NAME)
    model = AutoModelForImageClassification.from_pretrained(MODEL_NAME)

    image = Image.open(image_path).convert("RGB")
    inputs = processor(images=image, return_tensors="pt")

    with torch.no_grad():
        outputs = model(**inputs)
        probabilities = torch.nn.functional.softmax(outputs.logits, dim=-1)

    top_k = torch.topk(probabilities, 3)
    predictions = []
    for i in range(3):
        idx = top_k.indices[0][i].item()
        confidence = round(top_k.values[0][i].item() * 100, 2)
        label = model.config.id2label[idx]
        predictions.append({
            "rank": i + 1,
            "species": label,
            "confidence": confidence
        })

    return predictions

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No image path provided"}))
        sys.exit(1)

    try:
        results = predict(sys.argv[1])
        print(json.dumps(results))
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)