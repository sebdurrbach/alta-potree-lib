# Experimental point-cloud library

The project aims to bring most Potree capabilities and tools to a typed
Three.js viewer library without imposing an application UI.
**That viewer is not implemented yet**; the current package provides the
lower-level loader and camera-driven LOD policy described below.

The current verified format set is POC binary, LAS and LAZ, EPT binary, LAZ
and Zstandard, and COPC. Potree 2.0 `metadata.json` and Arena4D `.vpc` are not
supported until separate fixtures and browser baselines exist. Potree-style
tools are not inferred to be supported by the loader: picking, measurement,
profiles, clipping, annotations, navigation, project serialization and
geospatial services are planned as typed UI-independent capabilities.

This private package exports a typed, browser-only loader for Potree `cloud.js`
metadata (POC binary, LAS and LAZ), Entwine `ept.json` metadata (EPT binary,
LAZ and Zstandard), and COPC `.copc.laz` files. It returns a `THREE.Points`
instance containing the root node. Nodes from all supported formats can load
their direct children on demand. Applications own the scene, camera, renderer
and scheduling; each returned node owns its geometry and material, and
`dispose()` releases that node and any loaded descendants.

Three.js is a peer dependency. Install a compatible Three.js version in the
consumer and use the same instance for the library and application. TypeScript
consumers also need the matching `@types/three` peer. The currently verified
Three.js and type-definition peer versions are `0.187.0`. Resolve packaged
decoder workers and WASM through the bundler's asset URL mechanism, as shown
below; the application must allow their URLs under its worker and WASM CSP
policies.

```ts
import {
  loadPointCloud,
  PointCloudSession,
} from "@sebdurrbach/alta-potree-lib";
import lazWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/LASLAZWorker.js?url";
import eptWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/EPTDecoderWorker.js?url";
import eptZstandardWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/EPTZstandardDecoderWorker.js?url";
import copcWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/CopcDecoderWorker.js?url";
import lazPerfWasmUrl from "@sebdurrbach/alta-potree-lib/workers/laz-perf.wasm?url";

const decoderAssets = new Map([
  ["LASLAZWorker.js", lazWorkerUrl],
  ["EPTDecoderWorker.js", eptWorkerUrl],
  ["EPTZstandardDecoderWorker.js", eptZstandardWorkerUrl],
  ["CopcDecoderWorker.js", copcWorkerUrl],
  ["laz-perf.wasm", lazPerfWasmUrl],
]);
const cloud = await loadPointCloud("/pointclouds/example/ept.json", {
  signal: abortController.signal,
  assetUrl: ({ kind, url }) => {
    if (kind === "decoder") {
      return decoderAssets.get(url.pathname.split("/").pop()) ?? url;
    }
    return url;
  },
});
scene.add(cloud);

// When finished, remove it from the scene and release its owned resources.
scene.remove(cloud);
cloud.dispose();
```

Call `loadChildren()` on a POC, EPT or COPC node to asynchronously load and
attach its direct children. EPT hierarchy pages are fetched as needed; COPC
hierarchy and point data use HTTP byte ranges. Child nodes are also
`THREE.Points` objects and can be expanded the same way. Loading remains
explicit unless the application uses the camera-driven policy below. The
returned promise resolves after new nodes have been attached.

## Camera-driven level of detail

`PointCloudLodController` evaluates loaded nodes against the camera frustum and
returns the visible frontier plus prioritized `refinementCandidates`. The
application still owns its render loop and starts each candidate's
`loadChildren()` operation, so load errors remain ordinary rejected promises.
Call `update()` after camera or viewport changes and after a child load
completes. This works with an application-owned render loop and can be called
by the future managed viewer before drawing.

The default `maxProjectedNodeSize` is 128 pixels and uses projected
bounding-sphere diameter as a conservative refinement heuristic, not Potree's
geometric error metric. Refinement candidates are ordered by projected size,
then node name. The default `pointBudget` is 1,000,000 visible points across
the supplied roots. Roots in the view remain visible as fallback even when
they exceed the budget; loaded children replace a parent only when the visible
child set fits. `exceedsPointBudget` identifies the mandatory-root overage.
For verified additive EPT nodes, selected ancestors remain visible and ancestor
plus descendant points both count toward the budget; POC and COPC keep the
existing replacement policy until their sampling semantics are independently
verified. Loaded nodes expose their `format` as `poc`, `ept`, or `copc`.
Visibility is controlled through each node's material, not
`Object3D.visible`, so hiding parent points does not hide selected descendants.
The controller owns those material visibility values while active and restores
their original values on `dispose()`.

```ts
import {
  PointCloudLodController,
  type PointCloudNode,
} from "@sebdurrbach/alta-potree-lib";

const lod = new PointCloudLodController({
  pointBudget: 1_000_000,
  maxProjectedNodeSize: 128,
});
const inFlight = new Set<PointCloudNode>();
const failed = new Set<PointCloudNode>();

function updateAndRender(width: number, height: number): void {
  const update = lod.update({
    camera,
    viewport: { width, height },
    roots: [cloud],
  });
  for (const node of update.refinementCandidates) {
    if (inFlight.has(node) || failed.has(node)) continue;
    inFlight.add(node);
    void node
      .loadChildren()
      .then(() => requestRender())
      .catch((error: unknown) => {
        failed.add(node);
        reportRefinementFailure(error);
      })
      .finally(() => inFlight.delete(node));
  }
  renderer.render(scene, camera);
}

// On teardown, restore each loader-owned material's original visibility.
lod.dispose();
```

`PointCloudSession` is recommended when automatic refinement can touch multiple
clouds because its active and queued node-load limits apply to these
`loadChildren()` calls. Manual expansion without a LOD controller remains
unchanged.

Standalone `loadPointCloud()` does not share an expansion queue. Each
`loadChildren()` call may request up to eight direct children concurrently, so
applications using standalone clouds must control expansion cadence. To bound
expansion across multiple clouds, load them through one `PointCloudSession`:

```ts
const children = await cloud.loadChildren();
requestRender();
```

Loaded child nodes are attached under their parent in the Three.js object tree.
Disposing the root cloud recursively releases all loaded child geometry and
materials, aborts in-flight hierarchy and point requests, and is idempotent.
A child node can also be disposed independently to release its own loaded
subtree. The load `AbortSignal` remains connected to the cloud and cancels
later child-node requests as well as initial loading.

For applications loading multiple clouds, `PointCloudSession` provides a
bounded loading queue and owns the loaded point clouds:

```ts
const session = new PointCloudSession({
  maxConcurrentLoads: 4,
  maxConcurrentNodeLoads: 4,
  maxQueuedNodeLoads: 64,
});
const cloud = await session.loadPointCloud("/pointclouds/example/ept.json", {
  assetUrl: ({ kind, url }) => {
    if (kind === "decoder") {
      return decoderAssets.get(url.pathname.split("/").pop()) ?? url;
    }
    return url;
  },
});
scene.add(cloud);

// Remove session-owned objects from the application scene before disposal.
scene.remove(cloud);
session.dispose(); // Aborts active loads and disposes every loaded point cloud.
```

`maxConcurrentLoads` must be a positive safe integer and defaults to `4`.
It limits initial cloud loads only. `maxConcurrentNodeLoads` must be a
positive safe integer and defaults to `4`; it limits active child-node
operations across every cloud owned by the session. A slot covers that node's
hierarchy resolution or page request, point-data network requests (including
COPC byte ranges), and decode through completion. A POC hierarchy-page fetch
is a separately scheduled operation. `maxQueuedNodeLoads` is the maximum
number of waiting node or hierarchy-page operations, defaults to `64`, and
may be `0`; active work is not included in this queue count. When the queue is
full, a new operation fails with `PointCloudLoadError` at stage `"capacity"`.
An expansion that encounters this failure is cancelled as a batch, disposes
completed siblings and attaches no partial children; after reducing demand,
the caller may retry. Aborting a cloud removes its queued operations and aborts
active fetches and decoder workers. Disposing a session is idempotent, aborts
in-flight and queued work, and prevents new loads. Applications still own
their scene, renderer, camera and scheduling; the session owns its in-flight
loads and returned point clouds, including any loaded child nodes. Each decoded
worker is created for one node load and terminated when that decode settles or
is cancelled. There is currently no shared worker pool or cache/LRU.

`PointCloudLoadError` provides a `stage` and `source` for unsupported formats,
metadata, hierarchy, point-data, decoder and cancellation failures. Aborting
the supplied `AbortSignal` cancels outstanding requests and terminates active
decoder workers. The signal remains connected until disposal and cancels later
child-node requests for all supported formats. EPT binary, EPT LAZ, EPT
Zstandard and COPC loads also require their packaged decoder worker URLs to be
resolved by the consumer's bundler;
EPT LAZ and COPC additionally require the packaged `laz-perf.wasm` URL. COPC
sources must support HTTP byte ranges and, for cross-origin requests, allow the
`Range` request header and expose `Content-Range`. The loader supports incremental child loading for POC binary, LAS and LAZ,
EPT binary, LAZ and Zstandard, and COPC.

With Node.js 24 and npm, run:

```sh
npm ci
npm run lint
npm run format:check
npm run typecheck
npm run build
npm test
```

The browser tests require Playwright's Chromium (`npx playwright install
chromium`) or an existing Chrome/Chromium executable supplied through the
`CHROME_PATH` environment variable. It builds and consumes packed test
artifacts, including a representative worker, upstream shader and WASM asset.
The loader tests cover local POC binary, LAS and LAZ, EPT binary/LAZ/Zstandard,
and COPC fixtures in a packed browser consumer, including session queue
saturation and cancellation. Deterministic LOD tests cover camera movement,
frustum selection, budget prioritization, parent fallback and failed or
delayed child loads. The real-cloud demo test checks camera-driven visibility
changes within the four-operation session limit. The streaming workload
measures session-owned EPT LAZ and range-backed COPC expansion and enforces the
four-operation active limit against the task 015 baseline. The separate
asset-spike test uses Vite's inline worker mode;
an application's Content Security Policy must permit blob workers. Library-
mode WASM assets may be inlined, increasing bundle size.

## Local development demo

The demo loads the tracked Potree
[`lion_takanawa_ept_laz`](https://github.com/potree/potree/tree/b58a590ed6f1d2d19378f381149539b57f88416f/pointclouds/lion_takanawa_ept_laz)
fixture through `PointCloudSession` and renders it with an application-owned
Three.js scene. The demo retains a button for explicit root expansion and
includes a camera zoom action that drives the LOD policy; it reports selected
nodes and point-budget use. The fixture directory has no separate data notice;
it is attributed to the Potree repository, whose source checkout includes the
BSD-2-Clause license.

After `npm ci`, build the library worker assets once with `npm run build`.
Then run `npm run dev:demo` in this directory and open the local URL printed
by Vite. The Vite demo serves the tracked fixture from
`pointclouds/lion_takanawa_ept_laz` at `/ept.json`; changes to demo or library
source reload in the browser. Stop the server with Ctrl+C. For a production
preview, run `npm run build:demo`, then `npm run preview:demo`. The demo build
copies the fixture to `demo/dist`; this generated demo content is not included
in the npm package. The packaged decoder worker and `laz-perf.wasm` are
resolved with Vite `?url` imports, so the demo must allow same-origin workers
and WASM under its Content Security Policy.

The demo owns its renderer, loading session, LOD controller and loaded point
clouds. It aborts pending requests, restores LOD-managed material visibility,
disposes clouds and renderer, and removes event handlers on page teardown or
Vite hot replacement. This is a lower-level Three.js example, not the future
library-managed viewer or the upstream viewer. The browser test verifies that
camera movement changes the rendered selection within the session's active
request/worker limits, reports failed loads in the page, and checks teardown
in both development and production preview.
