"""Policy wording search for claimants: retrieval only, no model, no claim data.

It quotes the clauses that share words with the question and never says what applies to a claim.
"""

from __future__ import annotations

from pathlib import Path

from rank_bm25 import BM25Okapi

from reasoning.policy import _read_clauses, _words

_COMMON = set(
    [
        "a",
        "an",
        "and",
        "are",
        "be",
        "can",
        "do",
        "does",
        "for",
        "how",
        "i",
        "if",
        "in",
        "is",
        "it",
        "me",
        "my",
        "of",
        "on",
        "or",
        "the",
        "this",
        "to",
        "what",
        "when",
        "will",
        "with",
        "you",
        "your",
        "am",
        "was",
        "claim",
        "policy",
    ]
)


def _terms(text: str) -> list[str]:
    """Words that carry meaning, with a plural "s" dropped so "damages" finds "damage"."""
    return [w.removesuffix("s") for w in _words(text) if w not in _COMMON]


def search(question: str, contract: Path, limit: int = 2) -> list[dict[str, str]]:
    clauses = _read_clauses(contract)
    asked = _terms(question)
    if not clauses or not asked:
        return []
    texts = [_terms(f"{title} {text}") for _, title, text, _ in clauses]
    scores = BM25Okapi(texts).get_scores(asked)
    shared = [len(set(asked) & set(words)) for words in texts]
    best = sorted(range(len(clauses)), key=lambda i: (shared[i], scores[i]), reverse=True)
    return [
        {"clause_id": clauses[i][0], "title": clauses[i][1], "text": clauses[i][2]}
        for i in best[:limit]
        if shared[i]
    ]
