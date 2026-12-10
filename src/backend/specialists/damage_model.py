"""Optional second opinion on a real photo, from the separate vision service (src/vision).

Off unless VISION_URL is set. What it answers is shown to the reviewer and nothing else: no rule,
score or payment reads it.
"""

from __future__ import annotations

import json
import os
import urllib.request


def detect(content: bytes) -> dict:
    """The record attributes to add: empty when off, a state when the service does not answer."""
    url = os.environ.get("VISION_URL")
    if not url:
        return {}
    request = urllib.request.Request(
        url.rstrip("/") + "/detect", content, {"Content-Type": "application/octet-stream"}
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            answer = json.load(response)
        return {
            "model": str(answer["model"]),
            "model_threshold": float(answer["threshold"]),
            "detections": [
                {
                    "label": str(found["label"]),
                    "score": float(found["score"]),
                    "bbox": [int(v) for v in found["bbox"]],
                }
                for found in answer["detections"]
            ],
        }
    except Exception:
        return {"detections_state": "unavailable"}
