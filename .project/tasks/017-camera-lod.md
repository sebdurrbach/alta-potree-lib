# Task 017: Add camera-driven level of detail

- Status: pending
- Prerequisites: 016, 022
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Provide a UI-independent way for an application to update point-cloud
visibility and request refinement with its own camera and render loop.
Start with Three.js point objects and materials.

## Non-goals

An application viewer, input controls, custom shaders, or resident-node
eviction (task 018).

## Acceptance criteria

- Record the typed update contract and decisions about camera/frustum
  selection, screen-space refinement, visible-point budget, and parent
  fallback while children are unavailable. Keep rendering and scheduling
  compatible with both the application-owned render loop and the UI-free
  viewer designed in task 022.
- Deterministic tests cover prioritization, budget accounting (including
  roots/fallback), camera movement and delayed or failed child loads.
  Selection does not accidentally hide chosen descendants via a parent
  object's visibility.
- The real-data browser example exercises camera-driven refinement and
  verifies visibility changes while respecting task 016's resource limits.
  Manual `loadChildren()` remains usable without the policy.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Choose selection and fallback policies using task 015; do not promise
legacy visual parity.

## Documentation

Document the update loop, budget semantics and limitations.

## Pipeline review

Pending completion.
