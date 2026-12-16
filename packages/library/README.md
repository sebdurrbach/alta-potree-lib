# Experimental library scaffold

This private package currently exports no functionality. It establishes an
ES-module browser-library build and TypeScript declaration pipeline without
changing the upstream viewer.

With Node.js 24 and npm, run:

```sh
npm ci
npm run lint
npm run format:check
npm run typecheck
npm run build
npm test
```

The browser test requires Playwright's Chromium (`npx playwright install
chromium`) or an existing Chrome/Chromium executable supplied through the
`CHROME_PATH` environment variable. It builds and consumes packed test
artifacts, including a representative worker, upstream shader and WASM asset.
This does not test the original Potree viewer or indicate support for any
point-cloud format. The worker fixture uses Vite's inline worker mode; an
application's Content Security Policy must permit blob workers. Library-mode
WASM assets may be inlined, increasing bundle size. Future loaders must
validate their own asset and deployment requirements.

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
