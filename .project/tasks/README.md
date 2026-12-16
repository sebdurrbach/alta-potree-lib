# Task index

Versioned task files are the source of truth for task status. Copy
[template.md](template.md), assign a stable identifier and link it here.
Statuses: `pending`, `in progress`, `blocked`, `done`. Record prerequisites,
validation and blockers; `done` requires all acceptance checks to pass. Keep
the plan and relevant ADRs/specifications synchronized when scope changes.
At the end of each task, review this pipeline and record the outcome in that
task. Update existing tasks or add focused follow-ups when the evidence
requires them, including prerequisites and acceptance criteria. Update this
index and affected plan, specs or ADRs; record explicitly when no changes are
needed. Update user-facing library API/usage documentation when the task
changes public API, usage or observable behavior, or corrects a documentation
gap. Otherwise, record why no library documentation update is needed.
Follow-ups are separate tasks, not automatic extensions of the current task.
This backlog is not a feature shortlist. Task 019 inventories upstream tools
and capabilities and adds the missing port tasks; an early milestone or
example does not exclude other capabilities.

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
| [018: bound resident node resources](018-node-residency.md)                                    | pending | 017                                          |
| [019: inventory Potree capabilities and plan support](019-initial-support-scope.md)            | pending | 003, 004, 013, 022                           |
| [020: validate the package for initial consumers](020-package-readiness.md)                    | pending | 018, 019, 023, initial-scope tasks from 019  |
| [021: define release policy](021-release-policy.md)                                            | blocked | 020, explicit approval for release planning  |
| [022: design the UI-free viewer API](022-viewer-api-design.md)                                 | done    | 004, 009, 013                                |
| [023: implement the viewer foundation](023-viewer-lifecycle.md)                                | pending | 018, 022                                     |
| [024: add viewer colorimetry](024-viewer-colorimetry.md)                                       | pending | 019, 022, 023                                |
| [025: validate the Potree capability goal](025-parity-validation.md)                           | pending | 019, 020, required capability tasks from 019 |

Tasks **018** and **019** are ready: 018 defines resident-node budgets using
the LOD selection from 017, and 019 independently inventories and schedules the
remaining Potree capabilities. Do not start a follow-up as part of another
task.
