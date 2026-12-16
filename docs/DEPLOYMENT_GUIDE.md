# GABAY deployment guide

GABAY runs on three services:

| Part | Service | Set up by |
|---|---|---|
| Website (React) | Vercel | `Frontend/vercel.json` |
| API and OCR worker (Python, Tesseract) | Render | `render.yaml`, `Backend/Dockerfile` |
| Database (PostgreSQL + pgvector) and uploaded files | Supabase | by hand, step 2 |

Supabase cannot run the API or the worker: it does not host Python containers. Any other Docker
host can replace Render.

**Use synthetic data only** until [`QA_SIGNOFF.md`](qa/QA_SIGNOFF.md) is signed and the Data
Protection Officer has approved storing learner data with these three companies.

## 1. Try the images first

**On GitHub:** push your work. The *Docker images* job in the Actions tab builds both images,
starts the whole system and checks it. Continue only when it is green.

**On your computer (optional):** install Docker Desktop, then from the project folder:

```powershell
docker compose up --build -d
docker compose exec api python -m app.scripts.create_admin --email you@school.edu.ph --name "Your Name"
```

Open <http://localhost:8080>. This uses its own empty database, not your Laragon one.

```powershell
docker compose logs -f api worker    # see what is happening
docker compose down                  # stop, keep the data
docker compose down -v               # stop and DELETE the Docker data
```

## 2. Supabase: database and files

1. Create a **new project** for production, separate from the development one. Choose the
   Singapore region, the same as Render, and save the database password.
2. **Storage:** create a bucket named `gabay-documents`. Keep it **private** and set its file size
   limit to 15 MB.
3. **API settings:** turn off the **Data API**. GABAY does not use it, and its tables have no
   row-level security to protect them there.
4. Click **Connect** and copy the **Session pooler** address (port 5432). Do not use port 6543,
   which is for serverless apps. The direct address needs IPv6.
5. Change the start of the address to `postgresql+psycopg://` and add `?sslmode=require`:

   ```
   postgresql+psycopg://postgres.PROJECT_REF:PASSWORD@POOLER_HOST:5432/postgres?sslmode=require
   ```

   Special characters in the password must be URL-encoded (`@` becomes `%40`).
6. Copy the project URL and the legacy `service_role` key (a long key starting with `eyJ`).
   GABAY has not been tested with the newer `sb_secret_` keys.

## 3. Render: API and worker

1. Push the project to GitHub.
2. In Render choose **New > Blueprint** and select the repository. Render reads `render.yaml`.
3. Fill in the values it asks for:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the address from step 2.5 |
   | `FRONTEND_ORIGIN` | `https://example.vercel.app` for now; corrected in step 4 |
   | `SUPABASE_URL` | `https://PROJECT_REF.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | the key from step 2.6 |
   | `SCHOOL_NAME` | printed on the IEP documents |

   Render creates `JWT_SECRET_KEY` itself and copies the shared values to the worker.
4. Start the deployment. The database tables, including pgvector, are created automatically before
   the API starts. If the worker fails at first because the tables do not exist yet, restart it
   once the API is live.
5. Open `https://YOUR-API.onrender.com/api/health`. It must show `"database":"ok"`.
6. In the `gabay-api` service open **Shell** and create the first administrator:

   ```
   python -m app.scripts.create_admin --email you@school.edu.ph --name "Your Name"
   ```

7. After the SNED Coordinator has reviewed the starter goals, load them in the same shell:

   ```
   python -m app.scripts.seed_goal_bank --allow-production
   ```

   They load as Draft. The Coordinator activates each one in the Goal bank before matching can
   suggest it.

## 4. Vercel: website

1. Import the same GitHub repository.
2. Set **Root Directory** to `Frontend`. The preset should be **Vite**.
3. Add the environment variable `VITE_API_BASE_URL` = `https://YOUR-API.onrender.com/api`
   (with `/api` at the end).
4. Deploy, and copy the website's address.
5. In Render, set `FRONTEND_ORIGIN` on `gabay-api` to that address, with **no `/` at the end**, and
   let it redeploy.

`VITE_` values are visible to everyone who opens the website. Never put a key or password in one.
After changing `VITE_API_BASE_URL`, redeploy the website: the value is fixed at build time.

## 5. Check that it works

- [ ] `/api/health` shows `"database":"ok"`
- [ ] Sign in, then refresh the browser on an inner page (no 404)
- [ ] Admin: **System health** shows no problems with reading, storage or the worker
- [ ] Coordinator: upload a synthetic report; it leaves "Reading…"
- [ ] Preview and download that report
- [ ] Copy the preview link; it stops working after 60 seconds
- [ ] Activate a few goals, then run goal matching
- [ ] Teacher: sees only assigned learners

Write down the date and the Git commit you deployed.

## 6. Updates, rollback and backups

**Updates:** Vercel and Render deploy new commits on `main` automatically. Merge only when CI is green.

**Rollback:** in Render, open the API and the worker and roll each back to the earlier deploy. In
Vercel, promote the earlier deployment. This does **not** undo database changes. Never run
`alembic downgrade` on the real database: going below 0013 deletes the audit log.

**Backups:** the Supabase free plan has no automatic backups and pauses inactive projects, so use
a paid plan for real data. Database backups do not contain the uploaded files; see
[`BACKUP_PROCEDURE.md`](BACKUP_PROCEDURE.md) for those. Test a restore before going live.

## 7. Cost (checked 2026-12-16; confirm before paying)

- **Render:** about $25 a month for each 2 GB service, so about $50 for the API and the worker.
  Background workers have no free plan. Each service loads the matching model (300-500 MB of
  memory), so 512 MB is likely too small.
- **Supabase:** free to try; Pro starts at $25 a month with daily database backups.
- **Vercel:** check that your use is allowed on the free plan.

## 8. Common problems

| Problem | Likely cause |
|---|---|
| CORS error in the browser | `FRONTEND_ORIGIN` is not exactly the website address. Vercel preview links also fail: only one address is allowed |
| The website calls `localhost:8000` | `VITE_API_BASE_URL` was missing when Vercel built it. Add it and redeploy |
| Reports stay on "Reading…" | `gabay-worker` is not running; read its logs |
| Database unavailable | Wrong password encoding, or the direct (IPv6) address instead of the session pooler |
| A service keeps restarting | Read its logs: a missing setting, or not enough memory |
| Upload fails with a storage error | Wrong bucket name or key |

## Not set up yet

- Monitoring alerts and error tracking
- A staging copy of the system
- Scheduled backups of the uploaded files
- Upload size limit in front of the API on Render (the Docker setup has one)

Sources: [Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres),
[Supabase API security](https://supabase.com/docs/guides/api/securing-your-api),
[Supabase pricing](https://supabase.com/pricing),
[Render Blueprints](https://render.com/docs/blueprint-spec),
[Render pricing](https://render.com/pricing),
[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
