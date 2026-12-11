package com.cachex.model;

import java.util.List;

public record StepRecord(int step, String key, boolean hit, String evictedKey, List<String> state) {}
