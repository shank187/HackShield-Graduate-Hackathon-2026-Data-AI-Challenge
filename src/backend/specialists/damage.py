"""Evidence from damage images (pixels, never the text inside an SVG).

Owner: Achraf. Signatures are fixed by docs/CONTRACT.md.

A baseline for the synthetic drawings only: damage is a red area. It is not a damage detector for
real photos (a red car would match), so a PNG or JPEG result stays below the confidence needed to
pay automatically and a person decides.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
import resvg_py

from models import Evidence
from safe_cv2 import cv2
from specialists import damage_model

_METHOD = "hsv-threshold"
_MIN_AREA_RATIO = 0.005
_MAX_SIDE = 4000
_WORDS = re.compile(r"<(?:title|desc|text)\b[^<>]{0,300}>([^<]{1,300})<")
# Fixed values, not calibrated on any data.
_DRAWING_DAMAGE, _DRAWING_CLEAR, _PHOTO = 0.7, 0.6, 0.4
# Red sits at both ends of OpenCV's 0-180 hue circle.
_RED = (((0, 90, 90), (8, 255, 255)), ((170, 90, 90), (180, 255, 255)))


def extract_damage(path: Path) -> list[Evidence]:
    """One damage or clear record per image; an error record if unusable."""
    content = path.read_bytes()
    is_photo = content.startswith((b"\x89PNG", b"\xff\xd8\xff"))
    try:
        image = _decode(content) if is_photo else _render(content)
    except Exception:
        return [
            Evidence.error(path.name, "image", "extraction_failed", "the image cannot be decoded")
        ]
    if min(image.shape[:2]) < 100:
        return [Evidence.error(path.name, "image", "low_quality", "the image is too small")]

    bbox, area_ratio = _largest_red_area(image)
    damaged = area_ratio >= _MIN_AREA_RATIO
    view = re.sub(r"[^a-z0-9]+", "-", path.stem.lower()).strip("-").removeprefix("damage-")
    view = view or "image"
    drawing = _DRAWING_DAMAGE if damaged else _DRAWING_CLEAR
    confidence = _PHOTO if is_photo else drawing
    seen = "A damaged area is marked" if damaged else "No damaged area is marked"
    location = "bbox=" + ",".join(map(str, bbox)) if damaged else "whole-image"
    text = f"{seen} on the {view.replace('-', ' ')} view."
    if is_photo:  # a colour match on a real photo is paint or a lamp: claim nothing about damage
        seen_view = view.replace("-", " ")
        text = f"Photo of the {seen_view} view. Damage on a real photo is not located."
    suggestion = damage_model.detect(content) if is_photo else {}
    if suggestion.get("detections") is not None:
        names = sorted({found["label"].replace("_", " ") for found in suggestion["detections"]})
        text = f"Photo of the {view.replace('-', ' ')} view. " + (
            f"A damage model suggests: {', '.join(names)}. A person must confirm."
            if names
            else "A damage model marked nothing, which does not mean there is no damage."
        )
    return [
        Evidence(
            evidence_id=f"ev-image-{view}-{'damage' if damaged else 'clear'}",
            source_type="image",
            claim=text,
            confidence=confidence,
            source_ref=f"{path.name}#{location}",
            attributes={
                "view": view,
                "damage_detected": damaged,
                "bbox": bbox if damaged else None,
                "area_ratio": area_ratio,
                "image_size": [image.shape[1], image.shape[0]],
                "method": _METHOD,
                **({} if is_photo else {"caption": _caption(content)}),
                **suggestion,
            },
        )
    ]


def _caption(content: bytes) -> str:
    """The words written in a drawing (title, description, labels), read as plain text."""
    text = content[:200_000].decode("utf-8", "ignore")
    return " ".join(w.strip() for w in _WORDS.findall(text))[:600]


def preview_png(path: Path) -> bytes | None:
    """The picture as the reader saw it, or None."""
    try:
        content = path.read_bytes()
        is_photo = content.startswith((b"\x89PNG", b"\xff\xd8\xff"))
        image = _decode(content) if is_photo else _render(content)
        return cv2.imencode(".png", image)[1].tobytes()
    except Exception:
        return None


def _decode(content: bytes) -> np.ndarray:
    image = cv2.imdecode(np.frombuffer(content, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("not an image")
    return image


def _render(content: bytes) -> np.ndarray:
    """Draw an SVG. Refused: entities, huge canvases and references to other files."""
    text = content.decode("utf-8-sig")
    if "<!DOCTYPE" in text.upper() or "<!ENTITY" in text.upper():
        raise ValueError("document types are not accepted")
    root = ET.fromstring(text)
    for element in root.iter():
        if element.tag.rsplit("}", 1)[-1] in {"image", "feImage"}:
            raise ValueError("embedded images are not accepted")
    box = root.get("viewBox", "").replace(",", " ").split()
    sizes = [root.get("width"), root.get("height"), *box[2:4]]
    numbers = [float(s.removesuffix("px")) for s in sizes if s is not None]
    if not numbers or not all(0 < n <= _MAX_SIDE for n in numbers):
        raise ValueError("unsupported canvas size")
    png = resvg_py.svg_to_bytes(svg_string=text, background="#ffffff", skip_system_fonts=True)
    return _decode(bytes(png))


def _largest_red_area(image: np.ndarray) -> tuple[list[int], float]:
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    mask = cv2.bitwise_or(*(cv2.inRange(hsv, low, high) for low, high in _RED))
    # Closing joins a marked zone that has a dashed edge or lines drawn over it.
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return [], 0.0
    largest = max(contours, key=cv2.contourArea)
    ratio = cv2.contourArea(largest) / (image.shape[0] * image.shape[1])
    return [int(v) for v in cv2.boundingRect(largest)], round(float(ratio), 4)
