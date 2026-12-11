package com.cachex.workloads;

import java.util.List;

public interface WorkloadGenerator {
    String name();
    String description();      // name + parameters, for reports
    List<String> generate();   // a new list each call; same parameters -> same list
}
