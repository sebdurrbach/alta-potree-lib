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

| Task | Status | Prerequisites |
| --- | --- | --- |
| [001: setup](001-setup.md) | done | verified fork |
| [002: verified fork](002-fork.md) | done | GitHub authentication |
| [003: inventory and behavior baseline](003-inventory.md) | done | setup, fork |
| [004: API and architecture design](004-architecture.md) | done | 003 |
| [005: local browser demo](005-browser-demo.md) | done | 001 |
| [006: EPT browser fixture wiring](006-ept-fixtures.md) | done | 003, 004, 010 |
| [007: typed POC loader lifecycle](007-poclifecycle.md) | done | 003, 004 |
| [008: typed EPT/COPC loader lifecycle](008-ept-copc-lifecycle.md) | done | 006, 007 |
| [009: resource session and viewer boundary](009-resource-session.md) | pending | 007, 008 |
| [010: EPT binary/Zstandard loader repair](010-ept-binary-loader-repair.md) | done | 003, 004 |
| [011: version project guidance and document library changes](011-version-guidance-and-docs.md) | done | 001 |
| [012: progressive POC child-node loading](012-poc-progressive-nodes.md) | pending | 007, 009 |
| [013: progressive EPT/COPC child-node loading](013-ept-copc-progressive-nodes.md) | pending | 008, 009 |
