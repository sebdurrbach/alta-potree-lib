# Project specifications

## Scope and requirements

- Browser/WebGL library installed via npm, with TypeScript declarations and
  a documented supported Three.js integration.
- Separate point-cloud loading, scene/rendering logic and lifecycle from
  application UI; do not require jQuery or a built-in viewer for consumers.
- Maintain explicit ownership, errors, cancellation and cleanup; provide
  testable APIs and meaningful documentation.
- Update dependencies and practices based on compatibility evidence;
  preserve relevant upstream license and third-party notices.
- Version project guidance, ADRs and task records in the public fork so they
  can be recovered; do not include secrets, private data, local datasets or
  editor preferences.

## Current phase acceptance criteria

- Public upstream fork verified under the specified account; release publishing
  disabled, with original provenance preserved.
- Instructions, plan, spec, principles, ADRs and task templates are
  discoverable, consistent, versioned in Git and excluded from npm artifacts.
- A private, clearly preliminary TypeScript scaffold has a reproducible build,
  declarations and focused CI/consumer checks. It is not a functional viewer.
- Build-tool asset handling is checked with a worker, shader and WASM, including
  a built browser consumer; limitations are documented.

## Deferred decisions

Supported point-cloud formats, browser targets, Three.js versions, API shape,
viewer status, compatibility policy, performance targets, package identity
and release process require evidence and explicit decisions. Node server-side
rendering and npm publishing are outside the current scope.

## Inventory decisions

- POC binary, LAS and LAZ, EPT binary/LAZ/Zstandard and COPC have passing local
  Chromium baselines and packed-library root-loader checks in the current
  checkout. COPC decoding uses HTTP byte ranges.
- Potree 2.0 `metadata.json` and Arena4D `.vpc` are inventoried as loader
  branches but not yet supported by measured browser baselines.
- EPT binary and Zstandard root decoding and browser fixture wiring now pass
  after tasks 010 and 006 completed the loader repair and Chromium baseline.
- The legacy Potree entry and loader lifecycle remain viewer/global-state
  coupled. The new library entry has typed POC, EPT and COPC root loaders;
  progressive POC child loading is implemented by task 012. EPT/COPC child
  loading remains pending task 013.

## Library architecture decisions

- The npm library core is browser-only, UI-independent and Three.js-integrated.
  Applications own renderer, scene, camera and scheduling; the library owns
  loading, resource and cache lifecycles.
- Loading uses typed promises, `AbortSignal`, structured errors and explicit
  asset resolution. Loaded scene objects expose idempotent disposal.
- The first implementation returns a consumer-instance `THREE.Points` object
  for POC, EPT and COPC root nodes. POC nodes expose explicit `loadChildren()`
  operations; EPT/COPC remain root-only. Three.js and `@types/three` are pinned
  to `0.187.0`, the only version validated in the packed browser consumer.
- Optional `PointCloudSession` instances bound concurrent loads (default 4),
  abort in-flight work, and own loaded point clouds until session or cloud
  disposal. Decoder workers are per-load and terminated when decoding settles;
  no shared worker pool or cache/LRU currently exists. The session must not
  require jQuery, DOM UI or a viewer.
- Initial format migration covers POC binary/LAS/LAZ with progressive child
  loading, and EPT binary/LAZ/Zstandard plus COPC at the root-node level.
  Progressive EPT/COPC loading remains pending task 013; Potree 2.0 and
  Arena4D remain unsupported.
- POC child loading is explicit, attaches nodes below their parent and leaves
  visibility/render scheduling to the application. Calls fetch direct children
  in parallel; the session's initial-load limit does not bound node expansion.
  Root/session disposal owns and releases loaded descendants and in-flight
  node requests.
- Three.js is a peer dependency with no second vendored instance. Peer range
  and viewer compatibility require implementation and browser evidence.
