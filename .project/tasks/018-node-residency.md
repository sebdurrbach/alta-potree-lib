# Task 018: Bound resident node resources

- Status: blocked
- Priority: P0
- Prerequisites: 017, 026, [039](039-residency-poc.md), approval of ADR 0008
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md),
  [ADR 0008](../adr/0008-resident-node-eviction.md) (proposed),
  [D-008](../deviations.md#d-008-protected-batch-eviction)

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

Not run; blocked pending explicit owner approval of the policy proposal.

## Decisions and blockers

Eviction must protect the selected set, including ancestors required by
additive EPT selection; prerequisite [026](026-additive-lod.md) is complete.
Implementation is blocked on owner approval of
[ADR 0008](../adr/0008-resident-node-eviction.md), which proposes the resident
accounting, default limit, protected-node policy and eviction granularity. The
[development workflow](../development.md#porting-and-human-decision-checkpoints)
requires approval before changing resource ownership or core selection policy.

### Upstream comparison and proposal for approval

At pinned Potree revision
[`b58a590`](https://github.com/potree/potree/tree/b58a590ed6f1d2d19378f381149539b57f88416f),
`src/LRU.js` tracks loaded nodes selected during visibility traversal and
disposes an LRU node and its loaded descendants while resident points exceed
`Potree.pointLoadLimit`; `src/viewer/viewer.js` sets that limit to twice the
visible point budget. The proposal is to count loaded points, default to
2,000,000 resident points, protect roots and caller-selected nodes plus all
their ancestors, and evict least-recently-selected unprotected child batches
through existing `dispose()`. Batch eviction matches the loader's batch reload
unit, so revisits do not re-download retained siblings. Parents can reload
children on revisit. If
mandatory protected fallback exceeds the limit, report overage rather than
discard it.

Task 015 measured EPT at 263,007 points / 5,523,147 CPU geometry-array bytes
and COPC at 341,989 points / 7,181,769 bytes. Point counts follow Potree's
accounting but are only a resource proxy; byte accounting is an alternative
that better represents CPU arrays but does not measure GPU memory. Subtree
disposal can discard useful siblings, while finer node eviction needs separate
reload semantics. No proposal has been approved or implemented. ADR 0008 lists
the tests and workload comparison expected as approval evidence. The owner
asked for a proof of concept before deciding; [task 039](039-residency-poc.md)
provides it, and ADR 0008 stays proposed until then.

## Pipeline review

Task 019 remains independently ready. Existing prerequisites already keep
tasks 020 and 023 behind task 018; no dependency or follow-up changes are
needed. No implementation or demo changes were made while awaiting the policy
checkpoint.

## Documentation

Document budget defaults and units, eviction/reload behavior and limitations.

## Pipeline review

Task 026 is complete, so task 018 is ready. It remains P0 because bounded
resident resources are required before viewer implementation and package
readiness. No other prerequisite or follow-up changes are needed.
