# Task 007: Typed POC loader lifecycle

- Status: done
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

## Implementation findings

- `packages/library` exports `loadPointCloud`, `PointCloudLoadError` and typed
  asset-resolution options. The result is a `THREE.Points` instance with an
  idempotent `dispose()` method and a `pointCount`.
- POC binary, LAS and LAZ `cloud.js` metadata load the root node. Version 1.5+
  binary metadata also loads and validates the root hierarchy file. Child-node
  streaming is intentionally not part of this task.
- LAZ decoding uses the existing LASzip worker and packages it at build time.
  Consumers resolve its URL with their bundler through `assetUrl`; the worker
  and its MIT license are included in the packed package.
- Three.js and `@types/three` are peer dependencies pinned to the only tested
  version, `0.187.0`. Browser tests confirm the returned object uses the
  consumer's Three.js instance.

## Validation commands and results

- `cd packages/library && npm run typecheck`: pass.
- `cd packages/library && npm run format:check`: pass.
- `cd packages/library && npm run lint`: pass.
- `cd packages/library && npm test`: pass, 5/5 tests. The command builds the
  package and runs Chromium checks for the packed consumer, demos, existing
  EPT fixtures, and POC binary/LAS/LAZ fixtures. POC checks cover type
  declarations, packaged decoder/license assets, typed unsupported-format
  failure, cancellation during metadata/hierarchy/worker work, shared Three.js
  identity, and idempotent geometry/material disposal.
- `cd packages/library && npm pack --dry-run --json`: pass. The seven packed
  files include declarations, decoder worker and its license; project
  guidance and tests are excluded.
- An early browser run found an incorrect binary position origin and an
  unresolved bundled worker URL; both were corrected before the passing run.

## Decisions and blockers

The migrated loader returns only the root node. This provides a tested
UI-independent lifecycle, not progressive octree rendering. The legacy viewer
and upstream loader files remain unchanged. No publishing is performed.

## Documentation

Updated `packages/library/README.md` with the API, ownership, cancellation,
supported POC formats, root-only limitation, Three.js peer versions and LAZ
worker asset resolution. Updated demo copy to stop claiming the library has
no loader; the demo still renders synthetic points directly.

## Pipeline review

Task 008 remains the next ready task and will use this typed Three.js and
disposal contract for EPT/COPC. Task 009 remains dependent on tasks 007 and
008. Added task 012, dependent on 007 and 009, for progressive POC child-node
loading; the current root-only implementation makes that follow-up necessary.
No architecture decisions were overturned. The plan, specification and ADR 0003
record the implemented root-loader boundary, concrete API and tested Three.js
version.
