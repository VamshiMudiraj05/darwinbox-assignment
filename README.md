# PolicyFlow — Leave & Expense Management

Enterprise Employee Self-Service (ESS) application built with a modular FastAPI + SQLAlchemy backend and a React + TypeScript + Tailwind CSS frontend.

> **Current Stage:** Phase 1 — Project Foundation. Core infrastructure, configuration, database session management, Alembic migrations, exception handling, structured logging, API versioning (`/api/v1`), frontend routing, TanStack Query, shadcn/ui primitives, and layout shell are in place. Business modules (authentication/RBAC, leave management, expense parsing/policies, manager approvals, and audit trails) are intentionally deferred to subsequent phases.

## Repository Structure

```text
.
├── backend/
│   ├── alembic/                  # Alembic migration environment and version scripts
│   ├── app/
│   │   ├── api/v1/               # Versioned REST endpoints (/api/v1)
│   │   ├── core/                 # Settings, DB engine/session, logging, exception handlers
│   │   ├── models/               # SQLAlchemy ORM models & reusable mixins
│   │   ├── policies/             # Deterministic policy engine interfaces & rules
│   │   ├── repositories/         # Data-access repository abstractions
│   │   ├── schemas/              # Pydantic request/response & error envelope schemas
│   │   ├── services/             # Application service layer
│   │   ├── utils/                # Shared utility helpers
│   │   └── main.py               # FastAPI application factory & Swagger setup
│   ├── tests/                    # Pytest test suite
│   ├── .env.example
│   ├── alembic.ini
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/           # AppShell, PageHeader, StatusBanner
│   │   │   └── ui/               # shadcn/ui foundation components
│   │   ├── config/               # Typed Vite environment variables
│   │   ├── lib/                  # API client, TanStack Query client, className helper
│   │   ├── pages/                # Route-level page components
│   │   ├── router/               # React Router configuration
│   │   ├── services/             # API query/mutation hooks
│   │   ├── test/                 # Vitest + Testing Library setup & tests
│   │   └── types/                # Shared TypeScript API contracts
│   ├── .env.example
│   ├── components.json
│   ├── package.json
│   └── vite.config.ts
├── .gitignore
└── README.md
```

## Prerequisites

- **Python** 3.11+ (tested on 3.14)
- **Node.js** 20+ and **npm**

## Local Setup & Running

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
```

Run database migrations (once models/migrations are added):

```powershell
alembic upgrade head
```

Start the API server:

```powershell
uvicorn app.main:app --reload --port 8000
```

- Health check: `http://localhost:8000/api/v1/health`
- Swagger UI: `http://localhost:8000/docs`
- OpenAPI JSON: `http://localhost:8000/api/v1/openapi.json`

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

- Web app: `http://localhost:5173`

## Verification & Quality Checks

### Backend

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\ruff.exe check app tests
```

### Frontend

```powershell
cd frontend
npm run lint
npm run build
npm test
```

## Environment Configuration

### Backend (`backend/.env.example`)
- `DATABASE_URL`: Defaults to `sqlite:///./policyflow.db`; supports `postgresql+psycopg://...` for production.
- `CORS_ORIGINS`: Comma-separated list or JSON array of allowed frontend origins.
- `LOG_LEVEL` / `LOG_FORMAT`: Controls structured JSON or text logging.

### Frontend (`frontend/.env.example`)
- `VITE_APP_NAME`: Display name in the shell and header.
- `VITE_API_BASE_URL`: Base URL for versioned API requests (default `http://localhost:8000/api/v1`).
- `VITE_APP_ENV`: Environment label displayed in the UI shell.
