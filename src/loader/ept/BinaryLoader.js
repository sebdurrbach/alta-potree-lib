
import * as THREE from "../../../libs/three.js/build/three.module.js";
import {XHRFactory} from "../../XHRFactory.js";

export class EptBinaryLoader {
	extension() {
		return '.bin';
	}

	workerPath() {
		return Potree.scriptPath + '/workers/EptBinaryDecoderWorker.js';
	}

	load(node) {
		if (node.loaded) return;

		const { Key } = window.Copc;
		const url = `${node.owner.base}/ept-data/${Key.toString(node.key)}${this.extension()}`;

		let xhr = XHRFactory.createXMLHttpRequest();
		xhr.open('GET', url, true);
		xhr.responseType = 'arraybuffer';
		xhr.overrideMimeType('text/plain; charset=x-user-defined');
		xhr.onreadystatechange = () => {
			if (xhr.readyState !== 4) return;
			if (xhr.status === 200) {
				try {
					this.parse(node, xhr.response);
				} catch (error) {
					node.failLoading(error);
				}
			} else {
				node.failLoading(new Error(`Failed to load ${url}: HTTP ${xhr.status}`));
			}
		};
		xhr.onerror = () => node.failLoading(new Error(`Failed to load ${url}: network error`));
		xhr.onabort = () => node.failLoading(new Error(`Loading ${url} was aborted`));
		xhr.ontimeout = () => node.failLoading(new Error(`Loading ${url} timed out`));

		try {
			xhr.send(null);
		}
		catch (error) {
			node.failLoading(error);
		}
	}

	parse(node, buffer) {
		const schema = node.owner.ept.schema;
		const getDimension = (name) => {
			const dimension = schema.find((entry) => entry.name === name);
			if (!dimension) throw new Error(`Missing EPT coordinate dimension ${name}`);
			return dimension;
		};
		const coordinates = ['X', 'Y', 'Z'].map(getDimension);
		const message = {
			buffer,
			schema,
			scale: new THREE.Vector3(...coordinates.map((dimension) => dimension.scale ?? 1)),
			offset: new THREE.Vector3(...coordinates.map((dimension) => dimension.offset ?? 0)),
			mins: node.bounds.slice(0, 3)
		};
		let workerPath = this.workerPath();
		let worker = Potree.workerPool.getWorker(workerPath);
		let settled = false;
		const clearHandlers = () => {
			worker.onmessage = null;
			worker.onerror = null;
			worker.onmessageerror = null;
		};
		const fail = (error) => {
			if (settled) return;
			settled = true;
			clearHandlers();
			worker.terminate();
			node.failLoading(error);
		};

		worker.onerror = (event) => {
			event.preventDefault();
			fail(new Error(`Failed to decode ${node.name}: ${event.message || 'worker error'}`));
		};
		worker.onmessageerror = () => fail(new Error(`Failed to decode ${node.name}: invalid worker message`));
		worker.onmessage = (event) => {
			if (settled) return;
			try {
				let g = new THREE.BufferGeometry();
				let numPoints = event.data.numPoints;

				let position = new Float32Array(event.data.position);
				g.setAttribute('position', new THREE.BufferAttribute(position, 3));

				let indices = new Uint8Array(event.data.indices);
				g.setAttribute('indices', new THREE.BufferAttribute(indices, 4));

				if (event.data.color) {
					let color = new Uint8Array(event.data.color);
					g.setAttribute('rgba', new THREE.BufferAttribute(color, 4, true));
				}
				if (event.data.intensity) {
					let intensity = new Float32Array(event.data.intensity);
					g.setAttribute('intensity',
							new THREE.BufferAttribute(intensity, 1));
				}
				if (event.data.classification) {
					let classification = new Uint8Array(event.data.classification);
					g.setAttribute('classification',
							new THREE.BufferAttribute(classification, 1));
				}
				if (event.data.returnNumber) {
					let returnNumber = new Uint8Array(event.data.returnNumber);
					g.setAttribute('return number',
							new THREE.BufferAttribute(returnNumber, 1));
				}
				if (event.data.numberOfReturns) {
					let numberOfReturns = new Uint8Array(event.data.numberOfReturns);
					g.setAttribute('number of returns',
							new THREE.BufferAttribute(numberOfReturns, 1));
				}
				if (event.data.pointSourceId) {
					let pointSourceId = new Uint16Array(event.data.pointSourceId);
					g.setAttribute('source id',
							new THREE.BufferAttribute(pointSourceId, 1));
				}

				g.attributes.indices.normalized = true;

				let tightBoundingBox = new THREE.Box3(
					new THREE.Vector3().fromArray(event.data.tightBoundingBox.min),
					new THREE.Vector3().fromArray(event.data.tightBoundingBox.max)
				);

				settled = true;
				clearHandlers();
				node.doneLoading(
						g,
						tightBoundingBox,
						numPoints,
						new THREE.Vector3(...event.data.mean));

				Potree.workerPool.returnWorker(workerPath, worker);
			} catch (error) {
				fail(error);
			}
		};

		try {
			worker.postMessage(message, [message.buffer]);
		} catch (error) {
			fail(error);
		}
	}
};

