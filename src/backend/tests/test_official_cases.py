"""Acceptance test: the four official cases. Remove the xfail mark once every step exists."""

from __future__ import annotations

import json

import pytest

from pipeline import run_claim


@pytest.mark.xfail(
    raises=NotImplementedError, strict=True, reason="extractors and reasoning steps not built yet"
)
@pytest.mark.parametrize("case", range(4))
def test_official_case(repo_root, case):
    folder = repo_root / "data" / "synthetic-dataset"
    expected = json.loads((folder / "expected-results.json").read_text("utf-8"))[case]
    result = run_claim(folder / "claims.json", expected["claim_id"])
    assert result.coverage_decision == expected["coverage_decision"]
    assert result.route == expected["route"]
    assert result.fraud_risk == expected["fraud_risk"]
    assert set(expected["required_citations"]) <= set(result.citations)
