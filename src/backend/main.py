"""VeriClaim API: a thin shell around `run_claim`, with no decision logic.

Run locally:  uv run uvicorn main:app --reload      (from backend/)
In Docker:    docker compose up -d --build           (the backend image starts uvicorn)

Who may call what is in access.py:
- anyone: /health, /api/policies, sending a claim;
- a claimant with the code of a claim: that claim's status;
- a signed-in reviewer: everything under /api/reviews. New review endpoints go on `review_api`,
  which asks for the session itself, so none can be left open by mistake.
"""

from __future__ import annotations

import datetime as dt
import json
import re
import shutil
import sys
from typing import Annotated, Any, Literal

from fastapi import (
    APIRouter,
    Depends,
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    UploadFile,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field

import access
import llm
import records
import settings
from intake.validate import MAX_ATTACHMENT_BYTES
from models import Result
from output import assistant, policy_help, second_opinion
from output.claimant import claimant_view
from output.letter import draft_letter
from pipeline import hand_to_person, run_claim
from precheck import precheck
from specialists.damage import preview_png
from specialists.document import extract_document
from uploads import (
    ESTIMATE_TYPES,
    PHOTO_TYPES,
    PHOTO_VIEWS,
    RefusedFile,
    check_file,
    save_claim,
)

# Six photos, one estimate and the text fields.
MAX_REQUEST_BYTES = 7 * MAX_ATTACHMENT_BYTES + 64 * 1024

app = FastAPI(title="VeriClaim API", version="0.1.0")

Photo = Annotated[UploadFile | None, File()]


@app.middleware("http")
async def limit_request_size(request, call_next):
    """Refuse a large body before any of it is read."""
    # A chunked body has no length to check, and a Content-Length sent beside it is ignored.
    chunked = "transfer-encoding" in request.headers
    if request.method == "POST" or chunked:
        length = request.headers.get("content-length", "")
        if chunked or not length.isdigit():
            return JSONResponse({"detail": "The request must say its length."}, 411)
        if int(length) > MAX_REQUEST_BYTES:
            return JSONResponse({"detail": "The request is too large."}, 413)
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def say_what_is_wrong(request, error):
    """Where and why, never the value: it may be a password, or text that cannot be encoded."""
    detail = [
        {
            "loc": [str(part).encode("utf-8", "replace").decode() for part in problem["loc"]],
            "msg": problem["msg"],
            "type": problem["type"],
        }
        for problem in error.errors()
    ]
    return JSONResponse({"detail": detail}, 422)


@app.get("/health")
def health() -> dict[str, str]:
    """Liveness check: status and version."""
    return {"status": "ok", "service": "vericlaim-backend", "version": app.version}


@app.get("/api/policies")
def policies() -> list[dict[str, str]]:
    """The fictional policies a demo claim can be made on."""
    known = json.loads(settings.POLICIES_FILE.read_text("utf-8"))
    return [{"policy_id": p["policy_id"], "product": p["product"]} for p in known]


@app.get("/api/policy/clauses")
def policy_clauses(q: Annotated[str, Query(max_length=200)] = "") -> list[dict[str, str]]:
    """Clauses of the fictional policy that share words with a question. No claim data."""
    return policy_help.search(q, settings.CONTRACT_FILE)


# --- Claimant -----------------------------------------------------------------------------------


@app.post("/api/claims/precheck")
def check_files(
    photo_front: Photo = None,
    photo_rear: Photo = None,
    photo_left_side: Photo = None,
    photo_right_side: Photo = None,
    photo_close_up: Photo = None,
    photo_other: Photo = None,
    estimate: Annotated[UploadFile | None, File()] = None,
) -> dict[str, Any]:
    """What is missing or unreadable, before the claim is sent. Nothing is kept."""
    if not access.prechecks.take():
        raise HTTPException(429, "Too many checks at once. You can still send your claim.")
    uploads = (photo_front, photo_rear, photo_left_side, photo_right_side, photo_close_up)
    photos = [
        (f"photo_{view.replace('-', '_')}", view, photo.file.read(MAX_ATTACHMENT_BYTES + 1))
        for view, photo in zip(PHOTO_VIEWS, (*uploads, photo_other), strict=True)
        if photo is not None
    ]
    document = None if estimate is None else estimate.file.read(MAX_ATTACHMENT_BYTES + 1)
    return precheck(photos, document)


@app.post("/api/claims", status_code=201)
def submit_claim(
    policy_id: Annotated[str, Form(min_length=1, max_length=64)],
    incident_date: Annotated[str, Form(pattern=r"^\d{4}-\d{2}-\d{2}$")],
    incident_type: Annotated[
        Literal["collision", "mechanical_failure", "theft", "glass", "other"], Form()
    ],
    description: Annotated[str, Form(min_length=1, max_length=2000)],
    declared_amount_eur: Annotated[float, Form(ge=0, le=1_000_000, allow_inf_nan=False)],
    photo_front: Photo = None,
    photo_rear: Photo = None,
    photo_left_side: Photo = None,
    photo_right_side: Photo = None,
    photo_close_up: Photo = None,
    photo_other: Photo = None,
    estimate: Annotated[UploadFile | None, File()] = None,
) -> dict[str, Any]:
    """Check the input, save it, run the pipeline. The answer holds the claim's access code."""
    try:
        day = dt.date.fromisoformat(incident_date)
    except ValueError:
        _refuse("incident_date", "This date does not exist.")
    # One day of slack: the claimant's calendar may be ahead of the server's.
    if day > dt.datetime.now(dt.UTC).date() + dt.timedelta(days=1):
        _refuse("incident_date", "This date is in the future.")
    if policy_id not in {p["policy_id"] for p in policies()}:
        _refuse("policy_id", "Unknown policy.")

    photos = (photo_front, photo_rear, photo_left_side, photo_right_side, photo_close_up)
    slots = zip(PHOTO_VIEWS, (*photos, photo_other), strict=True)
    uploads = [
        (f"photo_{view.replace('-', '_')}", photo, f"damage-{view}", PHOTO_TYPES)
        for view, photo in slots
        if photo is not None
    ]
    if not uploads:
        _refuse("photo_front", "Add at least one photo of the damage.")
    if estimate is not None:
        uploads.append(("estimate", estimate, "repair-estimate", ESTIMATE_TYPES))
    try:
        files = [
            # One byte over the limit is enough to know the file is too large.
            check_file(field, upload.file.read(MAX_ATTACHMENT_BYTES + 1), stem, allowed)
            for field, upload, stem, allowed in uploads
        ]
    except RefusedFile as error:
        _refuse(error.field, str(error))
    if not access.submissions.take():
        raise HTTPException(429, "Too many claims at once. Try again in a few minutes.")

    record = {
        "policy_id": policy_id,
        "incident": {"date": incident_date, "type": incident_type, "description": description},
        "estimated_amount_eur": declared_amount_eur,
    }
    source, claim_id = save_claim(settings.RUNS_DIR, record, files)
    try:
        run_claim(source, claim_id)
    except NotImplementedError as error:
        shutil.rmtree(source.parent)  # the claim was not accepted, so its files are not kept
        detail = "Claim processing is not available yet: some readers are not built."
        raise HTTPException(501, detail) from error
    except Exception as error:  # a broken step must not lose the claim
        print(f"claim {claim_id}: the run failed ({type(error).__name__})", file=sys.stderr)
        hand_to_person(source, claim_id)
    code = access.new_claim_code(source.parent)
    return claimant_view(records.load_review(source.parent)) | {"access_code": code}


@app.get("/api/claims/{claim_id}")
def claim_status(claim_id: str, x_claim_code: Annotated[str, Header()] = "") -> dict[str, Any]:
    """A wrong code answers like an unknown claim, so ids cannot be probed."""
    folder = records.run_folder(settings.RUNS_DIR, claim_id)
    if folder is None or not access.claim_code_matches(folder, x_claim_code):
        raise HTTPException(404, "No such claim.")
    return claimant_view(records.load_review(folder))


@app.post("/api/claims/{claim_id}/withdraw")
def withdraw_claim(claim_id: str, x_claim_code: Annotated[str, Header()] = "") -> dict[str, Any]:
    """Only while nothing is decided. A withdrawn claim cannot be decided afterwards."""
    folder = _open_claim(claim_id, x_claim_code)
    try:
        records.withdraw(folder)
    except records.Closed as error:
        raise HTTPException(409, str(error)) from error
    return claimant_view(records.load_review(folder))


@app.post("/api/claims/{claim_id}/documents", status_code=201)
def add_documents(
    claim_id: str,
    x_claim_code: Annotated[str, Header()] = "",
    note: Annotated[str, Form(max_length=500)] = "",
    photo: Photo = None,
    estimate: Annotated[UploadFile | None, File()] = None,
) -> dict[str, Any]:
    """Add a photo, an estimate or a message to an undecided claim. It stays with a person:
    the first assessment is not run again, so new files cannot clear a flag by themselves."""
    folder = _open_claim(claim_id, x_claim_code)
    if len(records.additions(folder)) >= records.MAX_ADDITIONS:  # before anything is written
        raise HTTPException(409, f"A claim can be updated {records.MAX_ADDITIONS} times.")
    sent = [
        ("photo", photo, "photo", PHOTO_TYPES),
        ("estimate", estimate, "estimate", ESTIMATE_TYPES),
    ]
    try:
        files = [
            check_file(field, upload.file.read(MAX_ATTACHMENT_BYTES + 1), stem, allowed)
            for field, upload, stem, allowed in sent
            if upload is not None and upload.filename
        ]
    except RefusedFile as error:
        _refuse(error.field, str(error))
    if not files and not note.strip():
        _refuse("photo", "Add a photo, an estimate or a message.")
    number = len(records.additions(folder)) + 1
    entry: dict[str, Any] = {"note": note.strip(), "photos": [], "readings": []}
    try:
        (folder / "added").mkdir(exist_ok=True)
        for file in files:
            path = folder / "added" / f"{number}-{file.name}"
            path.write_bytes(file.content)
            if file.name.startswith("photo"):
                if (png := preview_png(path)) is not None:
                    (folder / "previews").mkdir(exist_ok=True)
                    (folder / "previews" / f"added-{number}.png").write_bytes(png)
                    entry["photos"].append(f"added-{number}")
            else:
                entry["readings"] += [record.claim for record in extract_document(path)]
        records.add_to_claim(folder, entry)
    except records.Closed as error:
        raise HTTPException(409, str(error)) from error
    return claimant_view(records.load_review(folder))


def _open_claim(claim_id: str, code: str):
    """The claimant's own claim, still undecided, within the limit on changes."""
    folder = records.run_folder(settings.RUNS_DIR, claim_id)
    if folder is None or not access.claim_code_matches(folder, code):
        raise HTTPException(404, "No such claim.")
    view = claimant_view(records.load_review(folder))
    if view["status"] != "under_review":
        raise HTTPException(409, "This claim can no longer be changed.")
    if not access.changes.take():
        raise HTTPException(429, "Too many changes at once. Try again in a few minutes.")
    return folder


# --- Reviewer -----------------------------------------------------------------------------------


class SignIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    password: str = Field(max_length=200)


class ReviewerDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    coverage_decision: Literal["covered", "not_covered"]
    eligible_amount_eur: float | None = Field(default=None, ge=0, le=1_000_000, allow_inf_nan=False)
    note: str = Field(min_length=1, max_length=2000)


def reviewer_session(authorization: Annotated[str, Header()] = "") -> str:
    scheme, _, token = authorization.partition(" ")
    if scheme != "Bearer" or not access.session_is_open(token):
        raise HTTPException(401, "Sign in as a reviewer.")
    return token


@app.post("/api/session", status_code=201)
def sign_in(body: SignIn) -> dict[str, Any]:
    if access.reviewer_password() is None:
        raise HTTPException(503, "Reviewer access is not set up. Set REVIEWER_PASSWORD.")
    if not access.sign_in_attempts.take():
        raise HTTPException(429, "Too many attempts. Wait a few minutes.")
    if not access.password_matches(body.password):
        raise HTTPException(401, "Wrong password.")
    access.sign_in_attempts.clear()
    return {"token": access.open_session(), "expires_in": access.SESSION_SECONDS}


@app.delete("/api/session", status_code=204)
def sign_out(token: Annotated[str, Depends(reviewer_session)]) -> None:
    access.close_session(token)


review_api = APIRouter(prefix="/api/reviews", dependencies=[Depends(reviewer_session)])


@review_api.get("")
def reviews() -> list[dict[str, Any]]:
    """Every run, newest first."""
    return [_with_opinions(r) for r in records.all_reviews(settings.RUNS_DIR)]


@review_api.get("/evaluation")
def evaluation() -> dict[str, Any]:
    """The published test results, for the reviewer desk. Claim ids never look like this word."""
    found = {}
    for key, name in (
        ("current", "metrics.json"),
        ("first_set", "holdout-first-run.json"),
        ("second_set", "second-set-first-run.json"),
    ):
        try:
            found[key] = json.loads((settings.REPO_ROOT / "results" / name).read_text("utf-8"))
        except (OSError, ValueError):
            raise HTTPException(404, "The test results are not available.") from None
    return found


@review_api.get("/{claim_id}")
def review(claim_id: str) -> dict[str, Any]:
    return _with_opinions(records.load_review(_folder(claim_id)))


class Question(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=300)
    asked: list[Annotated[str, Field(max_length=300)]] = Field(default=[], max_length=30)
    use_model: bool = True  # False answers from the records only; nothing leaves the server


@review_api.post("/{claim_id}/ask")
def ask(claim_id: str, body: Question) -> dict[str, Any]:
    """Answer from this claim's saved records only. Nothing is changed."""
    saved = _with_opinions(records.load_review(_folder(claim_id)))
    following = assistant.suggest(saved, (*body.asked, body.question))
    return assistant.answer(saved, body.question, body.use_model, tuple(body.asked[-4:])) | {
        "next": following
    }


@review_api.get("/{claim_id}/preview/{name}")
def preview(claim_id: str, name: str) -> FileResponse:
    """The PNG the pipeline made of a picture; the uploaded file itself is never served."""
    if not re.fullmatch(r"[A-Za-z0-9_-]+", name):
        raise HTTPException(404)
    path = _folder(claim_id) / "previews" / f"{name}.png"
    if not path.is_file():
        raise HTTPException(404)
    return FileResponse(path, media_type="image/png", headers={"X-Content-Type-Options": "nosniff"})


@review_api.post("/{claim_id}/preview/{name}/opinion")
def opinion(claim_id: str, name: str, automatic: bool = False) -> dict[str, Any]:
    """Send one photo to Gemini. No record or decision changes; the answer is logged."""
    if not second_opinion.available():
        raise HTTPException(409, "No Gemini model is set up.")
    preview(claim_id, name)  # 404 unless this claim has that picture
    records_of_claim = records.load_review(_folder(claim_id))["evidences"]
    described = next(
        (
            e["claim"]
            for e in records_of_claim
            if e["evidence_id"] == "ev-form-incident-description"
        ),
        "",
    )
    try:
        return second_opinion.look(_folder(claim_id), name, described, automatic)
    except llm.Unavailable as error:
        raise HTTPException(503, str(error)) from error
    except Exception as error:
        raise HTTPException(502, "Gemini did not give a usable answer. Try again.") from error


@review_api.post("/{claim_id}/decision", status_code=201)
def decide(claim_id: str, body: ReviewerDecision) -> dict[str, Any]:
    """Only a claim routed to a person, and only once."""
    folder = _folder(claim_id)
    if records.load_review(folder)["result"]["route"] == "automatic":
        raise HTTPException(409, "This claim was settled automatically.")
    note = body.note.strip()
    if not note:
        _refuse("note", "Say why you decided this.")
    if body.coverage_decision == "covered" and body.eligible_amount_eur is None:
        # A decision cannot be changed, so a forgotten amount must not become 0.
        _refuse("eligible_amount_eur", "Give the amount payable.")
    try:
        amount = body.eligible_amount_eur or 0
        records.record_decision(folder, body.coverage_decision, amount, note)
    except records.Closed as error:
        raise HTTPException(409, str(error)) from error
    except FileExistsError as error:
        raise HTTPException(409, "This claim already has a decision.") from error
    return records.load_review(folder)


app.include_router(review_api)


def _with_opinions(review: dict[str, Any]) -> dict[str, Any]:
    """Add Gemini's logged answers about this claim's photos, and whether it can be asked."""
    folder = records.run_folder(settings.RUNS_DIR, review["result"]["claim_id"])
    kept = second_opinion.saved(folder) if folder else {}
    review = review | {"photo_opinions": kept, "gemini": second_opinion.available()}
    if not review.get("withdrawn_at"):
        try:  # an old or damaged record loses its letter, never the whole queue
            result = Result.model_validate(review["result"])
            review["letter"] = draft_letter(result, review.get("reviewer_decision"))
        except (ValueError, KeyError, TypeError):
            pass
    return review | {"questions": assistant.suggest(review)}


def _folder(claim_id: str):
    folder = records.run_folder(settings.RUNS_DIR, claim_id)
    if folder is None:
        raise HTTPException(404, "No such claim.")
    return folder


def _refuse(field: str, message: str) -> None:
    """The same shape as FastAPI's own validation errors, so a client reads one format."""
    raise RequestValidationError([{"loc": ("body", field), "msg": message, "type": "value_error"}])
