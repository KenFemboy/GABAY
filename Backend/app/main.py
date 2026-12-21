import logging
import uuid

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core import log_redaction
from app.core.config import get_settings
from app.core.errors import APIError
from app.db.session import engine
from app.routers import (
    activity_templates,
    analytics,
    app_settings,
    assessments,
    auth,
    evaluations,
    extractions,
    files,
    goals,
    home,
    iep,
    ilaw,
    learners,
    matching,
    notifications,
    progress,
    quicklog,
    school_years,
    users,
)
from app.routers import (
    audit as audit_router,
)
from app.services import audit
from app.services.ocr_service import tesseract_status

log_redaction.install()
logger = logging.getLogger("gabay.api")
settings = get_settings()
app = FastAPI(title=settings.app_name, version=settings.app_version)


def client_ip(request: Request) -> str | None:
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()[:45]
    return request.client.host if request.client else None


@app.middleware("http")
async def request_context_and_security_headers(request: Request, call_next):
    """Request context for audit rows, plus security headers on every response."""
    request_id = str(uuid.uuid4())
    token = audit.set_request_context(
        audit.RequestContext(
            ip_address=client_ip(request),
            user_agent=request.headers.get("user-agent"),
            request_id=request_id,
        )
    )
    try:
        response = await call_next(request)
    finally:
        audit.reset_request_context(token)

    path = request.url.path
    response.headers["X-Request-ID"] = request_id
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    if path.startswith("/api/files/"):
        # Signed document links are shown in an <iframe> by the frontend.
        response.headers["Content-Security-Policy"] = f"frame-ancestors 'self' {settings.frontend_origin}"
    else:
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Content-Security-Policy", "frame-ancestors 'none'")
    if path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # The website reads the file name of IEP and evaluation downloads from this header.
    expose_headers=["Content-Disposition"],
)


def error_response(
    code: str,
    message: str,
    status_code: int,
    *,
    details: list[dict] | None = None,
    headers: dict[str, str] | None = None,
    extra: dict | None = None,
) -> JSONResponse:
    error: dict = {**(extra or {}), "code": code, "message": message}
    if details:
        error["details"] = details
    return JSONResponse(status_code=status_code, content={"error": error}, headers=headers)


@app.exception_handler(APIError)
async def api_error_handler(request: Request, exc: APIError) -> JSONResponse:
    return error_response(
        exc.code, exc.message, exc.status_code, details=exc.details, headers=exc.headers, extra=exc.extra
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    return error_response("http_error", str(exc.detail), exc.status_code, headers=exc.headers)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Last resort: log the details server-side, return a generic error (no stack trace)."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return error_response("server_error", "Something went wrong on the server. Please try again.", 500)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    details = []
    for err in exc.errors():
        loc = [str(part) for part in err.get("loc", ()) if part not in ("body", "query", "path")]
        if err.get("type") == "missing":
            message = "This field is required."
        else:
            message = str(err.get("msg", "Invalid value.")).removeprefix("Value error, ")
        details.append({"field": ".".join(loc), "message": message})
    return error_response("validation_error", "The request data is invalid.", 422, details=details)


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(learners.router)
app.include_router(assessments.router)
app.include_router(files.router)
app.include_router(extractions.router)
app.include_router(goals.router)
app.include_router(matching.router)
app.include_router(iep.router)
app.include_router(ilaw.router)
app.include_router(progress.router)
app.include_router(evaluations.router)
app.include_router(analytics.router)
app.include_router(audit_router.router)
app.include_router(home.router)
app.include_router(quicklog.router)
app.include_router(school_years.router)
app.include_router(notifications.router)
app.include_router(app_settings.router)
app.include_router(activity_templates.router)


@app.get("/api/health")
def health() -> dict:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return {
            "status": "degraded",
            "database": "unavailable",
            "error": {
                "code": "database_unavailable",
                "message": "The API is running, but the database connection is unavailable.",
            },
        }
    return {"status": "ok", "database": "ok"}


@app.get("/api/version")
def version() -> dict:
    return {"name": settings.app_name, "version": settings.app_version}


@app.get("/api/config/status")
def config_status() -> dict:
    return {
        "environment": settings.environment,
        "frontend_origin": settings.frontend_origin,
        "database_configured": bool(settings.database_url),
        "storage_backend": settings.storage_backend,
        **tesseract_status(settings),
        "pgvector": pgvector_version(),
        "evaluation_ai": {
            "enabled": settings.evaluation_ai_enabled,
            "configured": settings.evaluation_ai_configured,
        },
    }


def pgvector_version() -> str | None:
    """Installed pgvector version, or None (not PostgreSQL, not installed, or DB down)."""
    try:
        with engine.connect() as connection:
            if connection.dialect.name != "postgresql":
                return None
            return connection.execute(
                text("SELECT extversion FROM pg_extension WHERE extname = 'vector'")
            ).scalar()
    except SQLAlchemyError:
        return None
