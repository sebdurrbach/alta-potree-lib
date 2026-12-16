# Task 008: Typed EPT/COPC loader lifecycle

- Status: done
- Prerequisites: tasks 006 and 007
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Extract EPT and COPC loading behind the same typed lifecycle as POC.

## Non-goals

Viewer migration or format support without browser evidence.

## Acceptance criteria

- EPT LAZ and COPC pass focused packed-browser baselines with explicit asset
  resolution and disposal.
- EPT binary and Zstandard are migrated only if task 006 establishes passing
  Chromium baselines.
- Worker/WASM and legacy global dependencies are isolated or removed from core.
- Unsupported formats reject with a typed error; no silent fallback is added.

## Implementation findings

- `loadPointCloud` now handles EPT `ept.json` metadata for binary, LASzip and
  Zstandard roots, and COPC `.copc.laz` roots. The returned object follows the
  task 007 `THREE.Points`, cancellation and idempotent-disposal contract.
- EPT root hierarchy counts are checked against decoded data. COPC uses HTTP
  byte-range requests for its header, hierarchy and root point data rather than
  downloading the whole COPC file.
- Decoder workers and WASM are packaged under `workers/` and resolved through
  `assetUrl`; EPT LAZ and COPC use the isolated Copc.js/laz-perf worker.
  EPT binary and Zstandard use isolated workers, with Zstandard decoding from
  the packaged codec. Upstream globals are confined to worker contexts; core
  loading has no viewer, jQuery or `window.Potree` dependency.
- Unsupported EPT data/hierarchy types and unsupported URL formats reject
  with `PointCloudLoadError` at `unsupported-format`. The packed browser test
  verifies POC binary/LAS/LAZ, EPT binary/LAZ/Zstandard and COPC, explicit
  decoder asset resolution, one root node, cancellation and idempotent GPU
  disposal. It also verifies COPC byte-range requests.

## Validation commands and results

- `cd packages/library && npm run typecheck`: pass.
- `cd packages/library && npm run lint`: pass.
- `cd packages/library && npm run format:check`: pass.
- `cd packages/library && npm test`: pass, 5/5 tests. The packed Chromium
  consumer decodes and disposes all seven supported format fixtures; the
  existing EPT binary/Zstandard legacy regression matrix also passes.
- `cd packages/library && npm pack --dry-run --json`: pass, 19 package files.
  The package includes EPT/COPC workers, the laz-perf WASM, declarations and
  decoder licenses; `.project/` guidance is excluded.

## Decisions and blockers

The retrospective audit found an EPT LAZ attribute coverage gap not called
out in the original implementation notes; see
[D-004](../deviations.md#d-004-ept-laz-attribute-coverage).

The loader remains root-only; progressive EPT/COPC child-node loading is
tracked separately. COPC servers must honor single byte-range requests and
expose `Content-Range` for cross-origin use. The COPC and Zstandard worker
bundles carry their upstream license texts, as does laz-perf's Apache-2.0
WASM dependency. No publishing is performed.

## Documentation

Updated `packages/library/README.md` with the supported formats, root-only
behavior, decoder/WASM asset resolution and COPC byte-range/CORS requirements.

## Pipeline review

Task 009 is now the next ready task and remains unchanged. Task 012 covers
progressive POC nodes but explicitly excludes EPT/COPC, so added task 013 for
progressive EPT/COPC loading after the shared resource-session boundary in
task 009. Tasks 012 and 013 remain follow-ups; neither was started here.
No other task or architecture prerequisites changed.
