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


def test_a_drawing_of_another_part_is_not_paid(tmp_path):
    from specialists.damage import extract_damage
    from specialists.document import extract_document

    drawing = tmp_path / "damage-x.svg"
    drawing.write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">'
        "<desc>Zone a analyser : pare-chocs arriere</desc>"
        '<rect x="50" y="50" width="200" height="100" fill="#dc4b4b"/></svg>',
        "utf-8",
    )
    assert "pare-chocs arriere" in extract_damage(drawing)[0].attributes["caption"]
    estimate = tmp_path / "e.txt"
    estimate.write_text("Zone: toit\nTotal TTC: 900 EUR\nDate: 2026-11-02\n", "utf-8")
    read = {k: v for e in extract_document(estimate) for k, v in e.attributes.items()}
    assert (read["amount_eur"], read["date"]) == (900, "2026-11-02")
