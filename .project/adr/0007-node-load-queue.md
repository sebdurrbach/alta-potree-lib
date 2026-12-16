# ADR 0007: Session node-load queue and batch failure

- Status: proposed for review of an existing implementation; no approval recorded
- Related tasks: [012](../tasks/012-poc-progressive-nodes.md),
  [013](../tasks/013-ept-copc-progressive-nodes.md), [016](../tasks/016-streaming-limits.md)
- Related deviation: [D-003](../deviations.md#d-003-bounded-node-queue-and-atomic-expansion)

## Context

Potree's global node-load cap limits individually scheduled work during a
visibility update. It does not expose a caller-visible queue-overflow result.
ADR 0003 records session ownership, not the later queue admission and batch
failure rules.

## Proposed decision

Review retaining the existing cancellable per-session queue, separate from the
initial-load queue. Task 016 defaults to four active and 64 queued operations.
Saturation rejects an expansion with typed `capacity`; no partial children
are attached. Standalone loading does not share these limits. This gives
callers without a viewer loop an explicit completion and failure contract.

## Alternatives and consequences

- Defer excess requests and re-evaluate demand on each visibility update,
  like Potree. This can better follow a moving camera but needs a scheduling
  policy for callers without a render loop.
- Admit children individually and keep successes on failure. This saves
  successful work but requires a public partial-result and retry contract.

Atomic batches simplify failure handling but can waste successful work on
saturation or failure, and queued work can outlive its usefulness. Task 016
recorded active caps and settled cancellation on the EPT and COPC fixtures;
those tests do not establish that the policy is preferable on camera paths
with frequent demand changes.
