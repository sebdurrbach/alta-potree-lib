/* global self */
self.onmessage = async (event) => {
  try {
    let { buffer } = event.data;
    const { schema, mins } = event.data;
    if (event.data.zstandard) {
      const zstd = await new Promise((resolve) => self.ZstdCodec.run(resolve));
      const decompressed = new zstd.Streaming().decompress(
        new Uint8Array(buffer),
      );
      buffer = decompressed.slice().buffer;
    }
    const pointSize = schema.reduce((size, dimension) => {
      if (
        !Number.isInteger(dimension.size) ||
        dimension.size < 1 ||
        !["signed", "unsigned", "float"].includes(dimension.type)
      ) {
        throw new Error(`Invalid EPT dimension: ${dimension.name}`);
      }
      return size + dimension.size;
    }, 0);
    if (!pointSize || buffer.byteLength % pointSize !== 0) {
      throw new Error(
        `EPT root data has an invalid point record length (${buffer.byteLength} bytes, ${pointSize} bytes per point).`,
      );
    }

    const dimensions = new Map();
    let offset = 0;
    for (const dimension of schema) {
      dimensions.set(dimension.name, { ...dimension, byteOffset: offset });
      offset += dimension.size;
    }
    const get = (name, view, pointOffset) => {
      const dimension = dimensions.get(name);
      if (!dimension) return undefined;
      const position = pointOffset + dimension.byteOffset;
      const littleEndian = true;
      if (dimension.type === "signed") {
        if (dimension.size === 1) return view.getInt8(position);
        if (dimension.size === 2) return view.getInt16(position, littleEndian);
        if (dimension.size === 4) return view.getInt32(position, littleEndian);
        if (dimension.size === 8)
          return Number(view.getBigInt64(position, littleEndian));
      }
      if (dimension.type === "unsigned") {
        if (dimension.size === 1) return view.getUint8(position);
        if (dimension.size === 2) return view.getUint16(position, littleEndian);
        if (dimension.size === 4) return view.getUint32(position, littleEndian);
        if (dimension.size === 8)
          return Number(view.getBigUint64(position, littleEndian));
      }
      if (dimension.type === "float") {
        if (dimension.size === 4)
          return view.getFloat32(position, littleEndian);
        if (dimension.size === 8)
          return view.getFloat64(position, littleEndian);
      }
      throw new Error(`Unsupported EPT dimension type: ${name}`);
    };

    const pointCount = buffer.byteLength / pointSize;
    if (!pointCount) throw new Error("EPT root contains no points.");
    const positions = new Float32Array(pointCount * 3);
    const colorNames = ["Red", "Green", "Blue"];
    const hasColor = colorNames.every((name) => dimensions.has(name));
    const colors = hasColor ? new Uint8Array(pointCount * 4) : undefined;
    const intensity = dimensions.has("Intensity")
      ? new Float32Array(pointCount)
      : undefined;
    const classification = dimensions.has("Classification")
      ? new Uint8Array(pointCount)
      : undefined;
    const view = new DataView(buffer);
    const coordinates = ["X", "Y", "Z"].map((name) => dimensions.get(name));
    if (coordinates.some((dimension) => !dimension)) {
      throw new Error("EPT schema must contain X, Y and Z dimensions.");
    }
    const bounds = {
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    };

    for (let point = 0; point < pointCount; point++) {
      const pointOffset = point * pointSize;
      for (let axis = 0; axis < 3; axis++) {
        const dimension = coordinates[axis];
        const raw = get(dimension.name, view, pointOffset);
        const value =
          raw * (dimension.scale ?? 1) + (dimension.offset ?? 0) - mins[axis];
        positions[point * 3 + axis] = value;
        bounds.min[axis] = Math.min(bounds.min[axis], value);
        bounds.max[axis] = Math.max(bounds.max[axis], value);
      }
      if (colors) {
        for (let channel = 0; channel < 3; channel++) {
          const value = get(colorNames[channel], view, pointOffset);
          colors[point * 4 + channel] = value > 255 ? value / 256 : value;
        }
        colors[point * 4 + 3] = 255;
      }
      if (intensity) {
        intensity[point] = get("Intensity", view, pointOffset);
      }
      if (classification) {
        classification[point] = get("Classification", view, pointOffset);
      }
    }

    const result = {
      pointCount,
      positions: positions.buffer,
      colors: colors?.buffer,
      intensity: intensity?.buffer,
      classification: classification?.buffer,
      bounds,
    };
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
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
