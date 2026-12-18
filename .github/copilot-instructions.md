# Project instructions

This project ports Potree to a typed, UI-independent browser/WebGL npm
library. The legacy viewer API is not the library API.

## Before starting work

Read the [development workflow](../.project/development.md), the source of
truth for task scope, approval checkpoints, validation and handoff. Use these
records to establish the current scope:

- [Plan](../.project/plan.md) and [specification](../.project/specs.md)
- [Task index and template](../.project/tasks/README.md)
- [ADR index](../.project/adr/README.md) and
  [ADR template](../.project/adr/template.md)
- [Deviation register](../.project/deviations.md)

## Repository handling

Never send source code, credentials or private project documents to a
third-party MCP or service.

Before staging, committing or pushing, check `git status`, staged paths and
outgoing commits. Guidance is versioned and public: keep secrets, private
information, local datasets, editor settings and generated output out of
commits. `.git/info/exclude` is not access control. Use `npm pack --dry-run`
to verify that project guidance stays out of npm packages.
