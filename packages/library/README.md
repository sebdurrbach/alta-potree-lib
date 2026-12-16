# Experimental point-cloud library

The project aims to bring most Potree capabilities and tools to a typed
Three.js viewer library without imposing an application UI.
**That viewer is not implemented yet**; the current package is the lower-level
loader described below.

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
`THREE.Points` objects and can be expanded the same way. Loading is explicit:
the library does not choose a level of detail or schedule rendering. The
returned promise resolves after the new nodes have been attached, so the
application can request a render or update its own visibility policy then.
Each call requests up to eight direct children in parallel. The session's
`maxConcurrentLoads` limit applies to initial cloud loads, not node expansion;
applications control expansion cadence.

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
const session = new PointCloudSession({ maxConcurrentLoads: 4 });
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
Disposing a session is idempotent and prevents new loads. Applications still
own their scene, renderer, camera and scheduling; the session owns its in-flight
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
and COPC fixtures in a packed browser consumer. The separate asset-spike test uses Vite's inline worker mode;
an application's Content Security Policy must permit blob workers. Library-
mode WASM assets may be inlined, increasing bundle size.

## Local development demo

After `npm ci`, run `npm run dev:demo` in this directory and open the local
URL printed by Vite. Changes to the demo or library source reload in the
browser. Stop the server with Ctrl+C. For a built version, run
`npm run build:demo`, then `npm run preview:demo`.

The demo imports the library source but currently renders synthetic points
directly with Three.js. It does **not** load point-cloud files or demonstrate
the loader API; the library returns Three.js point objects but does not provide
a renderer. The page reports rendering errors; the browser console provides
details. The demo is separate from the package and the upstream viewer.
