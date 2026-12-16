# Experimental point-cloud library

This private package exports a typed, browser-only POC loader for Potree
`cloud.js` metadata (POC binary, LAS and LAZ). It returns a `THREE.Points`
instance containing the root node. Applications own the scene, camera,
renderer and scheduling; the returned object owns its geometry and material
and releases them through idempotent `dispose()`.

Three.js is a peer dependency. Install a compatible Three.js version in the
consumer and use the same instance for the library and application. TypeScript
consumers also need the matching `@types/three` peer. The currently verified
Three.js and type-definition peer versions are `0.187.0`. For LAZ, resolve the
packaged classic decoder worker with the bundler's asset URL mechanism, as
shown above; the application must allow its URL under its worker CSP policy.

```ts
import { loadPointCloud } from "@sebdurrbach/alta-potree-lib";
import lazWorkerUrl from "@sebdurrbach/alta-potree-lib/workers/LASLAZWorker.js?url";

const cloud = await loadPointCloud("/pointclouds/example/cloud.js", {
  signal: abortController.signal,
  assetUrl: ({ kind, url }) => {
    if (kind === "decoder") return lazWorkerUrl;
    return url;
  },
});
scene.add(cloud);

// When finished, remove it from the scene and release its owned resources.
scene.remove(cloud);
cloud.dispose();
```

`PointCloudLoadError` provides a `stage` and `source` for unsupported formats,
metadata, hierarchy, point-data, decoder and cancellation failures. Aborting
the supplied `AbortSignal` cancels outstanding requests and terminates an
active LAZ decoder worker. This initial loader loads only the root node;
progressive child-node loading and shared resource sessions are separate
migration tasks.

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
The loader tests cover local POC binary, LAS and LAZ fixtures in a packed
browser consumer. The separate asset-spike test uses Vite's inline worker mode;
an application's Content Security Policy must permit blob workers. Library-
mode WASM assets may be inlined, increasing bundle size.

## Local development demo

After `npm ci`, run `npm run dev:demo` in this directory and open the local
URL printed by Vite. Changes to the demo or library source reload in the
browser. Stop the server with Ctrl+C. For a built version, run
`npm run build:demo`, then `npm run preview:demo`.

The demo imports the library source but currently renders synthetic points
directly with Three.js. It does **not** load point-cloud files or demonstrate
library rendering: the library has no such functionality yet. The page reports
rendering errors; the browser console provides details. The demo is separate
from the published package and the upstream viewer.
