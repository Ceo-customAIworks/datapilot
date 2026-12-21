FROM python:3.11-slim

WORKDIR /srv

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

ENV PORT=8000
EXPOSE 8000

# NOTE: the demo database lives in ./data (a compose volume). No API key is
# baked in — /upload, /tables and /query work keyless; mount backend/.env or
# set the key to enable /ask.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
