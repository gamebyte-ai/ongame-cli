import * as THREE from "three";
var __vfxModule = (function(exports) {

Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region \0rolldown/runtime.js
	var __create = Object.create;
	var __defProp = Object.defineProperty;
	var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
	var __getOwnPropNames = Object.getOwnPropertyNames;
	var __getProtoOf = Object.getPrototypeOf;
	var __hasOwnProp = Object.prototype.hasOwnProperty;
	var __copyProps = (to, from, except, desc) => {
		if (from && typeof from === "object" || typeof from === "function") {
			for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) {
					__defProp(to, key, {
						get: ((k) => from[k]).bind(null, key),
						enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
					});
				}
			}
		}
		return to;
	};
	var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
		value: mod,
		enumerable: true
	}) : target, mod));

//#endregion
//#region src/effects/impact-frame-subjects.js
	function createImpactSubjectRenderer(T) {
		let binding = null, target = null, disposed = false;
		const scene = new T.Scene();
		scene.background = new T.Color(0);
		const proxies = /* @__PURE__ */ new Map(), materialPool = /* @__PURE__ */ new Map();
		const empty = new T.MeshBasicMaterial({ visible: false });
		const roots = /* @__PURE__ */ new Set(), seen = /* @__PURE__ */ new Set();
		const frustum = new T.Frustum(), projScreen = new T.Matrix4(), sphere = new T.Sphere(), viewPos = new T.Vector3();
		const selSources = [], selMapped = [], occSources = [], occMapped = [];
		const subjBounds = [];
		function releaseProxy(proxy) {
			proxy.removeFromParent();
			proxy.dispose?.();
		}
		function clear() {
			for (const proxy of proxies.values()) releaseProxy(proxy);
			proxies.clear();
			for (const material of materialPool.values()) material.dispose();
			materialPool.clear();
		}
		function unsupported(source, material) {
			return source.isBatchedMesh || material.isShaderMaterial || material.isRawShaderMaterial || material.displacementMap || material.onBeforeCompile !== T.Material.prototype.onBeforeCompile || material.transparent && material.alphaTest <= 0 || material.alphaHash || material.stencilWrite;
		}
		function poolKey(material, selected) {
			const hasRgbCut = !!(material.map || material.vertexColors);
			return (selected ? "1" : "0") + "|" + (hasRgbCut ? "1" : "0") + "|" + (material.map?.uuid ?? "") + "|" + (material.alphaMap?.uuid ?? "") + "|" + material.alphaTest + "|" + material.opacity + "|" + material.side + "|" + (material.vertexColors ? "1" : "0") + "|" + (material.polygonOffset ? "1" : "0") + "|" + material.polygonOffsetFactor + "|" + material.polygonOffsetUnits + "|" + (material.depthTest ? "1" : "0") + "|" + (material.depthWrite ? "1" : "0") + "|" + material.depthFunc + "|" + (material.colorWrite ? "1" : "0");
		}
		function maskMaterial(source, material, selected) {
			if (!material?.visible) return empty;
			if (!selected && material.transparent && material.alphaTest <= 0) return empty;
			if (unsupported(source, material)) throw new Error("ImpactFramePass: " + (source.name || source.type) + " needs an external subject mask. Custom vertex shaders, blended transparency, displacement, stencil-writing and alpha-hash are not supported by setSubjects(). Use setSubjectMask(texture).");
			const clips = material.clippingPlanes;
			if (!clips || clips.length === 0) {
				const key = poolKey(material, selected);
				let result = materialPool.get(key);
				if (!result) {
					const hasRgbCut = !!(material.map || material.vertexColors);
					result = new T.MeshBasicMaterial({
						color: selected ? 16777215 : 0,
						toneMapped: false,
						fog: false,
						map: material.map ?? null,
						alphaMap: material.alphaMap ?? null,
						alphaTest: material.alphaTest,
						opacity: material.opacity,
						vertexColors: material.vertexColors,
						side: material.side,
						polygonOffset: material.polygonOffset,
						polygonOffsetFactor: material.polygonOffsetFactor,
						polygonOffsetUnits: material.polygonOffsetUnits,
						depthTest: material.depthTest,
						depthWrite: material.depthWrite,
						depthFunc: material.depthFunc,
						colorWrite: material.colorWrite
					});
					if (hasRgbCut) {
						result.onBeforeCompile = (shader) => {
							shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight = diffuse;\n#include <opaque_fragment>");
						};
						result.customProgramCacheKey = () => "impact-subject-mask-v2";
					}
					materialPool.set(key, result);
				}
				return result;
			}
			const clipKey = material.uuid + (selected ? "|1" : "|0");
			let result = materialPool.get(clipKey);
			if (!result) {
				result = new T.MeshBasicMaterial({
					color: selected ? 16777215 : 0,
					toneMapped: false,
					fog: false
				});
				result.onBeforeCompile = (shader) => {
					shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight = diffuse;\n#include <opaque_fragment>");
				};
				result.customProgramCacheKey = () => "impact-subject-mask-v2";
				materialPool.set(clipKey, result);
			}
			const signature = [
				material.map?.uuid,
				material.alphaMap?.uuid,
				material.alphaTest > 0,
				material.side,
				material.vertexColors,
				clips.length,
				material.clipIntersection
			].join("|");
			if (result.userData.signature !== signature) {
				result.userData.signature = signature;
				result.needsUpdate = true;
			}
			result.map = material.map ?? null;
			result.alphaMap = material.alphaMap ?? null;
			result.alphaTest = material.alphaTest;
			result.opacity = material.opacity;
			result.vertexColors = material.vertexColors;
			result.side = material.side;
			result.clippingPlanes = clips;
			result.clipIntersection = material.clipIntersection;
			result.polygonOffset = material.polygonOffset;
			result.polygonOffsetFactor = material.polygonOffsetFactor;
			result.polygonOffsetUnits = material.polygonOffsetUnits;
			result.depthTest = material.depthTest;
			result.depthWrite = material.depthWrite;
			result.depthFunc = material.depthFunc;
			result.colorWrite = material.colorWrite;
			return result;
		}
		function hasActiveMorphs(source) {
			const inf = source.morphTargetInfluences;
			if (!inf || !inf.length) return false;
			for (let i = 0; i < inf.length; i++) if (inf[i] !== 0) return true;
			return false;
		}
		function maxMatrixScale(m) {
			const e = m.elements;
			const sx = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
			const sy = e[4] * e[4] + e[5] * e[5] + e[6] * e[6];
			const sz = e[8] * e[8] + e[9] * e[9] + e[10] * e[10];
			return Math.sqrt(Math.max(sx, sy, sz));
		}
		function worldSphere(source) {
			const geom = source.geometry;
			if (!geom) return false;
			if (geom.boundingSphere === null) geom.computeBoundingSphere();
			if (!geom.boundingSphere) return false;
			sphere.copy(geom.boundingSphere);
			sphere.center.applyMatrix4(source.matrixWorld);
			sphere.radius *= maxMatrixScale(source.matrixWorld);
			return Number.isFinite(sphere.radius) && sphere.radius >= 0;
		}
		function syncProxy(source, mapped) {
			let proxy = proxies.get(source);
			if (proxy?.isInstancedMesh && proxy.instanceMatrix.array.length !== source.instanceMatrix.array.length) {
				releaseProxy(proxy);
				proxies.delete(source);
				proxy = null;
			}
			if (!proxy) {
				if (source.isInstancedMesh) proxy = new T.InstancedMesh(source.geometry, empty, source.instanceMatrix.count);
				else if (source.isSkinnedMesh) proxy = new T.SkinnedMesh(source.geometry, empty);
				else proxy = new T.Mesh(source.geometry, empty);
				proxy.matrixAutoUpdate = false;
				proxy.matrixWorldAutoUpdate = false;
				proxy.frustumCulled = false;
				scene.add(proxy);
				proxies.set(source, proxy);
			}
			proxy.visible = true;
			proxy.geometry = source.geometry;
			proxy.material = mapped;
			proxy.matrix.copy(source.matrixWorld);
			proxy.matrixWorld.copy(source.matrixWorld);
			proxy.layers.mask = source.layers.mask;
			proxy.renderOrder = source.renderOrder;
			proxy.morphTargetInfluences = source.morphTargetInfluences;
			if (source.isSkinnedMesh) {
				proxy.skeleton = source.skeleton;
				proxy.bindMode = source.bindMode;
				proxy.bindMatrix.copy(source.bindMatrix);
				proxy.bindMatrixInverse.copy(source.bindMatrixInverse);
			}
			if (source.isInstancedMesh) {
				proxy.instanceMatrix.array.set(source.instanceMatrix.array);
				proxy.instanceMatrix.needsUpdate = true;
				proxy.count = source.count;
				if (source.morphTexture) {
					if (proxy.userData.sourceMorph !== source.morphTexture) {
						proxy.morphTexture?.dispose();
						proxy.morphTexture = source.morphTexture.clone();
						proxy.userData.sourceMorph = source.morphTexture;
					}
					proxy.morphTexture.needsUpdate = true;
				} else if (proxy.morphTexture) {
					proxy.morphTexture.dispose();
					proxy.morphTexture = null;
					proxy.userData.sourceMorph = null;
				}
			}
			seen.add(source);
		}
		function isStandardDepth(mapped) {
			if (Array.isArray(mapped)) {
				for (let j = 0; j < mapped.length; j++) {
					const m = mapped[j];
					if (m !== empty && (!m.depthTest || m.depthFunc !== T.LessEqualDepth && m.depthFunc !== T.LessDepth)) return false;
				}
				return true;
			}
			return mapped === empty || mapped.depthTest && (mapped.depthFunc === T.LessEqualDepth || mapped.depthFunc === T.LessDepth);
		}
		function hasNoDepthWrite(mapped) {
			if (Array.isArray(mapped)) {
				for (let j = 0; j < mapped.length; j++) if (mapped[j] !== empty && !mapped[j].depthWrite) return true;
				return false;
			}
			return mapped !== empty && !mapped.depthWrite;
		}
		function sync() {
			roots.clear();
			for (let i = 0; i < binding.objects.length; i++) roots.add(binding.objects[i]);
			seen.clear();
			selSources.length = 0;
			selMapped.length = 0;
			occSources.length = 0;
			occMapped.length = 0;
			subjBounds.length = 0;
			binding.scene.updateMatrixWorld();
			const cam = binding.camera;
			cam.updateMatrixWorld();
			projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
			frustum.setFromProjectionMatrix(projScreen);
			function visit(source, selected) {
				if (!source.visible) return;
				selected = selected || roots.has(source);
				if (source.isMesh && source.layers.test(cam.layers)) {
					const srcMat = source.material;
					let mapped, anyVisible = false;
					if (Array.isArray(srcMat)) {
						mapped = new Array(srcMat.length);
						for (let i = 0; i < srcMat.length; i++) {
							const m = maskMaterial(source, srcMat[i], selected);
							mapped[i] = m;
							if (m !== empty) anyVisible = true;
						}
					} else {
						mapped = maskMaterial(source, srcMat, selected);
						anyVisible = mapped !== empty;
					}
					if (anyVisible) {
						if (selected) {
							selSources.push(source);
							selMapped.push(mapped);
						} else {
							occSources.push(source);
							occMapped.push(mapped);
						}
					}
				} else if (selected && source.layers.test(cam.layers) && (source.isSprite || source.isPoints || source.isLine)) throw new Error("ImpactFramePass: selected sprites, points and lines require setSubjectMask(texture).");
				const children = source.children;
				for (let i = 0; i < children.length; i++) visit(children[i], selected);
			}
			visit(binding.scene, false);
			if (selSources.length === 0) {
				for (const proxy of proxies.values()) proxy.visible = false;
				return false;
			}
			const pe = cam.projectionMatrix.elements;
			const isOrtho = pe[15] === 1;
			const camNear = Number.isFinite(cam.near) ? Math.max(cam.near, 1e-4) : 1e-4;
			let canCullAgainstSubjects = true;
			for (let i = 0; i < selSources.length; i++) {
				const source = selSources[i], mapped = selMapped[i];
				syncProxy(source, mapped);
				if (!canCullAgainstSubjects) continue;
				if (source.isSkinnedMesh || source.isInstancedMesh || hasActiveMorphs(source) || !worldSphere(source) || hasNoDepthWrite(mapped)) {
					canCullAgainstSubjects = false;
					continue;
				}
				viewPos.copy(sphere.center).applyMatrix4(cam.matrixWorldInverse);
				const r = sphere.radius;
				const minVz = viewPos.z - r;
				if (isOrtho) subjBounds.push(minVz, (viewPos.x - r) * pe[0] + pe[12], (viewPos.x + r) * pe[0] + pe[12], (viewPos.y - r) * pe[5] + pe[13], (viewPos.y + r) * pe[5] + pe[13], 1);
				else {
					const zNear = -(viewPos.z + r), zFar = -(viewPos.z - r);
					if (zNear <= camNear) subjBounds.push(minVz, -2, 2, -2, 2, 0);
					else {
						const x0 = viewPos.x - r, x1 = viewPos.x + r, y0 = viewPos.y - r, y1 = viewPos.y + r;
						subjBounds.push(minVz, Math.min(x0 / zNear, x0 / zFar) * pe[0] - pe[8], Math.max(x1 / zNear, x1 / zFar) * pe[0] - pe[8], Math.min(y0 / zNear, y0 / zFar) * pe[5] - pe[9], Math.max(y1 / zNear, y1 / zFar) * pe[5] - pe[9], 1);
					}
				}
			}
			const sbLen = subjBounds.length;
			for (let i = 0; i < occSources.length; i++) {
				const source = occSources[i], mapped = occMapped[i];
				if (!source.isSkinnedMesh && !source.isInstancedMesh && !hasActiveMorphs(source) && worldSphere(source)) {
					if (!frustum.intersectsSphere(sphere)) continue;
					if (canCullAgainstSubjects && sbLen > 0 && isStandardDepth(mapped)) {
						viewPos.copy(sphere.center).applyMatrix4(cam.matrixWorldInverse);
						const r = sphere.radius, occMaxVz = viewPos.z + r;
						let ox0 = 0, ox1 = 0, oy0 = 0, oy1 = 0, hasOccNdc = false;
						if (isOrtho) {
							ox0 = (viewPos.x - r) * pe[0] + pe[12];
							ox1 = (viewPos.x + r) * pe[0] + pe[12];
							oy0 = (viewPos.y - r) * pe[5] + pe[13];
							oy1 = (viewPos.y + r) * pe[5] + pe[13];
							hasOccNdc = true;
						} else {
							const zNear = -(viewPos.z + r), zFar = -(viewPos.z - r);
							if (zNear > camNear) {
								const x0 = viewPos.x - r, x1 = viewPos.x + r, y0 = viewPos.y - r, y1 = viewPos.y + r;
								ox0 = Math.min(x0 / zNear, x0 / zFar) * pe[0] - pe[8];
								ox1 = Math.max(x1 / zNear, x1 / zFar) * pe[0] - pe[8];
								oy0 = Math.min(y0 / zNear, y0 / zFar) * pe[5] - pe[9];
								oy1 = Math.max(y1 / zNear, y1 / zFar) * pe[5] - pe[9];
								hasOccNdc = true;
							}
						}
						let canOccludeAny = false;
						for (let s = 0; s < sbLen; s += 6) {
							if (occMaxVz < subjBounds[s]) continue;
							if (hasOccNdc && subjBounds[s + 5] === 1) {
								if (ox1 < subjBounds[s + 1] - .02 || ox0 > subjBounds[s + 2] + .02 || oy1 < subjBounds[s + 3] - .02 || oy0 > subjBounds[s + 4] + .02) continue;
							}
							canOccludeAny = true;
							break;
						}
						if (!canOccludeAny) continue;
					}
				}
				syncProxy(source, mapped);
			}
			for (const [source, proxy] of proxies) if (!seen.has(source)) {
				let root = source;
				while (root && root !== binding.scene) root = root.parent;
				if (!root) {
					releaseProxy(proxy);
					proxies.delete(source);
				} else proxy.visible = false;
			}
			return true;
		}
		return {
			setSubjects(sourceScene, camera, objects) {
				if (disposed) return;
				if (sourceScene === null) {
					binding = null;
					clear();
					target?.dispose();
					target = null;
					return;
				}
				if (!sourceScene?.isScene || !camera?.isCamera || !Array.isArray(objects) || objects.some((object) => !object?.isObject3D)) throw new TypeError("setSubjects(scene, camera, objects) requires a Scene, Camera and Object3D array.");
				for (const object of objects) {
					let root = object;
					while (root && root !== sourceScene) root = root.parent;
					if (!root) throw new Error("ImpactFramePass: every subject must belong to the supplied scene.");
				}
				clear();
				binding = {
					scene: sourceScene,
					camera,
					objects: [...objects]
				};
			},
			render(renderer, width, height) {
				if (disposed || !binding) return null;
				if (binding.scene.overrideMaterial) throw new Error("ImpactFramePass: scene.overrideMaterial requires setSubjectMask(texture).");
				if (!sync()) return null;
				if (!target) target = new T.WebGLRenderTarget(width, height, {
					depthBuffer: true,
					stencilBuffer: false,
					type: T.UnsignedByteType
				});
				else if (target.width !== width || target.height !== height) target.setSize(width, height);
				const prevShadow = renderer.shadowMap?.enabled;
				if (renderer.shadowMap) renderer.shadowMap.enabled = false;
				try {
					renderer.setRenderTarget(target);
					renderer.setScissorTest(false);
					renderer.clear(true, true, false);
					renderer.render(scene, binding.camera);
				} finally {
					if (renderer.shadowMap) renderer.shadowMap.enabled = prevShadow;
				}
				return target.texture;
			},
			prewarm(renderer) {
				if (disposed || !binding || !renderer) return Promise.resolve();
				if (binding.scene.overrideMaterial) return Promise.resolve();
				if (!sync()) return Promise.resolve();
				if (!target) target = new T.WebGLRenderTarget(1, 1, {
					depthBuffer: true,
					stencilBuffer: false,
					type: T.UnsignedByteType
				});
				const prevTarget = renderer.getRenderTarget();
				let p;
				try {
					renderer.setRenderTarget(target);
					p = typeof renderer.compileAsync === "function" ? renderer.compileAsync(scene, binding.camera) : (typeof renderer.compile === "function" && renderer.compile(scene, binding.camera), Promise.resolve());
				} finally {
					renderer.setRenderTarget(prevTarget);
				}
				return p;
			},
			dispose() {
				if (disposed) return;
				disposed = true;
				clear();
				empty.dispose();
				target?.dispose();
				target = null;
				binding = null;
			}
		};
	}

//#endregion
//#region src/effects/impact-frame-runtime.js
	const impactFrameDefaults = Object.freeze({
		threshold: .5,
		softness: .05,
		strokeLength: .65,
		inkDensity: .65,
		backgroundSuppression: .35,
		starSize: 1,
		starStrength: 1,
		sequence: Object.freeze([
			Object.freeze({
				pose: "silhouette",
				mode: "inverted",
				durationMs: 2e3 / 30,
				intensity: 1
			}),
			Object.freeze({
				pose: "tear",
				mode: "monochrome",
				durationMs: 2e3 / 30,
				intensity: 1
			}),
			Object.freeze({
				pose: "burst",
				mode: "inverted",
				durationMs: 2e3 / 30,
				intensity: 1
			}),
			Object.freeze({
				pose: "clean",
				mode: "monochrome",
				durationMs: 1e3 / 30,
				intensity: 1
			}),
			Object.freeze({
				pose: "release",
				mode: "inverted",
				durationMs: 1e3 / 30,
				intensity: 1
			}),
			Object.freeze({
				pose: "detonate",
				mode: "inverted",
				durationMs: 2e3 / 30,
				intensity: 1
			}),
			Object.freeze({
				pose: "shock",
				mode: "monochrome",
				durationMs: 2e3 / 30,
				intensity: 1
			})
		])
	});
	function normalizeImpactFrameValues(values, previous, defaults) {
		const input = values && typeof values === "object" ? values : {};
		const base = previous && typeof previous === "object" ? previous : defaults;
		const bounded = (value, fallback) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
		const poses = [
			"silhouette",
			"tear",
			"burst",
			"cut",
			"echo",
			"clean",
			"release",
			"detonate",
			"shock"
		];
		const legacy = [
			"silhouette",
			"tear",
			"burst",
			"cut",
			"clean"
		];
		function validSequence(sequence) {
			if (!Array.isArray(sequence) || sequence.length === 0) return false;
			let total = 0;
			for (const stage of sequence) {
				if (!stage || ![
					"monochrome",
					"inverted",
					"original"
				].includes(stage.mode) || stage.pose !== void 0 && !poses.includes(stage.pose) || !Number.isFinite(stage.durationMs) || stage.durationMs <= 0 || stage.durationMs / 1e3 <= 0 || !Number.isFinite(stage.intensity)) return false;
				total += stage.durationMs;
				if (!Number.isFinite(total)) return false;
			}
			return true;
		}
		const fallback = validSequence(base.sequence) ? base.sequence : defaults.sequence;
		const sequence = validSequence(input.sequence) ? input.sequence : fallback;
		return {
			threshold: bounded(input.threshold, bounded(base.threshold, defaults.threshold)),
			softness: bounded(input.softness, bounded(base.softness, defaults.softness)),
			strokeLength: bounded(input.strokeLength, bounded(base.strokeLength, defaults.strokeLength)),
			inkDensity: bounded(input.inkDensity, bounded(base.inkDensity, defaults.inkDensity)),
			backgroundSuppression: bounded(input.backgroundSuppression, bounded(base.backgroundSuppression, defaults.backgroundSuppression)),
			starSize: Number.isFinite(input.starSize) ? Math.min(2, Math.max(.25, input.starSize)) : Number.isFinite(base.starSize) ? Math.min(2, Math.max(.25, base.starSize)) : defaults.starSize,
			starStrength: bounded(input.starStrength, bounded(base.starStrength, defaults.starStrength)),
			sequence: sequence.map((stage, index) => ({
				pose: stage.pose ?? legacy[index % legacy.length],
				mode: stage.mode,
				durationMs: stage.durationMs,
				intensity: bounded(stage.intensity, 1)
			}))
		};
	}
	function buildImpactFramePass(T, BasePass, initialOptions, normalize, makeSubjects) {
		let settings = initialOptions, disposed = false, active = false, elapsed = 0, prewarmed = false;
		let duration = settings.sequence.reduce((sum, stage) => sum + stage.durationMs, 0) / 1e3;
		const subjects = makeSubjects(T);
		let externalMask = null;
		const poses = [
			"silhouette",
			"tear",
			"burst",
			"cut",
			"echo",
			"clean",
			"release",
			"detonate",
			"shock"
		];
		const starSpans = {
			large: [1.25, 2 / 1.25],
			medium: [.65, .8 / .65],
			small: [.45, .55 / .45],
			release: [.38, .4 / .38]
		};
		const starAt = (x, y, size) => [
			x,
			y,
			...starSpans[size]
		];
		const layouts = [
			[
				starAt(-.5, .3, "large"),
				starAt(.28, .22, "small"),
				starAt(-.12, -.34, "small")
			],
			[
				starAt(-.5, .32, "large"),
				starAt(.36, .35, "small"),
				starAt(-.12, -.36, "small")
			],
			[
				starAt(-.48, -.27, "large"),
				starAt(.34, .27, "medium"),
				starAt(-.19, .38, "small"),
				starAt(.3, -.23, "small")
			],
			[starAt(.34, .28, "small")],
			[starAt(-.42, .26, "medium"), starAt(.28, .26, "small")],
			[],
			[starAt(0, 0, "release")],
			[],
			[]
		];
		const reverseStars = [
			[],
			[1],
			[],
			[0],
			[1],
			[],
			[],
			[],
			[]
		];
		const terminalRays = [
			new T.Vector4(.99643761, -.08433332, 1.23750007, .11535157),
			new T.Vector4(.70375681, .71044093, .90156251, .05857422),
			new T.Vector4(-.19626616, .98055065, .9921875, .1050586),
			new T.Vector4(-.68895471, .72480434, 1.30624998, .06139648),
			new T.Vector4(-.99256331, .12172943, 1.59843755, .04894531),
			new T.Vector4(-.73798954, -.67481214, 1.38125002, .1072168),
			new T.Vector4(.13961948, -.99020523, 1.45234382, .10007813),
			new T.Vector4(.72094357, -.69299376, 1.61874998, .07617188)
		];
		const uniforms = {
			tInput: { value: null },
			tSubject: { value: null },
			hasSubject: { value: 0 },
			threshold: { value: settings.threshold },
			softness: { value: settings.softness },
			intensity: { value: 0 },
			inverted: { value: 0 },
			strokeLength: { value: settings.strokeLength },
			inkDensity: { value: settings.inkDensity },
			backgroundSuppression: { value: settings.backgroundSuppression },
			starSize: { value: settings.starSize },
			starStrength: { value: settings.starStrength },
			stars: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
			reverseStars: { value: [
				0,
				0,
				0,
				0
			] },
			terminalRays: { value: terminalRays },
			frame: { value: 0 },
			center: { value: new T.Vector2(.5, .5) },
			attackDirection: { value: new T.Vector2() },
			resolution: { value: new T.Vector2(1, 1) }
		};
		const vert3 = "out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}";
		const commonHeader = `
      in vec2 vUv;
      out vec4 outColor;
      uniform sampler2D tInput,tSubject;
      uniform float hasSubject,threshold,softness,intensity,inverted,strokeLength,inkDensity,frame,backgroundSuppression,starSize,starStrength;
      uniform vec2 center,resolution,attackDirection;
      uniform vec4 stars[4];
      uniform float reverseStars[4];
      uniform vec4 terminalRays[8];
      float hash(float n){return fract(sin(n*127.1+311.7)*43758.5453);}
      float luma(vec2 uv){vec3 c=textureLod(tInput,clamp(uv,vec2(0.0),vec2(1.0)),0.0).rgb;return dot(max(c,vec3(0.0)),vec3(.2126,.7152,.0722));}
      float classify(float l){return softness<=0.0?step(threshold,l):smoothstep(threshold-softness*.5,threshold+softness*.5,l);}
      float subject(vec2 uv){if(hasSubject<.5||any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return 0.0;return textureLod(tSubject,uv,0.0).r;}
      float markFromLuma(vec2 uv,float l,vec2 scale){
        float focus=1.0-smoothstep(.06,.34,length((uv-center)*scale));
        float light=classify(l)*mix(1.0,clamp(smoothstep(1.1,2.8,l)+focus*.85,0.0,1.0),frame>4.5?.9:backgroundSuppression);
        return max(subject(uv),light);
      }
      float mark(vec2 uv,vec2 scale){
        if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return 0.0;
        return markFromLuma(uv,luma(uv),scale);
      }`;
		const envHelper = `
      // Environment seeds come from local contrast BEFORE background reduction.
      // Confirm the gradient at a wider scale to reject thin grid lines.
      // Bit-exact early-out skips wide fetches along flat or axis-aligned edges.
      float environmentEdgeC(vec2 uv,float c,vec2 px){
        if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return 0.0;
        float left=luma(uv-vec2(px.x,0.0)),right=luma(uv+vec2(px.x,0.0));
        float down=luma(uv-vec2(0.0,px.y)),up=luma(uv+vec2(0.0,px.y));
        float lo=min(c,min(min(left,right),min(down,up)));
        float hi=max(c,max(max(left,right),max(down,up)));
        float diff=hi-lo;
        if(diff<=.008)return 0.0;
        float denom=max(hi+lo,.04);
        float contrast=diff/denom;
        if(contrast<=.02)return 0.0;
        float dxNear=right-left,dyNear=up-down;
        float ax=abs(dxNear),ay=abs(dyNear);
        float dirThresh=.015*denom;
        if(max(ax,ay)<=dirThresh)return 0.0;
        float dirX=0.0,dirY=0.0;
        if(ax>dirThresh){
          float wx=luma(uv+vec2(px.x*3.0,0.0))-luma(uv-vec2(px.x*3.0,0.0));
          dirX=min(ax,max(0.0,sign(dxNear)*wx));
        }
        if(ay>dirThresh){
          float wy=luma(uv+vec2(0.0,px.y*3.0))-luma(uv-vec2(0.0,px.y*3.0));
          dirY=min(ay,max(0.0,sign(dyNear)*wy));
        }
        float directional=max(dirX,dirY)/denom;
        return smoothstep(.008,.025,diff)*smoothstep(.02,.12,contrast)*smoothstep(.015,.08,directional);
      }
      float environmentEdge(vec2 uv,vec2 px){
        if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return 0.0;
        return environmentEdgeC(uv,luma(uv),px);
      }`;
		const brushProfileHelper = `
      vec3 brushProfile(float angle,float lane,float pose,float shape){
        float group=hash(lane+pose*19.0);
        float fine=hash(floor(angle*190.0)+pose*71.0);
        float reach=strokeLength*.21*shape*(.2+.8*group)*(.78+.22*fine);
        return vec3(group,fine,reach);
      }
      float brushTaper(float t,float fine){return 1.0-t*(.35+.4*fine);}
      float brushCut(float group){return step(.3*(1.0-inkDensity),group);}
      float brushTip(float t,float laneCoordinate,float laneAA){
        // Narrow the existing stroke lane, never add another spike distribution.
        if(t<=.75)return 1.0;
        float halfWidth=.5*clamp((1.0-t)/.25,0.0,1.0);
        float across=abs(fract(laneCoordinate)-.5);
        return 1.0-smoothstep(max(0.0,halfWidth-laneAA),halfWidth+laneAA,across);
      }`;
		const starHelper = `
      // Interpolated, footprint-filtered fibers: fixed within a pose, never
      // screen-pixel hash teeth. All widths scale with the authored star.
      float fiberNoiseFw(float x,float phase,float fwx){
        float cell=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
        float n=mix(hash(cell+phase*113.0),hash(cell+1.0+phase*113.0),f);
        return mix(n,.5,smoothstep(.35,1.0,fwx));
      }
      float brushArmFast(vec2 p,float halfSpan,float phase,float inkWeight,float compact,float fwx,float fwy){
        float invSpan=1.0/max(halfSpan,.0001);
        float u=abs(p.x)*invSpan;
        if(u>=1.0)return 0.0;
        float aa=max(fwy,.5/max(1.0,min(resolution.x,resolution.y)));
        float armThickness=mix(.03,.14,inkWeight)*compact,heartThickness=mix(.035,.09,inkWeight)*compact;
        float fringeCoef=mix(.07,.14,inkWeight)*compact;
        float across=abs(p.y);
        if(across>halfSpan*(armThickness+heartThickness+fringeCoef)+aa)return 0.0;
        float endWidth=pow(clamp((1.0-u)/.25,0.0,1.0),.6);
        float taper=pow(max(0.0,1.0-u*u),1.7)*endWidth;
        float halfWidth=halfSpan*(armThickness+heartThickness*exp(-u*9.0))*taper;
        float maxFringe=halfSpan*fringeCoef*taper;
        if(across>halfWidth+maxFringe+aa)return 0.0;
        float grain=fiberNoiseFw(p.x*240.0,phase,fwx*240.0);
        float groups=fiberNoiseFw(p.x*47.0,phase+7.0,fwx*47.0);
        float fringeWidth=maxFringe*(.3+.7*grain)*(.8+.2*groups);
        float solid=1.0-smoothstep(halfWidth*.55,halfWidth+aa,across);
        float fibers=(1.0-smoothstep(halfWidth*.5,halfWidth+fringeWidth+aa,across))*(.65+.35*grain);
        // A pixel-sized cap replaces the broad opacity fade: pointed, not shorter.
        float tip=1.0-smoothstep(1.0-aa*invSpan,1.0,u);
        return max(solid,fibers)*tip;
      }
      float fourPoint(vec2 p,float span,float phase,float inkWeight,float compact){
        vec2 dp=fwidth(p);
        float h=brushArmFast(p,span*.5,phase,inkWeight,compact,dp.x,dp.y);
        float v=brushArmFast(p.yx,span*.5,phase+17.0,inkWeight,compact,dp.y,dp.x);
        return 1.0-(1.0-h)*(1.0-v);
      }
      float starInkPatch(vec2 p,float span,float phase){
        float r2=dot(p,p),maxR=span*.805;
        if(r2>maxR*maxR)return 0.0;
        float r=sqrt(r2),angle=r>.00001?atan(p.y,p.x):0.0;
        // Periodic direction noise avoids a seam at atan's wrap.
        float groups=.5+.25*sin(angle*7.0+phase)+.25*sin(angle*13.0-phase);
        float reach=span*(.44+.36*groups);
        if(r>=reach)return 0.0;
        float fibers=.5+.5*sin(angle*45.0+sin(angle*19.0)*2.0+phase);
        float angleFw=(abs(p.x)+abs(p.y))/(max(r2,.000001)*max(1.0,min(resolution.x,resolution.y)));
        fibers=mix(fibers,.5,smoothstep(.35,1.0,angleFw*45.0));
        float wash=1.0-smoothstep(span*.22,reach,r);
        float brush=1.0-smoothstep(span*.3,reach*(.7+.3*fibers),r);
        float density=wash*.55+brush*(.45+.65*fibers);
        return 1.0-exp(-density*3.8);
      }`;
		const makeMat = (fragmentShader) => new T.ShaderMaterial({
			glslVersion: T.GLSL3,
			uniforms,
			vertexShader: vert3,
			fragmentShader,
			depthTest: false,
			depthWrite: false,
			blending: T.NoBlending,
			toneMapped: false
		});
		const matPassthrough = makeMat(`
      in vec2 vUv;
      out vec4 outColor;
      uniform sampler2D tInput;
      void main(){outColor=textureLod(tInput,vUv,0.0);}`);
		const matCleanRelease = makeMat(`${commonHeader}${starHelper}
      void main(){
        vec4 source=textureLod(tInput,vUv,0.0);
        if(intensity<=0.0){outColor=source;return;}
        vec2 scale=resolution/max(1.0,min(resolution.x,resolution.y));
        float ink;
        if(frame>5.5){
          vec2 px=1.2/max(resolution,vec2(1.0));
          float gx=mark(vUv+vec2(px.x,0.0),scale)-mark(vUv-vec2(px.x,0.0),scale);
          float gy=mark(vUv+vec2(0.0,px.y),scale)-mark(vUv-vec2(0.0,px.y),scale);
          ink=smoothstep(.12,.7,length(vec2(gx,gy)))*.32;
          if(starStrength>0.0&&stars[0].z>0.0){
            vec2 p=vUv*scale-center*scale;
            float span=stars[0].z*starSize,phase=frame*3.0;
            float star=fourPoint(p/vec2(max(stars[0].w,.1),1.0),span,phase,0.0,.8);
            ink=mix(ink,max(ink,star),starStrength);
          }
        }else{
          float body=subject(vUv);
          float l=dot(max(source.rgb,vec3(0.0)),vec3(.2126,.7152,.0722));
          float base=max(body,classify(l)*mix(1.0,clamp(smoothstep(1.1,2.8,l)+(1.0-smoothstep(.06,.34,length((vUv-center)*scale)))*.85,0.0,1.0),.9));
          ink=max(body,smoothstep(.18,.66,base));
        }
        float paper=1.0-clamp(ink,0.0,1.0);
        float bw=mix(paper,1.0-paper,inverted);
        outColor=vec4(mix(source.rgb,vec3(bw),intensity),source.a);
      }`);
		const matBrush = makeMat(`${commonHeader}${envHelper}${brushProfileHelper}${starHelper}
      void main(){
        vec4 source=textureLod(tInput,vUv,0.0);
        if(intensity<=0.0){outColor=source;return;}
        vec2 scale=resolution/max(1.0,min(resolution.x,resolution.y));
        float body=subject(vUv);
        if(body>=1.0){
          outColor=vec4(mix(source.rgb,vec3(inverted),intensity),source.a);
          return;
        }
        vec2 delta=(vUv-center)*scale;
        float radius=length(delta);
        vec2 direction=length(attackDirection)>.001?normalize(attackDirection*scale):delta/max(radius,.00001);
        // One target per authored pose keeps the subject's stroke field coherent.
        // Inverse radial sampling draws source edges closer to that star; the
        // solid source remains untouched. No nearest-star seams or long hair fans.
        bool hasPullStar=starStrength>0.0&&stars[0].z>0.0;
        vec2 pullAnchor=clamp(center*scale+stars[0].xy,vec2(.08),scale-vec2(.08));
        vec2 toward=pullAnchor-vUv*scale;
        float starDistance=length(toward);
        if(hasPullStar)direction=toward/max(starDistance,.00001);
        vec2 tangent=vec2(-direction.y,direction.x);
        float shape=frame<.5?.16:frame<1.5?.85:frame<2.5?1.0:frame<3.5?.1:.32;
        float angle=hasPullStar?(starDistance>.00001?atan(toward.y,toward.x):0.0):radius>.00001?atan(delta.y,delta.x):0.0;
        float laneCoordinate=hasPullStar||length(attackDirection)<.001?angle*38.0:dot(delta,tangent)*240.0;
        vec2 laneOrigin=hasPullStar?toward:delta;
        float laneFootprint=hasPullStar||length(attackDirection)<.001?38.0*(abs(laneOrigin.x)+abs(laneOrigin.y))/max(dot(laneOrigin,laneOrigin),.000001):240.0*(abs(tangent.x)+abs(tangent.y));
        float lane=floor(laneCoordinate),laneAA=clamp(laneFootprint/max(1.0,min(resolution.x,resolution.y)),.001,.25);
        vec3 brush=brushProfile(angle,lane,frame,shape);
        float group=brush.x,fine=brush.y,reach=brush.z;
        float srcLuma=dot(max(source.rgb,vec3(0.0)),vec3(.2126,.7152,.0722));
        float base=max(body,classify(srcLuma)*mix(1.0,clamp(smoothstep(1.1,2.8,srcLuma)+(1.0-smoothstep(.06,.34,radius))*.85,0.0,1.0),backgroundSuppression));
        float ink=base;
        float environment=0.0;
        float envWeight=1.0-backgroundSuppression;
        bool environmentEnabled=backgroundSuppression<1.0;
        bool envStillUseful=environmentEnabled&&smoothstep(.18,.66,ink)<envWeight;
        vec2 envPx=max(vec2(1.0),vec2(min(resolution.x,resolution.y)/540.0))/resolution;
        if(envStillUseful){
          environment=environmentEdgeC(vUv,srcLuma,envPx);
          if(environment>=.65)envStillUseful=false;
        }
        float cutBase=brushCut(group);
        if(reach>.00001&&cutBase>.5&&ink<.66){
          vec2 stepDir=direction/scale;
          for(int i=1;i<=16;i++){
            float t=float(i)/16.0;
            float taper=brushTaper(t,fine);
            if(taper<=ink&&(!envStillUseful||taper<=environment))break;
            float tip=brushTip(t,laneCoordinate,laneAA);
            if(tip<=0.0)continue;
            float maxStep=taper*tip;
            bool needMark=maxStep>ink;
            bool needEnv=envStillUseful&&maxStep>environment;
            if(!needMark&&!needEnv)continue;
            vec2 uv=vUv-stepDir*(reach*t);
            if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))continue;
            float l=luma(uv);
            if(needMark){
              ink=max(ink,markFromLuma(uv,l,scale)*maxStep);
              if(ink>=.66)break;
              if(envStillUseful&&smoothstep(.18,.66,ink)>=envWeight){envStillUseful=false;needEnv=false;}
            }
            if(needEnv){
              environment=max(environment,environmentEdgeC(uv,l,envPx)*maxStep);
              if(environment>=.65)envStillUseful=false;
            }
          }
        }
        // A solid subject is never eroded by the brush pattern.
        ink=max(body,smoothstep(.18,.66,ink));
        if(environmentEnabled)ink=max(ink,smoothstep(.12,.65,environment)*envWeight);
        if(starStrength>0.0){for(int i=0;i<4;i++){
          if(stars[i].z>0.0){
            bool hitStar=frame>5.5&&frame<6.5;
            vec2 anchor=hitStar?center*scale:clamp(center*scale+stars[i].xy,vec2(.08),scale-vec2(.08));
            vec2 p=vUv*scale-anchor;
            float span=stars[i].z*starSize,phase=float(i)+frame*3.0;
            // Dark authored stars have a broader ink body; inversion alone
            // still complements exactly. Release keeps its own compact profile.
            float inkWeight=frame>.5&&frame<1.5&&i==0?1.0:0.0;
            float bodyWeight=hitStar?.8:reverseStars[i]>.5?2.2:mix(1.7,1.0,smoothstep(.45,1.25,stars[i].z));
            float star=fourPoint(p/vec2(max(stars[i].w,.1),1.0),span,phase,inkWeight,bodyWeight);
            // An opposite-color star needs its own ink surround to read on paper.
            // This local cutout is independent of the global frame inversion.
            float composed=reverseStars[i]>.5?mix(max(ink,starInkPatch(p,span,phase)),0.0,star):max(ink,star);
            // The hit marker is deliberately on the subject, so let it remain
            // visible there; only decorative stars avoid covering the subject.
            ink=mix(ink,composed,starStrength*(hitStar?1.0:1.0-body));
          }
        }}
        float paper=1.0-clamp(ink,0.0,1.0);
        float bw=mix(paper,1.0-paper,inverted);
        outColor=vec4(mix(source.rgb,vec3(bw),intensity),source.a);
      }`);
		const matTerminal = makeMat(`${commonHeader}${envHelper}${brushProfileHelper}
      // Authored terminal poses: uniform cBuffer rays + analytic 8-bit ray-segment
      // culling skips 100% of ray/core math across ~75% of pixels during the 16-tap walk.
      float terminalBlastMasked(vec2 p,float aa,bool shock,float maxScale,float expansion,int rayMask,bool checkCore){
        float core=0.0;
        if(checkCore){
          float r=length(p);
          float coreRadius=shock?.4:.275;
          if(r<coreRadius*1.045+aa){
            float a=r>.00001?atan(p.y,p.x):0.0;
            float edge=coreRadius*(1.0+.025*sin(a*3.0+.7)+.018*sin(a*7.0-1.2));
            core=1.0-smoothstep(edge-aa,edge+aa,r);
            if(shock&&core>=1.0)return 0.0;
            if(!shock&&core>=1.0)return 1.0;
          }
        }
        float raysVal=0.0;
        if(rayMask!=0){
          for(int i=0;i<8;i++){
            if((rayMask&(1<<i))==0)continue;
            vec4 ry=terminalRays[i];
            float len=ry.z*maxScale;
            float along=dot(p,ry.xy);
            if(along<0.0||along>=len+aa)continue;
            float w=ry.w*expansion;
            float across=abs(p.x*(-ry.y)+p.y*ry.x);
            if(across>=w+aa)continue;
            float opening=mix(.2,1.0,clamp(along/.8,0.0,1.0));
            float remaining=clamp(1.0-along/len,0.0,1.0);
            float endWidth=pow(clamp(remaining/.35,0.0,1.0),.65);
            float halfWidth=w*opening*pow(remaining,.22)*endWidth;
            if(across>=halfWidth+aa)continue;
            float beam=(1.0-smoothstep(halfWidth-aa,halfWidth+aa,across))*(1.0-smoothstep(len-aa,len+aa,along));
            raysVal=max(raysVal,beam);
          }
        }
        return shock?raysVal*(1.0-core):max(core,raysVal);
      }
      float terminalInk(vec2 p,vec2 scale,bool shock){
        float aa=1.2/max(1.0,min(resolution.x,resolution.y));
        float expansion=shock?1.45:1.0;
        float maxScale=max(scale.x,scale.y)*expansion;
        float coreRadius=shock?.4:.275;
        float radius=length(p);
        float base=terminalBlastMasked(p,aa,shock,maxScale,expansion,255,radius<coreRadius*1.045+aa);
        if(strokeLength<=0.0)return base;
        float edgeBand=smoothstep(coreRadius*.78,coreRadius*1.02,radius);
        if(edgeBand<=0.0)return base;
        float angle=radius>.00001?atan(p.y,p.x):0.0;
        vec2 radial=p/max(radius,.00001);
        float laneCoordinate=angle*38.0;
        float laneAA=clamp(38.0*(abs(p.x)+abs(p.y))/(max(dot(p,p),.000001)*max(1.0,min(resolution.x,resolution.y))),.001,.25);
        vec3 brush=brushProfile(angle,floor(laneCoordinate),2.0,shock?2.2:1.6);
        float group=brush.x,fine=brush.y,reach=brush.z;
        float erosion=reach*(.18+.25*fine)*edgeBand;
        vec2 tangent=vec2(-radial.y,radial.x);
        float tangOff=(fine-.5)*.09*strokeLength*edgeBand;
        vec2 bristled=p+tangent*tangOff;
        // Pre-cull which of the 8 rays & core can intersect segment bristled - radial*d for d in [-erosion, reach-erosion].
        float dMin=-erosion,dMax=reach-erosion;
        bool canHitCore=(radius-reach<=coreRadius*1.045+abs(tangOff)+aa);
        int activeRays=0,rayCount=0;
        vec4 sLine=vec4(0.0);
        vec2 sDim=vec2(0.0);
        for(int i=0;i<8;i++){
          vec4 ry=terminalRays[i];
          float len=ry.z*maxScale;
          float w=ry.w*expansion;
          float a0=dot(bristled,ry.xy),da=dot(radial,ry.xy);
          float aA=a0-dMin*da,aB=a0-dMax*da;
          if(max(aA,aB)<0.0||min(aA,aB)>=len+aa)continue;
          float c0=bristled.x*(-ry.y)+bristled.y*ry.x,dc=radial.x*(-ry.y)+radial.y*ry.x;
          float cA=c0-dMin*dc,cB=c0-dMax*dc;
          if(min(cA,cB)>=w+aa||max(cA,cB)<=-(w+aa))continue;
          activeRays|=(1<<i);
          rayCount++;
          sLine=vec4(a0,da,c0,dc);
          sDim=vec2(len,w);
        }
        bool singleRayFast=(rayCount==1&&!canHitCore);
        float ink=0.0;
        if(singleRayFast){
          float along=sLine.x+erosion*sLine.y;
          if(along>=0.0&&along<sDim.x+aa){
            float across=abs(sLine.z+erosion*sLine.w);
            if(across<sDim.y+aa){
              float opening=mix(.2,1.0,clamp(along/.8,0.0,1.0));
              float remaining=clamp(1.0-along/sDim.x,0.0,1.0);
              float halfWidth=sDim.y*opening*pow(remaining,.22)*pow(clamp(remaining/.35,0.0,1.0),.65);
              if(across<halfWidth+aa)ink=(1.0-smoothstep(halfWidth-aa,halfWidth+aa,across))*(1.0-smoothstep(sDim.x-aa,sDim.x+aa,along));
            }
          }
        }else if(activeRays!=0||canHitCore){
          ink=terminalBlastMasked(bristled+radial*erosion,aa,shock,maxScale,expansion,activeRays,canHitCore);
        }
        float outer=smoothstep(coreRadius*.85,coreRadius*1.10,radius);
        float envCap=(1.0-backgroundSuppression)*outer;
        bool envAllowed=envCap>0.0;
        bool envStillUseful=envAllowed&&smoothstep(.18,.66,ink)<envCap;
        vec2 envPx=max(vec2(1.0),vec2(min(resolution.x,resolution.y)/540.0))/resolution;
        float environment=0.0;
        if(envStillUseful){
          environment=environmentEdge(vUv,envPx);
          if(environment>=.65)envStillUseful=false;
        }
        float cutBase=brushCut(group);
        if(cutBase>.5&&ink<.66&&((activeRays!=0||canHitCore)||envStillUseful)){
          float fineAngleBin=floor(angle*190.0)*7.0;
          float rad65=radius*65.0;
          float brokenThresh=.16*(1.0-inkDensity);
          vec2 radUvStep=radial/scale;
          bool hasBlast=activeRays!=0||canHitCore;
          for(int i=1;i<=16;i++){
            float t=float(i)/16.0;
            float taper=brushTaper(t,fine);
            if((!hasBlast||taper<=ink)&&(!envStillUseful||taper<=environment))break;
            float tip=brushTip(t,laneCoordinate,laneAA);
            if(tip<=0.0)continue;
            float maxStep=taper*tip;
            if(hasBlast&&maxStep>ink){
              float broken=step(brokenThresh,hash(floor(rad65-t*3.0)+fineAngleBin));
              if(broken>.5){
                float d=reach*t-erosion;
                float sampled=0.0;
                if(singleRayFast){
                  float along=sLine.x-d*sLine.y;
                  if(along>=0.0&&along<sDim.x+aa){
                    float across=abs(sLine.z-d*sLine.w);
                    if(across<sDim.y+aa){
                      float opening=mix(.2,1.0,clamp(along/.8,0.0,1.0));
                      float remaining=clamp(1.0-along/sDim.x,0.0,1.0);
                      float halfWidth=sDim.y*opening*pow(remaining,.22)*pow(clamp(remaining/.35,0.0,1.0),.65);
                      if(across<halfWidth+aa)sampled=(1.0-smoothstep(halfWidth-aa,halfWidth+aa,across))*(1.0-smoothstep(sDim.x-aa,sDim.x+aa,along));
                    }
                  }
                }else{
                  sampled=terminalBlastMasked(bristled-radial*d,aa,shock,maxScale,expansion,activeRays,canHitCore);
                }
                ink=max(ink,sampled*maxStep);
                if(ink>=.66)break;
                if(envStillUseful&&smoothstep(.18,.66,ink)>=envCap)envStillUseful=false;
              }
            }
            if(envStillUseful&&maxStep>environment){
              vec2 uv=vUv+radUvStep*(reach*t);
              environment=max(environment,environmentEdge(uv,envPx)*maxStep);
              if(environment>=.65)envStillUseful=false;
            }
          }
        }
        ink=smoothstep(.18,.66,ink);
        if(envAllowed)ink=max(ink,smoothstep(.12,.65,environment)*envCap);
        return mix(base,ink,edgeBand);
      }
      void main(){
        vec4 source=textureLod(tInput,vUv,0.0);
        if(intensity<=0.0){outColor=source;return;}
        vec2 scale=resolution/max(1.0,min(resolution.x,resolution.y));
        float graphic=terminalInk((vUv-center)*scale,scale,frame>7.5);
        float body=subject(vUv);
        float ink=mix(graphic,1.0-graphic,body);
        float bw=mix(1.0-ink,ink,inverted);
        outColor=vec4(mix(source.rgb,vec3(bw),intensity),source.a);
      }`);
		const allMaterials = [
			matBrush,
			matCleanRelease,
			matTerminal,
			matPassthrough
		];
		function selectMaterial() {
			if (uniforms.intensity.value <= 0) return matPassthrough;
			const f = uniforms.frame.value;
			if (f > 6.5) return matTerminal;
			if (f > 4.5) return matCleanRelease;
			return matBrush;
		}
		const geometry = new T.BufferGeometry();
		geometry.setAttribute("position", new T.Float32BufferAttribute([
			-1,
			3,
			0,
			-1,
			-1,
			0,
			3,
			-1,
			0
		], 3));
		geometry.setAttribute("uv", new T.Float32BufferAttribute([
			0,
			2,
			0,
			0,
			2,
			0
		], 2));
		const triangle = new T.Mesh(geometry, matBrush);
		triangle.frustumCulled = false;
		const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
		const savedViewport = new T.Vector4(), savedScissorBox = new T.Vector4(), targetViewport = new T.Vector4(), savedClearColor = new T.Color();
		const tolerance = (value) => Number.EPSILON * Math.max(Math.abs(value), Number.MIN_VALUE) * 8;
		function applyStage(enabled) {
			uniforms.threshold.value = settings.threshold;
			uniforms.softness.value = settings.softness;
			uniforms.strokeLength.value = settings.strokeLength;
			uniforms.inkDensity.value = settings.inkDensity;
			uniforms.backgroundSuppression.value = settings.backgroundSuppression;
			uniforms.starSize.value = settings.starSize;
			uniforms.starStrength.value = settings.starStrength;
			uniforms.intensity.value = 0;
			uniforms.inverted.value = 0;
			if (!active || !enabled) return;
			let boundary = 0;
			for (const [index, stage] of settings.sequence.entries()) {
				boundary += stage.durationMs / 1e3;
				if (elapsed + tolerance(boundary) < boundary) {
					const pose = poses.indexOf(stage.pose);
					uniforms.frame.value = pose;
					const rev = uniforms.reverseStars.value;
					const poseRev = reverseStars[pose];
					for (let i = 0; i < 4; i++) rev[i] = poseRev.includes(i) ? 1 : 0;
					const starsArr = uniforms.stars.value, poseStars = layouts[pose];
					for (let i = 0; i < 4; i++) {
						const value = poseStars[i];
						starsArr[i].set(value?.[0] ?? 0, value?.[1] ?? 0, value?.[2] ?? 0, value?.[3] ?? 1);
					}
					uniforms.intensity.value = stage.mode === "original" ? 0 : stage.intensity;
					uniforms.inverted.value = stage.mode === "inverted" ? 1 : 0;
					return;
				}
			}
		}
		class ImpactFramePass extends BasePass {
			constructor() {
				super();
				this.name = "ImpactFramePass";
				this.enabled = false;
			}
			get settings() {
				return Object.freeze({
					...settings,
					sequence: Object.freeze(settings.sequence.map((stage) => Object.freeze({ ...stage })))
				});
			}
			get active() {
				return active;
			}
			get elapsed() {
				return elapsed;
			}
			get duration() {
				return duration;
			}
			get disposed() {
				return disposed;
			}
			trigger(center, direction) {
				if (disposed || active) return false;
				this.setCenter(center ?? {
					x: .5,
					y: .5
				});
				this.setDirection(direction ?? null);
				elapsed = 0;
				active = true;
				applyStage(true);
				this.enabled = uniforms.intensity.value > 0;
				return true;
			}
			setCenter(center) {
				if (!disposed && Number.isFinite(center?.x) && Number.isFinite(center?.y)) uniforms.center.value.set(Math.min(1, Math.max(0, center.x)), Math.min(1, Math.max(0, center.y)));
				return this;
			}
			setDirection(direction) {
				if (disposed) return this;
				if (direction === null) uniforms.attackDirection.value.set(0, 0);
				else if (Number.isFinite(direction?.x) && Number.isFinite(direction?.y)) {
					const scale = Math.max(Math.abs(direction.x), Math.abs(direction.y), 1);
					uniforms.attackDirection.value.set(direction.x / scale, direction.y / scale).normalize();
				}
				return this;
			}
			setSubjects(scene, camera, objects) {
				if (!disposed) subjects.setSubjects(scene, camera, objects);
				return this;
			}
			setSubjectMask(texture) {
				if (disposed) return this;
				if (texture !== null && !texture?.isTexture) throw new TypeError("setSubjectMask requires a Texture or null.");
				externalMask = texture;
				return this;
			}
			update(dt) {
				if (disposed || !active || !Number.isFinite(dt) || dt < 0) return;
				elapsed = Math.min(duration, elapsed + dt);
				if (elapsed + tolerance(duration) >= duration) {
					elapsed = duration;
					active = false;
					this.enabled = false;
				}
				applyStage(true);
				this.enabled = active && uniforms.intensity.value > 0;
			}
			reset() {
				if (disposed) return this;
				elapsed = 0;
				active = false;
				this.enabled = false;
				applyStage(false);
				return this;
			}
			setOptions(values) {
				if (disposed) return this;
				const next = normalize(values, settings);
				if (JSON.stringify(next) !== JSON.stringify(settings)) {
					settings = next;
					duration = settings.sequence.reduce((sum, stage) => sum + stage.durationMs, 0) / 1e3;
					this.reset();
				}
				return this;
			}
			prewarm(renderer, width = 1, height = 1) {
				if (disposed || !renderer || prewarmed) return Promise.resolve();
				prewarmed = true;
				const prevInput = uniforms.tInput.value, prevSub = uniforms.tSubject.value;
				const dummyTex = new T.DataTexture(new Uint8Array([
					0,
					0,
					0,
					255
				]), 1, 1);
				dummyTex.needsUpdate = true;
				const linearRT = new T.WebGLRenderTarget(1, 1, {
					type: T.HalfFloatType,
					depthBuffer: false
				});
				if (!prevInput) uniforms.tInput.value = dummyTex;
				if (!prevSub) uniforms.tSubject.value = dummyTex;
				if (width > 0 && height > 0) this.setSize(width, height);
				const warmScene = new T.Scene();
				for (let i = 0; i < allMaterials.length; i++) {
					const mesh = new T.Mesh(geometry, allMaterials[i]);
					mesh.frustumCulled = false;
					warmScene.add(mesh);
				}
				const prevTarget = renderer.getRenderTarget();
				let compileMain, compileSub;
				try {
					renderer.setRenderTarget(this.renderToScreen ? null : linearRT);
					compileMain = typeof renderer.compileAsync === "function" ? renderer.compileAsync(warmScene, camera) : (typeof renderer.compile === "function" && renderer.compile(warmScene, camera), Promise.resolve());
					compileSub = subjects.prewarm(renderer);
				} finally {
					renderer.setRenderTarget(prevTarget);
				}
				const finish = () => {
					if (uniforms.tInput.value === dummyTex) uniforms.tInput.value = prevInput;
					if (uniforms.tSubject.value === dummyTex) uniforms.tSubject.value = prevSub;
					warmScene.clear();
					dummyTex.dispose();
					linearRT.dispose();
				};
				return Promise.all([compileMain, compileSub]).then(finish, finish);
			}
			setSize(width, height) {
				if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) uniforms.resolution.value.set(width, height);
				return this;
			}
			render(renderer, writeBuffer, readBuffer, _deltaTime, maskActive = false) {
				if (disposed) return;
				if (maskActive) throw new Error("ImpactFramePass is a full-frame effect and does not support an active MaskPass. End the mask before applying impact frames.");
				if (!readBuffer?.texture) throw new Error("ImpactFramePass requires a linear-color readBuffer.");
				if (!this.renderToScreen && !writeBuffer) throw new Error("ImpactFramePass requires a writeBuffer unless renderToScreen is enabled.");
				if (!this.renderToScreen && readBuffer === writeBuffer) throw new Error("ImpactFramePass input and output must be different render targets.");
				const previousTarget = renderer.getRenderTarget(), previousCubeFace = renderer.getActiveCubeFace(), previousMipmap = renderer.getActiveMipmapLevel();
				const previousAutoClear = renderer.autoClear, previousScissorTest = renderer.getScissorTest(), previousXr = renderer.xr.enabled;
				const gl = renderer.getContext(), previousActualScissorTest = gl.isEnabled(gl.SCISSOR_TEST);
				const hasCachedClear = typeof renderer.getClearColor === "function" && typeof renderer.getClearAlpha === "function";
				const previousClear = hasCachedClear ? null : gl.COLOR_CLEAR_VALUE !== void 0 ? gl.getParameter(gl.COLOR_CLEAR_VALUE) : null;
				let prevClearAlpha = 1;
				if (hasCachedClear) {
					renderer.getClearColor(savedClearColor);
					prevClearAlpha = renderer.getClearAlpha();
				}
				savedScissorBox.fromArray(gl.getParameter(gl.SCISSOR_BOX));
				renderer.getCurrentViewport(savedViewport);
				const destination = this.renderToScreen ? null : writeBuffer;
				let ranSubjects = false;
				try {
					renderer.autoClear = false;
					renderer.xr.enabled = false;
					uniforms.tInput.value = readBuffer.texture;
					this.setSize(readBuffer.width, readBuffer.height);
					applyStage(this.enabled);
					let subjectTexture = null;
					if (uniforms.intensity.value > 0) {
						if (externalMask) subjectTexture = externalMask;
						else {
							subjectTexture = subjects.render(renderer, readBuffer.width, readBuffer.height);
							ranSubjects = subjectTexture !== null;
						}
					}
					uniforms.tSubject.value = subjectTexture ?? readBuffer.texture;
					uniforms.hasSubject.value = subjectTexture ? 1 : 0;
					triangle.material = selectMaterial();
					renderer.setRenderTarget(destination);
					renderer.setScissorTest(false);
					if (this.clear) renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
					renderer.render(triangle, camera);
				} finally {
					renderer.autoClear = previousAutoClear;
					renderer.xr.enabled = previousXr;
					if (previousTarget) {
						targetViewport.copy(previousTarget.viewport);
						previousTarget.viewport.copy(savedViewport);
						try {
							renderer.setRenderTarget(previousTarget, previousCubeFace, previousMipmap);
						} finally {
							previousTarget.viewport.copy(targetViewport);
						}
					} else renderer.setRenderTarget(null, previousCubeFace, previousMipmap);
					renderer.setScissorTest(previousScissorTest);
					renderer.state.setScissorTest(previousActualScissorTest);
					renderer.state.scissor(savedScissorBox);
					renderer.state.viewport(savedViewport);
					if (hasCachedClear) {
						if (ranSubjects) renderer.setClearColor(savedClearColor, prevClearAlpha);
					} else if (previousClear) renderer.state.buffers.color.setClear(...previousClear, false);
				}
			}
			dispose() {
				if (disposed) return;
				active = false;
				this.enabled = false;
				disposed = true;
				uniforms.tInput.value = null;
				uniforms.tSubject.value = null;
				externalMask = null;
				subjects.dispose();
				for (let i = 0; i < allMaterials.length; i++) allMaterials[i].dispose();
				geometry.dispose();
			}
		}
		return new ImpactFramePass();
	}

//#endregion
exports.buildImpactFramePass = buildImpactFramePass;
exports.createImpactSubjectRenderer = createImpactSubjectRenderer;
exports.normalizeImpactFrameValues = normalizeImpactFrameValues;
return exports;
})({});
const buildImpactFramePass = __vfxModule.buildImpactFramePass;
const createImpactSubjectRenderer = __vfxModule.createImpactSubjectRenderer;
const normalizeImpactFrameValues = __vfxModule.normalizeImpactFrameValues;
export { buildImpactFramePass, createImpactSubjectRenderer, normalizeImpactFrameValues };
