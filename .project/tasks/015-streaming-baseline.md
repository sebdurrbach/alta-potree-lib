# Task 015: Measure streaming and rendering workloads

- Status: done
- Prerequisites: 014
- Related: [specs](../specs.md)

## Goal and scope

Establish a repeatable, pre-optimization WebGL workload using representative
multilevel data and a fixed camera path or scripted sequence of expansions.
Include a range-backed workload so COPC costs are visible.

## Non-goals

Optimizing decoders, introducing production telemetry or setting universal
timing gates from one machine.

## Acceptance criteria

- Record fixture provenance and exact workload, browser, hardware or
  software-rendering configuration, and repetition method. Use an existing
  tracked fixture where practical; document retrieval and redistribution
  constraints for any additional dataset.
- Record time to first rendered cloud, frame timing, request and worker peaks,
  point counts, estimated resident geometry bytes or a documented proxy,
  and resource counts after repeated load/render/dispose cycles.
- Identify which quantities can be deterministic correctness gates and
  which are comparison-only measurements. Record measurable targets or
  rationale for deferral for tasks 016–018.

## Validation commands and results

Workload: three repeated load/render/dispose cycles per fixture in Chromium.
Each cycle loads and renders the root, expands its direct children, then
disposes the cloud. EPT LAZ additionally expands the first root child with
descendants. The camera is fixed at the root bounds center, with distance
based on the bounds diagonal; viewport is 640x480, pixel ratio 1, antialiasing
off. COPC has no child with descendants in this fixture, so its range-backed
workload stops after the root expansion.

- Fixtures: tracked Potree Takanawa EPT LAZ at
  `pointclouds/lion_takanawa_ept_laz` and COPC at
  `pointclouds/lion_takanawa.copc.laz`; both are attributed to the Potree
  repository. No additional dataset or remote runtime dependency.
- Environment: Node `v24.22.1`, npm `11.19.1`, Playwright Chromium
  `160.0.8195.19`, headless Linux WSL2 (`6.18.58.1-microsoft-standard-WSL2`,
  x86_64), Intel Xeon W-11955M @ 2.60GHz (16 logical CPUs), 31 GiB reported
  memory. WebGL was explicitly forced to ANGLE/SwiftShader; the reported
  renderer was `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)
  (0x0000C0DE)), SwiftShader driver)`.
- `npm --prefix packages/library run build` — passed.
- `npm --prefix packages/library run benchmark:streaming` — passed, three
  repetitions per fixture. The command reports raw per-cycle timings and
  resource/network/worker measurements. Timing values below are medians, with
  observed ranges in parentheses; all timings are milliseconds.
- `npm --prefix packages/library test` — passed, 6/6, including the complete
  packed-consumer, loader and demo browser suite plus this workload.
- `npm --prefix packages/library run typecheck` — passed.
- `npm --prefix packages/library run lint` — passed.
- `npm --prefix packages/library run format:check` — passed.
- `cd packages/library && npm pack --dry-run --json` — passed; `.project/` and
  the test harness are excluded from the package.
- `git diff --check` — passed.

| Fixture/workload | First render | Root expansion | Second expansion | Points / geometry bytes | Request peak / worker peak |
| --- | ---: | ---: | ---: | ---: | ---: |
| EPT LAZ: root, children, one grandchild level | 119.3 (109.6–119.7) | 201.2 (176.5–267.4) | 147.5 (131.6–1329.7) | 263,007 / 5,523,147 | 7 / 7 |
| COPC: root and direct children | 138.6 (105.2–1352.4) | 249.2 (233.8–331.4) | n/a | 341,989 / 7,181,769 | 8 / 8 |

EPT made 39 requests and created 33 decoder workers across the repetitions;
COPC made 108 requests, all byte-range requests, and created 27 workers.
Workers returned to zero after each workload. Both workloads disposed all
11/9 geometries and materials per cycle, left zero point nodes in the scene,
and returned `renderer.info.memory.geometries` to zero. The byte estimate sums
unique geometry attribute/index backing buffers; it is CPU-side typed-array
storage, not GPU memory. Frame interval p50 was 16.7 ms for both; p95 was
16.8 ms, with maximum intervals of 1266.6 ms for EPT and 1166.7 ms for COPC.

Only correctness and cleanup quantities are deterministic gates: successful
root/child expansion, positive point counts and rendered points, COPC range
use, exact matching geometry/material disposal events, zero remaining scene
nodes/renderer geometries/workers. Timings, frame intervals, request/worker
peaks and counts are comparison-only: scheduling, browser startup, software
rendering and host contention affect them. The large frame-interval and
expansion outliers demonstrate why one host is not a suitable universal
performance threshold.

## Decisions and blockers

Use EPT LAZ as the multilevel workload and COPC root expansion for the
range-backed workload. The COPC fixture has no descendant-bearing root child,
so it cannot currently measure deeper COPC expansion. Keep limits for task 016
explicitly below or equal to measured peak work, choosing the actual cap and
queue policy based on saturation/cancellation tests rather than claiming the
single-host peaks are universal targets. Use the geometry-array byte proxy
and node counts as the task 018 pre-budget comparison; select resident limits
after camera-driven selection in task 017. Defer timing gates and a camera-path
target until broader browser/hardware evidence exists.

## Documentation

Results and the repeatable command are recorded here. No user-facing library
documentation update is needed: this task adds test-only measurement tooling,
does not change public API, usage or runtime behavior.

## Pipeline review

The measurements make task 016 ready to select and verify limits for active
expansion work; COPC range requests are covered, while no child in its fixture
has descendants. Task 017 remains dependent on task 016 and should use an
explicit scripted camera workload once that implementation exists. Task 018
can compare resident node budgets to the recorded CPU geometry proxy, not GPU
memory. No new task, prerequisite change or follow-up is justified. Task 019
remains independently ready; neither follow-up was started here.
