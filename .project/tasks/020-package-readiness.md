# Task 020: Validate the package for initial consumers

- Status: pending
- Prerequisites: 018, 019, 023, and initial-scope tasks identified by 019
- Related: [specs](../specs.md), [ADR 0002](../adr/0002-scaffold-build.md), [ADR 0004](../adr/0004-ui-free-viewer.md)

## Goal and scope

Validate a private release candidate installed from its tarball in a fresh
consumer, against the support matrix selected in task 019.

## Non-goals

Changing package visibility, publishing, or broadening peer ranges without
passing evidence.

## Acceptance criteria

- Packed consumers use the public declarations and one Three.js instance
  to mount a UI-free viewer, load and render real data, exercise supported
  decoding and refinement, and clean up. Verify the initial capabilities
  selected in task 019 as well as lower-level Three.js integration. Run
  relevant cases across the selected matrix, including production
  asset URLs, worker/WASM CSP, a non-root deployment path and cross-origin
  COPC range delivery.
- Reproducible, non-publishing validation covers the required matrix. Review
  artifact contents, generated asset provenance and redistribution notices.
  Verify that legacy viewer/UI, fixtures and project guidance are not shipped.
- Document installation, deployment and migration from the legacy viewer
  API, plus measured limits. Enumerate unsupported targets and do not call
  the   candidate ready if required cases fail. Document the difference between
  the initial capability set and the broader Potree port.

## Validation commands and results

Not run; pending.

## Decisions and blockers

Keep the package private. Depends on task 019 for required targets and
scope decisions.

## Documentation

Update consumer integration, deployment, compatibility and migration guidance.

## Pipeline review

Pending completion.
