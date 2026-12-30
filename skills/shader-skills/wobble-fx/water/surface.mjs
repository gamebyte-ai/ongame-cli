// What the styled looks add to the water: the cells between the caustics, contour
// lines, sparks, and floating rock, snow or duckweed. Each is off by default. The
// caustics themselves are in pond.mjs. This needs the settings, clock, hash() and noise().
export const surfaceStyles=`
// The cell a point belongs to, and how far it is from the line around that cell.
vec3 cellEdge(vec2 p){
  vec2 g=floor(p),w=fract(p),near=vec2(0.);
  float least=8.,next=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 cell=vec2(i,j),phase=6.283*hash(g+cell);
    vec2 d=cell+.5+causticJitter*sin(phase+clock*.63)-w;
    float l=dot(d,d);
    if(l<least){next=least;least=l;near=g+cell;}else next=min(next,l);
  }
  return vec3(near,sqrt(next)-sqrt(least));
}
float billow(vec2 p){
  return .5*noise(p)+.27*noise(p*2.1+5.)+.15*noise(p*4.4+9.)+.08*noise(p*9.1+2.);
}
// Stripes at equal steps of height. Slow noise bends them where the water is calm.
// y is the part of each stripe that faces the light.
vec2 stripes(vec2 x,float h){
  float level=(h*1.6+.30*x.y+.05*x.x+.42*mix(1.,.6,contourTaper)*noise(x*vec2(.75,1.5)+vec2(.05,-.08)*clock)+.09*noise(x*vec2(2.7,5.1)-.11*clock))/contourStep;
  float width=fwidth(level);
  float thick=mix(.36,-.10+.80*noise(x*vec2(1.1,2.9)+3.),contourTaper);
  float side=(fract(level)-.5)*2.,line=1.-smoothstep(thick,thick+1.6*width,abs(side));
  float lip=thick-.30*smoothstep(.05,.5,thick);
  float lit=line*smoothstep(lip-.8*width,lip+.8*width,side);
  return mix(vec2(line,lit),vec2(.4,.12),smoothstep(.45,1.1,width));
}
// Points of light that blink on their own. They average out when too small to see.
float sparks(vec2 x){
  float sum=0.;
  for(int i=0;i<3;i++){
    vec2 p=x*(i==0?21.:i==1?43.:88.)+float(i)*7.,cell=floor(p),pick=hash(cell);
    float d=length(fract(p)-.5-.32*(pick-.5)*2.);
    float blink=.35+.65*pow(.5+.5*sin(clock*(1.5+3.*pick.x)+40.*pick.y),2.);
    float size=max(.16,1.1*fwidth(p.x)+.6*fwidth(p.y));
    sum+=blink*step(.45,pick.y)*mix(3.4*exp(-d*d/(size*size*.4)),.42,smoothstep(.5,1.4,size));
  }
  return sum;
}
// rgb is the lit cover, a is how much of the water it hides. up is where it faces.
vec4 cover(vec2 x,vec2 slope,float broken,vec3 sun,out vec3 up){
  if(crustStretch>0.)x=vec2(.88*x.x+.48*x.y,.88*x.y-.48*x.x)*vec2(1.-.6*crustStretch,1.+1.2*crustStretch);
  vec2 p=x*crustScale;
  float body=billow(p),edge=mix(.86,.16,crust);
  float hides=smoothstep(edge-.006,edge+.016,body+.12*noise(p*7.)+.05*(noise(p*41.)-.5)-.6*broken);
  const float e=.12;
  vec2 rise=vec2(billow(p+vec2(e,0.)),billow(p+vec2(0.,e)))-body;
  vec2 grit=vec2(0.);
  float pits=0.;
  float often=8.,share=1.7;
  for(int i=0;i<4;i++){
    vec2 at=p*often+3.;
    // Each finer layer fades out before it is too small to draw.
    float seen=1.-smoothstep(.16,.5,fwidth(at.x)+fwidth(at.y)),here=noise(at);
    grit+=seen*share*(vec2(noise(at+vec2(.3,0.)),noise(at+vec2(0.,.3)))-here);
    pits+=(i<2?.5:.18)*mix(.5,here,seen);
    often*=2.6;share*=.72;
  }
  vec3 tint=crustTint;
  if(crustPieces>0.){
    // Whole pieces come and go, so the edge of a patch is made of them.
    vec2 q=p*24.,grid=floor(q),inside=fract(q),off=vec2(0.),id=grid;
    float least=9.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 cell=vec2(i,j),pick=hash(grid+cell);
      vec2 d=(cell+.5+.6*(pick-.5)-inside)/(.27+.35*pick.y*pick.y+.05*pick.x);
      if(dot(d,d)<least){least=dot(d,d);off=d;id=grid+cell;}
    }
    float size=fwidth(q.x)+fwidth(q.y),far=smoothstep(.32,.95,size);
    vec2 pick=hash(id+7.),home=(id+.5)/24.;
    float here=smoothstep(edge-.01,edge+.03,billow(home)+.12*noise(home*7.)+.16*(pick.x-.5)-.6*broken);
    float piece=here*(1.-smoothstep(1.-size,1.+size,sqrt(least)));
    hides=mix(hides,mix(piece,hides*.86,far),crustPieces);
    grit=mix(grit,mix(.55*off+.5*(pick-.5),grit*.4,far),crustPieces);
    tint*=mix(vec3(1.),mix(vec3(.62,.72,.55),vec3(1.32,1.22,1.05),pick.y),crustPieces*(1.-.7*far));
  }
  up=normalize(vec3(-slope.x-crustRough*(7.*rise.x+grit.x),1.,-slope.y-crustRough*(7.*rise.y+grit.y)));
  float light=.30+.95*max(0.,dot(up,sun));
  return vec4(tint*light*mix(1.,.45+.55*body+.75*pits*pits,min(1.,crustRough)),hides);
}
`;
