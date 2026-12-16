# Task 005: Local browser demo

- Status: done
- Prerequisites: 001
- Related: [plan](../plan.md), [ADR 0002](../adr/0002-scaffold-build.md)

## Goal and scope

Provide a local Vite browser demo that imports the library source, displays a
clearly labeled synthetic Three.js scene and exposes initialization errors.
Support live development, a built preview and focused browser checks.

## Non-goals

Implementing a point-cloud loader, defining a library API, replacing the
upstream viewer, or claiming the synthetic scene tests library rendering.

## Acceptance criteria

The demo runs locally with live updates, builds and previews independently of
the library package, displays its limitations, and passes focused browser,
type, lint and formatting checks. The demo remains out of the npm package.

## Validation commands and results

- In `packages/library`, `npm ci --no-audit --no-fund`, `npm run lint`,
  `npm run format:check`, `npm run typecheck`, `npm run build`,
  `npm run build:demo`, and `npm test` passed on Node 24.22.1.
- The browser tests verified development and built-preview rendering,
  visible synthetic points, error reporting, and a library-source edit
  triggering reload in an isolated temporary copy.
- `npm run dev:demo -- --port 4179 --strictPort` served the page; checked
  with `curl --fail --silent --show-error http://127.0.0.1:4179/`.
  The server was then stopped.
- `npm pack --dry-run --json` excluded the demo and local guidance.

## Decisions and blockers

- The built demo emitted Vite's advisory for a 529.19 kB JavaScript chunk,
  which includes Three.js. This is a local development demo, not a package
  size or runtime performance baseline.
- The demo uses a matching `@types/three` dev dependency for strict checking.
  It does not establish a supported Three.js peer-dependency range.

## Pipeline review

Task 003 remains the next task for real behavior and fixture baselines; task
004 covers the subsequent API design. No additional task is needed from this
demo setup.
