import * as T from 'three';
import {declarations} from './settings.mjs';

const vertexShader='varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

// The last step of a frame: lens blur, bloom, film color and the settings that
// treat the whole picture, such as pixels, outlines, palette and paper.
export function createFinish(tune){
  const screen=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const u={...tune,sceneMap:{value:null},depthMap:{value:null},glowMap:{value:null},texel:{value:new T.Vector2()},
    focal:{value:2},clip:{value:new T.Vector2()},aperture:{value:1}};
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),
    new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader:finishShader,depthWrite:false,depthTest:false}));
  quad.frustumCulled=false;screen.add(quad);
  const glow=createGlow(camera);
  function resize(w,h){u.texel.value.set(1/w,1/h);glow.resize(w,h)}
  function render(renderer,picture,view,focal,aperture,target){
    u.sceneMap.value=picture.texture;u.depthMap.value=picture.depthTexture;
    u.focal.value=focal;u.clip.value.set(view.near,view.far);u.aperture.value=aperture;
    u.glowMap.value=tune.halo.value>0?glow.render(renderer,picture.texture):null;
    renderer.setRenderTarget(target);renderer.render(screen,camera);
  }
  return {resize,render};
}

// Shrink the bright parts of the picture in steps, then add the steps back
// together. The smallest step reaches across the whole frame.
function createGlow(camera){
  const steps=Array.from({length:6},()=>[0,1].map(()=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false})));
  const u={map:{value:null},wide:{value:null},size:{value:new T.Vector2()}};
  const pass=(fragmentShader,defines={})=>new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,defines,depthWrite:false,depthTest:false});
  const bright=pass(shrinkShader,{BRIGHT:1}),shrink=pass(shrinkShader),widen=pass(widenShader);
  const scene=new T.Scene(),quad=new T.Mesh(new T.PlaneGeometry(2,2),shrink);
  quad.frustumCulled=false;scene.add(quad);
  function draw(renderer,material,map,wide,target){
    quad.material=material;u.map.value=map.texture??map;u.wide.value=wide?.texture??null;
    u.size.value.set(1/target.width,1/target.height);
    renderer.setRenderTarget(target);renderer.render(scene,camera);
  }
  return {
    resize(w,h){
      steps.forEach(pair=>{w=Math.max(2,w>>1);h=Math.max(2,h>>1);pair.forEach(target=>target.setSize(w,h))});
    },
    render(renderer,picture){
      steps.forEach(([small],i)=>draw(renderer,i?shrink:bright,i?steps[i-1][0]:picture,null,small));
      let sum=steps.at(-1)[0];
      for(let i=steps.length-2;i>=0;i--){draw(renderer,widen,steps[i][0],sum,steps[i][1]);sum=steps[i][1]}
      return sum.texture;
    },
  };
}
const shrinkShader=`
varying vec2 vUv;
uniform sampler2D map;
uniform vec2 size;
vec3 take(vec2 at){
  vec3 c=texture2D(map,vUv+at*size).rgb;
  #ifdef BRIGHT
  c=min(c,vec3(9.));
  float peak=max(c.r,max(c.g,c.b));
  c*=max(0.,peak-.82)/max(.001,peak);
  #endif
  return c;
}
void main(){
  gl_FragColor=vec4(.5*take(vec2(0.))+.125*(take(vec2(.5,.5))+take(vec2(-.5,.5))+take(vec2(.5,-.5))+take(vec2(-.5,-.5))),1.);
}`;
const widenShader=`
varying vec2 vUv;
uniform sampler2D map,wide;
uniform vec2 size;
void main(){
  vec3 c=vec3(0.);
  for(int i=0;i<8;i++){
    float a=.7853982*float(i);
    c+=texture2D(wide,vUv+vec2(cos(a),sin(a))*size*1.9).rgb;
  }
  gl_FragColor=vec4(texture2D(map,vUv).rgb+c*.125,1.);
}`;

// Two color families for each thing in the scene, from dark to light.
const palette=['0f1230','1b2350','23396f','275ca8','2f86d6','56b4f0','9adcf8','dff6ff',
  '0b4f66','0f7f8c','18b0a6','4fd8bd','a8f0d0','1d4a34','2f7a3f','62a83f','b0d45a',
  '6b4a35','a3744a','d3a463','f0cf8a','fbeebc','3a3f55','5d6680','8d99ac','c2ccd4','ffffff',
  '5a1420','a3261f','e2461b','ff8b3d','fff1d0'];
const inks=palette.map(hex=>`vec3(${[0,2,4].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(4))})`).join(',');

const finishShader=`
${declarations}
varying vec2 vUv;
uniform vec2 texel,clip;
uniform sampler2D sceneMap,depthMap,glowMap;
uniform float focal,aperture;
const float checker[16]=float[](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
const vec3 inks[${palette.length}]=vec3[](${inks});
float distAt(vec2 uv){return clip.x*clip.y/(clip.y-texture2D(depthMap,uv).r*(clip.y-clip.x));}
float grain(vec2 p){
  vec2 i=floor(p),s=smoothstep(0.,1.,fract(p));
  vec4 n=fract(sin(vec4(0.,1.,57.,58.)+dot(i,vec2(1.,57.)))*43758.5453);
  return mix(mix(n.x,n.y,s.x),mix(n.z,n.w,s.x),s.y);
}
// Depth in the buffer is straight across any flat surface, however steep. It
// bends only at a fold or a silhouette, which is where a line belongs.
float edgeAt(vec2 uv,vec2 reach){
  float c=texture2D(depthMap,uv).r;
  float across=texture2D(depthMap,uv+vec2(reach.x,0.)).r+texture2D(depthMap,uv-vec2(reach.x,0.)).r-2.*c;
  float along=texture2D(depthMap,uv+vec2(0.,reach.y)).r+texture2D(depthMap,uv-vec2(0.,reach.y)).r-2.*c;
  return smoothstep(.05,.14,(abs(min(0.,across))+abs(min(0.,along)))/max(.0004,1.-c))*step(c,.9988);
}
vec3 closestInk(vec3 color){
  vec3 best=color;float least=1e9;
  for(int i=0;i<${palette.length};i++){
    vec3 d=color-inks[i];
    float far=dot(d*d,vec3(2.,4.,3.));
    if(far<least){least=far;best=inks[i];}
  }
  return best;
}
void main(){
 vec2 uv=vUv,cell=max(1.,pixelSize)*texel;
 if(pixelSize>1.)uv=(floor(uv/cell)+.5)*cell;
 vec3 center=texture2D(sceneMap,uv).rgb;
 float z=distAt(uv);
 float radius=aperture*blur*min(6.4,4.4*abs(1.-focal/max(.24,z)))*.0012;
 vec3 col=center;vec3 glow=vec3(0.); float weights=1.;
 vec2 k=vec2(1.,0.);
 // The lens blur never shrinks below about half a pixel. That smooths the edges, since
 // the picture is drawn without any other anti-aliasing.
 for(int j=0;j<14;j++){
   k=mat2(-.73737,.67549,-.67549,-.73737)*k;
   float len=sqrt((float(j)+.5)/14.);
   vec2 off=k*len*vec2(texel.x/texel.y,1.);
   vec2 loc=uv+off*max(.565*cell.y,radius);
   vec3 q=texture2D(sceneMap,loc).rgb;
   float w=smoothstep(.2,.78,distAt(loc)/max(.01,z));
   col+=q*w;weights+=w;
   if(bloom>0.)glow+=max(vec3(0.),min(texture2D(sceneMap,uv+off*.014).rgb,vec3(8.))-.89);
 }
 col=col/weights+glow*.007*bloom;
 if(mist>0.&&z<.9*clip.y)col=mix(col,skyHorizon,1.-exp(-mist*.8*max(0.,z-1.3)));
 if(halo>0.)col+=halo*.28*texture2D(glowMap,uv).rgb;
 vec3 picked=col;
 col+=vec3(.00073,.0015,.0017)*clamp(z/4.,0.,1.);
 col*=1.026-.58*dot(uv-.5,uv-.5);
 col=mix(vec3(dot(col,vec3(.22,.7,.08))),col,1.05);
 col=max(vec3(.001),col*vec3(1.02,1.,.965));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 gl_FragColor.rgb=mix(picked,gl_FragColor.rgb,filmic);
 if(outline>0.)gl_FragColor.rgb=mix(gl_FragColor.rgb,outlineTint,outline*edgeAt(uv,max(cell,1.6*texel*max(1.,.0014/texel.y))));
 #include <colorspace_fragment>
 if(paper>0.){
   vec2 sheet=vUv*vec2(texel.y/texel.x,1.);
   float wood=.6*grain(sheet*vec2(3.,150.)+2.*grain(sheet*vec2(2.,9.)))+.4*grain(sheet*vec2(7.,420.));
   float fiber=grain(sheet*430.);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.96,.90,.77),paper*(.05+.11*smoothstep(.52,.95,wood)+.13*smoothstep(.62,1.,fiber)));
   gl_FragColor.rgb*=1.-paper*.05*grain(sheet*260.);
 }
 if(palette>0.){
   vec2 at=mod(floor(vUv/cell),4.);
   float order=checker[int(at.x+4.*at.y)];
   vec3 spread=gl_FragColor.rgb+(order/15.-.5)*.2*dither;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,closestInk(spread),palette);
 }
}`;
