import * as THREE from "three";
import * as library from "../src/index";
import "./style.css";

function getElement(selector: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Demo page is missing ${selector}.`);
  return element;
}

const libraryStatus = getElement("#library-status");
const renderStatus = getElement("#render-status");
const container = getElement("#scene");

libraryStatus.textContent = `Library source loaded (${Object.keys(library).length} exports). The scaffold does not yet load point clouds.`;

function showError(error: unknown): void {
  renderStatus.textContent = `Scene error: ${error instanceof Error ? error.message : String(error)}`;
  renderStatus.dataset.state = "error";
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
import.meta.hot?.dispose(() => {
  window.removeEventListener("error", onError);
  window.removeEventListener("unhandledrejection", onRejection);
});

try {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101827);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 8);

  const coordinates: number[] = [];
  for (let i = 0; i < 1200; i++) {
    const angle = i * 0.16;
    const radius = 0.4 + (i / 1200) * 2.4;
    coordinates.push(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      Math.sin(i * 0.09) * 0.4,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(coordinates, 3),
  );
  const material = new THREE.PointsMaterial({ color: 0x5dd8f5, size: 0.035 });
  const points = new THREE.Points(geometry, material);
  scene.add(points);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(renderer.domElement);

  function resize(): void {
    const width = container.clientWidth;
    const height = container.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  window.addEventListener("resize", resize);
  resize();
  renderer.setAnimationLoop(() => {
    points.rotation.z += 0.002;
    renderer.render(scene, camera);
    if (!renderStatus.dataset.state) {
      renderStatus.dataset.state = "ready";
      renderStatus.textContent = "Scene: rendering synthetic points";
    }
  });

  function dispose(): void {
    window.removeEventListener("resize", resize);
    renderer.setAnimationLoop(null);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  window.addEventListener("pagehide", dispose, { once: true });
  import.meta.hot?.dispose(() => {
    window.removeEventListener("pagehide", dispose);
    dispose();
  });
} catch (error) {
  showError(error);
}
