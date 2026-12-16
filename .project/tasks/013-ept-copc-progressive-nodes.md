# Task 013: Progressive EPT/COPC child-node loading

- Status: pending
- Prerequisites: tasks 008 and 009
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Extend root-only EPT and COPC loading to incrementally load child nodes using
the shared resource/session ownership boundary.

## Non-goals

POC child-node migration (task 012), Potree 2.0, Arena4D or building a viewer.

## Acceptance criteria

- EPT binary, LAZ and Zstandard, plus COPC, incrementally load at least one
  child node through typed library APIs without viewer, DOM, jQuery or global
  Potree dependencies.
- Hierarchy pages and in-flight node requests honor cancellation and explicit
  asset resolution; disposing the cloud or owning session releases all
  node geometry, workers and requests idempotently.
- Focused packed-browser tests cover a root and child for each supported
  encoding, verify the consumer's Three.js instance, and verify COPC range
  requests do not fetch the complete file.
- Public documentation explains child loading, scheduling, ownership and
  cleanup.
