import asyncio
import json
import subprocess
from pathlib import Path
from typing import Any

from app.config import settings


class CacheXError(Exception):
    """Base error raised when invoking the Java CacheX engine."""

    def __init__(self, message: str, status_code: int = 500, exit_code: int | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.exit_code = exit_code


def call_engine_sync(
    payload: dict[str, Any],
    *,
    jar_path: Path | None = None,
    java_bin: str | None = None,
    timeout: float | None = None,
) -> dict[str, Any]:
    """Execute one synchronous JSON request against cachex.jar via stdin/stdout."""
    jar = jar_path or settings.jar_path
    java = java_bin or settings.java_bin
    effective_timeout = timeout if timeout is not None else settings.default_timeout_sec

    if not jar.is_file():
        raise CacheXError(
            f"CacheX JAR not found at '{jar}'. Build it with: cd cachex-algorithms && mvn package -DskipTests",
            status_code=500,
        )

    try:
        proc = subprocess.run(
            [java, "-jar", str(jar)],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=effective_timeout,
        )
    except FileNotFoundError as exc:
        raise CacheXError(
            f"Java runtime '{java}' not found. Install Java 17+ or set CACHEX_JAVA_BIN.",
            status_code=500,
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise CacheXError(
            f"CacheX engine timed out after {effective_timeout}s.",
            status_code=504,
        ) from exc

    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError as exc:
        stderr_preview = (proc.stderr or "").strip()[:500]
        raise CacheXError(
            f"Invalid JSON from CacheX engine (exit={proc.returncode}): {stderr_preview}",
            status_code=500,
            exit_code=proc.returncode,
        ) from exc

    if not data.get("ok"):
        status = 400 if proc.returncode == 1 else 500
        raise CacheXError(
            data.get("error", "Unknown CacheX engine error"),
            status_code=status,
            exit_code=proc.returncode,
        )

    return data


async def call_engine(
    payload: dict[str, Any],
    *,
    timeout: float | None = None,
) -> dict[str, Any]:
    """Run call_engine_sync off the FastAPI event loop."""
    return await asyncio.to_thread(call_engine_sync, payload, timeout=timeout)
