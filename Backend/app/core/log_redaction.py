"""Mask secrets in application log messages (Stage 14).

Installed once at start-up (API and worker). It wraps the log-record factory, so
every record from every logger is redacted before any handler formats it:
bearer tokens, JWTs, OpenAI-style keys, password/secret/token assignments and
passwords inside database URLs.

This is a safety net. Code must still never log request bodies, document text,
OCR text or evaluation content.
"""

from __future__ import annotations

import logging
import re

MASK = "[REDACTED]"

_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/=-]+"), f"Bearer {MASK}"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}"), MASK),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{8,}"), MASK),
    (
        re.compile(
            r"(?i)\b(password|passwd|pwd|secret|token|api[_-]?key|service_role_key|authorization)"
            r"(\"?\s*[=:]\s*\"?)([^\s\",;&]+)"
        ),
        rf"\1\2{MASK}",
    ),
    (re.compile(r"(://[^:/\s@]+:)([^@\s]+)(@)"), rf"\1{MASK}\3"),
]


def redact(text: str) -> str:
    for pattern, replacement in _PATTERNS:
        text = pattern.sub(replacement, text)
    return text


_installed = False


def install() -> None:
    """Wrap the global LogRecord factory so all messages are redacted. Idempotent."""
    global _installed
    if _installed:
        return
    previous = logging.getLogRecordFactory()

    def factory(*args, **kwargs) -> logging.LogRecord:
        record = previous(*args, **kwargs)
        try:
            message = record.getMessage()
        except Exception:  # noqa: BLE001 - a bad format string must not break logging
            return record
        cleaned = redact(message)
        if cleaned != message or record.args:
            record.msg, record.args = cleaned, ()
        return record

    logging.setLogRecordFactory(factory)
    _installed = True
