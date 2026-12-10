# Code patterns

Use these for anything written more than once. Each module's docstring says which one it follows.

## 1. Input boundary

Used where outside data enters (`intake/validate.py`, the extractors, the API).

- Map fields by name; never pass a raw dictionary into a model.
- Detect file types from bytes, not names.
- A bad claim raises `errors.InvalidInput` with a message a reviewer can read. A bad single file becomes `Evidence.error(...)`.

## 2. Evidence record

One id per fact (`ev-<source>-<subject>`), values in `attributes`, a sentence in `claim`, a `source_ref`.
Rules read `attributes` only. See `store.py` for the shape of a builder.

## 3. Shared values

Paths and thresholds live in `settings.py`. No other `parents[N]`, no repeated numbers.

## 4. Pure steps

A step takes models and returns models. Only intake and the extractors open claim files.

## 5. Tests

- One test file per module: `tests/test_<module>.py`.
- Name tests after the behaviour: `test_<result>_when_<condition>` or a plain sentence.
- Several cases of one behaviour: `@pytest.mark.parametrize`.
- Test your module without the other person's code: start from `tests/fixtures/`.

## 6. Rule list

Used when the first matching case wins (`adjudication/adjudicator.py`).

- One small function per rule: it takes the context and returns an answer, or `None` to pass.
- A tuple holds the rules in order; the last one always answers.
- Shared work (citations, risk, confidence) lives once in the context, not in each rule.
- A new rule is one function, one line in the tuple, one row in the design table, one test.
