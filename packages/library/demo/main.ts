import * as THREE from "three";
import * as library from "../src/index";
import {
  PointCloudLodController,
  PointCloudSession,
  type PointCloudNode,
} from "../src/index";
import eptDecoderWorkerUrl from "../dist/workers/CopcDecoderWorker.js?url";
import lazPerfWasmUrl from "../dist/workers/laz-perf.wasm?url";
import "./style.css";

function getElement(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Demo page is missing ${selector}.`);
  return element;
}

const libraryStatus = getElement("#library-status");
const renderStatus = getElement("#render-status");
const lodStatus = getElement("#lod-status");
const container = getElement("#scene");
const expandButton = getElement("#expand-button") as HTMLButtonElement;
const zoomButton = getElement("#zoom-button") as HTMLButtonElement;

libraryStatus.textContent = `Library source loaded (${Object.keys(library).length} exports).`;

function showError(error: unknown): void {
  renderStatus.textContent = `Scene error: ${error instanceof Error ? error.message : String(error)}`;
  renderStatus.dataset.state = "error";
  expandButton.disabled = true;
  zoomButton.disabled = true;
  console.error(error);
}

function onError(event: ErrorEvent): void {
  showError(event.error ?? event.message);
}
function onRejection(event: PromiseRejectionEvent): void {
  showError(event.reason);
}
window.addEventListener("error", onError);
window.addEventListener("unhandledrejection", onRejection);

try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101827);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(renderer.domElement);
  const controller = new AbortController();
  const session = new PointCloudSession({
    maxConcurrentLoads: 4,
    maxConcurrentNodeLoads: 4,
    maxQueuedNodeLoads: 64,
  });
  const lodController = new PointCloudLodController({
    pointBudget: 1_000_000,
    maxProjectedNodeSize: 128,
  });
  const decoderAssets = new Map<string, string>([
    ["CopcDecoderWorker.js", eptDecoderWorkerUrl],
    ["laz-perf.wasm", lazPerfWasmUrl],
  ]);
  const activeRefinements = new Set<PointCloudNode>();
  const failedRefinements = new Set<PointCloudNode>();
  let cloud: PointCloudNode | undefined;
  let disposed = false;
  const viewTarget = new THREE.Vector3();

  function resize(): void {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  async function expandRoot(): Promise<void> {
    if (!cloud || disposed) return;
    expandButton.disabled = true;
    renderStatus.textContent = "Loading direct child nodes...";
    try {
      const children = await cloud.loadChildren();
      if (disposed) return;
      for (const child of children) {
        if (child.material instanceof THREE.PointsMaterial) {
          child.material.size = 0.1;
        }
      }
      renderStatus.dataset.state = "ready";
      renderStatus.textContent = `Expanded root: ${children.length} child nodes, ${children.reduce((count, child) => count + child.pointCount, 0)} points.`;
    } catch (error) {
      if (!disposed) showError(error);
    } finally {
      if (!disposed) expandButton.disabled = true;
    }
  }

  function updateLod(): void {
    if (!cloud || disposed) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const update = lodController.update({
      camera,
      viewport: { width, height },
      roots: [cloud],
    });
    lodStatus.textContent =
      `Visible nodes: ${update.visibleNodes.length}; points: ${update.visiblePointCount}; ` +
      `budget: ${update.pointBudget}${update.exceedsPointBudget ? " (root fallback over budget)" : ""}.`;
    lodStatus.dataset.visibleNodes = String(update.visibleNodes.length);
    lodStatus.dataset.visiblePoints = String(update.visiblePointCount);

    for (const candidate of update.refinementCandidates) {
      if (activeRefinements.size >= 4) break;
      if (
        activeRefinements.has(candidate) ||
        failedRefinements.has(candidate)
      ) {
        continue;
      }
      activeRefinements.add(candidate);
      void candidate
        .loadChildren()
        .then(() => {
          if (!disposed) {
            if (candidate === cloud) expandButton.disabled = true;
            updateLod();
          }
        })
        .catch((error: unknown) => {
          failedRefinements.add(candidate);
          if (!disposed) showError(error);
        })
        .finally(() => activeRefinements.delete(candidate));
    }
  }

  function zoomToRefine(): void {
    const offset = camera.position.clone().sub(viewTarget);
    camera.position.copy(viewTarget).addScaledVector(offset, 0.1);
    camera.lookAt(viewTarget);
    camera.updateMatrixWorld(true);
    updateLod();
  }

  const onExpand = (): void => {
    void expandRoot();
  };
  const onZoom = (): void => zoomToRefine();
  expandButton.addEventListener("click", onExpand);
  zoomButton.addEventListener("click", onZoom);
  window.addEventListener("resize", resize);
  resize();
  renderer.setAnimationLoop(() => {
    updateLod();
    renderer.render(scene, camera);
  });

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    controller.abort();
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    window.removeEventListener("resize", resize);
    expandButton.removeEventListener("click", onExpand);
    zoomButton.removeEventListener("click", onZoom);
    expandButton.disabled = true;
    zoomButton.disabled = true;
    renderer.setAnimationLoop(null);
    if (cloud) {
      scene.remove(cloud);
      cloud = undefined;
    }
    lodController.dispose();
    session.dispose();
    renderer.dispose();
    renderer.domElement.remove();
    renderStatus.textContent = "Scene disposed.";
    renderStatus.dataset.state = "disposed";
  }

  window.addEventListener("pagehide", dispose, { once: true });
  import.meta.hot?.dispose(() => {
    window.removeEventListener("pagehide", dispose);
    dispose();
  });

  renderStatus.textContent = "Loading Takanawa EPT LAZ root...";
  void session
    .loadPointCloud("/ept.json", {
      signal: controller.signal,
      assetUrl: ({ kind, url }) => {
        if (kind === "decoder") {
          return decoderAssets.get(url.pathname.split("/").pop() ?? "") ?? url;
        }
        return url;
      },
    })
    .then((loadedCloud) => {
      if (disposed) {
        loadedCloud.dispose();
        return;
      }
      cloud = loadedCloud;
      scene.add(loadedCloud);
      if (loadedCloud.material instanceof THREE.PointsMaterial) {
        loadedCloud.material.size = 0.1;
      }
      const bounds = loadedCloud.geometry.boundingBox;
      if (!bounds) throw new Error("Loaded root has no geometry bounds.");
      const center = bounds
        .getCenter(new THREE.Vector3())
        .add(loadedCloud.position);
      viewTarget.copy(center);
      const size = bounds.getSize(new THREE.Vector3());
      const maxExtent = Math.max(size.x / camera.aspect, size.y, size.z, 0.1);
      const distance =
        (maxExtent / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))) *
        1.3;
      camera.far = Math.max(camera.far, distance * 32);
      camera.updateProjectionMatrix();
      camera.position.copy(center).add(new THREE.Vector3(0, 0, distance * 16));
      camera.lookAt(center);
      expandButton.disabled = !loadedCloud.hasChildren;
      zoomButton.disabled = false;
      renderStatus.dataset.state = "ready";
      renderStatus.textContent = `Root loaded: ${loadedCloud.pointCount} points.`;
    })
    .catch((error: unknown) => {
      if (!disposed) showError(error);
    });
} catch (error) {
  showError(error);
}
