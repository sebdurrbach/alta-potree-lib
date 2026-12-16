# Task 016: Bound streaming work

- Status: pending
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

Not run; pending.

## Decisions and blockers

Select limits and queue behavior using the baseline; no new public API
shape is assumed.

## Documentation

Document limits, ownership, cancellation and any compatibility changes.

## Pipeline review

Pending completion.
