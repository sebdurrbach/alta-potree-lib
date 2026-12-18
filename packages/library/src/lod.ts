import * as THREE from "three";
import type { PointCloudNode } from "./index.js";

export interface PointCloudLodOptions {
  pointBudget?: number;
  maxProjectedNodeSize?: number;
}

export interface PointCloudLodUpdateOptions {
  camera: THREE.Camera;
  viewport: {
    width: number;
    height: number;
  };
  roots: readonly PointCloudNode[];
}

export interface PointCloudLodUpdate {
  readonly visibleNodes: readonly PointCloudNode[];
  readonly refinementCandidates: readonly PointCloudNode[];
  readonly visiblePointCount: number;
  readonly pointBudget: number;
  readonly exceedsPointBudget: boolean;
}

interface NodeDetails {
  readonly projectedSize: number;
  readonly inFrustum: boolean;
  readonly children: readonly PointCloudNode[];
}

interface RefinementCandidate {
  readonly node: PointCloudNode;
  readonly projectedSize: number;
  readonly order: number;
}

function pointCloudChildren(node: PointCloudNode): PointCloudNode[] {
  return node.children.filter(
    (child): child is PointCloudNode =>
      child instanceof THREE.Points &&
      "pointCount" in child &&
      "hasChildren" in child &&
      "loadChildren" in child &&
      typeof child.loadChildren === "function",
  );
}

function materialsOf(node: PointCloudNode): THREE.Material[] {
  return Array.isArray(node.material) ? node.material : [node.material];
}

function countPoints(nodes: readonly PointCloudNode[]): bigint {
  let total = 0n;
  for (const node of nodes) {
    if (!Number.isSafeInteger(node.pointCount) || node.pointCount < 0) {
      throw new RangeError(
        `Point-cloud node ${node.name} has an invalid point count.`,
      );
    }
    total += BigInt(node.pointCount);
  }
  return total;
}

function pointCountAsNumber(pointCount: bigint): number {
  return pointCount > BigInt(Number.MAX_SAFE_INTEGER)
    ? Number.MAX_SAFE_INTEGER
    : Number(pointCount);
}

function compareRefinementCandidates(
  left: RefinementCandidate,
  right: RefinementCandidate,
): number {
  if (left.projectedSize !== right.projectedSize) {
    return right.projectedSize > left.projectedSize ? 1 : -1;
  }
  return (
    left.node.name.localeCompare(right.node.name) || left.order - right.order
  );
}

function enqueueCandidate(
  queue: RefinementCandidate[],
  candidate: RefinementCandidate,
): void {
  queue.push(candidate);
  let index = queue.length - 1;
  while (index > 0) {
    const parentIndex = Math.floor((index - 1) / 2);
    if (compareRefinementCandidates(queue[parentIndex], candidate) <= 0) {
      break;
    }
    queue[index] = queue[parentIndex];
    index = parentIndex;
  }
  queue[index] = candidate;
}

function dequeueCandidate(
  queue: RefinementCandidate[],
): RefinementCandidate | undefined {
  const first = queue[0];
  const last = queue.pop();
  if (!first || !last || queue.length === 0) return first;

  let index = 0;
  while (true) {
    const leftIndex = index * 2 + 1;
    const rightIndex = leftIndex + 1;
    if (leftIndex >= queue.length) break;
    const childIndex =
      rightIndex < queue.length &&
      compareRefinementCandidates(queue[rightIndex], queue[leftIndex]) < 0
        ? rightIndex
        : leftIndex;
    if (compareRefinementCandidates(last, queue[childIndex]) <= 0) break;
    queue[index] = queue[childIndex];
    index = childIndex;
  }
  queue[index] = last;
  return first;
}

export class PointCloudLodController {
  readonly pointBudget: number;
  readonly maxProjectedNodeSize: number;
  readonly #originalMaterialVisibility = new Map<THREE.Material, boolean>();
  #disposed = false;

  constructor(options: PointCloudLodOptions = {}) {
    const pointBudget = options.pointBudget ?? 1_000_000;
    const maxProjectedNodeSize = options.maxProjectedNodeSize ?? 128;
    if (!Number.isSafeInteger(pointBudget) || pointBudget < 0) {
      throw new RangeError("pointBudget must be a non-negative safe integer.");
    }
    if (!Number.isFinite(maxProjectedNodeSize) || maxProjectedNodeSize <= 0) {
      throw new RangeError("maxProjectedNodeSize must be a positive number.");
    }
    this.pointBudget = pointBudget;
    this.maxProjectedNodeSize = maxProjectedNodeSize;
  }

  update(options: PointCloudLodUpdateOptions): PointCloudLodUpdate {
    if (this.#disposed) {
      throw new Error("Point-cloud LOD controller has been disposed.");
    }
    const { camera, roots, viewport } = options;
    const rootNodes = [...new Set(roots)];
    if (
      !Number.isFinite(viewport.width) ||
      viewport.width <= 0 ||
      !Number.isFinite(viewport.height) ||
      viewport.height <= 0
    ) {
      throw new RangeError("Viewport width and height must be positive.");
    }
    if (
      !(camera instanceof THREE.PerspectiveCamera) &&
      !(camera instanceof THREE.OrthographicCamera)
    ) {
      throw new TypeError(
        "Point-cloud LOD requires a PerspectiveCamera or OrthographicCamera.",
      );
    }

    camera.updateWorldMatrix(true, false);
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const viewProjection = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    const frustum = new THREE.Frustum().setFromProjectionMatrix(viewProjection);
    const viewSizeScale =
      (viewport.height * Math.abs(camera.projectionMatrix.elements[5])) / 2;
    const cameraSpaceCenter = new THREE.Vector3();

    const details = new Map<PointCloudNode, NodeDetails>();
    const currentMaterials = new Set<THREE.Material>();
    const visit = (node: PointCloudNode): void => {
      let localBounds = node.geometry.boundingBox;
      if (!localBounds) {
        node.geometry.computeBoundingBox();
        localBounds = node.geometry.boundingBox;
      }
      if (!localBounds) {
        throw new Error(
          `Point-cloud node ${node.name} has no geometry bounds.`,
        );
      }
      const bounds = localBounds.clone().applyMatrix4(node.matrixWorld);
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      let projectedSize: number;
      if (camera instanceof THREE.PerspectiveCamera) {
        cameraSpaceCenter
          .copy(sphere.center)
          .applyMatrix4(camera.matrixWorldInverse);
        const depth = -cameraSpaceCenter.z;
        const nearestDepth = Math.max(camera.near, depth - sphere.radius);
        projectedSize = (2 * sphere.radius * viewSizeScale) / nearestDepth;
      } else {
        projectedSize = 2 * sphere.radius * viewSizeScale;
      }
      const children = pointCloudChildren(node);
      details.set(node, {
        projectedSize,
        inFrustum: frustum.intersectsBox(bounds),
        children,
      });
      for (const material of materialsOf(node)) {
        currentMaterials.add(material);
        if (!this.#originalMaterialVisibility.has(material)) {
          this.#originalMaterialVisibility.set(material, material.visible);
        }
      }
      for (const child of children) visit(child);
    };

    for (const root of rootNodes) {
      root.updateWorldMatrix(true, true);
      visit(root);
    }

    for (const [material, originalVisibility] of this
      .#originalMaterialVisibility) {
      if (!currentMaterials.has(material)) {
        material.visible = originalVisibility;
        this.#originalMaterialVisibility.delete(material);
      }
    }

    const selected = new Set(
      rootNodes.filter((node) => details.get(node)?.inFrustum),
    );
    let visiblePointCount = countPoints([...selected]);
    let candidateOrder = 0;
    const candidates: RefinementCandidate[] = [];
    for (const node of selected) {
      enqueueCandidate(candidates, {
        node,
        projectedSize: details.get(node)?.projectedSize ?? 0,
        order: candidateOrder++,
      });
    }
    const refinementCandidates: PointCloudNode[] = [];

    while (candidates.length > 0) {
      const candidate = dequeueCandidate(candidates);
      if (!candidate) break;
      if (candidate.projectedSize <= this.maxProjectedNodeSize) continue;
      if (!selected.has(candidate.node)) continue;

      const nodeDetails = details.get(candidate.node);
      if (!nodeDetails) continue;
      const visibleChildren = nodeDetails.children.filter(
        (child) => details.get(child)?.inFrustum,
      );
      if (visibleChildren.length === 0) {
        if (nodeDetails.children.length === 0 && candidate.node.hasChildren) {
          refinementCandidates.push(candidate.node);
        }
        continue;
      }

      const additive = candidate.node.format === "ept";
      const nextPointCount = additive
        ? visiblePointCount + countPoints(visibleChildren)
        : visiblePointCount -
          BigInt(candidate.node.pointCount) +
          countPoints(visibleChildren);
      if (nextPointCount > BigInt(this.pointBudget)) continue;

      if (!additive) selected.delete(candidate.node);
      for (const child of visibleChildren) selected.add(child);
      visiblePointCount = nextPointCount;
      for (const child of visibleChildren) {
        const childDetails = details.get(child);
        if (childDetails) {
          enqueueCandidate(candidates, {
            node: child,
            projectedSize: childDetails.projectedSize,
            order: candidateOrder++,
          });
        }
      }
    }

    const selectedMaterials = new Set(
      [...selected].flatMap((node) => materialsOf(node)),
    );
    for (const [material, originalVisibility] of this
      .#originalMaterialVisibility) {
      material.visible = originalVisibility && selectedMaterials.has(material);
    }

    return {
      visibleNodes: [...selected],
      refinementCandidates,
      visiblePointCount: pointCountAsNumber(visiblePointCount),
      pointBudget: this.pointBudget,
      exceedsPointBudget: visiblePointCount > BigInt(this.pointBudget),
    };
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const [material, visible] of this.#originalMaterialVisibility) {
      material.visible = visible;
    }
    this.#originalMaterialVisibility.clear();
  }
}
