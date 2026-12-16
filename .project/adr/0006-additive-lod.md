# ADR 0006: Preserve additive point samples during LOD

- Status: proposed; no approval recorded
- Related tasks: [017](../tasks/017-camera-lod.md), [026](../tasks/026-additive-lod.md)
- Related deviations: [D-001](../deviations.md#d-001-replace-parent-samples-during-refinement),
  [D-002](../deviations.md#d-002-lod-ranking-and-budget-rules)

## Context

Potree's visibility traversal accumulates selected nodes rather than replacing
their parents. EPT explicitly stores additive samples. The shipped task 017
controller uses replacement, so its successful refinement can hide some
original samples. ADR 0005 established the UI-free viewer boundary, not an
exception to additive data semantics.

## Proposed decision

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
