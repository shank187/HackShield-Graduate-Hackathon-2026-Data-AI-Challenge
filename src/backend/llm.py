"""The only module allowed to call a language model.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.

Off unless LLM_BASE_URL (an Ollama server) and LLM_MODEL are set. Only the reviewer's assistant
uses it, to word an answer; no decision, score or finding ever depends on it.
"""

from __future__ import annotations

import json
import os
import urllib.request


def model_name() -> str | None:
    """The configured model, or None when no model is set up."""
    if os.environ.get("LLM_BASE_URL") and os.environ.get("LLM_MODEL"):
        return os.environ["LLM_MODEL"]
    return None


def complete(prompt: str) -> str:
    """One completion at temperature 0. Raises if no model is set up or it does not answer."""
    if model_name() is None:
        raise RuntimeError("no language model is configured")
    body = {
        "model": os.environ["LLM_MODEL"],
        "prompt": prompt,
        "stream": False,
        "keep_alive": "30m",
        "options": {"temperature": 0, "num_predict": 220},
    }
    request = urllib.request.Request(
        os.environ["LLM_BASE_URL"].rstrip("/") + "/api/generate",
        json.dumps(body).encode(),
        {"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=40) as response:
        return str(json.load(response)["response"])
