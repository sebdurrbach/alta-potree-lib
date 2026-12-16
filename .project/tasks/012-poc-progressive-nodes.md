# Task 012: Progressive POC child-node loading

- Status: pending
- Prerequisites: tasks 007 and 009
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Extend the POC loader from the tested root-only result to incremental
child-node loading using POC hierarchy data and the resource ownership boundary.

## Non-goals

Migrating EPT/COPC, Potree 2.0, Arena4D, or building a viewer.

## Acceptance criteria

- POC binary, LAS and LAZ child nodes load incrementally through the typed
  library contract without viewer, DOM, jQuery or global Potree dependencies.
- Hierarchy and in-flight node requests honor cancellation and explicit asset
  resolution; disposing the point cloud or owning session releases all
  node geometry and worker/request resources idempotently.
- Focused browser tests exercise a root plus at least one child for each POC
  encoding and verify the consumer's Three.js instance.
- Public documentation explains child loading, update/scheduling behavior,
  ownership and cleanup.
