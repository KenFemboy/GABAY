# GABAY Backup and Restore Procedure

**Who:** the System Administrator (or the developer until one is appointed).
**What is backed up:** the PostgreSQL database (all records, including the audit log) and the
uploaded documents (from local disk or the Supabase bucket).
**Scripts:** `Backend\scripts\backup.ps1`, `Backend\scripts\restore.ps1`,
`python -m app.scripts.export_documents`.

> Backups contain sensitive learner data. Store them only on **encrypted** drives (BitLocker /
> BitLocker To Go). Never put them in personal cloud folders, email or chat.

## 1. What a backup contains

Each run of `backup.ps1` creates one timestamped set in the backup folder:

| File | Contents |
|---|---|
| `daily\gabay-db-YYYYMMDD-HHmm.dump` | full database (`pg_dump` custom format) |
| `daily\gabay-storage-YYYYMMDD-HHmm.zip` | every uploaded document, under its storage key, plus `manifest.csv` with SHA-256 checks |
| `daily\gabay-YYYYMMDD-HHmm.sha256` | checksums of the two files above |

On the 1st of each month the set is also copied to `monthly\`. Rotation keeps the newest
**14 daily** and **12 monthly** sets.

The database password is read from `Backend\.env` and passed to `pg_dump` only through the
script's own environment. It is never printed or saved with the backup.

**Supabase note:** Supabase's own database backups do **not** include files in Storage
buckets. That is why `backup.ps1` always downloads the documents through GABAY
(`export_documents`), whichever storage backend is configured.

## 2. Nightly backup

Manual run (PowerShell, from the project folder):

```powershell
powershell -ExecutionPolicy Bypass -File Backend\scripts\backup.ps1 -BackupDir D:\GABAY-backups
```

The script finds `pg_dump` automatically: first from `-PgBin`, then from the folder of the
running PostgreSQL server (Laragon, for example), then from PATH, then from
`C:\Program Files\PostgreSQL\*\bin`. Pass `-PgBin "C:\path\to\bin"` if that fails.

### Schedule it (Windows Task Scheduler)

Run once in an **administrator** PowerShell, adjusting the paths:

```powershell
$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument '-NoProfile -ExecutionPolicy Bypass -File "C:\GABAY\Backend\scripts\backup.ps1" -BackupDir "D:\GABAY-backups"'
$trigger = New-ScheduledTaskTrigger -Daily -At 2:00am
Register-ScheduledTask -TaskName "GABAY nightly backup" -Action $action -Trigger $trigger `
  -User $env:USERNAME -RunLevel Highest -Description "GABAY database + documents backup"
```

Check it each Monday: Task Scheduler → *GABAY nightly backup* → *Last Run Result* should be
`0x0`, and the newest files in `D:\GABAY-backups\daily` should have today's date.

## 3. Off-site copy (weekly)

Follow the 3-2-1 rule: 3 copies, on 2 kinds of media, 1 off-site.

1. Every Friday, copy the newest `daily` set and the whole `monthly` folder to an encrypted USB
   drive (BitLocker To Go).
2. Keep that drive off the school premises, or in a locked cabinet in a different building,
   with the school head's knowledge. Use two drives in rotation, so one is always off-site.
3. Record the copy in the backup log (date, set name, initials).

## 4. Monthly restore test (required)

A backup that has never been restored cannot be trusted. On the first working day of each
month:

```powershell
# 1. Database: restore into a scratch database, check it, then drop it.
powershell -ExecutionPolicy Bypass -File Backend\scripts\restore.ps1 `
  -DumpFile D:\GABAY-backups\daily\gabay-db-YYYYMMDD-HHmm.dump `
  -TargetDatabase gabay_restore_test -Verify -DropAfterVerify

# 2. Documents: unzip into an empty scratch folder and check the manifest.
powershell -ExecutionPolicy Bypass -File Backend\scripts\restore.ps1 `
  -DumpFile D:\GABAY-backups\daily\gabay-db-YYYYMMDD-HHmm.dump -TargetDatabase gabay_restore_test2 `
  -StorageZip D:\GABAY-backups\daily\gabay-storage-YYYYMMDD-HHmm.zip -StorageTarget C:\Temp\gabay-restore-docs
```

Pass the test when:
- `checksum OK` is printed;
- `alembic_version` matches `python -m alembic current` on the live system;
- the `users`, `learners`, `ieps` and `audit_logs` counts are close to the live numbers;
- `audit trigger = 2` (the audit log is still protected after a restore);
- every line in `C:\Temp\gabay-restore-docs\manifest.csv` (or in the zip) has status `ok`.

Afterwards, drop `gabay_restore_test2` (`dropdb gabay_restore_test2`), delete
`C:\Temp\gabay-restore-docs`, and record the result in the backup log.

The restore was tested on the development database on 2026-11-29 (checksum OK, schema
`0013_audit_logs`, counts matched, 2 audit triggers present, 4/4 documents exported from
Supabase).

## 5. Disaster recovery (live system lost or damaged)

1. Stop the API and the worker (Ctrl+C in their terminals, or stop the services).
2. Restore the newest good set into a **new** database:
   ```powershell
   powershell -ExecutionPolicy Bypass -File Backend\scripts\restore.ps1 `
     -DumpFile <dump> -TargetDatabase gabay_restored -Verify
   ```
3. Point `DATABASE_URL` in `Backend\.env` at `gabay_restored`.
4. Restore documents:
   - **Local storage:** add `-StorageZip <zip> -StorageTarget <empty folder>` and set
     `STORAGE_LOCAL_DIR` to that folder.
   - **Supabase:** with `.env` pointing at the restored database and the (new) bucket, run
     `restore.ps1 ... -StorageZip <zip>` without `-StorageTarget`, or directly:
     `python -m app.scripts.export_documents --restore <zip>`. Only missing documents are
     uploaded, and each one is checked against its checksum.
5. Run `python -m alembic upgrade head`, start the API and worker, sign in, and open a learner
   and a document to confirm.
6. Tell users which point in time the data was restored to. Changes made after that backup
   must be re-entered.

`restore.ps1` refuses to restore over the database named in `.env` unless
`-IntoLiveDatabase` is given. Restoring into a new database is safer, because the old one can
still be inspected.

## 6. Hardening the database (production)

- Give the app its own PostgreSQL role (not `postgres`) and, after migrations, remove its
  rights to change the audit log:
  ```sql
  REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM gabay_app;
  ```
  The triggers already block these changes. Revoking the rights adds a second lock that also
  stops someone from simply dropping the trigger with the app's credentials.
- Use a separate, more powerful role only for migrations and restores.
- Keep `Backend\.env` readable only by the account that runs GABAY.

## 7. If something goes wrong (incidents and breaches)

Examples: a lost laptop or backup drive, a stolen password, records seen by someone without a
reason, ransomware.

1. **Contain:** deactivate affected accounts (Users → Edit → Inactive, which also ends their
   sessions). Change the database password and `JWT_SECRET_KEY` if they may be exposed
   (changing the key signs everyone out).
2. **Preserve evidence:** do not delete anything. Export the audit log for the period
   (Audit log → filters → *Download CSV*; the export is itself logged).
3. **Notify the DPO immediately.** The DPO decides whether the NPC and the families must be
   told, within the NPC deadline **[to confirm: 72 hours from knowledge]**.
4. **Recover** from the newest good backup if data was damaged (section 5).
5. **Review:** write down what happened and what will change, and keep it with the backup log.

## 8. Backup log (template)

| Date | Action (backup check / off-site copy / restore test / incident) | Set | Result | Initials |
|---|---|---|---|---|
| 2026-11-29 | restore test (development) | 20261129-1400 | pass | dev |
