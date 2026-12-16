import { Vector3 } from "three";
import shader from "../../../../src/materials/shaders/pointcloud.vs?raw";
import wasmUrl from "../../../../libs/copc/laz-perf.wasm?url";
import DecoderWorker from "./decoder-worker.js?worker&inline";

export async function inspectAssets() {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error(`WASM request failed: ${response.status}`);
  const wasm = await response.arrayBuffer();
  const worker = new DecoderWorker();
  try {
    const workerResult = await new Promise((resolve, reject) => {
      worker.onmessage = (event) => resolve(event.data);
      worker.onerror = (event) => reject(new Error(event.message));
      worker.postMessage(21);
    });
    return {
      workerResult,
      validWasm: WebAssembly.validate(wasm),
      hasShader: shader.includes("void main"),
      vector: new Vector3(1, 2, 3),
    };
  } finally {
    worker.terminate();
  }
}
