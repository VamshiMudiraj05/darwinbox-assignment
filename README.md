# PolicyFlow — Leave & Expense Management

Enterprise Employee Self-Service (ESS) application built with a modular FastAPI + SQLAlchemy backend and a React + TypeScript + Tailwind CSS frontend (styled with the `vamshionweb` UI component system).

> **Current Stage:** Phase 2 — Database Models, Alembic Migrations, Authentication & RBAC. Relational schema, integer-paise monetary helpers, Argon2id password hashing, JWT authentication, role-based access control, idempotent demo seeding, and the login experience are complete. Leave & expense submission/approval business workflows will be implemented in the next phase.

## Repository Structure

```text
.
├── backend/
│   ├── alembic/                  # Alembic migration environment and version scripts
│   ├── app/
│   │   ├── api/
│   │   │   ├── dependencies/     # JWT auth & Employee/Manager RBAC FastAPI dependencies
│   │   │   └── v1/               # Versioned REST endpoints (/api/v1/health, /auth, /users)
│   │   ├── core/                 # Settings, DB engine/session, logging, exceptions, security
│   │   ├── db/                   # Idempotent demo seed script (app.db.seed)
│   │   ├── models/               # SQLAlchemy ORM models & DB check constraints
│   │   ├── policies/             # Deterministic policy engine interfaces
│   │   ├── repositories/         # Data-access repository abstractions
│   │   ├── schemas/              # Pydantic request/response & error envelope schemas
│   │   ├── services/             # Auth, RBAC authorization, and health services
│   │   ├── utils/                # UTC datetime & exact integer-paise money helpers
│   │   └── main.py               # FastAPI application factory & Swagger setup
│   ├── tests/                    # Pytest suite (health, models/seed, auth & RBAC)
│   ├── .env.example
│   ├── alembic.ini
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/             # ProtectedRoute guard
│   │   │   ├── layout/           # AppShell, Navbar, Footer, PageHeader, StatusBanner
│   │   │   └── ui/               # vamshionweb + shadcn/ui components (ThemeToggle, DashedCard, MonoBadge, Button, Badge, Card)
│   │   ├── config/               # Typed Vite environment variables
│   │   ├── context/              # AuthContext + TanStack Query session state
│   │   ├── hooks/                # Theme persistence hook
│   │   ├── lib/                  # API client (Bearer injection), token storage, QueryClient
│   │   ├── pages/                # LoginPage (with demo selector), HomePage, NotFoundPage
│   │   ├── router/               # React Router configuration
│   │   ├── services/             # Auth & health API hooks
│   │   ├── test/                 # Vitest + Testing Library setup & tests
│   │   └── types/                # Shared TypeScript API & auth contracts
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

### Quick Start (Both Frontend & Backend)

From the repository root, after completing the one-time backend and frontend dependency setup below:

```powershell
npm run dev
```

This starts both the FastAPI backend (`http://127.0.0.1:8000`) and Vite frontend (`http://localhost:5173`) together in one terminal.

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
```

Apply database migrations:

```powershell
alembic upgrade head
```

Optionally populate assessment demo data (idempotent — safe to re-run, never resets existing user data, and **never** runs automatically on app startup):

```powershell
python -m app.db.seed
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

## Authentication & Demo Credentials

### Production Authentication vs. Demo Accounts
- **Production Authentication**: Uses Argon2id password hashes stored in `users.password_hash`, signed HS256 JWT tokens (`Authorization: Bearer <token>`) with expiration (`ACCESS_TOKEN_EXPIRE_MINUTES`), and strict server-side RBAC checks (`EMPLOYEE` self-access only; `MANAGER` access scoped to directly assigned employees). In production (`ENVIRONMENT=production`), set a strong random `JWT_SECRET_KEY`, point `DATABASE_URL` to PostgreSQL, and **do not** run the demo seed script.
- **Demo Accounts (Assessment / Local Development Only)**: Seeded explicitly via `python -m app.db.seed` and exposed in the Login page's **Quick Demo Account Selector** for convenient evaluation. All demo accounts share the password `Password@123`:

| Employee ID | Full Name | Role | Department | Email |
|---|---|---|---|---|
| `MGR-001` | Priya Nair | `MANAGER` | Engineering | `priya.nair@policyflow.demo` |
| `EMP-001` | Aarav Sharma | `EMPLOYEE` | Engineering | `aarav.sharma@policyflow.demo` |
| `EMP-002` | Meera Krishnan | `EMPLOYEE` | Product | `meera.krishnan@policyflow.demo` |
| `EMP-003` | Rohan Verma | `EMPLOYEE` | Finance | `rohan.verma@policyflow.demo` |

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
- `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`: JWT signing and expiry configuration.
- `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_SECONDS`: Optional backend-only Gemini API settings for plain-English expense extraction (works with deterministic fallback parser if omitted).
- `LOG_LEVEL` / `LOG_FORMAT`: Controls structured JSON or text logging.

### Frontend (`frontend/.env.example`)
- `VITE_APP_NAME`: Display name in the shell and header.
- `VITE_API_BASE_URL`: Base URL for versioned API requests (default `http://localhost:8000/api/v1`).
- `VITE_APP_ENV`: Environment label displayed in the UI shell.
