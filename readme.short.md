# GABAY: development quick start

From a fresh clone to a running app on Windows. Commands are for PowerShell and start from the
project folder. The full [README](README.md) has the details.

## 1. Install first

- Node.js 20 or newer
- Python 3.14
- PostgreSQL 18 with pgvector: see [Install pgvector](README.md#install-pgvector-windows-postgresql-18)
- Tesseract OCR with English and Filipino: see [Install Tesseract](README.md#install-tesseract-development-windows)

## 2. First-time setup

1. Create an empty PostgreSQL database named `gabay`.
2. Backend packages:

   ```powershell
   cd Backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   ```

3. Backend settings: run `copy .env.example .env`, then set these in `Backend\.env`:
   - `DATABASE_URL`: your PostgreSQL user, password and database.
   - `JWT_SECRET_KEY`: make one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
   - `TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe`
4. Create the tables, then the first System Administrator (it asks for a password of at least 10
   characters):

   ```powershell
   python -m alembic upgrade head
   python -m app.scripts.create_admin --email you@school.edu.ph --name "Your Name"
   ```

5. Optional, made-up data for development:

   ```powershell
   python -m app.scripts.seed_learners        # fake learners
   python -m app.scripts.seed_goal_bank       # draft starter goal bank
   python -m app.scripts.make_ocr_samples     # sample documents in Backend\samples
   ```

6. Frontend packages and settings (the default `VITE_API_BASE_URL=/api` is right):

   ```powershell
   cd ..\Frontend
   npm install
   copy .env.example .env
   ```

7. The starter for `npm run dev`, from the project folder:

   ```powershell
   cd ..
   npm install
   ```

## 3. Every day

```powershell
npm run dev
```

This starts the API, the OCR worker and the website in one terminal. Ctrl+C stops all three. To
start one part only: `npm run dev:api`, `npm run dev:worker` or `npm run dev:web`.

| What | Address |
|---|---|
| App | http://localhost:5173 |
| API docs | http://localhost:8000/docs |
| Status | http://localhost:8000/api/config/status |

**On a phone on the same Wi-Fi:** open the **Network** address that `npm run dev` prints.
- The first time, Windows asks to let Node.js through the firewall. Allow it on Private networks
  only.
- Anyone on the same Wi-Fi can reach the sign-in page, so use made-up data on shared networks.

## 4. After pulling new code

```powershell
cd Backend
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m alembic upgrade head
cd ..\Frontend
npm install
```

Then restart `npm run dev`. Restart the API after every change to `Backend\.env` too.

## 5. Before you commit

```powershell
# Backend (from Backend, virtual environment active; once: pip install -r requirements-dev.txt)
python -m ruff check .
python -m pytest

# Frontend (from Frontend)
npm run lint
npm test
npm run build
```

The tests use their own database. If you set `TEST_PG_URL`, point it at a throwaway database,
never `gabay`: one test drops every table. See [TEST_PLAN.md](docs/qa/TEST_PLAN.md).

## More

- Every command, including backups and QA data: [docs/RUN_COMMANDS.txt](docs/RUN_COMMANDS.txt)
- Putting GABAY online: [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)
