# Production image: built frontend + API, non-root, no dev tooling.
# Build from the repo root: docker compose -f deploy/compose.yaml build

# ---- frontend ----
FROM docker.io/library/node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ---- runtime ----
FROM docker.io/library/python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    KOOL_ENV=production \
    HOME=/tmp

COPY requirements-prod.txt /tmp/requirements-prod.txt
RUN pip install --no-cache-dir -r /tmp/requirements-prod.txt && rm /tmp/requirements-prod.txt

RUN useradd --system --no-create-home --uid 10001 app
WORKDIR /app
COPY api/ api/
COPY --from=web /web/dist web/dist
COPY data/basel.duckdb data/basel.duckdb

# Without git-lfs the database is a ~130-byte pointer file: fail the build, not the app
RUN test "$(stat -c %s data/basel.duckdb)" -gt 1000000 \
    || (echo "data/basel.duckdb is a Git LFS pointer, run: git lfs pull --include data/basel.duckdb" && exit 1)

USER app
EXPOSE 8000
# Healthcheck: in deploy/compose.yaml (Podman's default image format drops HEALTHCHECK)

# One worker: each one holds its own copy of the graph and builds all 24 layouts.
# No access log: route URLs contain people's start and end coordinates.
CMD ["uvicorn", "api.app:app", "--host", "0.0.0.0", "--port", "8000", \
     "--workers", "1", "--no-access-log", "--no-server-header"]
