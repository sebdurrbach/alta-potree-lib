# Project specifications

## Scope and requirements

- Browser/WebGL library installed via npm, with TypeScript declarations and
  a documented supported Three.js integration.
- Separate point-cloud loading, scene/rendering logic and lifecycle from
  application UI; do not require jQuery or a built-in viewer for consumers.
- Maintain explicit ownership, errors, cancellation and cleanup; provide
  testable APIs and meaningful documentation.
- Update dependencies and practices based on compatibility evidence;
  preserve relevant upstream license and third-party notices.
- Version project guidance, ADRs and task records in the public fork so they
  can be recovered; do not include secrets, private data, local datasets or
  editor preferences.

## Current phase acceptance criteria

- Public upstream fork verified under the specified account; release publishing
  disabled, with original provenance preserved.
- Instructions, plan, spec, principles, ADRs and task templates are
  discoverable, consistent, versioned in Git and excluded from npm artifacts.
- A private, clearly preliminary TypeScript scaffold has a reproducible build,
  declarations and focused CI/consumer checks. It is not a functional viewer.
- Build-tool asset handling is checked with a worker, shader and WASM, including
  a built browser consumer; limitations are documented.

## Deferred decisions

Supported point-cloud formats, browser targets, Three.js versions, API shape,
viewer status, compatibility policy, performance targets, package identity
and release process require evidence and explicit decisions. Node server-side
rendering and npm publishing are outside the current scope.

## Inventory decisions

- POC binary, LAS and LAZ, EPT binary/LAZ/Zstandard and COPC have passing local
  Chromium baselines in the current checkout.
- Potree 2.0 `metadata.json` and Arena4D `.vpc` are inventoried as loader
  branches but not yet supported by measured browser baselines.
- EPT binary and Zstandard root decoding now pass after task 010 repaired the
  legacy loader/node contract; task 006 remains pending for its fixture-wiring
  task and has not been started.
- The current public entry and loader lifecycle are viewer/global-state coupled;
  a future supported API must explicitly separate loading, rendering and UI.

## Library architecture decisions

- The npm library core is browser-only, UI-independent and Three.js-integrated.
  Applications own renderer, scene, camera and scheduling; the library owns
  loading, resource and cache lifecycles.
- Loading uses typed promises, `AbortSignal`, structured errors and explicit
  asset resolution. Loaded scene objects expose idempotent disposal.
- A session/resource owner may centralize workers, cache/LRU and in-flight
  loading. It must not require jQuery or a viewer.
- Initial format migration is POC binary/LAS/LAZ, then EPT LAZ/COPC. EPT binary
  and Zstandard require tasks 010 and 006; Potree 2.0 and Arena4D remain unsupported.
- Three.js is a peer dependency with no second vendored instance. Peer range
  and viewer compatibility require implementation and browser evidence.
