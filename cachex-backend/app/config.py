"""Runtime configuration, read once from environment variables.

Defaults are resolved relative to this file (not the current working
directory), so the server starts correctly no matter where uvicorn is run from.
"""
import os
from pathlib import Path

# <repo>/cachex-backend/app/config.py -> parents[2] == <repo>
REPO_ROOT = Path(__file__).resolve().parents[2]
_ALGO_DIR = REPO_ROOT / "cachex-algorithms"

JAR_PATH = Path(os.environ.get("CACHEX_JAR", _ALGO_DIR / "target" / "cachex.jar"))
JAVA_BIN = os.environ.get("CACHEX_JAVA_BIN", "java")
RESULTS_DIR = Path(os.environ.get("CACHEX_RESULTS_DIR", _ALGO_DIR / "results"))

# Seconds before a subprocess is killed and the API answers 504.
DEFAULT_TIMEOUT = float(os.environ.get("CACHEX_TIMEOUT", "30"))
WORKLOAD_TIMEOUT = float(os.environ.get("CACHEX_WORKLOAD_TIMEOUT", "90"))
BENCHMARK_TIMEOUT = float(os.environ.get("CACHEX_BENCHMARK_TIMEOUT", "180"))

# Each request spawns a JVM (~100-300 MB). Cap how many run at once.
MAX_CONCURRENT_ENGINES = int(os.environ.get("CACHEX_MAX_CONCURRENT", "4"))

# Comma-separated list of allowed browser origins. "*" is fine here because the
# API has no auth/cookies; restrict it to your Vercel URL in production.
CORS_ORIGINS = [
    o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()
]
