# Task 027: Add typed point picking

- Status: pending
- Priority: P0
- Prerequisites: 022, 023
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port Potree point picking as a typed, UI-independent viewer and scene query.

## Non-goals
An imposed pointer toolbar or legacy jQuery picking API.

## Upstream comparison
The pinned upstream `PointCloudOctree.pick()` implementation uses a separate
pick material and GPU pass. Review its request and result semantics before
choosing the typed hit contract.

## Acceptance criteria
- Expose pointer-to-point hit queries through the viewer context or lower-level
  scene API without owning pointer input.
- Return point position and available attributes plus node/cloud identity.
- Test misses, overlapping clouds, loaded children and disposal.

## Validation commands and results
Not run; pending.

## Decisions and blockers
Depends on viewer scene/context ownership.

## Documentation
Document the query API and its three.js coordinate semantics.

## Manual demo check
Add only when implemented. Confirm the exact pointer and result in task 020.

## Pipeline review
Created from task 019 for the initial capability set.
