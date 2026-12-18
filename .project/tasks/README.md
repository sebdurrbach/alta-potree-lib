# Task index

Versioned task files are the source of truth for task status. Copy
[template.md](template.md), assign a stable identifier and link it here.
Statuses: `pending`, `in progress`, `blocked`, `done`. Follow the
[one-task workflow](../development.md#one-task-loop) for readiness,
validation and handoff. [Task 019](019-initial-support-scope.md) tracks the
upstream capability inventory; this index is not the feature shortlist.

| Task                                                                                           | Status  | Prerequisites                                |
| ---------------------------------------------------------------------------------------------- | ------- | -------------------------------------------- |
| [001: setup](001-setup.md)                                                                     | done    | verified fork                                |
| [002: verified fork](002-fork.md)                                                              | done    | GitHub authentication                        |
| [003: inventory and behavior baseline](003-inventory.md)                                       | done    | 001, 002                                     |
| [004: API and architecture design](004-architecture.md)                                        | done    | 003                                          |
| [005: local browser demo](005-browser-demo.md)                                                 | done    | 001                                          |
| [006: EPT browser fixture wiring](006-ept-fixtures.md)                                         | done    | 003, 004, 010                                |
| [007: typed POC loader lifecycle](007-poclifecycle.md)                                         | done    | 003, 004                                     |
| [008: typed EPT/COPC loader lifecycle](008-ept-copc-lifecycle.md)                              | done    | 006, 007                                     |
| [009: resource session and viewer boundary](009-resource-session.md)                           | done    | 007, 008                                     |
| [010: EPT binary/Zstandard loader repair](010-ept-binary-loader-repair.md)                     | done    | 003, 004                                     |
| [011: version project guidance and document library changes](011-version-guidance-and-docs.md) | done    | 001                                          |
| [012: progressive POC child-node loading](012-poc-progressive-nodes.md)                        | done    | 007, 009                                     |
| [013: progressive EPT/COPC child-node loading](013-ept-copc-progressive-nodes.md)              | done    | 008, 009                                     |
| [014: render a real cloud in the browser demo](014-real-cloud-demo.md)                         | done    | 005, 012, 013, 022                           |
| [015: measure streaming and rendering workloads](015-streaming-baseline.md)                    | done    | 014                                          |
| [016: bound streaming work](016-streaming-limits.md)                                           | done    | 015                                          |
| [017: add camera-driven level of detail](017-camera-lod.md)                                    | done    | 016, 022                                     |
| [018: bound resident node resources](018-node-residency.md)                                    | blocked | 017, 026, 039, approval of ADR 0008          |
| [019: inventory Potree capabilities and plan support](019-initial-support-scope.md)            | done    | 003, 004, 013, 022                           |
| [020: validate the package for initial consumers](020-package-readiness.md)                     | pending | 018, 019, 023, 024, 027, 030                 |
| [021: define release policy](021-release-policy.md)                                            | blocked | 020, explicit approval for release planning  |
| [022: design the UI-free viewer API](022-viewer-api-design.md)                                 | done    | 004, 009, 013                                |
| [023: implement the viewer foundation](023-viewer-lifecycle.md)                                | pending | 018, 022                                     |
| [024: add viewer colorimetry](024-viewer-colorimetry.md)                                       | pending | 019, 022, 023                                |
| [025: validate the Potree capability goal](025-parity-validation.md)                           | pending | 019, 020, required capability tasks from 019 |
| [026: preserve additive samples during LOD](026-additive-lod.md)                               | done    | 017, explicit approval of ADR 0006           |
| [027: add typed point picking](027-point-picking.md)                                              | pending | 022, 023                                     |
| [028: add measurements profiles and clipping](028-measurements-profiles-clipping.md)               | pending | 022, 023                                     |
| [029: add annotations and scene project state](029-annotations-project-state.md)                   | pending | 022, 023                                     |
| [030: add typed navigation modes](030-navigation.md)                                               | pending | 022, 023                                     |
| [031: add Potree 2.0 metadata loading](031-potree2-loader.md)                                     | pending | 013, 019                                     |
| [032: add Arena4D loading](032-arena4d-loader.md)                                                  | pending | 013, 019                                     |
| [033: add imagery and camera animation](033-imagery-camera-animation.md)                          | pending | 023, 029                                     |
| [034: add advanced point rendering](034-advanced-rendering.md)                                     | pending | 023, 024                                     |
| [035: add geospatial data services](035-geospatial-services.md)                                    | pending | 023, 029                                     |
| [036: add typed exporters](036-exporters.md)                                                       | pending | 028, 029                                     |
| [037: add screen selection](037-screen-selection.md)                                               | pending | 023, 027                                     |
| [038: add device and VR navigation](038-device-vr-navigation.md)                                   | pending | 030                                          |
| [039: prototype resident node eviction](039-residency-poc.md)                                      | pending | 017, 026                                     |

Priorities for capability tasks are recorded in [task 019](019-initial-support-scope.md):
P0 is initial viewer readiness, P1 is core workflow follow-up, and P2 is
specialized or evidence-gated. Priority is sequencing, not exclusion.
