# Task 014: Render a real cloud in the browser demo

- Status: done
- Prerequisites: 005, 012, 013, 022
- Related: [specs](../specs.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Replace the demo's synthetic-only path with a reproducible real-data example
using the existing typed loader and the lower-level Three.js integration
preserved by task 022. Use an existing suitable fixture, including at least
one packaged worker-backed format, without copying datasets into npm assets.
This is an intermediate baseline, not the finished viewer API.

## Non-goals

New loader API, automatic LOD, resource budgets, format expansion, or viewer
parity.

## Acceptance criteria

- The demo's dev and production builds load a real root and expand at least
  one child using the existing loader. Worker/asset setup and any fixture
  serving steps are documented.
- Browser coverage checks that loaded data reaches a WebGL frame, not just
  that a canvas exists; it verifies a visible change after expansion,
  observable load errors, and cleanup during teardown.
- The example follows task 022's lower-level ownership contract and does not
  import the upstream viewer or jQuery.

## Validation commands and results

- The project owner manually viewed the demo point cloud and confirmed that
  the expand-root-children button works.
- `cd packages/library && npm run build && node --test tests/demo.test.mjs` —
  the initial browser run passed the dev/preview real-cloud checks but exposed
  that the isolated HMR test copy lacked generated worker assets. The test
  fixture now links the package's built `dist/` assets.
- `cd packages/library && node --test tests/demo.test.mjs` — passed, 2/2,
  including development and preview root/child rendering, visible pixel
  changes, a forced 404 load error, teardown, and source hot reload.
- `npm --prefix packages/library test` — passed, 5/5, including package build,
  packed browser consumer, demo, EPT and POC loader tests.
- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed.
- `cd packages/library && npm pack --dry-run --json` — passed; the package
  contained the decoder worker and WASM, with no demo, fixture or `.project/`
  files.
- `git diff --check` — passed.

## Decisions and blockers

Use the tracked Potree Takanawa EPT LAZ fixture; its directory has no separate
data notice, so the demo attributes the upstream fixture and retains the
repository BSD-2-Clause notice without making a separate dataset licensing
claim. Vite serves it from the local tracked directory and copies it only into
generated `demo/dist` for preview. The npm package excludes both the demo and
dataset. The EPT LAZ decoder uses the
packaged `CopcDecoderWorker.js` and `laz-perf.wasm`, resolved with Vite `?url`
imports. No remote runtime dependency or blocker.

## Documentation

Updated `packages/library/README.md` with fixture provenance, worker/WASM
setup, dev and preview commands, the child expansion example, CSP needs, and
ownership/teardown. No public library API or loader behavior changed; no
specification or ADR update is needed.

## Pipeline review

Task 015 is now ready to measure the real root/child streaming and rendering
path; task 019 remains independently ready to inventory Potree capabilities.
No new task, prerequisite change or follow-up is justified by this demo
baseline. Neither follow-up was started.
