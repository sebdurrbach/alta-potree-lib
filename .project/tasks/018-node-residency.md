# Task 018: Bound resident node resources

- Status: pending
- Prerequisites: 017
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
- A browser workload with repeated camera movement demonstrates bounded
  residency; revisiting evicted regions reloads without duplicate nodes.
  Eviction and disposal release owned geometry and materials, and in-flight
  work does not reattach after teardown.
- Compare against task 015 using the same workload. Verify post-disposal
  counters and distinguish measured or estimated resource usage.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Choose eviction and reloading granularity after measuring; no LRU design is
assumed.

## Documentation

Document budget defaults and units, eviction/reload behavior and limitations.

## Pipeline review

Pending completion.
