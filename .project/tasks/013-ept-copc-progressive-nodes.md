# Task 013: Progressive EPT/COPC child-node loading

- Status: done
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

## Implementation findings

- EPT nodes derive their spatial bounds and data URLs from the hierarchy key.
  Hierarchy entries that point to another page load that page before decoding;
  binary, LAZ and Zstandard node data use their existing isolated decoders.
- COPC nodes retain the hierarchy-page range needed for their children. The
  worker decodes a selected node and reports its direct hierarchy descriptors;
  header, hierarchy-page and point-data reads all use byte ranges.
- All loaded nodes use the existing `PointCloudNode` contract. Child requests
  and per-node decoder workers honor parent disposal and abort signals, and
  disposing the root or owning session releases loaded descendants idempotently.
  Applications still control expansion cadence and render scheduling; the
  session's initial-load limit does not bound node expansion.
- Existing fixtures verify EPT binary, LAZ, Zstandard and COPC roots and
  children in a packed consumer using the consumer's Three.js instance.

## Validation commands and results

- `npm --prefix packages/library test` — passed; build and all 5 tests passed,
  including packed-browser root/child loading for all supported encodings,
  node/page cancellation, idempotent cloud/session disposal and COPC range-only
  requests.
- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed.
- `cd packages/library && npm pack --dry-run --json` — passed; package contents
  include built declarations/workers and exclude `.project/` guidance.

## Decisions and blockers

- Direct children are loaded in parallel, consistent with task 012. The session
  concurrency limit remains scoped to initial cloud loads; applications control
  node expansion cadence. No cache or shared worker pool was introduced.
- EPT hierarchy page references and COPC point/hierarchy ranges are resolved
  with the supplied asset resolver and aborted with the owning node. COPC
  servers must continue to support HTTP byte ranges and expose `Content-Range`
  for cross-origin use. No blockers.

## Documentation

Updated `packages/library/README.md` to document incremental child loading for
POC, EPT and COPC, hierarchy/range requests, scheduling, signal cancellation,
and cloud/session ownership and cleanup.

## Pipeline review

Tasks 008 and 009 remain the completed prerequisites; no additional prerequisite
or follow-up task is needed based on the implementation and browser coverage.
Tasks 012 and 013 now cover progressive loading across every currently
supported format. No new task was added. Viewer migration remains separately
scoped in ADR 0003 and was not started here.
