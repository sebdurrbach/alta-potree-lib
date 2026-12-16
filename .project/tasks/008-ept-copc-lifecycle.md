# Task 008: Typed EPT/COPC loader lifecycle

- Status: pending
- Prerequisites: tasks 006 and 007
- Related: [specs](../specs.md), [ADR 0003](../adr/0003-library-api-architecture.md)

## Goal and scope

Extract EPT and COPC loading behind the same typed lifecycle as POC.

## Non-goals

Viewer migration or format support without browser evidence.

## Acceptance criteria

- EPT LAZ and COPC pass focused packed-browser baselines with explicit asset
  resolution and disposal.
- EPT binary and Zstandard are migrated only if task 006 establishes passing
  Chromium baselines.
- Worker/WASM and legacy global dependencies are isolated or removed from core.
- Unsupported formats reject with a typed error; no silent fallback is added.
