# ADR 0006: Preserve additive point samples during LOD

- Status: accepted
- Related tasks: [017](../tasks/017-camera-lod.md), [026](../tasks/026-additive-lod.md)
- Related deviations: [D-001](../deviations.md#d-001-replace-parent-samples-during-refinement),
  [D-002](../deviations.md#d-002-lod-ranking-and-budget-rules)
- Owner approval: 2026-12-18, Copilot CLI session
  `ce12cc6d-a78e-40a4-b967-2590ba6d50aa`. After the additive-selection
  proposal was presented, the owner said: "the important thing for now is to
  record the decision properly, so let's approve it."
- Approved scope: retain selected ancestors for verified additive formats,
  count ancestor and descendant points toward the visible-point budget, and
  retain coarse coverage when refinement is pending, fails or does not fit.
  Verify other formats before applying the policy. This does not approve the
  ranking heuristic, root-overage rule, queue policy or resident eviction.

## Context

Potree's [pinned visibility traversal](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Potree_update_visibility.js#L282-L315)
accumulates selected nodes rather than replacing their parents. The
[EPT specification](https://entwine.io/en/latest/entwine-point-tile.html#ept-data)
explicitly stores additive, non-duplicated samples. The shipped task 017
controller uses replacement, so its successful refinement can hide some
original samples. ADR 0005 established the UI-free viewer boundary, not an
exception to additive data semantics.

## Decision

Preserve the typed, renderer-independent controller and its separation from
loading. For verified additive formats, keep selected ancestors and charge
both their points and newly selected descendants to the budget. Preserve
coarse coverage when refinement is pending, fails, or does not fit. Confirm
POC and COPC semantics from their upstream load/render paths and format
evidence before choosing how they share the policy. This does not approve the
current ranking heuristic, root-overage rule, or a resident eviction policy.

## Alternatives and consequences

- Keep replacement: cheaper visible point counts, but invalid for EPT
  because it discards distinct samples at higher detail levels.
- Port Potree's visibility loop wholesale: closer ordering and load behavior
  but imports viewer, global, GPU upload and LRU coupling that the typed
  boundary separates. Adapt its additive semantics without those dependencies.

Additive accounting can stop refinement earlier at the same budget. Residency
must protect selected ancestors, not just leaves. Review this before relying
on the replacement frontier for eviction. The existing browser demo did not
verify that original samples stayed selected; task 026 requires that check.

## Format references

- [Entwine Point Tile specification](https://entwine.io/en/latest/entwine-point-tile.html#ept-data):
  EPT combines samples from overlapping levels to obtain full resolution.
- [Cloud Optimized Point Cloud specification 1.0](https://copc.io/):
  COPC describes its organization as modeled after EPT. Confirm the sampling
  semantics independently before extending the policy to COPC; this reference
  alone is not recorded here as proof of the complete sampling contract.
- POC semantics still require verification against the pinned Potree
  loader/rendering path and applicable format evidence.
