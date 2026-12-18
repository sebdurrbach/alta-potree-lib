# Development principles and workflow

## Principles

Prefer small, cohesive changes and clear interfaces. Keep core free of
application UI, jQuery and legacy globals. Type boundaries strictly, validate
untrusted input and expose meaningful errors. Document ownership, disposal and
cancellation for browser, GPU, network and worker resources. Test observable
behavior and regressions, and use measured performance and memory baselines.
Retain attribution and applicable licenses.

Choose supported versions deliberately. Before using unfamiliar APIs, check
the lockfile and consult the matching primary documentation:
[Three.js](https://threejs.org/docs/) ([manual](https://threejs.org/manual/),
[migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)),
[TypeScript](https://www.typescriptlang.org/docs/),
[Node.js](https://nodejs.org/docs/latest/api/), [npm](https://docs.npmjs.com/),
and [Vite](https://vite.dev/guide/).

## Porting and human decision checkpoints

Treat Potree as the behavioral reference, not as the required API or internal
architecture. Before implementing a capability, inspect and adapt the relevant
upstream behavior where appropriate, checking the applicable format
specifications. Record the findings in the task's **Upstream comparison**.
Turn critical invariants into acceptance criteria, with expected results
derived from the format spec, a pinned upstream baseline, or an approved
contract, not from the fork's implementation. Test them directly where
practical; otherwise document the independent evidence and what it cannot
establish. A passing demo alone does not establish parity.

Significant design decisions, intentional departures from Potree's
behavior, and material changes to its algorithms need explicit project-owner
approval before implementation. Changes to data semantics, compatibility,
public contracts, ownership, or core selection/scheduling rules belong at
this checkpoint. Routine adaptations (such as adding types or extracting
helpers) do not need separate approval when they preserve those contracts,
behavior and the underlying algorithm.

Present the upstream approach, proposal, alternatives, benefits, risks and
evidence or uncertainties. Bundle related choices into one review when useful,
but record exactly which choices the owner approved before implementing them.
Summarize the rationale in the task and link the decision record. Existing
approval covers only the documented scope of the decision at approval time.

- Use the [deviation register](deviations.md) for all intentional departures
  and for differences discovered after implementation. Mark new deviations
  approved there before implementing them, following the register's
  approval-evidence rules. An implementation or passing tests are not proof
  of approval.
- Also use an [ADR](adr/README.md) when a decision is cross-cutting, hard to
  reverse, or changes data semantics, the public contract or resource
  ownership. An ADR and a deviation entry serve different purposes; link
  them rather than copying the rationale.
- Before making a cross-cutting change, read the ADR index and all relevant
  accepted, proposed, superseded and superseding records. Before adding or
  changing a record, read the ADR template and index conventions. A task's
  acceptance criteria define what must be built and how success is verified;
  an ADR defines why a consequential choice was made.
- Do not edit an accepted ADR to rewrite or expand a decision. Add a new
  proposed ADR for a changed or new decision and link the supersession.
- For every ADR, record one decision, the context and constraints, the
  alternatives considered and why they lost, and the consequences and risks.
  Keep it short enough to read as one durable record. Accepted records must
  identify the owner approval date or traceable prior approval, a reference,
  and the exact approved scope.

## One-task loop

1. Select one authorized, ready task from the [index](tasks/README.md).
   Readiness requires completed task prerequisites, any required approvals,
   and no known blocker within scope. If work relies on behavior that a
   pending correction or open decision could change, record that dependency
   in the task and index rather than leaving a prose warning beside a ready
   status. Independently useful work can proceed only within a separately
   defined scope that does not assume the unresolved outcome. Mark the
   selected task in progress, establish a focused baseline and apply the
   decision checkpoints above.
2. Implement a small increment and focused tests, including edge cases.
   Run acceptance checks and relevant build, type, lint, browser and package
   checks. Record actual commands and results, including failures.
   Placeholders and upstream's `gulp test` do not count as coverage.
3. Review the pipeline even when blocked. Record findings and any remaining
   risks, dependencies or capability gaps in the task; state when no pipeline
   changes are needed. Update the index and other affected project records.
   Define prerequisites and acceptance criteria for any follow-up, but do
   not start it in this task.
4. Update library usage docs for changes to public API, usage or observable
   behavior, or to fix a documentation gap. If no update is needed, record why.
5. In the task and handoff, assess changes to the local demo, including
   observable effects of library changes. For anything new to check, give
   prerequisites, exact launch and interaction steps, and the expected result.
   Distinguish suggested checks from performed ones; report only confirmed
   results. If there is nothing new to check, say so. Explain meaningful
   implementation differences and their rationale in the handoff.
6. Report blockers plainly. Mark the task done only when acceptance checks
   pass and the required comparisons, decision records and handoff are
   complete.
