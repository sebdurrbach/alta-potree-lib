# ADR 0002: Scaffold build and asset spike

- Status: accepted for setup only
- Related tasks: [001](../tasks/001-setup.md)

## Context

The future browser library must ship declarations and support workers, shaders
and WASM through a consuming build. The upstream implementation concatenates
workers and assets and cannot simply be treated as an npm ES module.

## Decision

Use Vite 8.4.4 library mode for the isolated private scaffold, plus TypeScript
5.9.3 for strict checking and declaration emission. Test with Node 24 and a
packed browser consumer. Keep the scaffold entry empty until actual features
are designed and migrated. Three.js 0.187.0 is a development dependency used
only by the spike; defer any public peer-dependency range until real code is
migrated and compatible versions are tested.

## Alternatives considered

Plain `tsc` is simpler for JavaScript and declarations but does not package
workers, shader text or WASM. A local emission of the representative fixture
left its asset/query imports unchanged and emitted no WASM or shader. A
different bundler or explicit asset pipeline remains an option if real
decoders, consumer bundlers, CSP or deployment constraints require it.

## Consequences and risks

The initial `new Worker(new URL(..., import.meta.url))` library-mode build
emitted an absolute `/assets/...` worker URL that failed in the packed
consumer. The test uses Vite's `?worker&inline`, which worked but relies on
blob workers and compatible Content Security Policy. Library-mode WASM was
inlined, increasing bundle size. Do not extrapolate this fixture to all
upstream workers or production deployment; test real loaders, CSP, downstream
bundlers and target browsers during migration.

## Evidence and validation

The browser test builds and packs a separate spike that references the
upstream point-cloud vertex shader and `libs/copc/laz-perf.wasm`, plus a
synthetic message worker. It installs both the scaffold and spike from
tarballs into a fresh consumer, type-checks the scaffold import, bundles the
consumer, and checks worker messaging, shader text, `WebAssembly.validate`
and one shared Three.js instance in headless Chrome. It does not instantiate
the WASM decoder, run actual decoding or validate point-cloud rendering.
