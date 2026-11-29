"""Back up (or restore) every uploaded document through GABAY's storage backend.

    python -m app.scripts.export_documents --out D:\\GABAY-backups\\daily\\gabay-documents.zip
    python -m app.scripts.export_documents --restore D:\\GABAY-backups\\daily\\gabay-documents.zip

Works with local and Supabase storage. It is needed for Supabase: Supabase database
backups do NOT include files in Storage buckets. Each document is checked against its
stored SHA-256 checksum. The zip holds the files under their storage keys plus a
manifest.csv (ids, keys, sizes, checksums; no file names, which may contain learner names).

The zip contains sensitive learner documents: keep it on an encrypted drive.
"""

import argparse
import csv
import hashlib
import io
import sys
import zipfile

from sqlalchemy import select

from app.core import log_redaction
from app.models.assessment import Document
from app.services.storage_service import StorageError, get_storage

MANIFEST = "manifest.csv"


def export(out_path: str) -> int:
    from app.db.session import SessionLocal

    storage = get_storage()
    problems = 0
    with SessionLocal() as db, zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        manifest = io.StringIO()
        writer = csv.writer(manifest)
        writer.writerow(["document_id", "assessment_id", "storage_key", "mime_type", "size_bytes", "sha256", "status"])
        documents = list(db.scalars(select(Document).order_by(Document.id)))
        for doc in documents:
            try:
                data = storage.get(doc.storage_key)
            except StorageError as exc:
                problems += 1
                writer.writerow([doc.id, doc.assessment_id, doc.storage_key, doc.mime_type, doc.file_size, doc.checksum,
                                 f"missing: {exc.__class__.__name__}"])
                continue
            ok = hashlib.sha256(data).hexdigest() == doc.checksum
            problems += 0 if ok else 1
            zf.writestr(doc.storage_key, data)
            writer.writerow([doc.id, doc.assessment_id, doc.storage_key, doc.mime_type, len(data), doc.checksum,
                             "ok" if ok else "checksum_mismatch"])
        zf.writestr(MANIFEST, manifest.getvalue())
    print(f"exported {len(documents) - problems}/{len(documents)} documents to {out_path}"
          + (f" - {problems} problem(s), see {MANIFEST} in the zip" if problems else ""))
    return 1 if problems else 0


def restore(zip_path: str) -> int:
    """Upload documents from an export back into the configured storage (skips keys that exist)."""
    from app.db.session import SessionLocal

    storage = get_storage()
    restored = skipped = 0
    with SessionLocal() as db, zipfile.ZipFile(zip_path) as zf:
        rows = list(csv.DictReader(io.StringIO(zf.read(MANIFEST).decode("utf-8"))))
        known = {d.storage_key: d for d in db.scalars(select(Document))}
        for row in rows:
            key = row["storage_key"]
            doc = known.get(key)
            if doc is None or row["status"] != "ok":
                skipped += 1
                continue
            try:
                storage.get(key)
                skipped += 1  # already present
                continue
            except StorageError:
                pass
            data = zf.read(key)
            if hashlib.sha256(data).hexdigest() != doc.checksum:
                print(f"checksum mismatch for document {doc.id}; not restored", file=sys.stderr)
                skipped += 1
                continue
            storage.save(key, data, doc.mime_type)
            restored += 1
    print(f"restored {restored} documents, skipped {skipped}")
    return 0


def main(argv: list[str] | None = None) -> None:
    log_redaction.install()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--out", help="zip file to write")
    group.add_argument("--restore", help="zip file (from --out) to upload back into storage")
    args = parser.parse_args(argv)
    sys.exit(export(args.out) if args.out else restore(args.restore))


if __name__ == "__main__":
    main()
