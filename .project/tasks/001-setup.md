# Task 001: Development setup

- Status: done
- Prerequisites: none for local preparation; verified fork for completion
- Related: [specs](../specs.md), [ADR index](../adr/README.md)

## Goal and scope

Establish local guidance, safe fork settings, a baseline, build-tool decision,
private TypeScript scaffold and appropriate validations. Record evidence.

## Non-goals

Product feature migration, dependency-wide modernization and publishing.

## Acceptance criteria

The setup criteria in the specifications pass, including the verified fork.
At task completion, local files were absent from Git and npm artifacts. Task
011 supersedes the Git-exclusion decision; package exclusion remains required.

## Validation commands and results

- `npm ci --ignore-scripts --no-audit --no-fund`: installed upstream lockfile.
- Fresh `npm run build`: exited 0 but bundling failed on missing generated
  shaders due to parallel tasks. Do not rely on that exit code.
- `npx gulp build && npx gulp pack`: bundle produced on Node 24.22.1.
- In `packages/library`, `npm run lint`, `npm run format:check`,
  `npm run typecheck`, `npm run build`, and
  `CHROME_PATH=/usr/bin/google-chrome npm test` passed after the asset-spike
  worker was switched to inline mode. See [ADR 0002](../adr/0002-scaffold-build.md)
  for scope and limitations.
- A fresh `npm ci` followed by all scaffold gates passed. `npm pack --dry-run`
  contained only `LICENSE`, `README.md`, `dist/index.d.ts`, `dist/index.js`
  and `package.json`.
- An untracked Copilot cloud setup workflow was evaluated and later removed:
  the project uses local development rather than the cloud agent.
- A fresh `npm ci`, lint, format check, typecheck, build and Playwright browser
  test passed after installing Chromium with
  `npx playwright install chromium`. `npm pack --dry-run --json` contained
  only the package metadata, README, license and generated declarations/bundle.
- `copilot instruction list --json` discovered the local repository
  instructions; `git check-ignore` and `git ls-files` confirmed the local-only
  paths were ignored and untracked in this clone at task completion.
- GitHub Actions run 49766671547 passed on commit
  `1a79668475867f382123f77a416c22bb0d6d1060`. The first run exposed an npm
  offline metadata assumption; packing the installed Three.js dependency into
  a local tarball fixed it, and an empty-cache local rerun also passed.

## Decisions and blockers

The verified public fork exists. The inherited publishing workflow was removed
on the remote default branch before Actions was enabled. The only registered
workflow is the non-publishing scaffold CI. At task completion, personal
guidance had no remote backup; task 011 changes that policy.
