# Task 023: Implement the UI-free viewer foundation

- Status: pending
- Priority: P0
- Prerequisites: 018, 022
- Related: [specs](../specs.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Implement the agreed viewer lifecycle and foundation for programmatic
control, using the existing loaders and streaming/LOD work with no imposed
UI. This is the base that later capability and tool ports build on, not the
finished viewer feature set.

## Non-goals

Implementing the complete Potree capability inventory, colorimetry modes
(task 024), or the upstream sidebar.

## Acceptance criteria

- From a frontend application, mount a viewer, load and render a real
  cloud, exercise the foundational controls defined in task 022, remove the
  cloud and dispose the viewer using the typed public API.
- Viewer updates drive LOD and honor streaming and resident budgets; errors
  and cancellation are observable. The lower-level loader and the agreed
  application-owned Three.js integration remain usable without the viewer.
- The viewer follows task 022's managed ownership mode and scheduling options;
  it does not accept caller-owned renderers, scenes or cameras. The loader
  remains the integration API for those resources.
- Packed browser tests exercise real WebGL frames, control changes, resize,
  mounting and teardown, load failure and cancellation. Verify repeated
  disposal, pending work, event handlers, and that caller-added scene objects
  and their resources are not disposed under task 022's ownership contract.
- No jQuery, legacy viewer or imposed application UI is required.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Follow task 022's API and ownership decisions.

## Documentation

Provide a working viewer example and document lifecycle and ownership.

## Pipeline review

Pending completion.
