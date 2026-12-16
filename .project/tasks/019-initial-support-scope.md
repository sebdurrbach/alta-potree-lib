# Task 019: Inventory Potree capabilities and plan support

- Status: pending
- Prerequisites: 003, 004, 013, 022
- Related: [specs](../specs.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Inventory Potree's capabilities, tools and workflows, then plan their
migration to UI-free programmatic APIs. Assume most are to be ported.
Sequence the work by capability and consumer need, not by whether it was
named in an example. A later milestone is not an exclusion.

## Non-goals

Implementing loaders, migrating viewer UI or publishing a package.

## Acceptance criteria

- Review the upstream source, documentation and examples for all capability
  families. Include formats, viewing and navigation, styling and attributes,
  picking, measurement, clipping, profiles, annotations and scene/project
  workflows as starting points, not a closed list. Distinguish application
  UI from underlying behavior and record evidence and open questions.
- Map each capability to its current status, intended programmatic boundary,
  priority, test/fixture needs, and implementation task or explicit
  owner-approved exclusion. Create suitably scoped follow-up tasks with
  dependencies and acceptance criteria; update task 025's prerequisites.
  Include which point attributes each format actually exposes; see the EPT
  LAZ coverage gap in [D-004](../deviations.md#d-004-ept-laz-attribute-coverage).
- Record whether Potree 2.0 and Arena4D are initial-milestone requirements or
  later work. Neither is supported until representative, legally usable
  fixtures and typed browser behavior pass. No viewer or jQuery dependency
  is introduced into the low-level core.
- Select the initial capability set and target browser, Three.js and bundler
  matrix for task 020. Use the inventory and consumer needs to justify that
  set, not the viewer API sketches. Make its capability tasks prerequisites
  of 020; retain later capabilities in the roadmap without claiming
  unverified support.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Consumer priorities and supported targets require an explicit decision.

## Documentation

Document support boundaries and caveats where users would otherwise infer
legacy viewer parity or broader format support.

## Pipeline review

Pending completion.
