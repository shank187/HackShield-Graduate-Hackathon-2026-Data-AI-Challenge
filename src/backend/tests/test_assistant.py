"""The reviewer's assistant: it quotes the claim's records, cites only what exists, and abstains."""

from __future__ import annotations

import io
import json
import re
import urllib.error
import urllib.request
from pathlib import Path

import pytest

import access
import llm
import pipeline
from adjudication.adjudicator import RULES
from output.assistant import answer, grounded, suggest
from settings import CLAIMS_FILE


@pytest.fixture
def review(tmp_path, monkeypatch):
    monkeypatch.setattr(pipeline, "RUNS_DIR", tmp_path)
    pipeline.run_claim(CLAIMS_FILE, "CLM-SYN-003")
    return json.loads((tmp_path / "CLM-SYN-003" / "review.json").read_text("utf-8"))


@pytest.mark.parametrize(
    ("question", "topic"),
    [
        ("Why was this sent to fraud review?", "why"),
        ("How much is payable?", "amount"),
        ("What is missing?", "missing"),
        ("Explain the fraud score", "fraud"),
        ("What should I check?", "check"),
        ("Which clause applies?", "clause"),
        ("What does the photo show?", "photo"),
        ("Pourquoi ?", "why"),
        # the starter buttons of the screen
        ("Why fraud review?", "why"),
        ("Which records disagree?", "fraud"),
        ("Why does a person have to decide?", "why"),
        ("Why was it decided automatically?", "why"),
    ],
)
def test_every_citation_exists(review, question, topic):
    reply = answer(review, question)
    known = {e["evidence_id"] for e in review["evidences"]}
    known |= {c["clause_id"] for c in review["clauses"]}
    assert reply["topic"] == topic
    assert reply["parts"]
    assert all(set(part["citations"]) <= known and part["text"] for part in reply["parts"])


def test_suggestions_follow_the_claim_and_what_was_asked(review):
    first = suggest(review)
    assert first[:2] == ["Why was this sent to fraud review?", "Which dates are in conflict?"]
    after = suggest(review, tuple(first))
    assert after and not set(after) & set(first)
    for question in first + after:
        assert answer(review, question)["parts"][0]["citations"], question


def test_it_does_not_guess(review):
    reply = answer(review, "capital of Peru zzz")
    assert reply["parts"][0]["citations"] == []
    assert "do not answer" in reply["parts"][0]["text"]


def test_the_fraud_answer_never_claims_proof(review):
    text = " ".join(part["text"] for part in answer(review, "is it fraud?")["parts"])
    assert "not proof of fraud" in text


def test_the_review_says_which_rule_decided(review):
    assert review["rule"] == "contradiction"
    assert review["fraud_threshold"] == 0.4


@pytest.mark.parametrize(
    ("number", "rule"), [(1, "covered"), (2, "incomplete"), (3, "contradiction"), (4, "excluded")]
)
def test_each_official_case_names_its_rule(tmp_path, monkeypatch, number, rule):
    monkeypatch.setattr(pipeline, "RUNS_DIR", tmp_path)
    claim_id = f"CLM-SYN-00{number}"
    pipeline.run_claim(CLAIMS_FILE, claim_id)
    assert json.loads((tmp_path / claim_id / "review.json").read_text("utf-8"))["rule"] == rule


@pytest.mark.parametrize(
    ("text", "accepted"),
    [
        ("The estimate is 1850 EUR [ev-a].", True),
        ("The estimate is 1,850 EUR [ev-a].", True),
        ("The estimate is 2500 EUR [ev-a].", False),  # a number no record holds
        ("The estimate is 1850 EUR [ev-invented].", False),
        ("The estimate is 1850 EUR.", False),  # no citation
    ],
)
def test_a_model_summary_must_be_grounded(text, accepted):
    assert grounded(text, "- The repair estimate is 1850 EUR. [ev-a]", {"ev-a"}) is accepted


def test_a_model_that_fails_leaves_the_records(review, monkeypatch):
    monkeypatch.setenv("LLM_BASE_URL", "http://127.0.0.1:9")
    monkeypatch.setenv("LLM_MODEL", "none")
    reply = answer(review, "Why this route?")
    assert reply["summary"] is None and reply["parts"]


def test_a_model_answers_from_all_the_records_and_cites_them(review, monkeypatch):
    monkeypatch.delenv("LLM_BASE_URL", raising=False)
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.setenv("LLM_MODEL", "some-model")
    prompts = []
    clause = review["clauses"][0]["clause_id"]
    reply_json = json.dumps([{"sentence": "A person decides", "sources": [clause]}])
    monkeypatch.setattr(llm, "complete", lambda p, **_: prompts.append(p) or reply_json)
    reply = answer(review, "capital of Peru zzz")
    assert reply["summary"]["citations"] == [clause] and reply["summary"]["local"] is False
    assert all(e["evidence_id"] in prompts[0] for e in review["evidences"])


def test_a_model_sentence_without_a_source_is_discarded(review, monkeypatch):
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.setenv("LLM_MODEL", "some-model")
    clause = review["clauses"][0]["clause_id"]
    reply_json = json.dumps(
        [{"sentence": "Sourced", "sources": [clause]}, {"sentence": "Bare", "sources": []}]
    )
    monkeypatch.setattr(llm, "complete", lambda p, **_: reply_json)
    assert answer(review, "why?")["summary"] is None


def test_the_gemini_key_travels_in_a_header(monkeypatch):
    monkeypatch.delenv("LLM_BASE_URL", raising=False)
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.setenv("LLM_MODEL", "some-model")
    sent = []

    def reply(request, timeout):
        sent.append(request)
        body = {"candidates": [{"content": {"parts": [{"text": "hi"}]}}]}
        return io.BytesIO(json.dumps(body).encode())

    monkeypatch.setattr(llm.urllib.request, "urlopen", reply)
    assert llm.complete("question") == "hi"
    assert "test-key" not in sent[0].full_url
    assert sent[0].get_header("X-goog-api-key") == "test-key"


@pytest.mark.parametrize(("failures", "answered"), [(1, True), (2, False)])
def test_a_busy_provider_is_tried_once_more(monkeypatch, failures, answered):
    access.model_calls.clear()
    monkeypatch.delenv("LLM_BASE_URL", raising=False)
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.setenv("LLM_MODEL", "some-model")
    monkeypatch.setattr(llm.time, "sleep", lambda _: None)
    calls = []

    def reply(request, timeout):
        calls.append(request)
        if len(calls) <= failures:
            raise urllib.error.HTTPError(request.full_url, 503, "busy", {}, None)
        body = {"candidates": [{"content": {"parts": [{"text": "hi"}]}}]}
        return io.BytesIO(json.dumps(body).encode())

    monkeypatch.setattr(llm.urllib.request, "urlopen", reply)
    if answered:
        assert llm.complete("question") == "hi"
    else:
        with pytest.raises(llm.Unavailable, match="busy"):
            llm.complete("question")
    assert len(calls) == 2


def test_the_screen_lists_the_rules_the_adjudicator_runs():
    """components/review/decision-path.tsx repeats the rule names; keep the two together."""
    screen = Path(__file__).parents[2] / "frontend/components/review/decision-path.tsx"
    if not screen.is_file():
        pytest.skip("the frontend is not next to the backend here")
    listed = re.findall(r'^  \["(\w+)",', screen.read_text("utf-8"), re.MULTILINE)
    assert listed == [rule.__name__.removeprefix("_") for rule in RULES]


def _gemini_that_fails(monkeypatch, code):
    access.model_calls.clear()
    monkeypatch.delenv("LLM_BASE_URL", raising=False)
    monkeypatch.setenv("LLM_MODEL", "a-model")
    monkeypatch.setenv("LLM_API_KEY", "not-a-key")

    def refuse(request, timeout):
        raise urllib.error.HTTPError(request.full_url, code, "no", {}, None)

    monkeypatch.setattr(urllib.request, "urlopen", refuse)


def test_a_provider_limit_is_explained_and_the_records_still_answer(review, monkeypatch):
    _gemini_that_fails(monkeypatch, 429)
    reply = answer(review, "Why was this sent to fraud review?")
    assert reply["summary"] is None and "usage limit" in reply["notice"]
    assert reply["parts"][0]["citations"]


def test_too_many_questions_stop_before_the_provider(review, monkeypatch):
    _gemini_that_fails(monkeypatch, 500)
    while access.model_calls.take():
        pass
    assert "Too many" in answer(review, "How much is payable?")["notice"]
    access.model_calls.clear()


def test_records_only_never_calls_a_model(review, monkeypatch):
    _gemini_that_fails(monkeypatch, 500)
    reply = answer(review, "How much is payable?", use_model=False)
    assert reply["summary"] is None and reply["notice"] is None


def test_a_follow_up_is_sent_with_what_was_asked_before(review, monkeypatch):
    seen = []
    monkeypatch.setattr(llm, "model_name", lambda: "a-model")
    monkeypatch.setattr(llm, "complete", lambda prompt, **_: seen.append(prompt) or "[]")
    answer(review, "And the amounts?", earlier=("Which dates are in conflict?",))
    assert "Which dates are in conflict?" in seen[0] and seen[0].endswith("And the amounts?")
