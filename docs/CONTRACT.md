# Team contract, v1.0 (2026-12-10)

Agreement between **Aymane** (`@shank187`) and **Achraf** (`@achrafOuk`). In force since 2026-12-10 so that work can continue; Achraf has not reviewed it yet.
It changes through a pull request with the version bumped and tests updated; tell the other developer.

## 1. Ownership

| Aymane | Achraf | Both |
| --- | --- | --- |
| `main.py`, `cli.py`, `pipeline.py`, `store.py`, `llm.py` | `specialists/`, `reasoning/` | `models.py`, `errors.py` |
| `intake/validate.py`, `adjudication/`, `output/` | `intake/router.py`, `evaluation/`, `config/` | this file, `pyproject.toml`, `uv.lock` |
| `src/frontend/`, `db/`, `compose.yaml`, Dockerfiles | tests of Achraf's modules | `settings.py`, `README.md`, `results/` |

Edit only your files. Need a change in the other's file? Ask, or open a pull request for the owner to review.

On 2026-12-10 at about 20:40, with the deadline close, Aymane wrote the baselines for `specialists/document.py`, `specialists/damage.py`, `reasoning/` and `evaluation/`. `specialists/form.py` is Achraf's; Aymane then rewrote its record texts as sentences. Ownership above is unchanged.

## 2. Function signatures

All paths are relative to `src/backend/`. Types come from `models.py`.

| Module | Signature |
| --- | --- |
| `intake/validate.py` | `load_claim(path, claim_id=None) -> Claim`, `classify(claim) -> Classification` |
| `intake/router.py` | `route_domain(claim) -> "auto"` |
| `specialists/form.py` | `extract_form(claim) -> list[Evidence]` |
| `specialists/document.py` | `extract_document(path) -> list[Evidence]` |
| `specialists/damage.py` | `extract_damage(path) -> list[Evidence]` |
| `store.py` | `build_store(claim, evidences) -> EvidenceStore` |
| `reasoning/consistency.py` | `run_checks(store, classification) -> list[Finding]`, `summarize(findings) -> Consistency` |
| `reasoning/fraud.py` | `score_fraud(store, findings) -> Fraud` |
| `reasoning/policy.py` | `retrieve_clauses(store, findings, contract) -> list[ClauseHit]` |
| `adjudication/adjudicator.py` | `adjudicate(store, classification, findings, clauses, fraud) -> Decision` |
| `adjudication/validator.py` | `validate_decision(decision, store, contract) -> None` |
| `adjudication/decision.py` | `build_result(store, findings, decision) -> Result` |
| `pipeline.py` | `run_claim(source, claim_id) -> Result` |
| `evaluation/harness.py` | `run_eval(cases_dir) -> dict` |

`run_claim` turns a failing step into an error record, but lets `NotImplementedError` through, so unfinished stubs stay visible.

## 3. Evidence records

`tests/fixtures/syn_001_store.json` is the example to match: Achraf's extractors reproduce its form, document and image ids and attributes; Aymane builds the `ev-policy-*` records.
The image confidence and area in it are hand-written examples, not measurements.

| Id | `attributes` |
| --- | --- |
| `ev-form-incident-date`, `-type`, `-description`, `ev-form-declared-amount` | `field`, `value` |
| `ev-pdf-estimate-amount` | `amount_eur`, `currency` |
| `ev-pdf-estimate-date` | `date` |
| `ev-pdf-estimate-zone` | `zone` |
| `ev-image-<view>-damage` or `-clear` | `view`, `damage_detected`, `bbox`, `area_ratio`, `method`; a real photo may add `model`, `model_threshold`, `detections` or `detections_state` (suggestions only, no rule reads them; client in `specialists/damage_model.py`, added by Aymane) |
| `ev-policy-coverage`, `-collision-coverage`, `-deductible`, `-dates` | policy fields |
| `ev-error-<file-name>` (confidence 0, never citable) | `error_state`, `file`, `detail` |

- `source_ref` is `<file>#<location>`. For form fields use `f"{claim.source_ref}/incident/date"`.
- A failed input becomes an error record; nothing is dropped. Make it with `Evidence.error(file_name, source_type, error_state, detail)`.
- An unusable attachment (not found, unreadable, unsupported type, over 5 MB) keeps the claim valid: `Attachment.problem` says why, and the pipeline makes an error record with `Attachment.problem_state` (`invalid_input` for an unsupported type, else `extraction_failed`). Extractors only receive attachments with no problem.
- Intake rejects the claim for: a `claim_id` with other than letters, digits and `-`; an unknown policy cover; one policy date without the other, or dates reversed.
- If two file names give the same error id, `build_store` adds `-2`, `-3`.
- An error record's `source_type` is what the file would have produced: estimate -> `pdf`, image -> `image`. For an unusable file use `declared_type`, else the extension (it only labels the error, it never picks a parser).
- Build test claims with `load_claim(CLAIMS_FILE, "CLM-SYN-001")`, not `Claim(...)`.
- Paths and fraud values come from `settings.py` (`CONTRACT_FILE`, `load_fraud_config()`); do not rebuild them.

## 4. Findings

Only `reasoning/consistency.py` creates them.

| Code | Kind | When |
| --- | --- | --- |
| `DATE_ORDER` | contradiction | estimate dated before the incident |
| `AMOUNT_MISMATCH` | contradiction | declared amount differs from the estimate by more than the tolerance |
| `ZONE_MISMATCH` | contradiction, never affects payment or the score | the description, the estimate and the drawing's `caption` name different parts or sides of the vehicle |
| `MISSING_DESCRIPTION`, `MISSING_IMAGE`, `MISSING_ESTIMATE` | missing | no usable evidence |
| `OUT_OF_POLICY_DATES` | condition | incident outside the policy dates |

`affects_payment` is true only for contradictions on a `collision_damage` claim, so CLM-SYN-004 is not scored as fraud.

## 5. Fraud and decisions

- Values live in `config/fraud.json`. Score: sum of weights for payment-affecting findings, capped at 1.
- Every weight is at least the review threshold, so one payment-affecting contradiction always means fraud review (tested).
- A signal reads `CODE: reason [ev-id, ev-id] (rule)`.
- Risk: `low` if the claim is excluded; `unknown` if evidence is missing or unusable, or the incident type has no rule; `high` at or above the threshold; else `low`.
- The adjudicator reads these attributes: `value` of `ev-form-incident-date` (ISO date) and `-description`, `amount_eur` and `currency` of `ev-pdf-estimate-amount`, `damage_detected` of images (a real boolean).
- A claim is paid automatically only if that evidence has at least 0.5 confidence (`settings.py`).
- `adjudicate` raises `CitationInvalid` for a finding that cites unknown evidence, a payment-affecting finding without usable evidence, or a score at the threshold with no payment-affecting finding. The pipeline turns it into `citation_invalid` and human review.
- Decision rules and their order: `SYSTEM_DESIGN.md` section 4.
- Citations are existing evidence ids (not error records) and clause ids from the policy file.

## 6. Decided, still open to Achraf's review

Rules (not an LLM) as the first adjudicator; the values in `config/fraud.json`; the demo claim (no incident type) goes to human review.

## Draft letter

`output/letter.py`: `draft_letter(result, decision=None) -> str`. Reviewer reads only: `GET /api/reviews[/{id}]` adds `letter` unless the claim is withdrawn. It is never sent, and a waiting claim reads the same in both reviews.

`specialists/damage.py` also gives a drawing's image record a `caption` (the words written in it); photos have none.
