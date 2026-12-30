import * as T from 'three';
import {declarations} from './settings.mjs';
import {randomFrom} from './shared.mjs';

const count=900;

// Embers, snow or fireflies in the air over the pond. Each speck loops through
// a box, and the vertex shader places it, so there is nothing to simulate.
export function createMotes(tune){
  const random=randomFrom(77123);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:3*count},random),3));
  geometry.setAttribute('pick',new T.BufferAttribute(Float32Array.from({length:2*count},random),2));
  const own={travel:{value:0},age:{value:0},height:{value:1}};
  const points=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{...tune,...own},transparent:true,depthWrite:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:declarations+`
      attribute vec2 pick;
      uniform float travel,age,height;
      varying float strength;
      void main(){
        float up=fract(position.y+travel*(.55+.9*pick.x));
        vec3 p=vec3(position.x-.5,up*2.6,position.z-.5)*vec3(8.4,1.,8.4);
        float sway=.10+.22*pick.y;
        p.x+=sway*sin(age*(.5+.7*pick.x)+position.z*40.);
        p.z+=sway*cos(age*(.4+.6*pick.y)+position.x*40.);
        vec4 view=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        float still=1.-smoothstep(0.,.12,abs(moteRise));
        p.y*=mix(1.,.5,still);
        float blink=mix(1.,pow(.5+.5*sin(age*(.8+1.6*pick.x)+pick.y*50.),4.),still);
        // Embers cool as they climb.
        float fade=smoothstep(0.,.06,up)*(1.-smoothstep(mix(.94,.35+.5*pick.x,step(.001,moteRise)),1.,up));
        strength=step(pick.x*.999+.001,motes)*blink*fade*smoothstep(.35,.9,-view.z);
        gl_PointSize=max(3.,height*moteSize*(.007+.009*pick.y*pick.y)*projectionMatrix[1][1]*.5/max(.2,-view.z));
        if(strength<=0.)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:declarations+`
      varying float strength;
      void main(){
        float d=2.*length(gl_PointCoord-.5);
        float spot=strength*(1.-smoothstep(.1,1.,d));
        gl_FragColor=vec4(moteTint*(1.+moteGlow)*spot,spot/(1.+moteGlow));
      }`,
  }));
  points.name='Specks';points.frustumCulled=false;points.renderOrder=2;points.visible=false;
  points.onBeforeRender=renderer=>{own.height.value=renderer.getRenderTarget().height};
  function step(dt){
    own.travel.value+=dt*.22*tune.moteRise.value;
    own.age.value+=dt;
  }
  return {points,step};
}
