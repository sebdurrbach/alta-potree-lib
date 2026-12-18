# Task 025: Validate the Potree capability goal

- Status: pending
- Priority: P1
- Prerequisites: 019, 020, 023, 024, 027, 028, 029, 030, 031, 032, 033, 034, 035, 036, 037, 038
- Related: [specs](../specs.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Verify that the library ports most of Potree's capabilities and tools against
the upstream inventory, not merely the example workflows or initial consumer
milestone. Keep the inventory and prerequisite list current as implementation
tasks are added.

## Non-goals

Reproducing Potree's UI or API verbatim, or publishing without approval.

## Acceptance criteria

- Every inventoried Potree capability and tool has an evidence-backed mapping
  to a typed programmatic library API, with coverage appropriate to its
  behavior, or an explicit owner-approved exclusion. Deferral and absence
  from an example or release do not count as exclusions.
- Fresh packed-consumer journeys exercise representative capabilities from
  the inventory, including tools beyond the viewer foundation, without
  imposed UI. Also verify lower-level Three.js integration and cleanup.
- Document behavior differences, migration and compatibility boundaries;
  report remaining exceptions transparently. Do not declare the end goal
  complete while required capability tasks or checks are incomplete.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Task 019 must enumerate required implementation tasks and update this task's
prerequisites. Owner approval is required for any exception to the goal.

## Documentation

Update user-facing capabilities, compatibility and migration guidance.

## Pipeline review

Pending completion.
