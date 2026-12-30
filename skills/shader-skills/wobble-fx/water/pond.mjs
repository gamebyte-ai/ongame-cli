import * as T from 'three';
import {Surface,swells} from './waves.js';
import {waveGrid} from './wave-grid.mjs';
import {createSpray} from './spray.mjs';
import {createMotes} from './motes.mjs';
import {createFinish} from './finish.mjs';
import {surfaceStyles} from './surface.mjs';
import {declarations} from './settings.mjs';
import {ballRadius,sunDirection} from './shared.mjs';

// `ball` is where the thing that floats is. `mirrorSize` is how large
// the mirrored view is drawn, as a share of the picture.
export function pond(opaque,ball,panorama,device,tune,ground,{mirrorSize}){
  const gpu=device.extensions.has('EXT_color_buffer_float');
  const water=new Surface(ground,gpu?(water,k)=>waveGrid(device,water,k):null);
  const layers={
    bed:{value:1},depth:{value:1},reflection:{value:1},fresnel:{value:1},waves:{value:1},
    refraction:{value:1},caustics:{value:1},micro:{value:1},glints:{value:1},foam:{value:1},spray:{value:1},
  };
  const spray=createSpray(water,layers.spray,tune);
  const mirrored=new T.PerspectiveCamera(),reflectionMatrix=new T.Matrix4();
  const colorAndDepth=()=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(4,4,T.UnsignedIntType)});
  const base=colorAndDepth(),mirror=colorAndDepth(),sceneImage=colorAndDepth();
  const full=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const surfaceScene=new T.Scene(),sprayScene=new T.Scene(),motes=createMotes(tune),finish=createFinish(tune);
  sprayScene.add(spray.group,motes.points);
  const geom=new T.PlaneGeometry(2,2);
  const vertexShader='varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const vp=new T.Matrix4(), inv=new T.Matrix4();
  const u={...tune,swells:{value:new Float32Array(swells.flat())},canopy:{value:panorama},pondView:{value:base.texture}, reflectedDepth:{value:mirror.depthTexture}, reflected:{value:mirror.texture}, dep:{value:base.depthTexture},pixel:{value:new T.Vector2()},
    invertVP:{value:inv},mirrorVP:{value:reflectionMatrix},viewProj:{value:vp}, eye:{value:new T.Vector3()},
    center:{value:ball.position},clock:{value:0},bedHeight:{value:heightMap(ground,water.span)},bedSpan:{value:water.span},
    bedLayer:layers.bed,depthLayer:layers.depth,reflectionLayer:layers.reflection,fresnelLayer:layers.fresnel,
    waveLayer:layers.waves,refractionLayer:layers.refraction,causticLayer:layers.caustics,
    microLayer:layers.micro,glintLayer:layers.glints,foamLayer:layers.foam};
  const surfaceImage=colorAndDepth();
  // Carry the previous pass's depth forward so the actual triangles of the
  // bank, water, ball and drops occlude one another at every grazing angle.
  function backdrop(src){
    const copy=new T.Mesh(geom,new T.ShaderMaterial({vertexShader,
      uniforms:{color:{value:src.texture},depth:{value:src.depthTexture}},
      fragmentShader:'varying vec2 vUv;uniform sampler2D color,depth;void main(){gl_FragColor=texture2D(color,vUv);gl_FragDepth=texture2D(depth,vUv).r;}',
      depthFunc:T.AlwaysDepth,depthWrite:true,depthTest:true
    }));
    copy.frustumCulled=false;copy.renderOrder=-2;
    return copy;
  }
  const grid=new T.PlaneGeometry(water.span,water.span,water.segments,water.segments);
  grid.rotateX(-Math.PI/2);
  if(gpu)u.waveField={value:water.field.texture};
  else grid.setAttribute('shape',new T.BufferAttribute(water.shape,4).setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({defines:gpu?{GPU_WAVES:1}:{},uniforms:u,vertexShader:waterVertex,fragmentShader:waterShader});
  const surfaceMesh=new T.Mesh(grid,material);
  surfaceMesh.name='Displaced pond surface';surfaceMesh.frustumCulled=false;
  surfaceScene.add(backdrop(base),surfaceMesh);
  const beneath=new T.Scene();
  beneath.add(backdrop(surfaceImage));
  function resize(w,h){
    u.pixel.value.set(1/w,1/h);surfaceImage.setSize(w,h);base.setSize(w,h);sceneImage.setSize(w,h);
    mirror.setSize(Math.ceil(w*mirrorSize),Math.ceil(h*mirrorSize));finish.resize(w,h);
  }
  function reflect(camera){
    mirrored.copy(camera);
    mirrored.position.y*=-1;
    mirrored.up.set(0,1,0).applyQuaternion(camera.quaternion);mirrored.up.y*=-1;
    const f=camera.getWorldDirection(new T.Vector3());f.y*=-1;
    mirrored.lookAt(mirrored.position.clone().add(f));mirrored.updateMatrixWorld();
    reflectionMatrix.multiplyMatrices(mirrored.projectionMatrix,mirrored.matrixWorldInverse);
    // Reflect only geometry above water using an oblique near plane.
    const plane=new T.Plane(new T.Vector3(0,1,0),.014).applyMatrix4(mirrored.matrixWorldInverse);
    const p=new T.Vector4(...plane.normal.toArray(),plane.constant);
    const e=mirrored.projectionMatrix.elements,q=new T.Vector4(Math.sign(p.x)/e[0],Math.sign(p.y)/e[5],-1,(1+e[10])/e[14]);
    p.multiplyScalar(2/p.dot(q));
    e[2]=p.x;e[6]=p.y;e[10]=p.z+1;e[14]=p.w;
  }
  // Camera-only redraws can reuse the previous heights, slopes and foam.
  let waterDirty=true;
  // `focus` is a point to keep sharp.
  function render(renderer,camera,focus,aperture=1,target=null){
    camera.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);inv.copy(vp).invert();
    u.eye.value.copy(camera.position);u.clock.value=water.time;
    if(waterDirty){
      water.pack();
      if(!gpu)grid.attributes.shape.needsUpdate=true;
      waterDirty=false;
    }
    motes.points.visible=tune.motes.value>0;
    renderer.setRenderTarget(base);renderer.render(opaque,camera);
    const airborne=spray.visible()||motes.points.visible;
    // The mirrored view costs a whole second scene, so draw it only for water that reflects.
    if(tune.mirrorStrength.value>0&&layers.reflection.value>0){
      reflect(camera);
      renderer.setRenderTarget(mirror);renderer.render(opaque,mirrored);
      if(airborne){
        spray.background(base.texture,true,panorama);
        renderer.autoClear=false;renderer.render(sprayScene,mirrored);renderer.autoClear=true;
      }
    }
    renderer.setRenderTarget(surfaceImage);renderer.render(surfaceScene,camera);
    // Only airborne water needs a clean background to refract.
    const composed=airborne?sceneImage:surfaceImage;
    if(airborne){
      renderer.setRenderTarget(sceneImage);renderer.render(beneath,full);
      spray.background(surfaceImage.texture,false,panorama);
      renderer.autoClear=false;renderer.render(sprayScene,camera);renderer.autoClear=true;
    }
    const focal=-focus.clone().applyMatrix4(camera.matrixWorldInverse).z;
    finish.render(renderer,composed,camera,focal,aperture,target);
  }
  // Scale the shared list, so the drawn swell and the one the ball rides agree.
  const calm=swells.map(swell=>swell[3]);
  function setWaves(){
    waterDirty=true;
    water.strength=tune.rippleStrength.value;
    swells.forEach((swell,i)=>{swell[3]=calm[i]*tune.swellHeight.value});
    u.swells.value.set(swells.flat());
  }
  let elapsed=0,impactNumber=0;
  function impact(x,z,p=1,radius=0){
    if(!water.strength)return;
    waterDirty=true; // Foam changes even if the next tick hasn't arrived.
    const a=water.impact(x,z,p,radius,++impactNumber*2.39996);
    spray.impact(a);
  }
  let tiltX=0,tiltZ=0,vertical=-2.94;
  let driftX=0,driftZ=0;
  const contact=.30;
  // Let the ball fall into the water, from now on.
  function drop(){elapsed=driftX=driftZ=tiltX=tiltZ=0;vertical=-2.94}
  function flow(dt){
    // Flow slows the drift of the surface. Waves from the ball keep their speed.
    const started=water.time;
    waterDirty=true;
    water.step(dt);
    water.time=started+dt*tune.flow.value;
    spray.step(dt,ball.position);
    motes.step(dt);
  }
  // Move the ball to a place and let it bob there.
  function float(x,z,dt){
    elapsed+=dt;
    const vx=(x-ball.position.x)/dt,vz=(z-ball.position.z)/dt;
    driftX+=(vx-driftX)*.19;
    driftZ+=(vz-driftZ)*.19;
    const t=elapsed-contact;
    const entered=t>=-1e-6;
    const sample=(dx,dz)=>water.sample(x+dx,z+dz);
    const dx=sample(.21,0),mx=sample(-.21,0),dz=sample(0,.21),mz=sample(0,-.21);
    const level=.25*(dx+mx+dz+mz);
    let y=ballRadius+4.905*(contact*contact-elapsed*elapsed);
    if(entered){
      if(t<dt-1e-6){
        y=ballRadius;
        impact(x,z,1.06,.19);
      }else{
        const buoyancy=.074+level*Math.min(1,t*3)-ball.position.y;
        vertical+=(buoyancy*144-vertical*5.7)*dt;
        y=ball.position.y+vertical*dt;
      }
      const r=Math.sqrt(Math.max(0,ballRadius**2-(y-level)**2));
      // Frozen water doesn't foam or splash.
      if(water.strength){
        water.moveBody(x,z,r,vx,vz,vertical,t<.175);
        if(t>.12&&r>.06)spray.trail(x,z,r,vx,vz,vertical);
      }
    }
    ball.position.set(x,y,z);
    tiltX+=.10*(.26*Math.tanh(driftZ)-.51*Math.tanh((dz-mz)*2.3)-tiltX);
    tiltZ+=.10*(-.29*Math.tanh(driftX)+.51*Math.tanh((dx-mx)*2.3)-tiltZ);
    ball.rotation.set(.16+tiltX,.43+x*.39,-.28+tiltZ,'ZXY');
  }
  return {flow,float,drop,render,resize,impact,setWaves,surface:water,layers,get waterDirty(){return waterDirty}};
}
// Depth of the bed under each point of the surface, for foam that follows the shore.
function heightMap(ground,span){
  const side=192,data=new Uint16Array(side*side);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    data[j*side+i]=T.DataUtils.toHalfFloat(ground(((i+.5)/side-.5)*span,((j+.5)/side-.5)*span));
  }
  const map=new T.DataTexture(data,side,side,T.RedFormat,T.HalfFloatType);
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}
const waterVertex=`
 #ifdef GPU_WAVES
 uniform sampler2D waveField;
 #else
 attribute vec4 shape;
 #endif
 varying vec3 point;
 varying vec3 waveData;
 varying float entrained;
 uniform float clock;
 uniform float waveLayer;
 uniform vec4 swells[${swells.length}];
 void main(){
   vec2 p=position.xz;
   #ifdef GPU_WAVES
   int side=textureSize(waveField,0).x;
   vec4 shape=texelFetch(waveField,ivec2(gl_VertexID%side,gl_VertexID/side),0).rbag;
   #endif
   vec3 wave=shape.xyz;
   for(int i=0;i<${swells.length};i++){
     vec4 a=swells[i];
     float phase=dot(p,a.xy)+clock*a.z;
     wave+=a.w*vec3(sin(phase),a.xy*cos(phase));
   }
   wave*=waveLayer;
   point=vec3(p.x,wave.x,p.y);
   waveData=wave;
   entrained=shape.w;
   gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
 }`;
const waterShader=`
${declarations}
varying vec3 point,waveData;
varying float entrained;
uniform vec2 pixel;
uniform sampler2D pondView,dep,reflected,reflectedDepth,canopy,bedHeight;
uniform vec3 eye,center;
uniform float bedLayer,depthLayer,reflectionLayer,fresnelLayer,waveLayer,refractionLayer,
              causticLayer,microLayer,glintLayer,foamLayer;

const float ballRadius=${ballRadius};
uniform float bedSpan;
#ifdef GPU_WAVES
uniform sampler2D waveField;
uniform vec4 swells[${swells.length}];
// Height, foam and slope blended over 4 x 4 cells. A drawn edge follows these.
// Blended over single triangles, the edge would show their corners.
vec4 evenWaves(vec2 x){
  vec2 at=(x/bedSpan+.5)*float(textureSize(waveField,0).x-1),f=fract(at),i=1.-f;
  ivec2 c=ivec2(floor(at));
  vec4 wx=vec4(i.x*i.x*i.x,4.-6.*f.x*f.x+3.*f.x*f.x*f.x,4.-6.*i.x*i.x+3.*i.x*i.x*i.x,f.x*f.x*f.x)/6.;
  vec4 wy=vec4(i.y*i.y*i.y,4.-6.*f.y*f.y+3.*f.y*f.y*f.y,4.-6.*i.y*i.y+3.*i.y*i.y*i.y,f.y*f.y*f.y)/6.;
  vec4 sum=vec4(0.);
  for(int b=0;b<4;b++)for(int a=0;a<4;a++)sum+=wx[a]*wy[b]*texelFetch(waveField,c+ivec2(a-1,b-1),0);
  return sum;
}
#endif
uniform float clock;
uniform mat4 invertVP,mirrorVP,viewProj;
// Random numbers from "Hash without Sine" by David Hoskins (HASH-LICENSE.txt).
vec2 hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));q+=dot(q,q.yzx+19.19);
 return fract((q.xx+q.yz)*q.zy);
}
float noise(vec2 p){
 vec2 i=floor(p),s=smoothstep(0.,1.,fract(p));
 return mix(mix(hash(i).x,hash(i+vec2(1,0)).x,s.x),mix(hash(i+vec2(0,1)).x,hash(i+1.).x,s.x),s.y);
}
// One set of moving cells makes every caustic: brightest where two cells meet.
float caustic(vec2 p){
  vec2 g=floor(p),w=fract(p);float a=8.,b=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 cell=vec2(i,j),phase=6.283*hash(g+cell);
    vec2 d=cell+.5+causticJitter*sin(phase+clock*.63)-w;
    float l=dot(d,d);b=min(b,max(a,l));a=min(a,l);
  }
  float h=sqrt(b)-sqrt(a);
  // Lines on the surface run to the far shore. Keep them wider than a pixel.
  float sharp=mix(causticSharp,min(causticSharp,.85/max(.0001,fwidth(h))),causticLift);
  return exp(-sharp*h)+causticGlow*exp(-causticSpread*h);
}
// Turns, roughens and bends the ground the cells lie on, so their edges curve.
vec2 meander(vec2 q,float t){
  if(causticTurn!=0.){
    float a=radians(causticTurn);
    q=vec2(cos(a)*q.x-sin(a)*q.y,sin(a)*q.x+cos(a)*q.y);
  }
  if(causticRough>0.){
    // Each layer of roughness stops before it is finer than a pixel.
    vec2 seen=1.-smoothstep(vec2(.012,.0045),vec2(.035,.013),vec2(length(fwidth(q))));
    q+=causticRough*(.055*seen.x*(vec2(noise(q*11.),noise(q*11.+31.))-.5)+.03*seen.y*(vec2(noise(q*31.+7.),noise(q*31.+53.))-.5));
  }
  return q+causticWarp*(.088*(vec2(noise(3.7*q-.2*t),noise(4.1*q+.11*t))-.5)+.037*sin(q.yx*8.+vec2(.7,-.54)*t)+.012*sin(q.yx*16.-.56*t));
}
vec2 drift(float t){return vec2(.052,-.067)*t;}
float lightLines(vec2 q,float t){
  float line=caustic(q*causticScale+drift(t))*(causticBase+causticPatches*noise(q*2.+.19*t));
  if(causticFine>0.){
    // Far away the fine lines would break into dots, so they fade out first.
    vec2 fine=q*causticScale*2.63+drift(t)+4.7;
    float seen=1.-smoothstep(.10,.34,max(length(dFdx(fine)),length(dFdy(fine))));
    line=max(line,causticFine*seen*caustic(fine)*1.5*smoothstep(.42,.78,noise(q*1.7+9.)));
  }
  return line*causticStrength*causticLayer;
}
// One hard edge for drawn lines and foam.
float cut(float value){
  float soft=max(.002,.8*fwidth(value));
  return smoothstep(.5-soft,.5+soft,value);
}
${surfaceStyles}
// From a pixel and its depth to a point in the scene, and back.
vec3 world(vec2 uv,float depth){
  vec4 p=invertVP*vec4(uv*2.-1.,depth*2.-1.,1.);return p.xyz/p.w;
}
vec2 screen(mat4 proj,vec3 p){vec4 q=proj*vec4(p,1.);return q.xy/q.w*.5+.5;}
void main(){
 // The point on the water, and the point of the scene seen behind it.
 vec2 uv=gl_FragCoord.xy*pixel;
 vec3 p=point,ray=normalize(p-eye);
 float depth=texture2D(dep,uv).r;
 vec3 end=world(uv,depth);
 vec2 x=p.xz;
 float h=waveData.x,t=clock;
 vec2 grad=waveData.yz;
 float bubbles=clamp(entrained,0.,1.);
 #ifdef GPU_WAVES
 if(foamCutout>.5){
   vec4 even=evenWaves(x);
   bubbles=clamp(even.g,0.,1.);grad=even.ba;
   for(int i=0;i<${swells.length};i++)grad+=swells[i].w*swells[i].xy*cos(dot(x,swells[i].xy)+t*swells[i].z);
   grad*=waveLayer;
 }
 #endif
 // How the surface tilts: the waves, then ripples too fine for the grid.
 vec2 wind=vec2(noise(x*vec2(4.5,9.1)+t*vec2(.19,-.65)),noise(x*vec2(8.,6.1)-t*vec2(-.34,.5)))-.5;
 vec2 detail=vec2(noise(x*vec2(13.,26.)+.72*t),noise(x*vec2(27.,49.)-.62*t))-.5;
 vec2 slope=grad+chop*(.067*wind+.026*detail);
 if(microLayer<1.)slope=mix(grad,slope,microLayer);
 vec2 rough=vec2(noise(x*63.+t*1.28),noise(x*48.-t*1.16))-.5;
 slope+=rough*.39*bubbles*foamLayer;
 // A narrow meniscus bends light at the displaced surface. Broaden it
 // over the pixel footprint at grazing angles, preserving its strength.
 vec3 fromBall=p-center;
 float gap=length(fromBall)-ballRadius;
 const float capillaryWidth=.005;
 float width=capillaryWidth+.5*fwidth(gap);
 float meniscus=(capillaryWidth/width)*exp(-abs(gap)/width)*microLayer;
 slope-=.30*meniscus*fromBall.xz/ballRadius;
 vec3 sun=${sunDirection};
 vec2 paintAt=x+.35*slope;
 vec2 cell;
 if(plates>0.){
   cell=cellEdge(meander(paintAt,t)*causticScale+drift(t)).xy;
   slope+=.13*plates*(hash(cell+3.)-.5);
 }
 vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
 if(dot(N,ray)>0.)N=normalize(mix(N,-ray,.55));
 float angle=clamp(-dot(ray,N),0.,1.),fresnel=.021+.8*pow(1.-angle,4.)*fresnelLayer;
 // Reflection: the mirrored view, shifted by the waves.
 vec3 reflectedRay=reflect(ray,N);
 vec3 bend=reflectedRay-reflect(ray,vec3(0.,1.,0.));
 float z=length(end-p);
 vec2 calm=screen(mirrorVP,vec3(p.x,0.,p.z));
 vec2 ruv=screen(mirrorVP,vec3(p.x,0.,p.z)+bend*length(p-eye)*.182*mirrorBend*waveLayer);
 float border=min(min(ruv.x,ruv.y),min(1.-ruv.x,1.-ruv.y));
 ruv=mix(calm,ruv,.38+.62*smoothstep(.0,.06,border));
 ruv=clamp(mix(calm,ruv,smoothstep(.012,.62,z)),.002,.998);
 if(z<1.15&&texture2D(reflectedDepth,ruv).r>=.99999)ruv=calm;
 vec3 reflection=texture2D(reflected,ruv).rgb;
 // Steep faces reflect objects beyond the camera's view. Sample the same
 // forest panorama that lights the ball when the planar mirror loses coverage.
 float slopeMag=length(grad);
 vec2 envUv=vec2(atan(reflectedRay.z,reflectedRay.x)*.15915494+.5,
                 asin(clamp(reflectedRay.y,-1.,1.))*.31830989+.5);
 vec3 sky=texture2D(canopy,envUv).rgb;
 sky=mix(vec3(.004,.043,.046),min(sky*.54,vec3(2.1)),smoothstep(-.17,.2,reflectedRay.y));
 reflection=mix(reflection,sky,smoothstep(.18,.84,length(slope))*.88*waveLayer);
 // Refraction: which part of the bed shows here.
 vec3 ref=refract(ray,N,.752),baseRef=refract(ray,vec3(0,1,0),.752);
 vec2 coord=screen(viewProj,end+(ref-baseRef)*refractionStrength*min(1.4,z)*mix(1.21,.44,smoothstep(.055,.57,length(slope))));
 if(refractionLayer<1.)coord=mix(uv,coord,refractionLayer);
 vec3 bottom=world(coord,texture2D(dep,coord).r);
 if(bottom.y>p.y+.006||any(lessThan(coord,vec2(.001)))||any(greaterThan(coord,vec2(.999)))){coord=uv;bottom=end;}
 vec3 bed=texture2D(pondView,coord).rgb;
 float lengthInWater=min(length(p-bottom),3.);
 if(depthBand>0.)lengthInWater=(floor(lengthInWater/depthBand)+.5)*depthBand;
 // Caustics on the bed, then the light the water soaks up on the way.
 vec2 q=bottom.xz+vec2(-.38,-.27)*bottom.y;
 q=meander(mix(q,paintAt,causticLift),t);
 float shade=smoothstep(.020,.34,dot(bed,vec3(.25,.55,.2)));
 float shore=smoothstep(.0,.42,lengthInWater);
 bed*=mix(vec3(1.),vec3(1.14,1.33,1.32),depthLayer);
 float focused=0.;
 if(causticLayer>0.){
   focused=lightLines(q,t);
   bed+=(bed+vec3(.15,.26,.23))*2.*causticTint*focused*(.32+.68*shade)*shore*(1.-causticLift);
 }
 vec3 absorption=exp(-lengthInWater*absorb*vec3(2.96,1.1,.84));
 vec3 haze=waterTint*mix(vec3(.333,.350,.384),vec3(1.),.45+.46*noise(.68*q));
 vec3 col=bed*absorption+haze*(1.-absorption);
 if(depthLayer<1.)col=mix(bed,col,depthLayer);
 float shadeBall=length(p.xz-center.xz-vec2(.088,.067));
 col*=mix(.39+.61*smoothstep(.089,.383,shadeBall),1.,smoothstep(.13,.69,center.y));
 col=mix(flatTint,col,bedLayer*transmission);
 // From here on, whatever a look draws on the surface.
 if(contour>0.){
   vec2 band=stripes(x+.2*slope,h);
   col=mix(mix(col,contourTint,contour*band.x),foamTint,contour*contourEdge*band.y);
 }
 if(plates>0.)col*=mix(1.,.62+.76*hash(cell).x,plates);
 if(causticWalls>0.){
   // Follow the bent view ray down. Where it enters another cell it has crossed a
   // wall, and how near each side was tells how deep.
   vec2 lean=baseRef.xz/max(.3,-baseRef.y)*underDepth;
   vec3 above=cellEdge(meander(paintAt,t)*causticScale+drift(t));
   float wall=0.;
   for(int i=1;i<=6;i++){
     vec3 below=cellEdge(meander(paintAt+lean*float(i)/6.,t)*causticScale+drift(t));
     if(any(notEqual(above.xy,below.xy))){
       float deep=(float(i)-1.+above.z/max(.0001,above.z+below.z))/6.;
       vec2 hit=paintAt+lean*deep;
       float frost=.35+.65*noise(vec2(dot(hit,vec2(23.,17.)),deep*3.))*(.6+.8*noise(hit*61.+deep*9.));
       wall=(1.-deep)*(1.-deep)*frost;
       break;
     }
     above=below;
   }
   col=mix(col,underTint,causticWalls*wall);
 }
 if(causticUnder>0.){
   float second=lightLines(meander(paintAt+ray.xz/max(.3,-ray.y)*underDepth,t),t);
   col=mix(col,underTint,causticUnder*mix(min(1.,second),cut(second),causticCut));
 }
 // Lines on the surface are paint up to full strength, and light beyond it.
 float line=focused*causticLift,painted=mix(min(1.,line),cut(line),causticCut);
 float covered=0.;
 vec3 coverUp=vec3(0.,1.,0.);
 if(crust>0.){
   // Loose pieces ride the ripples whole. A sheet of cover bends with them.
   vec4 top=cover(mix(paintAt,x,crustPieces)+drift(t)/causticScale,slope,smoothstep(.02,.5,bubbles)+smoothstep(.5,1.4,slopeMag),sun,coverUp);
   covered=top.a*(1.-min(1.,1.6*painted)*crustSplit);
   painted*=1.-covered;
   col=mix(col,top.rgb,covered);
 }
 vec3 ink=mix(causticTint,causticCore,smoothstep(.6,2.2,line)*(1.-causticCut));
 col=mix(col,ink,painted)+.6*ink*max(0.,line-1.)*(1.-causticCut)*(1.-covered);
 if(crustSheen>0.){
   vec3 bounce=reflect(ray,coverUp);
   vec2 at=vec2(atan(bounce.z,bounce.x)*.15915494+.5,asin(clamp(bounce.y,-1.,1.))*.31830989+.5);
   float grazing=1.-max(0.,-dot(ray,coverUp));
   col+=covered*crustSheen*texture2D(canopy,at).rgb*(.06+.94*grazing*grazing*grazing)*smoothstep(-.05,.2,bounce.y);
 }
 // Mix in the reflection, more of it at low angles.
 float echo=1.-smoothstep(.185,.272,length(cross(center-p,reflectedRay)));
 echo*=step(.0,dot(center-p,reflectedRay));
 float reflectMix=clamp(fresnel+.082+.25*smoothstep(.11,.68,slopeMag)+.25*pow(1.-angle,1.55)*fresnelLayer+.34*echo,0.,1.);
 col=mix(col,reflection,min(1.,reflectMix*mirrorStrength)*mix(.57,1.,shore)*reflectionLayer*(1.-covered));
 // Sunlight glinting off the ripples.
 float spec=max(0.,dot(reflectedRay,sun));
 col*=1.-.48*meniscus;
 float glitter=noise(x*97.+t*.72);
 if(glintLayer>0.){
   vec3 beforeGlints=col;
   col+=vec3(.86,.97,1.)*.34*meniscus*(1.-meniscus)*pow(spec,5.);
   col+=vec3(1.,.88,.59)*(.2*pow(spec,147.)+2.5*pow(spec,1540.));
   col+=vec3(.93,1.,.94)*smoothstep(.025,.41,slopeMag)*pow(spec,58.)*.77;
   col+=vec3(1.09,1.,.78)*smoothstep(1.028,1.14,glitter+.24*min(1.,length(slope))+.104*max(0.,dot(N,sun)))*(.025+pow(spec,31.)*2.6);
   col=beforeGlints+(col-beforeGlints)*glintTint*glintStrength*glintLayer*(1.-covered);
 }
 // Short-lived aeration remains where a crest broke or a drop landed.
 float grain=noise(x*62.+.56*t+2.*detail);
 float fleck=noise(x*139.-.28*t+1.6*rough);
 // Only water with trapped air can leave foam behind the moving ball.
 float wake=(1.-smoothstep(.03,.14,gap))*smoothstep(.04,.32,bubbles);
 float steep=smoothstep(.17,.91,slopeMag);
 float crest=steep*smoothstep(.002,.068,h);
 float froth=bubbles*(.38+.36*steep)+.11*crest;
 float islands=smoothstep(.76,1.17,.30*grain+.57*fleck+.37*glitter+detail.x*.26+.15*steep+.16*wake);
 float foam=clamp((froth+.18*wake)*islands*foamStrength,0.,.89);
 // Drawn foam: one threshold, plus outlines around the ball and the shore.
 float drawn=(froth+.18*wake)*foamStrength;
 foam=mix(foam,smoothstep(.15,.18,drawn),foamCutout);
 // A line of even width just outside the foam.
 float stroke=3.5*fwidth(drawn),inked=smoothstep(.15-stroke,.15-.6*stroke,drawn);
 float wobble=.35*(noise(x*5.+.5*t)-.5);
 if(ringWidth>0.){
   float ring=gap/ringWidth+wobble,thin=fwidth(ring);
   foam=max(foam,1.-smoothstep(1.-max(.2*(1.-foamCutout),1.5*thin),1.,ring));
   inked=max(inked,1.-smoothstep(1.+2.*thin,1.+3.5*thin,ring));
 }
 if(shoreWidth>0.){
   float patchy=mix(1.,smoothstep(.40,.74,noise(x*1.3+3.)+.3*(noise(x*5.+.12*t)-.5)),shorePatches);
   float lapped=max(.001,shoreWidth*(.35+.65*patchy));
   foam=max(foam,patchy*(1.-smoothstep(mix(.8,.1,shorePatches),1.,(p.y-end.y)/lapped+wobble)));
   float bank=(p.y-end.y)/shoreWidth+wobble,thin=fwidth(bank);
   inked=max(inked,1.-smoothstep(1.+2.*thin,1.+3.5*thin,bank));
 }
 if(shoreWaves>0.){
   // Each line starts out in deep water, thins and breaks as it nears the land.
   float depthHere=-texture2D(bedHeight,x/bedSpan+.5).r+.05*(noise(x*2.3+.1*t)-.5);
   float lap=fract(depthHere/.15+.11*t),near=1.-smoothstep(.16,.42,depthHere);
   float width=.17*near*near*smoothstep(.22,.5,noise(x*3.1-.07*t)+.3*near);
   float soft=fwidth(depthHere/.15)+.01;
   foam=max(foam,shoreWaves*(1.-smoothstep(width-soft,width+soft,abs(lap-.5)))*step(.004,width));
 }
 if(rippleGrain>0.)foam*=mix(1.,min(1.2,.10+.9*sparks(x*1.3+5.)),.85*rippleGrain);
 // A drawn ripple has an edge one pixel wide, however gentle its slope.
 float ramp=mix(max(.002,1.5*fwidth(slopeMag)),rippleFade,smoothstep(.03,.10,rippleFade));
 float least=mix(.14,.025,rippleReach),motion=smoothstep(least,least+ramp*mix(1.,.5,rippleReach),slopeMag);
 if(rippleGrain>0.)motion*=mix(1.,.2+sparks(x),rippleGrain);
 col=mix(col,rippleTint,rippleLight*min(1.,motion))+rippleTint*rippleGlow*motion;
 if(foamLayer>0.){
   vec3 beforeFoam=col;
   col=mix(col,vec3(.225,.391,.356),min(.2,.091*froth+.03*crest));
   col+=vec3(.025,.063,.055)*crest*max(0.,dot(N,sun));
   if(outline>0.)col=mix(col,outlineTint,outline*inked);
   col=mix(col,1.02*foamTint,foam)+foamTint*foamGlow*(foam+.25*froth);
   if(foamLayer<1.)col=mix(beforeFoam,col,foamLayer);
 }
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
}`;
