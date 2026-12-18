import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { PointCloudLodController } from "../dist/index.js";

function makeNode({
  name,
  pointCount = 100,
  hasChildren = false,
  format = "poc",
  bounds = new THREE.Box3(
    new THREE.Vector3(-1, -1, -1),
    new THREE.Vector3(1, 1, 1),
  ),
  children = [],
}) {
  const geometry = new THREE.BufferGeometry();
  geometry.boundingBox = bounds;
  geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  const material = new THREE.PointsMaterial();
  const node = new THREE.Points(geometry, material);
  node.name = name;
  Object.defineProperties(node, {
    pointCount: { value: pointCount },
    level: { value: 0 },
    hasChildren: { value: hasChildren },
    format: { value: format },
  });
  node.loadChildren = async () => {
    node.add(...children);
    return children;
  };
  return node;
}

function makeCamera(distance) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(0, 0, distance);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

function update(controller, camera, roots) {
  return controller.update({
    camera,
    roots,
    viewport: { width: 100, height: 100 },
  });
}

test("keeps a visible parent as fallback while children load, then refines", async () => {
  const childA = makeNode({
    name: "child-a",
    pointCount: 60,
    format: "ept",
    bounds: new THREE.Box3(
      new THREE.Vector3(-0.25, -0.25, -0.25),
      new THREE.Vector3(0.25, 0.25, 0.25),
    ),
  });
  const childB = makeNode({
    name: "child-b",
    pointCount: 60,
    format: "ept",
    bounds: new THREE.Box3(
      new THREE.Vector3(-0.25, -0.25, -0.25),
      new THREE.Vector3(0.25, 0.25, 0.25),
    ),
  });
  childA.position.x = -0.5;
  childB.position.x = 0.5;
  let resolveChildren;
  const root = makeNode({ name: "root", hasChildren: true, format: "ept" });
  root.loadChildren = () =>
    new Promise((resolve) => {
      resolveChildren = () => {
        root.add(childA, childB);
        resolve([childA, childB]);
      };
    });

  const controller = new PointCloudLodController({
    maxProjectedNodeSize: 1,
  });
  const camera = makeCamera(10);
  const before = update(controller, camera, [root]);
  assert.deepEqual(before.visibleNodes, [root]);
  assert.deepEqual(before.refinementCandidates, [root]);
  assert.equal(root.material.visible, true);

  const pending = root.loadChildren();
  const whileLoading = update(controller, camera, [root]);
  assert.deepEqual(whileLoading.visibleNodes, [root]);
  assert.equal(root.material.visible, true);

  resolveChildren();
  await pending;
  const refined = update(controller, camera, [root]);
  assert.deepEqual(refined.visibleNodes, [root, childA, childB]);
  assert.equal(refined.visiblePointCount, 220);
  assert.equal(root.material.visible, true);
  assert.equal(root.visible, true);
  assert.equal(childA.material.visible, true);

  controller.dispose();
  assert.equal(root.material.visible, true);
  assert.equal(childA.material.visible, true);
});

test("prioritizes visible refinements under the point budget", () => {
  const nearChildren = [
    makeNode({ name: "near-child-a", pointCount: 100 }),
    makeNode({ name: "near-child-b", pointCount: 100 }),
  ];
  const farChildren = [
    makeNode({ name: "far-child-a", pointCount: 100 }),
    makeNode({ name: "far-child-b", pointCount: 100 }),
  ];
  const near = makeNode({
    name: "near",
    pointCount: 100,
    hasChildren: true,
    bounds: new THREE.Box3(
      new THREE.Vector3(-0.5, -0.5, -0.5),
      new THREE.Vector3(0.5, 0.5, 0.5),
    ),
    children: nearChildren,
  });
  const far = makeNode({
    name: "far",
    pointCount: 100,
    hasChildren: true,
    bounds: new THREE.Box3(
      new THREE.Vector3(-0.5, -0.5, -0.5),
      new THREE.Vector3(0.5, 0.5, 0.5),
    ),
    children: farChildren,
  });
  far.position.z = -10;
  near.add(...nearChildren);
  far.add(...farChildren);

  const controller = new PointCloudLodController({
    pointBudget: 350,
    maxProjectedNodeSize: 1,
  });
  const result = update(controller, makeCamera(10), [far, near]);

  assert.deepEqual(result.visibleNodes, [far, ...nearChildren]);
  assert.equal(result.visiblePointCount, 300);
  assert.equal(result.exceedsPointBudget, false);
  assert.equal(far.material.visible, true);
  assert.equal(near.material.visible, false);
  controller.dispose();
});

test("camera movement changes refinement demand and failed loads retain fallback", async () => {
  const root = makeNode({ name: "root", hasChildren: true });
  const controller = new PointCloudLodController({
    maxProjectedNodeSize: 10,
  });

  const distant = update(controller, makeCamera(100), [root]);
  assert.deepEqual(distant.refinementCandidates, []);

  const close = update(controller, makeCamera(10), [root]);
  assert.deepEqual(close.refinementCandidates, [root]);
  root.loadChildren = async () => {
    throw new Error("test load failure");
  };
  await assert.rejects(root.loadChildren(), /test load failure/);

  const afterFailure = update(controller, makeCamera(10), [root]);
  assert.deepEqual(afterFailure.visibleNodes, [root]);
  assert.deepEqual(afterFailure.refinementCandidates, [root]);
  assert.equal(root.material.visible, true);
  controller.dispose();
});

test("counts mandatory roots even when they exceed the visible-point budget", () => {
  const root = makeNode({ name: "root", pointCount: 100 });
  const controller = new PointCloudLodController({
    pointBudget: 10,
  });

  const result = update(controller, makeCamera(10), [root]);
  assert.deepEqual(result.visibleNodes, [root]);
  assert.equal(result.visiblePointCount, 100);
  assert.equal(result.exceedsPointBudget, true);
  assert.equal(root.material.visible, true);
  controller.dispose();
});

test("does not request loaded children that are outside the frustum", async () => {
  const offscreenChild = makeNode({
    name: "offscreen-child",
    pointCount: 40,
  });
  offscreenChild.position.x = 100;
  const root = makeNode({
    name: "root",
    hasChildren: true,
    children: [offscreenChild],
  });
  root.add(offscreenChild);
  const controller = new PointCloudLodController({
    maxProjectedNodeSize: 1,
  });

  const result = update(controller, makeCamera(10), [root]);
  assert.deepEqual(result.visibleNodes, [root]);
  assert.deepEqual(result.refinementCandidates, []);
  controller.dispose();
});
