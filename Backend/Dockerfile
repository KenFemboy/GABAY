# GABAY backend image. The same image runs the API (default) or the OCR worker:
#   docker build -t gabay-backend .
#   docker run --env-file .env -p 8000:8000 gabay-backend
#   docker run --env-file .env gabay-backend python -m app.workers.ocr_worker
# To run the whole system (database, API, worker, website): docker compose up --build
FROM python:3.14-slim

# TZ: "today" on the server must be the school's today. On UTC, records dated today are refused
# as "in the future" until 8:00 in the morning.
ENV TZ=Asia/Manila \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    EMBEDDING_CACHE_DIR=/app/.models

# Tesseract OCR with English and Filipino language data (OCR_LANGUAGES=eng+fil); tzdata is for TZ.
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-fil tzdata \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

RUN useradd --create-home --uid 10001 gabay && mkdir -p /app/storage /app/.models && chown gabay /app/storage /app/.models
USER gabay

# Download the goal-matching model (about 220 MB) into the image, so containers do not fetch it
# at run time. If you change EMBEDDING_MODEL, change it here too.
RUN python -c "from fastembed import TextEmbedding; TextEmbedding(model_name='sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', cache_dir='/app/.models')"

COPY alembic.ini .
COPY app ./app

EXPOSE 8000
# Hosts such as Render choose the port through PORT; 8000 is the default.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
