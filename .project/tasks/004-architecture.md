# Task 004: Library API and architecture

- Status: done
- Prerequisites: task 003
- Related: [specs](../specs.md), [ADR index](../adr/README.md)

## Goal and scope

Define typed loading, Three.js integration, lifecycle and ownership boundaries;
assess whether any viewer abstraction belongs in the library.

## Non-goals

Implementing a full migration or publishing.

## Acceptance criteria

Supported behavior, alternatives, consequences and a small incremental
migration sequence are recorded and agreed before product refactoring.

## Findings

The public architecture decision is recorded in
[ADR 0003](../adr/0003-library-api-architecture.md).

The future core is UI-independent and consumer-owned: the application owns
Three.js scene/camera/renderer lifecycle and scheduling, while the library
owns loading, format selection, asset/worker/cache/geometry ownership and
explicit cancellation/disposal.

The loading contract uses promises, `AbortSignal`, structured stage/source
errors and idempotent Three.js scene-object disposal. A session/resource owner
may own workers and cache state, but viewer, jQuery and DOM behavior do not
belong in core.

Format support is evidence-gated: POC binary/LAS/LAZ and EPT LAZ/COPC are
measured baselines, EPT binary/Zstandard wait for task 006, and Potree 2.0
and Arena4D remain unsupported until fixtures exist.

Three.js remains a peer dependency. Real worker, shader and WASM assets must
use explicit package/bundler asset resolution rather than `scriptPath`,
`window.Copc` or a vendored Three.js copy.

## Validation commands and results

No runtime validation command applies to the architecture-only task.

The decision is supported by task 003's format matrix and task 002/005's
scaffold asset and browser-consumer evidence. Repository text and task links
were checked after the design was recorded.

## Decisions and blockers

Accepted ADR 0003. No additional implementation or compatibility decision
is required before starting task 006.

## Pipeline review

No existing task scope is changed; task 006 is now ready after task 004.
Added:

- [007: typed POC loader lifecycle](007-poclifecycle.md) to extract POC
  binary/LAS/LAZ behind the promise/cancellation/disposal contract.
- [008: typed EPT/COPC loader lifecycle](008-ept-copc-lifecycle.md) to migrate
  the measured EPT LAZ/COPC formats and include EPT binary/Zstandard only
  after task 006 passes.
- [009: resource session and viewer boundary](009-resource-session.md) to
  centralize workers/cache/loading and keep viewer/DOM/jQuery behavior outside
  core.

These tasks are follow-ups and were not started here. Task 005 remains
complete and is not expanded.
