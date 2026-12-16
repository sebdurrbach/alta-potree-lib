# Task 022: Design the UI-free viewer API

- Status: pending
- Prerequisites: 004, 009, 013
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Design a typed viewer foundation for frontend developers to display and
interact with point clouds, while preserving low-level Three.js integration.
Document example API usage as proposed, not implemented or exhaustive.

## Non-goals

Implementing the viewer, choosing a UI framework or reproducing the upstream
sidebar, or deciding all long-term Potree feature details.

## Acceptance criteria

- Provide concrete typed usage sketches illustrating how consumers mount
  the viewer, load and display a cloud, use a programmatic control, handle
  errors and dispose the viewer. Include integration with an application-owned
  Three.js scene. The sketches do not define the capability set.
- Specify ownership and cleanup for canvas, scene, camera, renderer, animation
  loop, input handlers, resize observers, point clouds and asset requests,
  including externally supplied resources and repeated disposal.
- Define how automatic LOD and budgets interact with rendering, how
  programmatic controls fit into the viewer API, and how async
  errors/cancellation and missing attributes surface. Decide whether/how
  automatic input handling, rendering and scheduling can be controlled
  without imposing UI.
- Specify package boundary and dependency direction so the loader remains
  usable independently. Record alternatives and tradeoffs in an ADR; update
  tasks 014, 017, 023 and 024 if design decisions change their prerequisites
  or acceptance criteria. Record which details remain intentionally deferred.
- Check that the design can accommodate a broad range of Potree tools, for
  example how tools can access scene data and handle interaction without
  owning the UI. Do not prescribe each tool's API or release priority;
  task 019 inventories and schedules them.

## Validation commands and results

Not run; pending.

## Decisions and blockers

The precise API and ownership model are open. Do not copy the upstream viewer
API or assume a single all-owning class is necessary.

## Documentation

Update public documentation only if it corrects a gap; do not present proposed
API as implemented.

## Pipeline review

Pending completion.
