# Task 002: Verify and create fork

- Status: done
- Prerequisites: authenticated GitHub access for `sebdurrbach` (met)
- Related: [plan](../plan.md)

## Goal and scope

Create or verify public fork `sebdurrbach/alta-potree-lib`, configure its
`origin`, preserve read-only upstream and check fork parent and branch.

## Non-goals

Publishing npm packages or making unverified GitHub account changes.

## Acceptance criteria

The authenticated principal, fork parent, remotes and local-only exclusions
are verified; inherited publishing is disabled before any fork release.

## Validation commands and results

GitHub API verified account `sebdurrbach`, public fork parent `potree/potree`
and default branch `develop`; the fork was based on the verified upstream
commit. The `upstream` push URL is disabled. Publishing workflow removal was
verified on the remote default branch.

## Decisions and blockers

The inherited workflow was not listed by GitHub's Actions API, so Actions was
disabled until its removal reached the default branch. The non-publishing CI
is now the only registered workflow. See [task 001](001-setup.md).
