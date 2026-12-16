import * as THREE from "three";
import * as library from "../src/index";
import { loadPointCloud, type PointCloudNode } from "../src/index";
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
const container = getElement("#scene");
const expandButton = getElement("#expand-button") as HTMLButtonElement;

libraryStatus.textContent = `Library source loaded (${Object.keys(library).length} exports).`;

function showError(error: unknown): void {
  renderStatus.textContent = `Scene error: ${error instanceof Error ? error.message : String(error)}`;
  renderStatus.dataset.state = "error";
  expandButton.disabled = true;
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
  const decoderAssets = new Map<string, string>([
    ["CopcDecoderWorker.js", eptDecoderWorkerUrl],
    ["laz-perf.wasm", lazPerfWasmUrl],
  ]);
  let cloud: PointCloudNode | undefined;
  let disposed = false;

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

  const onExpand = (): void => {
    void expandRoot();
  };
  expandButton.addEventListener("click", onExpand);
  window.addEventListener("resize", resize);
  resize();
  renderer.setAnimationLoop(() => {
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
    expandButton.disabled = true;
    renderer.setAnimationLoop(null);
    if (cloud) {
      scene.remove(cloud);
      cloud.dispose();
      cloud = undefined;
    }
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
  void loadPointCloud("/ept.json", {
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
      const size = bounds.getSize(new THREE.Vector3());
      const maxExtent = Math.max(size.x / camera.aspect, size.y, size.z, 0.1);
      const distance =
        (maxExtent / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))) *
        1.3;
      camera.position.set(center.x, center.y, center.z + distance);
      camera.lookAt(center);
      expandButton.disabled = !loadedCloud.hasChildren;
      renderStatus.dataset.state = "ready";
      renderStatus.textContent = `Root loaded: ${loadedCloud.pointCount} points.`;
    })
    .catch((error: unknown) => {
      if (!disposed) showError(error);
    });
} catch (error) {
  showError(error);
}
