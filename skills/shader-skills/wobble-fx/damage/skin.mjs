// The skin's shader: holes that look carved out, limbs left out, and cut ends that look solid.
// Nothing changes the mesh. Each pixel knows where it was in the pose the mesh was made in, and asks there.
import * as T from 'three';

export const MOST = 12; // holes at once on one mesh

const vertexHead = `
attribute vec4 limbA, limbB;
uniform vec4 goneA, goneB, onlyA, onlyB;
uniform float loose;
varying vec2 vLimb; // how much of this spot belongs to a lost limb, and to the limb this copy shows
void limbs() {
  vec4 a = limbA * goneA, b = limbB * goneB;
  vLimb.x = max(max(max(a.x, a.y), max(a.z, a.w)), max(max(b.x, b.y), max(b.z, b.w)));
  vLimb.y = loose > .5 ? dot(limbA, onlyA) + dot(limbB, onlyB) : 1.;
}`;
const fragmentHead = `
varying vec2 vLimb;
#define LIMBS if (vLimb.x > .5 || vLimb.y < .5) discard;`;

const holeHead = `
uniform vec4 holes[${MOST}];
uniform int holeCount;
uniform float cut, glow;
uniform vec3 fill, rim;
varying vec3 vRest, vSight;
varying mat3 vBend; // from the resting pose to the view
varying float vTurn; // how far the skin faces away: -1 to us, 1 away
// A wavy edge, or a hole looks like a cookie cutter.
float within(vec3 p, vec4 hole) {
  vec3 d = (p - hole.xyz) / hole.w, q = d * 5. + hole.xyz * 40. / hole.w;
  float l = length(d);
  return l > 3. ? l : l * (1. + .07 * (sin(q.x + 2. * q.y) + sin(q.y * 1.3 + 2. * q.z) + sin(q.z * 1.7 + 2. * q.x)));
}`;
// Where the sight line enters a ball through the skin, show the far side of that ball. The mesh stays closed.
const holeCode = `
float holed = 0.;
bool inner = false;
vec3 holeNormal = vec3(0., 0., 1.);
vec3 sight = isOrthographic ? vec3(0., 0., -1.) : normalize(vSight);
#ifdef DAMAGE_SOLID
  // Edge-on, a back keeps the skin's colour, or the whole enemy gets a bright outline.
  inner = !gl_FrontFacing && cut > .5 && vTurn > .5;
#endif
if (inner) {
  // One flat normal for the whole hollow makes it look like a closed, flat cut.
  holeNormal = -sight;
  diffuseColor.rgb = mix(rim, fill, smoothstep(.03, .07, .5 - max(vLimb.x, 1. - vLimb.y)));
} else if (holeCount > 0) {
  float edge = 9.;
  for (int i = 0; i < holeCount; i++) edge = min(edge, within(vRest, holes[i]));
  float soft = max(fwidth(edge), .001);
  holed = 1. - smoothstep(1. - soft, 1. + soft, edge);
  if (holed > 0.) {
    vec3 along = normalize(inverse(vBend) * sight), p = vRest;
    vec4 last = holes[0];
    for (int k = 0; k < 3; k++) for (int i = 0; i < holeCount; i++) {
      vec3 d = p - holes[i].xyz;
      float b = dot(d, along), c = dot(d, d) - holes[i].w * holes[i].w * 1.02;
      if (c < 0.) { p += along * (sqrt(b * b - c) - b); last = holes[i]; }
    }
    vec3 skinWay = normalize(cross(dFdx(vSight), dFdy(vSight)));
    if (dot(skinWay, sight) > 0.) skinWay = -skinWay;
    float deep = -dot(skinWay, vBend * (p - vRest)) / (last.w * length(vBend[0]));
    holeNormal = normalize(vBend * (last.xyz - p) + skinWay * 1e-5);
    vec3 inside = mix(fill, fill * fill * .55, smoothstep(.25, 1., deep));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(rim, inside, smoothstep(.10, .24, min(deep, (1. - edge) * 2.2))), holed);
  }
}`;

// Put `code` after (or before) a chunk of Three.js; a material without that chunk needs nothing there.
const after = (chunk, code) => [`#include <${chunk}>`, `#include <${chunk}>\n${code}`],
  before = (chunk, code) => [`#include <${chunk}>`, `${code}\n#include <${chunk}>`],
  edit = (source, ...changes) => changes.reduce((text, [from, to]) => text.replace(from, () => to), source);

function inject(material, uniforms, change) {
  const {onBeforeCompile} = material,
    old = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    change(shader);
  };
  material.customProgramCacheKey = () => old + 'damage'; // enemies share one program, each with its own numbers
  return material;
}

function patch(original, uniforms, thin) {
  const material = original.clone();
  // clone() leaves these two behind
  material.onBeforeCompile = original.onBeforeCompile;
  material.customProgramCacheKey = original.customProgramCacheKey;
  if (!thin) {
    material.defines = {...material.defines, DAMAGE_SOLID: ''};
    // Both sides from the start: a change later would build a new program in the middle of a fight.
    if (material.side === T.FrontSide) Object.assign(material, {side: T.DoubleSide, shadowSide: original.shadowSide ?? T.BackSide});
  }
  return inject(material, uniforms, shader => {
    shader.vertexShader = edit(
      shader.vertexShader,
      before('common', `${vertexHead}\nvarying vec3 vRest, vSight;\nvarying mat3 vBend;\nvarying float vTurn;`),
      after(
        'project_vertex',
        `limbs();
        vRest = position;
        vSight = mvPosition.xyz;
        vBend = mat3(modelViewMatrix);
        #ifdef USE_SKINNING
          vBend = vBend * mat3(skinMatrix);
        #endif
        vTurn = dot(normal, normal) > 0. ? dot(normalize(vBend * normal), normalize(vSight)) : 1.;`,
      ),
    );
    shader.fragmentShader = edit(
      shader.fragmentShader,
      after('common', fragmentHead + holeHead),
      after('clipping_planes_fragment', 'LIMBS'),
      after('color_fragment', holeCode),
      after('roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, .38, inner ? 1. : holed);'),
      after('metalnessmap_fragment', 'metalnessFactor *= inner ? 0. : 1. - holed;'),
      after('normal_fragment_maps', 'normal = inner ? holeNormal : normalize(mix(normal, holeNormal, holed));'),
      after('emissivemap_fragment', 'totalEmissiveRadiance *= inner ? 0. : 1. - holed;'),
      before('opaque_fragment', 'if (inner) outgoingLight = mix(outgoingLight, diffuseColor.rgb, glow);'),
    );
  });
}

export const dress = (material, uniforms, thin) => (Array.isArray(material) ? material.map(m => patch(m, uniforms, thin)) : patch(material, uniforms, thin));

// The shadow loses the limb too: the first is for sun and spot lights, the second for point lights.
export const shadows = uniforms => ({
  customDepthMaterial: shadow(new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}), uniforms),
  customDistanceMaterial: shadow(new T.MeshDistanceMaterial(), uniforms),
});
function shadow(material, uniforms) {
  return inject(material, uniforms, shader => {
    shader.vertexShader = edit(shader.vertexShader, before('common', vertexHead), after('project_vertex', 'limbs();'));
    shader.fragmentShader = edit(shader.fragmentShader, after('common', fragmentHead), after('clipping_planes_fragment', 'LIMBS'));
  });
}
