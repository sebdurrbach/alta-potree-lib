/* global Copc, self */
const pendingRanges = new Map();
let nextRangeRequestId = 0;

function toPointResult(view, pointCount, origin, extents) {
  const pointGetters = ["X", "Y", "Z"].map((name) => view.getter(name));
  const colorNames = ["Red", "Green", "Blue"];
  const hasColor = colorNames.every((name) => view.dimensions[name]);
  const colorGetters = hasColor
    ? colorNames.map((name) => view.getter(name))
    : undefined;
  const positions = new Float32Array(pointCount * 3);
  const colors = hasColor ? new Uint8Array(pointCount * 4) : undefined;
  const getIntensity = view.dimensions.Intensity
    ? view.getter("Intensity")
    : undefined;
  const intensity = getIntensity ? new Float32Array(pointCount) : undefined;
  const getClassification = view.dimensions.Classification
    ? view.getter("Classification")
    : undefined;
  const classification = getClassification
    ? new Uint8Array(pointCount)
    : undefined;

  for (let point = 0; point < pointCount; point++) {
    for (let axis = 0; axis < 3; axis++) {
      positions[point * 3 + axis] = pointGetters[axis](point) - origin[axis];
    }
    if (colors) {
      for (let channel = 0; channel < 3; channel++) {
        const value = colorGetters[channel](point);
        colors[point * 4 + channel] = value > 255 ? value / 256 : value;
      }
      colors[point * 4 + 3] = 255;
    }
    if (intensity && getIntensity) intensity[point] = getIntensity(point);
    if (getClassification) classification[point] = getClassification(point);
  }

  return {
    pointCount,
    positions: positions.buffer,
    colors: colors?.buffer,
    intensity: getIntensity ? intensity.buffer : undefined,
    classification: getClassification ? classification.buffer : undefined,
    origin,
    extents,
  };
}

async function decodeEpt(buffer, mins, extents, lazPerf) {
  const { Las } = Copc;
  const compressed = new Uint8Array(buffer);
  const header = Las.Header.parse(compressed);
  const get = async (begin, end) => compressed.slice(begin, end);
  const vlrs = await Las.Vlr.walk(get, header);
  const extraBytesVlr = Las.Vlr.find(vlrs, "LASF_Spec", 4);
  const extraBytes = extraBytesVlr
    ? Las.ExtraBytes.parse(await Las.Vlr.fetch(get, extraBytesVlr))
    : [];
  const uncompressed = await Las.PointData.decompressFile(compressed, lazPerf);
  const view = Las.View.create(uncompressed, header, extraBytes);
  return toPointResult(view, view.pointCount, mins, extents);
}

function requestRange(begin, end) {
  const id = nextRangeRequestId++;
  return new Promise((resolve, reject) => {
    pendingRanges.set(id, { resolve, reject });
    self.postMessage({ type: "range-request", id, start: begin, end });
  });
}

function nodeBounds(cube, key) {
  const [depth, x, y, z] = key.split("-").map(Number);
  const divisions = 2 ** depth;
  const origin = [
    cube[0] + ((cube[3] - cube[0]) * x) / divisions,
    cube[1] + ((cube[4] - cube[1]) * y) / divisions,
    cube[2] + ((cube[5] - cube[2]) * z) / divisions,
  ];
  const extents = [
    (cube[3] - cube[0]) / divisions,
    (cube[4] - cube[1]) / divisions,
    (cube[5] - cube[2]) / divisions,
  ];
  return { origin, extents };
}

function isDirectChild(parentKey, childKey) {
  const [parentDepth, parentX, parentY, parentZ] = parentKey
    .split("-")
    .map(Number);
  const [childDepth, childX, childY, childZ] = childKey.split("-").map(Number);
  return (
    childDepth === parentDepth + 1 &&
    Math.floor(childX / 2) === parentX &&
    Math.floor(childY / 2) === parentY &&
    Math.floor(childZ / 2) === parentZ
  );
}

async function decodeCopc(getter, lazPerf, nodeKey, hierarchyPage) {
  const copc = await Copc.Copc.create(getter);
  const hierarchy = await Copc.Copc.loadHierarchyPage(
    getter,
    hierarchyPage ?? copc.info.rootHierarchyPage,
  );
  const node = hierarchy.nodes[nodeKey];
  if (!node && !hierarchy.pages[nodeKey]) {
    throw new Error(`COPC hierarchy does not contain node ${nodeKey}.`);
  }
  const { origin, extents } = nodeBounds(copc.info.cube, nodeKey);
  const pointCount = node?.pointCount ?? 0;
  if (nodeKey === "0-0-0-0" && pointCount <= 0) {
    throw new Error("COPC root hierarchy does not contain point data.");
  }
  let result;
  if (pointCount > 0) {
    const view = await Copc.Copc.loadPointDataView(getter, copc, node, {
      lazPerf,
    });
    if (view.pointCount !== pointCount) {
      throw new Error(
        `COPC hierarchy declares ${pointCount} points for node ${nodeKey} but node data contains ${view.pointCount}.`,
      );
    }
    result = toPointResult(view, view.pointCount, origin, extents);
  } else {
    result = {
      pointCount: 0,
      positions: new Float32Array(0).buffer,
      origin,
      extents,
    };
  }
  result.children = Object.keys({
    ...hierarchy.nodes,
    ...hierarchy.pages,
  })
    .filter((key) => isDirectChild(nodeKey, key))
    .map((key) => ({
      key,
      pointCount: hierarchy.nodes[key]?.pointCount ?? 0,
      page:
        hierarchy.pages[key] ?? hierarchyPage ?? copc.info.rootHierarchyPage,
    }));
  return result;
}

self.onmessage = async (event) => {
  const message = event.data;
  if (message?.type === "range-response" || message?.type === "range-error") {
    const pending = pendingRanges.get(message.id);
    if (!pending) return;
    pendingRanges.delete(message.id);
    if (message.type === "range-error") {
      pending.reject(new Error(message.error));
    } else if (message.buffer instanceof ArrayBuffer) {
      pending.resolve(new Uint8Array(message.buffer));
    } else {
      pending.reject(new Error("COPC range response contained invalid data."));
    }
    return;
  }

  try {
    const {
      buffer,
      format,
      mins,
      extents,
      wasmUrl,
      nodeKey = "0-0-0-0",
      hierarchyPage,
    } = message;
    const lazPerf = await Copc.Las.PointData.createLazPerf({
      locateFile: () => wasmUrl,
    });
    const result =
      format === "copc"
        ? await decodeCopc(requestRange, lazPerf, nodeKey, hierarchyPage)
        : await decodeEpt(buffer, mins, extents, lazPerf);
    self.postMessage(
      { ok: true, result },
      [
        result.positions,
        result.colors,
        result.intensity,
        result.classification,
      ].filter(Boolean),
    );
  } catch (error) {
    for (const pending of pendingRanges.values()) {
      pending.reject(error);
    }
    pendingRanges.clear();
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
