# Task 029: Add annotations and scene/project state

- Status: pending
- Priority: P1
- Prerequisites: 022, 023
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port typed annotations, viewpoint actions and serializable scene/project state.

## Non-goals
The upstream sidebar or HTML annotation UI.

## Upstream comparison
Upstream `Annotation`, `Scene`, `SaveProject` and `LoadProject` mix scene data
with UI and legacy globals. Preserve portable records and behavior separately.

## Acceptance criteria
- Define typed annotation, viewpoint and scene/project serialization contracts.
- Serialize supported library-owned state and reject unknown/invalid records.
- Verify import/export, cancellation, repeat loading and resource ownership.

## Validation commands and results
Not run; pending.

## Decisions and blockers
Unknown and unsupported fields need explicit versioning and migration rules.

## Documentation
Document JSON/schema boundaries and migration behavior.

## Manual demo check
Add after implementation with save/load interactions and expected state.

## Pipeline review
Created from task 019 for the initial capability set.
