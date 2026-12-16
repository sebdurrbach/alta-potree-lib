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

async function decodeCopc(getter, lazPerf) {
  const copc = await Copc.Copc.create(getter);
  const rootKey = "0-0-0-0";
  const hierarchy = await Copc.Copc.loadHierarchyPage(
    getter,
    copc.info.rootHierarchyPage,
  );
  const root = hierarchy.nodes[rootKey];
  if (!root || root.pointCount <= 0) {
    throw new Error("COPC root hierarchy does not contain point data.");
  }
  const view = await Copc.Copc.loadPointDataView(getter, copc, root, {
    lazPerf,
  });
  if (view.pointCount !== root.pointCount) {
    throw new Error(
      `COPC root hierarchy declares ${root.pointCount} points but node data contains ${view.pointCount}.`,
    );
  }
  const origin = copc.info.cube.slice(0, 3);
  return toPointResult(view, view.pointCount, origin, [
    copc.info.cube[3] - origin[0],
    copc.info.cube[4] - origin[1],
    copc.info.cube[5] - origin[2],
  ]);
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
    const { buffer, format, mins, extents, wasmUrl } = message;
    const lazPerf = await Copc.Las.PointData.createLazPerf({
      locateFile: () => wasmUrl,
    });
    const result =
      format === "copc"
        ? await decodeCopc(requestRange, lazPerf)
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
