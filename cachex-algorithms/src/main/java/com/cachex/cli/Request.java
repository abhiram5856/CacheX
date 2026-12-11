package com.cachex.cli;

import java.util.List;

class Request {
    String command;
    String algorithm, implementation, type;
    Integer capacity, numRequests, universeSize, window;
    Integer warmupRuns, measuredRuns, memoryRuns;
    Long seed;
    Double skew, repeatProbability;
    Boolean includeSteps;
    List<String> requests, algorithms, datasets, workloads;
}
