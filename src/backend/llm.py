"""The only module allowed to call a language model.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.

Off unless LLM_MODEL is set with either LLM_BASE_URL (an Ollama server on your machine, used first)
or LLM_API_KEY (Google's Gemini API: the text of the prompt leaves the machine). Only the
reviewer's assistant uses it, to answer a question; no decision, score or finding depends on it.
"""

from __future__ import annotations

import base64
import json
import os
import urllib.request

_GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/"


def model_name() -> str | None:
    """The configured model, or None when no model is set up."""
    if os.environ.get("LLM_BASE_URL") or os.environ.get("LLM_API_KEY"):
        return os.environ.get("LLM_MODEL") or None
    return None


def is_local() -> bool:
    """True when the prompt goes to a server we run, not to a provider."""
    return bool(os.environ.get("LLM_BASE_URL"))


def complete(
    prompt: str, system: str = "", schema: dict | None = None, images: tuple[bytes, ...] = ()
) -> str:
    """One completion at temperature 0. Raises if no model is set up or it does not answer.

    `schema` asks Gemini for JSON of that shape and `images` are JPEG files sent with the prompt.
    A local server gets the instructions and the prompt as text only.
    """
    model = model_name()
    if model is None:
        raise RuntimeError("no language model is configured")
    if is_local():
        body = {
            "model": model,
            "prompt": f"{system}\n\n{prompt}".strip(),
            "stream": False,
            "keep_alive": "30m",
            "options": {"temperature": 0, "num_predict": 220},
        }
        url = os.environ["LLM_BASE_URL"].rstrip("/") + "/api/generate"
        return str(_post(url, body, {}, 40)["response"])
    pictures = [
        {"inlineData": {"mimeType": "image/jpeg", "data": base64.b64encode(i).decode()}}
        for i in images
    ]
    config: dict = {"temperature": 0, "maxOutputTokens": 2048}
    if schema:
        config |= {"responseMimeType": "application/json", "responseSchema": schema}
    body = {"contents": [{"parts": [*pictures, {"text": prompt}]}], "generationConfig": config}
    if system:
        body["systemInstruction"] = {"parts": [{"text": system}]}
    # The key goes in a header, never in the address, which servers and proxies log.
    key = {"x-goog-api-key": os.environ["LLM_API_KEY"]}
    answer = _post(f"{_GEMINI}{model}:generateContent", body, key, 20)
    parts = answer["candidates"][0]["content"]["parts"]
    return "".join(part.get("text", "") for part in parts if not part.get("thought"))


def _post(url: str, body: dict, headers: dict[str, str], timeout: int) -> dict:
    request = urllib.request.Request(
        url, json.dumps(body).encode(), {"Content-Type": "application/json", **headers}
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)
