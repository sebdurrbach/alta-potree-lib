# Task 035: Add geospatial data services

- Status: pending
- Priority: P2
- Prerequisites: 023, 029
- Related: [specs](../specs.md), [ADR 0005](../adr/0005-viewer-api-and-ownership.md)

## Goal and scope
Port GeoPackage/Shapefile loading, geospatial projections and map overlays.

## Non-goals
A map UI or a particular map provider.

## Acceptance criteria
- Define typed data/overlay APIs independent of a UI framework.
- Verify coordinate transforms and fixture licensing.
- Test cleanup and cancellation.

## Validation commands and results
Not run; pending.

## Decisions and blockers
Dependency and projection support require a selected browser matrix.

## Documentation
Document CRS, assets and provider-neutral integration.

## Pipeline review
Created from task 019 as later capability work.
