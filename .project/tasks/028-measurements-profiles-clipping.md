# Task 028: Add measurements, profiles and clipping

- Status: pending
- Priority: P1
- Prerequisites: 022, 023
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port the upstream behavior for distance, height, area, angle, point, circle,
volume measurements, elevation profiles and box/polygon clipping.

## Non-goals
The legacy property panels or measurement-specific UI.

## Upstream comparison
The pinned upstream tool classes couple geometry creation and extraction to
viewer events. Preserve the data operations while replacing jQuery/DOM state.

## Acceptance criteria
- Provide typed geometry/result APIs and explicit disposal.
- Implement independent or combined primitives for the initial tool set.
- Use real data for profile/box extraction checks and report units clearly.

## Validation commands and results
Not run; pending.

## Decisions and blockers
Requires measured coordinate, unit and point-hit semantics.

## Documentation
Document creation, update, extraction, units and cleanup.

## Manual demo check
Add after implementation with exact interaction and expected values.

## Pipeline review
Created from task 019 for the initial capability set.
