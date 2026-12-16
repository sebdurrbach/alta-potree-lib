# Task 009: Resource session and viewer boundary

- Status: pending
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
