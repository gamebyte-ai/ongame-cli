import * as THREE from "three";
var __vfxModule = (function(exports, three) {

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
three = __toESM(three, 1);

//#region src/effects/option-values.js
/** @param {unknown} value @param {number} min @param {number} max @param {number} fallback */
	function finiteRange(value, min, max, fallback) {
		return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
	}
	/** @param {unknown} value @param {string} fallback */
	function hexColor(value, fallback) {
		return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
	}

//#endregion
//#region src/effects/ice-sword-summon-options.js
	const ICE_SWORD_SUMMON = Object.freeze({
		duration: 8,
		start: 1,
		end: 2,
		color: "#52ceff",
		seed: 170127,
		maxParticles: 3030
	});
	function normalizeIceSwordSummonOptions(options = {}) {
		const o = options && typeof options === "object" ? options : {};
		return {
			size: finiteRange(o.size, .5, 1.5, 1),
			speed: finiteRange(o.speed, .25, 2, 1),
			impactTime: finiteRange(o.impactTime, .55, 3, ICE_SWORD_SUMMON.start),
			radius: finiteRange(o.radius, 1.5, 5, 3),
			spikeSize: finiteRange(o.spikeSize, .5, 3, 2),
			blastRadius: finiteRange(o.blastRadius, 2, 8, 4.8),
			holdTime: finiteRange(o.holdTime, .5, 8, 5),
			tilt: finiteRange(o.tilt, -30, 30, 15),
			glow: finiteRange(o.glow, 0, 1.8, 1),
			density: finiteRange(o.density, .25, 1.5, 1),
			iceColor: hexColor(o.iceColor, ICE_SWORD_SUMMON.color),
			coreColor: hexColor(o.coreColor, "#e1fcff"),
			deepColor: hexColor(o.deepColor, "#164382"),
			seed: Math.floor(finiteRange(o.seed, 1, 2147483647, ICE_SWORD_SUMMON.seed))
		};
	}

//#endregion
//#region src/effects/ice-sword-summon-ground.js
	const groundUniforms = `
  uniform float uTime, uHit, uEnd, uGlow, uTempo, uFinalScale;
  uniform vec3 uCore, uIce, uDeep;

  // Analytic antialiasing keeps the filigree visible on a tilted plane.
  float line(float d, float w, float aa) {
    return (1.-smoothstep(max(0.,w-aa*.55), w+aa*.65, abs(d))) *
            min(1., 2.7*w/aa);
  }
  float mist(float d, float radius) {
    float x = d / radius;
    return 1./(1.+x*x);
  }
  // Each step throws the front outward rapidly, then decelerates as it
  // reaches the next ring. The last detonation tears through all three.
  float pressureRadius(float age) {
    float a = max(age,0.) / uTempo;
    float r = .04, span = .31, interval = .215;
    if (a >= .445) {a -= .445; r = .68; span = .57; interval = .38;}
    else if (a >= .215) {a -= .215; r = .35; span = .33; interval = .23;}
    float x = min(1.,a/interval);
    return r + span*x*(1.76-.76*x);
  }
  float detonation(float age) {
    float t = clamp(age/.53,0.,1.);
    return .09+1.39*t*(2.-t);
  }
`;
	const sealFragment = groundUniforms + `
  varying vec2 vGround;
  float stroke(vec2 p, vec2 a, vec2 b) {
    vec2 v = b-a;
    return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
  }
  void main() {
    vec2 p = vGround;
    float r = length(p);
    float angle = atan(p.y, p.x+1e-7);
    float aa = max(.0007, min(.035, fwidth(r)));
    float dt = uTime-uHit;
    float charge = clamp(uTime/uHit,0.,1.);
    float awaken = smoothstep(0.,.26,charge);
    float inscribe = smoothstep(.04,.54,charge);
    float release = smoothstep(0.,.06,dt);
    float fade = 1.-smoothstep(.06,.41,uTime-uEnd);
    float flash = max(0.,1.-abs(dt)*4.);
    float flicker = .5+.5*cos(angle*4.-uTime*2.);

    // Four large cut gems and four lesser ones break up the twin engraved rims.
    // Fold a 45-degree wedge onto its bisector for paired silver leaves.
    float a = abs(mod(angle+.39269908,.78539816)-.39269908);
    vec2 q = vec2(cos(a),sin(a))*r;
    float size = mix(.64,1.,step(0.,cos(4.*angle)));
    vec2 gem = vec2(q.x-.950,q.y)/size;
    float etch = 0.;
    if (r>.66 && r<1.10) {
      float gap = smoothstep(.045,.071,gem.y);
      float band = max(line(r-1.,.0054,aa),line(r-.913,.0038,aa)*.78);
      float lace = abs(fract(angle*15.278875)-.5); // 96 hand-cut notches
      float chevron = line(r-.951-(lace-.25)*.049,.0024,aa);
      float notch = line(r-.981,.0022,aa) * (1.-smoothstep(.16,.27,lace));
      float rim = gap * (band + .42*chevron + .57*notch);
      float kite = abs(gem.x)*.6+gem.y;
      float carving = max(line(kite-.050,.004,aa),line(kite-.028,.003,aa)*.72);
      float jewel = 1.-smoothstep(.007,.021,kite);
      float tip = stroke(gem,vec2(-.155,0.),vec2(-.036,.025));
      float barb = stroke(gem,vec2(-.118,.047),vec2(-.049,.023));
      float leaf = line(min(tip,barb),.0036,aa);
      etch = max(rim,max(carving,leaf*.76)) + jewel;
      float shoulder = line(length(q-vec2(.521,.213))-.341,.0026,aa);
      etch += .41*shoulder*smoothstep(.66,.79,r)*(1.-smoothstep(.109,.204,q.y));
    }
    float ring = inscribe * fade * (1.-.42*smoothstep(.02,.45,dt));
    float enamel = ring * (.88+.095*flicker+.16*flash);
    float silver = etch * enamel;
    float halo = (mist(r-.971,.047)*.13+mist(length(gem),.06)*.21) * ring;

    // A six-point snowflake counter-rotates against the fine inner chased arcs.
    float orb = 0., spring = 0.;
    if (dt < .16 && r < .79) {
      float turn = uTime*.9+charge*charge*.53;
      float petal = abs(mod(angle+turn+.523599,1.047198)-.523599);
      vec2 s = vec2(cos(petal),sin(petal))*r;
      float spine = stroke(s,vec2(.06,0.),vec2(.414,0.));
      float lower = stroke(s,vec2(.17,0.),vec2(.255,.094));
      float upper = stroke(s,vec2(.235,0.),vec2(.355,.074));
      float diamond = abs(s.x-.323)*.61+s.y;
      float snow = max(line(min(spine,min(lower,upper)),.0048,aa),
                       line(diamond-.053,.003,aa));
      float etched = line(r-.225,.0031,aa)+line(r-.278,.0038,aa);
      float cut = smoothstep(-.6,.1,cos(angle*12.-uTime*7.));
      float hub = .485*smoothstep(0.,.63,charge);
      float scaleIn = smoothstep(0.,.67,charge-r*.26);
      float circle = line(r-hub,.009,aa)+.62*line(r-hub+.04,.0038,aa)
                    +.68*cut*line(r-hub-.036,.0043,aa);
      float light = (.62+.38*charge) * (1.-smoothstep(0.,.16,dt)) * awaken;
      orb = light * (circle + scaleIn*(snow*.75 + etched*.47)
           + (1.-smoothstep(.026,.088,r))*.96);
      spring = light * (.39*mist(r-hub,.039)+.17*mist(r-hub,.112)
             +.62*mist(r,.109)+.12*mist(r,.33));
    }

    float glow = uGlow * (halo*(1.-smoothstep(1.14,1.28,r)) + spring*(1.-smoothstep(.62,.79,r)));
    float luminous = silver+orb;
    float ink = min(1.,luminous+glow);
    vec3 tint = mix(uIce,uCore,clamp(.21+1.03*luminous,0.,1.));
    float rimFrost = .24*mist(r-.966,.059)*inscribe*fade;
    float opacity = max(rimFrost,.074*inscribe*(1.-smoothstep(.91,1.,r))*(1.-release));
    vec3 base = uDeep*.35;
    float alpha = opacity*(1.-ink)+ink;
    vec3 color = (base*opacity*(1.-ink)+tint*ink) / max(alpha,.0001);
    gl_FragColor = vec4(color,alpha);
    #include <colorspace_fragment>
  }
`;
	const frostLattice = `
  float frostHash(vec2 p) {
    vec3 v = fract(vec3(p.xyx) * vec3(.1031,.11369,.13787));
    v += dot(v, v.yzx + 19.19);
    return (v.x + v.y) * v.z;
  }
`;
	const frostFragment = groundUniforms + frostLattice + `
  varying vec2 vGround;
  float hash(vec2 p) {return fract(frostHash(p));}
  #ifdef POWDER
  uniform highp sampler2D uPowder;
  #endif
  float grain(vec2 p) {
    vec2 i = floor(p), q = fract(p);
    q = q*q*(3.-2.*q);
    #ifdef POWDER
    vec4 h=fract(texelFetch(uPowder,ivec2(i)+ivec2(752,240),0));
    return mix(mix(h.x,h.y,q.x),mix(h.z,h.w,q.x),q.y);
    #else
    return mix(mix(hash(i), hash(i+vec2(1.,0.)), q.x),
               mix(hash(i+vec2(0.,1.)), hash(i+1.), q.x), q.y);
    #endif
  }
  // Each rotating arc has a pointed tail and a chipped, swept-back lip.
  // Integer winding counts keep the pattern seamless across atan's cut.
  float iceArc(float phase, float dist, float life, float chips, float aa) {
    float u = fract(phase);
    float cut = smoothstep(.35,1.,life);
    float taper = smoothstep(.02,.17,u) * (1.-smoothstep(.27,.91,u+.61*cut));
    float lip = dist+.084*u*u+.019*(chips-.5);
    float width = .004+.014*taper;
    return taper * ((.62+.26*chips)*line(lip,width,aa)
          + .38*line(lip+.039+.03*u,.0045,aa)*smoothstep(.26,.58,chips)
          + .34*mist(lip,.043)*uGlow);
  }
  void main() {
    // The wave travels farther than the frozen floor. Keep the ice texture,
    // roots and fissures fixed in world space as the outer decal expands.
    float end = uTime-uEnd;
    bool finalWave = end>=0. && end<.93;
    float extent = finalWave ? uFinalScale : 1.;
    vec2 p = vGround*extent;
    float r = length(p);
    float aa = clamp(fwidth(r),.0006,.029);
    float dt = (uTime-uHit)/uTempo;
    float front = pressureRadius(uTime-uHit);
    if (r>front+.19 && end<0.) {gl_FragColor=vec4(0.);return;}
    float waveR = r/extent;
    if (finalWave && r>1.3 && waveR>detonation(end)+.21) {gl_FragColor=vec4(0.);return;}
    // Beyond 1.12 + max(abs(uneven)), only a live wave contributes.
    if (r>1.254 && ((!finalWave && dt>=1.08) || end>=.895)) {gl_FragColor=vec4(0.);return;}
    float n = grain(p*10.+1.3)*.62 + grain(p*27.)*.38;
    float salt = grain(p*88.);
    float vein = grain(p*42.+n*2.);
    float chips = .63*n+.37*vein;
    float uneven = .21*(chips-.5)+.057*(salt-.5);
    float frozen = (1.-smoothstep(.73,1.12,r+uneven)) *
                   smoothstep(-.045,.11,front-r-uneven) *
                   (1.-smoothstep(.21,1.36,end-.12*r));
    float stria = smoothstep(.55,.85,vein*.43+salt*.22+n*.35);
    // Contact shadows below each ice crown separate the ice rings
    // on bright surfaces, and keep the cold blue between them visible.
    float d = abs(r+.34*uneven);
    float root = min(d,min(abs(d-.35),abs(d-.68)));
    float shadow = frozen*(.34+.66*mist(root,.086));
    vec3 floorTint = mix(uDeep*.21, uIce, (.19*n+.24*stria)*(1.-shadow));
    float alpha = frozen*(.055+.21*n+.065*salt+.21*stria)+.56*shadow;
    float light = 0.;
    if (end<.17) {
      float chilled = smoothstep(.05,.24,dt)*frozen*(1.-smoothstep(.0,.17,end));
      float band = min(abs(r-.35),abs(r-.68));
      float split = abs(fract(atan(p.y,p.x+1e-7)*3.8197186 + .08*chips)-.5);
      float filigree = smoothstep(.02,.16,split)*(.47+.53*chips);
      float trace = line(band-.048-.051*split*split,.0036,aa)
                  +.37*line(band-.072,.0028,aa)
                  +.61*mist(band,.068)*uGlow;
      light = chilled*filigree*trace*.56;
    }
    if ((dt < 1.08 && end < 0.) || finalWave) {
      aa /= extent;
      float age = finalWave ? end : dt;
      float heading = atan(p.y,p.x+1e-7);
      float bend = sin(heading*3.+.8)+.52*sin(heading*7.-.1);
      float tooth = abs(fract(heading*5.729578+.48*bend)-.5)*2.;
      float tear = .016*bend+.079*tooth*tooth+.46*uneven;
      float phase = dt<.215 ? dt : (dt<.445 ? dt-.215 : dt-.445);
      float push = finalWave ? 1. : 1.-smoothstep(0.,.24,phase);
      float fade = finalWave ? 1.-smoothstep(.23,.48,end) : 1.-smoothstep(.61,.86,dt);
      float radius = finalWave ? detonation(end) : front;
      float width = finalWave ? .021 : .009+.008*push;
      float gap = waveR-radius-tear*smoothstep(.03,.53,waveR);
      if (fade>0.) {
        float lip = line(gap,width,aa)+.61*line(gap+.041+.06*tooth,width*.55,aa);
        float spray = smoothstep(.4,.71,.73*chips+.27*salt);
        float churn = mist(gap+.059,.084)*spray;
        float hollow = mist(gap+.148,.052);
        light += fade*(.61+.43*push)*((.49+.56*chips)*lip+.54*churn
                 +.31*mist(gap,.047)*uGlow)*(1.-smoothstep(1.13,1.29,waveR));
        alpha = max(alpha,.73*hollow*fade);
        floorTint *= 1.-.74*fade*hollow;
      }
      // Torn arcs and an inner reflected wave peel off the leading edge.
      float sweep = heading+.14*bend;
      float life = min(1.,age/(finalWave ? .84 : 1.08));
      float wake = finalWave ? detonation(max(0.,end-.115)) : pressureRadius((dt-.117)*uTempo);
      float curl = iceArc((sweep-5.1*age)*.63662,gap+.097,life,chips,aa)
                 + iceArc((-sweep-4.8*age)*.477465+.38,waveR-wake+.035*bend,life,1.-chips,aa);
      light += .71*curl*smoothstep(.025,.115,age)*(1.-smoothstep(.49,.98,life));
      if (finalWave) {
        float tail = clamp((end-.08)/.84,0.,1.);
        float ring = .08+1.14*tail*(2.-tail);
        float splinter = waveR-ring+.024*bend-.14*tooth*tooth;
        light += (line(splinter,.009,aa)+.35*mist(splinter,.056)*uGlow) *
                 smoothstep(.02,.16,tail)*(1.-smoothstep(.29,.97,tail))*(.21+.65*salt);
      }
    }
    float ink = min(1.,light)*(1.-smoothstep(1.20,1.296,waveR));
    float opacity = ink+alpha*(1.-ink);
    vec3 tint = mix(uIce,uCore,smoothstep(.36,1.05,light));
    vec3 color = (floorTint*alpha*(1.-ink)+tint*ink) / max(opacity,.0001);
    gl_FragColor = vec4(color,opacity);
    #include <colorspace_fragment>
  }
`;
	function crackNetwork(seed) {
		let state = seed | 0;
		function random() {
			state = Math.imul(state, 1664525) + 1013904223 | 0;
			return (state >>> 0) / 4294967296;
		}
		const vertices = [], data = [], indices = [];
		function fork(x, z, heading, length, width, count, depth) {
			const path = [[x, z]];
			let angle = heading;
			for (let i = 1; i <= count; i++) {
				angle = heading + (angle - heading) * .24 + (random() - .5) * .93;
				const step = length / count * (.74 + random() * .52);
				x += Math.cos(angle) * step;
				z += Math.sin(angle) * step;
				path.push([x, z]);
				if (depth && i > 1 && i < count - 1 && random() < (depth === 2 ? .52 : .41)) {
					const sign = random() < .5 ? 1 : -1;
					fork(x, z, angle + sign * (.59 + random() * .73), length * (.13 + .21 * random()), width * .5, depth === 2 ? 5 : 3, depth - 1);
				}
			}
			const first = vertices.length / 3;
			const bleed = width * 5.5 + .012;
			for (let i = 0; i <= count; i++) {
				const [cx, cz] = path[i];
				const prev = path[Math.max(0, i - 1)], next = path[Math.min(i + 1, count)];
				const dx = next[0] - prev[0], dz = next[1] - prev[1];
				const scale = bleed / Math.max(1e-5, Math.hypot(dx, dz));
				const core = width * (1 - i / count) * (.68 + .71 * random());
				for (const side of [-1, 1]) {
					vertices.push(cx - dz * scale * side, 0, cz + dx * scale * side);
					data.push(side * bleed, core, Math.hypot(cx, cz), depth);
				}
				const a = first + i * 2;
				if (i) indices.push(a - 2, a - 1, a, a, a - 1, a + 1);
			}
		}
		for (let i = 0; i < 12; i++) {
			const heading = Math.PI / 6 * (i + (random() - .5) * .55);
			const length = .84 + .36 * random() + (i % 3 === 0 ? .18 : 0);
			fork(Math.cos(heading) * .09, Math.sin(heading) * .09, heading, length, .0055 + .0049 * random(), 14, 2);
		}
		const geometry = new three.BufferGeometry();
		geometry.setAttribute("position", new three.Float32BufferAttribute(vertices, 3));
		geometry.setAttribute("aCrack", new three.Float32BufferAttribute(data, 4));
		geometry.setIndex(indices);
		return geometry;
	}
	const cracksFragment = groundUniforms + `
  varying vec4 vCrack;
  void main() {
    float r = vCrack.z;
    float dt = uTime-uHit;
    float d = abs(vCrack.x);
    float wave = pressureRadius(max(0.,dt))-r-.041*(2.-vCrack.w);
    float flash = detonation(uTime-uEnd)-r/uFinalScale;
    float burst = step(uEnd,uTime)*smoothstep(-.085,.005,flash)*(1.-smoothstep(.05,.49,flash));
    float surge = .78*(1.-smoothstep(.01,.31,wave))+1.27*burst;
    float w = vCrack.y*(1.+surge*(.65+.18*vCrack.w));
    float aa = max(.0007, fwidth(vCrack.x));
    float core = min(1.,2.8*w/aa)*
                 (1.-smoothstep(max(0.,w-aa*.52),w+.62*aa,d));
    float glow = (1.-smoothstep(0.,5.*vCrack.y+.009,d))*min(1.,w*315.);
    float hold = 1.-smoothstep(.69+.17*surge,1.37,r);
    float strength = smoothstep(-.1,.035,wave) * hold *
                  (1.-smoothstep(.09,.63,uTime-uEnd-r*.14));
    float shine = .5+.5*sin(17.*r-3.5*uTime+vCrack.w);
    vec3 hue = mix(uIce,uCore,min(1.,core*.69+.29*surge+.13*shine));
    float alpha = (.49+.123*vCrack.w+.14*shine+.31*surge)*core
                  + uGlow*(.18+.31*surge)*glow;
    gl_FragColor = vec4(hue,min(1.,alpha*strength));
    #include <colorspace_fragment>
  }
`;
	function createFrostGround(group, uniforms, seed, geometryFor = (_, create) => create()) {
		function decal(name, geometry, vertexShader, fragmentShader, order) {
			const mat = new three.ShaderMaterial({
				uniforms,
				vertexShader,
				fragmentShader,
				transparent: true,
				side: three.DoubleSide,
				depthWrite: false,
				depthTest: true,
				toneMapped: false
			});
			mat.forceSinglePass = true;
			const mesh = new three.Mesh(geometry, mat);
			mesh.name = name;
			mesh.position.y = .011 + .002 * order;
			mesh.renderOrder = order;
			group.add(mesh);
			return mesh;
		}
		const disk = geometryFor("disk", () => new three.CircleGeometry(1.3, 72).rotateX(-Math.PI / 2));
		const groundVertex = `
    varying vec2 vGround;
    void main() {
      vGround = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    }
  `;
		const field = decal("Frost waves", disk, groundVertex, frostFragment, 0);
		const seal = decal("Frost seal", disk, groundVertex, sealFragment, 1);
		const cracks = decal("Frost fissures", geometryFor("cracks", () => crackNetwork(seed)), `
    attribute vec4 aCrack;
    varying vec4 vCrack;
    void main() {
      vCrack = aCrack;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    }
  `, cracksFragment, 2);
		return function updateGround(settings, t) {
			seal.scale.set(settings.radius, 1, settings.radius);
			const end = t - uniforms.uEnd.value;
			const outer = settings.blastRadius * (end >= 0 && end < .93 ? uniforms.uFinalScale.value : 1);
			field.scale.set(outer, 1, outer);
			cracks.scale.set(settings.blastRadius, 1, settings.blastRadius);
			field.visible = t >= uniforms.uHit.value && t < uniforms.uEnd.value + 1.51;
			seal.visible = t > 0 && t < uniforms.uEnd.value + .41;
			cracks.visible = t >= uniforms.uHit.value && t < uniforms.uEnd.value + .84;
		};
	}

//#endregion
//#region src/effects/ice-sword-summon-runtime.js
	const TAU = Math.PI * 2;
	function randomStream(seed) {
		let state = seed | 0;
		return () => ((state = Math.imul(state, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
	}
	function facets(capacity = 36) {
		let xyz = new Float32Array(3 * capacity), data = new Float32Array(4 * capacity);
		let index = new Uint16Array(6 * capacity), count = 0, used = 0;
		function grow(a) {
			const next = new a.constructor(a.length * 2);
			next.set(a);
			return next;
		}
		function ring(points, kind) {
			while (count + points.length > xyz.length / 3) {
				xyz = grow(xyz);
				data = grow(data);
			}
			const ids = new Array(points.length);
			for (let i = 0; i < points.length; i++) {
				const p = points[i], j = count * 3, k = count * 4;
				xyz[j] = p[0];
				xyz[j + 1] = p[1];
				xyz[j + 2] = p[2];
				data[k] = kind;
				data[k + 1] = p[3] ?? 0;
				data[k + 2] = p[4] ?? 0;
				data[k + 3] = p[5] ?? 0;
				ids[i] = count++;
			}
			return ids;
		}
		function distinct(i, j) {
			i *= 3;
			j *= 3;
			return xyz[i] !== xyz[j] || xyz[i + 1] !== xyz[j + 1] || xyz[i + 2] !== xyz[j + 2];
		}
		function bridge(a, b) {
			while (used + 6 * a.length > index.length) index = grow(index);
			for (let i = 0; i < a.length; i++) {
				const j = (i + 1) % a.length;
				if (distinct(a[i], a[j])) {
					index[used++] = a[i];
					index[used++] = a[j];
					index[used++] = b[i];
				}
				if (distinct(b[i], b[j])) {
					index[used++] = a[j];
					index[used++] = b[j];
					index[used++] = b[i];
				}
			}
		}
		function finish() {
			const g = new three.BufferGeometry();
			g.setAttribute("position", new three.BufferAttribute(xyz.subarray(0, count * 3), 3));
			g.setAttribute("cut", new three.BufferAttribute(data.subarray(0, count * 4), 4));
			g.setIndex(new three.BufferAttribute(index.subarray(0, used), 1));
			return g;
		}
		return {
			ring,
			bridge,
			finish
		};
	}
	function forgeBlade() {
		const { ring, bridge, finish } = facets(6100);
		const bands = [
			[
				0,
				1.06,
				.11
			],
			[
				.065,
				1,
				.84
			],
			[
				.24,
				.72,
				.14
			],
			[
				.39,
				.82,
				.025
			],
			[
				.47,
				.9,
				.82
			],
			[
				.53,
				1,
				.38
			],
			[
				.6,
				.98,
				.08
			],
			[
				.65,
				.69,
				.02
			],
			[
				.77,
				.64,
				.33
			],
			[
				.94,
				.2,
				.56
			],
			[
				1,
				0,
				1
			]
		];
		const section = [...bands.slice(1).reverse().map(([x, z, c]) => [
			-x,
			z,
			c
		]), ...bands];
		const outline = [...section, ...section.slice(1, -1).reverse().map(([x, z, c]) => [
			x,
			-z,
			c
		])];
		let prev;
		for (const [y, width, depth, flare] of [
			[
				0,
				0,
				0,
				1
			],
			[
				.57,
				.194,
				.099,
				1
			],
			[
				1.38,
				.264,
				.133,
				1
			],
			[
				1.92,
				.292,
				.15,
				1
			],
			[
				2.03,
				.32,
				.154,
				1
			],
			[
				2.07,
				.393,
				.151,
				.84
			],
			[
				2.14,
				.335,
				.146,
				.95
			],
			[
				2.47,
				.32,
				.15,
				1
			],
			[
				2.57,
				.412,
				.16,
				.88
			],
			[
				2.68,
				.338,
				.16,
				1
			],
			[
				2.96,
				.31,
				.156,
				1
			],
			[
				3.09,
				.431,
				.164,
				.82
			],
			[
				3.21,
				.32,
				.15,
				1
			],
			[
				3.43,
				.24,
				.138,
				1
			],
			[
				3.5,
				0,
				0,
				1
			]
		]) {
			const r = ring(outline.map(([x, z, c]) => [
				x * width * (Math.abs(x) > .77 ? 1 : flare),
				y,
				z * depth,
				c,
				Math.abs(x)
			]), 0);
			if (prev) bridge(prev, r);
			prev = r;
		}
		function sweep(path, kind, axis = 0, side = 1, face = 1) {
			let a;
			for (const [x, y, w, d, z = 0] of path) {
				const r = ring([
					[
						1,
						0,
						.94
					],
					[
						.71,
						.74,
						.59
					],
					[
						.55,
						.79,
						.12
					],
					[
						.48,
						.86,
						.8
					],
					[
						0,
						1,
						.27
					],
					[
						-.44,
						.9,
						.085
					],
					[
						-.71,
						.74,
						.35
					],
					[
						-1,
						0,
						.9
					],
					[
						-.71,
						-.74,
						.35
					],
					[
						-.44,
						-.9,
						.085
					],
					[
						0,
						-1,
						.27
					],
					[
						.48,
						-.86,
						.8
					],
					[
						.55,
						-.79,
						.12
					],
					[
						.71,
						-.74,
						.59
					]
				].map(([u, v, c]) => [
					side * (x + (axis ? u * w : 0)),
					y + (axis ? 0 : u * w),
					face * (z + v * d),
					c,
					Math.abs(u)
				]), kind);
				if (a) bridge(a, r);
				a = r;
			}
		}
		function turn(profile, kind, n = 16) {
			let last;
			for (const [y, r, c] of profile) {
				const next = ring(Array.from({ length: n }, (_, i) => [
					r * Math.cos(TAU * i / n),
					y,
					r * Math.sin(TAU * i / n),
					c
				]), kind);
				if (last) bridge(last, next);
				last = next;
			}
		}
		function jewel(x, y, z, w, h, d, kind = 2) {
			let a;
			for (const [offset, r, light] of [
				[
					-1,
					0,
					1
				],
				[
					-.47,
					.69,
					.36
				],
				[
					0,
					1,
					.85
				],
				[
					.47,
					.69,
					.14
				],
				[
					1,
					0,
					.96
				]
			]) {
				const b = ring(Array.from({ length: 8 }, (_, i) => {
					const k = i * TAU / 8, s = i % 2 ? .83 : 1;
					return [
						x + r * w * Math.cos(k) * s,
						y + r * h * Math.sin(k) * s,
						z + offset * d,
						light,
						i % 2
					];
				}), kind);
				if (a) bridge(a, b);
				a = b;
			}
		}
		for (const s of [-1, 1]) {
			sweep([
				[
					0,
					3.48,
					.19,
					.16
				],
				[
					.25,
					3.485,
					.148,
					.137
				],
				[
					.395,
					3.53,
					.097,
					.103
				],
				[
					.54,
					3.52,
					.091,
					.093
				],
				[
					.65,
					3.5,
					.14,
					.115
				],
				[
					.73,
					3.435,
					.149,
					.1
				],
				[
					.8,
					3.34,
					.093,
					.07
				],
				[
					.86,
					3.18,
					0,
					0
				]
			], 1, 0, s);
			sweep([
				[
					.735,
					3.39,
					0,
					0
				],
				[
					.694,
					3.52,
					.119,
					.115
				],
				[
					.68,
					3.64,
					.059,
					.06
				],
				[
					.618,
					3.8,
					0,
					0
				]
			], 1, 1, s);
			sweep([
				[
					.22,
					3.48,
					.046,
					.03
				],
				[
					.3,
					3.6,
					.056,
					.057
				],
				[
					.346,
					3.75,
					0,
					0
				]
			], 1, 1, s);
			for (const f of [-1, 1]) {
				sweep([
					[
						.19,
						3.48,
						0,
						0,
						.141
					],
					[
						.34,
						3.541,
						.027,
						.022,
						.119
					],
					[
						.55,
						3.54,
						.018,
						.021,
						.091
					],
					[
						.66,
						3.51,
						.029,
						.025,
						.114
					],
					[
						.77,
						3.405,
						0,
						0,
						.086
					]
				], 2, 0, s, f);
				sweep([
					[
						.185,
						3.44,
						0,
						0,
						.116
					],
					[
						.23,
						3.31,
						.082,
						.068,
						.115
					],
					[
						.2,
						3.17,
						.061,
						.05,
						.125
					],
					[
						.137,
						3.04,
						.038,
						.041,
						.142
					],
					[
						.08,
						2.78,
						.025,
						.019,
						.15
					],
					[
						.045,
						2.48,
						0,
						0,
						.144
					]
				], 1, 1, s, f);
				sweep([
					[
						.08,
						3.42,
						.05,
						.069,
						.145
					],
					[
						.167,
						3.5,
						.13,
						.083,
						.142
					],
					[
						.09,
						3.66,
						.088,
						.048,
						.14
					],
					[
						.016,
						3.84,
						0,
						0,
						.13
					]
				], 1, 1, s, f);
			}
		}
		for (const f of [-1, 1]) {
			jewel(0, 3.49, .156 * f, .304, .374, .105, 1);
			jewel(0, 3.49, .222 * f, .211, .29, .09, 4);
			jewel(0, 3.49, .274 * f, .153, .222, .085);
			jewel(0, 2.55, .162 * f, .112, .413, .039, 1);
			jewel(0, 2.55, .195 * f, .074, .31, .042);
			for (let i = 0; i < 4; i++) jewel(0, 2.12 - i * .19, (.159 - i * .005) * f, .037 - i * .004, .076 - i * .008, .021);
		}
		turn([
			[
				3.62,
				0,
				0
			],
			[
				3.64,
				.137,
				.2
			],
			[
				3.82,
				.126,
				.35
			],
			[
				4.68,
				.116,
				.17
			],
			[
				4.79,
				.13,
				.32
			],
			[
				4.82,
				0,
				.1
			]
		], 3, 20);
		for (const s of [-1, 1]) {
			let a;
			for (let i = 0; i <= 150; i++) {
				const p = i / 150, theta = s * p * TAU * 4.5, r = .128 - .011 * p;
				const b = ring(Array.from({ length: 5 }, (_, k) => {
					const u = TAU * k / 5, radius = r + .007 * Math.cos(u);
					return [
						radius * Math.sin(theta),
						3.74 + p * .99 + .013 * Math.sin(u),
						radius * Math.cos(theta),
						k === 0 ? .52 : .11
					];
				}), 4);
				if (a) bridge(a, b);
				a = b;
			}
		}
		for (const y of [
			3.74,
			4.22,
			4.73
		]) {
			const r = y === 4.22 ? .144 : .162;
			turn([
				[
					y - .076,
					0,
					.1
				],
				[
					y - .073,
					r * .93,
					.78
				],
				[
					y - .051,
					r,
					.4
				],
				[
					y - .04,
					r * .96,
					.023
				],
				[
					y + .036,
					r * .956,
					.26
				],
				[
					y + .046,
					r,
					.91
				],
				[
					y + .067,
					r * .9,
					.35
				],
				[
					y + .07,
					0,
					.04
				]
			], 1);
			for (let i = 0; i < 8; i++) jewel(r * .97 * Math.cos(i * TAU / 8), y, r * .97 * Math.sin(i * TAU / 8), .015, .026, .015, 4);
		}
		turn([
			[
				4.77,
				0,
				.1
			],
			[
				4.8,
				.135,
				.08
			],
			[
				4.86,
				.181,
				.47
			],
			[
				4.92,
				.125,
				.86
			],
			[
				4.96,
				0,
				.3
			]
		], 1);
		jewel(0, 5, 0, .163, .231, .162);
		for (const s of [-1, 1]) {
			for (const f of [-1, 1]) sweep([
				[
					.065,
					4.778,
					0,
					0,
					.03
				],
				[
					.121,
					4.884,
					.073,
					.077,
					.049
				],
				[
					.206,
					4.995,
					.056,
					.057,
					.064
				],
				[
					.215,
					5.101,
					.041,
					.04,
					.056
				],
				[
					.156,
					5.267,
					0,
					0,
					.02
				]
			], 1, 1, s, f);
			sweep([
				[
					0,
					4.798,
					0,
					0,
					.11
				],
				[
					0,
					4.93,
					.074,
					.041,
					.141
				],
				[
					0,
					5.052,
					.054,
					.028,
					.151
				],
				[
					0,
					5.157,
					0,
					0,
					.127
				]
			], 1, 1, 1, s);
		}
		return finish();
	}
	function crystalFan(rand, tips) {
		const V = three.Vector3;
		const groups = [
			9,
			14,
			21
		], total = groups.reduce((sum, n) => sum + n, 0);
		const roots = new Float32Array(total * 23 * 6 * 4), offsets = [
			.04,
			.35,
			.68
		];
		const { ring, bridge, finish } = facets(roots.length / 4);
		let offset = 0;
		const scratch = new V();
		function facet(points, root) {
			for (let i = 0; i < points.length; i++, offset += 4) roots.set(root, offset);
			return ring(points, 5);
		}
		for (let wave = 0; wave < 3; wave++) {
			const count = groups[wave];
			for (let i = 0; i < count; i++) {
				const a = (i + .22 * (rand() - .5) + [
					.64,
					.26,
					.59
				][wave]) * TAU / count;
				const crown = (i % 3 === 0 ? 1.1 : i % 3 === 1 ? .67 : .87) * (.93 + .14 * rand());
				const height = [
					1.66,
					1.38,
					1.04
				][wave] * crown;
				const reach = [
					.87,
					.83,
					.81
				][wave] * (.85 + .37 * rand());
				for (let j = 0; j < 3; j++) {
					const ang = a + [
						0,
						1,
						-1
					][j] * (.071 + .12 * rand()) / (wave * .56 + 1);
					const x = Math.cos(ang), z = Math.sin(ang);
					const phase = offsets[wave] + (rand() - .5) * .049;
					const root = [
						phase * x,
						phase * z,
						wave,
						.042 * rand() + j * .012
					];
					const y = height * (.69 + .29 * Math.sin(3 * ang + .26) ** 2 + .13 * Math.max(0, -z)) * [
						1,
						.65,
						.38
					][j];
					const len = reach * [
						.87,
						.6,
						.78
					][j];
					const shear = [
						.39,
						-.23,
						.12
					][j] * Math.cos(ang * 5 - wave);
					const tip = new V(x * len - z * shear, y, z * len + x * shear);
					const axis = tip.clone().normalize(), cross = new V(-z, 0, x), ortho = cross.clone().cross(axis);
					const wide = (.166 + .073 * rand()) * [
						1,
						.71,
						.53
					][j] * (1 - .075 * wave);
					const bend = wide * (rand() - .5) * 1.16, tone = rand();
					const n = 6, twist = rand() * TAU;
					const planes = Array.from({ length: n }, (_, k) => {
						const theta = k * TAU / n + twist + .08 * rand();
						return [
							Math.cos(theta),
							Math.sin(theta),
							.83 + .36 * rand(),
							rand(),
							k % 2 === 0 ? .02 + .21 * rand() : .71 + .28 * rand()
						];
					});
					let prev;
					for (const [f, rad, noise] of [
						[
							-.18,
							0,
							0
						],
						[
							.01,
							1.09,
							.035
						],
						[
							.26,
							1,
							.081
						],
						[
							.62,
							.7,
							.15
						],
						[
							.84,
							.35,
							.084
						],
						[
							1,
							0,
							0
						]
					]) {
						const next = facet(planes.map(([c, s, m, p, q]) => {
							const h = f + (p - .5) * noise * 2;
							const v = scratch.copy(tip).multiplyScalar(h).addScaledVector(cross, c * wide * rad * m + bend * h * (1 - h)).addScaledVector(ortho, s * wide * rad * .84);
							return [
								v.x,
								v.y - .053 * (1 - h),
								v.z,
								h,
								q,
								tone
							];
						}), root);
						if (prev) bridge(prev, next);
						prev = next;
					}
					tips.push({
						root,
						tip
					});
					if (j === 0) {
						let foot;
						for (const [level, radius] of [
							[-.18, 0],
							[-.018, 1.43],
							[.13, 1.24],
							[.204, .81],
							[.255, 0]
						]) {
							const r = facet(planes.map(([c, s, m, p, q]) => [
								c * wide * radius * m + .06 * x,
								level + radius * .097 * (p - .5),
								s * wide * radius + .06 * z,
								level * .83,
								q,
								tone * .68
							]), root);
							if (foot) bridge(foot, r);
							foot = r;
						}
					}
				}
			}
		}
		const g = finish();
		g.setAttribute("rootInfo", new three.BufferAttribute(roots, 4));
		return g;
	}
	const common = `
  uniform float uTime,uHit,uEnd,uGlow,uTilt,uSpan,uCount,uTravel,uSpike,uBlast,uTempo,uFinalScale;
  float waveStart(float layer){
    return layer<.5?0.:(layer<1.5?.215:.445);
  }
  vec3 rootPoint(vec4 info){return vec3(info.x*uBlast,-.024,info.y*uBlast);}
  float growTime(vec4 info){return (uTime-uHit)/uTempo-waveStart(info.z)-info.w;}
  float thrust(float dt){
    float x=clamp(dt/.205,0.,1.);
    return (1.-pow(1.-x,3.))*(1.+.042*sin(3.141593*x));
  }
  uniform vec3 uCore,uIce,uDeep;
  float sat(float x){return clamp(x,0.,1.);}
  float sq(float x){return x*x;}
  float rawHash(vec3 p){
    p=fract(p*.1031); p+=dot(p,p.yzx+33.33);
    return (p.x+p.y)*p.z;
  }
  float hash(vec3 p){return fract(rawHash(p));}
  vec2 rot(vec2 p,float angle){
    float c=cos(angle),s=sin(angle);
    return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
  }
`;
	const solidVertex = common + `
  attribute vec4 cut,rootInfo;
  varying vec2 vBirth;
  varying vec3 vView,vLocal;
  varying vec4 vCut;
  void main(){
    vec3 p=position;
    vBirth=vec2(uTime-uHit,0.);
    if(cut.x>4.5){
      float age=growTime(rootInfo);
      if(age<=0. || uTime-uEnd>.124+rootInfo.z*.035){
        gl_Position=vec4(2.,2.,2.,1.);return;
      }
      float end=max(0.,uTime-uEnd-rootInfo.z*.035);
      float rise=thrust(age);
      vBirth=vec2(age,rootInfo.z);
      p*=uSpike*rise;
      p+=rootPoint(rootInfo);
      p.xz*=1.+end*1.65;
      p.y+=end*1.48;
    }
    vLocal=position;
    vCut=cut;
    vec4 vp=modelViewMatrix*vec4(p,1.);
    vView=vp.xyz;
    gl_Position=projectionMatrix*vp;
  }
`;
	const solidFragment = common + `
  varying vec2 vBirth;
  varying vec3 vView,vLocal;
  varying vec4 vCut;
  float frost(vec3 p) {
    vec3 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec2 b=vec2(1.,0.);
    return mix(
      mix(mix(hash(i),hash(i+b.xyy),f.x),mix(hash(i+b.yxy),hash(i+b.xxy),f.x),f.y),
      mix(mix(hash(i+b.yyx),hash(i+b.xyx),f.x),mix(hash(i+b.yxx),hash(i+1.),f.x),f.y),f.z);
  }
  void main(){
    vec3 n=normalize(cross(dFdx(vView),dFdy(vView)));
    vec3 v=normalize(-vView), refl=reflect(-v,n);
    float fresnel=pow(1.-sat(dot(v,n)),2.35);
    float kind=vCut.x, edge=vCut.y;
    vec3 p=vLocal;
    float h=vBirth.x;
    float flash=exp(-max(0.,h)*8.)*step(0.,h);
    float end=uTime-uEnd;
    #ifdef FRACTURING
    // A continuous break front peels down the blade. All samples are in
    // rest space; no per-triangle noise, time jitter, nor rectangular cells.
    // Only the narrow moving front needs both octaves of fracture noise.
    // Its nonnegative contribution is bounded by .067, its rim by .016.
    float baseTime=kind>4.5 ? .025+.011*vCut.w+.035*vBirth.y+.02*edge
                             : .016+.09*(p.y/5.3)+.014*p.x;
    float left=baseTime-end;
    if(left<-.0671)discard;
    if(left<.0161){
      vec3 field=p+vec3(.37*p.y,.54*p.z,-.42*p.x);
      float tooth=.66*frost(field*4.8)+.34*frost(field*18.);
      float shatter=kind>4.5 ? .025+.067*tooth+.011*vCut.w+.035*vBirth.y+.02*edge
                             : .016+.09*(p.y/5.3)+.064*tooth+.014*p.x;
      left=shatter-end;
      if(left<0.) discard;
    }
    #endif
    float gleam=pow(sat(.5+.5*sin(5.5*p.y-4.*uTime+2.3*p.x)),8.);
    float stripe=abs(refl.y-.41*refl.x);
    float key=exp(-sq((stripe-.53)*8.))+.65*exp(-sq((stripe-.8)*23.));
    float light=sat(.42+.38*n.y-.35*n.x+.11*refl.z);
    vec3 col;
    vec3 silver=mix(vec3(.91,.94,1.),uCore,.44);
    float grain=hash(floor(p*192.));
    if(kind<.5 || kind>4.5) {
      bool prism=kind>4.5;
      float t=prism ? edge : .6;
      vec3 q=p*vec3(5.,3.25,5.)+n*.25;
      float snow=frost(q*1.9);
      float fiber=frost(q*vec3(6.,1.3,5.)+.61*snow);
      float crease=abs(frost(q*2.8+snow*.68)-.48);
      float vein=(1.-smoothstep(.004,.048,crease))*(.25+.64*fiber);
      if(prism) {
        // Deep internal reflection and a narrow, much brighter ice bevel.
        float rim=pow(abs(2.*vCut.z-1.),8.);
        float sky=sat(.3+.53*n.y-.31*n.x+.17*refl.x);
        float slope=.59*sky+.24*vCut.w+.31*t;
        float detail=(snow-.5)*.43+(fiber-.5)*.32;
        float level=sat(slope+detail);
        float bands=sin(34.*vCut.z+7.*t+snow*.66);
        float seam=pow(sat(.5+.5*bands),21.);
        float striation=pow(sat(1.-abs(vCut.z-.51)*3.),4.);
        vec3 depth=mix(uDeep*.31,uIce*.77,level*level);
        col=mix(depth,uCore,sat(.079*sq(level)+.29*sq(fresnel)+.25*vein+.13*key+.28*rim));
        col*=.25+.75*smoothstep(.05,.59,t)+.09*level;
        col=mix(col,col*mix(vec3(.59),uIce,.40),.49*(1.-level));
        float point=pow(sat(t),6.);
        float refraction=.21*striation+.21*seam*(.13+level)+.47*rim;
        float pulse=exp(-sq((h-.11*t)*9.));
        col+=uIce*(refraction*.53+.09*gleam+.17*pulse)+uCore*(.63*point+.26*key*level);
        col+=uGlow*(uCore*(.079*seam+.045*gleam+.17*point)+uIce*(.035+flash*.39)*exp(-t*5.));
        float ignition=smoothstep(-.42,-.02,end);
        col+=uGlow*ignition*(uIce*(.49*vein+.31*striation)+uCore*sq(rim)*.26);
      }else{
        float base=.012+.22*edge;
        float glass=sat(base+.28*light+.33*fresnel+.3*(snow-.5)+.19*(fiber-.5));
        col=mix(uDeep*.28,uIce,glass*glass);
        col=mix(col,uCore,sat(.31*glass*glass+.42*fresnel+.11*key+.39*vein+.042*grain));
        float band=vCut.z;
        float bevel=smoothstep(.67,.95,band);
        col+=silver*(.12+.42*light+.21*key)*bevel*edge;
        col+=uIce*(.36+.41*gleam)*edge*edge*uGlow;
        col+=uCore*(.8*smoothstep(.93,1.,edge)+.36*exp(-band*23.))*uGlow;
        col*=.57+.54*edge+.21*fresnel;
        col+=uIce*(.18+.09*gleam)*(1.-band)+uCore*.42*exp(-sq((p.y-.7)*3.));
      }
    }else if(abs(kind-2.)<.3){
      col=mix(uDeep*.31,uIce,sat(.67*edge+.28*light));
      col+=uCore*(.012+.29*key+.39*pow(edge,6.)+.12*gleam)*uGlow;
    }else{
      float leather=1.-step(.4,abs(kind-3.));
      float dark=step(3.5,kind);
      float polish=.46*edge*edge+.12*light+.085*grain*grain+.26*fresnel+.45*key;
      float etched=frost(p*vec3(31.,42.,33.));
      vec3 steel=mix(uDeep*.14,vec3(.028,.035,.061),.55);
      col=steel+silver*polish*polish*(.72+.5*etched);
      col=mix(col,col*.43+vec3(.022,.017,.018),dark*.74);
      col=mix(col,vec3(.024,.014,.023)*(.37+.68*light+.34*grain)+.009*key,leather);
      col+=uIce*(.34*fresnel+.054*gleam)*uGlow;
    }
    if(kind<4.5){
      float mantle=(.44+.56*gleam)*(.22+.78*smoothstep(.11,.54,h));
      col+=uIce*mantle*(.29*fresnel+.19*edge*edge)*uGlow;
      if(kind<.5)col+=uCore*mantle*(.096+.46*exp(-vCut.z*14.))*uGlow;
    }
    float freeze=smoothstep(-.15,.066,end);
    col+=uCore*freeze*(.018+.195*fresnel+.068*gleam)*uGlow;
    #ifdef FRACTURING
    col+=uCore*(1.-smoothstep(.001,.016,left))*.54;
    #endif
    col+=uCore*(flash*(kind>4.5?.49:.84)+.02)*exp(-1.9*max(p.y,0.))*uGlow;
    // A short pressure pulse sweeps up the silver and across the ice.
    float surge=exp(-sq((h-.012-.054*p.y)*19.));
    col+=(uCore*.42+uIce*.68)*uGlow*surge*(.12+.55*edge+.46*fresnel)*(kind>4.5?.22:.76);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }
`;
	function makeSolids(geometry, root, uniforms, rand, tips, materials) {
		const material = new three.ShaderMaterial({
			uniforms,
			vertexShader: solidVertex,
			fragmentShader: solidFragment,
			side: three.DoubleSide,
			toneMapped: false
		});
		const breaking = new three.ShaderMaterial({
			uniforms,
			vertexShader: solidVertex,
			fragmentShader: solidFragment,
			defines: { FRACTURING: 1 },
			side: three.DoubleSide,
			toneMapped: false
		});
		materials.add(breaking);
		const blade = geometry("blade", () => {
			const g = forgeBlade();
			g.setAttribute("rootInfo", g.attributes.cut);
			return g;
		});
		const sword = new three.Mesh(blade, material);
		const ice = geometry("fan", () => crystalFan(rand, tips));
		const fan = new three.Mesh(ice, material);
		sword.name = "Winterbrand";
		fan.name = "Fractured rime";
		root.add(sword, fan);
		fan.frustumCulled = false;
		fan.matrixAutoUpdate = false;
		return (s, t) => {
			const dt = t - s.impactTime;
			const closing = t - s.impactTime - s.holdTime;
			sword.material = fan.material = closing >= -.012 ? breaking : material;
			sword.visible = dt > -.37 && closing < .184;
			const lead = Math.min(.37, Math.max(-dt, 0));
			const distance = lead * (32 - 12 * lead);
			const angle = uniforms.uTilt.value;
			uniforms.uTravel.value = distance;
			sword.rotation.z = angle;
			sword.position.set(-Math.sin(angle) * distance, Math.cos(angle) * distance, 0);
			fan.visible = dt > 0 && closing < .194;
		};
	}
	function pool(geometry, root, name, shape, n, uniforms, rand, init, vertexShader, fragmentShader, blend = false) {
		const g = geometry(name, () => {
			const geom = shape();
			const batch = new three.InstancedBufferGeometry();
			batch.index = geom.index;
			batch.setAttribute("position", geom.attributes.position);
			const anchors = new Float32Array(4 * n), variation = new Float32Array(4 * n);
			let sources;
			for (let i = 0; i < n; i++) {
				const row = init(i), off = 4 * i;
				if (row.length > 4) sources ??= new Float32Array(4 * n);
				for (let j = 0; j < 4; j++) {
					anchors[off + j] = row[j];
					if (sources) sources[off + j] = row[4 + j];
					variation[off + j] = rand();
				}
			}
			batch.setAttribute("anchor", new three.InstancedBufferAttribute(anchors, 4));
			batch.setAttribute("variation", new three.InstancedBufferAttribute(variation, 4));
			if (sources) batch.setAttribute("source", new three.InstancedBufferAttribute(sources, 4));
			batch.instanceCount = n;
			return batch;
		});
		const mat = new three.ShaderMaterial({
			uniforms,
			vertexShader,
			fragmentShader,
			transparent: blend,
			side: three.DoubleSide,
			forceSinglePass: true,
			depthWrite: !blend,
			blending: blend ? three.AdditiveBlending : three.NormalBlending,
			toneMapped: false
		});
		const m = new three.Mesh(g, mat);
		m.name = name;
		m.frustumCulled = false;
		m.matrixAutoUpdate = false;
		if (blend) m.renderOrder = 5;
		root.add(m);
		return m;
	}
	const instances = common + `
  attribute vec4 anchor,variation;
  vec3 onBlade(vec3 a){a.xy=rot(a.xy,uTilt);return a;}
  vec3 inFan(vec3 a){a.xz*=uSpan;return a;}
  vec3 outward(float a){return vec3(cos(a),0.,sin(a));}
`;
	const flakeVertex = instances + `
  attribute vec4 source;
  varying vec3 vPos;
  varying float vAge;
  void main(){
    vec4 r=variation;
    float a=r.x*6.2831853;
    float h=uTime-uHit, last=uTime-uEnd;
    vec3 p=anchor.xyz;
    float k=anchor.w;
    if(r.w>uCount || (k>1.5 && last<=0.) || (k<.5 && h>1.45)){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float dt,life,sz;
    if(k<.5){
      // Ballistic splinters thrown out of the rising crown.
      dt=h-.11*r.y;
      life=dt/(.65+r.z*.68);
      p=(.24+dt*(1.3+2.4*r.y))*outward(a);
      p.y=.09+(4.+5.2*r.w)*dt-7.6*dt*dt;
      sz=.023+.068*sq(r.z);
    }else if(k<1.5){
      // Detached ice chips levitate in the cold updraft.
      dt=h-.08;
      life=dt/(uEnd-uHit+.52);
      vec3 to=inFan(p);
      p=to*(1.-pow(1.-sat(dt*2.4),4.));
      p.xz=rot(p.xz,.09*sin(h*1.75+a));
      p.y+=.11*sin(h*2.5+a)+.63*max(last,0.);
      sz=(.038+.071*r.w)*smoothstep(0.,.31,dt);
    }else{
      bool blade=k<2.5;
      float split=blade ? .019+.09*p.y/5.3+.053*r.x : .025+.035*source.z+.072*r.x;
      dt=last-split;
      life=dt/(.52+r.y*.95);
      if(life<0.||life>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      p=blade?onBlade(p):rootPoint(source)+p*uSpike;
      vec3 dir=blade?outward(r.z*6.28):normalize(vec3(p.x,.12,p.z)+.7*outward(a));
      dir.xz*=uFinalScale;
      p+=dir*(.17+.93*r.w)*uBlast*(1.-exp(-3.1*max(0.,dt)));
      p.y+=dt*(1.3+r.z*6.45-7.2*dt);
      sz=uFinalScale*(.027+.121*pow(r.y,3.))*(blade?1.:1.43);
    }
    if(life<0.||life>=1.||p.y<-.04){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    vAge=life;
    vec3 b=position*sz*(1.-smoothstep(.34,1.,life));
    b*=vec3(.74+.58*r.w,.72+.61*r.x,.72+.68*r.z);
    b.x+=b.y*(.49*r.y-.21);
    float spin=a+dt*(k==1.?1.:7.)*(r.z+.54);
    b.xy=rot(b.xy,spin);
    b.yz=rot(b.yz,spin*.72);
    vec4 q=modelViewMatrix*vec4(p+b,1.);
    vPos=q.xyz;
    gl_Position=projectionMatrix*q;
  }
`;
	const flakeFragment = common + `
  varying vec3 vPos;
  varying float vAge;
  void main(){
    vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
    float glint=pow(1.-abs(dot(n,normalize(vPos))),2.);
    vec3 c=mix(uDeep*.36,uIce,sat(.33+.41*n.y+.38*n.x));
    c=mix(c,uCore,sat(.09+.4*n.x+.15*n.y+.74*glint+.28*(1.-smoothstep(0.,.13,vAge))));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;
	function splinterShape() {
		const { ring, bridge, finish } = facets(7);
		const belt = ring([
			[
				.79,
				-.21,
				0
			],
			[
				.39,
				.25,
				.62
			],
			[
				-.49,
				.02,
				.49
			],
			[
				-.72,
				-.33,
				.02
			],
			[
				.14,
				-.24,
				-.55
			]
		], 0);
		bridge(belt, Array(5).fill(ring([[
			.22,
			1.62,
			.12
		]], 0)[0]));
		bridge(belt, Array(5).fill(ring([[
			-.18,
			-.96,
			.04
		]], 0)[0]));
		return finish();
	}
	function spawnChips(geometry, root, uniforms, rand, tips) {
		return pool(geometry, root, "Ice splinters", splinterShape, 310, uniforms, rand, (i) => {
			if (i < 54) return [
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0
			];
			if (i < 80) {
				const a = i * 2.4, r = 1.6 + .94 * rand(), z = Math.sin(a);
				return [
					Math.cos(a) * r,
					1.28 + rand() * 1.32 - .7 * z,
					r * z,
					1,
					0,
					0,
					0,
					0
				];
			}
			if (i < 222) {
				const y = rand() * 5.16, w = Math.abs(y - 3.48) < .11 ? .76 : y > 3.54 ? .13 : .24;
				return [
					(rand() * 2 - 1) * w,
					y,
					(rand() - .5) * .28,
					2,
					0,
					0,
					0,
					0
				];
			}
			const { tip: p, root: base } = tips[i * 17 % tips.length], f = .32 + .68 * rand();
			return [
				p.x * f,
				p.y * f,
				p.z * f,
				3,
				...base
			];
		}, flakeVertex, flakeFragment);
	}
	const spriteVertex = instances + `
  attribute vec4 source;
  varying vec2 vUv;
  varying float vPower,vKind,vSeed,vHeight;
  void main(){
    vec4 r=variation;
    float a=r.x*6.2831853;
    float h=uTime-uHit, last=uTime-uEnd;
    float k=anchor.w;
    // Before detonation the delayed dust and mist have zero opacity.
    if((last>=.26 && (k==0.||k==2.||k==4.||k>=8.)) ||
       (k>=6.&&k<8.&&last<=0.) || (k>=3.&&k<7.&&r.w>uCount)){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float exitFade=1.-smoothstep(.04,.26,last);
    float flash=exp(-max(0.,h)*8.5)*step(0.,h);
    vec3 p=anchor.xyz, axis=vec3(0.);
    float power=1., spin=0.;
    vec2 size=vec2(.1);
    if(k<.5){
      // Ground-level core. Position it slightly above ground to avoid clipping.
      p.y=.062+.71*smoothstep(.0,.154,h);
      float f=smoothstep(-.024,0.,h);
      power=f*(.43+.44*flash+.07*sin(h*4.))*exitFade;
      size=vec2(1.74+flash*1.24,1.6+flash);
    }else if(k<1.5){
      // The wake shares both the moving endpoint and direction of the blade.
      float u=smoothstep(-.29,-.14,h)*(1.-smoothstep(.01,.39,h));
      axis=onBlade(vec3(0.,1.,0.));
      p=axis*(5.+uTravel);
      size=vec2(2.12+flash*.63,10.);
      power=u*(.89+.24*flash);
    }else if(k<2.5){
      // Anchored highlights on the hilt, pommel and crystal tips.
      bool metal=source.z<0.;
      float dt=growTime(source);
      p=metal?onBlade(p):rootPoint(source)+p*uSpike*thrust(dt);
      float f=pow(sat(.5+.5*sin(3.5*h+a+2.*r.z*h)),12.);
      float shock=exp(-sq((dt-.148)*12.));
      float pre=smoothstep(-.31,-.03,last);
      power=(metal?.45+.72*f:f*.92+shock*.97+.26*pre)*smoothstep(-.02,.1,metal?h+.05:dt)*exitFade;
      size=vec2((metal?1.22:1.31)*(.32+.68*f+.5*shock+.41*pre));
      spin=.13+.2*sin(h*2.+a);
      if(metal)p+=onBlade(vec3(0.,uTravel,0.));
    }else if(k<3.5){
      // Needle trails, view-aligned along the actual projected velocity.
      float dt=h-r.y*.076;
      float life=sat(dt/(.3+.33*r.z));
      axis=normalize(outward(a)+vec3(0.,.12+1.46*r.z,0.));
      p=axis*(.34+(3.25+2.18*r.y)*(1.-pow(1.-life,3.)));p.xz*=uSpan;
      p.y+=.14;
      size=vec2(.056+.092*r.y,.79+1.68*r.x)*(1.-life*.74);
      power=smoothstep(0.,.028,dt)*(1.-life)*1.34;
    }else if(k<4.5){
      float f=fract(.65*r.z+h*(.22+.31*r.y));
      float d=a+f*.55;
      p=outward(d)*(.14+.78*r.z)*uBlast;
      p.y=.04+f*(1.81+3.05*r.x);
      power=sin(f*3.14159)*(.79+.41*sin(7.*h+a))*smoothstep(-.1,.27,h)*exitFade;
      size=vec2(.043+.098*r.y);
    }else if(k<5.5){
      // Rim vapour blooms out, then rolls along the ground.
      float age=h-.08*r.y;
      float f=fract(age*.46+r.z);
      p=outward(a+.19*f)*(.35+(1.2+1.26*r.y)*smoothstep(-.11,.61,age)+.44*f)*uSpan;
      p.y=.28+.53*f;
      spin=a+f*1.4;
      size=vec2(1.15+1.21*r.z,.71+.68*f);
      power=(.34+.17*flash)*sin(f*3.14159)*smoothstep(0.,.29,age)*(1.-smoothstep(.18,.95,last));
    }else if(k<6.5){
      // Delayed shatter dust; each group follows its source point.
      float dt=last-.037-.112*r.y;
      float f=sat(dt/(1.61-.46*r.z));
      p=onBlade(p)+outward(a)*uBlast*uFinalScale*(.24+r.y*1.12)*(1.-pow(1.-f,4.));
      p.y+=f*(7.8*r.z+1.3-7.4*f);
      power=sin(pow(f,.64)*3.14159)*.94;
      size=vec2(.038+.089*sq(r.x));
    }else if(k<7.5){
      float f=sat((last-.076*r.z)/1.51);
      p=onBlade(p)+outward(a)*uBlast*uFinalScale*(.16+.46*r.z)*(1.-pow(1.-f,3.));
      p.y+=f*(.58+r.z);
      size=vec2(.71+1.2*f+.47*r.z,1.45+f);
      spin=a+f;
      power=sin(pow(f,.71)*3.14159)*.30;
    }else if(k<8.5){
      // Contact streaks start at the impact point, extending between prisms.
      p.y=.065+.66*smoothstep(.0,.154,h);
      axis=normalize(outward(a)+vec3(0.,r.y*1.7+.25,0.));
      p+=axis*(.42+.13*smoothstep(0.,.21,h));
      size=vec2(.14+r.y*.26,1.27+r.z*1.54);
      power=(.20+flash*.34+.11*sin(a+4.*h))*step(0.,h)*exitFade;
    }else if(k==10.){
      float f=fract(h*.44+r.z);
      p=outward(a+.18*f)*(.71+.71*r.y)*uSpan;
      p.y=.4+f*1.88;
      spin=.5*sin(a)+.46*f;
      size=vec2(.95+f*.7,1.42+f);
      power=.29*sin(f*3.14159)*smoothstep(.02,.38,h)*exitFade;
    }else{
      p=onBlade(p);
      p+=onBlade(vec3(0.,uTravel,0.));
      size=vec2(1.37);
      power=(.12+.073*sin(h*3.+a)+.29*smoothstep(-.24,0.,last))*smoothstep(-.13,.03,h)*exitFade;
    }
    if(power<.001){
      gl_Position=vec4(2.,2.,2.,1.); return;
    }
    vec4 q=modelViewMatrix*vec4(p,1.);
    float scale=length(modelViewMatrix[0].xyz);
    if(k==1.){
      // Project both endpoints of the beam, including the exact sword tip,
      // at their own depth. Keep only the width facing the eye.
      vec3 up=mat3(modelViewMatrix)*axis;
      vec3 right=cross(up,-q.xyz);
      float across=length(right)/max(.00001,length(up)*length(q.xyz));
      q.xyz+=up*(position.y*size.y)+right/max(.00001,length(right))*(size.x*position.x*scale);
      power*=smoothstep(.02,.38,across);
    }else if(dot(axis,axis)>.01){
      vec3 vel=normalize(mat3(modelViewMatrix)*axis);
      spin=atan(-vel.x,vel.y+.00001);
      size.y*=length(vel.xy);
    }
    vec2 offset=rot(size*position.xy,spin);
    if(k!=1.)q.xy+=offset*scale;
    vHeight=p.y+dot(offset,modelViewMatrix[1].xy)/scale;
    vUv=position.xy*2.;
    vPower=power;vKind=k;vSeed=r.x;
    gl_Position=projectionMatrix*q;
  }
`;
	const powderTables = /* @__PURE__ */ new WeakMap();
	function bakePowder(renderer) {
		const target = new three.WebGLRenderTarget(992, 512, {
			type: three.FloatType,
			depthBuffer: false,
			minFilter: three.NearestFilter,
			magFilter: three.NearestFilter,
			generateMipmaps: false
		});
		const geometry = new three.PlaneGeometry(2, 2);
		const material = new three.ShaderMaterial({
			depthTest: false,
			depthWrite: false,
			vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
			fragmentShader: common + frostLattice + `
      void main(){
        if(gl_FragCoord.x>=512.){
          vec2 p=floor(gl_FragCoord.xy-vec2(752.,240.));
          gl_FragColor=vec4(frostHash(p),frostHash(p+vec2(1.,0.)),frostHash(p+vec2(0.,1.)),frostHash(p+1.));
          return;
        }
        vec2 i=floor(gl_FragCoord.xy-80.);
        gl_FragColor=vec4(rawHash(vec3(i,0.)),rawHash(vec3(i+vec2(1.,0.),0.)),
                          rawHash(vec3(i+vec2(0.,1.),0.)),rawHash(vec3(i+1.,0.)));
      }
    `
		});
		const quad = new three.Mesh(geometry, material);
		quad.frustumCulled = false;
		const prev = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
		try {
			renderer.setRenderTarget(target);
			renderer.render(quad, new three.Camera());
		} catch (error) {
			target.dispose();
			throw error;
		} finally {
			renderer.setRenderTarget(prev, face, mip);
			geometry.dispose();
			material.dispose();
		}
		const table = {
			renderer,
			target,
			users: /* @__PURE__ */ new Set()
		};
		powderTables.set(renderer, table);
		table.invalidate = () => {
			powderTables.delete(renderer);
			target.dispose();
			table.lost = true;
			const stale = /* @__PURE__ */ new Set();
			for (const collect of table.users) collect(stale);
			for (const resource of stale) resource.dispose();
		};
		renderer.domElement.addEventListener("webglcontextlost", table.invalidate, { once: true });
		return table;
	}
	function releasePowder(table, collect) {
		if (!table || !table.users.delete(collect) || table.users.size) return;
		const { renderer } = table;
		renderer.domElement.removeEventListener("webglcontextlost", table.invalidate);
		if (powderTables.get(renderer) === table) powderTables.delete(renderer);
		if (!table.lost) table.target.dispose();
	}
	const cloudNoise = `
  uniform highp sampler2D uPowder;
  float cloud(vec2 p){
    vec2 i=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    #ifdef POWDER
    vec4 h=fract(texelFetch(uPowder,ivec2(i)+ivec2(80),0));
    return mix(mix(h.x,h.y,u.x),mix(h.z,h.w,u.x),u.y);
    #else
    return mix(mix(hash(vec3(i,0.)),hash(vec3(i+vec2(1.,0.),0.)),u.x),
               mix(hash(vec3(i+vec2(0.,1.),0.)),hash(vec3(i+1.,0.)),u.x),u.y);
    #endif
  }
`;
	const spriteFragment = common + cloudNoise + `
  varying vec2 vUv;
  varying float vPower,vKind,vSeed,vHeight;
  void main(){
    vec2 q=abs(vUv);
    float d=dot(q,q), k=floor(vKind+.5);
    float b=exp(-6.*d)+.66*exp(-30.*d);
    vec3 col=mix(uIce,uCore,.46);
    if(k==1.){
      float t=vUv.y*.5+.5;
      float width=.17+.83*smoothstep(.0,.22,t);
      float x=q.x/width;
      float threads=pow(.5+.5*cos(vUv.x*94.+sin(vUv.x*41.)),8.);
      float flow=.53+.47*sin(vUv.x*56.+t*13.+(uTime-uHit)*41.);
      b=(.76*exp(-x*x*31.)+.35*exp(-x*x*4.)+.31*exp(-x*x*241.)
        +.68*threads*flow*exp(-sq((x-.31)*4.)))*(1.-smoothstep(.60,1.,vUv.y));
      col=mix(uIce,uCore,exp(-x*x*14.));
    }else if(k==2.){
      b=.25*exp(-6.*d)+.63*exp(-78.*d)
        +.86*pow(sat(1.-q.x*q.y*78.-sqrt(d)),3.);
      col=uCore;
    }else if(k==3.||k==8.){
      b=(.69*exp(-78.*sq(q.x))+.25*exp(-7.*sq(q.x)))*(1.-q.y)*(.9+.7*vUv.y);
    }else if(k==5.||k==7.||k==10.){
      if(d>=1.||vHeight<=0.){gl_FragColor=vec4(0.);return;}
      vec2 p=vUv*2.2+vSeed*27.+vec2(uTime*.19,-uTime*.23);
      float c=cloud(p);
      c=.48*c+.31*cloud(p*2.3+c)+.15*cloud(p*5.+c)+.06*cloud(p*13.);
      b=smoothstep(.16,.81,c)*sq(sat(1.-d))*smoothstep(.0,.18,vHeight);
    }else if(k==4.||k==6.){
      b=1.34*exp(-6.*d)+.36*exp(-1.5*d);
      col=uCore;
    }
    gl_FragColor=vec4(col,b*vPower*(k==5.||k==7.||k==10.?1.:uGlow));
    #include <colorspace_fragment>
  }
`;
	function spawnLight(geometry, root, uniforms, rand, tips) {
		function sprite(i) {
			if (i < 2) return [
				0,
				0,
				0,
				i
			];
			if (i < 8) return [
				0,
				[
					3.49,
					5,
					2.55
				][i - 2 >> 1],
				(i % 2 ? 1 : -1) * [
					.364,
					.177,
					.241
				][i - 2 >> 1],
				2
			];
			if (i < 100) return [
				0,
				0,
				0,
				3
			];
			if (i < 296) return [
				0,
				0,
				0,
				4
			];
			if (i < 318) return [
				0,
				0,
				0,
				5
			];
			if (i < 332) return [
				0,
				0,
				0,
				10
			];
			if (i < 621) return [
				(rand() - .5) * .48,
				rand() * 5.15,
				(rand() - .5) * .3,
				6
			];
			if (i < 636) return [
				0,
				rand() * 5.15,
				0,
				7
			];
			if (i < 647) return [
				0,
				0,
				0,
				8
			];
			return [
				0,
				[
					3.49,
					2.51,
					1.46
				][i - 647],
				.23,
				9
			];
		}
		return pool(geometry, root, "Frost, rays and suspended snow", () => new three.PlaneGeometry(), 670, uniforms, rand, (i) => {
			if (i >= 8 && i < 52) {
				const { tip, root: base } = tips[(i - 8) * 3];
				return [
					...tip.toArray(),
					2,
					...base
				];
			}
			return [
				...sprite(i < 8 ? i : i - 20),
				0,
				0,
				-1,
				0
			];
		}, spriteVertex, spriteFragment, true);
	}
	const throwPath = instances + `
  vec3 trajectory(float t, out float land){
    vec4 r=variation;
    float vy=4.6+6.8*r.y;
    land=vy/9.9;
    float tail=max(0.,t-land);
    float arc=min(t,land);
    float scatter=(1.-exp(-3.4*arc))*(2.27+r.z*1.98);
    vec3 p=outward(anchor.x)*(.13+scatter+tail*1.74);
    p.x+=sin(uTilt)*(.35+r.y)*scatter*.46;
    p.xz*=uSpan;
    p.y=.056+arc*(vy-9.9*arc)+max(0.,tail*(vy*.23-9.9*tail));
    return p;
  }
`;
	const slabVertex = throwPath + `
  varying vec3 vView,vRest;
  varying float vHot;
  void main(){
    vec4 r=variation;
    float t=uTime-uHit-anchor.y, land;
    if(t<0.||r.w>uCount){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 p=trajectory(t,land);
    float tail=t-land;
    if(tail>.32){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float s=anchor.z*smoothstep(0.,.053,t)*(1.-smoothstep(.045,.32,tail));
    // Vary the shear, cleavage and taper per chunk, keeping cut seams joined.
    float taper=1.-r.y*max(0.,position.y)*.83;
    vec3 b=position*vec3((.54+r.y*.56)*taper,.74+r.x*1.23,(.43+.66*r.z)*taper);
    b.x+=b.y*(r.z-.49)*.92;
    b.y+=b.z*(r.x-.46)*1.24;
    b*=s;
    float spin=(min(t,land)+.37*max(0.,tail))*(4.+r.x*6.)+anchor.x;
    b.yz=rot(b.yz,spin*.8);
    b.xy=rot(b.xy,spin);
    b.xz=rot(b.xz,anchor.x);
    p.y+=smoothstep(0.,.21,t)*s*.43;
    vHot=exp(-12.*t)+.47*exp(-sq(tail*36.));
    vec4 q=modelViewMatrix*vec4(p+b,1.);
    vView=q.xyz;
    vRest=position;
    gl_Position=projectionMatrix*q;
  }
`;
	const slabFragment = common + `
  varying vec3 vView,vRest;
  varying float vHot;
  void main(){
    vec3 n=normalize(cross(dFdx(vView),dFdy(vView)));
    vec3 v=normalize(-vView);
    float rim=1.-sat(dot(n,v));
    float sky=sat(.45+.51*n.y-.31*n.x);
    float grain=.036*hash(floor(vRest*49.));
    float edge=smoothstep(.72,.94,dot(vRest,vRest));
    vec3 reflected=reflect(-v,n);
    float gleam=exp(-sq((reflected.y-.37)*13.));
    float facet=sat(sky+.23*vRest.y+.14*reflected.z);
    vec3 c=mix(uDeep*.24,uIce*.87,.025+sq(facet)*.90);
    float stria=abs(vRest.x+.47*vRest.y+.3*vRest.z+.06*sin(vRest.z*12.));
    float vein=exp(-sq((stria-.31)*47.));
    c=mix(c,uCore,sat(grain+.47*sq(rim)+.51*edge+.68*gleam+.31*vHot+.29*vein));
    c+=uCore*(.62*pow(rim,5.)+.19*edge)*uGlow;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;
	function hewnIce() {
		const { ring, bridge, finish } = facets(26);
		const edges = [
			[
				.58,
				.45,
				.17
			],
			[
				.09,
				.79,
				.18
			],
			[
				-.68,
				.43,
				-.22
			],
			[
				-.81,
				-.32,
				.01
			],
			[
				-.04,
				-.66,
				-.17
			],
			[
				.56,
				-.39,
				.08
			]
		];
		let prev;
		for (const [y, r] of [
			[-.94, 0],
			[-.54, .57],
			[-.31, 1],
			[.36, .86],
			[.57, .68],
			[1.1, 0]
		]) {
			const pts = r === 0 ? Array(6).fill(ring([[
				.36 * y,
				y,
				.21 * y
			]], 0)[0]) : ring(edges.map(([x, z, d]) => [
				x * r + .36 * y,
				y + d * r + .33 * x * r,
				z * r + .21 * y
			]), 0);
			if (prev) bridge(prev, pts);
			prev = pts;
		}
		return finish();
	}
	const blastVertex = throwPath + `
  varying vec2 vUv;
  varying vec4 vFx;
  varying float vAltitude;
  void main(){
    vec4 r=variation;
    float h=uTime-uHit, t=h-anchor.y, a=anchor.x, k=anchor.w;
    vec3 dir=outward(a);
    vec3 p=vec3(0.);
    vec2 size=vec2(0.);
    float turn=0., f=0., power=0.;
    bool beam=false;
    if(k<.5){
      float land;
      p=trajectory(t,land);
      t-=land;
      f=sat(t/.33);
      p.y=.04+.16*f;
      size=vec2(1.28,.81)*(.49+anchor.z*2.)*(.35+.65*f);
      power=(1.-f)*.72*step(0.,t);
      turn=r.x-.5;
    }else if(k<1.5){
      // Main front of the explosion. Short spears and tall lances.
      f=sat(t/(.19+.17*r.z));
      dir.y=.18+1.53*sq(r.y);
      dir.x+=sin(uTilt)*.42;
      dir=normalize(dir);
      float reach=(2.1+2.42*r.x)*(.36+.64*(1.-pow(1.-f,4.)));
      float base=.05+f*f*.89;
      p=vec3(0.,.065,0.)+dir*(reach*(.5+.5*base));
      size=vec2(anchor.z*(1.-f*.56),reach*(1.-base));
      power=step(0.,t)*(.76+.42*r.y)*sq(1.-f)*exp(-9.*t);
      beam=true;
    }else if(k<2.5){
      // The pressure cloud rolls outward low, then breaks up into snow.
      f=sat(t/(.67+.47*r.z));
      float x=1.-pow(1.-f,6.);
      p=dir*((.35+x*(2.01+.92*r.x))*uSpan);
      p.y=.16+.21*r.z+.54*f;
      size=vec2(1.36+1.67*r.y,.93+.64*r.x)*(.46+.57*x+.32*f);
      power=.514*(1.-smoothstep(.14,1.,f))*smoothstep(0.,.066,t);
      turn=(r.z-.5)*(.67+f*1.8);
    }else if(k<3.5){
      // Rising plumes from angular gaps in the crown.
      f=sat(t/(.61+.38*r.x));
      p=dir*((.32+(1.-pow(1.-f,4.))*(1.13+r.z))*mix(1.,uSpan,.7));
      p.y=.22+(2.2+1.32*r.y)*f*(1.71-1.08*f);
      size=vec2(1.1+1.31*f,2.33+1.19*f)*(.5+.51*r.z);
      power=.255*pow(1.-f,1.42)*smoothstep(0.,.059,t);
      vec3 q=mat3(modelViewMatrix)*(dir+vec3(0.,1.93,0.));
      turn=atan(-q.x,q.y+.00001);
    }else if(k<4.5){
      // Ballistic sparks draw a short tangent to their arc.
      f=sat(t/(.55+.8*r.z));
      float v=3.2+8.24*r.y, side=2.36+r.x*6.7;
      float air=exp(-t*2.1);
      dir.x+=sin(uTilt)*.47;
      p=dir*(.13+(1.-air)*side*.62);
      p.y=.09+t*(v-7.8*t);
      dir=dir*(air*side*1.302)+vec3(0.,v-15.6*t,0.);
      float speed=length(dir);
      dir/=max(.0001,speed);
      size=vec2(anchor.z*(1.-.4*f),.064+speed*(.013+.075*sq(1.-f)));
      power=step(0.,t)*(.88+.66*r.x)*(1.-f)*smoothstep(.09,.49,p.y);
      beam=true;
    }else{
      // A lens of light at contact, independent of camera roll.
      f=sat(t/.24);
      p.y=.084+.41*f;
      size=vec2(7.7,1.19)*(.82+.68*f);
      power=1.25*sq(1.-f);
    }
    if(k==4.||k==1.)p.xz*=uSpan;
    if(power<.001||((k==0.||k==4.)&&r.w>uCount)){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    vec4 q=modelViewMatrix*vec4(p,1.);
    float scale=length(modelViewMatrix[0].xyz);
    vAltitude=p.y;
    if(beam){
      vec3 up=mat3(modelViewMatrix)*dir;
      vec3 right=cross(up,-q.xyz);
      float w=length(right);
      power*=smoothstep(.02,.38,w/max(.0001,length(q.xyz)*scale));
      q.xyz+=up*(position.y*size.y)+right/max(.00001,w)*(position.x*size.x*scale);
    }else{
      vec2 offset=rot(position.xy*size,turn);
      q.xy+=offset*scale;
      vAltitude+=dot(offset,modelViewMatrix[1].xy)/scale;
    }
    gl_Position=projectionMatrix*q;
    vFx=vec4(k,power,r.z,f);
    vUv=position.xy*2.;
  }
`;
	const blastFragment = common + cloudNoise + `
  varying vec2 vUv;
  varying vec4 vFx;
  varying float vAltitude;
  void main(){
    float k=floor(vFx.x+.5), t=vFx.w;
    vec2 q=abs(vUv);
    float d=dot(q,q), b;
    vec3 col;
    if(k==1.){
      float y=.5+.5*vUv.y;
      float x=q.x/(1.02-.92*y);
      float core=exp(-sq(x*5.6));
      b=(.34*exp(-sq(q.x*1.8))+.41*exp(-sq(x*2.5))+.88*core)
        *(1.-smoothstep(.04,1.,y))*smoothstep(0.,.07,y);
      col=mix(uIce,uCore,core*.84);
    }else if(k==4.){
      b=(.51*exp(-sq(q.x*2.1))+.94*exp(-sq(q.x*5.3)))
        *smoothstep(-1.,.55,vUv.y)*(1.-smoothstep(.5,1.,vUv.y));
      col=mix(uIce,uCore,.84);
    }else if(k==6.){
      b=.36*exp(-6.*d)+.86*exp(-68.*d)
        +.93*pow(sat(1.-q.x*q.y*76.-sqrt(d)),3.);
      col=uCore;
    }else if(k==5.){
      b=(exp(-sq(q.y*31.))+.31*exp(-sq(q.y*7.))+.22*exp(-sq(q.y*2.2)))*sq(1.-q.x);
      col=uCore;
    }else{
      if(d>=.96||vAltitude<=.006){gl_FragColor=vec4(0.);return;}
      vec2 pt=vUv*2.64+vFx.z*18.-vec2(t*.61,t*1.26);
      float n=cloud(pt);
      float g=cloud(pt*2.73+vec2(n,t));
      n=.46*n+.31*g+.16*cloud(pt*6.47+n+g)+.07*cloud(pt*16.+g);
      float dust=smoothstep(.24,.74,n-.12*t);
      if(dust==0.){gl_FragColor=vec4(0.);return;}
      b=dust*(1.-smoothstep(.07,.96,d))*smoothstep(.006,k==0.?.12:.28,vAltitude);
      float light=sat(.53*dust+.29*vUv.y+.22*g+.24*(1.-t));
      col=mix(uDeep*.22,uIce*.84,sq(light));
      col=mix(col,uCore,.59*pow(light,4.));
    }
    // A single premultiplied batch. Powder absorbs rays behind it
    // while the sparks only contribute light. Keep the ground visible.
    bool fog=k==0.||k==2.||k==3.;
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    float opacity=b*vFx.y;
    gl_FragColor.rgb*=opacity*(fog?.91+.12*uGlow:uGlow);
    gl_FragColor.a=fog ? opacity*.83 : 0.;
  }
`;
	function spawnImpact(geometry, root, uniforms, seed) {
		const slabCount = 64;
		const makeBatch = (name, shape, count, vertex, fragment, glow) => {
			const rand = randomStream(seed ^ 226440);
			return pool(geometry, root, name, shape, count, uniforms, rand, (i) => {
				const a = i * 2.399963 + .67 * rand();
				if (i < slabCount) return [
					a,
					.01 + rand() * .128,
					.054 + .146 * rand() ** 3,
					0
				];
				if (i < 104) return [
					a,
					i < 80 ? 0 : rand() * .05,
					i < 76 ? .62 + rand() * .72 : .09 + .32 * rand(),
					1
				];
				if (i < 144) return [
					a,
					.017 + rand() * .095,
					0,
					2
				];
				if (i < 168) return [
					a,
					.011 + rand() * .085,
					0,
					3
				];
				if (i < 439) return [
					a,
					rand() * .15,
					.039 + .068 * rand(),
					4
				];
				return [
					0,
					0,
					0,
					5
				];
			}, vertex, fragment, glow);
		};
		const slabs = makeBatch("Glacial ejecta", hewnIce, slabCount, slabVertex, slabFragment, false);
		const pressure = makeBatch("Shards of light and powder", () => new three.PlaneGeometry(), 440, blastVertex, blastFragment, true);
		mixPowder(pressure);
		return (dt) => {
			slabs.visible = dt > .01 && dt < 1.64;
			pressure.visible = dt >= 0 && dt < 1.64;
			return (slabs.visible ? slabCount : 0) + (pressure.visible ? 440 : 0);
		};
	}
	const avalancheVertex = instances + `
  attribute vec4 source;
  varying vec3 vView,vRest;
  varying float vHot;
  void main(){
    vec4 r=variation;
    bool sword=source.z<0.;
    float h=uTime-uEnd;
    float dt=h-(sword?.014*anchor.y:.035*source.z)-.047*r.w;
    if(dt<0.||r.w>uCount){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    vec3 p=sword?onBlade(anchor.xyz):rootPoint(source)+anchor.xyz*uSpike;
    float angle=r.y*6.2831853;
    vec3 radial=sword?outward(angle):normalize(vec3(p.x,0.,p.z)+outward(angle)*.35*uBlast);
    float vy=3.8+8.39*r.x;
    float gravity=12.45;
    float land=(vy+sqrt(vy*vy+4.*gravity*max(p.y,0.)))/(2.*gravity);
    float arc=min(dt,land),tail=max(0.,dt-land);
    float size=uFinalScale*anchor.w*(sword?1.:.56+.26*uSpike);
    size*=smoothstep(-.043,.04,dt)*(1.-smoothstep(.034,.42,tail))*(1.-smoothstep(1.39,1.91,h));
    if(size<.003){gl_Position=vec4(2.,2.,2.,1.);return;}
    float bounceV=.26*(2.*gravity*land-vy);
    float glide=(1.-exp(-2.78*arc))*(.31+.87*r.z);
    // Expand the flight from each original fracture, keeping the source fixed.
    float distance=uBlast*uFinalScale*(glide+tail*.43)*.85;
    p+=radial*distance;
    p.y=max(0.,p.y+arc*(vy-gravity*arc))+max(0.,tail*(bounceV-gravity*tail));
    float taper=1.-.38*r.x*position.y;
    vec3 b=position*vec3((.63+.66*r.z)*taper,.67+1.11*r.y,(.61+.52*r.x)*taper);
    b.y+=b.x*(r.z-.6)*.89;
    b.x+=b.z*(r.y-.42)*.74;
    float spin=angle+(arc+.21*tail)*(3.4+7.82*r.z);
    b.yz=rot(b.yz,spin);
    b.xy=rot(b.xy,.7*spin+r.x*6.);
    b.xz=rot(b.xz,angle);
    p.y+=size*.54;
    vHot=.99*exp(-12.4*dt)+.61*exp(-sq((dt-land)*33.));
    vRest=position;
    vec4 q=modelViewMatrix*vec4(p+b*size,1.);
    vView=q.xyz;
    gl_Position=projectionMatrix*q;
  }
`;
	function spawnAvalanche(geometry, root, uniforms, rand, tips) {
		return pool(geometry, root, "Avalanche blocks", hewnIce, 204, uniforms, rand, (i) => {
			if (i < 54) {
				const y = (i + rand()) * 5.13 / 54;
				const thick = y > 3.73 ? .6 : 1;
				return [
					(rand() - .5) * .41,
					y,
					(rand() - .5) * .28,
					(.124 + rand() ** 2 * .271) * thick,
					0,
					0,
					-1,
					0
				];
			}
			const { root: source, tip } = tips[(i - 54) % tips.length];
			const t = .21 + rand() * .71;
			return [
				tip.x * t,
				tip.y * t,
				tip.z * t,
				(.14 + .37 * rand() ** 2) * (i % 3 === 0 ? 1.22 : .72),
				...source
			];
		}, avalancheVertex, slabFragment);
	}
	const ribbonVertex = instances + `
  varying vec3 vRay;
  varying vec2 vSheet;
  void main(){
    float h=uTime-uHit, last=uTime-uEnd, wave=anchor.x;
    float s=position.x, edge=position.y;
    vec4 r=variation;
    bool finale=wave>2.5;
    float age=finale?last:(h/uTempo-waveStart(wave));
    float t=sat((age-anchor.z)/anchor.w);
    if(t<=0.||t>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float fade=(1.-smoothstep(.27,1.,t))*smoothstep(.0,.045,t);
    float drive=1.-pow(1.-t,3.);
    float u=sin(3.14159*s);
    float dir=r.w>.5?1.:-1.;
    float a=anchor.y+dir*(s*(.88+r.x*.71)+drive*(1.02+1.6*r.z));
    float base=wave<.5?.04:(wave<1.5?.35:.68);
    float reach=finale?.13+drive*(.91+.56*r.x):base+drive*(.21+.18*r.z);
    float radius=(finale?uBlast*uFinalScale:uBlast)*(reach+.036*u+.013*sin(2.*a+4.*t));
    float lift=(.33+1.64*r.y)*(finale?1.74:1.);
    float y=.065+lift*drive*(.19+.81*s*s)+sin(a*2.+r.y*8.)*.12;
    float taper=pow(max(0.,u),.72)*(.3+.7*s)*(1.-.39*t);
    float width=(.21+r.z*.46)*taper*(finale?1.5:1.);
    vec3 p=outward(a)*(radius+.31*width*edge);
    p.y=y+edge*width;
    vRay=vec3(fade*min(1.,taper*3.6),s*3.+r.x*18.-3.*t,p.y);
    vSheet=vec2(edge,s);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`;
	const ribbonFragment = common + `
  varying vec3 vRay;
  varying vec2 vSheet;
  void main(){
    float t=vRay.y, x=vSheet.x;
    float split=.17*sin(7.*t)+.047*sin(22.*t);
    float d=x+split;
    float aa=max(.046,.63*fwidth(d));
    float white=exp(-sq(d/aa))*.092/aa;
    float strands=exp(-sq((d+.22)*26.))+.61*exp(-sq((d-.32)*36.));
    float mist=exp(-sq(x*2.2));
    float op=.75*white+.27*strands+.29*mist;
    vec3 col=mix(uIce,uCore,sat(white+.25*strands));
    gl_FragColor=vec4(col,op*vRay.x*uGlow*smoothstep(.01,.16,vRay.z));
    #include <colorspace_fragment>
  }
`;
	function spawnRibbons(geometry, root, uniforms, rand) {
		const strip = () => new three.PlaneGeometry(1, 2, 40, 1).translate(.5, 0, 0);
		return pool(geometry, root, "Polar shock crests", strip, 34, uniforms, rand, (i) => {
			return [
				i < 6 ? 0 : i < 12 ? 1 : i < 20 ? 2 : 3,
				i * 2.399963,
				.014 + .085 * rand(),
				.42 + .37 * rand()
			];
		}, ribbonVertex, ribbonFragment, true);
	}
	const stormVertex = instances + `
  varying vec2 vUv;
  varying vec4 vFx;
  varying float vAltitude;
  void main(){
    float kind=anchor.w, angle=anchor.x;
    float wave=anchor.y;
    bool finale=wave>2.5;
    float dt=(finale ? uTime-uEnd : (uTime-uHit)/uTempo-waveStart(wave))-anchor.z;
    vec4 r=variation;
    if(dt<0.||((kind==4.||kind==6.)&&r.w>uCount)){
      gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float base=wave<.5?.04:(wave<1.5?.35:.68);
    vec3 dir=outward(angle);
    float spread=finale?uBlast*uFinalScale:uBlast;
    float radius=finale?.038+.54*sq(r.z):base;
    vec3 p=dir*(radius*uBlast);
    p.y=finale?.46+r.x*1.67:.09;
    vec2 size;
    float alpha=0., t=0., turn=0.;
    bool ray=false;
    if(kind==1.){
      dir.y=finale?.02+2.91*sq(r.y):.74+3.72*r.y;
      dir=normalize(dir);
      t=sat(dt/(finale?.48:.32));
      float reach=(finale?4.4+4.28*r.z:1.82+2.41*r.z)*(.39+.61*(1.-pow(1.-t,4.)));
      reach*=mix(1.,uSpan,1.-dir.y);
      if(finale){
        dir.xz*=uFinalScale;
        float stretch=length(dir);
        reach*=stretch;
        dir/=stretch;
      }
      float tail=.02+.88*t*t;
      size=vec2((.19+.84*sq(r.x))*(finale?1.04:.64),reach*(1.-tail));
      p+=dir*reach*(.5+.5*tail);
      alpha=(finale?1.05*exp(-5.4*dt):1.13)*sq(1.-t);
      ray=true;
    }else if(kind==2.||kind==3.){
      t=sat(dt/(.68+.57*r.y));
      float rise=1.-pow(1.-t,5.);
      bool low=kind==2.;
      p+=dir*spread*rise*(finale?.35+.55*r.x:.11+.22*r.x);
      p.y+=low?.24+.57*t:(.41+4.1*r.z)*sin(t*2.34);
      size=vec2(1.77+2.03*r.y,low?1.31+1.1*r.x:2.26+2.27*r.z)*(.38+.84*rise);
      if(!finale)size*=.81;
      turn=(r.z-.5)*(.51+t*1.94);
      alpha=(finale?.47:.48)*smoothstep(0.,.069,t)*(1.-smoothstep(.13,1.,t));
    }else if(kind==4.||kind==6.){
      t=sat(dt/(.61+.84*r.x));
      float impulse=finale?(.38+.97*r.z):(.087+.53*r.z);
      float v=(finale?3.7:4.8)+9.38*r.y;
      float drag=exp(-3.25*dt);
      p+=dir*spread*impulse*(1.-drag);
      p.y+=dt*(v-10.2*dt);
      vec3 velocity=dir*(impulse*spread*3.25*drag)+vec3(0.,v-20.4*dt,0.);
      float speed=length(velocity);
      dir=velocity/max(.0001,speed);
      size=vec2(.046+.124*r.z,.071+speed*(.006+.066*sq(1.-t)));
      alpha=smoothstep(.0,.065,dt)*(1.-t)*smoothstep(.03,.18,p.y);
      if(kind==6.){
        size=vec2((.17+.81*sq(r.z))*(1.-t*.45));
        turn=angle+dt*.68;
        alpha*=.29+1.22*pow(.5+.5*sin(angle+16.*dt),4.);
      }else{
        alpha*=finale?1.24:1.56;
        ray=true;
      }
    }else{
      t=sat(dt/.37);
      p=vec3(0.,1.48+.41*t,0.);
      size=vec2(spread*3.6,1.32)*(1.+.34*t);
      alpha=1.72*sq(1.-t);
    }
    if(alpha<.001){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec4 q=modelViewMatrix*vec4(p,1.);
    float scale=length(modelViewMatrix[0].xyz);
    vAltitude=p.y;
    if(ray){
      vec3 up=mat3(modelViewMatrix)*dir;
      vec3 right=cross(up,-q.xyz);
      alpha*=smoothstep(.02,.34,length(right)/max(.0001,length(q.xyz)*scale));
      q.xyz+=up*(position.y*size.y)+right/max(.00001,length(right))*(position.x*size.x*scale);
    }else{
      vec2 offset=rot(position.xy*size,turn);
      q.xy+=offset*scale;
      vAltitude+=dot(offset,modelViewMatrix[1].xy)/scale;
    }
    gl_Position=projectionMatrix*q;
    vFx=vec4(kind,alpha,r.z,t);
    vUv=position.xy*2.;
  }
`;
	function spawnStorm(geometry, root, uniforms, rand, finale) {
		const m = pool(geometry, root, finale ? "Detonation" : "Fracture plumes", () => new three.PlaneGeometry(), finale ? 764 : 544, uniforms, rand, (i) => {
			const wave = finale ? 3 : 1 + i % 2;
			const a = i * 2.399963 + .15 * rand();
			if (i < (finale ? 74 : 92)) return [
				a,
				wave,
				finale && i < 48 ? 0 : rand() * .059,
				1
			];
			if (i < 164) return [
				a,
				wave,
				.029 + .093 * rand(),
				i % 3 ? 2 : 3
			];
			if (i === 164 && finale) return [
				0,
				3,
				0,
				5
			];
			return [
				a,
				wave,
				.018 + rand() * (finale ? .21 : .12),
				i % 4 === 0 ? 6 : 4
			];
		}, stormVertex, blastFragment, true);
		mixPowder(m);
		return m;
	}
	function mixPowder(mesh) {
		const mat = mesh.material;
		mat.blending = three.CustomBlending;
		mat.blendSrc = three.OneFactor;
		mat.blendDst = three.OneMinusSrcAlphaFactor;
		mesh.renderOrder = 4;
	}
	function normalize(raw) {
		const s = normalizeIceSwordSummonOptions(raw);
		return {
			...s,
			color: s.iceColor,
			detail: 1
		};
	}
	const liveGeometry = /* @__PURE__ */ new Map();
	function createIceSwordSummonEffect(spec, options = {}) {
		const group = new three.Group();
		group.name = spec.id;
		const uniform = (value) => ({ value });
		let table;
		const uniforms = {
			uPowder: uniform(null),
			uTime: uniform(0),
			uHit: uniform(1),
			uEnd: uniform(6),
			uTilt: uniform(0),
			uCount: uniform(1),
			uBlast: uniform(4.8),
			uSpike: uniform(2),
			uTempo: uniform(.5),
			uFinalScale: uniform(2),
			uTravel: uniform(0),
			uGlow: uniform(1),
			uSpan: uniform(1),
			uIce: uniform(new three.Color()),
			uDeep: uniform(new three.Color()),
			uCore: uniform(new three.Color())
		};
		let settings = normalize(options);
		let onImpact = options.onImpact, fired = false, elapsed = 0, disposed = false;
		let ground, solids, chips, light, impact, impactCount = 0, blocks, plumes, nova, arcs;
		let shared;
		const materials = /* @__PURE__ */ new Set();
		function collectResources(stale) {
			for (const mat of materials) stale.add(mat);
			for (const geometry of shared.buffers.values()) stale.add(geometry);
		}
		function clear() {
			materials.forEach((m) => m.dispose());
			materials.clear();
			if (--shared.users === 0) {
				liveGeometry.delete(shared.seed);
				shared.buffers.forEach((g) => g.dispose());
				shared.buffers.clear();
			}
			shared = null;
			group.clear();
			ground = solids = chips = light = impact = blocks = plumes = nova = arcs = null;
		}
		function bindPowder(renderer) {
			const cached = !!table && table === powderTables.get(renderer);
			if (cached === !!this.defines.POWDER) return;
			if (cached) this.defines.POWDER = 1;
			else delete this.defines.POWDER;
			this.needsUpdate = true;
		}
		function build() {
			const seed = settings.seed;
			const tips = [], rand = randomStream(seed);
			shared = liveGeometry.get(seed) ?? {
				seed,
				users: 0,
				buffers: /* @__PURE__ */ new Map()
			};
			const geometry = (name, construct) => {
				if (shared.users) return shared.buffers.get(name);
				const g = construct();
				shared.buffers.set(name, g);
				return g;
			};
			ground = createFrostGround(group, uniforms, seed, geometry);
			solids = makeSolids(geometry, group, uniforms, rand, tips, materials);
			chips = spawnChips(geometry, group, uniforms, rand, tips);
			light = spawnLight(geometry, group, uniforms, rand, tips);
			impact = spawnImpact(geometry, group, uniforms, settings.seed);
			plumes = spawnStorm(geometry, group, uniforms, rand, false);
			nova = spawnStorm(geometry, group, uniforms, rand, true);
			blocks = spawnAvalanche(geometry, group, uniforms, rand, tips);
			arcs = spawnRibbons(geometry, group, uniforms, rand);
			for (const m of group.children) {
				const mat = m.material;
				materials.add(mat);
				if (mat.fragmentShader.includes("#ifdef POWDER")) {
					mat.onBeforeRender = bindPowder;
					if (table) bindPowder.call(mat, table.renderer);
				}
			}
			if (++shared.users === 1) liveGeometry.set(seed, shared);
		}
		function apply() {
			group.scale.setScalar(settings.size);
			uniforms.uHit.value = settings.impactTime;
			uniforms.uEnd.value = settings.impactTime + settings.holdTime;
			uniforms.uGlow.value = settings.glow;
			uniforms.uIce.value.set(settings.iceColor);
			uniforms.uCore.value.set(settings.coreColor);
			uniforms.uDeep.value.set(settings.deepColor);
			uniforms.uSpan.value = settings.blastRadius / 4.8;
			uniforms.uSpike.value = settings.spikeSize;
			uniforms.uBlast.value = settings.blastRadius;
			uniforms.uTempo.value = .5 * Math.min(1, settings.holdTime / .85);
			uniforms.uTilt.value = settings.tilt * Math.PI / 180;
			uniforms.uCount.value = settings.density / 1.5;
		}
		function seek(t) {
			if (disposed || !Number.isFinite(t)) return;
			elapsed = three.MathUtils.clamp(t, 0, uniforms.uEnd.value + 2);
			uniforms.uTime.value = elapsed;
			group.visible = elapsed > 0 && elapsed < uniforms.uEnd.value + 2;
			ground(settings, elapsed);
			solids(settings, elapsed);
			const h = elapsed - settings.impactTime, end = elapsed - uniforms.uEnd.value;
			impactCount = impact(h);
			plumes.visible = h >= .215 * uniforms.uTempo.value && h < 2.05 * uniforms.uTempo.value && end < 1.55;
			blocks.visible = end >= 0 && end < 1.91;
			nova.visible = end >= 0 && end < 1.69;
			arcs.visible = h > 0 && h < 1.34 * uniforms.uTempo.value || end > 0 && end < .91;
			chips.visible = elapsed >= settings.impactTime && end < 1.64 && group.visible;
			light.visible = elapsed > settings.impactTime - .29 && end < 1.76 && group.visible;
		}
		async function prewarm(renderer, camera, scene = group.parent?.isScene ? group.parent : void 0) {
			if (disposed || !camera?.isCamera || !renderer?.isWebGLRenderer || renderer.xr?.isPresenting || renderer.getContext().isContextLost()) return false;
			if (renderer.extensions?.has("EXT_color_buffer_float") && renderer.capabilities.precision === "highp") {
				const current = powderTables.get(renderer) ?? bakePowder(renderer);
				if (current !== table) {
					releasePowder(table, collectResources);
					table = current;
					table.users.add(collectResources);
					uniforms.uPowder.value = table.target.texture;
				}
			}
			for (const mat of materials) if (mat.onBeforeRender === bindPowder) bindPowder.call(mat, renderer);
			const batch = new three.Group();
			const pending = new Set(materials);
			for (const mesh of group.children) if (pending.delete(mesh.material)) batch.add(new three.Mesh(mesh.geometry, mesh.material));
			for (const mat of pending) batch.add(new three.Mesh(shared.buffers.get("blade"), mat));
			const active = shared;
			if (renderer.compileAsync) await renderer.compileAsync(batch, camera, scene);
			else renderer.compile(batch, camera, scene);
			return !disposed && active === shared && !renderer.getContext().isContextLost();
		}
		function setOptions(patch = {}) {
			if (disposed || !patch) return;
			const seed = settings.seed;
			settings = normalize({
				...settings,
				...patch
			});
			if (Object.hasOwn(patch, "onImpact")) onImpact = patch.onImpact;
			if (settings.seed !== seed) {
				clear();
				build();
			}
			apply();
			seek(elapsed);
		}
		build();
		apply();
		seek(0);
		return {
			group,
			seek,
			setTime: seek,
			setOptions,
			prewarm,
			maxParticles: ICE_SWORD_SUMMON.maxParticles,
			get lifecycle() {
				return {
					start: settings.impactTime,
					end: 2
				};
			},
			get duration() {
				return uniforms.uEnd.value + 2;
			},
			get cycleDuration() {
				return this.duration;
			},
			get settings() {
				return settings;
			},
			get elapsed() {
				return elapsed;
			},
			get currentTime() {
				return elapsed;
			},
			get finished() {
				return disposed || elapsed >= this.duration;
			},
			get phase() {
				return this.finished ? "finished" : elapsed < settings.impactTime ? "starting" : elapsed < uniforms.uEnd.value ? "active" : "ending";
			},
			get particleCount() {
				return !group.visible ? 0 : Math.round(((chips.visible ? 310 : 0) + (light.visible ? 670 : 0) + impactCount + (plumes.visible ? 544 : 0) + (blocks.visible ? 204 : 0) + (nova.visible ? 764 : 0) + (arcs.visible ? 34 : 0)) * uniforms.uCount.value);
			},
			get impactTime() {
				return settings.impactTime / settings.speed;
			},
			get hitRadius() {
				return settings.radius * settings.size;
			},
			update(dt) {
				if (this.finished || !Number.isFinite(dt) || dt <= 0) return;
				const before = elapsed;
				let next = Math.min(this.duration, before + dt * settings.speed);
				if (next < settings.impactTime && settings.impactTime - next < 1e-10) next = settings.impactTime;
				if (next < uniforms.uEnd.value && uniforms.uEnd.value - next < 1e-10) next = uniforms.uEnd.value;
				if (this.duration - next < 1e-10) next = this.duration;
				seek(next);
				if (!fired && before < settings.impactTime && elapsed >= settings.impactTime) {
					fired = true;
					if (typeof onImpact === "function") onImpact({
						time: this.impactTime,
						radius: this.hitRadius,
						position: group.getWorldPosition(new three.Vector3())
					});
				}
			},
			reset(patch) {
				if (disposed) return;
				if (patch) setOptions(patch);
				fired = false;
				seek(0);
			},
			dispose() {
				if (disposed) return;
				disposed = true;
				group.visible = false;
				releasePowder(table, collectResources);
				table = void 0;
				uniforms.uPowder.value = null;
				group.removeFromParent();
				clear();
				onImpact = null;
			}
		};
	}

//#endregion
exports.createIceSwordSummonEffect = createIceSwordSummonEffect;
return exports;
})({}, THREE);
const createIceSwordSummonEffect = __vfxModule.createIceSwordSummonEffect;
export { createIceSwordSummonEffect };
