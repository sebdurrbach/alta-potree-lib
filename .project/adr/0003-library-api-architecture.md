# ADR 0003: Library API and architecture

- Status: accepted; partially superseded by [ADR 0004](0004-ui-free-viewer.md)
- Related task: [004](../tasks/004-architecture.md)
- Historical acceptance: [task 004](../tasks/004-architecture.md#decisions-and-blockers)
  records acceptance of the
  [original decision](https://github.com/sebdurrbach/alta-potree-lib/blob/58281006837cd5c106074df66001186ab6398cab/.project/adr/0003-library-api-architecture.md).
  The original approval date was not recorded.
- Supersedes: none

## Context

The inherited public entry is a callback-based, viewer-oriented UMD bundle.
It combines point-cloud loading, scene objects, rendering, navigation, tools,
UI and jQuery into one global module. Loading also depends on global Potree
state, script/resource paths, worker globals and legacy `window` libraries.
HTTP, worker, hierarchy and cache lifetimes have no common typed contract.

The measured baselines establish POC binary/LAS/LAZ, EPT binary/LAZ/Zstandard
and COPC as representative passing formats in this checkout. Potree 2.0
`metadata.json` and Arena4D `.vpc` need real browser fixtures before support
can be claimed.

## Decision

ADR 0004 supersedes this record where it requires all rendering resources to
be application-owned, treats a viewer as optional to the product, or rejects
a composed viewer facade. The implementation and ownership descriptions
below remain useful historical context for the current loader.

### Public boundary

Create a browser-only npm library around an application-owned Three.js scene.
The supported core API will be UI-independent and will not require jQuery or
a built-in viewer.

The consumer owns:

- the `THREE.WebGLRenderer`, `THREE.Scene` and camera;
- application navigation and input;
- the lifetime and placement of returned scene objects;
- animation/render scheduling.

The library owns:

- format selection and metadata loading;
- resource and decoder asset resolution;
- worker and network request ownership;
- node loading, caching and GPU geometry/material lifecycle.

### Loading contract

The future supported loading API will use promises and structured errors:

```ts
interface PointCloudLoadOptions {
  signal?: AbortSignal;
  assetUrl?: (asset: PointCloudAsset) => string | URL;
}

type PointCloudLoadResult =
  | { type: "pointcloud"; pointCloud: THREE.Object3D }
  | never;

declare function loadPointCloud(
  url: string | URL,
  options?: PointCloudLoadOptions,
): Promise<PointCloudLoadResult>;
```

The initial shape is intentionally small. Concrete types may refine this
interface during implementation, but it must preserve `AbortSignal`,
structured failures and ownership of the loaded Three.js object.

Loading errors must identify the stage and source instead of only logging:
unsupported URL/metadata, network or metadata parse, decoder initialization,
worker failure and cancellation. Cancellation must settle the promise rather
than leave it pending or silently fall back.

Loaded point clouds are Three.js scene objects or expose a documented
Three.js scene-object adapter. Removal from the scene is not sufficient:
`dispose()` must release library-owned GPU, worker, cache and in-flight
request resources and must be idempotent.

### Session and rendering

Loading and scene/rendering state should be split behind small interfaces.
An optional `PointCloudSession` or equivalent may own global cache/worker
resources and expose `update(camera)` or the equivalent for visibility,
loading and disposal. A loader may be used without the session, but the
session contract must make resource ownership explicit.

**Later implementation note (not part of the accepted decision):**
[Task 009](../tasks/009-resource-session.md) introduced a session that bounds
concurrent cloud loads, aborts in-flight work and owns its returned clouds.
Decoder workers terminate when a decode settles. The original decision did
not specify worker pooling or reuse; see
[D-007](../deviations.md#d-007-per-decode-workers-instead-of-pooling).

The core must not depend on an application `Viewer`, DOM element, jQuery,
`window.Potree`, `document.currentScript`, or the inherited sidebar and
navigation classes. If a viewer adapter is useful, it will be a separate
optional package/module and will adapt rather than define core behavior.

### Format support

The initial implementation scope is evidence-gated:

1. POC binary, LAS and LAZ.
2. EPT LAZ and COPC, after real decoder assets and fixtures are wired.
3. EPT binary and Zstandard after task 006's Chromium baseline passes.

Tasks 007 and 008 implement these formats as typed `THREE.Points` loads with
explicit worker/WASM asset resolution, cancellation and disposal. Tasks 012
and 013 add explicit `loadChildren()` operations for POC, EPT and COPC nodes;
the application controls visibility, expansion cadence and render scheduling.
Each call requests its direct children in parallel; EPT hierarchy pages are
fetched as needed, and COPC uses HTTP byte ranges for header, hierarchy and
node point data. The session's initial-load limit does not cap node expansion.
The packed browser consumer verifies root and child fixtures against the same
Three.js instance.

Potree 2.0 `metadata.json` and Arena4D `.vpc` remain inventoried only until
representative fixtures and browser baselines exist. Unsupported formats
must reject with a typed unsupported-format error; silent logging is not a
supported fallback.

Tasks 007 and 008 implement `loadPointCloud(url, options)`, returning a
consumer-instance `THREE.Points` root node with `pointCount` and idempotent
`dispose()`. The options retain `AbortSignal` and provide an `assetUrl`
resolver for hierarchy, point-data and decoder assets. Tasks 012 and 013
extend POC, EPT and COPC nodes with `loadChildren()`, which loads and attaches
direct descendants; visibility and render scheduling remain application-owned.
Three.js and `@types/three` are pinned to `0.187.0` until broader compatibility
evidence is collected.

### Three.js and assets

The library consumes one consumer-provided Three.js instance. Three.js and
`@types/three` are peer dependencies pinned to `0.187.0`, the only version
validated by the implementation so far. Broader compatibility ranges remain
deferred. The core must not import the vendored copy or dynamically load a
second copy.

Worker, shader and WASM assets must be resolved through explicit packaged
asset URLs or documented bundler hooks. `scriptPath` and `window.Copc`
globals are not supported contracts. Decoder workers and their upstream
globals are isolated from the library core; Copc.js/laz-perf and Zstandard
license notices are retained in the package. COPC input requires HTTP range
support. The implementation must also document CSP and bundler consequences
for workers and WASM, including the known blob-worker requirement discovered
by the asset spike.

## Alternatives considered

### Preserve the inherited viewer API

Rejected for the supported library API. It couples loading and rendering to
jQuery, the DOM, navigation, global state and a callback return shape.
Compatibility code may be considered as a thin adapter after core extraction,
but it must not become the new public model.

### One class combines loader, scene, renderer and viewer

Rejected. It obscures ownership and makes cancellation, disposal and
headless/integrated Three.js consumers difficult to test. The core can share
implementation primitives but exposes loading and scene/session behavior
separately.

### Implement a custom WebGL point renderer

Rejected for the migration increment. Use supported Three.js objects,
materials and scenes first; evaluate a lower-level renderer only when measured
boundless behavior, compatibility or performance requires it.

## Consequences and risks

- Consumers will need to add Three.js and pass it through their bundler,
  rather than receiving a bundled legacy copy.
- Migration is intentionally breaking: callback/loading events, global
  resource state and script-path discovery are not preserved as typed API
  contracts.
- Asset resolution remains the largest cross-bundler risk. Real decoders,
  workers and WASM must be tested in packed consumers and CSP configurations.
- POC, EPT and COPC implementations may have format-specific resource models;
  they must converge on the shared promise, cancellation and disposal contract
  rather than exposing raw callbacks.
- The optional viewer adapter may retain jQuery and DOM dependencies, but
  those dependencies stay outside core.

## Migration sequence

1. **Complete:** Extract and type a POC binary/LAS/LAZ loader that returns Three.js scene
   objects and has explicit asset, cancellation and disposal contracts.
2. **Complete:** Extract EPT and COPC behind the same contracts, including
   task 006's binary and Zstandard browser baselines.
3. **Complete:** Introduce an explicit session/resource owner with bounded
   loading and GPU disposal; migrated core paths use no global viewer, worker
   pool or cache state.
4. **Complete:** Add explicit node expansion across the initial formats and
   validate declaration and decoder delivery in packed Chromium consumers.
5. Prove real-data rendering in an application-owned Three.js scene, then
   measure before designing bounded streaming, a UI-independent refinement
   policy and resident resource limits. See the [task index](../tasks/README.md).
6. Follow ADR 0004 and task 019 to plan ports of Potree capabilities and tools.
   The low-level core must not depend on the viewer or legacy UI.
7. Validate the private artifact against the chosen support matrix. Defer
   package identity and publishing policy until readiness and approval.

Each step keeps the upstream implementation unchanged until its replacement
passes focused unit, type and headless-browser coverage. The migration adds
task prerequisites instead of expanding an already-running task.
