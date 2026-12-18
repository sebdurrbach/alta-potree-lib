# Task 018: Bound resident node resources

- Status: pending
- Priority: P0
- Prerequisites: 017, 026
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Keep streamed resources bounded as the application visits new regions.
Use task 015's measurements to choose accounting and eviction policy.

## Non-goals

Custom rendering, persistent disk caching, or a worker pool by default.

## Acceptance criteria

- Define what counts toward the resident budget, including root/fallback
  handling and permitted transient overage. Keep selected/fallback nodes
  available according to the policy while evicting unused node resources.
  Verify that eviction preserves selected ancestors as well as descendants
  for additive formats, using the selection contract verified in task 026.
- A browser workload with repeated camera movement demonstrates bounded
  residency; revisiting evicted regions reloads without duplicate nodes.
  Eviction and disposal release owned geometry and materials, and in-flight
  work does not reattach after teardown.
- Compare against task 015 using the same workload. Verify post-disposal
  counters and distinguish measured or estimated resource usage.

## Validation commands and results

Not run; ready to start.

## Decisions and blockers

Eviction protects the selected set, so this task depends on
[026](026-additive-lod.md) correcting the replacement policy that can omit
valid ancestor samples. That prerequisite is complete; no blocker remains.
Choose eviction and reloading granularity after measuring; no LRU design is
assumed.

## Documentation

Document budget defaults and units, eviction/reload behavior and limitations.

## Pipeline review

Task 026 is complete, so task 018 is ready. It remains P0 because bounded
resident resources are required before viewer implementation and package
readiness. No other prerequisite or follow-up changes are needed.
