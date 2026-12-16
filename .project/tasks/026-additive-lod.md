# Task 026: Preserve additive samples during LOD

- Status: blocked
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
D-001 documents the current replacement behavior. Verify the other supported
formats before sharing a selection policy with them.

## Acceptance criteria

- Record verified format semantics and the approved selection/budget rule
  for ancestors, descendants and fallback.
- Test that EPT refinement preserves already-selected ancestor samples,
  charges ancestor and descendant counts to the budget, and retains fallback
  during delayed, failed or over-budget refinement.
- Exercise the tracked EPT fixture and verify ancestor and descendant
  selection, not just changed pixels, within the session's active cap.
- Document any change to the meaning of `visibleNodes` and point accounting.

## Validation commands and results

Not run; implementation is blocked pending approval.

## Decisions and blockers

ADR 0006 is proposed. [Task 018](018-node-residency.md) depends on this task's
verified selection contract because eviction must protect selected samples.
Task 019 does not depend on either task.
