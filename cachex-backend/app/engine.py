"""Bridge between FastAPI and the Java engine.

Protocol: one JSON object on stdin -> one JSON object on stdout.
Exit codes: 0 ok, 1 bad request (validation), 2 internal engine error.
"""
import asyncio
import functools
import json
import re
import shutil
import subprocess

from . import config


class CacheXError(Exception):
    """Raised for any engine failure; carries the HTTP status to return."""

    def __init__(self, message: str, status_code: int):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def jar_present() -> bool:
    return config.JAR_PATH.is_file()


def java_found() -> bool:
    return shutil.which(config.JAVA_BIN) is not None


def parse_java_major(text: str) -> int | None:
    """Extract the major version from `java -version` output.

    Handles 'version "21.0.8"' -> 21 and the legacy 'version "1.8.0_341"' -> 8.
    """
    m = re.search(r'version "(\d+)(?:\.(\d+))?', text)
    if not m:
        return None
    major = int(m.group(1))
    return int(m.group(2)) if major == 1 and m.group(2) else major


@functools.lru_cache(maxsize=1)
def java_major_version() -> int | None:
    """Major version of the configured Java, or None if it cannot be determined.

    Cached: /health is polled often and each call would otherwise start a JVM.
    """
    try:
        proc = subprocess.run(
            [config.JAVA_BIN, "-version"], capture_output=True, text=True, timeout=15
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return parse_java_major(proc.stderr + proc.stdout)


def call_engine_sync(request: dict, timeout: float | None = None) -> dict:
    timeout = timeout or config.DEFAULT_TIMEOUT
    if not jar_present():
        raise CacheXError(
            f"cachex.jar not found at {config.JAR_PATH}. Build it with "
            "'mvn package -DskipTests' in cachex-algorithms/ or set CACHEX_JAR.",
            503,
        )
    try:
        proc = subprocess.run(
            [config.JAVA_BIN, "-jar", str(config.JAR_PATH)],
            input=json.dumps(request),
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        raise CacheXError(f"Engine timed out after {timeout:.0f}s", 504)
    except FileNotFoundError:
        raise CacheXError(
            f"Java executable '{config.JAVA_BIN}' not found. Install Java 17+ "
            "or set CACHEX_JAVA_BIN.",
            503,
        )

    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError:
        # Typical cause: wrong Java version (UnsupportedClassVersionError) or a crash.
        raise CacheXError(
            f"Engine returned invalid output (exit {proc.returncode}): "
            f"{proc.stderr.strip()[:500]}",
            500,
        )

    if not isinstance(data, dict) or not data.get("ok") or proc.returncode != 0:
        message = data.get("error", "Unknown engine error") if isinstance(data, dict) else "Malformed engine output"
        status = 400 if proc.returncode == 1 else 500
        raise CacheXError(message, status)
    return data


# Bounded concurrency so a burst of requests can't spawn dozens of JVMs.
_semaphore = asyncio.Semaphore(config.MAX_CONCURRENT_ENGINES)


async def call_engine(request: dict, timeout: float | None = None) -> dict:
    # to_thread keeps the event loop free while the JVM runs.
    async with _semaphore:
        return await asyncio.to_thread(call_engine_sync, request, timeout)
