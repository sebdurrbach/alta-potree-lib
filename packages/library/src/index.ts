import * as THREE from "three";

export type PointCloudAssetKind = "hierarchy" | "points" | "decoder";

export interface PointCloudAsset {
  kind: PointCloudAssetKind;
  url: URL;
}

export interface PointCloudLoadOptions {
  signal?: AbortSignal;
  assetUrl?: (asset: PointCloudAsset) => string | URL;
}

export type PointCloudLoadErrorStage =
  | "unsupported-format"
  | "metadata"
  | "hierarchy"
  | "points"
  | "decoder"
  | "cancelled";

export class PointCloudLoadError extends Error {
  readonly stage: PointCloudLoadErrorStage;
  readonly source: string;

  constructor(
    stage: PointCloudLoadErrorStage,
    source: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "PointCloudLoadError";
    this.stage = stage;
    this.source = source;
  }
}

interface PointAttributeDescription {
  name: string;
  type: string;
  elements: number;
}

interface CloudMetadata {
  version: string;
  octreeDir: string;
  pointAttributes: string | (string | PointAttributeDescription)[];
  boundingBox: {
    lx: number;
    ly: number;
    lz: number;
    ux: number;
    uy: number;
    uz: number;
  };
  scale?: number;
  hierarchyStepSize?: number;
  hierarchy?: [string, number][];
}

interface LasHeader {
  pointsOffset: number;
  pointFormatId: number;
  pointRecordLength: number;
  pointCount: number;
  scale: [number, number, number];
  offset: [number, number, number];
}

interface PointData {
  geometry: THREE.BufferGeometry;
  pointCount: number;
}

const typeSizes: Record<string, number> = {
  int8: 1,
  uint8: 1,
  int16: 2,
  uint16: 2,
  int32: 4,
  uint32: 4,
  int64: 8,
  uint64: 8,
  float: 4,
  double: 8,
};

const knownAttributes: Record<string, PointAttributeDescription> = {
  POSITION_CARTESIAN: {
    name: "POSITION_CARTESIAN",
    type: "float",
    elements: 3,
  },
  COLOR_PACKED: { name: "COLOR_PACKED", type: "uint8", elements: 4 },
  RGBA: { name: "RGBA", type: "uint8", elements: 4 },
  NORMAL_FLOATS: { name: "NORMAL_FLOATS", type: "float", elements: 3 },
  NORMAL: { name: "NORMAL", type: "float", elements: 3 },
  NORMAL_SPHEREMAPPED: {
    name: "NORMAL_SPHEREMAPPED",
    type: "uint8",
    elements: 2,
  },
  NORMAL_OCT16: { name: "NORMAL_OCT16", type: "uint8", elements: 2 },
  RGB_PACKED: { name: "RGB_PACKED", type: "uint8", elements: 3 },
  INTENSITY: { name: "INTENSITY", type: "uint16", elements: 1 },
  CLASSIFICATION: { name: "CLASSIFICATION", type: "uint8", elements: 1 },
  RETURN_NUMBER: { name: "RETURN_NUMBER", type: "uint8", elements: 1 },
  NUMBER_OF_RETURNS: {
    name: "NUMBER_OF_RETURNS",
    type: "uint8",
    elements: 1,
  },
  SOURCE_ID: { name: "SOURCE_ID", type: "uint16", elements: 1 },
  INDICES: { name: "INDICES", type: "uint32", elements: 1 },
  SPACING: { name: "SPACING", type: "float", elements: 1 },
  GPS_TIME: { name: "GPS_TIME", type: "double", elements: 1 },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidBounds(value: unknown): value is CloudMetadata["boundingBox"] {
  return (
    isRecord(value) &&
    ["lx", "ly", "lz", "ux", "uy", "uz"].every(
      (key) => typeof value[key] === "number" && Number.isFinite(value[key]),
    )
  );
}

function getPointCloudMetadata(value: unknown, source: string): CloudMetadata {
  if (!isRecord(value) || typeof value.version !== "string") {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "Point-cloud metadata has no valid version.",
    );
  }
  const bounds = value.boundingBox;
  if (
    !isValidBounds(bounds) ||
    typeof value.octreeDir !== "string" ||
    !(
      value.pointAttributes === "LAS" ||
      value.pointAttributes === "LAZ" ||
      Array.isArray(value.pointAttributes)
    )
  ) {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "Point-cloud metadata is missing required POC fields.",
    );
  }
  if (
    bounds.lx > bounds.ux ||
    bounds.ly > bounds.uy ||
    bounds.lz > bounds.uz ||
    (value.scale !== undefined &&
      (typeof value.scale !== "number" ||
        !Number.isFinite(value.scale) ||
        value.scale <= 0))
  ) {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "Point-cloud metadata has invalid bounds or scale.",
    );
  }
  return value as unknown as CloudMetadata;
}

function versionAtLeast(
  version: string,
  major: number,
  minor: number,
): boolean {
  const match = /^(\d+)\.(\d+)$/.exec(version);
  if (!match) return false;
  const versionMajor = Number(match[1]);
  const versionMinor = Number(match[2]);
  return (
    versionMajor > major || (versionMajor === major && versionMinor >= minor)
  );
}

function assetUrl(
  kind: PointCloudAssetKind,
  url: URL,
  options: PointCloudLoadOptions,
): URL {
  const resolved = options.assetUrl?.({ kind, url }) ?? url;
  return resolved instanceof URL ? resolved : new URL(resolved, url);
}

function checkCancelled(signal: AbortSignal, source: string): void {
  if (signal.aborted) {
    throw new PointCloudLoadError(
      "cancelled",
      source,
      "Point-cloud loading was cancelled.",
      { cause: signal.reason },
    );
  }
}

async function fetchResponse(
  url: URL,
  stage: "metadata" | "hierarchy" | "points",
  signal: AbortSignal,
): Promise<Response> {
  checkCancelled(signal, url.href);
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        url.href,
        "Point-cloud loading was cancelled.",
        { cause: error },
      );
    }
    throw new PointCloudLoadError(
      stage,
      url.href,
      `Failed to fetch ${stage} asset: ${url.href}`,
      { cause: error },
    );
  }
  if (!response.ok) {
    throw new PointCloudLoadError(
      stage,
      url.href,
      `Failed to fetch ${stage} asset: HTTP ${response.status} (${url.href}).`,
    );
  }
  return response;
}

async function fetchArrayBuffer(
  url: URL,
  stage: "hierarchy" | "points",
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const response = await fetchResponse(url, stage, signal);
  try {
    return await response.arrayBuffer();
  } catch (error) {
    if (signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        url.href,
        "Point-cloud loading was cancelled.",
        { cause: error },
      );
    }
    throw new PointCloudLoadError(
      stage,
      url.href,
      `Failed to read ${stage} asset: ${url.href}`,
      { cause: error },
    );
  }
}

function readBounds(metadata: CloudMetadata): {
  min: THREE.Vector3;
  max: THREE.Vector3;
} {
  const { boundingBox: bounds } = metadata;
  return {
    min: new THREE.Vector3(bounds.lx, bounds.ly, bounds.lz),
    max: new THREE.Vector3(bounds.ux, bounds.uy, bounds.uz),
  };
}

function validateHierarchy(buffer: ArrayBuffer, source: string): number {
  if (buffer.byteLength < 5 || buffer.byteLength % 5 !== 0) {
    throw new PointCloudLoadError(
      "hierarchy",
      source,
      "POC hierarchy data has an invalid record length.",
    );
  }
  return new DataView(buffer).getUint32(1, true);
}

function attributesFor(metadata: CloudMetadata): PointAttributeDescription[] {
  if (!Array.isArray(metadata.pointAttributes)) return [];
  return metadata.pointAttributes.map((attribute) => {
    if (typeof attribute === "string") {
      const description = knownAttributes[attribute];
      if (!description) {
        throw new PointCloudLoadError(
          "metadata",
          "cloud.js",
          `Unsupported POC point attribute: ${attribute}`,
        );
      }
      return description;
    }
    return attribute;
  });
}

function attributeSize(attribute: PointAttributeDescription): number {
  const size = typeSizes[attribute.type.toLowerCase()];
  if (
    !size ||
    !Number.isInteger(attribute.elements) ||
    attribute.elements < 1
  ) {
    throw new PointCloudLoadError(
      "metadata",
      "cloud.js",
      `Invalid point attribute description: ${attribute.name}`,
    );
  }
  return size * attribute.elements;
}

function parseBinaryPoints(
  buffer: ArrayBuffer,
  metadata: CloudMetadata,
  source: string,
): PointData {
  const descriptions = attributesFor(metadata);
  let stride = 0;
  let positionOffset = -1;
  let colorOffset = -1;
  let colorElements = 0;
  let normalOffset = -1;
  for (const attribute of descriptions) {
    const name = attribute.name.toUpperCase().replaceAll("-", "_");
    if (name === "POSITION_CARTESIAN") positionOffset = stride;
    if (name === "COLOR_PACKED" || name === "RGB_PACKED" || name === "RGBA") {
      colorOffset = stride;
      colorElements = attribute.elements;
    }
    if (
      (name === "NORMAL" || name === "NORMAL_FLOATS") &&
      attribute.elements === 3
    ) {
      normalOffset = stride;
    }
    stride += attributeSize(attribute);
  }
  if (positionOffset < 0 || stride === 0 || buffer.byteLength % stride !== 0) {
    throw new PointCloudLoadError(
      "points",
      source,
      "POC binary root has an invalid point layout.",
    );
  }

  const pointCount = buffer.byteLength / stride;
  if (pointCount === 0) {
    throw new PointCloudLoadError(
      "points",
      source,
      "POC binary root contains no points.",
    );
  }

  const positions = new Float32Array(pointCount * 3);
  const colors = colorOffset >= 0 ? new Uint8Array(pointCount * 4) : undefined;
  const normals =
    normalOffset >= 0 ? new Float32Array(pointCount * 3) : undefined;
  const view = new DataView(buffer);
  const scale = metadata.scale ?? 1;
  const integerPosition = versionAtLeast(metadata.version, 1, 4);

  for (let point = 0; point < pointCount; point++) {
    const record = point * stride;
    for (let axis = 0; axis < 3; axis++) {
      const position = record + positionOffset + axis * 4;
      positions[point * 3 + axis] = integerPosition
        ? view.getUint32(position, true) * scale
        : view.getFloat32(position, true);
    }
    if (colors && colorOffset >= 0) {
      const colorStart = record + colorOffset;
      colors[point * 4] = view.getUint8(colorStart);
      colors[point * 4 + 1] = view.getUint8(colorStart + 1);
      colors[point * 4 + 2] = view.getUint8(colorStart + 2);
      colors[point * 4 + 3] =
        colorElements >= 4 ? view.getUint8(colorStart + 3) : 255;
    }
    if (normals && normalOffset >= 0) {
      for (let axis = 0; axis < 3; axis++) {
        normals[point * 3 + axis] = view.getFloat32(
          record + normalOffset + axis * 4,
          true,
        );
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  if (colors) {
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4, true));
  }
  if (normals)
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  return { geometry, pointCount };
}

function parseLasHeader(buffer: ArrayBuffer, source: string): LasHeader {
  if (buffer.byteLength < 227) {
    throw new PointCloudLoadError("points", source, "LAS header is truncated.");
  }
  const view = new DataView(buffer);
  if (String.fromCharCode(...new Uint8Array(buffer, 0, 4)) !== "LASF") {
    throw new PointCloudLoadError(
      "points",
      source,
      "LAS file signature is invalid.",
    );
  }
  const pointsOffset = view.getUint32(96, true);
  const pointFormatId = view.getUint8(104) & 0x3f;
  const pointRecordLength = view.getUint16(105, true);
  const pointCount = view.getUint32(107, true);
  if (pointFormatId > 3) {
    throw new PointCloudLoadError(
      "unsupported-format",
      source,
      `LAS point format ${pointFormatId} is not supported.`,
    );
  }
  const minimumRecordLengths = [20, 28, 26, 34];
  if (
    pointRecordLength < minimumRecordLengths[pointFormatId] ||
    pointsOffset + pointCount * pointRecordLength > buffer.byteLength
  ) {
    throw new PointCloudLoadError(
      "points",
      source,
      "LAS point data is truncated or has an invalid record length.",
    );
  }
  return {
    pointsOffset,
    pointFormatId,
    pointRecordLength,
    pointCount,
    scale: [
      view.getFloat64(131, true),
      view.getFloat64(139, true),
      view.getFloat64(147, true),
    ],
    offset: [
      view.getFloat64(155, true),
      view.getFloat64(163, true),
      view.getFloat64(171, true),
    ],
  };
}

function parseLasPoints(
  buffer: ArrayBuffer,
  header: LasHeader,
  offset: THREE.Vector3,
  source: string,
): PointData {
  if (
    header.pointCount === 0 ||
    header.pointsOffset + header.pointCount * header.pointRecordLength >
      buffer.byteLength ||
    header.scale.some((value) => !Number.isFinite(value) || value <= 0) ||
    header.offset.some((value) => !Number.isFinite(value))
  ) {
    throw new PointCloudLoadError(
      "points",
      source,
      "LAS point data is empty or invalid.",
    );
  }
  const pointCount = header.pointCount;
  const positions = new Float32Array(pointCount * 3);
  const colors =
    header.pointFormatId === 2 || header.pointFormatId === 3
      ? new Uint8Array(pointCount * 4)
      : undefined;
  const intensity = new Float32Array(pointCount);
  const classification = new Uint8Array(pointCount);
  const view = new DataView(buffer);
  const colorOffset = header.pointFormatId === 2 ? 20 : 28;

  for (let point = 0; point < pointCount; point++) {
    const record = header.pointsOffset + point * header.pointRecordLength;
    for (let axis = 0; axis < 3; axis++) {
      positions[point * 3 + axis] =
        view.getInt32(record + axis * 4, true) * header.scale[axis] +
        header.offset[axis] -
        offset.getComponent(axis);
    }
    intensity[point] = view.getUint16(record + 12, true);
    classification[point] = view.getUint8(record + 15);
    if (colors && colorOffset + 6 <= header.pointRecordLength) {
      colors[point * 4] = view.getUint16(record + colorOffset, true) >>> 8;
      colors[point * 4 + 1] =
        view.getUint16(record + colorOffset + 2, true) >>> 8;
      colors[point * 4 + 2] =
        view.getUint16(record + colorOffset + 4, true) >>> 8;
      colors[point * 4 + 3] = 255;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("intensity", new THREE.BufferAttribute(intensity, 1));
  geometry.setAttribute(
    "classification",
    new THREE.BufferAttribute(classification, 1),
  );
  if (colors) {
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4, true));
  }
  return { geometry, pointCount };
}

async function decodeLaz(
  buffer: ArrayBuffer,
  workerUrl: URL,
  signal: AbortSignal,
): Promise<{ buffer: ArrayBuffer; header: LasHeader }> {
  checkCancelled(signal, workerUrl.href);
  return await new Promise((resolve, reject) => {
    const worker = new Worker(workerUrl, { type: "classic" });
    let phase: "open" | "header" | "read" = "open";
    let header: LasHeader | undefined;
    let settled = false;

    const cleanup = (): void => {
      signal.removeEventListener("abort", onAbort);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.terminate();
    };
    const fail = (error: unknown): void => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onAbort = (): void => {
      fail(
        new PointCloudLoadError(
          "cancelled",
          workerUrl.href,
          "Point-cloud loading was cancelled.",
          { cause: signal.reason },
        ),
      );
    };
    const onError = (event: ErrorEvent): void => {
      fail(
        new PointCloudLoadError(
          "decoder",
          workerUrl.href,
          `LAZ decoder worker failed: ${event.message}`,
          { cause: event.error },
        ),
      );
    };
    const onMessage = (event: MessageEvent<unknown>): void => {
      const message = event.data;
      if (!isRecord(message) || message.status !== 1) {
        fail(
          new PointCloudLoadError(
            "decoder",
            workerUrl.href,
            "LAZ decoder worker returned an invalid response.",
          ),
        );
        return;
      }
      if (phase === "open" && message.type === "open") {
        phase = "header";
        worker.postMessage({ type: "header" });
        return;
      }
      if (phase === "header" && message.type === "header") {
        if (
          !isRecord(message.header) ||
          !Number.isInteger(message.header.pointsCount) ||
          !Number.isInteger(message.header.pointsStructSize)
        ) {
          fail(
            new PointCloudLoadError(
              "decoder",
              workerUrl.href,
              "LAZ decoder returned an invalid LAS header.",
            ),
          );
          return;
        }
        header = {
          pointsOffset: 0,
          pointFormatId: Number(message.header.pointsFormatId),
          pointRecordLength: Number(message.header.pointsStructSize),
          pointCount: Number(message.header.pointsCount),
          scale: message.header.scale as [number, number, number],
          offset: message.header.offset as [number, number, number],
        };
        phase = "read";
        worker.postMessage({
          type: "read",
          count: header.pointCount,
          start: 0,
          skip: 1,
        });
        return;
      }
      if (phase === "read" && message.type === "header") {
        if (!(message.buffer instanceof ArrayBuffer) || !header) {
          fail(
            new PointCloudLoadError(
              "decoder",
              workerUrl.href,
              "LAZ decoder returned invalid point data.",
            ),
          );
          return;
        }
        settled = true;
        cleanup();
        resolve({ buffer: message.buffer, header });
      }
    };

    signal.addEventListener("abort", onAbort, { once: true });
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    if (signal.aborted) {
      onAbort();
    } else {
      worker.postMessage({ type: "open", arraybuffer: buffer }, [buffer]);
    }
  });
}

class LoadedPointCloud extends THREE.Points {
  readonly pointCount: number;
  #controller: AbortController;
  #ownedGeometry: THREE.BufferGeometry;
  #ownedMaterial: THREE.PointsMaterial;
  #disposed = false;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.PointsMaterial,
    pointCount: number,
    offset: THREE.Vector3,
    controller: AbortController,
  ) {
    super(geometry, material);
    this.pointCount = pointCount;
    this.position.copy(offset);
    this.#controller = controller;
    this.#ownedGeometry = geometry;
    this.#ownedMaterial = material;
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#controller.abort();
    this.#ownedGeometry.dispose();
    this.#ownedMaterial.dispose();
  }
}

export async function loadPointCloud(
  source: string | URL,
  options: PointCloudLoadOptions = {},
): Promise<LoadedPointCloud> {
  const metadataUrl =
    source instanceof URL ? source : new URL(source, location.href);
  if (!metadataUrl.pathname.toLowerCase().endsWith("cloud.js")) {
    throw new PointCloudLoadError(
      "unsupported-format",
      metadataUrl.href,
      "Only POC cloud.js metadata is supported by this loader.",
    );
  }
  if (options.signal?.aborted) {
    throw new PointCloudLoadError(
      "cancelled",
      metadataUrl.href,
      "Point-cloud loading was cancelled.",
      { cause: options.signal.reason },
    );
  }

  const controller = new AbortController();
  const forwardAbort = (): void => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", forwardAbort, { once: true });
  let stage: PointCloudLoadErrorStage = "metadata";
  let asset = metadataUrl;
  let geometry: THREE.BufferGeometry | undefined;
  let material: THREE.PointsMaterial | undefined;
  let declaredRootPointCount: number | undefined;
  let succeeded = false;

  try {
    const metadataResponse = await fetchResponse(
      metadataUrl,
      "metadata",
      controller.signal,
    );
    let rawMetadata: unknown;
    try {
      rawMetadata = await metadataResponse.json();
    } catch (error) {
      throw new PointCloudLoadError(
        "metadata",
        metadataUrl.href,
        "POC metadata is not valid JSON.",
        { cause: error },
      );
    }
    const metadata = getPointCloudMetadata(rawMetadata, metadataUrl.href);
    if (!versionAtLeast(metadata.version, 1, 3)) {
      throw new PointCloudLoadError(
        "unsupported-format",
        metadataUrl.href,
        `POC version ${metadata.version} is not supported.`,
      );
    }
    const bounds = readBounds(metadata);
    const octreeUrl = new URL(
      `${metadata.octreeDir.replace(/\/?$/, "/")}`,
      metadataUrl,
    );
    const lasFormat =
      metadata.pointAttributes === "LAS" || metadata.pointAttributes === "LAZ";
    const compressed = metadata.pointAttributes === "LAZ";
    const currentNode = versionAtLeast(metadata.version, 1, 5) ? "r/r" : "r";
    const hierarchyPath = new URL("r/r.hrc", octreeUrl);
    const extension = compressed ? ".laz" : lasFormat ? ".las" : ".bin";
    const pointsPath = new URL(`${currentNode}${extension}`, octreeUrl);

    if (versionAtLeast(metadata.version, 1, 5) && !lasFormat) {
      stage = "hierarchy";
      asset = assetUrl("hierarchy", hierarchyPath, options);
      const hierarchy = await fetchArrayBuffer(
        asset,
        "hierarchy",
        controller.signal,
      );
      declaredRootPointCount = validateHierarchy(hierarchy, asset.href);
    } else if (lasFormat && Array.isArray(metadata.hierarchy)) {
      const rootEntry = metadata.hierarchy.find(([name]) => name === "r");
      if (rootEntry) declaredRootPointCount = rootEntry[1];
    }

    stage = "points";
    asset = assetUrl("points", pointsPath, options);
    const pointBuffer = await fetchArrayBuffer(
      asset,
      "points",
      controller.signal,
    );
    let pointData: PointData;
    if (compressed) {
      stage = "decoder";
      const workerPath = assetUrl(
        "decoder",
        new URL(
          /* @vite-ignore */ "./workers/LASLAZWorker.js",
          import.meta.url,
        ),
        options,
      );
      const decoded = await decodeLaz(
        pointBuffer,
        workerPath,
        controller.signal,
      );
      pointData = parseLasPoints(
        decoded.buffer,
        decoded.header,
        bounds.min,
        asset.href,
      );
    } else if (lasFormat) {
      const header = parseLasHeader(pointBuffer, asset.href);
      pointData = parseLasPoints(pointBuffer, header, bounds.min, asset.href);
    } else {
      pointData = parseBinaryPoints(pointBuffer, metadata, asset.href);
    }
    geometry = pointData.geometry;
    if (
      declaredRootPointCount !== undefined &&
      declaredRootPointCount !== pointData.pointCount
    ) {
      throw new PointCloudLoadError(
        "hierarchy",
        asset.href,
        `Root hierarchy declares ${declaredRootPointCount} points but node data contains ${pointData.pointCount}.`,
      );
    }
    const localBounds = new THREE.Box3(
      new THREE.Vector3(),
      bounds.max.clone().sub(bounds.min),
    );
    geometry.boundingBox = localBounds;
    geometry.boundingSphere = localBounds.getBoundingSphere(new THREE.Sphere());
    material = new THREE.PointsMaterial({
      size: 1,
      vertexColors: geometry.hasAttribute("color"),
    });
    const pointCloud = new LoadedPointCloud(
      geometry,
      material,
      pointData.pointCount,
      bounds.min,
      controller,
    );
    succeeded = true;
    return pointCloud;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        asset.href,
        "Point-cloud loading was cancelled.",
        { cause: error },
      );
    }
    if (error instanceof PointCloudLoadError) throw error;
    throw new PointCloudLoadError(
      stage,
      asset.href,
      `Failed to load POC point cloud during ${stage}: ${asset.href}`,
      { cause: error },
    );
  } finally {
    options.signal?.removeEventListener("abort", forwardAbort);
    if (!succeeded) {
      geometry?.dispose();
      material?.dispose();
    }
  }
}
