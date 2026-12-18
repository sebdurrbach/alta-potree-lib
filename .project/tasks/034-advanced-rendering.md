# Task 034: Add advanced point rendering

- Status: pending
- Priority: P1
- Prerequisites: 023, 024
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port selected eye-dome lighting, HQ splatting, blending and point shape options.

## Non-goals
A complete UI or every legacy shader mode.

## Acceptance criteria
- Select modes and fixtures from task 019 evidence.
- Report unsupported attributes/modes explicitly.
- Test loaded/child nodes and resource cleanup.

## Validation commands and results
Not run; pending.

## Decisions and blockers
WebGL/postprocess compatibility remains evidence-dependent.

## Documentation
Document rendering modes and support limits.

## Pipeline review
Created from task 019 as later rendering work.
