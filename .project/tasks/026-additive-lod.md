# Task 026: Preserve additive samples during LOD

- Status: done
- Priority: P0
- Prerequisites: 017 and explicit approval of [ADR 0006](../adr/0006-additive-lod.md)
- Related: [D-001](../deviations.md#d-001-replace-parent-samples-during-refinement)

## Goal and scope

Correct the sample loss identified in task 017 without replacing the typed
LOD, session or renderer boundaries.

## Non-goals

Implementing eviction, changing the streaming queue, or choosing a new
screen-space ranking policy without a separate decision.

## Upstream comparison

Potree accumulates selected nodes; [EPT adds samples across levels](https://entwine.io/en/latest/entwine-point-tile.html#ept-data).
D-001 documents the current replacement behavior. The
[COPC 1.0 specification](https://copc.io/) describes its organization as
modeled after EPT, but does not by itself establish the complete sampling
contract here. Verify COPC and POC semantics before sharing a selection policy
with them.

Verified for EPT: the pinned Entwine specification describes overlapping
levels as additive, non-duplicated samples, and the tracked EPT fixture
exercises ancestor plus descendant selection. POC and COPC remain on
replacement selection until their sampling semantics are independently
verified.

## Acceptance criteria

- Record verified format semantics and the approved selection/budget rule
  for ancestors, descendants and fallback.
- Test that EPT refinement preserves already-selected ancestor samples,
  charges ancestor and descendant counts to the budget, and retains fallback
  during delayed, failed or over-budget refinement.
- Exercise the tracked EPT fixture and verify ancestor and descendant
  selection, not just changed pixels, within the session's active cap.
- Document any change to the meaning of `visibleNodes` and point accounting.

`visibleNodes` now retains an EPT ancestor and includes selected descendants;
`visiblePointCount` charges both sets. POC and COPC replacement behavior is
unchanged.

## Validation commands and results

- `npm --prefix packages/library test` — passed, 11/11. This includes
  deterministic LOD tests and the tracked EPT demo fixture. The browser check
  verifies that point count rises after EPT expansion, while the session
  worker/request peaks remain within the task 016 limit.
- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed after formatting
  `src/lod.ts`.
- `cd packages/library && npm pack --dry-run --json` — passed; project
  guidance remains excluded.
- `git diff --check` — passed.

## Decisions and blockers

[ADR 0006](../adr/0006-additive-lod.md) was approved on 2026-12-18 for
additive selection and budget accounting in verified additive formats. Ranking,
root overage, queue and eviction policies were not approved by that decision.
[Task 018](018-node-residency.md) depends on this task's verified selection
contract because eviction must protect selected samples. Task 019 does not
depend on either task.

Loaded nodes now expose `format: "poc" | "ept" | "copc"` so the controller can
apply additive accounting only to EPT. POC and COPC are unchanged; extending
the policy requires independent format evidence and a separate decision.

## Documentation

Updated `packages/library/README.md` and `specs.md` to state that EPT ancestors
are additive while POC/COPC semantics remain unverified. Updated D-001 with
the implementation status.

## Manual demo check

Performed through the automated Chromium demo test: zoom EPT expansion, select
descendants, and verify visible-node and visible-point counts increase while
the root remains selected. No separate manual step is required for this task.

## Pipeline review

Task 018 is now ready: it can protect verified additive ancestors while
choosing eviction. No new task or prerequisite change is needed. Task 019
remains independently ready.
