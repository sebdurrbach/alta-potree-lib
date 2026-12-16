import * as THREE from "three";
import { PointCloudSession, type PointCloudNode } from "../../src/index";
import copcDecoderWorkerUrl from "../../dist/workers/CopcDecoderWorker.js?url";
import lazPerfWasmUrl from "../../dist/workers/laz-perf.wasm?url";

declare global {
  interface Window {
    __streamingBaselineWorkerStats: {
      active: number;
      created: number;
      peak: number;
    };
  }
}

interface CycleResult {
  firstRenderedCloudMs: number;
  firstRenderedPoints: number;
  rootExpansionMs: number;
  grandchildExpansionMs: number | null;
  nodeCount: number;
  pointCount: number;
  geometryArrayBytes: number;
  geometryCount: number;
  materialCount: number;
  geometryDisposals: number;
  materialDisposals: number;
  rendererGeometriesAfterDispose: number;
  sceneNodesAfterDispose: number;
  renderedPoints: number;
}

interface BenchmarkResult {
  dataset: string;
  repetitionCount: number;
  cycles: CycleResult[];
  frameIntervalMs: { p50: number; p95: number; max: number };
  webglVendor: string;
  webglRenderer: string;
  userAgent: string;
  workerPeak: number;
  workerCount: number;
  workersAfterRun: number;
}

const parameters = new URLSearchParams(location.search);
const dataset = parameters.get("dataset");
const fixtureOrigin = parameters.get("origin");
if (
  (dataset !== "ept-laz" && dataset !== "copc") ||
  !fixtureOrigin ||
  !new URL(fixtureOrigin).origin
) {
  throw new Error("A supported dataset and fixture origin are required.");
}

const assetUrls = new Map<string, string>([
  ["CopcDecoderWorker.js", copcDecoderWorkerUrl],
  ["laz-perf.wasm", lazPerfWasmUrl],
]);
const sourceUrl =
  dataset === "ept-laz"
    ? new URL("/pointclouds/lion_takanawa_ept_laz/ept.json", fixtureOrigin)
    : new URL("/pointclouds/lion_takanawa.copc.laz", fixtureOrigin);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 4 / 3, 0.1, 100000);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(1);
renderer.setSize(640, 480);
document.body.append(renderer.domElement);

let lastFrameTime: number | undefined;
const frameIntervals: number[] = [];
renderer.setAnimationLoop((time) => {
  if (lastFrameTime !== undefined) frameIntervals.push(time - lastFrameTime);
  lastFrameTime = time;
  renderer.render(scene, camera);
});

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function getOwnedNodes(root: PointCloudNode): PointCloudNode[] {
  const nodes: PointCloudNode[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Points) nodes.push(object as PointCloudNode);
  });
  return nodes;
}

function getGeometryArrayBytes(nodes: readonly PointCloudNode[]): number {
  const buffers = new Set<ArrayBufferLike>();
  for (const node of nodes) {
    for (const attribute of Object.values(node.geometry.attributes)) {
      buffers.add(attribute.array.buffer);
    }
    if (node.geometry.index) buffers.add(node.geometry.index.array.buffer);
  }
  return [...buffers].reduce((total, buffer) => total + buffer.byteLength, 0);
}

function percentile(values: readonly number[], proportion: number): number {
  const ordered = [...values].sort((a, b) => a - b);
  return (
    ordered[
      Math.min(ordered.length - 1, Math.floor(ordered.length * proportion))
    ] ?? 0
  );
}

async function runCycle(): Promise<CycleResult> {
  const startedAt = performance.now();
  const session = new PointCloudSession({
    maxConcurrentNodeLoads: 4,
    maxQueuedNodeLoads: 64,
  });
  const root = await session.loadPointCloud(sourceUrl, {
    assetUrl: ({ kind, url }) => {
      if (kind !== "decoder") return url;
      return assetUrls.get(url.pathname.split("/").pop() ?? "") ?? url;
    },
  });
  scene.add(root);
  const bounds = root.geometry.boundingBox;
  if (!bounds) throw new Error("Loaded root has no geometry bounds.");
  const center = bounds.getCenter(new THREE.Vector3()).add(root.position);
  const extent = bounds.getSize(new THREE.Vector3()).length();
  camera.position.set(center.x, center.y, center.z + Math.max(extent * 1.5, 1));
  camera.lookAt(center);
  await nextFrame();
  renderer.render(scene, camera);
  const firstRenderedCloudMs = performance.now() - startedAt;
  const firstRenderedPoints = renderer.info.render.points;
  const rootChildren = await root.loadChildren();
  if (rootChildren.length === 0)
    throw new Error("Root has no loaded children.");
  await nextFrame();
  const rootExpansionMs = performance.now() - startedAt - firstRenderedCloudMs;

  let grandchildExpansionMs: number | null = null;
  if (dataset === "ept-laz") {
    const branch = rootChildren.find((node) => node.hasChildren);
    if (!branch) throw new Error("EPT root children have no descendants.");
    const grandchildStartedAt = performance.now();
    const grandchildren = await branch.loadChildren();
    if (grandchildren.length === 0) {
      throw new Error("Selected EPT child has no loaded descendants.");
    }
    await nextFrame();
    grandchildExpansionMs = performance.now() - grandchildStartedAt;
  }

  const nodes = getOwnedNodes(root);
  const geometries = new Set(nodes.map((node) => node.geometry));
  const materials = new Set(
    nodes.flatMap((node) =>
      Array.isArray(node.material) ? node.material : [node.material],
    ),
  );
  let geometryDisposals = 0;
  let materialDisposals = 0;
  for (const geometry of geometries) {
    geometry.addEventListener("dispose", () => geometryDisposals++);
  }
  for (const material of materials) {
    material.addEventListener("dispose", () => materialDisposals++);
  }
  const pointCount = nodes.reduce((total, node) => total + node.pointCount, 0);
  const geometryArrayBytes = getGeometryArrayBytes(nodes);
  const renderedPoints = renderer.info.render.points;

  session.dispose();
  scene.remove(root);
  await nextFrame();

  return {
    firstRenderedCloudMs,
    firstRenderedPoints,
    rootExpansionMs,
    grandchildExpansionMs,
    nodeCount: nodes.length,
    pointCount,
    geometryArrayBytes,
    geometryCount: geometries.size,
    materialCount: materials.size,
    geometryDisposals,
    materialDisposals,
    rendererGeometriesAfterDispose: renderer.info.memory.geometries,
    sceneNodesAfterDispose: scene.children.filter(
      (object) => object instanceof THREE.Points,
    ).length,
    renderedPoints,
  };
}

try {
  const cycles: CycleResult[] = [];
  for (let repetition = 0; repetition < 3; repetition++) {
    cycles.push(await runCycle());
  }
  const workerStats = window.__streamingBaselineWorkerStats;
  const gl = renderer.getContext();
  const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const result: BenchmarkResult = {
    dataset,
    repetitionCount: cycles.length,
    cycles,
    frameIntervalMs: {
      p50: percentile(frameIntervals, 0.5),
      p95: percentile(frameIntervals, 0.95),
      max: Math.max(...frameIntervals, 0),
    },
    webglVendor: String(
      gl.getParameter(debugInfo?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
    ),
    webglRenderer: String(
      gl.getParameter(debugInfo?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    ),
    userAgent: navigator.userAgent,
    workerPeak: workerStats.peak,
    workerCount: workerStats.created,
    workersAfterRun: workerStats.active,
  };
  renderer.setAnimationLoop(null);
  renderer.dispose();
  renderer.domElement.remove();
  document.body.textContent = JSON.stringify(result);
} catch (error) {
  renderer.setAnimationLoop(null);
  renderer.dispose();
  renderer.domElement.remove();
  document.body.textContent = JSON.stringify({
    error: error instanceof Error ? error.stack : String(error),
  });
}
