# Task 011: Version project guidance and document library changes

- Status: done
- Prerequisites: 001
- Related: [specifications](../specs.md), [workflow](../development.md),
  [ADR 0001](../adr/0001-local-project-guidance.md)

## Goal and scope

Make project guidance and task records recoverable from the public fork, and
add a conditional requirement to update user-facing library API and usage docs
when tasks affect them.

## Non-goals

Committing or pushing these changes; tracking generated artifacts, local point
cloud datasets, or personal editor settings; documenting an API that does not
exist yet.

## Acceptance criteria

- `.project/` and `.github/copilot-instructions.md` are no longer ignored by
  Git, and the repository policy says they are public, versioned, and excluded
  from npm packages.
- Local datasets, generated outputs and personal editor preferences remain
  ignored.
- The task workflow requires updating library API/usage docs when public API,
  usage, observable behavior, or documentation correctness changes; otherwise
  the task records why no update is needed.
- The task pipeline review is recorded.

## Validation commands and results

- `git diff --check`: passed.
- `git check-ignore -v .project/plan.md .github/copilot-instructions.md`:
  no matches after removing the Git ignore rules.
- `git check-ignore -v .vscode/settings.json build node_modules pointclouds/retz
  examples/page.html resources/icons/index.html`: confirmed these local files
  and directories remain ignored.
- `npm pack --dry-run --json` initially included `.project/` and
  `.github/copilot-instructions.md` because npm fell back to `.gitignore`;
  added `.npmignore` to preserve package exclusions after making guidance
  trackable. The final root dry run contained 1,876 files and none of the
  checked ignored guidance/local artifacts.
- `(cd packages/library && npm pack --dry-run --json)`: five files; no project
  guidance included.

## Decisions and blockers

The user selected public versioning of all project guidance and task records.
No commit or push was requested. Uncommitted changes are not yet recoverable
from the remote.

The ignored-file review found editor color settings, build/dependency outputs,
selected local point-cloud data, and derived HTML galleries; these remain
ignored. Existing tracked point-cloud fixtures are unchanged. The hidden
generated-document HTML patterns have no matching files in this checkout.

## Documentation

No library API/usage documentation change is needed: the package scaffold still
exports no point-cloud functionality, and this task changes process guidance,
not library behavior.

## Pipeline review

No follow-up task is needed. Existing API migration tasks can apply the new
conditional documentation rule when they introduce or change consumer-facing
behavior.
