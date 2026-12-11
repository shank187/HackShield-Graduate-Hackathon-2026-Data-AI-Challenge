# Repository design

One backend folder per layer of `architecture.png`, one concern per folder.

## Tree

```text
src/backend/
  main.py            API
  cli.py             run one claim or all four
  pipeline.py        coordinator and error states
  models.py          shared types
  store.py           builds and validates the EvidenceStore
  errors.py          shared exceptions
  settings.py        shared paths and fraud values
  llm.py             the only place that calls an LLM (later)
  intake/            validate.py, router.py (later)
  specialists/       form.py, document.py, damage.py
  reasoning/         policy.py, consistency.py, fraud.py
  adjudication/      adjudicator.py, validator.py, decision.py
  output/            letter.py (draft letter)
  evaluation/        harness.py, cases/dev/, cases/holdout/
  config/            fraud weights and thresholds
  tests/             fixtures/ plus one test file per module
src/frontend/app/    all frontend source
db/schema.sql        Postgres tables, not used yet
results/             example-decision.json, decisions, metrics    A and H
runs/                per-claim working files (ignored by Git)
docs/                design, contract, workflow, diagrams
contracts/, data/    organizer files: never edit
compose.yaml         db, backend, frontend
```

## Flow

`intake -> specialists -> store -> reasoning -> store -> adjudication -> result`

`pipeline.py` is the only module that calls the others in order. The API and the command line both call it.

## Tech

| Part | Choice |
| --- | --- |
| Backend | Python 3.12, `uv`, FastAPI, Pydantic, pytest, ruff |
| Specialists and retrieval | OpenCV (headless), `pypdf`, `rank_bm25`, `resvg-py` for SVG |
| Frontend | Next.js, TypeScript |
| Storage | Files in `runs/`; a Postgres service is set up for later |
| Heavy models | added later, in an optional `uv` group |

The pipeline, tests and command line run without Docker.

## Rules

1. `models.py` and `docs/CONTRACT.md` (evidence ids, function signatures, findings) change only when both agree.
2. A hand-written `tests/fixtures/syn_001_store.json` is pushed first, so neither side waits for the other.
3. Baseline dependencies are added once, in the setup commit, to avoid `uv.lock` conflicts.
4. Consistency computes the findings once; fraud only reads them.
5. `evaluation/cases/holdout/` is never used for tuning.
6. The README keeps the organizers' text; our install and run steps go at the top.

## State

Folders, function stubs, the contract and the sample store exist. Stubs raise `NotImplementedError`. See `WORKFLOW.md` to start.
