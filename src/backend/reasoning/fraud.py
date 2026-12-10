"""Explainable fraud score from the findings. Weights: config/fraud.json.

Owner: Achraf. Signatures are fixed by docs/CONTRACT.md.
"""

from __future__ import annotations

from models import EvidenceStore, Finding, Fraud
from settings import load_fraud_config


def score_fraud(store: EvidenceStore, findings: list[Finding]) -> Fraud:
    """Same input, same score. Never recompute findings."""
    weights = load_fraud_config().weights
    material = [f for f in findings if f.affects_payment]
    score = min(1.0, sum(weights.get(f.code, 0.0) for f in material))
    signals = [f"{f.code}: {f.message} [{', '.join(f.evidence_ids)}] (rule)" for f in material]
    return Fraud(score=round(score, 2), signals=signals)
