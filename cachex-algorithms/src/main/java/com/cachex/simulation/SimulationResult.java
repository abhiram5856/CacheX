package com.cachex.simulation;

import com.cachex.model.CacheStats;
import com.cachex.model.StepRecord;
import java.util.List;

public record SimulationResult(CacheStats stats, List<StepRecord> steps) {}
