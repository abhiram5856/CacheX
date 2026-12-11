# CacheX Backend (FastAPI)

HTTP API gateway connecting clients (such as a React frontend) to the Java algorithm & benchmark engine (`cachex-algorithms/target/cachex.jar`) over stdin/stdout JSON via `asyncio.to_thread`.

## Prerequisites

1. **Java 17+** installed (`java -version`). If your default `PATH` uses an older JDK, set `JAVA_HOME` or `CACHEX_JAVA_BIN`.
2. **Built engine JAR**:
   ```bash
   cd ../cachex-algorithms
   mvn package -DskipTests
   ```
3. **Python 3.10+** and dependencies:
   ```bash
   cd ../cachex-backend
   pip install -r requirements.txt
   ```

## Run the Server

```bash
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI docs are available at `http://localhost:8000/docs`.

### Environment Overrides (`CACHEX_` prefix)

| Variable | Default | Purpose |
|---|---|---|
| `CACHEX_JAR_PATH` | `../cachex-algorithms/target/cachex.jar` | Path to shaded Java CLI jar |
| `CACHEX_JAVA_BIN` | `$JAVA_HOME/bin/java` or `java` | Java 17+ executable |
| `CACHEX_RESULTS_DIR` | `../cachex-algorithms/results` | Directory for saved benchmark JSONs |
| `CACHEX_DEFAULT_TIMEOUT_SEC` | `30.0` | Timeout for `simulate` / `compare` / `workload` |
| `CACHEX_BENCHMARK_TIMEOUT_SEC` | `180.0` | Timeout for `benchmark` |

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Checks if `cachex.jar` is present and reports Java path |
| `POST` | `/api/simulate` | Simulate a single policy (`FIFO`, `LRU`, `LFU`) with optional step trace |
| `POST` | `/api/compare` | Compare policies side-by-side on the same request sequence |
| `POST` | `/api/workload` | Generate reproducible `uniform`, `zipfian`, `recency`, or `sequential` sequences |
| `POST` | `/api/simulate-workload` | Generate a workload and compare policies in one request |
| `POST` | `/api/benchmark` | Run the Phase 7 benchmark harness (recommended for `SMALL`/`MEDIUM`) |
| `GET` | `/api/benchmarks/saved?suite=e1-cap100` | Return precomputed benchmark JSON (`e1-cap100` or `smoke`) |

## Tests

```bash
python -m pytest -v
```
