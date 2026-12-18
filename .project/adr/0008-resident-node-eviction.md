# ADR 0008: Resident node budget and batch eviction

- Status: proposed; no approval recorded
- Related tasks: [018](../tasks/018-node-residency.md),
  [015](../tasks/015-streaming-baseline.md), [026](../tasks/026-additive-lod.md)
- Related deviations: [D-008](../deviations.md#d-008-protected-batch-eviction),
  [D-003](../deviations.md#d-003-bounded-node-queue-and-atomic-expansion)
- Owner approval date, reference and scope (when accepted): none
- Supersedes / superseded by: none

## Context

Loaded nodes accumulate as the camera visits new regions, and nothing
releases them before cloud or session disposal. Pinned Potree
[`b58a590`](https://github.com/potree/potree/tree/b58a590ed6f1d2d19378f381149539b57f88416f)
records each node selected during visibility traversal in `src/LRU.js`. After
each update, `freeMemory()` disposes the least recently used node and its
loaded descendants while resident points exceed `Potree.pointLoadLimit`;
`src/viewer/viewer.js` sets that limit to twice the visible point budget.

The fork differs in three ways that constrain eviction:

- [Task 026](../tasks/026-additive-lod.md) keeps selected EPT ancestors, while
  POC and COPC replace a parent with its children. A selected descendant can
  therefore have an unselected ancestor that must stay loaded.
- Visible roots are mandatory fallback and can exceed the visible budget
  ([D-002](../deviations.md#d-002-lod-ranking-and-budget-rules)), so protected
  nodes alone can exceed any resident limit.
- `loadChildren()` loads all direct children as one batch
  ([D-003](../deviations.md#d-003-bounded-node-queue-and-atomic-expansion)).
  Disposing one child marks the parent unloaded; the next `loadChildren()`
  reloads the whole batch and discards duplicates by name
  (`LoadedPointCloud.loadChildren()` and `dispose()` in
  `packages/library/src/index.ts`). Evicting one child would re-download and
  decode its retained siblings.

## Proposed decision

Add an opt-in, renderer-independent residency controller exported from the
loader entry and separate from `PointCloudLodController`. The caller passes
its roots and the latest selected nodes after each LOD update. The managed
viewer (task 023) will call it in the same way.

- **Accounting:** resident points are the sum of `pointCount` for loaded nodes
  under the supplied roots. The limit is configurable and defaults to
  2,000,000 points, matching Potree's twice-the-visible-budget convention for
  the default 1,000,000-point visible budget. It is a soft limit enforced
  during `update()`, not an allocation guard. It counts points, not CPU or GPU
  bytes.
- **Protection:** roots, selected nodes and every ancestor of a selected node
  are never evicted. If protected nodes alone exceed the limit, they are kept
  and the overage is reported in the update result.
- **Eviction unit:** a parent's complete loaded child batch, including loaded
  descendants. The controller evicts the least recently selected batch first
  until resident points fit or only protected batches remain. Evicting the
  whole batch matches the reload unit, so revisiting reloads only what was
  removed.
- **Ownership:** eviction calls the existing idempotent node `dispose()`,
  which releases geometry and materials and cancels the subtree's in-flight
  and queued work. The parent becomes expandable again. The controller never
  evicts roots and never disposes objects that are not point-cloud nodes. The
  update result lists the evicted nodes so callers can drop their references.
- **Bookkeeping** uses constant-time recency updates, like Potree's linked
  list, rather than sorting all resident nodes on each eviction.

## Alternatives considered

- **Port Potree's per-node LRU unchanged:** it evicts individual nodes, which
  matches Potree's per-node loading but would cause sibling re-downloads with
  this fork's batch reloads. It also relies on the visible budget staying
  below the resident limit, which the fork's root overage does not guarantee.
- **Per-node eviction with partial child reloads:** this avoids evicting
  siblings that may still be useful but requires changing the loader and node
  contract to reload missing children individually. That belongs with any
  revision of D-003/ADR 0007, not this decision.
- **Byte budget (CPU geometry arrays):** this tracks memory more directly. It
  still does not measure GPU memory, needs per-attribute accounting and
  departs from Potree's point-based limits. Revisit it if point counts prove
  inadequate across formats with different attribute sizes.
- **No eviction until the viewer exists:** this defers the risk but leaves
  memory unbounded on long sessions, and task 023 depends on this bound.

## Consequences and risks

- Long sessions grow resident points only up to the limit plus any reported
  protected overage, instead of growing without bound.
- Content on screen and the coarser detail needed to draw it are never
  discarded for memory, which protects EPT samples from task 026.
- Batch eviction can discard siblings that would be needed soon, causing
  extra reloads when the camera returns to a region. Revisited regions render
  coarser data until their reload completes.
- Point counts are a proxy: clouds with more attributes per point use more
  memory under the same limit. The limit does not bound GPU memory directly.
- Applications using standalone clouds or sessions must call the controller
  to get the bound; it is not automatic outside the managed viewer.

## Evidence and validation

[Task 039](../tasks/039-residency-poc.md) prototypes this policy and compares
it with per-node LRU and no eviction before an approval decision.

Task 015 measured the tracked fixtures at 263,007 points / 5,523,147 CPU
geometry-array bytes (EPT LAZ) and 341,989 points / 7,181,769 bytes (COPC);
these are CPU-side proxies, not GPU memory. Before approval, task 018 should
provide:

- deterministic tests for protection of roots, selected nodes and ancestors
  in both additive (EPT) and replacement (POC/COPC) selections, batch
  eviction order, protected overage reporting and idempotent disposal;
- a browser workload with repeated camera movement under a deliberately low
  limit that shows resident points stay within the limit plus reported
  overage, revisits reload without duplicate nodes or sibling re-downloads,
  nothing in the selected set disappears, and teardown returns geometry,
  material, scene and worker counters to zero;
- a comparison of request counts and resource proxies with task 015 on the
  same fixtures.
