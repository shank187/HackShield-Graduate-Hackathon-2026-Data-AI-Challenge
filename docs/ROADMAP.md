# Roadmap, 2026-12-10 (Morocco time)

Submit at **22:00**; the deadline is 00:00. Times below are proposals until both of us agree.
Ownership and function signatures: `CONTRACT.md` (this file does not change them).

## Tasks

A box is ticked when the work is merged into `BRANCH_Leetdata`. Tick your own in the same pull request.

### Aymane

- [x] Repository setup, team contract, system design, Docker setup, CI
- [x] Intake: read and validate claims (`intake/validate.py`)
- [x] Evidence store (`store.py`)
- [x] Decision rules (`adjudication/adjudicator.py`)
- [x] Citation validator (`adjudication/validator.py`)
- [ ] Reviewer screen on sample data (built locally, not merged)
- [ ] Final result builder (`adjudication/decision.py`)
- [ ] Pipeline (`pipeline.py`)
- [ ] Command line (`cli.py`)
- [ ] API (`main.py`)
- [ ] Client submit page
- [ ] Reviewer screen on real data
- [ ] README, `results/example-decision.json`, PDF layout

### Achraf

- [ ] Form extractor (`specialists/form.py`)
- [ ] Estimate extractor (`specialists/document.py`)
- [ ] Photo extractor (`specialists/damage.py`)
- [ ] Consistency checks (`reasoning/consistency.py`)
- [ ] Fraud score (`reasoning/fraud.py`)
- [ ] Policy clauses (`reasoning/policy.py`)
- [ ] Evaluation and new test cases (`evaluation/harness.py`)

### Both

- [ ] The 4 official cases and 1 perturbed case run end to end
- [ ] Report sections
- [ ] Demo rehearsal

## Checkpoints

| By | Aymane | Achraf | Done when |
| --- | --- | --- | --- |
| 13:15 | send the contract | read `CONTRACT.md`, say what must change | both agree |
| 15:00 | `adjudication/decision.py`, `pipeline.py` (tested with stand-in extractors) | `specialists/form.py`, `document.py`, `damage.py` + tests | extractors reproduce the ids in `tests/fixtures/syn_001_store.json` |
| 17:00 | `cli.py`, API (`/api/claims`, `/api/reviews`) | `reasoning/consistency.py`, `fraud.py`, `policy.py` + tests | each function returns what section 2 says |
| 18:00 | integrate | fix what integration finds | the 4 official cases and 1 perturbed case pass |
| 19:30 | client submit page, reviewer screen on real data | `evaluation/harness.py`, cases not used for tuning | `results/metrics.json` exists |
| 21:00 | README, `results/example-decision.json`, PDF layout | own report section | every number comes from a real run |
| 22:00 | final checks | demo rehearsal (5 to 8 minutes) | `BRANCH_Leetdata` holds everything |

If the 15:00 files are not pushed, we decide together who writes simple versions.

## Shared

- Files owned by both: `models.py`, `errors.py`, `settings.py`, `pyproject.toml`, `uv.lock`,
  `README.md`, `results/`, `CONTRACT.md`. Tell the other before changing one.
- One branch per task, pull request into `BRANCH_Leetdata`, CI green before merge. Details: `WORKFLOW.md`.
- Edit only your own files. Never edit `data/` or `contracts/`. No secrets or personal data in the repo.
- Demo and report: both. Each explains the part they own.

## Must be submitted (`SUBMISSION.md`)

- [ ] Install and run instructions
- [ ] Prototype runs at least one complete claim
- [ ] EvidenceStore schema
- [ ] A decision with checkable citations
- [ ] Fraud score with explained signals
- [ ] An error or human-review case
- [ ] Evaluation: protocol and numbers
- [ ] Limits, cost, latency, risks
- [ ] 5 to 8 minute presentation
- [ ] No personal data or secrets

## Cut first if late

1. Draft letter and any language-model step
2. Reviewer approve/reject action
3. Saving claims in the database
4. Client submit page (demo with the command line instead)

Never cut: the 4 cases, citation checks, one error case, measured results, README.
