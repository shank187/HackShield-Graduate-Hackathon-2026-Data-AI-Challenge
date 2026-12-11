# Repository design

One backend folder per layer of `architecture.svg`, one concern per folder.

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
  llm.py             the only place that calls a language model (optional, never decides)
  intake/            validate.py, router.py
  specialists/       form.py, document.py, damage.py, damage_model.py, history.py
  reasoning/         policy.py, consistency.py, areas.py, fraud.py
  adjudication/      adjudicator.py, validator.py, decision.py
  output/            draft letter, claimant and reviewer views, assistant
  evaluation/        harness.py, cases/
  config/            fraud weights and thresholds
  tests/             fixtures/ plus one test file per module
src/frontend/        Next.js: claimant and reviewer pages
src/vision/          optional damage model service
db/schema.sql        Postgres tables, not used yet
results/             example decision and measured results
runs/                per-claim working files (ignored by Git)
docs/                design, contract, diagrams, report
contracts/, data/    organizer files: never edit
compose.yaml         db, backend, frontend, optional vision
```

## Flow

`intake -> specialists -> store -> reasoning -> store -> adjudication -> result`

`pipeline.py` is the only module that calls the others in order. The API and the command line both call it.

## Tech

| Part | Choice |
| --- | --- |
| Backend | Python 3.12, `uv`, FastAPI, Pydantic, pytest, ruff |
| Specialists and retrieval | OpenCV (headless), `pypdf`, `rank_bm25`, `resvg-py` for SVG |
| Frontend | Next.js, TypeScript, Tailwind; fonts served by the app |
| Storage | Files in `runs/`; a Postgres service is set up for later |
| Models | optional: a damage model in its own container, Gemini or Ollama for the assistant |

The pipeline, tests and command line run without Docker.

## Rules

1. `models.py` and `docs/CONTRACT.md` (evidence ids, function signatures, findings) change together.
2. Consistency computes the findings once; fraud only reads them.
3. The held-out cases are run once and their first run is kept; later changes are reported apart.
4. The README keeps the organizers' text; our install and run steps go at the top.
