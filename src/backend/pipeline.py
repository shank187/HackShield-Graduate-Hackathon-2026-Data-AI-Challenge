"""The coordinator: plain code that runs every step in order.

Signatures are fixed by docs/CONTRACT.md.

Every run leaves its records in runs/<claim_id>/: evidence-store.json, result.json, review.json
(what the reviewer screen shows) and trace.jsonl, one line per step with its duration and
outcome.

A step that fails never ends in a guess: the claim goes to a person. NotImplementedError is
the exception and passes through, so unfinished stubs stay visible.
"""

from __future__ import annotations

import json
import re
import sys
import time
from collections.abc import Callable
from functools import partial
from pathlib import Path
from typing import Any

from adjudication.adjudicator import adjudicate, deciding_rule
from adjudication.decision import build_result
from adjudication.validator import validate_decision
from errors import CitationInvalid, InvalidInput
from intake.router import route_domain
from intake.validate import classify, load_claim
from models import (
    Attachment,
    Claim,
    ClauseHit,
    Consistency,
    Decision,
    ErrorState,
    Evidence,
    EvidenceStore,
    Finding,
    Fraud,
    Result,
    SourceType,
)
from output.review import build_review
from reasoning.consistency import run_checks, summarize
from reasoning.fraud import score_fraud
from reasoning.policy import retrieve_clauses
from settings import CONTRACT_FILE, RUNS_DIR
from specialists import history
from specialists.damage import extract_damage, preview_png
from specialists.document import extract_document
from specialists.form import extract_form
from store import build_store

_IMAGE_KINDS = {"svg", "png", "jpg", "jpeg", "image", "photo"}


class _Refused(Exception):
    """A reader's output was not usable. The message is ours, so it is safe to show."""


class _Trace:
    """Times each step and keeps how it ended."""

    def __init__(self) -> None:
        self.events: list[dict[str, Any]] = []

    def run(self, step: str, function: Callable[..., Any], *args: Any) -> Any:
        started = time.perf_counter()
        try:
            value = function(*args)
        except Exception as error:
            # Only our own messages are logged: another error may print server paths.
            ours = isinstance(error, CitationInvalid | InvalidInput | _Refused)
            detail = str(error)[:300] if ours else None
            self._add(step, started, type(error).__name__, detail)
            raise
        self._add(step, started, "ok")
        return value

    def _add(self, step: str, started: float, outcome: str, detail: str | None = None) -> None:
        milliseconds = round((time.perf_counter() - started) * 1000, 2)
        event = {"step": step, "ms": milliseconds, "outcome": outcome}
        self.events.append(event | ({"detail": detail} if detail else {}))


def run_claim(source: Path, claim_id: str) -> Result:
    """Run one claim. A failing step becomes an error record, never a crash.

    NotImplementedError must pass through, so unfinished stubs stay visible.
    """
    trace = _Trace()
    store = _empty_store(claim_id)
    findings: list[Finding] = []
    claim: Claim | None = None
    rule: str | None = None
    try:
        claim = trace.run("intake", load_claim, source, claim_id)
    except Exception as error:
        reason = str(error) if isinstance(error, InvalidInput) else "the claim could not be read"
        decision = _to_a_person(f"The claim cannot be processed: {reason}.", "invalid_input")
    else:
        try:
            trace.run("route", route_domain, claim)
            classification = trace.run("classify", classify, claim)
            store = trace.run("store", build_store, claim, _extract(claim, trace))
            findings = trace.run("consistency", run_checks, store, classification)
            fraud = trace.run("fraud", score_fraud, store, findings)
            consistency = trace.run("summary", summarize, findings)
            store = EvidenceStore.model_validate(
                store.model_dump() | {"fraud": fraud, "consistency": consistency}
            )
            clauses = _clauses(store, findings, trace)
            decision = trace.run(
                "decide", adjudicate, store, classification, findings, clauses, store.fraud
            )
            trace.run("citations", validate_decision, decision, store, CONTRACT_FILE)
            rule = deciding_rule(store, classification, findings, clauses, store.fraud)
        except NotImplementedError:
            raise
        except CitationInvalid as error:
            # The findings and the score that failed the check are not shown as if they held.
            store, findings = _without_conclusions(store), []
            decision = _to_a_person(f"A citation was rejected: {error}.", "citation_invalid")
        except Exception:
            store, findings = _without_conclusions(store), []
            decision = _to_a_person(
                "A processing step failed, so a person must handle this claim.",
                "needs_human_review",
            )
    result = trace.run("result", build_result, store, findings, decision)
    _save(claim_id, claim, store, findings, result, trace, rule)
    return result


def hand_to_person(source: Path, claim_id: str) -> None:
    """Last resort when the run itself crashed: the claim still reaches a reviewer."""
    try:
        claim = load_claim(source, claim_id)
    except Exception:
        claim = None
    store = _empty_store(claim_id)
    decision = _to_a_person(
        "Automatic processing failed, so a person must handle this claim.", "needs_human_review"
    )
    _save(claim_id, claim, store, [], build_result(store, [], decision), _Trace(), None)


def _extract(claim: Claim, trace: _Trace) -> list[Evidence]:
    records = _read("form", "claim form", "form", trace, extract_form, claim)
    for attachment in claim.attachments:
        records += _from_file(attachment, {record.evidence_id for record in records}, trace)
    seen = partial(history.reused, runs=RUNS_DIR)
    records += _read("history", "earlier claims", "image", trace, seen, claim)
    return records


def _from_file(attachment: Attachment, taken: set[str], trace: _Trace) -> list[Evidence]:
    name = attachment.path.name
    kind = (
        attachment.detected_type
        or attachment.declared_type
        or attachment.path.suffix.removeprefix(".")
    ).lower()
    is_image = kind in _IMAGE_KINDS
    source_type: SourceType = "image" if is_image else "pdf"
    if attachment.problem:
        state = attachment.problem_state or "extraction_failed"
        return [Evidence.error(name, source_type, state, attachment.problem)]
    step, extractor = ("image", extract_damage) if is_image else ("document", extract_document)
    records = _read(step, name, source_type, trace, extractor, attachment.path)
    if any(not r.is_error and r.evidence_id in taken for r in records):
        # Two files giving the same fact cannot both be cited, and choosing one would be a guess.
        detail = "it repeats a fact that another file already gave"
        return [Evidence.error(name, source_type, "needs_human_review", detail)]
    return records


def _read(
    step: str,
    name: str,
    source_type: SourceType,
    trace: _Trace,
    extractor: Callable[[Any], list[Evidence]],
    argument: Any,
) -> list[Evidence]:
    """Run one extractor. A crash is recorded against its input and the others still run."""
    try:
        return trace.run(step, _checked, extractor, argument)
    except NotImplementedError:
        raise
    except Exception as error:
        detail = f"the {step} reader failed"
        if isinstance(error, _Refused):
            detail = f"the {step} reader's output was refused, {error}"
        return [Evidence.error(name, source_type, "extraction_failed", detail)]


def _checked(extractor: Callable[[Any], list[Evidence]], argument: Any) -> list[Evidence]:
    """The records of one input, refused here if they would break a later step.

    The round trip through JSON refuses what cannot be saved, such as a NumPy number.
    """
    output = extractor(argument)
    try:
        records = [Evidence.model_validate_json(r.model_dump_json()) for r in output]
    except Exception as error:
        raise _Refused("it is not a list of evidence that can be saved as JSON") from error
    ids = [r.evidence_id for r in records if not r.is_error]
    if len(ids) != len(set(ids)):
        raise _Refused("it gave the same fact twice")
    if any(i.startswith("ev-policy-") for i in ids):
        raise _Refused("only the policy file may give policy facts")
    return records


def _clauses(store: EvidenceStore, findings: list[Finding], trace: _Trace) -> list[ClauseHit]:
    """Supporting text only: the rules name their own clauses, so a failure does not block."""
    try:
        hits = trace.run("clauses", retrieve_clauses, store, findings, CONTRACT_FILE)
        found = ", ".join(f"{hit.clause_id} ({hit.source})" for hit in hits)
        trace.events[-1]["detail"] = found
        return hits
    except NotImplementedError:
        raise
    except Exception:
        return []


def _empty_store(claim_id: str) -> EvidenceStore:
    return EvidenceStore(
        claim_id=claim_id or "unknown",
        domain="auto",
        evidences=[],
        fraud=Fraud(score=0.0, signals=[]),
        consistency=Consistency(status="consistent", issues=[]),
    )


def _without_conclusions(store: EvidenceStore) -> EvidenceStore:
    """Keep the evidence; drop the score and consistency result."""
    return _empty_store(store.claim_id).model_copy(update={"evidences": store.evidences})


def _to_a_person(explanation: str, state: ErrorState) -> Decision:
    return Decision(
        coverage_decision="undetermined",
        route="human_review",
        fraud_risk="unknown",
        confidence=0.0,
        explanation=explanation,
        error_state=state,
    )


def _save_previews(claim: Claim | None, folder: Path) -> None:
    """A PNG of each picture, so the browser never renders an uploaded file itself."""
    for attachment in claim.attachments if claim else []:
        if attachment.problem or attachment.detected_type not in _IMAGE_KINDS:
            continue
        if (png := preview_png(attachment.path)) is not None:
            folder.mkdir(exist_ok=True)
            (folder / f"{attachment.path.stem}.png").write_bytes(png)


def _save(
    claim_id: str,
    claim: Claim | None,
    store: EvidenceStore,
    findings: list[Finding],
    result: Result,
    trace: _Trace,
    rule: str | None,
) -> None:
    """Write the run's records. A claim id that could leave runs/ is never used as a folder."""
    if not re.fullmatch(r"[A-Za-z0-9-]+", claim_id):
        return
    folder = RUNS_DIR / claim_id
    try:
        records = {
            "evidence-store.json": store.to_schema_dict(),
            "result.json": result.model_dump(mode="json"),
            "review.json": build_review(claim, store, findings, result, CONTRACT_FILE, rule),
        }
        folder.mkdir(parents=True, exist_ok=True)
        for name, content in records.items():
            text = json.dumps(content, indent=2, ensure_ascii=False)
            (folder / name).write_text(text + "\n", "utf-8")
        lines = "".join(json.dumps(event, ensure_ascii=False) + "\n" for event in trace.events)
        (folder / "trace.jsonl").write_text(lines, "utf-8")
        _save_previews(claim, folder / "previews")
        if claim:
            history.save(claim, folder)
    except OSError as error:  # the decision still stands; losing the log must not lose it
        print(f"could not save the records of {claim_id}: {error.strerror}", file=sys.stderr)
