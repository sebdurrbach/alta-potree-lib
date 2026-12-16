# Task 010: Repair legacy EPT binary and Zstandard decoding

- Status: done
- Prerequisites: tasks 003, 004
- Related: [task 006](006-ept-fixtures.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Repair the existing EPT binary/Zstandard loader's compatibility with the current
geometry node and worker contracts so that task 006 can establish a real browser
baseline. Investigate the observed missing `node.url()` and remaining outdated
node fields rather than assuming a URL-only fix is sufficient.

## Non-goals

Typed library extraction, viewer redesign, or migration of additional formats.

## Acceptance criteria

- Binary and Zstandard fixtures load and decode their root geometry in headless
  Chromium, add exactly one point cloud, and have no page or console errors.
- Focused regression tests cover the repaired loader/node contract and both
  binary and Zstandard paths; failed fetches and worker errors are surfaced.
- EPT LAZ and COPC browser baselines remain passing.
- Record commands, results, remaining risks and pipeline review. Do not start
  task 006 as part of this repair.

## Implementation

The binary loader now builds EPT data URLs from the current node owner and key,
uses the owner schema and node bounds for coordinate decoding, and stores color
data under the `rgba` attribute used by the geometry contract. Request and
worker failures now set a persistent node `loadError`, clear loading state,
decrement the loading counter and dispatch an `error` event. Failed nodes are
not automatically retried on every visibility update.

Added a Playwright regression test that builds the legacy viewer, serves local
fixtures, verifies decoded root positions for EPT binary, Zstandard, EPT LAZ
and COPC in Chromium, and forces a data 404 and a worker error.

## Validation commands and results

- `cd packages/library && node --test tests/ept-loader.test.mjs`: pass. The
  focused test runs `npx gulp build` and `npx rollup -c`, then verifies one
  loaded point cloud with non-empty root geometry and no browser errors for all
  four formats. The forced 404 and worker exception both dispatch node errors
  and clear loading state.
- `cd packages/library && npm run typecheck`: pass.
- `cd packages/library && npm run lint`: pass.
- `cd packages/library && npm run format:check`: pass.
- `cd packages/library && npm test`: pass, 4/4 tests, including the EPT
  Chromium matrix and existing package/demo checks.

## Remaining risks

The retrospective upstream comparison for persistent failures is recorded in
[D-005](../deviations.md#d-005-persistent-legacy-ept-binaryzstandard-load-errors).

The loader remains coupled to legacy Potree globals and the viewer lifecycle;
typed extraction is outside this task. A failed node remains in an error state
until explicitly reset, since retry policy is not part of the current API.

## Pipeline review

Task 010 removes task 006's decoder blocker. Updated task 006 from blocked to
pending in its task file and the task index; it is now ready but was not started
as part of this work. Task 008 remains gated on tasks 006 and 007, while task
007 remains independently ready. No new follow-up task or dependency is needed.
