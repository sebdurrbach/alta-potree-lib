# Task 039: Prototype resident node eviction

- Status: pending
- Priority: P0
- Prerequisites: 017, 026
- Related specs / ADRs: [ADR 0008](../adr/0008-resident-node-eviction.md)
  (proposed), [D-008](../deviations.md#d-008-protected-batch-eviction),
  [task 018](018-node-residency.md)

## Goal and scope

Build a throwaway proof of concept of ADR 0008's protected batch eviction to
decide whether it is reliable and worth adopting over Potree's per-node LRU.
The result informs the owner's decision on ADR 0008; it is not the production
implementation.

## Non-goals

Exporting a public API, documenting usage, changing loader or queue semantics,
or adopting the policy. Prototype code stays in tests or test fixtures, or on
a branch, and is not merged into `src/` without an approved ADR.

## Upstream comparison

Compare against pinned Potree `b58a590` `src/LRU.js` and the 2× point-load
limit in `src/viewer/viewer.js`, as summarized in ADR 0008 and D-008.

## Acceptance criteria

- Using the tracked EPT LAZ and COPC fixtures and a scripted camera path that
  leaves and revisits regions under a deliberately low limit, report:
  resident points over time against the limit plus reported protected
  overage; requests and decodes on revisit (no retained sibling re-downloaded,
  no duplicate nodes); whether any selected node or required ancestor was
  disposed; and post-teardown geometry, material, scene and worker counters.
- Compare the same workload with a per-node LRU variant and with no eviction,
  and with task 015's measurements. Label measured versus estimated values.
- Record findings, limitations and a recommendation to approve, adjust or
  reject ADR 0008.

## Validation commands and results

Not run.

## Decisions and blockers

None; the prototype does not require ADR 0008 approval because it does not
change shipped behavior.

## Documentation

None expected; no user-facing behavior changes.

## Manual demo check

Nothing new to check.

## Pipeline review

Task 018 depends on this task and on ADR 0008 approval.
