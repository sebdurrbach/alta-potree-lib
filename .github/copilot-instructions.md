# Project instructions

This checkout prepares a fork of Potree as a typed, UI-independent browser/WebGL
library consumed through npm. Setup and behavior inventory are complete; select
the next ready task from `.project/tasks/README.md`. Do not refactor product
features outside an authorized task. The public viewer API is not assumed to be
the future library API.

This project is primarily a port of Potree, not an independent reimplementation.
Before implementing a capability, inspect the relevant upstream behavior and
format requirements. For a significant design or architectural decision,
including an intentional departure from Potree's behavior or algorithms, explain
the upstream approach, the proposed change, alternatives, benefits and risks,
then obtain human approval before implementation. Prior explicit approval or an
accepted project decision covers its stated scope; do not assume approval of
new consequences. Routine implementation choices do not require approval, but
report meaningful differences and their rationale in the task handoff. Follow
the decision process in `.project/development.md`.

The following versioned project resources are the source of truth. Read them at
the start of work, keep them current, and keep them out of npm packages:

- Project plan and status: `.project/plan.md`
- Requirements and open questions: `.project/specs.md`
- Principles and incremental workflow: `.project/development.md`
- Architecture decisions: `.project/adr/README.md`
- Tasks and template: `.project/tasks/README.md`

Work on one ready task at a time; follow its scope and acceptance criteria,
validate behavior, record actual commands and results, and update the task and
any affected plan, spec or ADR. Clearly report blockers and failed checks.
Do not treat placeholders or upstream's `gulp test` as real coverage.
At the end of each task, review the task pipeline against its findings;
update existing tasks or add follow-up tasks when needed, including their
prerequisites and acceptance criteria. Record the review even when no
changes are needed. Do not start a follow-up as part of the current task.
Update user-facing library API/usage documentation when a task changes public
API, usage, or observable behavior, or corrects a documentation gap. Otherwise,
record why no library documentation update is needed.

Favor small, cohesive changes; type public contracts strictly; keep core free
of application UI and jQuery; make errors, ownership and cleanup explicit.
Use measured baselines for performance changes. Keep attribution and licenses.
Consult version-appropriate primary documentation before using unfamiliar APIs:
[Three.js](https://threejs.org/docs/),
[manual](https://threejs.org/manual/),
[migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide),
[TypeScript](https://www.typescriptlang.org/docs/),
[Node.js](https://nodejs.org/docs/latest/api/),
[npm](https://docs.npmjs.com/), and
[Vite](https://vite.dev/guide/). Verify versions against the actual lockfile.
Never send source code, credentials or private project documents to a
third-party MCP or service. No third-party Three.js MCP is configured.

Before any commit or push, inspect staged files and outgoing commits. These
guidance files are public on the fork; do not put secrets or private information
in them. Keep local datasets, editor preferences and generated outputs out of
commits. `.git/info/exclude` is a convenience, not security.
