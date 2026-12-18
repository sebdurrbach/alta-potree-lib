# Task 030: Add typed navigation modes

- Status: pending
- Priority: P0
- Prerequisites: 022, 023
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Provide typed orbit, first-person and Earth/geospatial navigation as
UI-independent viewer controls.

## Non-goals
VR, device orientation and legacy navigation UI; those are separate tasks.

## Upstream comparison
Review the pinned orbit, first-person and Earth control implementations.
Separate input binding, camera behavior and UI state.

## Acceptance criteria
- Expose typed enable/disable, mode, preset and camera-update operations.
- Honor the viewer input and manual/continuous/on-demand rendering modes.
- Test perspective/orthographic behavior, resize and listener cleanup.

## Validation commands and results
Not run; pending.

## Decisions and blockers
Specific key/button bindings remain a caller-owned input policy.

## Documentation
Document navigation modes and programmatic camera updates.

## Manual demo check
Add after implementation with exact navigation and resize checks.

## Pipeline review
Created from task 019 for the initial capability set.
