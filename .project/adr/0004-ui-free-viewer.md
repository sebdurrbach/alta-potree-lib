# ADR 0004: UI-free viewer as a library capability

- Status: accepted
- Related tasks: [019](../tasks/019-initial-support-scope.md), [022](../tasks/022-viewer-api-design.md), [023](../tasks/023-viewer-lifecycle.md), [024](../tasks/024-viewer-colorimetry.md), [ADR 0005](0005-viewer-api-and-ownership.md)
- Partially supersedes: [ADR 0003](0003-library-api-architecture.md), as described below

## Context

The project goal is a typed npm library that frontend developers can use to
display and control point clouds in a Three.js viewer without an imposed UI.
ADR 0003's requirement that applications own all scene, renderer, camera and
render scheduling, and its treatment of a viewer as merely optional, are too
restrictive for that goal. The current package is only a loader and does not
yet implement the viewer experience.

## Decision

- The target includes a library-provided, UI-free viewer experience with a
  clear, type-safe programmatic API. Attaching a rendering surface to a DOM
  element, loading clouds, changing the camera and setting colorimetry
  illustrate how developers could use the API. They do not define its full
  scope or determine release priorities.
- Viewer logic, rendering and interaction behavior must remain separate from
  imposed UI controls. An HTML canvas and optional input handling are not
  themselves an imposed application UI. Core loading must remain usable
  without a viewer, DOM UI, jQuery, legacy globals or the upstream Viewer.
- Keep integration with an application-owned Three.js scene possible.
  Task 022 and [ADR 0005](0005-viewer-api-and-ownership.md) define the initial
  boundary: the managed viewer owns its rendering resources; callers that
  supply their own scene, camera and renderer use the independent loader API.
  Ownership, resizing, input, errors, cleanup and interoperability are explicit.
- The default is to port most Potree capabilities and tools through
  programmatic APIs, not preserve its viewer API or sidebar. Inventory the
  underlying behaviors even when upstream only exposes them through UI.
  Sequence ports independently of the example workflows. Deferral is not
  exclusion; explicitly record any exclusions approved by the project owner.

This decision replaces ADR 0003's mandatory application ownership of all
rendering state, the claim that a viewer is merely optional for the product,
and the blanket rejection of a combined viewer facade. ADR 0003's accepted
loading, cancellation, disposal, asset and UI-independent core principles
remain in force. A viewer facade may compose smaller lifecycle owners; it
must not obscure their ownership or make the low-level loader depend on it.

## Alternatives considered

Require every application to build its own Three.js viewer: rejected as
insufficiently usable for the stated goal. Embed the upstream viewer and UI:
rejected because it imposes legacy UI, globals and coupling. The facade and
package boundary are specified in ADR 0005.

## Consequences and risks

Viewer and tool capabilities need explicit implementations and evidence
appropriate to each behavior. Viewer-owned and externally owned resources
need unambiguous disposal rules. The loader's existing API and current
ownership rules do not change merely because this decision is recorded.

## Evidence and validation

Goal clarified by the project owner on 2026-12-16. The current
`packages/library/README.md` documents only manual loading and application-owned
rendering. The upstream examples and `src/viewer` and `src/utils` contain
viewer, navigation and tool behaviors beyond the current library.
