# Repository design

One backend folder per layer of `architecture.png`, one owner per folder. **A** = Aymane, **H** = Achraf.

## Tree

```text
src/backend/
  main.py            API                                          A
  cli.py             run one claim or all four                    A
  pipeline.py        coordinator and error states                 A
  models.py          shared types                                 shared
  store.py           builds and validates the EvidenceStore       A
  errors.py          shared exceptions                            shared
  settings.py        shared paths and fraud values                shared
  llm.py             the only place that calls an LLM (later)     A
  intake/            validate.py (A), router.py (H, later)
  specialists/       form.py, document.py, damage.py              H
  reasoning/         policy.py, consistency.py, fraud.py          H
  adjudication/      adjudicator.py, validator.py, decision.py    A
  output/            letter.py (draft letter)                     A
  evaluation/        harness.py, cases/dev/, cases/holdout/       H
  config/            fraud weights and thresholds                 H
  tests/             fixtures/ plus one test file per module      module owner
src/frontend/app/    all frontend source                          A
db/schema.sql        Postgres tables                              A
results/             example-decision.json, decisions, metrics    A and H
runs/                per-claim working files (ignored by Git)
docs/                design, contract, workflow, diagrams
contracts/, data/    organizer files: never edit
compose.yaml         db, backend, frontend                        A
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
| Storage | Postgres in Docker Compose; Supabase later |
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
