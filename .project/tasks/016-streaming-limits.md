# Task 016: Bound streaming work

- Status: done
- Priority: P0
- Prerequisites: 015
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Introduce an explicit resource owner that bounds work from concurrent
expansion requests, not only initial cloud loads. Decide how it integrates
with the optional session and standalone loaders before changing contracts.

## Non-goals

Camera policy, eviction, worker reuse without evidence, or renderer changes.

## Acceptance criteria

- Document the scope and units of limits for active network/decode work and
  queued demand. Concurrent expansion across clouds respects the owner's
  bounds, including hierarchy-page and range-backed loads.
- Duplicate requests do not start duplicate work. Tests cover saturation,
  cancellation of queued and active work, typed failures, and disposal
  without late scene attachments or stalled promises. Include compressed
  and range-backed browser cases and keep the supported-format suite green.
- Standalone usage remains documented; any intentional changes to existing
  session limits are explicit. Compare peak work against task 015.

## Validation commands and results

On 2026-12-16:

- `npm --prefix packages/library test` — passed, 6/6, including packed-browser
  tests for duplicate session expansion, a two-operation cap across five
  clouds, saturation, active and queued cancellation, EPT LAZ, COPC range
  requests, disposal and real-cloud cleanup.
- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed.
- `npm --prefix packages/library pack --dry-run --json` — passed; 1,887 files,
  no `.project/` guidance in the package.
- `git diff --check` — passed.

The repeatable Chromium/SwiftShader stream workload ran three cycles for each
fixture through `PointCloudSession`. EPT LAZ peaked at 4 concurrent fixture
requests and 4 decoder workers; COPC peaked at 4 requests/workers, with all
108 fixture requests byte-ranged. Both returned workers to zero, disposed all
11/9 geometries and materials per cycle, and left zero scene nodes and
renderer geometries. Task 015 measured peaks of 7 requests/workers for EPT
and 8 for COPC. Timings remain comparison-only; the test enforces the active
limit and cleanup, not timing.

## Decisions and blockers

The retrospective upstream comparison is recorded in
[D-003](../deviations.md#d-003-bounded-node-queue-and-atomic-expansion).
[ADR 0007](../adr/0007-node-load-queue.md) records the current behavior and
alternatives for review, not as retroactive approval.

`PointCloudSession` now owns expansion scheduling independently of its
initial-load queue. `maxConcurrentNodeLoads` defaults to 4 and counts active
node operations through hierarchy resolution/page fetch, point-data requests
(including COPC ranges) and decode. POC hierarchy-page fetches are individual
scheduled operations. The active default of 4 is below both measured fixture
peaks. `maxQueuedNodeLoads` defaults to 64, enough for eight maximum-size
eight-child batches if all are waiting; hierarchy-page work consumes the same
bounded queue. It counts waiting node or hierarchy-page operations and accepts
zero. The initial-load
`maxConcurrentLoads` contract is unchanged. Queue overflow rejects with
`PointCloudLoadError` stage `capacity`; expansion is all-or-nothing and can be
retried after demand drops. Aborting/disposal removes queued work and cancels
active fetches and workers. Standalone `loadPointCloud()` remains unbounded
across clouds and keeps its existing per-node child fan-out; this distinction
is documented.

## Documentation

Updated `packages/library/README.md` with defaults, units, queue overflow,
ownership/cancellation and standalone behavior. This public contract change
requires the documentation update. The local demo uses standalone loading;
its behavior is unchanged, so there is no new demo interaction to check.

## Pipeline review

Task 017 is now ready to use the session's enforced expansion cap for
camera-driven selection; task 018 remains dependent on 017. Task 019 remains
independently ready. No new task or prerequisite change is justified: the
tracked multilevel EPT and range-backed COPC fixtures exercise the cap, and
the COPC fixture's single expansion depth remains the known task 015
limitation. The local demo requires no manual recheck because it uses the
unchanged standalone loader path.
