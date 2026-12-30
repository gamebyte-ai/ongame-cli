import * as T from 'three';
import {declarations} from './settings.mjs';
import {sunDirection} from './shared.mjs';

// One procedural sky. The dome is what the camera and the mirrored camera see.
// The panorama lights the ball and shore, and fills in reflections off steep
// waves that point past the edge of the mirror image.
export function createSky(tune){
  const material=(vertexShader,fragmentShader,more={})=>new T.ShaderMaterial({
    uniforms:tune,vertexShader,fragmentShader:declarations+skyColor+fragmentShader,depthWrite:false,toneMapped:false,...more});
  const dome=new T.Mesh(new T.SphereGeometry(60,48,24),material(
    'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
    // The mirrored camera sits below the water. Rippled water scatters most stars.
    'varying vec3 ray;void main(){starry=cameraPosition.y<0.?.12:1.;gl_FragColor=vec4(sky(normalize(ray)),1.);}',{side:T.BackSide}));
  dome.name='Sky';dome.frustumCulled=false;dome.renderOrder=-10;

  const panorama=new T.WebGLRenderTarget(1024,512,{type:T.HalfFloatType,depthBuffer:false});
  panorama.texture.mapping=T.EquirectangularReflectionMapping;
  const flat=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material(
    'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',`
    varying vec2 vUv;
    void main(){
      float a=(vUv.x-.5)*6.2831853,b=(vUv.y-.5)*3.14159265;
      gl_FragColor=vec4(sky(vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b))),1.);
    }`,{depthTest:false}));
  quad.frustumCulled=false;flat.add(quad);
  function update(renderer){
    const previous=renderer.getRenderTarget();
    renderer.setRenderTarget(panorama);renderer.render(flat,camera);renderer.setRenderTarget(previous);
    panorama.texture.needsPMREMUpdate=true;
  }
  return {dome,panorama:panorama.texture,update};
}

// Azimuth runs clockwise from the far shore. The Shoreline camera faces about
// .45, so the disc and the tall peak sit in its frame.
const skyColor=`
float starry=1.;
// Random numbers from "Hash without Sine" by David Hoskins (HASH-LICENSE.txt).
float skyHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1137,.1379));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
float skyNoise(vec2 p){
  vec2 i=floor(p),s=smoothstep(0.,1.,fract(p));
  return mix(mix(skyHash(i),skyHash(i+vec2(1,0)),s.x),mix(skyHash(i+vec2(0,1)),skyHash(i+1.),s.x),s.y);
}
float skyBillow(vec2 p){
  float sum=0.,weight=.5;
  for(int i=0;i<5;i++){sum+=weight*skyNoise(p);p=p*2.07+vec2(3.7,1.9);weight*=.5;}
  return sum;
}
vec3 starlight(float turn,float rise){
  vec3 light=vec3(0.);
  for(int i=0;i<2;i++){
    float size=i==0?34.:71.;
    vec2 p=vec2(turn*cos(rise),rise)*size,cell=floor(p);
    float pick=skyHash(cell+float(i)*31.);
    vec2 at=.5+.34*(vec2(skyHash(cell+7.),skyHash(cell+13.))-.5)*2.;
    float d=length(fract(p)-at);
    float bright=smoothstep(i==0?.9:.8,1.,pick);
    light+=mix(vec3(.72,.84,1.),vec3(1.,.9,.76),skyHash(cell+3.))*bright*(3.2*exp(-d*d*340.)+.07*exp(-d*13.));
  }
  // A band of faint stars crosses the sky behind the ball.
  float lane=rise-.36-.55*(turn-.45);
  float dust=skyBillow(vec2(turn,rise)*5.+3.);
  light+=vec3(.10,.15,.30)*exp(-lane*lane*22.)*smoothstep(.34,.8,dust);
  return light;
}
// Height of the land on the horizon in radians, sampled on a circle so it has no seam.
float skyline(float turn){
  vec2 p=vec2(cos(turn),sin(turn));
  float folds=1.-abs(2.*skyNoise(p*6.7+4.)-1.);
  float hills=.72*pow(smoothstep(.1,.95,skyNoise(p*2.6+9.)),1.4)+.24*folds+.07*skyNoise(p*24.)+.03*skyNoise(p*63.);
  float side=abs(atan(sin(turn-.62),cos(turn-.62)));
  float cone=min(.95,pow(max(0.,1.-side/.66),1.8)*1.07)+.008*skyNoise(vec2(turn*70.,2.));
  return ridge*mix(.03+.2*hills,max(.2*cone,.03*hills),ridgePeak);
}
vec4 mountain(float turn,float rise,float haze){
  float top=skyline(turn),slope=skyline(turn+.012)-top;
  float folds=skyNoise(vec2(turn*34.+rise*60.,rise*30.))-.5;
  float lit=mix(.74,1.14,smoothstep(-.35,.35,slope*90.+1.4*folds));
  float streak=.55*skyNoise(vec2(turn*38.,rise*7.))+.3*skyNoise(vec2(turn*110.,rise*16.));
  float reach=rise/max(.001,ridge*.2)-(1.-ridgeSnow)+.45*(streak-.42)+.3*smoothstep(.9,1.,ridgeSnow);
  vec3 land=mix(ridgeTint*lit,mix(mix(ridgeTint,ridgeCap,.72),ridgeCap,max(ridgePeak,smoothstep(.70,1.12,lit))),smoothstep(0.,.03,reach)*step(.001,ridgeSnow));
  return vec4(mix(land,skyHorizon,haze),smoothstep(0.,.0013,top-rise));
}
// Overlapping circles along the horizon. x is coverage, y is the lit part.
vec2 cloudBank(float turn,float rise){
  const float count=17.;
  float width=6.2831853/count;
  vec2 bank=vec2(0.);
  float edge=mix(.05,.0025,cloudCut);
  for(int i=-1;i<=1;i++){
    float id=mod(floor(turn/width)+float(i),count),mid=(floor(turn/width)+float(i)+.5)*width;
    float big=skyHash(vec2(id,5.));big*=big;
    for(int j=0;j<7;j++){
      float a=skyHash(vec2(id,float(j)+11.)),b=skyHash(vec2(id,float(j)+23.)),along=(float(j)-3.)/3.;
      vec2 at=vec2(mid+along*width*.62+.03*(a-.5),(.06+.19*b*(1.-along*along))*big);
      float r=(.035+.065*a*(1.-.5*along*along))*(.3+.85*big);
      vec2 d=vec2(turn,rise)-at;
      // The lit side is the same cloud, moved a little toward the sun.
      bank=max(bank,vec2(smoothstep(r,r-edge,length(d)),smoothstep(r,r-edge,length(d-vec2(-.010,.013)))));
    }
  }
  return bank;
}
vec3 sky(vec3 d){
  float turn=atan(d.x,-d.z),rise=asin(clamp(d.y,-1.,1.));
  vec3 color=mix(skyHorizon,skyTop,1.-exp(-3.4*max(0.,d.y)));
  if(stars>0.)color+=stars*starry*starlight(turn,rise)*smoothstep(-.01,.12,rise);
  float toward=max(0.,dot(d,${sunDirection}));
  color+=sunTint*sunStrength*(.16*pow(toward,7.)+.9*pow(toward,90.)+14.*pow(toward,1400.));
  if(disc>0.){
    vec2 from=vec2((turn-.36)*cos(rise),rise-.105)/disc;
    float r=length(from);
    vec3 face=mix(discLow,discTint,smoothstep(-.35,.9,from.y))*(1.+discGlow);
    float stripe=step(fract(from.y*5.5),.1+.62*smoothstep(.25,-.95,from.y))*step(from.y,.3);
    float shape=smoothstep(1.,1.-.0022/disc,r)*(1.-stripe*discBands);
    color+=discTint*discGlow*(.34*exp(-1.7*max(0.,r-1.))+.05*exp(-.4*max(0.,r-1.)));
    color=mix(color,face,shape);
  }
  vec2 p=d.xz/(max(0.,d.y)+.16)*1.25;
  float puff=skyBillow(p);
  float cover=smoothstep(mix(.43,.565,cloudCut),mix(.72,.575,cloudCut),puff)*clouds*smoothstep(.02,mix(.2,.04,cloudCut),d.y);
  vec3 cloud=cloudTint*mix(skyHorizon*mix(.85,1.55,smoothstep(.5,.85,puff)),mix(vec3(.86),vec3(1.),step(.62,puff)),cloudCut);
  color=mix(color,cloud,cover);
  if(puffs>0.){
    vec2 bank=cloudBank(turn,rise);
    color=mix(color,cloudTint*mix(mix(skyHorizon,skyTop,.3),vec3(1.),mix(.35,1.,bank.y)),bank.x*puffs);
  }
  if(ridge>0.){
    float low=exp(-max(0.,rise)*16.);
    if(ridgePeak<1.){
      vec4 back=mountain(turn+2.1,rise*.8,ridgeHaze*mix(.55,1.,low));
      color=mix(color,back.rgb,back.a*(1.-ridgePeak));
    }
    vec4 front=mountain(turn,rise,ridgeHaze*low);
    color=mix(color,front.rgb,front.a);
  }
  return mix(color,skyHorizon*.55,smoothstep(0.,-.25,d.y));
}
`;
