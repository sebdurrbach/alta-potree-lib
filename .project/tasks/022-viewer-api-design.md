# Task 022: Design the UI-free viewer API

- Status: done
- Prerequisites: 004, 009, 013
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md), [ADR 0004](../adr/0004-ui-free-viewer.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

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

- `git diff --check` — passed.
- Node validation of task statuses, prerequisite consistency, acyclic task
  dependencies and relative project links — passed.

## Decisions and blockers

ADR [0005](../adr/0005-viewer-api-and-ownership.md) records the managed viewer
boundary, typed usage sketches, ownership and cleanup rules, scheduling and
input modes, error/cancellation behavior, LOD/budget integration, tool
extension boundary, alternatives and deferred decisions. The viewer owns its
canvas, renderer, scene, camera, scheduler, input/resize handlers, session and
loaded clouds. Externally owned Three.js resources are not accepted by this
viewer API; the loader/session API remains available for direct integration.
No blocker.

## Documentation

No library README update: the API is still proposed and the current README
accurately describes the implemented loader, not a viewer.

## Pipeline review

Added task 022 as a prerequisite of task 017 because its LOD update contract
must integrate with the viewer scheduler as well as application-owned render
loops. Tasks 014 and 019 are now ready; task 014 continues using the
application-owned Three.js demo and does not implement the viewer. Tasks 015
and 016 remain prerequisites for LOD, and 018 remains a prerequisite for the
viewer implementation in 023. Task 024 remains correctly dependent on 019,
022 and 023. No new capability task is warranted before task 019's inventory.
The task index, plan and specifications reflect these decisions. No follow-up
was started.
