.PHONY: help install dev test lint smoke clean

help:
	@echo "DataPilot dev commands:"
	@echo "  make install   Create venv, install deps"
	@echo "  make dev       Run backend with autoreload (port 8000)"
	@echo "  make test      Run pytest"
	@echo "  make lint      Run ruff"
	@echo "  make smoke     End-to-end test against running server"
	@echo "  make clean     Remove venv + caches"

install:
	cd backend && python3 -m venv .venv && \
		.venv/bin/pip install --upgrade pip -q && \
		.venv/bin/pip install -r requirements.txt -r requirements-dev.txt

dev:
	cd backend && .venv/bin/uvicorn app.main:app --reload

test:
	cd backend && .venv/bin/pytest -v

lint:
	cd backend && .venv/bin/ruff check app tests

smoke:
	bash scripts/smoke.sh

docker-build:
	docker compose build

docker-up:
	docker compose up --build

docker-down:
	docker compose down

clean:
	rm -rf backend/.venv backend/.pytest_cache backend/.ruff_cache \
		backend/app/__pycache__ backend/tests/__pycache__ frontend/.next
