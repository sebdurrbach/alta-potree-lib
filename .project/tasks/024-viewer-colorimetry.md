# Task 024: Add programmatic point-cloud colorimetry

- Status: pending
- Priority: P0
- Prerequisites: 019, 022, 023
- Related: [specs](../specs.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Expose typed, programmatic point-cloud coloring in the UI-free viewer. Select
the initial modes from the capability inventory and available point attributes.
This task covers one capability family; task 019 determines which milestone
it belongs to and how it relates to other rendering and styling tools.

## Non-goals

An imposed material-controls UI or complete parity with every Potree material.

## Acceptance criteria

- Implement typed changes for the modes selected from the inventory. Document
  their controls and preserve meaningful attributes through decoding for each
  format claimed to support a mode.
- Missing attributes, unsupported mode/format combinations and invalid
  parameters produce documented, observable behavior rather than silent
  fallback. Color changes apply to loaded and subsequently loaded nodes.
- Focused tests and packed WebGL browser checks verify distinguishable output
  before and after a mode change and cover missing attributes. Exercise a
  progressive child and resource cleanup.
- Record unsupported modes and attribute/format gaps as follow-up tasks in
  the capability inventory; update the user-facing API and examples.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Select exact modes and ranges after inspecting fixtures and task 019; no
particular shader strategy is assumed.

## Documentation

Document modes, supported attributes/formats and runtime behavior.

## Pipeline review

Pending completion.
