# Task 017: Add camera-driven level of detail

- Status: done
- Priority: P0
- Prerequisites: 016, 022
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md),
  [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope

Provide a UI-independent way for an application to update point-cloud
visibility and request refinement with its own camera and render loop.
Start with Three.js point objects and materials.

## Non-goals

An application viewer, input controls, custom shaders, or resident-node
eviction (task 018).

## Upstream comparison (retrospective)

The implementation retains frustum selection and screen-space prioritization,
but differs from Potree's additive traversal, scoring and budget rules.
[D-001](../deviations.md#d-001-replace-parent-samples-during-refinement) and
[D-002](../deviations.md#d-002-lod-ranking-and-budget-rules) record the
unreviewed differences and upstream references.
[ADR 0006](../adr/0006-additive-lod.md) approves correcting additive sample
selection in [task 026](026-additive-lod.md). The original validation below
is evidence for the original criteria, not for sample preservation.

## Acceptance criteria

- Record the typed update contract and decisions about camera/frustum
  selection, screen-space refinement, visible-point budget, and parent
  fallback while children are unavailable. Keep rendering and scheduling
  compatible with both the application-owned render loop and the UI-free
  viewer designed in task 022.
- Deterministic tests cover prioritization, budget accounting (including
  roots/fallback), camera movement and delayed or failed child loads.
  Selection does not accidentally hide chosen descendants via a parent
  object's visibility.
- The real-data browser example exercises camera-driven refinement and
  verifies visibility changes while respecting task 016's resource limits.
  Manual `loadChildren()` remains usable without the policy.

## Validation commands and results

- `npm --prefix packages/library test` — passed, 11/11. This built the
  package and ran deterministic LOD tests, packed browser consumers, supported
  loader cases, and the development/preview demo checks. The demo test verified
  camera-driven visible-node changes on the tracked EPT LAZ fixture; peak
  fixture requests and decoder workers each stayed at 4, matching the session
  active limit.
- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed.
- `cd packages/library && npm pack --dry-run --json` — passed; the package
  includes `dist/lod.d.ts` and excludes `.project/`.
- `git diff --check` — passed.

## Decisions and blockers

The public contract is `new PointCloudLodController(options?).update({
camera, viewport: { width, height }, roots })`, returning
`{ visibleNodes, refinementCandidates, visiblePointCount, pointBudget,
exceedsPointBudget }`. Camera inputs are Three.js perspective or orthographic
cameras; viewport dimensions must be positive. The controller controls
material visibility and reports prioritized nodes but does not load, schedule,
render, or own the roots.

Use projected bounding-sphere diameter as a screen-space refinement proxy,
with a default 128-pixel threshold. This is a conservative node-size heuristic,
not Potree's geometric error metric or a visual-parity promise. The default
visible-point budget is 1,000,000. Render-visible roots are mandatory fallback
and may exceed the budget; loaded children replace a parent only when the
visible child set fits the budget. Refinement candidates are prioritized by
projected size, then node name. The caller starts `loadChildren()` and handles
its promise/errors; unresolved or failed loads leave the parent selected.

The policy changes each managed node's material visibility, never its
`Object3D.visible`, so descendants remain traversable when their parent points
are hidden. Disposing the policy restores original material visibility.
Applications must update after camera changes and after load completion; the
render loop and node scheduling remain caller-owned.

## Documentation and demo check

Updated `packages/library/README.md` with the update loop, budget semantics,
fallback, limits and ownership; updated the root README, specs and ADR 0005.
The demo now uses a bounded `PointCloudSession`, exposes camera-driven
refinement and retains explicit root expansion.

Suggested manual check (not performed): from `packages/library`, run
`npm run build` then `npm run dev:demo`; open Vite's printed URL, click
**Expand root children**, then **Zoom in to refine**. Expect the LOD status to
show the root as the fallback before zoom and more visible nodes after zoom,
with the real cloud changing on screen. The automated browser test exercised
the camera-driven path in both development and production preview.

## Pipeline review

Task 018 is now ready to define and enforce resident-node budgets using the
camera-selected frontier; task 019 remains independently ready to inventory
Potree capabilities. The real EPT fixture and task 016 session caps were
sufficient to validate this step. No new task or prerequisite change is
justified, and no follow-up was started. The demo change is covered by browser
checks; the manual check above remains suggested only.
