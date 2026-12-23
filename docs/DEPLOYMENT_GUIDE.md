# GABAY deployment guide

Choose one setup:

| | Part A: Free demo | Part B: Always online |
|---|---|---|
| **Use it for** | Defense, demos, short tests | Long testing with staff, later real use |
| **Website** | Vercel (free) | Vercel |
| **API and OCR worker** | Your computer, through a Cloudflare tunnel (free) | Render (about $50 a month) |
| **Database** | PostgreSQL on your computer (Laragon) | Supabase |
| **Uploaded files** | Supabase Storage (free) | Supabase Storage |
| **Online when** | Your computer, GABAY and the tunnel are running | Always |

Supabase cannot run the API or the worker, because it does not host Python programs. That is why
each setup needs one more service.

**Use synthetic data only** in both setups until [`QA_SIGNOFF.md`](qa/QA_SIGNOFF.md) is signed and
the Data Protection Officer has approved where learner data is stored.

---

# Part A: Free demo

You need GABAY already working on your computer ([`RUN_COMMANDS.txt`](RUN_COMMANDS.txt), sections A
and B), the project on GitHub, and free Vercel and Supabase accounts.

## A1. First-time setup

**1. Install the tunnel program,** then open a new terminal so that it is found:

```powershell
winget install --id Cloudflare.cloudflared
```

**2. Check `Backend\.env`:**

```
STORAGE_BACKEND=supabase
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
SUPABASE_BUCKET=gabay-documents
JWT_SECRET_KEY=<a long random value, not the example text>
```

The bucket must exist in Supabase and be **private**.

**3. Start GABAY and the tunnel,** each in its own terminal, with Laragon's PostgreSQL running:

```powershell
npm run dev
```

```powershell
cloudflared tunnel --url http://localhost:8000
```

The second terminal prints an address such as `https://some-random-words.trycloudflare.com`. This
is your **tunnel address**. Keep both terminals open.

**4. Check the tunnel:** open `https://YOUR-TUNNEL.trycloudflare.com/api/health` in a browser. It
must show `"database":"ok"`.

**5. Create the website on Vercel:**

1. Choose **Add New > Project** and import the GitHub repository.
2. Set **Root Directory** to `Frontend`. The preset should be **Vite**.
3. Add an environment variable, with `/api` at the end:
   `VITE_API_BASE_URL` = `https://YOUR-TUNNEL.trycloudflare.com/api`
4. Deploy, and copy the website's address.

**6. Allow the website to use the API.** In `Backend\.env`, with **no `/` at the end**:

```
FRONTEND_ORIGIN=https://YOUR-APP.vercel.app
```

Stop `npm run dev` with Ctrl+C and start it again. Leave the tunnel running, so its address stays
the same.

**7. Test it** with the [checklist](#check-that-it-works), preferably on a phone using mobile data.

## A2. Before every demo

The tunnel address changes each time `cloudflared` starts, so do this shortly before the demo:

1. Start Laragon's PostgreSQL, `npm run dev` and the tunnel.
2. In Vercel, change `VITE_API_BASE_URL` to the new address (keep `/api`) and **redeploy**. The
   value is fixed when the website is built, so saving it is not enough.
3. Sign in on the Vercel website and open one learner.
4. Turn off sleep mode on the computer and keep it plugged in.

**Backup plan:** GABAY also works on the computer itself without the tunnel. Set `FRONTEND_ORIGIN`
back to `http://localhost:5173`, restart `npm run dev` and open that address.

## A3. After the demo

1. Stop the tunnel with Ctrl+C. The public address stops working immediately.
2. Set `FRONTEND_ORIGIN` back to `http://localhost:5173` and restart GABAY. Only one website
   address is allowed at a time, so local sign-in fails until you do this.

## A4. Safety and limits

- While the tunnel runs, anyone with the address can reach the API's sign-in. Use strong passwords
  and close the tunnel when you finish.
- Do not connect the `gabay_qa` database to the tunnel: its account passwords are written in this
  repository.
- Do not use the tunnel's `--allowed-mail` option here. Its email check would block the website's
  calls to the API.
- Quick Tunnels are for testing only and have no uptime guarantee.
- Supabase pauses free projects after about a week of low activity. If uploads fail, open the
  Supabase dashboard and resume the project.
- The audit log shows the computer's own address for everyone who connects through the tunnel.

---

# Part B: Always online

Here Render runs the API and the OCR worker from `render.yaml` and `Backend/Dockerfile`.
**This costs money once the services are created.**

## B1. Check the Docker images

In GitHub, open **Actions** and check the latest **Docker images** job. It builds the images, starts
the whole system and tests it. Continue only when it is green.

**As of 2026-12-20 this job has never run, so the images are untested.** GitHub started no job on the
5 pushes so far because of an account issue. The repository owner must fix that in the GitHub
account settings first, then open the latest workflow run and choose **Re-run all jobs**.

To try the same thing on a computer with Docker Desktop:

```powershell
docker compose up --build -d
docker compose exec api python -m app.scripts.create_admin --email you@school.edu.ph --name "Your Name"
```

Open <http://localhost:8080>. Stop it with `docker compose down`; adding `-v` also deletes its data.
Never put this setup on a public server: it uses placeholder passwords and has no HTTPS.

## B2. Supabase: database and files

1. Create a **new project**, separate from the development one, in the Singapore region. Save the
   database password.
2. **Storage:** create a **private** bucket named `gabay-documents` with a 15 MB file size limit.
3. **API settings:** turn off the **Data API**. GABAY does not use it, and its tables have no
   row-level security to protect them there.
4. Click **Connect** and copy the **Session pooler** address (port 5432, not 6543).
5. Change the start to `postgresql+psycopg://` and add `?sslmode=require` at the end:

   ```
   postgresql+psycopg://postgres.PROJECT_REF:PASSWORD@POOLER_HOST:5432/postgres?sslmode=require
   ```

   Special characters in the password must be URL-encoded (`@` becomes `%40`).
6. Copy the project URL and the legacy `service_role` key (it starts with `eyJ`). GABAY has not been
   tested with the newer `sb_secret_` keys.

## B3. Render: API and worker

1. Choose **New > Blueprint** and select the GitHub repository. Render reads `render.yaml`.
2. Fill in the values it asks for:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the address from B2, step 5 |
   | `FRONTEND_ORIGIN` | `https://example.vercel.app` for now; corrected in B4 |
   | `SUPABASE_URL` | `https://PROJECT_REF.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | the key from B2, step 6 |
   | `SCHOOL_NAME` | the name printed on IEP documents |

3. Deploy. The database tables are created automatically. If the worker fails the first time because
   the tables do not exist yet, restart it once the API is live.
4. Open `https://YOUR-API.onrender.com/api/health`. It must show `"database":"ok"`.
5. Open **Shell** in the `gabay-api` service and create the first administrator:

   ```
   python -m app.scripts.create_admin --email you@school.edu.ph --name "Your Name"
   ```

6. After the SNED Coordinator has reviewed the starter goals, load them in the same shell. They load
   as Draft, and the Coordinator then activates them in the Goal bank.

   ```
   python -m app.scripts.seed_goal_bank --allow-production
   ```

## B4. Vercel: website

1. Create the project as in Part A, step 5, or reuse that one. Set `VITE_API_BASE_URL` to
   `https://YOUR-API.onrender.com/api` and deploy.
2. In Render, set `FRONTEND_ORIGIN` on `gabay-api` to the Vercel address, with no `/` at the end.
3. Go through the [checklist](#check-that-it-works). Write down the date and Git commit you deployed.

## B5. Updates, rollback and backups

- **Updates:** Vercel and Render deploy new commits on `main` automatically, so merge only when CI
  is green.
- **Rollback:** go back to the earlier deploy of the API, the worker and the website. This does not
  undo database changes. Never run `alembic downgrade` on the real database: going below 0013
  deletes the audit log.
- **Backups:** use a paid Supabase plan for real data, because the free plan has no automatic
  backups. Database backups do not include the uploaded files; see
  [`BACKUP_PROCEDURE.md`](BACKUP_PROCEDURE.md). Test a restore before going live.

## B6. Cost (checked 2026-12-16; confirm before paying)

- **Render:** about $25 a month for each 2 GB service, so about $50 for both. Its free plan has only
  512 MB of memory; the API was measured at about 685 MB with the matching model loaded.
- **Supabase:** free to try; Pro starts at $25 a month and includes daily database backups.
- **Cheaper hosts:** Azure for Students ($100 credit for 12 months) or Oracle Cloud Always Free can
  run the same images, but you must set up the server, HTTPS and passwords yourself. This guide does
  not cover them.

## B7. Not set up yet

- Monitoring alerts and error tracking
- A staging copy of the system
- Scheduled backups of the uploaded files

---

# Check that it works

- [ ] `/api/health` shows `"database":"ok"`
- [ ] Sign in, then refresh the browser on an inner page (no 404)
- [ ] Admin: **System health** shows no problems with reading, storage or the worker
- [ ] Coordinator: upload a synthetic report; it leaves "Reading…"
- [ ] Preview and download that report
- [ ] Run goal matching for a learner (at least a few goals must be active)
- [ ] Teacher: sees only assigned learners

# Common problems

| Problem | Likely cause |
|---|---|
| The website cannot reach the server | Part A: the tunnel stopped, or Vercel still has the old tunnel address. Update `VITE_API_BASE_URL` and redeploy |
| CORS error in the browser | `FRONTEND_ORIGIN` is not exactly the website address, or GABAY was not restarted. Vercel preview links also fail, because only one address is allowed |
| API calls go to the Vercel site's own `/api` and fail | `VITE_API_BASE_URL` was missing when Vercel built it. Add it and redeploy |
| Every API call gives 404 | `/api` is missing at the end of `VITE_API_BASE_URL` |
| Cloudflare error page | GABAY is not running on port 8000 |
| Reports stay on "Reading…" | The worker is not running. Look for `[worker]` in the `npm run dev` terminal, or the `gabay-worker` logs on Render |
| Upload or preview fails | Wrong Supabase key or bucket name, or the free project is paused |
| Database unavailable | Part A: PostgreSQL is not running. Part B: the password is not URL-encoded, or the address is not the session pooler |

Never put a password or key in a `VITE_` variable: everyone who opens the website can read it.

Sources: [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/),
[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite),
[Render Blueprints](https://render.com/docs/blueprint-spec),
[Render free plan](https://render.com/docs/free),
[Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres),
[Supabase API security](https://supabase.com/docs/guides/api/securing-your-api),
[Supabase pricing](https://supabase.com/pricing),
[Supabase project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)
