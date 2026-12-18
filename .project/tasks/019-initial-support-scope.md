# Task 019: Inventory Potree capabilities and plan support

- Status: done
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

- `git diff --check` — passed.
- Node task/index, dependency and project-link validation — passed; 38 task
  records are indexed, prerequisites are consistent and acyclic, and relative
  links resolve.
- `cd packages/library && npm pack --dry-run --json` — passed; 20 package
  files, with project guidance excluded.

## Decisions and blockers

The initial consumer priority is a typed, UI-free viewer that preserves the
existing low-level loader boundary. The initial format set is the formats
with measured Chromium and packed-library evidence: POC binary/LAS/LAZ, EPT
binary/LAZ/Zstandard and COPC. Potree 2.0 and Arena4D remain later work.
The initial browser/Three.js/bundler target is Playwright Chromium with the
project's pinned Three.js and `@types/three` 0.187.0, Vite 8 for the demo,
and ESM tarball consumption. This is a Linux baseline, not a claim about
Firefox, Safari, older Chromium or other bundlers.

The project owner previously clarified that most Potree capabilities are in
scope by default. This task makes an initial milestone selection without
creating a permanent exclusion.

## Upstream comparison

The pinned upstream baseline `b58a590ed6f1d2d19378f381149539b57f88416f`
was reviewed through the public entry, loaders, scene, navigation, material,
rendering, tool and exporter modules.

- Public format dispatch:
  [Potree.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Potree.js#L150-L214)
  recognizes POC `cloud.js`, EPT `ept.json`, COPC `.copc.laz`, Potree 2.0
  `metadata.json` and Arena4D `.vpc`.
- Navigation: [navigation](https://github.com/potree/potree/tree/b58a590ed6f1d2d19378f381149539b57f88416f/src/navigation)
  provides orbit, first-person, Earth/geospatial, device-orientation and VR
  controls. Its scene and input classes couple controls to the legacy viewer.
- Styling: [PointCloudMaterial](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/materials/PointCloudMaterial.js)
  exposes RGB, intensity, elevation, classification and multiple point
  size/shape options, with ranges, gradients and classification visibility.
- Picking: [PointCloudOctree.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/PointCloudOctree.js)
  implements point picking through separate pick materials and GPU picking
  shaders.
- Measurement: [Measure.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/utils/Measure.js)
  and the [measurement tools](https://github.com/potree/potree/tree/b58a590ed6f1d2d19378f381149539b57f88416f/src/utils)
  cover distance, height, area, angle, point, circle and volume workflows.
- Profiles and clipping: [Profile.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/utils/Profile.js),
  [ClipVolume.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/utils/ClipVolume.js)
  and profile/clipping tools implement geometry and point extraction.
- Annotations: [Annotation.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/Annotation.js)
  provides scene annotations and viewpoint/actions coupled to the legacy scene
  and property panels.
- Scene/project workflows: [Scene.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/viewer/Scene.js),
  [SaveProject.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/viewer/SaveProject.js)
  and [LoadProject.js](https://github.com/potree/potree/blob/b58a590ed6f1d2d19378f381149539b57f88416f/src/viewer/LoadProject.js)
  include clouds, cameras, measurements, profiles, volumes, classifications,
  annotations and related state.
- Rendering: `EDLRenderer`, `HQSplatRenderer`, shaders and materials provide
  eye-dome lighting, HQ splatting and point shape/blending behavior.
- Additional capabilities: 360/oriented images, camera animations, map overlays,
  geospatial packages, shapefile/GeoPackage inputs, DXF/CSV/GeoJSON/LAS
  exporters, screen-box selection and volume/plane highlighting.
- Potree 2.0 and Arena4D are separate format branches. Neither has a current
  representative browser baseline or typed library contract.

The legacy implementation mixes behavior with jQuery, property panels,
global state and Potree classes. This inventory preserves behavior only as
the basis for typed, UI-independent services and does not preserve its API.

## Capability and status matrix

Use these priorities to sequence work, not to exclude capabilities:

- **P0 — initial viewer:** needed for a useful first managed viewer and its
  private package-consumer gate.
- **P1 — core workflows:** valuable common point-cloud workflows, scheduled
  after the first viewer candidate; complete before claiming broad parity.
- **P2 — specialized or evidence-gated:** narrower use cases, extra formats
  or hardware-dependent capabilities. Validate demand and upstream behavior
  before implementation. These remain in scope unless explicitly excluded.

This is a working product prioritization based on the library's viewer goal,
the existing format evidence and likely general point-cloud workflows. It is
not a claim that upstream features are equally mature or validated. Priorities
can be reordered as consumer evidence emerges.

| Capability | Current status | Programmatic boundary | Priority / follow-up |
| --- | --- | --- | --- |
| POC/EPT/COPC loading and child expansion | Implemented | `loadPointCloud`, `PointCloudSession`, `PointCloudNode.loadChildren` | **P0**; implemented |
| Camera-driven LOD and disposal | Implemented | `PointCloudLodController`, session limits | **P0**; tasks 016-018 |
| Managed viewer mount, scene and lifecycle | Approved; not implemented | `/viewer` subpath per ADR 0005 | **P0**; task 023 |
| Camera and basic navigation | Legacy-only upstream behavior | Viewer context and typed camera/navigation service | **P0**; task 030 |
| RGB/intensity/elevation/classification color | Legacy-only | Typed viewer/cloud material service | **P0**; task 024 |
| Point picking | Legacy GPU implementation | Point hit/query service independent of UI | **P0**; task 027 |
| Measurements | Legacy-only | Typed distance/height/area/angle/point/circle/volume operations | **P1**; task 028 |
| Profiles and clipping | Legacy-only | Typed profile extraction and clip volume/polygon operations | **P1**; task 028 |
| Annotations and viewpoint actions | Legacy-only | Typed scene annotation/viewpoint records | **P1**; task 029 |
| Project/scene serialization | Legacy-only | Typed save/load contract for library-owned state | **P1**; task 029 |
| EDL/HQ/point shape rendering | Legacy-only | Render mode/material options in viewer foundation | **P1**; task 034 |
| DXF/CSV/GeoJSON/LAS export | Legacy-only | Typed exporter functions | **P1**; task 036 |
| Potree 2.0 `metadata.json` | Unsupported | Separate loader/format contract | **P1**; task 031, gated on a usable fixture |
| 360/oriented images and camera animation | Legacy-only | Separate scene-data modules | **P2**; task 033 |
| Vector, GeoPackage/Shapefile and map overlays | Legacy-only | Separate geospatial services | **P2**; task 035 |
| Screen-box selection and screen-space tools | Legacy-only | Pointer/query service built on selection primitives | **P2**; task 037 |
| Arena4D `.vpc` | Unsupported | Separate loader/format contract | **P2**; task 032, gated on demand and a usable fixture |
| VR/device orientation | Legacy-only | Optional navigation adapter | **P2**; task 038, gated on upstream viability and device evidence |

P2 does not mean "never": it means do not delay the core viewer or package
readiness for a specialized, hardware-dependent, or currently unverified
capability. For Arena4D, a legally usable representative fixture and consumer
demand are not established. Upstream has VR-related controls/examples, but
this inventory has not established that they work on the target hardware and
browser matrix; task 038 must verify upstream viability before porting.

## Format attribute matrix

| Format | Verified exposure | Missing / open |
| --- | --- | --- |
| POC binary/LAS/LAZ | Position, color where present, intensity and classification in the typed implementation | LAS 1.2/1.4 return number, number of returns, source ID and GPS time are not retained; POC attribute coverage is metadata-dependent |
| EPT binary/LAZ/Zstandard | Position, color where present, intensity and classification | D-004: return number, number of returns, source ID and GPS time are not retained |
| COPC | Position, color where present, intensity and classification | COPC/LAS extra attributes are not retained; return number and GPS coverage remain open |
| Potree 2.0 | None browser-verified | Attribute and range schema need a representative fixture |
| Arena4D | None browser-verified | Attribute and range schema need a representative fixture |

## Initial target matrix

- Runtimes: browser only; Node.js 24 npm tooling only.
- Rendering: Playwright-controlled Chromium on Linux.
- Three.js: peer 0.187.0 and matching `@types/three` 0.187.0.
- Bundler: Vite 8 for the development/production demo and ESM package
  consumption; direct ES/tarball artifact consumption.
- Formats: POC binary/LAS/LAZ, EPT binary/LAZ/Zstandard and COPC.
- Required fixtures: tracked Takanawa POC/EPT/COPC fixtures and the existing
  real-cloud browser workload.
- Deployment: root and non-root asset URLs, cross-origin COPC ranges,
  decoder worker/WASM CSP, cancellation and repeated cleanup.

Firefox, Safari, WebKit, older Chromium, Webpack, Rollup and React/Angular/
Vue frameworks are out of the initial evidence matrix. They remain future
consumer targets, not excluded capabilities.

## Roadmap tasks

The P0 initial package-readiness scope is the implemented format loaders,
bounded streaming/residency work (016-018), and tasks 023, 024, 027 and 030.
Task 020 must not wait for P1/P2 capabilities. P1 remains required before
claiming broad functional parity; P2 remains planned and evidence-gated.

- P0: 023 viewer foundation; 024 colorimetry; 027 point picking; 030 basic
  navigation.
- P1: 028 measurements/profiles/clipping; 029 annotations/project state;
  031 Potree 2.0 loader; 034 advanced rendering; 036 exporters.
- P2: 032 Arena4D loader; 033 imagery/camera animation; 035 geospatial
  services; 037 screen selection; 038 device/VR navigation.

## Documentation

Updated `packages/library/README.md` to distinguish the verified format set
and the unimplemented capability families from the broader roadmap. Updated
the project specs and task index for the selected initial matrix and follow-up
tasks. This follow-up adds roadmap priority tiers and distinguishes the initial
viewer gate from later core and specialized capabilities.

## Pipeline review

Created initial-scope tasks 027-030 and later-roadmap tasks 031-038. Task
020 depends on P0 only; task 025 still depends on P0, P1 and P2 so no
capability is silently removed from the broader goal. Arena4D and VR/device
support are P2 and explicitly gated on demand or evidence. No runtime behavior
changed.
