# Task 038: Add device and VR navigation

- Status: pending
- Priority: P2
- Prerequisites: 030
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port device-orientation and VR navigation adapters as typed optional modules.

## Non-goals
A built-in permission, headset or UI framework.

## Acceptance criteria
- Expose typed permission, lifecycle and camera-update contracts.
- Verify disposal and unsupported/denied capability behavior.
- Document browser/device evidence and required secure contexts.

## Validation commands and results
Not run; pending.

## Decisions and blockers

Do not begin implementation until upstream behavior has been checked on a
representative supported browser/device combination and a consumer need is
identified. Upstream class/example presence alone does not establish that the
legacy feature works. Requires representative device/browser evidence.

## Documentation
Document permissions, secure contexts and unsupported platforms.

## Pipeline review
Created from task 019 as later navigation work.
