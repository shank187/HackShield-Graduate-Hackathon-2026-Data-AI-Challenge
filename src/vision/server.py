"""POST /detect with a PNG or JPEG body answers the damage boxes a model sees. GET /health.

Run only inside its container (see Dockerfile): the weights file is loaded as code.
"""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, HTTPServer

import cv2
import numpy as np
from ultralytics import YOLO

MODEL_NAME = "AUTOPS YOLO11s-seg V3 (CarDD)"
THRESHOLD = 0.40  # chosen by eye on four photos, not calibrated
MAX_BYTES = 5 * 1024 * 1024

model = YOLO("/model/best.pt")
model.predict(np.zeros((736, 736, 3), np.uint8), imgsz=736, device="cpu", verbose=False)


def detect(content: bytes) -> dict:
    # Decoded exactly as the app draws its preview, so the boxes line up.
    image = cv2.imdecode(np.frombuffer(content, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("not an image")
    result = model.predict(image, conf=THRESHOLD, imgsz=736, device="cpu", verbose=False)[0]
    found = []
    for box in result.boxes:
        left, top, right, bottom = (int(v) for v in box.xyxy[0])
        found.append(
            {
                "label": result.names[int(box.cls)],
                "score": round(float(box.conf), 2),
                "bbox": [left, top, right - left, bottom - top],
            }
        )
    return {"model": MODEL_NAME, "threshold": THRESHOLD, "detections": found}


class Handler(BaseHTTPRequestHandler):
    timeout = 20

    def answer(self, status: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        self.answer(200 if self.path == "/health" else 404, {"model": MODEL_NAME})

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        if self.path != "/detect" or not 0 < length <= MAX_BYTES:
            self.answer(400, {"error": "send one image of 5 MB at most to /detect"})
            return
        try:
            self.answer(200, detect(self.rfile.read(length)))
        except Exception:
            self.answer(422, {"error": "the image cannot be read"})


HTTPServer(("0.0.0.0", 9000), Handler).serve_forever()
