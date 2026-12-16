# Task 014: Render a real cloud in the browser demo

- Status: pending
- Prerequisites: 005, 012, 013, 022
- Related: [specs](../specs.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Replace the demo's synthetic-only path with a reproducible real-data example
using the existing typed loader and the lower-level Three.js integration
preserved by task 022. Use an existing suitable fixture, including at least
one packaged worker-backed format, without copying datasets into npm assets.
This is an intermediate baseline, not the finished viewer API.

## Non-goals

New loader API, automatic LOD, resource budgets, format expansion, or viewer
parity.

## Acceptance criteria

- The demo's dev and production builds load a real root and expand at least
  one child using the existing loader. Worker/asset setup and any fixture
  serving steps are documented.
- Browser coverage checks that loaded data reaches a WebGL frame, not just
  that a canvas exists; it verifies a visible change after expansion,
  observable load errors, and cleanup during teardown.
- The example follows task 022's lower-level ownership contract and does not
  import the upstream viewer or jQuery.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Select a representative tracked fixture after checking attribution and
asset-serving requirements. Do not add a remote runtime dependency.

## Documentation

Update the library README with the real-data demo, asset setup and teardown.

## Pipeline review

Pending completion.
