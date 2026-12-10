"""Where the shared files live, and the tunable values.

No other module builds paths from `__file__`. Owner: both.
"""

from __future__ import annotations

from pathlib import Path

from pydantic import BaseModel, ConfigDict

from models import FindingCode, UnitInterval

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parents[1]

DATA_DIR = REPO_ROOT / "data"
CLAIMS_FILE = DATA_DIR / "synthetic-dataset" / "claims.json"
POLICIES_FILE = DATA_DIR / "synthetic-dataset" / "policies.json"
CONTRACT_FILE = DATA_DIR / "synthetic-dataset" / "contracts" / "auto-policy-synthetic.md"
FRAUD_CONFIG_FILE = BACKEND_DIR / "config" / "fraud.json"
RUNS_DIR = REPO_ROOT / "runs"

# Below this, a claim that would be paid goes to a person instead.
AUTOMATIC_MIN_CONFIDENCE = 0.5


class FraudConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    weights: dict[FindingCode, UnitInterval]
    review_threshold: UnitInterval
    amount_tolerance: UnitInterval  # share of the estimate amount


def load_fraud_config(path: Path = FRAUD_CONFIG_FILE) -> FraudConfig:
    return FraudConfig.model_validate_json(path.read_text("utf-8"))
