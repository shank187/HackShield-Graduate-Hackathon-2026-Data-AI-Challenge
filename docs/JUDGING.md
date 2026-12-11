# Judging checklist

What the organizers' documents require. Design: `SYSTEM_DESIGN.md`.

| Add | Source |
| --- | --- |
| Policy, consistency and fraud results go into the store; the adjudicator reads only the store | `README.md` non-negotiables, `EVALUATOR_GUIDE.md` |
| Citation validator: a missing `evidence_id` or clause is rejected visibly | `README.md`, `EVALUATOR_GUIDE.md` |
| Three routes: `automatic`, `human_review`, `fraud_review` (low risk and clear coverage is `automatic`) | `data/synthetic-dataset/expected-results.json` |
| Error states: `invalid_input`, `low_quality`, `extraction_failed`, `citation_invalid`, `needs_human_review` | `ARCHITECTURE.md` |
| Tests on the four synthetic cases and one perturbed case | `RESULTS_EXPECTATIONS.md` |
| Measured results: accuracy, routing, citations, latency, cost, failures; cases not used for tuning | `RESULTS_EXPECTATIONS.md`, `EVALUATION.md` |
| README with run steps, PDF report, 5-8 minute demo, no secrets | `SUBMISSION.md` |
| CLM-SYN-004: the C-02 exclusion decides before any contradiction check can route it; result `not_covered`, `automatic`, low risk (its amounts and dates conflict) | `expected-results.json`, `EVALUATOR_GUIDE.md` |
| CLM-SYN-002: missing evidence gives `human_review`, risk `unknown`, cites C-03, no invented conclusion | `expected-results.json`, `EVALUATOR_GUIDE.md` |
| CLM-SYN-001 cites C-01, C-05 and pays 1850 - 300 = 1550 EUR; CLM-SYN-003 goes to `fraud_review`, cites C-01, C-04 | `expected-results.json`, `RESULTS_EXPECTATIONS.md` |
| Routing and retries are plain code, never an LLM choice | `ARCHITECTURE.md` |
| Rejected LLM output is regenerated a limited number of times, and counted. Not built: a rejected answer is discarded and the quoted records are shown; no decision uses a model | project sheet, `RESULTS_EXPECTATIONS.md` |
| A test runs the adjudicator with the raw files unavailable | `ARCHITECTURE.md` |
| Starts on the synthetic data, or the prerequisites (model, keys, accounts) are clearly explained | `EVALUATOR_GUIDE.md` |
| Fraud signals cite evidence, the threshold is stated, nothing says fraud is proven | `RESULTS_EXPECTATIONS.md`, `EVALUATOR_GUIDE.md` |
| `results/example-decision.json` or the same output shown in the demo | `RESULTS_EXPECTATIONS.md` |

Report only what actually ran; list everything else as not built or not measured.
