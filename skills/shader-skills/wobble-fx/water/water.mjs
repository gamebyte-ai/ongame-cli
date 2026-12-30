import * as T from 'three';
import {looks} from './looks.mjs';
import {pond} from './pond.mjs';
import {qualities} from './quality.mjs';
import {genUniforms,setUniform,groups,settings as all,defaults} from './settings.mjs';
import {sunAt} from './shared.mjs';
import {ground as pool,shore} from './shore.mjs';
import {createSky} from './sky.mjs';

const skySettings=groups.find(group=>group.name==='Sky').settings.map(([key])=>key);

export const lookNames=looks.map(look=>look.name);

// A pool of water for a Three.js game: waves, splashes, caustics, foam, reflections, sky and shore.
// Make it once and keep it. Places are in metres. The water lies at y = 0 and is 9 metres wide.
//
//   quality    'full' or 'phone'
//   look       one of `lookNames`
//   settings   any numbers or colors of settings.mjs that should differ from the look
//   ground     (x, z) => how high the ground is, below 0 under water, for a game with its own land.
//              There's no sand, stones or reeds then. Add your own to `scene`, and let it hide the
//              edge of the water
export function createWater(renderer,{quality='full',look='Realistic',settings={},ground}={}){
  const q=qualities[quality],scene=new T.Scene(),tune=genUniforms(),sky=createSky(tune);
  const afar=new T.Vector3(999,99,999),ball={position:afar.clone(),rotation:new T.Euler()}; // out of sight until something floats
  const sunlight=new T.DirectionalLight(),hemisphere=new T.HemisphereLight(),{shadow}=sunlight;
  sunlight.position.set(...sunAt).multiplyScalar(2);sunlight.castShadow=true;
  Object.assign(shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.1,far:38});shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(q.shadow,q.shadow);shadow.bias=-.00012;shadow.normalBias=.006;shadow.radius=3.67;
  scene.add(sky.dome,sunlight,hemisphere);scene.fog=new T.FogExp2(0,.03);scene.environment=sky.panorama;
  const water=pond(scene,ball,sky.panorama,renderer,tune,ground??pool,{mirrorSize:q.mirror||.01});
  const land=ground?null:shore(scene,tune),values={...defaults};
  let floating=null,shade=true;

  // Settings reach the shaders directly. A few also move something in the scene.
  function apply(changes){
    const keys=Object.keys(changes),changed=(...names)=>names.some(name=>keys.includes(name));
    Object.assign(values,changes);
    for(const key of keys)setUniform(tune[key],key==='mirrorStrength'&&!q.mirror?0:values[key]);
    if(changed('reeds')&&land)land.reeds.group.visible=values.reeds>0;
    if(changed(...skySettings)){
      sky.update(renderer);
      scene.fog.color.copy(tune.skyHorizon.value);
      sunlight.color.copy(tune.sunTint.value);sunlight.intensity=6.26*values.sunStrength;
      hemisphere.color.copy(tune.skyTop.value).lerp(tune.skyHorizon.value,.5);
      hemisphere.groundColor.copy(tune.skyHorizon.value).multiplyScalar(.45);
    }
    if(changed('ambient')){
      hemisphere.intensity=.81*values.ambient;
      scene.environmentIntensity=.6*values.ambient;
    }
    if(changed('stones')&&land){land.stones.position.y=1.9*(values.stones-1);shade=true}
    if(changed('rippleStrength','swellHeight'))water.setWaves();
  }
  const fx={
    scene, // for the game's own meshes. The water reflects and bends them
    focus:new T.Vector3(), // what the lens keeps sharp
    aperture:.8, // how much everything else blurs
    // Change to another look, with changes of your own on top.
    setLook(name,settings={}){apply({...defaults,...looks.find(look=>look.name===name).settings,...settings})},
    set:apply,
    // Something falls in or is thrown in. A pebble is .5 and a rock is 1.2.
    splash(x,z,power=1){water.impact(x,z,power)},
    // Something moves through the water: how wide it is, and its speed in metres per second.
    wake(x,z,radius,vx,vz){water.surface.moveBody(x,z,radius,vx,vz,0,false)},
    // Drop an object in and let it bob. It should be about .5 metres wide, with its middle at 0.
    float(object,x=0,z=0){
      floating=object;
      if(!object){ball.position.copy(afar);return}
      floating={object,x,z};ball.position.set(x,.69,z);water.drop();
    },
    // Where the floating object should head for.
    steer(x,z){if(floating){floating.x=x;floating.z=z}},
    // How high the water is, to place things on it.
    height:(x,z)=>water.surface.sample(x,z),
    // Something that throws a shadow has moved.
    refreshShadows(){shade=true},
    // Always steps of 1/60 second. The waves need that.
    step(){
      const dt=1/60;
      if(floating){
        const {object,x,z}=floating,dx=x-ball.position.x,dz=z-ball.position.z,k=Math.min(.22,.042/Math.max(1e-6,Math.hypot(dx,dz)));
        water.float(ball.position.x+dx*k,ball.position.z+dz*k,dt);
        object.position.copy(ball.position);object.rotation.copy(ball.rotation);
        shade=true;
      }
      water.flow(dt);
      land?.reeds.step(dt);
    },
    // The size for the canvas, in real pixels. The browser scales the picture up from there.
    fit(width,height,ratio=1){
      const share=Math.min(ratio,1.75,q.pixels/Math.max(width,height));
      return [Math.round(width*share),Math.round(height*share)];
    },
    resize(width,height){water.resize(width,height)},
    draw(camera,target=null){
      const {toneMapping,toneMappingExposure,autoClear,shadowMap}=renderer,{enabled,type,autoUpdate}=shadowMap;
      Object.assign(renderer,{toneMapping:T.ACESFilmicToneMapping,toneMappingExposure:1.03,autoClear:true});
      Object.assign(shadowMap,{enabled:true,type:T.PCFShadowMap,autoUpdate:false,needsUpdate:shade});
      shade=false;
      water.render(renderer,camera,fx.focus,fx.aperture,target);
      renderer.setRenderTarget(null);
      Object.assign(renderer,{toneMapping,toneMappingExposure,autoClear});Object.assign(shadowMap,{enabled,type,autoUpdate});
    },
  };
  fx.setLook(look,settings);
  return fx;
}
