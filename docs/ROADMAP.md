# Roadmap, 2026-12-10 (Morocco time)

Submit at **22:00**; the deadline is 00:00. Times below are proposals until both of us agree.
Ownership and function signatures: `CONTRACT.md` (this file does not change them).

## Done

- [x] Intake, evidence store, decision rules, citation validator, result builder, pipeline (Aymane)
- [x] API, claimant and reviewer pages, command line (Aymane)
- [x] Form reader (Achraf, from `feat/specialists`)
- [x] Estimate and photo readers, consistency, fraud score, policy clauses, evaluation (baselines written by Aymane at about 20:40; Achraf can review and take them over)
- [x] The 4 official cases and 10 perturbed cases run end to end; `results/metrics.json`, `results/example-decision.json`
- [x] PDF report: `docs/VeriClaim-Report.pdf` (numbers match `results/metrics.json`)

## Left, in this order

| By | Task | Done when |
| --- | --- | --- |
| 21:30 | Review and merge the chain into `BRANCH_Leetdata` | CI green; one claim sent from the web page |
| 22:00 | Submit: final read of README and PR #6 | `BRANCH_Leetdata` holds everything |
| after 22:00 | Demo rehearsal (5 to 8 minutes), answers to the 5 questions in `SUBMISSION.md` | one dry run |
| before 00:00, only if all above is done | Optional models, below | cases still match with the flag on and off |

## Optional models (from the organizers' project sheet; they "can" be used)

| Order | Model | Adds | Note |
| --- | --- | --- | --- |
| 1 | YOLO-World | second opinion on a photo, shown to the reviewer | needs PyTorch (gigabytes); Ultralytics is AGPL-3.0 |
| 2 | `facebook/bart-large-mnli` | zero-shot check of the domain and incident type | about 1.6 GB |
| 3 | SAM | outline of the damaged area | after 1 |
| 4 | `BAAI/bge-large-en-v1.5`, `bge-reranker-v2-m3` | better clause search | little gain on 5 clauses |
| 5 | Whisper | audio statement | the dataset has no audio |

`rank_bm25` from the same list is already used. Rules for any model:

- optional dependency group and an environment flag, off by default; the project runs without it;
- its output goes in the `attributes` of an existing record, never a new record, and never changes a decision;
- measured before it is claimed. Sizes above are approximate.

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
