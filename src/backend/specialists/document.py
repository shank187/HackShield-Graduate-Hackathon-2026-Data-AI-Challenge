"""Evidence from the repair estimate (.txt or .pdf).

Owner: Achraf. Signatures are fixed by docs/CONTRACT.md.

A baseline that reads labelled lines, as in data/sample-claim/repair-estimate.txt. The amount and
the date are both required: without the date the order of events cannot be checked. Anything
unclear becomes an error record, so a person looks at the claim.
"""

from __future__ import annotations

import io
import re
import unicodedata
from datetime import date
from decimal import Decimal
from pathlib import Path

from pypdf import PdfReader

from models import Evidence

_MAX_PAGES = 10
# The labelled lines are short. Longer ones are dropped: they can stall the patterns below.
_MAX_LINE = 300
# label in the file (accents removed) -> pattern for the rest of its line
# The common names of the total to pay. "Total HT" (before tax) and line items are not among them.
_AMOUNT = re.compile(
    r"^[ \t]*(?:Montant total TTC|Montant TTC|Total TTC|Total a payer|Net a payer)[ \t]*:[ \t]*"
    r"(\d[\d .,]*?)[ \t]*(€|[A-Za-z]{3})[ \t]*$",
    re.IGNORECASE | re.MULTILINE,
)
_DATE = re.compile(
    r"^[ \t]*(?:Date du devis|Date d'emission|Date)[ \t]*:[ \t]*"
    r"(\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{4})[ \t]*$",
    re.IGNORECASE | re.MULTILINE,
)
_ZONE = re.compile(r"^[ \t]*Zone[ \t]*:[ \t]*(\S.*?)[ \t]*$", re.IGNORECASE | re.MULTILINE)
# 1850 | 1 850 | 1.850,00 | 1850.50
_NUMBER = re.compile(r"\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?")


def extract_document(path: Path) -> list[Evidence]:
    """Amount, date and zone; an error record if unreadable."""
    try:
        text = _read_text(path)
    except Exception:
        return [_failed(path, "extraction_failed", "the file cannot be read as text or PDF")]
    text = "\n".join(line for line in _plain(text).split("\n") if len(line) <= _MAX_LINE)

    amounts = {(_amount(number), _currency(unit)) for number, unit in _AMOUNT.findall(text)}
    dates = {_day(value) for value in _DATE.findall(text)}
    if len(amounts) != 1 or None in {value for value, _ in amounts}:
        return [_failed(path, "low_quality", "no single readable total amount")]
    if len(dates) != 1 or None in dates:
        return [_failed(path, "low_quality", "no single readable estimate date")]
    amount, currency = amounts.pop()
    day = dates.pop()

    records = [
        _record(
            path,
            "amount",
            "Montant total TTC",
            f"The repair estimate is {amount:g} {currency}.",
            {"amount_eur": amount, "currency": currency},
        ),
        _record(path, "date", "Date du devis", f"The estimate is dated {day}.", {"date": day}),
    ]
    zones = set(_ZONE.findall(text))
    if len(zones) == 1:
        zone = zones.pop()
        records.append(
            _record(path, "zone", "Zone", f"The estimate covers: {zone}.", {"zone": zone})
        )
    return records


def _read_text(path: Path) -> str:
    """The parser is chosen from the bytes, never from the file name."""
    content = path.read_bytes()
    if not content.startswith(b"%PDF"):
        return content.decode("utf-8-sig")
    pages = PdfReader(io.BytesIO(content)).pages
    if len(pages) > _MAX_PAGES:
        raise ValueError("too many pages")
    return "\n".join(page.extract_text() or "" for page in pages)


def _plain(text: str) -> str:
    """No accents and only ordinary spaces; lines are kept."""
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(c for c in decomposed if not unicodedata.combining(c)).replace("\r", "")


def _amount(value: str) -> float | None:
    value = value.strip()
    if not _NUMBER.fullmatch(value):
        return None
    compact = value.replace(" ", "")
    if "," in compact or re.fullmatch(r"\d{1,3}(?:\.\d{3})+", compact):
        compact = compact.replace(".", "").replace(",", ".")
    return float(Decimal(compact))


def _currency(unit: str) -> str:
    return "EUR" if unit == "€" else unit.upper()


def _day(value: str) -> str | None:
    if "/" in value:
        day, month, year = value.split("/")
        value = f"{year}-{month}-{day}"
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        return None


def _record(path: Path, name: str, label: str, claim: str, attributes: dict) -> Evidence:
    return Evidence(
        evidence_id=f"ev-pdf-estimate-{name}",
        source_type="pdf",
        claim=claim,
        confidence=1.0,  # an exact labelled line; not a measured accuracy
        source_ref=f"{path.name}#{label}",
        attributes=attributes,
    )


def _failed(path: Path, state: str, detail: str) -> Evidence:
    return Evidence.error(path.name, "pdf", state, detail)
