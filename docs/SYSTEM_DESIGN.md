# VeriClaim system design (2026-12-10)

Section 9 records the choices applied so far.

Related: `JUDGING.md` (judging checklist), `REPO.md` (folders and owners), `architecture.png` (target picture).

## 1. Requirements

**Does:** takes a car insurance claim, extracts evidence from at least two modalities, finds the policy clauses, scores fraud risk with reasons, and returns a cited decision or sends the claim to a person.

**Must:** be reproducible from the README; run without cloud accounts; reject invented citations; keep the adjudicator away from raw files; never state that fraud is proven; keep secrets out of Git.

**Constraints:** two developers; submit Dec 10 by 22:00 (deadline Dec 11 00:00); synthetic data only; four labelled cases.

**Scale:** a demo with one user. Claims run synchronously. No queue, cache or replicas.

## 2. Components

```text
Browser -> Next.js -> FastAPI --+
                     CLI -------+-> pipeline.py
pipeline: intake -> specialists -> EvidenceStore -> reasoning -> EvidenceStore
          -> adjudicator -> citation validator -> result
Storage: runs/<claim_id>/ (files, trace) and Postgres (web records)
```

| Component | In | Out |
| --- | --- | --- |
| Intake | claim file or web form | validated claim, or `invalid_input` |
| Specialists | one raw input each | evidence records |
| EvidenceStore | evidence records | typed document matching `contracts/evidence-store.schema.json` |
| Policy reasoner | store, clause file | candidate clauses |
| Consistency | store | findings (contradiction, missing, condition) |
| Fraud | store, findings | score and signals |
| Adjudicator | store, findings, clauses | coverage, route, citations |
| Validator | decision, store, clauses | accepted, or `citation_invalid` |

## 3. Data

- **Evidence:** `evidence_id` (`ev-<source>-<subject>`), `source_type`, `claim`, `confidence`, `source_ref`, `attributes`. Rules read `attributes`, never free text.
- **Result:** claim ID, decision, route, fraud score and risk, signals, eligible amount, citations, confidence, explanation, error state.
- **Postgres** (`db/schema.sql`): users, policies, claims, attachments, decisions, reviews. A reviewer's decision is a new row; the system decision is never overwritten.

- **Run records** (`runs/<claim_id>/`): `evidence-store.json`, `result.json`, `review.json` (what `GET /api/reviews/{id}` returns), `trace.jsonl`.

## 4. Decision rules (first match wins)

| # | Condition | Coverage | Route | Clauses |
| --- | --- | --- | --- | --- |
| 1 | invalid input | undetermined | human_review | none |
| 2 | no usable evidence of the incident type, or it disagrees with the claim | undetermined | human_review | none |
| 3 | mechanical failure, or no collision cover | not_covered | automatic | C-02 (no cover: C-01) |
| 4 | other incident type | undetermined | human_review | none |
| 5 | date, description, image or estimate missing, or any unusable file | undetermined | human_review | C-03 |
| 6 | contradiction that affects payment | undetermined | fraud_review | C-01, C-04 |
| 7 | incident outside policy dates | undetermined | human_review | C-01 |
| 8 | estimate not in EUR | undetermined | human_review | C-05 |
| 9 | no image shows damage | undetermined | human_review | C-01 |
| 10 | evidence for the payment below 0.5 confidence | undetermined | human_review | C-01 |
| 11 | otherwise | covered (estimate - deductible) | automatic | C-01, C-05 |

Rules 11, 5, 6 and 3 give the expected results for CLM-SYN-001 to 004 (tested on hand-written extractor output, not yet end to end). The order and the choices for rows 2, 4, 7, 8, 9 and 10, and "any unusable file" in row 5, are ours. Rule 1 lives in the pipeline; rules 2-11 in `adjudication/adjudicator.py`.

**Fraud values:** estimate dated before the incident 0.5; declared amount more than 10% from the estimate 0.4; review threshold 0.4; sum capped at 1.

## 5. API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | exists today |
| POST | `/api/claims` | submit and run a claim |
| GET | `/api/claims/{id}` | claimant view, no fraud details |
| GET | `/api/reviews` | review queues |
| GET | `/api/reviews/{id}` | evidence, signals, citations |
| POST | `/api/reviews/{id}/decision` | reviewer decision (cut first if late) |

No real login: a demo role selector, stated as a limit.

## 6. Failures

| Failure | Behaviour |
| --- | --- |
| Bad claim | `invalid_input`, person reviews |
| Unsupported file type | `invalid_input` record for that file, claim continues |
| File missing, unreadable or over 5 MB | `extraction_failed` record, claim continues |
| Unreadable image | `low_quality` record, person reviews |
| Extractor crashes | `extraction_failed` record, pipeline continues |
| Invented citation | rejected and logged, `citation_invalid`, person reviews |
| LLM unavailable (later) | rules still decide |

Uploads: type read from the bytes, size limits, server-chosen file names, uploaded SVG never shown as SVG.

Each step writes its duration and outcome to `runs/<claim_id>/trace.jsonl`; metrics come from it.

## 7. Trade-offs

| Choice | Gain | Cost |
| --- | --- | --- |
| Rules decide, LLM only later | explainable, testable, no key | less "AI" to show |
| Synchronous run | simple | would not suit slow models or load |
| BM25 plus rules | no downloads | may miss wording ("engine failure" vs "mechanical failure") |
| Basic image detection first | works offline | only fits the synthetic drawings; not real photos |
| Postgres now, Supabase later | reproducible | needs Docker for the web app |

## 8. Later

Background jobs for slow models, real authentication, real-photo damage detection, dense retrieval, claim history for fraud checks.

## 9. Decided (2026-12-10, still open to Achraf's review)

1. The first adjudicator is rules, not an LLM.
2. The fraud values and the 10% tolerance in section 4.
3. `sample-claim/claim.json` has no incident type, so it goes to human review.
