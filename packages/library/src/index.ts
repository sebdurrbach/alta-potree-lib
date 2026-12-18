import * as THREE from "three";

export {
  PointCloudLodController,
  type PointCloudLodOptions,
  type PointCloudLodUpdate,
  type PointCloudLodUpdateOptions,
} from "./lod.js";

export type PointCloudAssetKind = "hierarchy" | "points" | "decoder";

export interface PointCloudAsset {
  kind: PointCloudAssetKind;
  url: URL;
}

export interface PointCloudLoadOptions {
  signal?: AbortSignal;
  assetUrl?: (asset: PointCloudAsset) => string | URL;
}

export type PointCloudFormat = "poc" | "ept" | "copc";

export interface PointCloudNode extends THREE.Points {
  readonly pointCount: number;
  readonly level: number;
  readonly hasChildren: boolean;
  readonly format: PointCloudFormat;
  loadChildren(): Promise<readonly PointCloudNode[]>;
  dispose(): void;
}

export type PointCloudLoadErrorStage =
  | "unsupported-format"
  | "metadata"
  | "hierarchy"
  | "points"
  | "decoder"
  | "capacity"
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

interface EptDimension {
  name: string;
  type: "signed" | "unsigned" | "float";
  size: number;
  scale?: number;
  offset?: number;
}

interface EptMetadata {
  bounds: number[];
  dataType: "binary" | "laszip" | "zstandard";
  hierarchyType: "json";
  schema: EptDimension[];
}

interface EptLoadContext {
  metadataUrl: URL;
  metadata: EptMetadata;
  options: PointCloudLoadOptions;
  bounds: THREE.Box3;
  hierarchy: Map<string, number>;
  extension: string;
  nodeLoadScheduler?: NodeLoadScheduler;
}

interface EptNodeDescriptor {
  key: string;
  pointCount: number;
}

interface CopcHierarchyPage {
  pageOffset: number;
  pageLength: number;
}

interface CopcNodeDescriptor {
  key: string;
  pointCount?: number;
  page?: CopcHierarchyPage;
}

interface PointData {
  geometry: THREE.BufferGeometry;
  pointCount: number;
}

interface PocNodeDescriptor {
  name: string;
  pointCount: number | undefined;
  childMask: number;
  hasChildren: boolean;
}

interface PocLoadContext {
  metadata: CloudMetadata;
  options: PointCloudLoadOptions;
  octreeUrl: URL;
  rootBounds: THREE.Box3;
  rootOffset: THREE.Vector3;
  extension: string;
  hierarchyStepSize: number;
  hierarchyNodes: Map<string, PocNodeDescriptor>;
  nodeLoadScheduler?: NodeLoadScheduler;
}

interface DecodedRoot {
  pointCount: number;
  positions: ArrayBuffer;
  colors?: ArrayBuffer;
  intensity?: ArrayBuffer;
  classification?: ArrayBuffer;
  bounds?: { min: number[]; max: number[] };
  origin?: number[];
  extents?: number[];
  children?: CopcNodeDescriptor[];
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
  if (
    value.hierarchy !== undefined &&
    (!Array.isArray(value.hierarchy) ||
      value.hierarchy.some(
        (entry) =>
          !Array.isArray(entry) ||
          entry.length !== 2 ||
          typeof entry[0] !== "string" ||
          !/^r[0-7]*$/.test(entry[0]) ||
          !Number.isSafeInteger(entry[1]) ||
          Number(entry[1]) < 0,
      ))
  ) {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "POC metadata contains an invalid hierarchy.",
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

async function fetchRange(
  url: URL,
  start: number,
  end: number,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end <= start
  ) {
    throw new PointCloudLoadError(
      "points",
      url.href,
      "COPC decoder requested an invalid byte range.",
    );
  }
  checkCancelled(signal, url.href);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Range: `bytes=${start}-${end - 1}` },
      signal,
    });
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
      "points",
      url.href,
      `Failed to fetch COPC byte range ${start}-${end - 1}.`,
      { cause: error },
    );
  }
  const contentRange = response.headers.get("content-range");
  if (
    response.status !== 206 ||
    contentRange
      ?.match(/^bytes (\d+)-(\d+)\/(?:\d+|\*)$/)
      ?.slice(1)
      .join() !== `${start},${end - 1}`
  ) {
    await response.body?.cancel();
    throw new PointCloudLoadError(
      "points",
      url.href,
      `COPC source did not return the requested byte range (${start}-${end - 1}).`,
    );
  }
  try {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength !== end - start) {
      throw new PointCloudLoadError(
        "points",
        url.href,
        `COPC byte range ${start}-${end - 1} has an invalid length.`,
      );
    }
    return buffer;
  } catch (error) {
    if (error instanceof PointCloudLoadError) throw error;
    if (signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        url.href,
        "Point-cloud loading was cancelled.",
        { cause: error },
      );
    }
    throw new PointCloudLoadError(
      "points",
      url.href,
      `Failed to read COPC byte range ${start}-${end - 1}.`,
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

function validateEptMetadata(value: unknown, source: string): EptMetadata {
  if (!isRecord(value)) {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "EPT metadata must be a JSON object.",
    );
  }
  if (
    value.dataType !== "binary" &&
    value.dataType !== "laszip" &&
    value.dataType !== "zstandard"
  ) {
    throw new PointCloudLoadError(
      "unsupported-format",
      source,
      `EPT data type is not supported: ${String(value.dataType)}.`,
    );
  }
  if (value.hierarchyType !== "json") {
    throw new PointCloudLoadError(
      "unsupported-format",
      source,
      `EPT hierarchy type is not supported: ${String(value.hierarchyType)}.`,
    );
  }
  if (
    !Array.isArray(value.bounds) ||
    value.bounds.length !== 6 ||
    !value.bounds.every(
      (coordinate) =>
        typeof coordinate === "number" && Number.isFinite(coordinate),
    ) ||
    !Array.isArray(value.schema)
  ) {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "EPT metadata has invalid bounds or schema.",
    );
  }
  const schema = value.schema as unknown[];
  if (
    schema.some(
      (dimension) =>
        !isRecord(dimension) ||
        typeof dimension.name !== "string" ||
        !["signed", "unsigned", "float"].includes(String(dimension.type)) ||
        !Number.isInteger(dimension.size) ||
        Number(dimension.size) < 1 ||
        (dimension.scale !== undefined &&
          (typeof dimension.scale !== "number" ||
            !Number.isFinite(dimension.scale))) ||
        (dimension.offset !== undefined &&
          (typeof dimension.offset !== "number" ||
            !Number.isFinite(dimension.offset))),
    )
  ) {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "EPT metadata contains an invalid schema dimension.",
    );
  }
  const bounds = value.bounds as number[];
  if (bounds[0] > bounds[3] || bounds[1] > bounds[4] || bounds[2] > bounds[5]) {
    throw new PointCloudLoadError(
      "metadata",
      source,
      "EPT metadata contains invalid bounds.",
    );
  }
  return value as unknown as EptMetadata;
}

async function fetchJson(url: URL, signal: AbortSignal): Promise<unknown> {
  const response = await fetchResponse(url, "metadata", signal);
  try {
    return await response.json();
  } catch (error) {
    throw new PointCloudLoadError(
      "metadata",
      url.href,
      "Point-cloud metadata is not valid JSON.",
      { cause: error },
    );
  }
}

function createDecodedGeometry(decoded: DecodedRoot): THREE.BufferGeometry {
  if (
    !Number.isInteger(decoded.pointCount) ||
    decoded.pointCount < 0 ||
    decoded.positions.byteLength !==
      decoded.pointCount * 3 * Float32Array.BYTES_PER_ELEMENT
  ) {
    throw new Error(
      "Decoder returned an invalid point count or position buffer.",
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(decoded.positions), 3),
  );
  if (decoded.colors) {
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(new Uint8Array(decoded.colors), 4, true),
    );
  }
  if (decoded.intensity) {
    geometry.setAttribute(
      "intensity",
      new THREE.BufferAttribute(new Float32Array(decoded.intensity), 1),
    );
  }
  if (decoded.classification) {
    geometry.setAttribute(
      "classification",
      new THREE.BufferAttribute(new Uint8Array(decoded.classification), 1),
    );
  }
  return geometry;
}

function parseSpatialNodeKey(key: string, source: string): number[] {
  const parts = key.split("-").map(Number);
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isSafeInteger(part) || part < 0) ||
    parts[0] > 52 ||
    parts.slice(1).some((coordinate) => coordinate >= 2 ** parts[0])
  ) {
    throw new PointCloudLoadError(
      "hierarchy",
      source,
      `Point-cloud hierarchy contains an invalid node key: ${key}.`,
    );
  }
  return parts;
}

function getSpatialChildKeys(key: string, source: string): string[] {
  const [depth, x, y, z] = parseSpatialNodeKey(key, source);
  const childDepth = depth + 1;
  const children: string[] = [];
  for (let childZ = 0; childZ < 2; childZ++) {
    for (let childY = 0; childY < 2; childY++) {
      for (let childX = 0; childX < 2; childX++) {
        children.push(
          `${childDepth}-${2 * x + childX}-${2 * y + childY}-${2 * z + childZ}`,
        );
      }
    }
  }
  return children;
}

function getSpatialNodeBounds(
  rootBounds: THREE.Box3,
  key: string,
  source: string,
): THREE.Box3 {
  const [depth, x, y, z] = parseSpatialNodeKey(key, source);
  const subdivisions = 2 ** depth;
  const rootSize = rootBounds.getSize(new THREE.Vector3());
  const min = new THREE.Vector3(
    rootBounds.min.x + (rootSize.x * x) / subdivisions,
    rootBounds.min.y + (rootSize.y * y) / subdivisions,
    rootBounds.min.z + (rootSize.z * z) / subdivisions,
  );
  const size = rootSize.multiplyScalar(1 / subdivisions);
  return new THREE.Box3(min, min.clone().add(size));
}

function parseEptHierarchy(
  value: unknown,
  source: string,
): Map<string, number> {
  if (!isRecord(value)) {
    throw new PointCloudLoadError(
      "hierarchy",
      source,
      "EPT hierarchy must be a JSON object.",
    );
  }
  const hierarchy = new Map<string, number>();
  for (const [key, count] of Object.entries(value)) {
    parseSpatialNodeKey(key, source);
    if (!Number.isSafeInteger(count) || Number(count) < -1) {
      throw new PointCloudLoadError(
        "hierarchy",
        source,
        `EPT hierarchy contains an invalid point count for node ${key}.`,
      );
    }
    if (Number(count) !== 0) hierarchy.set(key, Number(count));
  }
  return hierarchy;
}

async function fetchEptHierarchy(
  url: URL,
  signal: AbortSignal,
): Promise<Map<string, number>> {
  const response = await fetchResponse(url, "hierarchy", signal);
  let hierarchy: unknown;
  try {
    hierarchy = await response.json();
  } catch (error) {
    throw new PointCloudLoadError(
      "hierarchy",
      url.href,
      "EPT hierarchy is not valid JSON.",
      { cause: error },
    );
  }
  return parseEptHierarchy(hierarchy, url.href);
}

async function decodeInWorker(
  workerUrl: URL,
  message: Record<string, unknown>,
  transfer: Transferable[],
  signal: AbortSignal,
  source: string,
  stage: "points" | "decoder",
  rangeUrl?: URL,
): Promise<DecodedRoot> {
  checkCancelled(signal, source);
  return await new Promise((resolve, reject) => {
    const worker = new Worker(workerUrl, { type: "classic" });
    let settled = false;
    const cleanup = (): void => {
      signal.removeEventListener("abort", onAbort);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onMessageError);
      worker.terminate();
    };
    const fail = (error: PointCloudLoadError): void => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onAbort = (): void => {
      fail(
        new PointCloudLoadError(
          "cancelled",
          source,
          "Point-cloud loading was cancelled.",
          { cause: signal.reason },
        ),
      );
    };
    const onMessage = (event: MessageEvent<unknown>): void => {
      if (isRecord(event.data) && event.data.type === "range-request") {
        const requestId = event.data.id;
        const start = event.data.start;
        const end = event.data.end;
        if (
          !rangeUrl ||
          !Number.isSafeInteger(requestId) ||
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end)
        ) {
          fail(
            new PointCloudLoadError(
              "points",
              source,
              "Point-cloud decoder made an invalid range request.",
            ),
          );
          return;
        }
        void fetchRange(rangeUrl, Number(start), Number(end), signal)
          .then((buffer) => {
            if (settled) return;
            worker.postMessage(
              { type: "range-response", id: requestId, buffer },
              [buffer],
            );
          })
          .catch((error: unknown) => {
            if (error instanceof PointCloudLoadError) {
              fail(error);
            } else {
              fail(
                new PointCloudLoadError(
                  "points",
                  source,
                  "Failed to fetch COPC point data.",
                  { cause: error },
                ),
              );
            }
          });
        return;
      }
      if (!isRecord(event.data) || typeof event.data.ok !== "boolean") {
        fail(
          new PointCloudLoadError(
            stage,
            source,
            "Point-cloud decoder returned an invalid response.",
          ),
        );
        return;
      }
      if (!event.data.ok) {
        fail(
          new PointCloudLoadError(
            stage,
            source,
            `Failed to decode point data: ${String(event.data.error)}`,
          ),
        );
        return;
      }
      if (!isRecord(event.data.result)) {
        fail(
          new PointCloudLoadError(
            stage,
            source,
            "Point-cloud decoder returned invalid point data.",
          ),
        );
        return;
      }
      settled = true;
      cleanup();
      resolve(event.data.result as unknown as DecodedRoot);
    };
    const onError = (event: ErrorEvent): void => {
      fail(
        new PointCloudLoadError(
          "decoder",
          source,
          `Point-cloud decoder worker failed: ${event.message}`,
          { cause: event.error },
        ),
      );
    };
    const onMessageError = (): void => {
      fail(
        new PointCloudLoadError(
          "decoder",
          source,
          "Point-cloud decoder worker returned an unreadable response.",
        ),
      );
    };

    signal.addEventListener("abort", onAbort, { once: true });
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.addEventListener("messageerror", onMessageError);
    if (signal.aborted) {
      onAbort();
    } else {
      try {
        worker.postMessage(message, transfer);
      } catch (error) {
        fail(
          new PointCloudLoadError(
            "decoder",
            source,
            "Failed to start point-cloud decoder worker.",
            { cause: error },
          ),
        );
      }
    }
  });
}

function parseHierarchy(
  buffer: ArrayBuffer,
  rootName: string,
  source: string,
): Map<string, PocNodeDescriptor> {
  if (buffer.byteLength < 5 || buffer.byteLength % 5 !== 0) {
    throw new PointCloudLoadError(
      "hierarchy",
      source,
      "POC hierarchy data has an invalid record length.",
    );
  }
  const view = new DataView(buffer);
  const nodes = new Map<string, PocNodeDescriptor>();
  const queue: PocNodeDescriptor[] = [];
  let offset = 0;
  const root: PocNodeDescriptor = {
    name: rootName,
    childMask: view.getUint8(offset),
    pointCount: view.getUint32(offset + 1, true),
    hasChildren: view.getUint8(offset) !== 0,
  };
  if (root.pointCount === 0) {
    throw new PointCloudLoadError(
      "hierarchy",
      source,
      "POC hierarchy root declares no points.",
    );
  }
  nodes.set(root.name, root);
  queue.push(root);
  offset += 5;

  while (queue.length > 0) {
    const parent = queue.shift();
    if (!parent) break;
    for (let childIndex = 0; childIndex < 8; childIndex++) {
      if ((parent.childMask & (1 << childIndex)) === 0) continue;
      if (offset + 5 > buffer.byteLength) {
        throw new PointCloudLoadError(
          "hierarchy",
          source,
          "POC hierarchy data is truncated.",
        );
      }
      const childMask = view.getUint8(offset);
      const child: PocNodeDescriptor = {
        name: `${parent.name}${childIndex}`,
        childMask,
        pointCount: view.getUint32(offset + 1, true),
        hasChildren: childMask !== 0,
      };
      nodes.set(child.name, child);
      queue.push(child);
      offset += 5;
    }
  }
  if (offset !== buffer.byteLength) {
    throw new PointCloudLoadError(
      "hierarchy",
      source,
      "POC hierarchy data contains unreachable records.",
    );
  }
  return nodes;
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
  nodeOffset = new THREE.Vector3(),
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
        : view.getFloat32(position, true) + nodeOffset.getComponent(axis);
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
  readonly level: number;
  readonly hasChildren: boolean;
  readonly format: PointCloudFormat;
  #controller: AbortController;
  #loadChildrenImpl?: (
    signal: AbortSignal,
    parent: LoadedPointCloud,
  ) => Promise<LoadedPointCloud[]>;
  #loadPromise?: Promise<readonly PointCloudNode[]>;
  #onDispose?: (pointCloud: LoadedPointCloud) => void;
  #parentSignal?: AbortSignal;
  #onParentAbort?: () => void;
  #parentNode?: LoadedPointCloud;
  #ownedChildren = new Set<LoadedPointCloud>();
  #childrenLoaded = false;
  #disposed = false;

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.PointsMaterial,
    pointCount: number,
    format: PointCloudFormat,
    offset: THREE.Vector3,
    controller: AbortController,
    onDispose?: (pointCloud: LoadedPointCloud) => void,
    level = 0,
    hasChildren = false,
    loadChildren?: (
      signal: AbortSignal,
      parent: LoadedPointCloud,
    ) => Promise<LoadedPointCloud[]>,
    parentSignal?: AbortSignal,
    parentNode?: LoadedPointCloud,
  ) {
    super(geometry, material);
    this.pointCount = pointCount;
    this.level = level;
    this.hasChildren = hasChildren;
    this.format = format;
    this.position.copy(offset);
    this.#controller = controller;
    this.#onDispose = onDispose;
    this.#loadChildrenImpl = loadChildren;
    this.#parentSignal = parentSignal;
    this.#parentNode = parentNode;
    if (parentSignal) {
      this.#onParentAbort = () => controller.abort(parentSignal.reason);
      if (parentSignal.aborted) this.#onParentAbort();
      else
        parentSignal.addEventListener("abort", this.#onParentAbort, {
          once: true,
        });
    }
  }

  loadChildren(): Promise<readonly PointCloudNode[]> {
    if (this.#disposed || this.#controller.signal.aborted) {
      return Promise.reject(
        new PointCloudLoadError(
          "cancelled",
          this.name,
          "Point-cloud node loading was cancelled.",
          { cause: this.#controller.signal.reason },
        ),
      );
    }
    if (this.#childrenLoaded || !this.hasChildren) {
      return Promise.resolve([...this.#ownedChildren]);
    }
    if (this.#loadPromise) return this.#loadPromise;
    if (!this.#loadChildrenImpl) {
      return Promise.reject(
        new PointCloudLoadError(
          "hierarchy",
          this.name,
          "Point-cloud node has no child loader.",
        ),
      );
    }

    const promise = this.#loadChildrenImpl(this.#controller.signal, this)
      .then((children) => {
        if (this.#disposed || this.#controller.signal.aborted) {
          for (const child of children) child.dispose();
          throw new PointCloudLoadError(
            "cancelled",
            this.name,
            "Point-cloud node loading was cancelled.",
            { cause: this.#controller.signal.reason },
          );
        }
        const existingNames = new Set(
          [...this.#ownedChildren].map((child) => child.name),
        );
        const added: LoadedPointCloud[] = [];
        for (const child of children) {
          if (existingNames.has(child.name)) {
            child.dispose();
            continue;
          }
          child.#parentNode = this;
          this.#ownedChildren.add(child);
          added.push(child);
        }
        this.add(...added);
        this.#childrenLoaded = true;
        return [...this.#ownedChildren];
      })
      .finally(() => {
        if (this.#loadPromise === promise) this.#loadPromise = undefined;
      });
    this.#loadPromise = promise;
    return promise;
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#controller.abort();
    if (this.#parentSignal && this.#onParentAbort) {
      this.#parentSignal.removeEventListener("abort", this.#onParentAbort);
    }
    for (const child of [...this.#ownedChildren]) child.dispose();
    this.#ownedChildren.clear();
    this.removeFromParent();
    this.geometry.dispose();
    const materials = Array.isArray(this.material)
      ? this.material
      : [this.material];
    for (const material of materials) material.dispose();
    this.#onDispose?.(this);
    this.#onDispose = undefined;
    if (this.#parentNode) {
      this.#parentNode.#ownedChildren.delete(this);
      this.#parentNode.#childrenLoaded = false;
      this.#parentNode = undefined;
    }
  }
}

export interface PointCloudSessionOptions {
  maxConcurrentLoads?: number;
  maxConcurrentNodeLoads?: number;
  maxQueuedNodeLoads?: number;
}

interface QueuedLoad {
  signal: AbortSignal;
  source: string;
  resolve: (release: () => void) => void;
  reject: (error: PointCloudLoadError) => void;
  onAbort: () => void;
}

interface QueuedNodeLoad {
  signal: AbortSignal;
  source: string;
  start: () => void;
  reject: (error: PointCloudLoadError) => void;
  onAbort: () => void;
}

function cancelledNodeLoad(
  source: string,
  reason?: unknown,
): PointCloudLoadError {
  return new PointCloudLoadError(
    "cancelled",
    source,
    "Point-cloud node loading was cancelled.",
    reason === undefined ? undefined : { cause: reason },
  );
}

class NodeLoadScheduler {
  readonly #maxConcurrent: number;
  readonly #maxQueued: number;
  readonly #queue: QueuedNodeLoad[] = [];
  #active = 0;
  #disposed = false;

  constructor(maxConcurrent: number, maxQueued: number) {
    this.#maxConcurrent = maxConcurrent;
    this.#maxQueued = maxQueued;
  }

  run<T>(
    signal: AbortSignal,
    source: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    if (signal.aborted) {
      return Promise.reject(cancelledNodeLoad(source, signal.reason));
    }
    if (this.#disposed) {
      return Promise.reject(cancelledNodeLoad(source));
    }

    return new Promise<T>((resolve, reject) => {
      const start = (): void => {
        signal.removeEventListener("abort", queued.onAbort);
        this.#active++;
        void Promise.resolve()
          .then(() => {
            if (signal.aborted) {
              throw cancelledNodeLoad(source, signal.reason);
            }
            return operation();
          })
          .then(resolve, reject)
          .finally(() => this.#release());
      };
      const queued: QueuedNodeLoad = {
        signal,
        source,
        start,
        reject,
        onAbort: () => {
          const index = this.#queue.indexOf(queued);
          if (index < 0) return;
          this.#queue.splice(index, 1);
          signal.removeEventListener("abort", queued.onAbort);
          reject(cancelledNodeLoad(source, signal.reason));
        },
      };

      if (this.#active < this.#maxConcurrent) {
        start();
        return;
      }
      if (this.#queue.length >= this.#maxQueued) {
        reject(
          new PointCloudLoadError(
            "capacity",
            source,
            "Point-cloud node-load queue capacity has been reached.",
          ),
        );
        return;
      }
      this.#queue.push(queued);
      signal.addEventListener("abort", queued.onAbort, { once: true });
      if (signal.aborted) queued.onAbort();
    });
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const queued of this.#queue.splice(0)) {
      queued.signal.removeEventListener("abort", queued.onAbort);
      queued.reject(cancelledNodeLoad(queued.source));
    }
  }

  #release(): void {
    this.#active--;
    while (this.#queue.length > 0) {
      const queued = this.#queue.shift();
      if (!queued) break;
      queued.signal.removeEventListener("abort", queued.onAbort);
      if (queued.signal.aborted) {
        queued.reject(cancelledNodeLoad(queued.source, queued.signal.reason));
        continue;
      }
      queued.start();
      return;
    }
  }
}

function cancelledSessionLoad(
  source: string,
  reason?: unknown,
): PointCloudLoadError {
  return new PointCloudLoadError(
    "cancelled",
    source,
    "Point-cloud loading was cancelled.",
    reason === undefined ? undefined : { cause: reason },
  );
}

export class PointCloudSession {
  readonly #maxConcurrentLoads: number;
  readonly #nodeLoadScheduler: NodeLoadScheduler;
  readonly #controllers = new Set<AbortController>();
  readonly #pointClouds = new Set<LoadedPointCloud>();
  readonly #queue: QueuedLoad[] = [];
  #activeLoads = 0;
  #disposed = false;

  constructor(options: PointCloudSessionOptions = {}) {
    const maxConcurrentLoads = options.maxConcurrentLoads ?? 4;
    const maxConcurrentNodeLoads = options.maxConcurrentNodeLoads ?? 4;
    const maxQueuedNodeLoads = options.maxQueuedNodeLoads ?? 64;
    if (!Number.isSafeInteger(maxConcurrentLoads) || maxConcurrentLoads < 1) {
      throw new RangeError(
        "maxConcurrentLoads must be a positive safe integer.",
      );
    }
    if (
      !Number.isSafeInteger(maxConcurrentNodeLoads) ||
      maxConcurrentNodeLoads < 1
    ) {
      throw new RangeError(
        "maxConcurrentNodeLoads must be a positive safe integer.",
      );
    }
    if (!Number.isSafeInteger(maxQueuedNodeLoads) || maxQueuedNodeLoads < 0) {
      throw new RangeError(
        "maxQueuedNodeLoads must be a non-negative safe integer.",
      );
    }
    this.#maxConcurrentLoads = maxConcurrentLoads;
    this.#nodeLoadScheduler = new NodeLoadScheduler(
      maxConcurrentNodeLoads,
      maxQueuedNodeLoads,
    );
  }

  async loadPointCloud(
    source: string | URL,
    options: PointCloudLoadOptions = {},
  ): Promise<LoadedPointCloud> {
    const sourceLabel = source instanceof URL ? source.href : source;
    if (this.#disposed) throw cancelledSessionLoad(sourceLabel);

    const controller = new AbortController();
    const forwardAbort = (): void => controller.abort(options.signal?.reason);
    if (options.signal?.aborted) {
      forwardAbort();
    } else {
      options.signal?.addEventListener("abort", forwardAbort, { once: true });
    }
    this.#controllers.add(controller);

    let release: (() => void) | undefined;
    let succeeded = false;
    try {
      release = await this.#acquire(controller.signal, sourceLabel);
      const pointCloud = await loadPointCloudInternal(
        source,
        { ...options, signal: controller.signal },
        (cloud) => {
          this.#pointClouds.delete(cloud);
          options.signal?.removeEventListener("abort", forwardAbort);
        },
        this.#nodeLoadScheduler,
      );
      if (this.#disposed || controller.signal.aborted) {
        pointCloud.dispose();
        throw cancelledSessionLoad(sourceLabel, controller.signal.reason);
      }
      this.#pointClouds.add(pointCloud);
      succeeded = true;
      return pointCloud;
    } finally {
      release?.();
      this.#controllers.delete(controller);
      if (!succeeded) {
        options.signal?.removeEventListener("abort", forwardAbort);
      }
    }
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const controller of this.#controllers) controller.abort();
    this.#controllers.clear();
    for (const pointCloud of this.#pointClouds) pointCloud.dispose();
    this.#pointClouds.clear();
    this.#nodeLoadScheduler.dispose();
  }

  #acquire(signal: AbortSignal, source: string): Promise<() => void> {
    if (signal.aborted) {
      return Promise.reject(cancelledSessionLoad(source, signal.reason));
    }
    if (this.#activeLoads < this.#maxConcurrentLoads) {
      this.#activeLoads++;
      return Promise.resolve(this.#createRelease());
    }

    return new Promise((resolve, reject) => {
      const queued: QueuedLoad = {
        signal,
        source,
        resolve,
        reject,
        onAbort: () => {
          const index = this.#queue.indexOf(queued);
          if (index < 0) return;
          this.#queue.splice(index, 1);
          signal.removeEventListener("abort", queued.onAbort);
          reject(cancelledSessionLoad(source, signal.reason));
        },
      };
      this.#queue.push(queued);
      signal.addEventListener("abort", queued.onAbort, { once: true });
      if (signal.aborted) queued.onAbort();
    });
  }

  #createRelease(): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      while (this.#queue.length > 0) {
        const queued = this.#queue.shift();
        if (!queued) break;
        queued.signal.removeEventListener("abort", queued.onAbort);
        if (queued.signal.aborted) {
          queued.reject(
            cancelledSessionLoad(queued.source, queued.signal.reason),
          );
          continue;
        }
        queued.resolve(this.#createRelease());
        return;
      }
      this.#activeLoads--;
    };
  }
}

function getMetadataHierarchy(
  metadata: CloudMetadata,
  source: string,
): Map<string, PocNodeDescriptor> {
  const nodes = new Map<string, PocNodeDescriptor>();
  for (const [name, pointCount] of metadata.hierarchy ?? []) {
    if (nodes.has(name)) {
      throw new PointCloudLoadError(
        "hierarchy",
        source,
        `POC hierarchy contains duplicate node ${name}.`,
      );
    }
    nodes.set(name, {
      name,
      pointCount,
      childMask: 0,
      hasChildren: false,
    });
  }
  for (const node of nodes.values()) {
    if (node.name === "r") continue;
    const parentName = node.name.slice(0, -1);
    const parent = nodes.get(parentName);
    if (!parent) {
      throw new PointCloudLoadError(
        "hierarchy",
        source,
        `POC hierarchy node ${node.name} has no parent.`,
      );
    }
    const childIndex = Number(node.name.at(-1));
    parent.childMask |= 1 << childIndex;
    parent.hasChildren = true;
  }
  return nodes;
}

function getPocPathGroups(name: string, hierarchyStepSize: number): string[] {
  const indices = name.slice(1);
  const groupCount = Math.floor(indices.length / hierarchyStepSize);
  return Array.from({ length: groupCount }, (_, index) =>
    indices.slice(index * hierarchyStepSize, (index + 1) * hierarchyStepSize),
  );
}

function getPocPointsPath(context: PocLoadContext, name: string): URL {
  if (!versionAtLeast(context.metadata.version, 1, 5)) {
    return new URL(`${name}${context.extension}`, context.octreeUrl);
  }
  const groups = getPocPathGroups(name, context.hierarchyStepSize);
  const directory = new URL("r/", context.octreeUrl);
  return new URL(
    `${groups.length ? `${groups.join("/")}/` : ""}${name}${context.extension}`,
    directory,
  );
}

function getPocHierarchyPath(context: PocLoadContext, name: string): URL {
  const groups = getPocPathGroups(name, context.hierarchyStepSize);
  const directory = new URL("r/", context.octreeUrl);
  return new URL(
    `${groups.length ? `${groups.join("/")}/` : ""}${name}.hrc`,
    directory,
  );
}

function getPocChildBounds(bounds: THREE.Box3, childIndex: number): THREE.Box3 {
  const min = bounds.min.clone();
  const max = bounds.max.clone();
  const size = max.clone().sub(min);
  if (childIndex & 1) min.z += size.z / 2;
  else max.z -= size.z / 2;
  if (childIndex & 2) min.y += size.y / 2;
  else max.y -= size.y / 2;
  if (childIndex & 4) min.x += size.x / 2;
  else max.x -= size.x / 2;
  return new THREE.Box3(min, max);
}

function setNodeGeometryBounds(
  geometry: THREE.BufferGeometry,
  bounds: THREE.Box3,
  rootOffset: THREE.Vector3,
): void {
  const localBounds = new THREE.Box3(
    bounds.min.clone().sub(rootOffset),
    bounds.max.clone().sub(rootOffset),
  );
  geometry.boundingBox = localBounds;
  geometry.boundingSphere = localBounds.getBoundingSphere(new THREE.Sphere());
}

async function loadPocNode(
  context: PocLoadContext,
  descriptor: PocNodeDescriptor,
  level: number,
  bounds: THREE.Box3,
  signal: AbortSignal,
  parentSignal?: AbortSignal,
  controller = new AbortController(),
  onDispose?: (pointCloud: LoadedPointCloud) => void,
  parentNode?: LoadedPointCloud,
): Promise<LoadedPointCloud> {
  checkCancelled(signal, descriptor.name);
  let stage: PointCloudLoadErrorStage = "points";
  const asset = assetUrl(
    "points",
    getPocPointsPath(context, descriptor.name),
    context.options,
  );
  let geometry: THREE.BufferGeometry | undefined;
  let material: THREE.PointsMaterial | undefined;
  let succeeded = false;
  try {
    let pointData: PointData;
    if (descriptor.pointCount === 0) {
      pointData = { geometry: new THREE.BufferGeometry(), pointCount: 0 };
    } else {
      const pointBuffer = await fetchArrayBuffer(asset, "points", signal);
      const lasFormat =
        context.metadata.pointAttributes === "LAS" ||
        context.metadata.pointAttributes === "LAZ";
      if (context.metadata.pointAttributes === "LAZ") {
        stage = "decoder";
        const workerUrl = assetUrl(
          "decoder",
          new URL(
            /* @vite-ignore */ "./workers/LASLAZWorker.js",
            import.meta.url,
          ),
          context.options,
        );
        const decoded = await decodeLaz(pointBuffer, workerUrl, signal);
        pointData = parseLasPoints(
          decoded.buffer,
          decoded.header,
          context.rootOffset,
          asset.href,
        );
      } else if (lasFormat) {
        const header = parseLasHeader(pointBuffer, asset.href);
        pointData = parseLasPoints(
          pointBuffer,
          header,
          context.rootOffset,
          asset.href,
        );
      } else {
        const nodeOffset = bounds.min.clone().sub(context.rootOffset);
        pointData = parseBinaryPoints(
          pointBuffer,
          context.metadata,
          asset.href,
          nodeOffset,
        );
      }
      if (
        descriptor.pointCount !== undefined &&
        pointData.pointCount !== descriptor.pointCount
      ) {
        throw new PointCloudLoadError(
          "hierarchy",
          asset.href,
          `Hierarchy declares ${descriptor.pointCount} points for node ${descriptor.name} but node data contains ${pointData.pointCount}.`,
        );
      }
    }
    geometry = pointData.geometry;
    setNodeGeometryBounds(geometry, bounds, context.rootOffset);
    material = new THREE.PointsMaterial({
      size: 1,
      vertexColors: geometry.hasAttribute("color"),
    });
    const pointCloud = new LoadedPointCloud(
      geometry,
      material,
      pointData.pointCount,
      "poc",
      new THREE.Vector3(),
      controller,
      onDispose,
      level,
      descriptor.hasChildren,
      (childSignal, parent) =>
        loadPocChildren(
          context,
          descriptor,
          level,
          bounds,
          childSignal,
          parent,
        ),
      parentSignal,
      parentNode,
    );
    pointCloud.name = descriptor.name;
    succeeded = true;
    return pointCloud;
  } catch (error) {
    if (signal.aborted) {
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
      `Failed to load POC node ${descriptor.name} during ${stage}: ${asset.href}`,
      { cause: error },
    );
  } finally {
    if (!succeeded) {
      geometry?.dispose();
      material?.dispose();
    }
  }
}

async function loadPocChildren(
  context: PocLoadContext,
  descriptor: PocNodeDescriptor,
  level: number,
  bounds: THREE.Box3,
  signal: AbortSignal,
  parent: LoadedPointCloud,
): Promise<LoadedPointCloud[]> {
  checkCancelled(signal, descriptor.name);
  if (!descriptor.hasChildren) return [];
  const modernHierarchy = versionAtLeast(context.metadata.version, 1, 5);
  if (modernHierarchy && level > 0 && level % context.hierarchyStepSize === 0) {
    const hierarchyUrl = assetUrl(
      "hierarchy",
      getPocHierarchyPath(context, descriptor.name),
      context.options,
    );
    const loadHierarchyPage = async (): Promise<void> => {
      const hierarchyBuffer = await fetchArrayBuffer(
        hierarchyUrl,
        "hierarchy",
        signal,
      );
      const hierarchyNodes = parseHierarchy(
        hierarchyBuffer,
        descriptor.name,
        hierarchyUrl.href,
      );
      const hierarchyRoot = hierarchyNodes.get(descriptor.name);
      if (
        !hierarchyRoot ||
        (descriptor.pointCount !== undefined &&
          hierarchyRoot.pointCount !== descriptor.pointCount)
      ) {
        throw new PointCloudLoadError(
          "hierarchy",
          hierarchyUrl.href,
          `POC hierarchy page does not match node ${descriptor.name}.`,
        );
      }
      for (const [name, node] of hierarchyNodes) {
        context.hierarchyNodes.set(name, node);
      }
    };
    if (context.nodeLoadScheduler) {
      await context.nodeLoadScheduler.run(
        signal,
        hierarchyUrl.href,
        loadHierarchyPage,
      );
    } else {
      await loadHierarchyPage();
    }
  }

  const children = [...context.hierarchyNodes.values()].filter(
    (node) =>
      node.name.length === descriptor.name.length + 1 &&
      node.name.startsWith(descriptor.name),
  );
  if (children.length === 0) {
    throw new PointCloudLoadError(
      "hierarchy",
      descriptor.name,
      `POC hierarchy has no children for node ${descriptor.name}.`,
    );
  }

  const operationController = new AbortController();
  const forwardAbort = (): void => operationController.abort(signal.reason);
  signal.addEventListener("abort", forwardAbort, { once: true });
  const childLoads = children.map(async (child) => {
    const childIndex = Number(child.name.at(-1));
    const childBounds = getPocChildBounds(bounds, childIndex);
    const loadChild = (): Promise<LoadedPointCloud> =>
      loadPocNode(
        context,
        child,
        level + 1,
        childBounds,
        operationController.signal,
        signal,
        undefined,
        undefined,
        parent,
      );
    return context.nodeLoadScheduler
      ? context.nodeLoadScheduler.run(
          operationController.signal,
          child.name,
          loadChild,
        )
      : loadChild();
  });
  try {
    const childrenLoaded = await Promise.all(childLoads);
    checkCancelled(signal, descriptor.name);
    return childrenLoaded;
  } catch (error) {
    operationController.abort(error);
    const results = await Promise.allSettled(childLoads);
    for (const result of results) {
      if (result.status === "fulfilled") result.value.dispose();
    }
    if (signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        descriptor.name,
        "Point-cloud node loading was cancelled.",
        { cause: error },
      );
    }
    throw error;
  } finally {
    signal.removeEventListener("abort", forwardAbort);
  }
}

async function loadPocPointCloud(
  source: string | URL,
  options: PointCloudLoadOptions = {},
  onDispose?: (pointCloud: LoadedPointCloud) => void,
  nodeLoadScheduler?: NodeLoadScheduler,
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
    const modernHierarchy = versionAtLeast(metadata.version, 1, 5);
    if (
      modernHierarchy &&
      (!Number.isSafeInteger(metadata.hierarchyStepSize) ||
        Number(metadata.hierarchyStepSize) < 1)
    ) {
      throw new PointCloudLoadError(
        "metadata",
        metadataUrl.href,
        "POC metadata has an invalid hierarchy step size.",
      );
    }
    const rootBounds = new THREE.Box3(
      readBounds(metadata).min,
      readBounds(metadata).max,
    );
    const rootOffset = rootBounds.min.clone();
    const octreeUrl = new URL(
      `${metadata.octreeDir.replace(/\/?$/, "/")}`,
      metadataUrl,
    );
    const lasFormat =
      metadata.pointAttributes === "LAS" || metadata.pointAttributes === "LAZ";
    const extension =
      metadata.pointAttributes === "LAZ" ? ".laz" : lasFormat ? ".las" : ".bin";
    const hierarchyNodes = getMetadataHierarchy(metadata, metadataUrl.href);
    if (modernHierarchy) {
      stage = "hierarchy";
      asset = assetUrl(
        "hierarchy",
        getPocHierarchyPath(
          {
            metadata,
            options,
            octreeUrl,
            rootBounds,
            rootOffset,
            extension,
            hierarchyStepSize: Number(metadata.hierarchyStepSize),
            hierarchyNodes,
          },
          "r",
        ),
        options,
      );
      const hierarchyBuffer = await fetchArrayBuffer(
        asset,
        "hierarchy",
        controller.signal,
      );
      for (const [name, node] of parseHierarchy(
        hierarchyBuffer,
        "r",
        asset.href,
      )) {
        hierarchyNodes.set(name, node);
      }
    }
    const hierarchyRoot = hierarchyNodes.get("r") ?? {
      name: "r",
      pointCount: undefined,
      childMask: 0,
      hasChildren: false,
    };
    const context: PocLoadContext = {
      metadata,
      options,
      octreeUrl,
      rootBounds,
      rootOffset,
      extension,
      hierarchyStepSize: modernHierarchy
        ? Number(metadata.hierarchyStepSize)
        : 1,
      hierarchyNodes,
      nodeLoadScheduler,
    };
    stage = "points";
    const root = await loadPocNode(
      context,
      hierarchyRoot,
      0,
      rootBounds,
      controller.signal,
      undefined,
      controller,
      (cloud) => {
        options.signal?.removeEventListener("abort", forwardAbort);
        onDispose?.(cloud);
      },
    );
    root.position.copy(rootOffset);
    succeeded = true;
    return root;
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
    if (!succeeded) {
      options.signal?.removeEventListener("abort", forwardAbort);
    }
  }
}

async function loadEptPointCloud(
  metadataUrl: URL,
  options: PointCloudLoadOptions,
  onDispose?: (pointCloud: LoadedPointCloud) => void,
  nodeLoadScheduler?: NodeLoadScheduler,
): Promise<LoadedPointCloud> {
  const signal = options.signal ?? new AbortController().signal;
  checkCancelled(signal, metadataUrl.href);
  const rawMetadata = await fetchJson(metadataUrl, signal);
  const metadata = validateEptMetadata(rawMetadata, metadataUrl.href);
  const bounds = new THREE.Box3(
    new THREE.Vector3(...metadata.bounds.slice(0, 3)),
    new THREE.Vector3(...metadata.bounds.slice(3, 6)),
  );
  const hierarchyUrl = assetUrl(
    "hierarchy",
    new URL("ept-hierarchy/0-0-0-0.json", metadataUrl),
    options,
  );
  const hierarchy = await fetchEptHierarchy(hierarchyUrl, signal);
  const rootPointCount = hierarchy.get("0-0-0-0");
  if (rootPointCount === undefined || rootPointCount <= 0) {
    throw new PointCloudLoadError(
      "hierarchy",
      hierarchyUrl.href,
      "EPT root hierarchy does not declare a valid point count.",
    );
  }
  const context: EptLoadContext = {
    metadataUrl,
    metadata,
    options,
    bounds,
    hierarchy,
    extension:
      metadata.dataType === "binary"
        ? ".bin"
        : metadata.dataType === "zstandard"
          ? ".zst"
          : ".laz",
    nodeLoadScheduler,
  };
  return loadEptNode(
    context,
    { key: "0-0-0-0", pointCount: rootPointCount },
    0,
    bounds,
    signal,
    undefined,
    onDispose,
  );
}

function getEptChildren(
  context: EptLoadContext,
  key: string,
): EptNodeDescriptor[] {
  const hierarchyUrl = new URL(
    "ept-hierarchy/0-0-0-0.json",
    context.metadataUrl,
  );
  return getSpatialChildKeys(key, hierarchyUrl.href)
    .map((childKey) => ({
      key: childKey,
      pointCount: context.hierarchy.get(childKey) ?? 0,
    }))
    .filter((child) => child.pointCount !== 0);
}

async function resolveEptNode(
  context: EptLoadContext,
  descriptor: EptNodeDescriptor,
  signal: AbortSignal,
): Promise<EptNodeDescriptor> {
  if (descriptor.pointCount !== -1) return descriptor;
  const hierarchyUrl = assetUrl(
    "hierarchy",
    new URL(`ept-hierarchy/${descriptor.key}.json`, context.metadataUrl),
    context.options,
  );
  const page = await fetchEptHierarchy(hierarchyUrl, signal);
  for (const [key, count] of page) context.hierarchy.set(key, count);
  const pointCount = page.get(descriptor.key);
  if (pointCount === undefined || pointCount <= 0) {
    throw new PointCloudLoadError(
      "hierarchy",
      hierarchyUrl.href,
      `EPT hierarchy page does not declare node ${descriptor.key}.`,
    );
  }
  return { key: descriptor.key, pointCount };
}

async function decodeEptNode(
  context: EptLoadContext,
  descriptor: EptNodeDescriptor,
  bounds: THREE.Box3,
  signal: AbortSignal,
): Promise<DecodedRoot> {
  let stage: PointCloudLoadErrorStage = "points";
  const pointsUrl = assetUrl(
    "points",
    new URL(
      `ept-data/${descriptor.key}${context.extension}`,
      context.metadataUrl,
    ),
    context.options,
  );
  try {
    const pointBuffer = await fetchArrayBuffer(pointsUrl, "points", signal);
    const origin = bounds.min.toArray();
    const extents = bounds.getSize(new THREE.Vector3()).toArray();
    let decoded: DecodedRoot;
    if (context.metadata.dataType === "laszip") {
      stage = "decoder";
      const workerUrl = assetUrl(
        "decoder",
        new URL(
          /* @vite-ignore */ "./workers/CopcDecoderWorker.js",
          import.meta.url,
        ),
        context.options,
      );
      const wasmUrl = assetUrl(
        "decoder",
        new URL("laz-perf.wasm", workerUrl),
        context.options,
      );
      decoded = await decodeInWorker(
        workerUrl,
        {
          format: "ept",
          buffer: pointBuffer,
          mins: origin,
          extents,
          wasmUrl: wasmUrl.href,
        },
        [pointBuffer],
        signal,
        pointsUrl.href,
        "decoder",
      );
    } else {
      const workerUrl = assetUrl(
        "decoder",
        context.metadata.dataType === "binary"
          ? new URL(
              /* @vite-ignore */ "./workers/EPTDecoderWorker.js",
              import.meta.url,
            )
          : new URL(
              /* @vite-ignore */ "./workers/EPTZstandardDecoderWorker.js",
              import.meta.url,
            ),
        context.options,
      );
      decoded = await decodeInWorker(
        workerUrl,
        {
          buffer: pointBuffer,
          schema: context.metadata.schema,
          mins: origin,
          zstandard: context.metadata.dataType === "zstandard",
        },
        [pointBuffer],
        signal,
        pointsUrl.href,
        context.metadata.dataType === "binary" ? "points" : "decoder",
      );
    }
    if (decoded.pointCount !== descriptor.pointCount) {
      throw new PointCloudLoadError(
        "hierarchy",
        pointsUrl.href,
        `EPT hierarchy declares ${descriptor.pointCount} points for node ${descriptor.key} but node data contains ${decoded.pointCount}.`,
      );
    }
    return decoded;
  } catch (error) {
    if (signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        pointsUrl.href,
        "Point-cloud loading was cancelled.",
        { cause: error },
      );
    }
    if (error instanceof PointCloudLoadError) throw error;
    throw new PointCloudLoadError(
      stage,
      pointsUrl.href,
      `Failed to load EPT node ${descriptor.key} during ${stage}: ${pointsUrl.href}`,
      { cause: error },
    );
  }
}

async function loadEptNode(
  context: EptLoadContext,
  descriptor: EptNodeDescriptor,
  level: number,
  parentBounds: THREE.Box3,
  parentSignal: AbortSignal,
  parentNode?: LoadedPointCloud,
  onDispose?: (pointCloud: LoadedPointCloud) => void,
): Promise<LoadedPointCloud> {
  checkCancelled(parentSignal, context.metadataUrl.href);
  const controller = new AbortController();
  const forwardAbort = (): void => controller.abort(parentSignal.reason);
  parentSignal.addEventListener("abort", forwardAbort, { once: true });
  let geometry: THREE.BufferGeometry | undefined;
  let material: THREE.PointsMaterial | undefined;
  let succeeded = false;
  try {
    const resolved = await resolveEptNode(
      context,
      descriptor,
      controller.signal,
    );
    const bounds = getSpatialNodeBounds(
      context.bounds,
      resolved.key,
      context.metadataUrl.href,
    );
    const decoded = await decodeEptNode(
      context,
      resolved,
      bounds,
      controller.signal,
    );
    geometry = createDecodedGeometry(decoded);
    const extents = bounds.getSize(new THREE.Vector3());
    const localBounds = new THREE.Box3(new THREE.Vector3(), extents);
    geometry.boundingBox = localBounds;
    geometry.boundingSphere = localBounds.getBoundingSphere(new THREE.Sphere());
    material = new THREE.PointsMaterial({
      size: 1,
      vertexColors: geometry.hasAttribute("color"),
    });
    const children = getEptChildren(context, resolved.key);
    const offset =
      level === 0 ? bounds.min : bounds.min.clone().sub(parentBounds.min);
    const pointCloud = new LoadedPointCloud(
      geometry,
      material,
      resolved.pointCount,
      "ept",
      offset,
      controller,
      onDispose,
      level,
      children.length > 0,
      (signal, parent) =>
        loadEptChildren(context, resolved, level, bounds, signal, parent),
      parentSignal,
      parentNode,
    );
    pointCloud.name = resolved.key;
    succeeded = true;
    return pointCloud;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        context.metadataUrl.href,
        "Point-cloud loading was cancelled.",
        { cause: error },
      );
    }
    if (error instanceof PointCloudLoadError) throw error;
    throw new PointCloudLoadError(
      "points",
      context.metadataUrl.href,
      `Failed to load EPT node ${descriptor.key}.`,
      { cause: error },
    );
  } finally {
    parentSignal.removeEventListener("abort", forwardAbort);
    if (!succeeded) {
      geometry?.dispose();
      material?.dispose();
    }
  }
}

async function loadEptChildren(
  context: EptLoadContext,
  descriptor: EptNodeDescriptor,
  level: number,
  bounds: THREE.Box3,
  signal: AbortSignal,
  parent: LoadedPointCloud,
): Promise<LoadedPointCloud[]> {
  const children = getEptChildren(context, descriptor.key);
  if (children.length === 0) return [];
  const operationController = new AbortController();
  const forwardAbort = (): void => operationController.abort(signal.reason);
  signal.addEventListener("abort", forwardAbort, { once: true });
  const childLoads = children.map((child) => {
    const loadChild = (): Promise<LoadedPointCloud> =>
      loadEptNode(
        context,
        child,
        level + 1,
        bounds,
        operationController.signal,
        parent,
      );
    return context.nodeLoadScheduler
      ? context.nodeLoadScheduler.run(
          operationController.signal,
          child.key,
          loadChild,
        )
      : loadChild();
  });
  try {
    const loaded = await Promise.all(childLoads);
    checkCancelled(signal, descriptor.key);
    return loaded;
  } catch (error) {
    operationController.abort(error);
    const results = await Promise.allSettled(childLoads);
    for (const result of results) {
      if (result.status === "fulfilled") result.value.dispose();
    }
    if (signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        descriptor.key,
        "Point-cloud node loading was cancelled.",
        { cause: error },
      );
    }
    throw error;
  } finally {
    signal.removeEventListener("abort", forwardAbort);
  }
}

async function loadCopcPointCloud(
  sourceUrl: URL,
  options: PointCloudLoadOptions,
  onDispose?: (pointCloud: LoadedPointCloud) => void,
  nodeLoadScheduler?: NodeLoadScheduler,
): Promise<LoadedPointCloud> {
  const asset = assetUrl("points", sourceUrl, options);
  const workerUrl = assetUrl(
    "decoder",
    new URL(
      /* @vite-ignore */ "./workers/CopcDecoderWorker.js",
      import.meta.url,
    ),
    options,
  );
  const wasmUrl = assetUrl(
    "decoder",
    new URL("laz-perf.wasm", workerUrl),
    options,
  );
  const context: CopcLoadContext = {
    asset,
    options,
    workerUrl,
    wasmUrl,
    nodeLoadScheduler,
  };
  const signal = options.signal ?? new AbortController().signal;
  checkCancelled(signal, asset.href);
  return loadCopcNode(
    context,
    { key: "0-0-0-0" },
    0,
    new THREE.Box3(),
    signal,
    undefined,
    onDispose,
  );
}

interface CopcLoadContext {
  asset: URL;
  options: PointCloudLoadOptions;
  workerUrl: URL;
  wasmUrl: URL;
  nodeLoadScheduler?: NodeLoadScheduler;
  bounds?: THREE.Box3;
}

function getCopcChildren(
  children: CopcNodeDescriptor[] | undefined,
  parentKey: string,
  source: string,
): CopcNodeDescriptor[] {
  if (!Array.isArray(children)) {
    throw new PointCloudLoadError(
      "hierarchy",
      source,
      `COPC hierarchy returned invalid children for node ${parentKey}.`,
    );
  }
  const validChildren = getSpatialChildKeys(parentKey, source);
  return children.map((child) => {
    if (
      !isRecord(child) ||
      typeof child.key !== "string" ||
      !validChildren.includes(child.key) ||
      (child.pointCount !== undefined &&
        (!Number.isSafeInteger(child.pointCount) || child.pointCount < 0))
    ) {
      throw new PointCloudLoadError(
        "hierarchy",
        source,
        `COPC hierarchy returned an invalid child for node ${parentKey}.`,
      );
    }
    if (
      child.page !== undefined &&
      (!isRecord(child.page) ||
        !Number.isSafeInteger(child.page.pageOffset) ||
        !Number.isSafeInteger(child.page.pageLength) ||
        child.page.pageOffset < 0 ||
        child.page.pageLength <= 0)
    ) {
      throw new PointCloudLoadError(
        "hierarchy",
        source,
        `COPC hierarchy returned an invalid page for node ${child.key}.`,
      );
    }
    return {
      key: child.key,
      pointCount: child.pointCount,
      page:
        child.page === undefined
          ? undefined
          : {
              pageOffset: child.page.pageOffset,
              pageLength: child.page.pageLength,
            },
    };
  });
}

async function loadCopcNode(
  context: CopcLoadContext,
  descriptor: CopcNodeDescriptor,
  level: number,
  parentBounds: THREE.Box3,
  parentSignal: AbortSignal,
  parentNode?: LoadedPointCloud,
  onDispose?: (pointCloud: LoadedPointCloud) => void,
): Promise<LoadedPointCloud> {
  checkCancelled(parentSignal, context.asset.href);
  const controller = new AbortController();
  const forwardAbort = (): void => controller.abort(parentSignal.reason);
  parentSignal.addEventListener("abort", forwardAbort, { once: true });
  let geometry: THREE.BufferGeometry | undefined;
  let material: THREE.PointsMaterial | undefined;
  let succeeded = false;
  try {
    const decoded = await decodeInWorker(
      context.workerUrl,
      {
        format: "copc",
        nodeKey: descriptor.key,
        hierarchyPage: descriptor.page,
        wasmUrl: context.wasmUrl.href,
      },
      [],
      controller.signal,
      context.asset.href,
      "decoder",
      context.asset,
    );
    if (
      !decoded.origin ||
      !decoded.extents ||
      decoded.origin.length !== 3 ||
      decoded.extents.length !== 3 ||
      ![...decoded.origin, ...decoded.extents].every(Number.isFinite) ||
      decoded.extents.some((extent) => extent <= 0)
    ) {
      throw new PointCloudLoadError(
        "metadata",
        context.asset.href,
        `COPC decoder returned invalid bounds for node ${descriptor.key}.`,
      );
    }
    if (!context.bounds) {
      if (level !== 0) {
        throw new PointCloudLoadError(
          "metadata",
          context.asset.href,
          "COPC root bounds are not available.",
        );
      }
      context.bounds = new THREE.Box3(
        new THREE.Vector3(...decoded.origin),
        new THREE.Vector3(
          decoded.origin[0] + decoded.extents[0],
          decoded.origin[1] + decoded.extents[1],
          decoded.origin[2] + decoded.extents[2],
        ),
      );
    }
    const bounds = getSpatialNodeBounds(
      context.bounds,
      descriptor.key,
      context.asset.href,
    );
    const extents = bounds.getSize(new THREE.Vector3()).toArray();
    if (
      decoded.origin.some(
        (origin, axis) => Math.abs(origin - bounds.min.toArray()[axis]) > 1e-6,
      ) ||
      decoded.extents.some(
        (extent, axis) => Math.abs(extent - extents[axis]) > 1e-6,
      )
    ) {
      throw new PointCloudLoadError(
        "metadata",
        context.asset.href,
        `COPC decoder returned inconsistent bounds for node ${descriptor.key}.`,
      );
    }
    if (
      descriptor.pointCount !== undefined &&
      decoded.pointCount !== descriptor.pointCount
    ) {
      throw new PointCloudLoadError(
        "hierarchy",
        context.asset.href,
        `COPC hierarchy declares ${descriptor.pointCount} points for node ${descriptor.key} but node data contains ${decoded.pointCount}.`,
      );
    }
    geometry = createDecodedGeometry(decoded);
    const localBounds = new THREE.Box3(
      new THREE.Vector3(),
      new THREE.Vector3(...extents),
    );
    geometry.boundingBox = localBounds;
    geometry.boundingSphere = localBounds.getBoundingSphere(new THREE.Sphere());
    material = new THREE.PointsMaterial({
      size: 1,
      vertexColors: geometry.hasAttribute("color"),
    });
    const children = getCopcChildren(
      decoded.children,
      descriptor.key,
      context.asset.href,
    );
    const offset =
      level === 0 ? bounds.min : bounds.min.clone().sub(parentBounds.min);
    const pointCloud = new LoadedPointCloud(
      geometry,
      material,
      decoded.pointCount,
      "copc",
      offset,
      controller,
      onDispose,
      level,
      children.length > 0,
      (signal, parent) =>
        loadCopcChildren(context, children, level, bounds, signal, parent),
      parentSignal,
      parentNode,
    );
    pointCloud.name = descriptor.key;
    succeeded = true;
    return pointCloud;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        context.asset.href,
        "Point-cloud loading was cancelled.",
        { cause: error },
      );
    }
    if (error instanceof PointCloudLoadError) throw error;
    throw new PointCloudLoadError(
      "decoder",
      context.asset.href,
      `Failed to load COPC node ${descriptor.key}.`,
      { cause: error },
    );
  } finally {
    parentSignal.removeEventListener("abort", forwardAbort);
    if (!succeeded) {
      geometry?.dispose();
      material?.dispose();
    }
  }
}

async function loadCopcChildren(
  context: CopcLoadContext,
  children: CopcNodeDescriptor[],
  level: number,
  bounds: THREE.Box3,
  signal: AbortSignal,
  parent: LoadedPointCloud,
): Promise<LoadedPointCloud[]> {
  if (children.length === 0) return [];
  const operationController = new AbortController();
  const forwardAbort = (): void => operationController.abort(signal.reason);
  signal.addEventListener("abort", forwardAbort, { once: true });
  const childLoads = children.map((child) => {
    const loadChild = (): Promise<LoadedPointCloud> =>
      loadCopcNode(
        context,
        child,
        level + 1,
        bounds,
        operationController.signal,
        parent,
      );
    return context.nodeLoadScheduler
      ? context.nodeLoadScheduler.run(
          operationController.signal,
          child.key,
          loadChild,
        )
      : loadChild();
  });
  try {
    const loaded = await Promise.all(childLoads);
    checkCancelled(signal, context.asset.href);
    return loaded;
  } catch (error) {
    operationController.abort(error);
    const results = await Promise.allSettled(childLoads);
    for (const result of results) {
      if (result.status === "fulfilled") result.value.dispose();
    }
    if (signal.aborted) {
      throw new PointCloudLoadError(
        "cancelled",
        context.asset.href,
        "Point-cloud node loading was cancelled.",
        { cause: error },
      );
    }
    throw error;
  } finally {
    signal.removeEventListener("abort", forwardAbort);
  }
}

async function loadPointCloudInternal(
  source: string | URL,
  options: PointCloudLoadOptions = {},
  onDispose?: (pointCloud: LoadedPointCloud) => void,
  nodeLoadScheduler?: NodeLoadScheduler,
): Promise<LoadedPointCloud> {
  const url = source instanceof URL ? source : new URL(source, location.href);
  const path = url.pathname.toLowerCase();
  if (path.endsWith("cloud.js"))
    return loadPocPointCloud(url, options, onDispose, nodeLoadScheduler);
  if (path.endsWith("ept.json"))
    return loadEptPointCloud(url, options, onDispose, nodeLoadScheduler);
  if (path.endsWith(".copc.laz"))
    return loadCopcPointCloud(url, options, onDispose, nodeLoadScheduler);
  throw new PointCloudLoadError(
    "unsupported-format",
    url.href,
    "Supported formats are POC cloud.js, EPT ept.json and COPC .copc.laz.",
  );
}

export async function loadPointCloud(
  source: string | URL,
  options: PointCloudLoadOptions = {},
): Promise<LoadedPointCloud> {
  return loadPointCloudInternal(source, options);
}
