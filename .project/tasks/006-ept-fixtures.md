# Task 006: EPT browser fixture wiring

- Status: pending
- Prerequisites: tasks 003, 004, 010
- Related: [task 003](003-inventory.md), [specs](../specs.md)

## Goal and scope

Restore the COPC runtime dependency for local EPT binary and Zstandard examples
and establish a passing browser baseline for both fixtures.

## Non-goals

Changing EPT loader behavior or migrating the implementation.

## Acceptance criteria

- `examples/ept_binary.html` includes the COPC runtime required by
  `PointCloudEptGeometry`.
- `examples/ept_zstandard.html` includes the COPC runtime required by
  `PointCloudEptGeometry`.
- Both examples add exactly one point cloud in headless Chromium and produce no
  page or console errors.
- The baseline command and result are recorded in this task.

## Validation commands and results

`npx gulp build`: pass, with an existing Node deprecation warning.

`npx rollup -c`: pass, with existing `utils.js` circular-dependency warnings.

Start `python3 -m http.server 4173 --bind 127.0.0.1` from the repository root,
then run this command from the root (stop the server afterward):

```sh
cd packages/library && node --input-type=module <<'EOF'
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
let failed = false;
try {
  for (const name of ['ept_binary.html', 'ept_zstandard.html', 'ept.html']) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
    page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
    page.on('response', response => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`); });
    page.on('requestfailed', request => errors.push(`request failed: ${request.url()} ${request.failure()?.errorText}`));
    try {
      const response = await page.goto(`http://127.0.0.1:4173/examples/${name}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForFunction(() => window.viewer?.scene?.pointclouds?.length > 0, null, { timeout: 30000 });
      await page.waitForTimeout(2000);
      const state = await page.evaluate(() => ({ count: window.viewer.scene.pointclouds.length, rootLoaded: window.viewer.scene.pointclouds[0]?.pcoGeometry?.root?.loaded === true }));
      console.log(`${name}: HTTP ${response?.status()}, pointclouds=${state.count}, rootLoaded=${state.rootLoaded}, errors=${JSON.stringify(errors)}`);
      if (response?.status() !== 200 || state.count !== 1 || !state.rootLoaded || errors.length) failed = true;
    } catch (error) {
      failed = true;
      console.error(`${name}: ${error.message}; errors=${JSON.stringify(errors)}`);
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
if (failed) process.exitCode = 1;
EOF
```

Result: exit 1. Both binary and Zstandard returned HTTP 200 and added one
point-cloud object, but root geometry was not loaded and each raised
`node.url is not a function`. The EPT LAZ control returned HTTP 200, added one
point cloud, loaded its root and produced no captured errors. Creating a cloud
object alone does not demonstrate successful decoding.

## Decisions and blockers

The pages now include `libs/copc/index.js`, matching `examples/ept.html` and
`examples/copc.html`. This exposes a separate incompatibility: the shared
binary/Zstandard loader calls `node.url()`, but the current
`PointCloudCopcGeometryNode` has no such method. Its later parse path also
references old node fields (`node.ept` and `node.key.b`), which need investigation
as part of the loader repair. Fixing loader behavior is outside this task.

## Pipeline review

Added [task 010](010-ept-binary-loader-repair.md) to repair the legacy decoder
path and establish actual root decoding; task 006 is blocked on it and must
then rerun its baseline. Task 008 remains gated on task 006. Task 007 is
independently ready. No follow-up was started.
