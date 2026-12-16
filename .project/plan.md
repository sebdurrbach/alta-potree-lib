# Potree library modernization plan

This file and the rest of `.project/` are versioned project guidance and task
records intended to be recoverable from the public fork after commit and push.
Keep local changes synchronized; uncommitted changes are not backed up. The
task files are the source of truth for task status. See
[specs](specs.md), [workflow](development.md), [ADRs](adr/README.md), and
[tasks](tasks/README.md).

## Context and direction

The goal is a maintainable, type-safe browser/WebGL library for point clouds
that can be installed from npm, integrates cleanly with Three.js, exposes
business logic independently of any application UI, and uses current,
validated tooling. Reconsider the viewer-centric architecture rather than
assuming its API must survive. Intentional breaking changes need explicit
decisions and migration documentation. Node is the tooling runtime, not a
supported rendering runtime. Publishing requires separate approval.

## Current setup

- Public fork: `https://github.com/sebdurrbach/alta-potree-lib`. The authenticated
  account, public visibility and upstream parent `potree/potree` were verified.
  `origin` points to the fork and `develop` tracks `origin/develop`.
- Upstream: `https://github.com/potree/potree`, branch `develop`, checkout
  `b58a590ed6f1d2d19378f381149539b57f88416f`, shallow clone. `upstream` has
  its push URL disabled. The checkout is shallow; fetch full history if needed.
- Node 24.22.1 and npm 11.19.1 were available for the baseline, not a blanket
  compatibility guarantee.
- `npm ci --ignore-scripts --no-audit --no-fund` installed the upstream
  lockfile. On a clean build directory, `npm run build` exited zero although
  its parallel pack failed to resolve generated shaders. Sequential
  `npx gulp build && npx gulp pack` created the bundle; upstream pack also
  masks subprocess failures, so check the output and logs.
- The inherited release-publish workflow has been removed on the fork's
  default branch. Actions was disabled until that removal was verified, then
  re-enabled; the only registered workflow is the non-publishing scaffold CI.
  Never publish `@potree/potree-dist` from this fork.
- An isolated private TypeScript library in `packages/library` now exports
  typed POC binary/LAS/LAZ, EPT binary/LAZ/Zstandard, and COPC loaders with
  progressive child-node loading, Three.js integration, cancellation and
  disposal; see tasks [007](tasks/007-poclifecycle.md) and
  [008](tasks/008-ept-copc-lifecycle.md). Resource sessions are implemented in
  task 009; progressive POC and EPT/COPC child loading are implemented in tasks
  012 and 013.
  The package pins the only tested Three.js peer version, `0.187.0`.
- A local Vite browser demo is available in `packages/library`; see
  [task 005](tasks/005-browser-demo.md). It imports the scaffold and renders
  synthetic points directly with Three.js, not the library. It is not a
  point-cloud loader or an upstream behavior baseline.
- Root BSD-2-Clause notices and vendored third-party licenses must be retained.
  Inventory third-party licensing before redistributing assets.

## Milestones

1. **Complete:** fork identity and safety; local instructions, spec, ADRs and tasks;
   baseline, build-tool evaluation, isolated TypeScript scaffold, and
   reproducible quality gates. GitHub CI passed at commit
   `1a79668475867f382123f77a416c22bb0d6d1060`. No feature migration.
2. **Complete:** inventory supported formats and user journeys; representative
   POC binary/LAS/LAZ, EPT binary/LAZ/Zstandard and COPC browser baselines pass.
   Potree 2.0 and Arena4D need separate baseline fixtures before support claims.
3. Design a minimal typed lifecycle and Three.js integration; decide whether a
   viewer is optional or absent, asset ownership, errors and supported formats.
4. Extract and migrate small tested components; remove global/UI dependencies,
   replace or isolate vendored dependencies, and upgrade Three.js incrementally.
5. Validate packaged consumers and browser behavior, resource disposal and
   representative workloads; measure before optimizing.
6. Only after explicit approval, determine release and publishing policy.

Task [004: API and architecture design](tasks/004-architecture.md) is complete
and records the accepted boundary in [ADR 0003](adr/0003-library-api-architecture.md).
Tasks [010: EPT loader repair](tasks/010-ept-binary-loader-repair.md) and
[006: EPT browser fixture wiring](tasks/006-ept-fixtures.md) are complete.
Both EPT binary and Zstandard fixtures now pass the Chromium root-decoding
baseline. Tasks [007: typed POC loader lifecycle](tasks/007-poclifecycle.md)
and [008: typed EPT/COPC loader lifecycle](tasks/008-ept-copc-lifecycle.md)
are complete. Task [009: resource session and viewer boundary](tasks/009-resource-session.md)
is complete. Task [012: progressive POC nodes](tasks/012-poc-progressive-nodes.md)
and task [013: progressive EPT/COPC nodes](tasks/013-ept-copc-progressive-nodes.md)
are complete. All current loader tasks are complete; future viewer migration
remains a separately scoped architecture step.
