# Development principles and workflow

## Principles

Prefer cohesive changes, clear interfaces and separation of concerns. Avoid
global state and UI coupling in core. Type boundaries strictly, validate
untrusted input and expose meaningful failures. Document ownership, disposal
and cancellation for browser, GPU, network and worker resources. Test behavior
and regressions rather than implementation details. Measure performance and
memory before claiming improvements. Choose supported versions deliberately;
consult official version-appropriate documentation. Retain all applicable
licenses and avoid unrelated rewrites.

## Porting and human decision checkpoints

The project is primarily a TypeScript port of Potree's capabilities and
behavior, adapted to the agreed UI-free library architecture. Do not assume
that a fresh implementation or a simpler algorithm preserves upstream
semantics. Before implementing a capability, inspect the relevant Potree code
and applicable format specifications; identify the behavior and invariants
that must be preserved. Record the upstream references and relevant findings
in the task. Reuse or adapt upstream behavior where appropriate, retaining
attribution and licenses.

Before making a significant design or architectural decision, stop and
present it to the project owner for approval. Examples include material changes to
observable behavior, data semantics, compatibility, resource ownership or
public API; new core algorithms or significant departures from Potree's
approach; and changes that materially affect the agreed plan. Summarize the
upstream approach, the proposed approach, alternatives, benefits, risks and
evidence or uncertainties. Make a recommendation when appropriate, but wait
for an explicit decision before implementing the affected work. Record the
outcome in the task and, when consequential, an ADR; do not mark a decision
as approved without confirmation.

Existing explicit owner approval and accepted decisions authorize their
documented scope, not unconsidered consequences or later deviations. Ordinary
implementation details that preserve agreed behavior do not need individual
approval. Share meaningful implementation differences and their rationale in
the task handoff, even when they did not require a separate checkpoint.

## One-task loop

1. Read the instructions, plan, specification and relevant ADRs; choose a
   ready task from the index. Inspect the relevant upstream behavior and format
   requirements; obtain human approval for significant decisions as described
   above before implementing affected work.
2. Record the task as in progress; inspect current behavior and establish a
   focused baseline. Keep changes inside its agreed scope.
3. Implement a small increment and focused tests, including edge cases.
4. Run its acceptance checks, relevant build/type/lint tests and any necessary
   browser or package checks. Capture exact outcomes and failures.
5. Review the task pipeline against the findings, including remaining work,
   risks, blockers and dependencies. Update existing tasks or add focused
   follow-up tasks when needed, with prerequisites and acceptance criteria;
   update the task index and affected plan, specs or ADRs. Track capability
   gaps found in Potree; absence from an example or current milestone is not
   an exclusion. Record the review in the current task, including when no
   pipeline changes are needed.
6. Update the library's user-facing API and usage documentation when a task
   adds or changes public API, usage, or observable behavior, or fixes a
   documentation gap. If the task does not warrant a library-doc change, record
   that reason in the task rather than making a no-op edit.
7. Mark the task done only when all acceptance criteria pass. Record blockers
   without success-shaped claims; review the pipeline even if work is blocked.
   Do not start a follow-up as part of the current task.
8. Assess whether the task introduces anything new or changed to check in
   the local demo, including observable effects of library changes. Record the
   assessment in the task and include it in the final handoff. If there is
   something to check, summarize the change and provide prerequisites, exact
   launch and interaction steps, and the expected result. Distinguish a
   suggested manual check from one already performed; record its result only
   when confirmed. If there is nothing new to check, say so explicitly.

Before staging or pushing, verify `git status`, staged paths and outgoing
commits. Project guidance is intentionally versioned and public on the fork;
do not include secrets or private information. Keep editor preferences,
generated outputs and local datasets untracked. `.git/info/exclude` protects
only this clone and is not access control. Verify `npm pack --dry-run` excludes
project guidance.
