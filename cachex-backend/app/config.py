from pathlib import Path
import os
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_JAR = REPO_ROOT / "cachex-algorithms" / "target" / "cachex.jar"
DEFAULT_RESULTS = REPO_ROOT / "cachex-algorithms" / "results"


def _default_java_bin() -> str:
    env_bin = os.environ.get("CACHEX_JAVA_BIN")
    if env_bin:
        return env_bin
    java_home = os.environ.get("JAVA_HOME")
    if java_home:
        candidate = Path(java_home) / "bin" / ("java.exe" if os.name == "nt" else "java")
        if candidate.exists():
            return str(candidate)
    return "java"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CACHEX_", extra="ignore")

    jar_path: Path = DEFAULT_JAR
    java_bin: str = _default_java_bin()
    results_dir: Path = DEFAULT_RESULTS
    default_timeout_sec: float = 30.0
    benchmark_timeout_sec: float = 180.0
    cors_origins: list[str] = ["*"]


settings = Settings()
