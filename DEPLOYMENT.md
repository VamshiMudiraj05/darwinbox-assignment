# PolicyFlow Production Deployment Guide

Architecture:
- **Frontend**: React + Vite + TypeScript hosted on **Vercel** ([vercel.json](./vercel.json))
- **Backend**: Python FastAPI + SQLAlchemy + Alembic hosted on **Render** ([render.yaml](./render.yaml))
- **Production Database**: PostgreSQL hosted on **Supabase**
- **Local Database**: SQLite retained for zero-setup local development and assessment verification

---

## 1. Security & Non-Destructive Deployment Guarantees

- **Zero committed secrets**: `.env` files are gitignored. All credentials (`DATABASE_URL`, `JWT_SECRET_KEY`, optional `GEMINI_API_KEY`, `CORS_ORIGINS`) are injected via platform environment variables.
- **Production startup guards** (`backend/app/core/config.py`): When `ENVIRONMENT=production`, FastAPI refuses to boot if `JWT_SECRET_KEY` is still the placeholder default (or `< 32` characters) or if `CORS_ORIGINS` is empty or contains `"*"`.
- **No automatic data reset on deploy**: The Render `startCommand` runs `alembic upgrade head` (applies only pending schema migrations) and never invokes `app.db.seed`, drops tables, or resets data.
- **Supabase pooler & TLS ready** (`backend/app/core/database.py` & `backend/alembic/env.py`): Non-localhost PostgreSQL engines automatically configure `prepare_threshold=None` (compatible with Supabase Supavisor Transaction Pooler on port `6543`), `sslmode=require`, `pool_pre_ping=True`, `pool_recycle=1800`, and bounded pool size (`pool_size=5`, `max_overflow=5`).
- **Explicit assessment demo accounts**:
  - Backend: `python -m app.db.seed` refuses to run in `ENVIRONMENT=production` unless `ENABLE_DEMO_SEED=true` is explicitly set. When run, seeding is strictly idempotent (`seed_demo_data` skips existing IDs/emails and never overwrites existing user records).
  - Frontend: `VITE_ENABLE_DEMO_ACCOUNTS` explicitly controls whether the Quick Demo Account Selector is shown on `/login`. Set `VITE_ENABLE_DEMO_ACCOUNTS=true` in Vercel for evaluator assessment access, or `false` for production without demo credentials.

---

## 2. Step-by-Step Hosting Setup

Because external hosting credentials are not stored in this repository, perform the following steps in Supabase, Render, and Vercel:

### Step A — Create PostgreSQL Database on Supabase

1. Create a new project in [Supabase](https://supabase.com/).
2. Navigate to **Project Settings → Database → Connection String**.
3. Copy the **Transaction pooler** (port `6543`) or **Session pooler** (port `5432`) URI.
4. Format the URI for SQLAlchemy + `psycopg` v3:
   ```text
   postgresql+psycopg://postgres.[PROJECT_REF]:[YOUR_DB_PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?sslmode=require
   ```
   *(Legacy `postgres://` or `postgresql://` URIs are automatically normalized to `postgresql+psycopg://` by `Settings.normalize_database_url`.)*

### Step B — Deploy Backend on Render

1. Connect the GitHub repository (`VamshiMudiraj05/darwinbox-assignment`) in [Render](https://render.com/) via **New → Blueprint** (which reads [render.yaml](./render.yaml)), or create a **Web Service** manually with **Root Directory** = `backend`:
   - **Build Command**: `pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command**: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips=*`
   - **Health Check Path**: `/api/v1/health`
2. Configure the required **Environment Variables** in Render:
   - `ENVIRONMENT`: `production`
   - `DEBUG`: `false`
   - `DATABASE_URL`: your Supabase PostgreSQL URI from Step A
   - `JWT_SECRET_KEY`: cryptographically random secret (`>= 32` chars; auto-generated when using `render.yaml`)
   - `CORS_ORIGINS`: temporary placeholder first, then update after Step C to your exact Vercel URL(s), e.g. `["https://policyflow.vercel.app"]`
   - `ENABLE_DEMO_SEED`: `"false"` (set temporarily to `"true"` only if seeding assessment demo users)
   - `GEMINI_API_KEY`: *(optional)* leave unset to run with the deterministic plain-English expense parser
3. Verify the Render deployment health check returns HTTP `200` with `"database": "connected"` at:
   `https://<your-render-service>.onrender.com/api/v1/health`

### Step C — Deploy Frontend on Vercel

1. Import the GitHub repository in [Vercel](https://vercel.com/) leaving the **Root Directory** as repository root (`.` — [vercel.json](./vercel.json) runs `cd frontend && npm ci`, builds `frontend/dist`, and rewrites all SPA routes `/(.*) -> /index.html`).
2. Add Vercel **Environment Variables**:
   - `VITE_APP_NAME`: `PolicyFlow`
   - `VITE_API_BASE_URL`: `https://<your-render-service>.onrender.com/api/v1` *(must include `/api/v1`)*
   - `VITE_APP_ENV`: `production`
   - `VITE_ENABLE_DEMO_ACCOUNTS`: `true` *(for assessment evaluation; set to `false` to disable demo account selector)*
3. Deploy on Vercel and copy the resulting production domain (e.g., `https://policyflow.vercel.app`).
4. Go back to **Render → Environment Variables**, set `CORS_ORIGINS` to `["https://policyflow.vercel.app"]` (and any preview domain if needed), and let Render redeploy/restart.

---

## 3. Database Migration & Seed Commands

### Apply Schema Migrations (Safe on Production & Local)

```bash
cd backend
alembic upgrade head
```

Verify against Supabase PostgreSQL from a local terminal (or inside Render Shell):

```bash
cd backend
DATABASE_URL="postgresql+psycopg://postgres.[PROJECT_REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?sslmode=require" alembic upgrade head
```

### Seed Assessment Demo Accounts (Explicit Opt-In)

In **Render Shell** (or locally pointed at `DATABASE_URL`), only if assessment demo accounts are desired:

```bash
cd backend
ENABLE_DEMO_SEED=true python -m app.db.seed
```

- Demo seed credentials (`Password@123`):
  - Manager: `priya.nair@policyflow.demo` (`MGR-001`)
  - Employees: `aarav.sharma@policyflow.demo` (`EMP-001`), `meera.krishnan@policyflow.demo` (`EMP-002`), `rohan.verma@policyflow.demo` (`EMP-003`)
- Once seeded, set `ENABLE_DEMO_SEED=false` on Render (optional, as `seed_demo_data` also skips existing IDs/emails and never resets existing rows).
