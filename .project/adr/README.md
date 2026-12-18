# Architecture decision records

The [development workflow](../development.md#porting-and-human-decision-checkpoints)
defines when an ADR is required and how to get approval. Copy
[template.md](template.md), assign a stable number and use status `proposed`,
`accepted`, `superseded` or `rejected`. Link related deviations and superseding
decisions, and keep this index in sync.

Accepted decision text is immutable. Do not add later implementation facts,
expand its scope or change its rationale. Status and supersession links may be
updated. Record later evidence or constraints in a linked task or deviation;
if the decision changes, add a new proposed ADR and link the supersession.

One ADR is one consequential decision. It should capture the context and
constraints, the chosen decision, the alternatives that were ruled out and why,
and the consequences and risks. Documenting only the winning option is a
restatement of the implementation, not a durable record of judgment. Trivial
implementation choices should not create ADRs.

For new acceptances, record the owner approval date, a traceable reference,
and the specific approved scope. An accepted status is not approval for later
additions. For historical records, cite the decision as it stood at acceptance
and identify missing evidence rather than inferring broader approval.

| Record | Status | Subject |
| --- | --- | --- |
| [0001](0001-local-project-guidance.md) | accepted | Versioned project guidance |
| [0002](0002-scaffold-build.md) | accepted | Scaffold build and asset spike |
| [0003](0003-library-api-architecture.md) | accepted; partly superseded by 0004 | Library API and architecture |
| [0004](0004-ui-free-viewer.md) | accepted | UI-free viewer as a library capability |
| [0005](0005-viewer-api-and-ownership.md) | accepted | Viewer API, ownership and scheduling |
| [0006](0006-additive-lod.md) | accepted | Preserve additive point samples during LOD |
| [0007](0007-node-load-queue.md) | proposed | Session node-load queue and batch failure |
| [0008](0008-resident-node-eviction.md) | proposed | Resident node budget and batch eviction |
