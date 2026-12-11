from typing import Literal
from pydantic import BaseModel, Field, field_validator


Algorithm = Literal["FIFO", "LRU", "LFU"]
Implementation = Literal["optimized", "reference"]
WorkloadType = Literal["uniform", "zipfian", "recency", "sequential"]
DatasetName = Literal["SMALL", "MEDIUM", "LARGE", "STRESS"]


def _normalize_algo(v: str) -> str:
    return v.strip().upper()


def _normalize_lower(v: str) -> str:
    return v.strip().lower()


class SimulateRequest(BaseModel):
    algorithm: Algorithm
    capacity: int = Field(..., ge=0)
    requests: list[str]
    implementation: Implementation = "optimized"
    includeSteps: bool = True

    @field_validator("algorithm", mode="before")
    @classmethod
    def normalize_algorithm(cls, v: str) -> str:
        return _normalize_algo(v) if isinstance(v, str) else v

    @field_validator("implementation", mode="before")
    @classmethod
    def normalize_implementation(cls, v: str) -> str:
        return _normalize_lower(v) if isinstance(v, str) else v


class CompareRequest(BaseModel):
    algorithms: list[Algorithm] = Field(default_factory=lambda: ["FIFO", "LRU", "LFU"])
    capacity: int = Field(..., ge=0)
    requests: list[str]
    implementation: Implementation = "optimized"
    includeSteps: bool = True

    @field_validator("algorithms", mode="before")
    @classmethod
    def normalize_algorithms(cls, v: list[str]) -> list[str]:
        if isinstance(v, list):
            return [_normalize_algo(item) if isinstance(item, str) else item for item in v]
        return v

    @field_validator("implementation", mode="before")
    @classmethod
    def normalize_implementation(cls, v: str) -> str:
        return _normalize_lower(v) if isinstance(v, str) else v


class WorkloadRequest(BaseModel):
    type: WorkloadType
    numRequests: int = Field(..., ge=0, le=1_000_000)
    universeSize: int = Field(..., ge=1)
    seed: int = 42
    skew: float = Field(1.0, ge=0.0)
    repeatProbability: float = Field(0.7, ge=0.0, le=1.0)
    window: int = Field(10, ge=1)

    @field_validator("type", mode="before")
    @classmethod
    def normalize_type(cls, v: str) -> str:
        return _normalize_lower(v) if isinstance(v, str) else v


class BenchmarkRequest(BaseModel):
    datasets: list[DatasetName] = Field(default_factory=lambda: ["SMALL"])
    workloads: list[WorkloadType] = Field(
        default_factory=lambda: ["uniform", "zipfian", "recency", "sequential"]
    )
    capacity: int = Field(100, ge=1)
    universeSize: int = Field(1000, ge=1)
    seed: int = 42
    warmupRuns: int = Field(5, ge=0)
    measuredRuns: int = Field(15, ge=1)
    memoryRuns: int = Field(5, ge=1)

    @field_validator("datasets", mode="before")
    @classmethod
    def normalize_datasets(cls, v: list[str]) -> list[str]:
        if isinstance(v, list):
            return [_normalize_algo(item) if isinstance(item, str) else item for item in v]
        return v

    @field_validator("workloads", mode="before")
    @classmethod
    def normalize_workloads(cls, v: list[str]) -> list[str]:
        if isinstance(v, list):
            return [_normalize_lower(item) if isinstance(item, str) else item for item in v]
        return v


class SimulateWorkloadRequest(BaseModel):
    workload: WorkloadRequest
    capacity: int = Field(..., ge=0)
    algorithms: list[Algorithm] = Field(default_factory=lambda: ["FIFO", "LRU", "LFU"])
    implementation: Implementation = "optimized"
    includeSteps: bool = True

    @field_validator("algorithms", mode="before")
    @classmethod
    def normalize_algorithms(cls, v: list[str]) -> list[str]:
        if isinstance(v, list):
            return [_normalize_algo(item) if isinstance(item, str) else item for item in v]
        return v

    @field_validator("implementation", mode="before")
    @classmethod
    def normalize_implementation(cls, v: str) -> str:
        return _normalize_lower(v) if isinstance(v, str) else v


class CacheStatsOut(BaseModel):
    totalRequests: int
    hits: int
    misses: int
    evictions: int
    hitRatio: float
    missRatio: float


class StepRecordOut(BaseModel):
    step: int
    key: str
    hit: bool
    evictedKey: str | None
    state: list[str]


class SimulateResponse(BaseModel):
    ok: bool = True
    algorithm: Algorithm
    implementation: Implementation
    capacity: int
    stats: CacheStatsOut
    steps: list[StepRecordOut]


class CompareResponse(BaseModel):
    ok: bool = True
    capacity: int
    implementation: Implementation
    totalRequests: int
    results: list[dict]


class WorkloadResponse(BaseModel):
    ok: bool = True
    description: str
    requests: list[str]


class BenchmarkResponse(BaseModel):
    ok: bool = True
    results: list[dict]
