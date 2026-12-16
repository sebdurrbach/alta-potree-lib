# Task 012: Progressive POC child-node loading

- Status: done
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

## Implementation findings

- Exported `PointCloudNode` objects expose `loadChildren()`. It loads and
  attaches direct child `THREE.Points` nodes; each child can be expanded the
  same way. Loading is explicit and the consumer remains responsible for
  visibility policy and render scheduling.
- POC 1.5+ hierarchy chunks are decoded from `.hrc` files; older LAS/LAZ
  metadata hierarchies are used directly. Node data and hierarchy requests
  pass through the configured asset resolver.
- The caller's abort signal remains active for later POC node requests until
  disposal. Disposing a node cancels its requests and recursively releases its
  owned subtree; root/session disposal also cleans detached loaded nodes.
- Concurrent `loadChildren()` calls on one node share the same in-flight load.
  Each call loads its available direct children in parallel (up to eight).
  The session limit covers initial cloud loads, not node expansion. Nodes use
  their own geometry/material and the consumer's Three.js instance.

## Validation commands and results

- Baseline `npm --prefix packages/library test` — passed, 5/5 package tests.
- `npm --prefix packages/library test` — passed, 5/5 package tests, including
  packed-browser POC binary/LAS/LAZ root, child and grandchild loads,
  concurrent-load deduplication, cancellation, Three.js identity, and
  idempotent node/session disposal.
- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed.
- `cd packages/library && npm pack --dry-run --json` — passed; 19 package
  files, with project guidance and tests excluded.

## Decisions and blockers

- The public expansion API is `loadChildren()` on each returned node. It
  attaches newly loaded nodes below the caller node and resolves when they are
  ready; it does not prescribe visibility, expansion cadence or trigger a
  render.
- No blockers.

## Documentation

Updated `packages/library/README.md` with incremental POC loading, explicit
render scheduling, signal lifetime, ownership and cleanup behavior.

## Pipeline review

Task 013 remains correctly scoped to progressive EPT/COPC child loading and
remains independently ready with prerequisites 008 and 009 complete. No
prerequisite changes or additional follow-up tasks are needed; EPT/COPC
progressive loading remains separate. Updated the plan, specification and
ADR 0003 to distinguish completed POC child loading from the pending formats.
