# Task 036: Add typed exporters

- Status: pending
- Priority: P1
- Prerequisites: 028, 029
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port selected LAS, CSV, GeoJSON and DXF exporter behavior.

## Non-goals
Legacy viewer-triggered download UI.

## Acceptance criteria
- Expose typed exporter functions and structured format errors.
- Preserve coordinate and attribute semantics in independent tests.
- Report unsupported fields rather than silently omitting them.

## Validation commands and results
Not run; pending.

## Decisions and blockers
Requires format-specific fixtures and licensing review.

## Documentation
Document supported fields and coordinate units.

## Pipeline review
Created from task 019 as later capability work.
