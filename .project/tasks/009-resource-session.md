# Task 009: Resource session and viewer boundary

- Status: done
- Prerequisites: tasks 007 and 008
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Introduce an explicit resource/session owner for migrated point-cloud loading
and remove global worker/cache/loading state from core paths.

## Non-goals

Implementing a complete viewer or porting every navigation/UI feature.

## Acceptance criteria

- Core loading/rendering logic has no jQuery, DOM, `window.Potree`,
  `document.currentScript` or built-in viewer dependency.
- Worker, cache/LRU, loading limits and GPU resources have documented ownership
  and disposal.
- Core type and browser checks pass without an application viewer.
- Any viewer integration is isolated as a separate optional adapter and is
  never required by core imports or tests.

## Validation commands and results

- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed.
- `npm --prefix packages/library test` — passed; build and all 5 package,
  fixture-browser and demo tests passed.
- Core source inspection found no jQuery, DOM UI, `window.Potree` or
  `document.currentScript` references.

## Decisions and blockers

- `PointCloudSession` defaults to four concurrent loads and validates an
  explicitly configured limit as a positive safe integer. It forwards caller
  cancellation, aborts queued and active loads on disposal, and disposes all
  loaded point clouds. Disposing an individual cloud unregisters it from its
  session.
- Workers remain per-decode and terminate when decoding settles or is cancelled.
  No shared worker pool or cache/LRU exists; applications own scene membership,
  renderers, cameras and scheduling. No blockers.

## Documentation

Updated `packages/library/README.md` with the session API, loading limit,
ownership and disposal behavior. This task adds a public session API.

## Pipeline review

Tasks 012 and 013 remain correctly scoped to progressive POC and EPT/COPC child
loading, respectively. Their existing prerequisites now pass, so both remain
the next ready tasks. No follow-up tasks or prerequisite changes are needed.
