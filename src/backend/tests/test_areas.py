import pytest

from reasoning.areas import areas, conflict


@pytest.mark.parametrize(
    ("described", "quoted"),
    [
        ("Side impact, left front door.", "pare-chocs arriere"),
        ("A stone broke the front windscreen.", "portiere avant gauche"),
        ("Scratch on the right rear door.", "portiere arriere gauche"),
    ],
)
def test_different_places_conflict(described, quoted):
    assert conflict(described, quoted)


@pytest.mark.parametrize(
    "described",
    [
        "Lateral impact while parking.",
        "I left the car and found it damaged, right after lunch.",
        "Hit at a traffic light.",
        "The left front door was scraped.",
        "Front impact at low speed.",
    ],
)
def test_vague_or_matching_texts_do_not_conflict(described):
    assert not conflict(described, "aile avant gauche et portiere avant gauche")


def test_french_accents_are_read():
    assert areas("Rétroviseur arrière")["part"] == {"mirror"}
