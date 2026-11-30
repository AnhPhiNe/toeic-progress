FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

EXPOSE 7860

# Single worker on 512 MB hosts; on Hugging Face Spaces (2 vCPU, 16 GB) set WEB_CONCURRENCY=2 and LIMIT_CONCURRENCY=200.
# Spaces run the container as user 1000: the app only reads its files and writes nothing to disk.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers ${WEB_CONCURRENCY:-1} --limit-concurrency ${LIMIT_CONCURRENCY:-64} --no-access-log"]
