-- VeriClaim database schema, v0.
-- Target: PostgreSQL 17 (image pgvector/pgvector:pg17). Plain SQL, loaded once by the db container on
-- first start (compose.yaml mounts it into /docker-entrypoint-initdb.d). Reset: docker compose down -v
-- Design: docs/SYSTEM_DESIGN.md.
-- The enum lists below must match src/backend/models.py (src/backend/tests/test_models.py checks).
-- Never copy or edit anything under data/.
--
-- What is NOT stored here:
--   * Contract clauses. The contract file stays the source of truth (data/synthetic-dataset/contracts/),
--     because the validator checks clause ids against it. A clauses table only appears if dense retrieval is added.
--   * Uploaded files. They live under runs/<claim_id>/uploads (the extractors take a path); the database
--     keeps path, size, detected type and sha256.
--   * Passwords. Users are demo identities, there is no login (see CONTRACT.md).

-- pgvector ships in the image. Nothing uses it unless dense retrieval is added, which would run
--   ALTER TABLE clauses ADD COLUMN embedding vector(1024);
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
    user_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email       VARCHAR(255) UNIQUE NOT NULL,          -- fictional addresses only
    full_name   VARCHAR(150) NOT NULL,
    role        VARCHAR(30) NOT NULL DEFAULT 'normal_user'
                CHECK (role IN ('normal_user', 'human_reviewer', 'fraud_reviewer')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE policies (
    policy_id       VARCHAR(50) PRIMARY KEY,
    user_id         UUID REFERENCES users(user_id),    -- nullable: the synthetic policies have no owner
    product         VARCHAR(50),
    effective_from  DATE,                              -- nullable: the demo policy has no dates, the policy-date rule is then skipped
    effective_to    DATE,
    coverage        TEXT[] NOT NULL,                   -- e.g. {collision_damage,theft,glass}; policies.json holds a list
    deductible_eur  NUMERIC(10, 2) NOT NULL CHECK (deductible_eur >= 0),
    CHECK (effective_from IS NULL OR effective_to IS NULL OR effective_to >= effective_from)
);

CREATE TABLE claims (
    claim_id                VARCHAR(50) PRIMARY KEY,
    policy_id               VARCHAR(50) NOT NULL REFERENCES policies(policy_id),
    submitted_by            UUID REFERENCES users(user_id),   -- nullable: the loaded official cases have no submitter
    domain                  VARCHAR(50) NOT NULL DEFAULT 'auto',
    status                  VARCHAR(20) NOT NULL DEFAULT 'received'
                            CHECK (status IN ('received', 'decided', 'awaiting_review', 'reviewed', 'error')),
    declared_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    incident_date           DATE NOT NULL,
    incident_type           VARCHAR(30),               -- collision, mechanical_failure, ...; classification reads it; the demo claim has none
    incident_location       TEXT,                      -- nullable: SYN-001 to SYN-004 have none
    incident_description    TEXT,
    estimated_amount_eur    NUMERIC(10, 2) NOT NULL CHECK (estimated_amount_eur >= 0),
                            -- the CLAIMANT's figure (the starter's name for it), not the amount on the repair estimate;
                            -- AMOUNT_MISMATCH compares the two. The API form field declared_amount_eur maps to this column.
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE claim_attachments (
    attachment_id   SERIAL PRIMARY KEY,
    claim_id        VARCHAR(50) NOT NULL REFERENCES claims(claim_id) ON DELETE CASCADE,
    kind            VARCHAR(20) NOT NULL CHECK (kind IN ('image', 'pdf', 'other')),   -- the starter's labels: the estimate stand-in is a .txt file labelled pdf
    file_name       VARCHAR(255) NOT NULL,             -- original name, display only, never used as a path
    stored_path     TEXT NOT NULL,                     -- server-generated, under runs/<claim_id>/uploads
    mime_type       VARCHAR(100) NOT NULL,             -- detected from the bytes, not from the upload
    size_bytes      INTEGER NOT NULL CHECK (size_bytes >= 0),
    sha256          CHAR(64) NOT NULL,                 -- integrity. A duplicate-attachment signal must ignore the official cases:
                                                       -- they share the same sample files (tested: 3 of them share repair-estimate.txt)
    uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The SYSTEM decision, one row per claim (a re-run replaces it; the step-by-step history is runs/<claim_id>/trace.jsonl).
-- Coverage, routing and fraud are separate columns (expected-results.json). Fraud is never an outcome.
CREATE TABLE decisions (
    claim_id            VARCHAR(50) PRIMARY KEY REFERENCES claims(claim_id) ON DELETE CASCADE,
    coverage_decision   VARCHAR(20) NOT NULL
                        CHECK (coverage_decision IN ('covered', 'not_covered', 'undetermined')),
    route               VARCHAR(20) NOT NULL
                        CHECK (route IN ('automatic', 'human_review', 'fraud_review')),
    fraud_risk          VARCHAR(10) NOT NULL CHECK (fraud_risk IN ('low', 'unknown', 'high')),
    fraud_score         NUMERIC(4, 3) NOT NULL CHECK (fraud_score >= 0 AND fraud_score <= 1),
    eligible_amount_eur NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (eligible_amount_eur >= 0),
    confidence          NUMERIC(4, 3) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    error_state         VARCHAR(30)
                        CHECK (error_state IN ('invalid_input', 'low_quality', 'extraction_failed',
                                               'citation_invalid', 'needs_human_review')),
    citations           JSONB NOT NULL DEFAULT '[]',   -- evidence ids and clause ids, already validated
    fraud_signals       JSONB NOT NULL DEFAULT '[]',
    explanation         TEXT NOT NULL,
    evidence_store      JSONB NOT NULL,                -- the validated EvidenceStore, as one document
    result              JSONB NOT NULL,                -- the full result object, in the results/ shape
    pipeline_version    VARCHAR(40),
    latency_ms          INTEGER CHECK (latency_ms >= 0),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A person's decision on a routed claim. A separate record: it never overwrites the system decision,
-- and the metrics keep measuring the system decision. human_review claims go to a human_reviewer,
-- fraud_review claims to a fraud_reviewer (both are people); the application checks the role.
CREATE TABLE reviews (
    review_id   SERIAL PRIMARY KEY,
    claim_id    VARCHAR(50) NOT NULL REFERENCES claims(claim_id) ON DELETE CASCADE,
    reviewer_id UUID NOT NULL REFERENCES users(user_id),
    outcome     VARCHAR(30) NOT NULL
                CHECK (outcome IN ('approve_system', 'override_covered', 'override_not_covered', 'request_info')),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Foreign keys and the review queue
CREATE INDEX idx_policies_user_id ON policies(user_id);
CREATE INDEX idx_claims_policy_id ON claims(policy_id);
CREATE INDEX idx_claims_submitted_by ON claims(submitted_by);
CREATE INDEX idx_claims_status ON claims(status);
CREATE INDEX idx_decisions_route ON decisions(route);
CREATE INDEX idx_claim_attachments_claim_id ON claim_attachments(claim_id);
CREATE INDEX idx_claim_attachments_sha256 ON claim_attachments(sha256);
CREATE INDEX idx_reviews_claim_id ON reviews(claim_id);
