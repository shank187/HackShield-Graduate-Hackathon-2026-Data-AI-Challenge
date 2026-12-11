import json

import numpy as np

from adjudication.adjudicator import missing_inputs
from models import Consistency, Evidence, EvidenceStore, Fraud
from safe_cv2 import cv2
from specialists import history


def picture(path, seed, quality=90):
    pixels = np.random.default_rng(seed).integers(0, 255, (12, 16, 3), dtype=np.uint8)
    image = cv2.resize(pixels, (640, 480), interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(str(path), image, [cv2.IMWRITE_JPEG_QUALITY, quality])
    return path


class Attached:
    def __init__(self, path):
        self.path, self.problem = path, None


class Claim:
    def __init__(self, claim_id, path):
        self.claim_id, self.attachments = claim_id, [Attached(path)]


def sent(runs, claim):
    folder = runs / claim.claim_id
    folder.mkdir()
    history.save(claim, folder)
    return folder


def test_a_recompressed_copy_of_an_earlier_photo_is_found(tmp_path):
    runs = tmp_path / "runs"
    runs.mkdir()
    sent(runs, Claim("CLM-A", picture(tmp_path / "a.jpg", 1)))
    again = Claim("CLM-B", picture(tmp_path / "b.jpg", 1, quality=40))
    (record,) = history.reused(again, runs)
    assert record.attributes["matches_claim"] == "CLM-A"
    assert history.reused(Claim("CLM-C", picture(tmp_path / "c.jpg", 2)), runs) == []


def test_its_own_run_and_withdrawn_claims_do_not_count(tmp_path):
    runs = tmp_path / "runs"
    runs.mkdir()
    claim = Claim("CLM-A", picture(tmp_path / "a.jpg", 1))
    folder = sent(runs, claim)
    assert history.reused(claim, runs) == []
    (folder / "withdrawn.json").write_text(json.dumps({"at": "x"}), "utf-8")
    assert history.reused(Claim("CLM-B", claim.attachments[0].path), runs) == []


def test_drawings_and_flat_pictures_are_not_compared(tmp_path):
    drawing = tmp_path / "d.svg"
    drawing.write_text("<svg/>", "utf-8")
    flat = tmp_path / "f.png"
    cv2.imwrite(str(flat), np.full((50, 50, 3), 200, np.uint8))
    assert history.fingerprint(drawing) is None and history.fingerprint(flat) is None


def test_a_match_does_not_stand_in_for_a_missing_damage_photo():
    store = EvidenceStore(
        claim_id="CLM-A",
        domain="auto",
        evidences=[
            Evidence(
                evidence_id="ev-history-photo-1", source_type="image", claim="x", confidence=0.8
            ),
            Evidence.error("a.jpg", "image", "low_quality", "the image is too small"),
        ],
        fraud=Fraud(score=0.0, signals=[]),
        consistency=Consistency(status="consistent", issues=[]),
    )
    assert "image" in missing_inputs(store, [])
