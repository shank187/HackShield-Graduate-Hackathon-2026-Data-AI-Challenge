# VeriClaim system design (2026-12-10)

Section 9 records the choices applied so far.

Related: `JUDGING.md` (judging checklist), `REPO.md` (folders), `ROADMAP.md` (what is next), `architecture.svg` (workflow diagram).

## 1. Requirements

**Does:** takes a car insurance claim, extracts evidence from at least two modalities, finds the policy clauses, scores fraud risk with reasons, and returns a cited decision or sends the claim to a person.

**Must:** be reproducible from the README; run without cloud accounts; reject invented citations; keep the adjudicator away from raw files; never state that fraud is proven; keep secrets out of Git.

**Constraints:** a two-day hackathon; synthetic data only; four labelled cases.

**Scale:** a demo with one user. Claims run synchronously. No queue, cache or replicas.

## 2. Components

```text
Browser -> Next.js -> FastAPI --+
                     CLI -------+-> pipeline.py
pipeline: intake -> specialists -> EvidenceStore -> reasoning -> EvidenceStore
          -> adjudicator -> citation validator -> result
Storage: runs/<claim_id>/ (files, records, trace)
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
- **Postgres** (`db/schema.sql`): tables prepared for users, claims and decisions, not read by the code yet. Today everything is files under `runs/`, and a reviewer's decision is a separate file that never overwrites the system's.
- **No vector database**: clauses are found by keyword search (BM25) over the one policy contract, with no embeddings.

- **Run records** (`runs/<claim_id>/`): `evidence-store.json`, `result.json`, `review.json` (what `GET /api/reviews/{id}` returns), `trace.jsonl`.

## 4. Decision rules (first match wins)

| # | Condition | Coverage | Route | Clauses |
| --- | --- | --- | --- | --- |
| 1 | invalid input | undetermined | human_review | none |
| 2 | no usable evidence of the incident type, or it disagrees with the claim | undetermined | human_review | none |
| 3 | mechanical failure, or no collision cover (a mechanical claim whose description names bodywork damage goes to a person instead) | not_covered | automatic | C-02 (no cover: C-01) |
| 4 | other incident type | undetermined | human_review | none |
| 5 | date, description, image or estimate missing, or any unusable file | undetermined | human_review | C-03 |
| 6 | contradiction that affects payment | undetermined | fraud_review | C-01, C-04 |
| 7 | incident outside policy dates | undetermined | human_review | C-01 |
| 8 | estimate not in EUR | undetermined | human_review | C-05 |
| 9 | the description, the estimate and the drawing's words name different parts or sides of the vehicle | undetermined | human_review | C-01 |
| 10 | no image shows damage | undetermined | human_review | C-01 |
| 11 | evidence for the payment below 0.5 confidence | undetermined | human_review | C-01 |
| 12 | amount payable above 5,000 EUR | undetermined | human_review | C-05 |
| 13 | otherwise | covered (estimate - deductible) | automatic | C-01, C-05 |

Rules 13, 5, 6 and 3 give the expected results for CLM-SYN-001 to 004 (run end to end by the evaluation harness). The order and the choices for rows 2, 4, 7, 8, 9, 10, 11 and 12, and "any unusable file" in row 5, are ours. Rule 1 lives in the pipeline; rules 2-13 in `adjudication/adjudicator.py`.

**Fraud values:** estimate dated before the incident 0.5; declared amount more than 10% from the estimate 0.4; a photo already sent with another claim 0.5; review threshold 0.4; sum capped at 1.

## 5. Web access and API

The project sheet asks for a claimant portal (send a claim, follow its status) and a reviewer portal (queue and decision).

```
browser ──> Next.js server ──> FastAPI (127.0.0.1 only) ──> runs/<claim_id>/
            keeps the secrets in HttpOnly cookies    checks them on every call
```

The API is the only place that grants access; hiding a page in the frontend protects nothing.

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/health`, `/api/policies` | anyone | liveness, fictional policy list |
| POST | `/api/claims` | anyone, rate limited | submit and run a claim; returns its access code once |
| GET | `/api/claims/{id}` | holder of that claim's code | claimant view, no fraud details |
| POST, DELETE | `/api/session` | reviewer password | sign in, sign out |
| GET | `/api/reviews`, `/api/reviews/{id}` | reviewer session | evidence, signals, citations |
| POST | `/api/reviews/{id}/decision` | reviewer session | decide a routed claim, once |

**Claim states:** sent → decided automatically, or under review → decided by a reviewer. The pipeline's records are never rewritten: the reviewer's decision is a separate file with its time and note, and the claimant never sees the note. Human review and fraud review look the same to the claimant.

| Threat | Control |
| --- | --- |
| Reading someone else's claim | 128-bit code per claim, only its hash stored; a wrong code answers like an unknown claim |
| Reaching review data without signing in | every review route requires the session, checked by the API; unknown or expired sessions are refused |
| No password configured | review access stays closed (12 characters minimum) |
| Guessing the password | 5 attempts per 5 minutes |
| Stealing a cookie with page scripts | HttpOnly, Secure cookies; the reviewer cookie is SameSite=Strict (the claimant's own page does show their access code) |
| Another site posting for the user | SameSite cookies and an origin check |
| Hostile uploads | type read from the bytes, 5 MB each, whole request limited, server-chosen names, uploads never served back |
| Leaking through errors | errors name the field and reason, never the value or a server path |

**Limits, to state in the report:** one shared reviewer password and no user accounts, so a decision is not tied to a person; claimants have no accounts and can file on any fictional policy; rate limits are in memory (one server, reset on restart) and sessions are kept in a file in the runs folder for 8 hours; the sign-in and submission limits are shared, so a flood from one visitor delays everyone; plain HTTP on localhost only, a real deployment needs HTTPS, and the Secure cookies were tried in Chrome only; no script-source Content Security Policy.

## 6. Failures

| Failure | Behaviour |
| --- | --- |
| Bad claim | `invalid_input`, person reviews |
| Unsupported file type | `invalid_input` record for that file, claim continues |
| File missing, unreadable or over 5 MB | `extraction_failed` record, claim continues |
| Unreadable image | `low_quality` record, person reviews |
| Extractor crashes | `extraction_failed` record, pipeline continues |
| Invented citation | rejected and logged, `citation_invalid`, person reviews |
| Language model unavailable | rules still decide; the reviewer is told why |

Uploads: type read from the bytes, size limits, server-chosen file names, uploaded SVG never shown as SVG.

Each step writes its duration and outcome to `runs/<claim_id>/trace.jsonl`; metrics come from it.

## 7. Trade-offs

| Choice | Gain | Cost |
| --- | --- | --- |
| Rules decide, a model only advises | explainable, testable, no key | less "AI" to show |
| Synchronous run | simple | would not suit slow models or load |
| BM25 plus rules | no downloads | may miss wording ("engine failure" vs "mechanical failure") |
| Basic image detection first | works offline | only fits the synthetic drawings; not real photos |
| Files in `runs/`, database later | simple, inspectable | one machine, no concurrent writers at scale |

## 8. Later

Background jobs for slow models, real authentication, real-photo damage detection, dense retrieval, claim history beyond reused photos.

## 9. Decided (2026-12-10)

1. The first adjudicator is rules, not an LLM.
2. The fraud values and the 10% tolerance in section 4.
3. `sample-claim/claim.json` has no incident type, so it goes to human review.
