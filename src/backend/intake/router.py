"""Domain router. A zero-shot model could come later; the only domain today is auto."""

from __future__ import annotations

from typing import Literal

from models import Claim


def route_domain(claim: Claim) -> Literal["auto"]:
    """Baseline: every claim is an auto claim."""
    return "auto"
