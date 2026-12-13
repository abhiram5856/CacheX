"""Request models. Field names are camelCase on the wire to match the Java engine.

Validation here catches obviously bad input (422) before a JVM is spawned.
Rules that only the engine knows (e.g. the 50,000-request step-trace cap) are
deliberately NOT duplicated here: the engine rejects them and we map that to 400.
"""
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Algorithm = Literal["FIFO", "LRU", "LFU"]
Implementation = Literal["optimized", "reference"]
WorkloadType = Literal["uniform", "zipfian", "recency", "sequential"]

MAX_REQUESTS = 1_000_000  # same ceiling as the engine's workload limit


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    def to_engine(self, command: str) -> dict:
        """Engine payload: command + camelCase fields, unset optionals omitted."""
        return {"command": command, **self.model_dump(by_alias=True, exclude_none=True)}


class SimulateRequest(CamelModel):
    algorithm: Algorithm
    capacity: int = Field(ge=0)
    # list[str] is strict in pydantic v2: ints and nulls are rejected (keys must be strings).
    requests: list[str] = Field(max_length=MAX_REQUESTS)
    implementation: Implementation = "optimized"
    include_steps: bool = True


class CompareRequest(CamelModel):
    capacity: int = Field(ge=0)
    requests: list[str] = Field(max_length=MAX_REQUESTS)
    algorithms: list[Algorithm] = Field(default_factory=lambda: ["FIFO", "LRU", "LFU"], min_length=1)
    implementation: Implementation = "optimized"
    include_steps: bool = True


class WorkloadRequest(CamelModel):
    type: WorkloadType
    num_requests: int = Field(ge=0, le=MAX_REQUESTS)
    universe_size: int = Field(ge=1)
    # Left as None so the engine's own defaults (seed 42, skew 1.0, ...) apply.
    seed: Optional[int] = None
    skew: Optional[float] = Field(default=None, ge=0)
    repeat_probability: Optional[float] = Field(default=None, ge=0, le=1)
    window: Optional[int] = Field(default=None, ge=1)


class SimulateWorkloadRequest(WorkloadRequest):
    """Generate a workload, then compare policies on it (no step traces)."""

    capacity: int = Field(ge=0)
    algorithms: list[Algorithm] = Field(default_factory=lambda: ["FIFO", "LRU", "LFU"], min_length=1)
    implementation: Implementation = "optimized"

    def workload_payload(self) -> dict:
        return {
            "command": "workload",
            **self.model_dump(
                by_alias=True,
                exclude_none=True,
                exclude={"capacity", "algorithms", "implementation"},
            ),
        }


class BenchmarkRequest(CamelModel):
    # Only fast datasets may be run live; LARGE/STRESS come from saved results.
    datasets: list[Literal["SMALL", "MEDIUM"]] = Field(default_factory=lambda: ["SMALL"], min_length=1)
    workloads: Optional[list[WorkloadType]] = None
    capacity: int = Field(default=100, ge=0)
    universe_size: int = Field(default=1000, ge=1)
    seed: int = 42
    warmup_runs: int = Field(default=5, ge=0, le=20)
    measured_runs: int = Field(default=15, ge=1, le=30)
    memory_runs: int = Field(default=5, ge=0, le=10)
