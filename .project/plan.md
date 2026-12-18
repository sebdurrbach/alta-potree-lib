# Potree library modernization plan

This file and the rest of `.project/` are versioned project guidance and task
records intended to be recoverable from the public fork after commit and push.
Keep local changes synchronized; uncommitted changes are not backed up. The
task files are the source of truth for task status. See
[specs](specs.md), [workflow](development.md), [ADRs](adr/README.md),
[Potree deviations](deviations.md), and [tasks](tasks/README.md).

## Context and direction

The goal is a maintainable, type-safe npm package for frontend applications
that provides a Three.js point-cloud viewer through a clear programmatic API,
without imposing an application UI. The default end goal is to port most
Potree capabilities and tools with technical improvements, not to reproduce
its UI or preserve its viewer API. Mounting a viewer, loading a cloud by URL,
and changing camera or colorimetry illustrate how developers would use the
library; they are neither a feature shortlist nor a release priority list.

Inventory Potree's capabilities and workflows before deciding what ships
when. Capabilities omitted from an early milestone remain in scope for
planning unless the project owner explicitly approves an exclusion.
Lower-level Three.js integration remains available. Intentional breaking
changes need explicit decisions and migration documentation. Node is the
tooling runtime, not a supported rendering runtime. Publishing requires
separate approval.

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
  disposal, plus camera-driven selection through `PointCloudLodController`;
  see tasks [007](tasks/007-poclifecycle.md),
  [008](tasks/008-ept-copc-lifecycle.md) and
  [017](tasks/017-camera-lod.md). Resource sessions are implemented in task
  009; progressive POC and EPT/COPC child loading are implemented in tasks 012
  and 013.
  The package pins the only tested Three.js peer version, `0.187.0`.
- A local Vite browser demo is available in `packages/library`; see
  [tasks 005](tasks/005-browser-demo.md) and
  [014](tasks/014-real-cloud-demo.md). It loads the tracked Takanawa EPT LAZ
  fixture through the typed library loader, expands direct children and renders
  them with application-owned Three.js resources. The demo build serves/copies
  the fixture locally; it remains outside npm package contents.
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
3. **Partially complete:** typed loading lifecycle and Three.js boundary are
   specified and implemented for the initial format set. The viewer decision
   is recorded in [ADR 0004](adr/0004-ui-free-viewer.md), and its API and
   resource ownership are designed in [ADR 0005](adr/0005-viewer-api-and-ownership.md).
4. **In progress:** typed loaders, sessions, explicit node expansion and
   camera-driven selection are implemented. Task 014 provides a real-cloud
   demo baseline and task 015 records repeatable multilevel EPT and range-backed
   COPC measurements. Task 016 bounds session-owned expansion work; task 017
   adds camera-driven LOD. The deviation audit found that LOD can hide
   additive EPT samples. [Task 018](tasks/018-node-residency.md) depends on
   [task 026](tasks/026-additive-lod.md) correcting that selection contract.
   [ADR 0006](adr/0006-additive-lod.md) is approved and task 026 is complete;
   task 019 has completed the capability inventory and priority tiers.
5. Build the UI-free viewer foundation ([023](tasks/023-viewer-lifecycle.md)).
   Inventory Potree's capabilities and tools and sequence their migration
   in [019](tasks/019-initial-support-scope.md). Colorimetry
   ([024](tasks/024-viewer-colorimetry.md)) is one capability increment, not
   the scope of the viewer. Validate a private initial package candidate
   against the scope selected in 019 ([020](tasks/020-package-readiness.md)).
   Complete the remaining planned ports and verify the broader goal in
   [025](tasks/025-parity-validation.md).
6. Only after package readiness and explicit approval, determine release and
   publishing policy ([021](tasks/021-release-policy.md)). Publishing itself
   requires separate authorization.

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
are complete.

## Pipeline review: 2026-12-16

At library implementation commit `fb9a8bd`, all 13 prior tasks were done.
The experimental package loads all initial formats and their direct children
in the packed Chromium consumer. Those checks do not render the loaded nodes;
the WebGL demo still renders synthetic data. The session only limits initial
cloud loads; node expansion, camera selection and bounded residency are gaps.
The package is private and the current evidence does not establish a broader
browser, bundler or Three.js matrix, a deployment CSP, or performance targets.

- `npm --prefix packages/library test` passed all five tests (including build,
  demo, packed consumer and loader checks).
- `npm --prefix packages/library run typecheck`, `npm --prefix packages/library
run lint`, and `npm --prefix packages/library run format:check` passed.
- `cd packages/library && npm pack --dry-run --json` included declarations,
  workers, WASM and notices, and excluded project guidance. Root
  `npm pack --dry-run --json` also excluded project guidance but describes
  the legacy package, not the library.

Added tasks 014–021 with prerequisites and acceptance criteria. Task 014 is
next and was not started during this review. Corrected the root README's
outdated description of the library; this review changes no runtime API or
usage.

## Goal alignment: 2026-12-16

The project owner clarified that a UI-free, library-provided viewer and
eventual Potree functional coverage are the goal, not merely a loader for
applications to integrate manually. ADR 0004 corrects the conflicting parts
of ADR 0003. Added tasks 022–025 and updated 014, 019 and 020: viewer API
design is the next ready task; initial package readiness and eventual
functional parity are separate gates. Updated both READMEs to distinguish the
future viewer from the current loader. No runtime behavior changed.

## Workflow review: 2026-12-16

The workflow now requires explicit prerequisites for work that depends on
open decisions, independently grounded parity checks, and approval evidence
limited to the accepted scope. The audit separated per-decode worker reuse
from the accepted loader boundary in [D-007](deviations.md#d-007-per-decode-workers-instead-of-pooling).

Pipeline review: 018 now depends on 026; 019 remains independently ready.
No new implementation task was started, and no library usage or demo
documentation changed because the review changes no runtime behavior.

`git diff --check` passed. An inline `node --input-type=module` check verified
all 26 task/index records, prerequisite consistency, absence of dependency
cycles, readiness of 019 alone, and local project links. The original ADR 0003
worker/session wording was checked with
`git show 5828100:.project/adr/0003-library-api-architecture.md`.

Validation: `git diff --check` passed; a Node script checked task records,
planned dependency cycles, task 022 prerequisites and relative links. Root
and library `npm pack --dry-run --json` checks confirmed project guidance
remains excluded.

### Capability scope clarification

The project owner clarified that the examples are illustrative and that
most Potree tools and capabilities should be ported by default. Updated
the requirements, ADR, both READMEs and planning tasks accordingly. Task 019
selects the initial capability set from the upstream inventory; task 020
validates that set and task 025 verifies the broader goal. Colorimetry
remains planned, but is no longer an unconditional prerequisite of 020.
Task 022 remains next; no implementation task was started.

Validation: `git diff --check` and the Node task/link checks passed; task
prerequisites agree with the index and remain acyclic. Root and library
`npm pack --dry-run --json` still exclude project guidance.

## Pipeline review: viewer API design, 2026-12-16

Task 022 defines a managed viewer boundary separate from the loader, with
explicit resource ownership, controllable rendering/input, observable
failures, and integration through the existing application-owned loader
contract. Task 017 now depends on this design. Tasks 014 and 019 are ready;
015–018 remain measurement- and budget-dependent, while 023 depends on both
the design and bounded residency. Task 024 remains scoped after 019 and 023.
No new capability task is justified before task 019 inventories upstream.

`packages/library/README.md` remains accurate for the implemented loader. The
proposed viewer API is not implemented, so no user-facing library API or usage
documentation was changed.

## Pipeline review: real-cloud demo, 2026-12-16

Task 014 now loads the tracked Takanawa EPT LAZ fixture in both Vite development
and production preview, expands direct children, and renders visible WebGL
changes. Browser checks cover surfaced 404 errors and teardown. The packaged
decoder worker/WASM are resolved as Vite assets; the fixture is served from its
tracked directory and copied only to generated demo output, not the npm
package. The fixture is attributed to the Potree repository and has no separate
data notice in its directory.

`npm --prefix packages/library test` passed all five tests;
`typecheck`, `lint`, `format:check`, `npm pack --dry-run --json`, and
`git diff --check` passed. Task 015 is now ready for measured streaming and
rendering baselines; task 019 remains independently ready for capability
inventory. No pipeline changes or follow-up tasks are needed. The library
README documents fixture serving, worker assets, CSP and cleanup. No library
API, specification or ADR changed.

## Pipeline review: streaming baseline, 2026-12-16

Task 015 adds a repeatable headless Chromium workload using the tracked
Takanawa EPT LAZ and COPC fixtures. It measures load-to-first-render and
scripted expansion timings, frame intervals, requests/ranges, decoder-worker
peaks, points, a documented CPU geometry-buffer byte proxy, and repeated
resource cleanup. COPC's fixture has only one expansion level; EPT provides
the multilevel path. Chromium ran ANGLE/SwiftShader, so these timings are a
comparison baseline, not a hardware-rendering claim or universal gate.

`npm --prefix packages/library run build` and
`npm --prefix packages/library run benchmark:streaming` passed. Peak concurrent
requests/workers were 7/7 for EPT and 8/8 for COPC; COPC issued 108 byte-range
requests across three repetitions. Every cycle returned renderer geometries
and scene nodes to zero and disposed all owned geometries/materials. Task 016
is ready to choose bounds and queue behavior from the measured work; tasks
017–018 can compare later camera/residency behavior with these baselines.
`npm --prefix packages/library test` passed 6/6, as did typecheck, lint,
format check, package dry-run and `git diff --check`; the library tarball
excludes `.project/` and tests. Task 019 remains independently ready. No new
task or prerequisite change is needed. This test-only tooling changes no
public API, usage or observable behavior, so no library README update,
specification change or ADR is needed.

## Pipeline review: bounded streaming work, 2026-12-16

Task 016 adds session-owned expansion scheduling with 4 active node operations
and 64 queued operations by default, independently of the unchanged initial
load cap. Saturation produces typed capacity failures and cancels the complete
expansion batch; queued and active work is cancelled on disposal. Standalone
loaders retain their previous behavior. The library README documents limits,
queue units, error behavior, ownership and standalone usage.

`npm --prefix packages/library test` passed 6/6, including packed browser
coverage for queue saturation, cancellation, duplicate expansion, EPT LAZ and
range-backed COPC; a five-cloud workload also stayed within its configured
two-request cap. In three Chromium/SwiftShader repetitions, EPT and COPC
request/worker peaks were both 4, below task 015's 7 and 8 peaks; all geometry,
material, scene and worker cleanup gates passed. Typecheck, lint, format check,
library package dry-run (no `.project/`) and `git diff --check` passed.

Task 017 is ready; task 018 remains dependent on it; task 019 remains
independently ready. No new task or dependency adjustment is needed. The local
demo uses the unchanged standalone loader path, so there is no new interaction
to check. No viewer API or behavior changed.
