# Task 007: Typed POC loader lifecycle

- Status: pending
- Prerequisites: tasks 003 and 004
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Extract POC binary, LAS and LAZ loading behind a typed promise API with
explicit asset resolution, cancellation and disposal.

## Non-goals

Migrating the viewer, EPT/COPC, Potree 2.0 or Arena4D.

## Acceptance criteria

- POC loaders return Three.js scene objects and structured typed failures.
- `AbortSignal` cancellation and idempotent disposal cover metadata, network,
  hierarchy, worker and GPU resources owned by the migrated path.
- The consumer-provided Three.js instance is used without a second copy.
- Focused type and headless-browser checks pass for binary, LAS and LAZ fixtures.
