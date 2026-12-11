# syntax=docker/dockerfile:1
# VeriClaim backend image: FastAPI served by uvicorn.
# Build context is the repository root (see compose.yaml), so the tests can read the starter files
# they check (contracts/, data/, db/). The layout inside the image mirrors the repository.
FROM python:3.12-slim

# uv, pinned to the version used on our laptops (`uv --version`).
COPY --from=ghcr.io/astral-sh/uv:0.13.0 /uv /usr/local/bin/uv

# No system libraries needed: the SVG renderer and OpenCV (headless) come as wheels.

# The virtual environment lives outside the code folder so a bind mount cannot hide it.
ENV UV_LINK_MODE=copy \
    UV_COMPILE_BYTECODE=1 \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTEST_ADDOPTS="-p no:cacheprovider"

RUN useradd --create-home --uid 1000 app
WORKDIR /app/src/backend

# Dependencies first: this layer is rebuilt only when pyproject.toml or uv.lock change.
COPY src/backend/pyproject.toml src/backend/uv.lock src/backend/.python-version ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen

# The code, then the starter files the tests read. runs/ holds per-claim working files.
COPY src/backend/ ./
COPY contracts /app/contracts
COPY data /app/data
COPY db /app/db
COPY results /app/results
COPY RESULTS_EXPECTATIONS.md /app/
RUN mkdir /app/runs && chown app:app /app/runs

USER app
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)"]
# Tests: docker compose run --rm --no-deps backend pytest -q
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
