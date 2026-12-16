# ADR 0005: Viewer API, ownership and scheduling

- Status: accepted
- Related tasks: [014](../tasks/014-real-cloud-demo.md),
  [016](../tasks/016-streaming-limits.md),
  [017](../tasks/017-camera-lod.md), [022](../tasks/022-viewer-api-design.md),
  [023](../tasks/023-viewer-lifecycle.md), [024](../tasks/024-viewer-colorimetry.md)
- Refines: [ADR 0004](0004-ui-free-viewer.md)

## Context

The loader in `packages/library` returns consumer-instance `THREE.Points`
nodes, supports child loading and gives the caller explicit disposal
responsibility. The target product also needs a library-managed viewer, without
making that viewer a dependency of loading or taking ownership of an
application's renderer and scene. Task 022 must set a boundary that supports
the viewer lifecycle, future LOD and tools, and the existing lower-level API.

## Decision

- Keep loading and viewer APIs as separate public entry points. The existing
  root entry remains browser loader/session functionality; a future
  `./viewer` subpath owns viewer-specific DOM, rendering and interaction code.
  The viewer depends on the loader, never the reverse. Both use the consumer's
  single Three.js peer instance. Importing the loader must not initialize or
  require the viewer or DOM.
- The viewer is a managed mode mounted on an `HTMLElement`. It creates and
  owns its canvas, renderer, scene, camera, resize observer, input handlers,
  render scheduler and `PointCloudSession`. It does not accept a caller's
  renderer, scene or camera in this initial API. A caller that wants to own
  those resources uses `loadPointCloud()` or `PointCloudSession` directly and
  owns scene membership, rendering and cloud disposal. This preserves
  application-owned Three.js integration without ambiguous mixed ownership.
- The mount host remains caller-owned and is not cleared or removed. The
  viewer appends its own canvas and removes that canvas on disposal; it
  disposes its renderer, stops its render loop, removes its input handlers
  and disconnects its resize observer. Its scene and camera are viewer-owned
  resources and are discarded with the viewer. It does not traverse
  or dispose arbitrary objects a consumer or tool adds to the scene.
- The viewer loads and registers clouds in its scene through
  `loadPointCloud()`. Its `removePointCloud()` removes and disposes a
  registered cloud; viewer disposal removes and disposes all remaining clouds
  and aborts active and queued loads. The existing point-node `dispose()`
  remains idempotent. Consumers should remove viewer-managed clouds through
  the viewer rather than disposing them while they remain registered.
  Arbitrary objects added by a consumer or future tool are not implicitly
  traversed or disposed by the viewer. An `assetUrl` resolver is borrowed,
  never disposed; requests and decoder workers started by the viewer's session
  are viewer-owned and cancelled during cloud removal or viewer disposal.
- Expose a programmatic camera/view control and a viewer scene-data context
  so capabilities can query clouds, access the camera/scene and request a
  render. The context also routes pointer events to subscribers and returns an
  unsubscribe function; tools can inspect scene data and handle interaction
  without owning a canvas or UI. Keep tool behaviors independent of application
  UI; task 019 will inventory them and decide specific services and priorities.
  Do not prescribe a tool API before that inventory.
- Make automatic behavior controllable: input handling can be disabled;
  rendering supports continuous, on-demand and manual modes. Continuous mode
  updates and draws each animation frame; on-demand coalesces invalidations
  into a frame; manual mode performs no automatic frame scheduling and draws
  only when `render()` is explicitly called; `requestRender()` does not
  implicitly draw in manual mode. Resize observation is independently
  configurable; when disabled, callers set the drawing size through the
  viewer's programmatic resize control. The viewer removes only
  listeners/observers it registered, disconnects its observer and stops its
  own loop on disposal.
- The viewer invokes the exported `PointCloudLodController` with its camera,
  viewport and cloud roots before drawing, and schedules another on-demand
  frame when asynchronous node work changes visible data. The controller
  returns selected nodes and prioritized refinement candidates; the caller
  starts `loadChildren()` and handles its rejected promises. The controller
  never schedules a render or node load itself. Applications can continue to
  call `loadChildren()` without a controller.
- Viewer-initiated load promises reject with the existing structured
  `PointCloudLoadError`; caller cancellation remains observable as `cancelled`.
  Background refinement errors are observable through a typed viewer error
  event. Do not log-and-swallow failures or substitute a success-shaped
  fallback. Missing attributes or unsupported rendering modes must be
  reported as typed errors when the relevant capability is implemented; task
  024 defines the colorimetry-specific contract.

## Proposed usage sketches

These are design sketches, not implemented exports or complete API
signatures. Task 023 will settle concrete types and defaults without changing
the ownership rules above.

```ts
interface PointCloudViewerContext {
  readonly scene: THREE.Scene;
  readonly camera: THREE.Camera;
  readonly pointClouds: readonly PointCloudNode[];
  subscribePointer(listener: (event: PointerEvent) => void): () => void;
  requestRender(): void;
}

interface PointCloudViewerErrorEvent {
  readonly error: Error;
}

interface PointCloudViewerOptions {
  input?: { enabled: boolean };
  rendering?: {
    mode: "continuous" | "on-demand" | "manual";
    observeResize?: boolean;
  };
}

interface PointCloudViewer {
  loadPointCloud(
    source: string | URL,
    options?: PointCloudLoadOptions,
  ): Promise<PointCloudNode>;
  removePointCloud(cloud: PointCloudNode): void;
  setView(view: {
    position: readonly [number, number, number];
    target: readonly [number, number, number];
  }): void;
  requestRender(): void;
  resize(width: number, height: number): void;
  render(): void;
  addEventListener(
    type: "error",
    listener: (event: PointCloudViewerErrorEvent) => void,
  ): void;
  readonly context: PointCloudViewerContext;
  dispose(): void;
}

declare function mountPointCloudViewer(
  host: HTMLElement,
  options?: PointCloudViewerOptions,
): PointCloudViewer;
```

```ts
import { PointCloudLoadError } from "@sebdurrbach/alta-potree-lib";
import { mountPointCloudViewer } from "@sebdurrbach/alta-potree-lib/viewer";

const host = document.querySelector<HTMLElement>("#viewer");
if (!host) throw new Error("Viewer host was not found.");

const viewer = mountPointCloudViewer(host, {
  input: { enabled: true },
  rendering: { mode: "on-demand" },
});
const controller = new AbortController();
viewer.addEventListener("error", ({ error }) => reportRefinementFailure(error));

try {
  const cloud = await viewer.loadPointCloud("/cloud/ept.json", {
    signal: controller.signal,
    assetUrl: resolveDecoderAssets,
  });
  viewer.setView({ position: [10, 10, 10], target: [0, 0, 0] });
  viewer.requestRender();
  // Later: viewer.removePointCloud(cloud) removes and disposes it.
} catch (error) {
  if (error instanceof PointCloudLoadError && error.stage === "cancelled") {
    // Cancellation is an expected, explicit outcome.
  } else {
    reportLoadFailure(error);
  }
} finally {
  viewer.dispose();
  viewer.dispose(); // Repeated disposal is harmless.
}
```

For applications that own rendering, use only the loader/session entry point:

```ts
const cloud = await loadPointCloud("/cloud/ept.json", {
  signal: controller.signal,
  assetUrl: resolveDecoderAssets,
});
scene.add(cloud);
renderer.render(scene, camera);

// The application owns this scene membership and the cloud lifetime.
scene.remove(cloud);
cloud.dispose();
```

## Alternatives considered

- Accept arbitrary caller-owned renderer, scene and camera in the managed
  viewer: rejected for the initial API because independently supplied and
  partially owned resources make resize, input attachment, scheduling and
  disposal ambiguous. The loader remains the explicit integration seam.
- Make the library provide only loaders and require every consumer to build a
  viewer: rejected by ADR 0004 and the product goal.
- Put viewer and DOM code in the root loader entry: rejected because it
  couples low-level loading to browser UI lifecycle and can initialize DOM
  behavior for consumers that only need data.
- Always capture input and run a continuous render loop: rejected because
  applications need keyboard/event ownership, on-demand rendering and
  deterministic manual scheduling.

## Consequences and deferred details

Acceptance of this ADR covers the viewer boundary, not the specific LOD
algorithm or node queue policy. See proposed
[ADR 0006](0006-additive-lod.md) and [ADR 0007](0007-node-load-queue.md)
for the decisions identified in the deviation audit.

The managed viewer is intentionally opinionated about ownership; a future
adapter for borrowed rendering resources would require a separate decision
and explicit ownership contract. Resident-memory budgets remain for 018;
capability selection for 019; and colorimetry for 024. Camera/view shape,
input bindings, error-event type and tool services remain deferred. The
viewer does not impose sidebar or application UI.

**Implementation context (not part of the accepted decision):**
[Task 016](../tasks/016-streaming-limits.md) implemented session-owned
expansion limits and queue behavior.
[Task 017](../tasks/017-camera-lod.md) implemented frustum selection,
projected bounding-sphere diameter, a visible-point budget with root
fallback, and per-node material visibility. See the deviation register for
the differences that remain unreviewed.

## Evidence

The existing loader exposes `PointCloudNode.dispose()`, `loadChildren()`,
`PointCloudSession`, cancellation signals and structured load errors. The
package pins Three.js and its declarations to `0.187.0`. No viewer runtime
behavior or public API is implemented by this ADR.
