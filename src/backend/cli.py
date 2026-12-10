"""Command line: `uv run python cli.py CLM-SYN-001` or `uv run python cli.py --all`.

Owner: Aymane.
"""

from __future__ import annotations

import argparse
import json

from pipeline import run_claim
from settings import CLAIMS_FILE


def main() -> None:
    parser = argparse.ArgumentParser(description="Run VeriClaim on synthetic claims.")
    parser.add_argument("claim_id", nargs="?")
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()
    if args.all:
        ids = [c["claim_id"] for c in json.loads(CLAIMS_FILE.read_text("utf-8"))]
    elif args.claim_id:
        ids = [args.claim_id]
    else:
        parser.error("give a claim id or --all")
    for claim_id in ids:
        print(run_claim(CLAIMS_FILE, claim_id).model_dump_json(indent=2))


if __name__ == "__main__":
    main()
