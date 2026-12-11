"""Run labelled cases and measure: `uv run python -m evaluation.harness`.

Signatures are fixed by docs/CONTRACT.md.

Four groups are reported apart. The four official cases are development cases. The perturbed cases
are one change to an official case: they show that the rules behave as intended. The first held-out
set (evaluation/cases/holdout) was written after the rules were frozen; its first run is kept in
results/holdout-first-run.json, and the rules were then changed for three of its misses, so later
runs on it are development results. The second set (evaluation/cases/holdout2) was written just
before that change by authors who knew what was being fixed; its first run is kept in
results/second-set-first-run.json. The two sets label a damaged-part mismatch differently (fraud
review in the first, human review in the second), so their fraud figures are not comparable. The
same team wrote rules and labels, and every file is synthetic: none of this is accuracy on real
claims.
"""

from __future__ import annotations

import copy
import hashlib
import json
import re
import shutil
import statistics
import tempfile
import time
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

import pipeline
from settings import CONTRACT_FILE, DATA_DIR, REPO_ROOT
from specialists.damage import extract_damage
from specialists.document import extract_document

_FIELDS = ("coverage_decision", "route", "fraud_risk")
_HOLDOUT = Path(__file__).parent / "cases" / "holdout"
_SECOND = Path(__file__).parent / "cases" / "holdout2"
_ESTIMATE = "repair-estimate.txt"


def _outcome(coverage: str, route: str, risk: str) -> dict[str, str]:
    return dict(zip(_FIELDS, (coverage, route, risk), strict=True))


_TO_A_PERSON = _outcome("undetermined", "human_review", "unknown")
_TO_FRAUD_REVIEW = _outcome("undetermined", "fraud_review", "high")
_DOUBT = _outcome("undetermined", "human_review", "low")

# name, base case, claim changes, estimate text replacement or None, expected
_PERTURBATIONS: list[tuple[str, str, dict[str, Any], tuple[str, str] | None, dict[str, str]]] = [
    ("no-estimate", "CLM-SYN-001", {"drop": ".txt"}, None, _TO_A_PERSON),
    ("no-picture", "CLM-SYN-001", {"drop": ".svg"}, None, _TO_A_PERSON),
    ("no-description", "CLM-SYN-001", {"description": ""}, None, _TO_A_PERSON),
    ("missing-file", "CLM-SYN-001", {"add": "damage-gone.svg"}, None, _TO_A_PERSON),
    ("unreadable-estimate", "CLM-SYN-001", {}, ("Montant total TTC", "???"), _TO_A_PERSON),
    ("estimate-before-incident", "CLM-SYN-001", {}, ("2026-11-18", "2026-11-01"), _TO_FRAUD_REVIEW),
    ("inflated-amount", "CLM-SYN-001", {"amount": 5000}, None, _TO_FRAUD_REVIEW),
    ("before-policy", "CLM-SYN-001", {"date": "2025-12-01"}, None, _DOUBT),
    (
        "undamaged-picture",
        "CLM-SYN-001",
        {"drop": ".svg", "add": "damage-rear-view.svg"},
        None,
        _DOUBT,
    ),
    (
        "unknown-incident-type",
        "CLM-SYN-001",
        {"type": "flood"},
        None,
        _TO_A_PERSON,
    ),
]


def run_eval(cases_dir: Path, output: Path = REPO_ROOT / "results") -> dict[str, Any]:
    """Write results/metrics.json and return it."""
    claims = json.loads((cases_dir / "claims.json").read_text("utf-8"))
    labels = json.loads((cases_dir / "expected-results.json").read_text("utf-8"))
    schema = json.loads((REPO_ROOT / "contracts" / "evidence-store.schema.json").read_text("utf-8"))
    checker = Draft202012Validator(schema)
    clause_ids = set(re.findall(r"^## Clause (C-\d+)", CONTRACT_FILE.read_text("utf-8"), re.M))

    saved_runs_dir = pipeline.RUNS_DIR
    with tempfile.TemporaryDirectory() as temporary:
        work = Path(temporary)
        pipeline.RUNS_DIR = work / "runs"  # never mix these runs with the reviewer's queue
        try:
            official = [
                _run(cases_dir / "claims.json", label, checker, clause_ids) for label in labels
            ]
            perturbed = [
                _run(
                    _perturb(work, claims, name, base, change, edit), expected, checker, clause_ids
                )
                for name, base, change, edit, wanted in _PERTURBATIONS
                for expected in [{"claim_id": f"{base}-{name}", **wanted}]
            ]
            unseen, second = (
                [
                    _run(folder / "claims.json", label, checker, clause_ids)
                    for label in json.loads((folder / "expected-results.json").read_text("utf-8"))
                ]
                for folder in (_HOLDOUT, _SECOND)
            )
        finally:
            pipeline.RUNS_DIR = saved_runs_dir

    runs = official + perturbed + unseen + second
    times = sorted(run["ms"] for run in runs)
    metrics = {
        "protocol": __doc__[__doc__.index("Four groups") :].replace("\n", " ").strip(),
        "official_cases": _score(official),
        "perturbed_cases": _score(perturbed),
        "holdout_cases": {**_score(unseen), "fingerprint_sha256": _fingerprint(_HOLDOUT)},
        "second_set": {**_score(second), "fingerprint_sha256": _fingerprint(_SECOND)},
        "all_cases": {
            "count": len(runs),
            "without_valid_citation": sum(not r["citations_valid"] for r in runs),
            "evidence_store_schema_errors": sum(r["schema_errors"] for r in runs),
            "latency_ms_mean": round(statistics.mean(times), 1),
            "latency_ms_p95": times[min(len(times) - 1, round(0.95 * (len(times) - 1)))],
            "api_cost_per_claim": 0,
        },
        "extraction_on_sample_files": _extraction(),
        "not_measured": [
            "accuracy on real claims (every case is synthetic and written by us or the organisers)",
            "accuracy on unseen claims since the rules were changed on 11 December",
            "damage detection on real photos",
            "estimate reading beyond labelled lines of text (scans, tables, handwriting)",
            "whether a cited record supports the sentence that cites it",
        ],
        "cases": runs,
    }
    output.mkdir(parents=True, exist_ok=True)
    (output / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", "utf-8")
    return metrics


def _perturb(
    work: Path,
    claims: list[dict[str, Any]],
    name: str,
    base: str,
    change: dict[str, Any],
    edit: tuple[str, str] | None,
) -> Path:
    """A folder with one changed claim and copies of its files. The originals are not touched."""
    folder = work / name
    shutil.copytree(DATA_DIR / "sample-claim", folder)
    claim = copy.deepcopy(next(c for c in claims if c["claim_id"] == base))
    claim["claim_id"] = f"{base}-{name}"
    files = [Path(item).name for item in claim["attachments"]]
    files = [f for f in files if not ("drop" in change and f.endswith(change["drop"]))]
    claim["attachments"] = files + ([change["add"]] if "add" in change else [])
    for key in ("description", "date", "type"):
        if key in change:
            claim["incident"][key] = change[key]
    if "amount" in change:
        claim["estimated_amount_eur"] = change["amount"]
    if edit:
        path = folder / _ESTIMATE
        path.write_text(path.read_text("utf-8").replace(*edit), "utf-8")
    (folder / "claims.json").write_text(json.dumps([claim]), "utf-8")
    return folder / "claims.json"


def _run(
    source: Path, expected: dict[str, Any], checker: Draft202012Validator, clause_ids: set[str]
) -> dict[str, Any]:
    claim_id = expected["claim_id"]
    started = time.perf_counter()
    result = pipeline.run_claim(source, claim_id)
    elapsed = round((time.perf_counter() - started) * 1000, 1)
    store = json.loads((pipeline.RUNS_DIR / claim_id / "evidence-store.json").read_text("utf-8"))
    usable = {e["evidence_id"] for e in store["evidences"] if e["confidence"] > 0}
    required = set(expected.get("required_citations", []))
    return {
        "claim_id": claim_id,
        "expected": {key: expected[key] for key in _FIELDS},
        "actual": {key: getattr(result, key) for key in _FIELDS},
        "required_citations_present": required <= set(result.citations),
        "citations_valid": bool(result.citations) and set(result.citations) <= usable | clause_ids,
        "schema_errors": len(list(checker.iter_errors(store))),
        "ms": elapsed,
    }


def _fingerprint(folder: Path) -> str:
    """Changes when any case file or label changes."""
    digest = hashlib.sha256()
    for path in sorted(p for p in folder.rglob("*") if p.is_file()):
        digest.update(path.relative_to(folder).as_posix().encode() + b"\0" + path.read_bytes())
    return digest.hexdigest()


def _share(values) -> float:
    values = list(values)
    return round(sum(values) / len(values), 3)


def _score(runs: list[dict[str, Any]]) -> dict[str, Any]:
    flagged = [(r["expected"]["route"], r["actual"]["route"]) for r in runs]
    counts = {
        "true_positive": sum(e == a == "fraud_review" for e, a in flagged),
        "false_positive": sum(a == "fraud_review" != e for e, a in flagged),
        "false_negative": sum(e == "fraud_review" != a for e, a in flagged),
        "true_negative": sum("fraud_review" not in (e, a) for e, a in flagged),
    }
    found = counts["true_positive"] + counts["false_positive"]
    real = counts["true_positive"] + counts["false_negative"]
    precision = counts["true_positive"] / found if found else None
    recall = counts["true_positive"] / real if real else None
    return {
        "count": len(runs),
        "review_rate": _share(r["actual"]["route"] != "automatic" for r in runs),
        **{
            f"{key}_accuracy": _share(r["expected"][key] == r["actual"][key] for r in runs)
            for key in _FIELDS
        },
        "required_citations_present": _share(r["required_citations_present"] for r in runs),
        # the costly mistake: paying by itself a claim a person should have seen
        "wrong_automatic_payments": sum(
            r["actual"]["route"] == "automatic"
            and r["actual"]["coverage_decision"] == "covered"
            and (r["expected"]["route"], r["expected"]["coverage_decision"])
            != ("automatic", "covered")
            for r in runs
        ),
        "fraud_review": {
            **counts,
            "precision": precision,
            "recall": recall,
            "f1": 2 * precision * recall / (precision + recall) if precision and recall else None,
        },
    }


def _extraction() -> dict[str, str]:
    sample = DATA_DIR / "sample-claim"
    read = {}
    for record in extract_document(sample / _ESTIMATE):
        read.update(record.attributes)
    truth = {
        "amount_eur": 1850,
        "date": "2026-11-18",
        "zone": "aile avant gauche et portiere avant gauche",
    }
    drawings = {"left-side": True, "front-bumper": False, "rear-view": False}
    right = sum(
        extract_damage(sample / f"damage-{view}.svg")[0].attributes["damage_detected"] is wanted
        for view, wanted in drawings.items()
    )
    fields = sum(read.get(k) == v for k, v in truth.items())
    return {
        "estimate_fields_correct": f"{fields}/{len(truth)}",
        "drawings_correct": f"{right}/{len(drawings)}",
    }


if __name__ == "__main__":
    report = run_eval(DATA_DIR / "synthetic-dataset")
    print(json.dumps({k: v for k, v in report.items() if k != "cases"}, indent=2))
