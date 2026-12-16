# Task 015: Measure streaming and rendering workloads

- Status: pending
- Prerequisites: 014
- Related: [specs](../specs.md)

## Goal and scope

Establish a repeatable, pre-optimization WebGL workload using representative
multilevel data and a fixed camera path or scripted sequence of expansions.
Include a range-backed workload so COPC costs are visible.

## Non-goals

Optimizing decoders, introducing production telemetry or setting universal
timing gates from one machine.

## Acceptance criteria

- Record fixture provenance and exact workload, browser, hardware or
  software-rendering configuration, and repetition method. Use an existing
  tracked fixture where practical; document retrieval and redistribution
  constraints for any additional dataset.
- Record time to first rendered cloud, frame timing, request and worker peaks,
  point counts, estimated resident geometry bytes or a documented proxy,
  and resource counts after repeated load/render/dispose cycles.
- Identify which quantities can be deterministic correctness gates and
  which are comparison-only measurements. Record measurable targets or
  rationale for deferral for tasks 016–018.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Record measurement limitations; do not describe estimates as GPU memory.

## Documentation

Record workload and results in project guidance. No public API change planned.

## Pipeline review

Pending completion.
