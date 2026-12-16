# ADR 0001: Versioned project guidance

- Status: accepted
- Related tasks: setup and future work

## Context

The fork is public. Project guidance and task records need to survive loss of a
local machine, while secrets, personal editor settings, generated outputs and
local datasets must remain out of the public repository.

## Decision

Track `.project/` and `.github/copilot-instructions.md` in the public fork.
Keep them excluded from npm packages. Do not put secrets or private information
in these files. Keep local datasets, generated outputs and personal editor
settings excluded from Git.

## Alternatives considered

Keeping the guidance local would avoid publishing project decisions but would
not make it recoverable from the fork. A private backup is not configured.

## Consequences and risks

The guidance is publicly visible and only backed up after changes are committed
and pushed. Do not add sensitive content. Excludes prevent accidental ordinary
staging of local data, not force adds or other disclosure. Inspect staged and
outgoing files and package contents.

## Evidence and validation

The user chose public versioning for all project guidance and task records.
Verify that these files are no longer ignored and are visible as Git
untracked/tracked candidates, while local data and package contents remain
excluded. Inspect staged/outgoing files before any commit or push.
