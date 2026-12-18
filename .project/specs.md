# Project specifications

## Scope and requirements

- Browser/WebGL npm library importable into frontend applications, with
  TypeScript declarations and a clear, type-safe programmatic API.
- Provide a library-managed Three.js viewer with no imposed sidebar or
  application UI. Mounting it in a DOM element, loading clouds by URL, and
  changing camera settings or colorimetry are examples of programmatic use,
  not an exhaustive feature list or a first-release checklist.
- Port most Potree capabilities and tools by default, separating the
  underlying behavior from upstream UI and without promising legacy API
  compatibility. Inventory all upstream capability families, including tools
  not named in the examples. Assign them to milestones or record an explicit
  owner-approved exclusion; deferring a capability does not remove it.
- Separate loading, scene/rendering and lifecycle from application UI; retain
  lower-level integration into an application-owned Three.js scene without
  requiring a viewer, jQuery or legacy globals.
- Maintain explicit ownership, errors, cancellation and cleanup; provide
  testable APIs and meaningful documentation.
- Update dependencies and practices based on compatibility evidence;
  preserve relevant upstream license and third-party notices.
- Version project guidance, ADRs and task records in the public fork so they
  can be recovered; do not include secrets, private data, local datasets or
  editor preferences.

## Completed setup acceptance criteria

- Public upstream fork verified under the specified account; release publishing
  disabled, with original provenance preserved.
- Instructions, plan, spec, principles, ADRs and task templates are
  discoverable, consistent, versioned in Git and excluded from npm artifacts.
- A private, clearly preliminary TypeScript scaffold has a reproducible build,
  declarations and focused CI/consumer checks. It is not a functional viewer.
- Build-tool asset handling is checked with a worker, shader and WASM, including
  a built browser consumer; limitations are documented.

## Next milestone acceptance criteria

- A typed, UI-free library viewer loads and renders real data, progressively
  refines visible data, and releases its owned resources. It exposes the
  capabilities selected for this milestone in task 019. Lower-level
  application-owned Three.js integration remains usable.
- Streaming work and resident resources have explicit, tested bounds.
  Use documented representative workloads to compare responsiveness and
  resource use before and after the changes, and verify cleanup.
- A private tarball passes fresh browser consumer checks across the chosen
  support matrix, including the viewer journey, real decoder assets,
  deployment constraints, declarations and notices. Document install,
  usage and migration and distinguish milestone scope from the broader
  Potree port.

## Open decisions

Task [022](tasks/022-viewer-api-design.md) and
[ADR 0005](adr/0005-viewer-api-and-ownership.md) define the managed viewer
and ownership contract: it owns its rendering resources; callers use the
independent loader API to integrate with application-owned Three.js scenes.
Task [019](tasks/019-initial-support-scope.md) inventories Potree capabilities
and tools, selects what to ship in each increment, and sets format and
compatibility targets. Baselines precede budget and performance decisions.
Package identity and release policy require approval after readiness. Node
server-side rendering and npm publishing are outside the current scope.

## Inventory decisions

- POC binary, LAS and LAZ, EPT binary/LAZ/Zstandard and COPC have passing local
  Chromium baselines and packed-library root-loader checks in the current
  checkout. COPC decoding uses HTTP byte ranges.
- Potree 2.0 `metadata.json` and Arena4D `.vpc` are inventoried as loader
  branches but not yet supported by measured browser baselines.
- EPT binary and Zstandard root decoding and browser fixture wiring now pass
  after tasks 010 and 006 completed the loader repair and Chromium baseline.
- The legacy Potree entry and loader lifecycle remain viewer/global-state
  coupled. The new library entry has typed POC, EPT and COPC loaders with
  progressive child loading for all supported encodings, implemented by tasks
  012 and 013.

## Library architecture decisions

- The npm library core is browser-only, UI-independent and Three.js-integrated.
  The current loader leaves renderer, scene, camera and scheduling to the
  application. The target also provides a UI-free viewer with explicit
  ownership; see [ADR 0004](adr/0004-ui-free-viewer.md) and
  [ADR 0005](adr/0005-viewer-api-and-ownership.md).
- Loading uses typed promises, `AbortSignal`, structured errors and explicit
  asset resolution. Loaded scene objects expose idempotent disposal.
- The implementation returns consumer-instance `THREE.Points` objects for POC,
  EPT and COPC nodes. All nodes expose explicit `loadChildren()` operations;
  EPT hierarchy pages and COPC hierarchy pages are loaded as needed. Three.js
  and `@types/three` are pinned to `0.187.0`, the only version validated in
  the packed browser consumer.
- Optional `PointCloudSession` instances bound initial cloud loads
  (`maxConcurrentLoads`, default 4) and own loaded point clouds until session
  or cloud disposal. They also bound child expansion across owned clouds:
  `maxConcurrentNodeLoads` defaults to 4 active node/hierarchy-page operations,
  and `maxQueuedNodeLoads` defaults to 64 waiting operations (0 is valid).
  Node operations retain their slot through hierarchy resolution, point-data
  requests/ranges and decoding; POC hierarchy-page requests use a separate
  scheduled slot. Queue overflow is a typed `capacity` failure and rejects the
  whole expansion without attaching partial children. Standalone
  `loadPointCloud()` calls do not share this queue. Decoder workers are
  per-node and terminated when decoding settles; no shared worker pool or
  cache/LRU currently exists. The session must not require jQuery, DOM UI or a
  viewer.
- Initial format migration covers POC binary/LAS/LAZ, EPT
  binary/LAZ/Zstandard and COPC with progressive child loading. Potree 2.0 and
  Arena4D remain unsupported. Task 019's inventory records the later task
  boundaries for these formats; no support is claimed without fixtures.
- Child loading is explicit, attaches nodes below their parent, and leaves
  render scheduling to the application. The optional
  `PointCloudLodController` applies camera/frustum selection and material
  visibility, then returns prioritized refinement candidates; the caller
  starts `loadChildren()`, handles errors and updates after camera or data
  changes. It uses projected bounding-sphere size as a heuristic and a visible
  point budget with mandatory root fallback. The current replacement policy. Verified additive EPT nodes preserve selected ancestors
  and charge both ancestors and descendants to the point budget; POC and COPC
  retain replacement semantics until their sampling contracts are verified.
  This selection contract is a prerequisite for eviction policy in
  [task 018](tasks/018-node-residency.md).
  Calls fetch direct children in parallel; EPT fetches hierarchy pages as
  needed and COPC uses byte-range requests. Root/session disposal owns and
  releases loaded descendants and in-flight node requests.
- Three.js is a peer dependency with no second vendored instance. Peer range
  and viewer compatibility require implementation and browser evidence.
