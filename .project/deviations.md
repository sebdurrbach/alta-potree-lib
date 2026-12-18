# Potree deviation register

Use this register for intentional changes to Potree behavior or algorithms.
Record newly discovered differences even when their intent or rationale is
unknown. The [workflow](development.md#porting-and-human-decision-checkpoints)
defines when an ADR is also required. Keep IDs stable; link replacements
instead of deleting historical entries.

- `proposed`: awaiting a decision; do not implement.
- `approved`: explicit owner approval, with date, reference and scope (or
  traceable prior approval whose original date was not recorded).
- `rejected` / `superseded`: record the decision and link its replacement, if any.
- `unreviewed`: discovered in existing work; no traceable explicit approval
  for that behavior was found. Recording it does not ratify it.

For each entry, record its ID and capability, revision-pinned Potree reference
and applicable format spec, fork behavior, rationale (or "not recorded"),
alternatives and risks, status and approval evidence, and related task/ADR
links. The upstream references below use the audited baseline `b58a590`.

## D-001: Replace parent samples during refinement

- **Status:** corrective additive selection is implemented for verified EPT
  nodes in [task 026](tasks/026-additive-lod.md) under
  [ADR 0006](adr/0006-additive-lod.md). POC and COPC replacement semantics
  remain unverified and not approved for additive behavior.
- **Potree:** The [visibility traversal](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Potree_update_visibility.js#L282-L315)
  keeps selected parents visible and adds accepted descendants.
  [EPT explicitly stores additive samples](https://entwine.io/en/latest/entwine-point-tile.html#ept-data).
- **Fork:** [Task 017](tasks/017-camera-lod.md) and
  [`PointCloudLodController`](../packages/library/src/lod.ts) replace a
  selected parent with its visible children if the resulting count fits.
- **Rationale and risk:** The task records budget accounting and fallback
  while children are unavailable, but not a rationale for discarding parent
  samples. Refining EPT can hide valid points that do not exist in any child.
  The original demo showed refinement, not preservation of samples.
- **Correction:** [ADR 0006](adr/0006-additive-lod.md) approves additive
  selection for verified additive formats; [task 026](tasks/026-additive-lod.md)
  tracks implementation and format verification. This does not approve the
  existing replacement behavior. [ADR 0005](adr/0005-viewer-api-and-ownership.md)
  approves the viewer boundary, not the sample replacement.

## D-002: LOD ranking and budget rules

- **Status:** unreviewed; no approval recorded for the specific rules.
- **Potree:** The same [traversal](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Potree_update_visibility.js#L157-L182)
  checks global and per-cloud budgets and applies a global stop when the
  next node would exceed budget. [Child priority](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Potree_update_visibility.js#L347-L393)
  uses projected radius with center distance in perspective and box diagonal
  in orthographic mode.
- **Fork:** [Task 017](tasks/017-camera-lod.md) uses projected diameter
  with nearest depth in perspective and projection scale in orthographic
  mode. It uses a single budget across supplied roots, with an explicit
  overage for in-frustum roots. It recommends loading a parent's whole
  batch, rather than individually ranked unloaded children.
- **Rationale and risk:** The task records a conservative size heuristic
  and mandatory root fallback. It does not compare the two policies or
  justify the chosen threshold against upstream. This can change which
  clouds receive detail, increase work for offscreen siblings and exceed a
  caller's visible-point target. The alternative is to adapt Potree's
  child-level ranking and budgets behind the typed API.
- **Related:** [ADR 0005](adr/0005-viewer-api-and-ownership.md),
  [ADR 0006](adr/0006-additive-lod.md) (additive budget only).

## D-003: Bounded node queue and atomic expansion

- **Status:** unreviewed; no approval recorded for queue and batch semantics.
- **Potree:** [Visibility submits individual nodes](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Potree_update_visibility.js#L395-L408);
  [nodes at the global limit return without starting](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/PointCloudEptGeometry.js#L222-L235),
  leaving later visibility updates to reconsider demand.
- **Fork:** [Tasks 012](tasks/012-poc-progressive-nodes.md),
  [013](tasks/013-ept-copc-progressive-nodes.md) and
  [016](tasks/016-streaming-limits.md) expose direct-child batches. The session
  independently bounds active and queued node operations; overflow rejects
  the batch with `capacity` and no partial attachments.
- **Rationale and risk:** Explicit promises and cancellation work without a
  viewer loop, and the measured fixture workloads informed the active cap.
  One failed or saturated operation can discard successful sibling work;
  queued requests can become stale as the camera moves. See
  [ADR 0007](adr/0007-node-load-queue.md) for alternatives and evidence.

## D-004: EPT LAZ attribute coverage

- **Status:** unreviewed; no decision to omit these attributes was found.
- **Potree:** The [EPT LAZ loader](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/loader/ept/LaszipLoader.js#L86-L150)
  exposes return number, number of returns, point source ID and GPS time,
  in addition to the basic point attributes.
- **Fork:** [Task 008](tasks/008-ept-copc-lifecycle.md) records the switch to
  the isolated Copc.js/laz-perf worker, but not the attribute coverage
  difference. `createDecodedGeometry` in the
  [typed loader](../packages/library/src/index.ts) exposes positions and
  optional color, intensity and classification, not those four attributes.
- **Rationale and risk:** Worker isolation is documented; omitting the
  attributes is not. A cloud can load and render while attribute-driven
  tools cannot use source data available in Potree. This is a coverage gap,
  not an approved exclusion. [Task 019](tasks/019-initial-support-scope.md)
  should inventory the matrix and schedule missing ports; approve any
  intentional long-term departure separately.

## D-005: Persistent legacy EPT binary/Zstandard load errors

- **Status:** unreviewed; test evidence exists but approval was not found.
- **Potree:** The [legacy binary loader](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/loader/ept/BinaryLoader.js#L14-L39)
  logs request failures and has no explicit persistent error outcome.
- **Fork:** [Task 010](tasks/010-ept-binary-loader-repair.md) releases loading
  state, emits an error and latches the failure until reset instead of
  retrying on each visibility update. This affects the legacy loader, not
  the typed promise contract.
- **Rationale and risk:** Avoid repeated failed work in the render loop and
  let other nodes proceed. Transient errors no longer recover automatically;
  bounded retries would trade additional work for recovery.

## D-006: Typed, UI-independent loading

- **Status:** approved for the typed loading boundary and explicit resource
  ownership recorded in
  [task 004](tasks/004-architecture.md#decisions-and-blockers) and the
  [original ADR 0003](https://github.com/sebdurrbach/alta-potree-lib/blob/58281006837cd5c106074df66001186ab6398cab/.project/adr/0003-library-api-architecture.md);
  original approval date not recorded. Worker reuse is separate (D-007).
- **Potree:** The [entry point](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Potree.js#L89-L155)
  exposes a callback API and global worker pool.
- **Fork:** [Tasks 007](tasks/007-poclifecycle.md),
  [008](tasks/008-ept-copc-lifecycle.md) and [009](tasks/009-resource-session.md)
  use typed promises, explicit assets, cancellation and disposal, one
  consumer Three.js instance, and explicit resource ownership.
- **Rationale and risk:** Keep the core usable without legacy globals or
  the viewer, with explicit ownership. ADR 0003 describes the rejected
  legacy-API alternative and asset/compatibility costs.
  [ADRs 0004](adr/0004-ui-free-viewer.md) and
  [0005](adr/0005-viewer-api-and-ownership.md) separately record the approved
  managed viewer and its rendering ownership.

## D-007: Per-decode workers instead of pooling

- **Status:** unreviewed; the original decision left the reuse policy open.
  Later implementation notes in [ADR 0003](adr/0003-library-api-architecture.md)
  do not establish approval.
- **Potree:** The
  [worker pool](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/WorkerPool.js)
  reuses workers.
- **Fork:** [Task 009](tasks/009-resource-session.md) records that each worker
  is owned by a decode and terminated when it settles; sessions do not pool
  workers.
- **Rationale and risk:** Per-decode ownership simplifies cleanup but can
  incur repeated startup costs. A session-owned pool could preserve
  explicit ownership while allowing reuse. There is no measured comparison
  here that justifies changing the existing behavior.

## D-008: Protected batch eviction

- **Status:** proposed; do not implement before approval.
- **Potree:** [`src/LRU.js`](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/LRU.js#L138-L170)
  disposes the least recently used node and its loaded descendants while
  resident points exceed `pointLoadLimit`, set to twice the visible budget in
  [`src/viewer/viewer.js`](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/viewer/viewer.js#L1628).
  It has no explicit rule protecting visible nodes; its limit settings
  normally keep them recently used.
- **Fork (proposed):** keep Potree's point-count accounting and 2× default,
  but never evict roots, selected nodes or their ancestors; report protected
  overage instead of discarding coverage; and evict a parent's whole child
  batch rather than a single node, matching the batch reload unit.
- **Rationale and risk:** replacement selection for POC/COPC, mandatory root
  overage and batch reloads make Potree's per-node rule either unsafe or
  wasteful here. Batch eviction can discard siblings needed soon. See
  [ADR 0008](adr/0008-resident-node-eviction.md) for alternatives and the
  evidence required before approval.
- **Related:** [task 018](tasks/018-node-residency.md), D-002, D-003.

## Retrospective audit: 2026-12-16

Reviewed completed tasks 001-017 and 022, ADRs 0001-0005, relevant implementation
and the pinned upstream code. D-001 to D-005 make differences that were absent,
implicit or scattered in task notes reviewable. Setup/tooling, the managed
viewer boundary and the typed loader split already had decision records.
Initial root-only loading was a staged migration, completed by tasks 012/013.
Potree's [LRU](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/LRU.js#L138-L152)
has not been ported; task 018 already tracks the open residency policy. Those
scope limits do not establish approved permanent deviations. This audit is
not the full capability inventory in task 019 and changes no runtime behavior.

Verification: `git diff --check` passed; a local Node check validated the 26
task records, dependency graph and project links. `npm pack --dry-run --json`
confirmed that project guidance is excluded from both the root and library
packages. No new demo interaction or library usage change needs documenting.
