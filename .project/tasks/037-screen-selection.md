# Task 037: Add screen selection

- Status: pending
- Priority: P2
- Prerequisites: 023, 027
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port screen-box and GPU-assisted point selection as typed scene operations.

## Non-goals
An imposed selection toolbar or mouse gesture policy.

## Acceptance criteria
- Select or query points with a typed rectangle/shape contract.
- Verify overlapping clouds, progressive nodes and cancellation.
- Test no partial success when point-data or GPU operations fail.

## Validation commands and results
Not run; pending.

## Decisions and blockers
GPU readback and selection limits require browser evidence.

## Documentation
Document selection semantics and resource ownership.

## Pipeline review
Created from task 019 as later tool work.
