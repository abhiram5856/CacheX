# CacheX Engine Integration Guide (CLI + JSON)

> **Full Team Implementation Guide**: See [../../docs/TEAM_BACKEND_AND_FRONTEND_GUIDE.md](../../docs/TEAM_BACKEND_AND_FRONTEND_GUIDE.md) for the complete Role B (FastAPI) and Role C (React) specification, faculty requirements checklist, Docker deployment instructions, and frontend visualization rules.

The Java algorithm & benchmark engine (`cachex-algorithms/target/cachex.jar`) communicates over **stdin/stdout** using JSON, making it easy for the Python/FastAPI backend to call via `subprocess`.

## 1. Build the JAR

```bash
cd cachex-algorithms
mvn package -DskipTests
```

This produces `cachex-algorithms/target/cachex.jar` (shaded fat JAR with Gson included and `com.cachex.cli.Main` as the main class).

## 2. Commands & Request Schema

Send one JSON object on `stdin`. All fields are optional unless marked **required**.

| Command | Fields |
|---|---|
| `simulate` | `algorithm` (**required**: `"FIFO"`, `"LRU"`, `"LFU"`), `capacity` (**required**, `>= 0`), `requests` (**required**, array of strings), `implementation` (`"optimized"` default, or `"reference"`), `includeSteps` (default `true`) |
| `compare` | Same as `simulate`, except `algorithms` (array of algorithm names, default `["FIFO","LRU","LFU"]`) replaces `algorithm` |
| `workload` | `type` (**required**: `"uniform"`, `"zipfian"`, `"recency"`, `"sequential"`), `numRequests` (**required**), `universeSize` (**required**), `seed` (default `42`), `skew` (default `1.0`), `repeatProbability` (default `0.7`), `window` (default `10`) |
| `benchmark` | `datasets` (`["SMALL","MEDIUM","LARGE","STRESS"]`, default `["SMALL"]`), `workloads` (default all four), `capacity` (default `100`), `universeSize` (default `1000`), `seed` (default `42`), `warmupRuns` (default `5`), `measuredRuns` (default `15`), `memoryRuns` (default `5`) |

## 3. Response Schema & Exit Codes

Every response on `stdout` is a single JSON object containing `"ok"`:
- Exit code `0`: success (`{"ok": true, ...}`)
- Exit code `1`: invalid request / bad input (`{"ok": false, "error": "..."}`)
- Exit code `2`: internal error (`{"ok": false, "error": "..."}`; stack traces go to `stderr`, never `stdout`)

Command-specific payloads:
- `simulate`: `algorithm`, `implementation`, `capacity`, `stats`, `steps`
- `compare`: `capacity`, `implementation`, `totalRequests`, `results` (list of `simulate`-style objects)
- `workload`: `description`, `requests`
- `benchmark`: `results` (list of benchmark rows matching `benchmark.csv` columns)

### State Ordering Convention
`state` in each step record is always ordered **next eviction victim first**:
- **FIFO**: oldest → newest
- **LRU**: least recently used → most recently used
- **LFU**: lowest frequency → highest frequency (ties broken LRU: oldest first)

## 4. Constraints & Rules
1. **String keys**: Product IDs must be passed as strings (e.g., `str(product_id)` in Python). Null keys are rejected.
2. **Step trace limit**: `includeSteps=true` is capped at `50,000` requests. Above that, set `"includeSteps": false`.
3. **Workload limit**: `workload` supports up to `1,000,000` requests.
4. **Benchmarks**: API-triggered `benchmark` calls should use `SMALL` or `MEDIUM` with low run counts; run large sweeps offline via `BenchmarkMain`.

## 5. Python / FastAPI Example

```python
import asyncio
import json
import os
import subprocess

JAR = os.environ.get("CACHEX_JAR", "cachex-algorithms/target/cachex.jar")


class CacheXError(Exception):
    def __init__(self, message: str, exit_code: int):
        super().__init__(message)
        self.exit_code = exit_code  # 1 = bad request, 2 = engine bug


def call_engine(request: dict, timeout: float = 30.0) -> dict:
    proc = subprocess.run(
        ["java", "-jar", JAR],
        input=json.dumps(request),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=timeout,
    )
    try:
        data = json.loads(proc.stdout)
    except json.JSONDecodeError:
        raise CacheXError(
            f"No valid JSON from engine: {proc.stderr[:500]}", proc.returncode
        )
    if not data.get("ok"):
        raise CacheXError(data.get("error", "unknown error"), proc.returncode)
    return data


async def run_cachex(request: dict) -> dict:
    return await asyncio.to_thread(call_engine, request)
```

### FastAPI Integration Tips
- Map `exit_code == 1` to HTTP `400` / `422` and `exit_code == 2` to HTTP `500`.
- Ensure Java 17+ is installed on the backend host (`java -version`).
- Set `CACHEX_JAR` in environment config if running outside the repo root.
