"""Which parts and sides of a car a short French or English text names.

Deliberately narrow: a text that names nothing clear is never in conflict with anything.
"""

from __future__ import annotations

import re
import unicodedata

_PARTS = {
    "door": r"doors?|portieres?|portes?",
    "wing": r"wings?|fenders?|ailes?",
    "bumper": r"bumpers?|pare[- ]?chocs?",
    "glass": r"windscreens?|windshields?|windows?|pare[- ]?brise|vitres?|lunette",
    "lamp": r"head ?lights?|head ?lamps?|tail ?lights?|phares?|feux? (?:avant|arriere)",
    "bonnet": r"bonnets?|hood|capot",
    "boot": r"trunk|tailgate|car boot|coffre|hayon",
    "roof": r"roof|toit|pavillon",
    "mirror": r"mirrors?|retroviseurs?",
    "wheel": r"wheels?|rims?|jantes?|roues?",
}
_ENDS = {"front": r"front|avant", "rear": r"rear|arriere"}
# "I left the car" is not a side: an English side word counts only before a part of the car.
_BEFORE_PART = r"(?=[ -](?:side|hand|front|rear|door|wing|fender|bumper|mirror|head|tail|wheel))"
_SIDES = {
    "left": rf"gauche|left{_BEFORE_PART}|on the left",
    "right": rf"droite|(?:avant|arriere|porte|cote) droit|right{_BEFORE_PART}|on the right",
}


def areas(text: str) -> dict[str, set[str]]:
    """{"part": ..., "end": ..., "side": ...}, each possibly empty."""
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    groups = {"part": _PARTS, "end": _ENDS, "side": _SIDES}
    return {
        group: {name for name, words in names.items() if re.search(rf"\b(?:{words})\b", plain)}
        for group, names in groups.items()
    }


def conflict(first: str, second: str) -> bool:
    """True when both texts name a part, an end or a side, and they share none of them."""
    one, other = areas(first), areas(second)
    return any(one[g] and other[g] and not one[g] & other[g] for g in one)
