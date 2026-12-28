// One shared set of light, sky and fog values, and the painted materials that use them.
import * as THREE from 'three';

export const U = {
  uTime:{value:0}, uSunDir:{value:new THREE.Vector3(0,1,0)}, uSunCol:{value:new THREE.Color()},
  uTop:{value:new THREE.Color()}, uMid:{value:new THREE.Color()}, uHor:{value:new THREE.Color()}, uHorSun:{value:new THREE.Color()},
  uAmbSky:{value:new THREE.Color()}, uAmbGnd:{value:new THREE.Color()}, uCloudLit:{value:new THREE.Color()}, uCloudSh:{value:new THREE.Color()},
  uStars:{value:0}, uSunDisc:{value:1}, uLit:{value:[0,0,0,0,0,0]}, uBeacon:{value:Array.from({length:6},()=>new THREE.Vector3())},
  uLan:{value:0}, uWave:{value:0}, uLanPos:{value:new THREE.Vector3()}, uBrush:{value:null}, uLeaves:{value:null}, uFog:{value:.00135},
};
const col=(r,g,b)=>new THREE.Color().setRGB(r,g,b,THREE.LinearSRGBColorSpace);   // raw values: this game paints in display space
export { col as rgb };

// Four skies. The story walks from gold to night, then the Great Lantern brings the last one.
export const SKIES = {
  gold:{uSunCol:[1.12,.78,.46],uTop:[.13,.37,.52],uMid:[.45,.62,.63],uHor:[.80,.70,.62],uHorSun:[1.0,.76,.45],uAmbSky:[.56,.60,.70],uAmbGnd:[.52,.42,.42],uCloudLit:[1.0,.86,.72],uCloudSh:[.60,.56,.68],uStars:0,uSunDisc:1},
  dusk:{uSunCol:[1.10,.44,.27],uTop:[.13,.15,.36],uMid:[.46,.29,.48],uHor:[.72,.42,.47],uHorSun:[1.0,.50,.30],uAmbSky:[.44,.40,.62],uAmbGnd:[.42,.28,.36],uCloudLit:[.98,.56,.47],uCloudSh:[.38,.29,.50],uStars:.35,uSunDisc:.9},
  night:{uSunCol:[.16,.22,.42],uTop:[.02,.05,.15],uMid:[.07,.14,.30],uHor:[.17,.25,.42],uHorSun:[.27,.30,.47],uAmbSky:[.31,.39,.62],uAmbGnd:[.20,.22,.38],uCloudLit:[.33,.43,.64],uCloudSh:[.11,.16,.32],uStars:1,uSunDisc:0},
  dawn:{uSunCol:[.62,.46,.40],uTop:[.18,.44,.66],uMid:[.62,.74,.78],uHor:[1.0,.82,.66],uHorSun:[1.0,.85,.62],uAmbSky:[.60,.62,.72],uAmbGnd:[.60,.46,.42],uCloudLit:[1.0,.90,.78],uCloudSh:[.72,.62,.72],uStars:0,uSunDisc:.5},
};
export function setSky(a,b,t){ for(const k in SKIES.gold){const x=SKIES[a][k],y=SKIES[b][k]; if(typeof x==='number')U[k].value=x+(y-x)*t; else U[k].value.setRGB(x[0]+(y[0]-x[0])*t,x[1]+(y[1]-x[1])*t,x[2]+(y[2]-x[2])*t,THREE.LinearSRGBColorSpace)} }

export const COMMON = /* glsl */`
uniform float uTime,uStars,uSunDisc,uLan,uWave,uFog; uniform vec3 uSunDir,uSunCol,uTop,uMid,uHor,uHorSun,uAmbSky,uAmbGnd,uCloudLit,uCloudSh,uLanPos;
uniform float uLit[6]; uniform vec3 uBeacon[6];
const vec3 WARM=vec3(.98,.52,.22), LANC=vec3(1.18,.86,.52);
vec3 skyAt(vec3 d){ float az=dot(normalize(d.xz+1e-5),normalize(uSunDir.xz))*.5+.5; vec3 h=mix(uHor,uHorSun,az*az*az);
  return mix(mix(h,uMid,smoothstep(0.,.30,d.y)),uTop,smoothstep(.18,.85,d.y)); }
float lanReach(vec3 p){ return uLan*smoothstep(uWave,uWave-70.,length(p.xz)); }
vec4 fogAt(vec3 wp){ vec3 d=wp-cameraPosition; float L=length(d); d/=L; vec3 f=skyAt(vec3(d.x,clamp(d.y,0.,.12),d.z)); f=mix(f,vec3(1.,.84,.62),.35*lanReach(wp));
  float a=1.-exp(-L*uFog); float c=smoothstep(15.,-3.,wp.y); vec3 cl=mix(uCloudSh,uCloudLit,.55); cl=mix(cl,f,a*.8); return vec4(mix(f,cl,c),max(a*.94,c)); }
vec3 beaconLight(vec3 wp,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<6;i++){ vec3 d=uBeacon[i]-wp; float q=dot(d,d); s+=uLit[i]*(.35+.65*max(dot(n,d/sqrt(q+.01)),0.))/(1.+q*.0035);} return min(s*WARM,vec3(.62,.40,.20)); }
`;
const FRAG = /* glsl */`uniform sampler2D uBrush;
vec3 soft(vec3 c){ return mix(c,.72+.28*(1.-exp(-(c-.72)/.28)),step(.72,c)); }   // highlights roll off like gouache, never clip
vec3 paint(vec3 alb,vec3 n,vec3 b,vec3 bake,vec3 wp,vec3 pl,float reach){
  float sh=smoothstep(.30,.62,bake.y+(b.g-.5)*.55), l=smoothstep(-.06,.34,dot(n,uSunDir)+(b.r-.5)*.42)*sh;
  float ao=.16+1.02*bake.x*sqrt(bake.x); vec3 amb=mix(uAmbGnd,uAmbSky,n.y*.5+.5)*ao;
  alb*=mix(vec3(.80,.78,.86),vec3(1.20,1.19,1.12),b.r); alb*=.93+.14*b.g;
  vec3 v=normalize(cameraPosition-wp); float rim=pow(1.-max(dot(n,v),0.),4.)*(.3+.7*max(dot(-v,uSunDir),0.))*sh;
  vec3 ld=normalize(uLanPos-wp); float ln=smoothstep(-.1,.4,dot(n,ld)+(b.r-.5)*.4)*smoothstep(.3,.62,bake.z+(b.g-.5)*.5)*reach;
  return soft(alb*(amb+uSunCol*l+pl+LANC*ln*.8)+uSunCol*rim*.35);
}`;
const share = extra => Object.assign({}, U, extra||{});

export function solidMaterial(){ return new THREE.ShaderMaterial({ uniforms:share(), vertexShader:COMMON+/* glsl */`
  attribute vec4 aCol,aBake; varying vec3 vN,vC,vB,vW,vL; varying vec2 vUv; varying float vE,vR; varying vec4 vF;
  void main(){ vec4 w=modelMatrix*vec4(position.xyz,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vC=aCol.rgb; vB=aBake.rgb; vUv=uv;
    int s=int(aBake.a*255.+.5); vR=lanReach(w.xyz); float on=s<6?max(uLit[s],vR):max(uLan,.0); 
    vC=mix(mix(vec3(dot(vC,vec3(.3,.59,.11))),vC,.72)*vec3(.95,.98,1.05),vC,max(on,step(6.,float(s))*.6)); vE=aCol.a*on;
    vL=beaconLight(w.xyz,vN); vF=fogAt(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:COMMON+FRAG+/* glsl */`varying vec3 vN,vC,vB,vW,vL; varying vec2 vUv; varying float vE,vR; varying vec4 vF;
  void main(){ vec3 b=texture2D(uBrush,vUv).rgb; float nr=smoothstep(26.,5.,distance(vW,cameraPosition)); if(nr>0.){ vec3 q=texture2D(uBrush,vUv.yx*4.7).rgb; b+=(q.grb-.5)*vec3(.62,.35,0.)*nr; } vec3 c=paint(vC,normalize(vN),b,vB,vW,vL,vR); c=mix(c,vec3(1.,.70,.32)*(1.+.25*b.g),vE); gl_FragColor=vec4(mix(c,vF.rgb,vF.a),1.); }` }); }

export function leafMaterial(){ return new THREE.ShaderMaterial({ uniforms:share(), side:THREE.DoubleSide, alphaToCoverage:true, vertexShader:COMMON+/* glsl */`
  attribute vec4 aCol,aBake; varying vec3 vC,vL; varying vec2 vUv; varying vec4 vF;
  void main(){ vec4 w=modelMatrix*vec4(position.xyz,1.); float k=aCol.a; vec3 n=normalize(normal);
    w.xyz+=k*vec3(sin(uTime*1.7+w.x*.35+w.z*.2),.5*sin(uTime*2.3+w.z*.5),cos(uTime*1.4+w.z*.3))*.22;
    int s=int(aBake.a*255.+.5); float r=lanReach(w.xyz),on=s<6?max(uLit[s],r):max(uLan,.6);
    vec3 c=mix(mix(vec3(dot(aCol.rgb,vec3(.3,.59,.11))),aCol.rgb,.72),aCol.rgb,on);
    vec3 v=normalize(w.xyz-cameraPosition); float sh=smoothstep(.1,.8,aBake.y), l=smoothstep(-.25,.7,dot(n,uSunDir));
    float thru=pow(max(dot(v,uSunDir),0.),3.)*sh; float ao=.35+.65*aBake.x;
    vL=mix(uAmbGnd,uAmbSky,n.y*.5+.5)*ao+uSunCol*(l*sh+thru*.8)+beaconLight(w.xyz,n)+LANC*r*.6*smoothstep(-.3,.6,dot(n,normalize(uLanPos-w.xyz)))*aBake.z;
    vC=c; vUv=uv; vF=fogAt(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:/* glsl */`uniform sampler2D uLeaves; varying vec3 vC,vL; varying vec2 vUv; varying vec4 vF;
  void main(){ vec4 t=texture2D(uLeaves,vUv); float a=(t.a-.42)/max(fwidth(t.a),.0001)+.5; if(a<.05)discard; vec3 c=vC*vL*(t.r*1.25); c=mix(c,.72+.28*(1.-exp(-(c-.72)/.28)),step(.72,c)); gl_FragColor=vec4(mix(c,vF.rgb,vF.a),clamp(a,0.,1.)); }` }); }

// Plain painted material for moving things (sails, gloves, kites' cousins). Colour comes from vertex colours.
export function propMaterial({emissive=0,uvScale=1,side=THREE.FrontSide,skinned=false}={}){ return new THREE.ShaderMaterial({ side, uniforms:share({uEmis:{value:emissive},uTint:{value:new THREE.Color(1,1,1)},uGlow:{value:0}}), vertexShader:COMMON+/* glsl */`
  attribute vec3 color; varying vec3 vN,vC,vW,vL; varying vec2 vUv; varying vec4 vF; varying float vR;
  #include <skinning_pars_vertex>
  void main(){ vec3 transformed=position, objectNormal=normal;
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); vC=color; vUv=uv*${uvScale.toFixed(2)}; vL=beaconLight(w.xyz,vN); vR=lanReach(w.xyz); vF=fogAt(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:COMMON+FRAG+/* glsl */`uniform float uEmis,uGlow; uniform vec3 uTint; varying vec3 vN,vC,vW,vL; varying vec2 vUv; varying vec4 vF; varying float vR;
  void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing)n=-n; vec3 b=texture2D(uBrush,vUv).rgb; vec3 c=paint(vC*uTint,n,b,vec3(.92,1.,1.),vW,vL,vR); c=mix(c,vC*(1.05+.2*b.g),uEmis)+uGlow*vec3(1.,.55,.2); gl_FragColor=vec4(mix(c,vF.rgb,vF.a),1.); }` }); }

export function skyMaterial(){ return new THREE.ShaderMaterial({ uniforms:share(), side:THREE.BackSide, depthWrite:false, vertexShader:`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
  fragmentShader:COMMON+/* glsl */`uniform sampler2D uBrush; varying vec3 vD;
  float h1(float n){return fract(sin(n*127.1)*43758.5);} float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float bank(float az,float h,float n,float sc,float hi,float sd){ float x=az*n,i=floor(x),m=-1.; for(float k=-1.;k<=1.;k++){float c=mod(i+k,n),e=h1(c+sd); vec2 q=vec2(x-(i+k)-.5-(e-.5)*.5,(h*sc-hi*(.2+.9*h1(floor(c/5.)+sd*2.)*(.5+.5*e)))); m=max(m,(.42+.4*h1(c*1.7+sd))-length(q*vec2(1.,1.15)));} return max(m,(-h*sc)+.1); }
  void main(){ vec3 d=normalize(vD); vec3 c=skyAt(d); float az=atan(d.x,d.z)/6.28318+.5; float s=max(dot(d,uSunDir),0.);
    vec3 b=textureLod(uBrush,vec2(az*5.,d.y*2.2),0.).rgb; vec3 b2=textureLod(uBrush,vec2(az*3.+uTime*.0004,d.y*3.4-az),0.).rgb;
    float zn=smoothstep(.62,.86,d.y); if(zn>0.){ b=mix(b,textureLod(uBrush,d.xz*1.5,0.).rgb,zn); b2=mix(b2,textureLod(uBrush,d.zx*.9+.4,0.).rgb,zn); }
    c*=1.+(b.r-.5)*.13; c+=(b2.g-.5)*.035;
    c+=uSunDisc*uHorSun*(pow(s,6.)*.18+pow(s,60.)*.35); c=mix(c,vec3(1.,.95,.82),uSunDisc*smoothstep(.9982,.9988,s+(b.r-.5)*.0004));
    float wisps=smoothstep(.56,.86,b2.r+.22*b.g-.35*abs(d.y-.33)*2.)*smoothstep(.06,.2,d.y)*smoothstep(.85,.45,d.y); c=mix(c,mix(uCloudLit,c,.45),wisps*.5);
    vec2 g=vec2(az*260.,asin(d.y)*83.); vec2 gi=floor(g); float st=h2(gi); vec2 gf=fract(g)-.5-(vec2(h2(gi+3.),h2(gi+7.))-.5)*.6; c+=uStars*step(.93,st)*smoothstep(.16,.02,length(gf*vec2(max(.3,sqrt(1.-d.y*d.y)),1.)))*(.5+.5*sin(uTime*2.+st*90.))*smoothstep(.02,.2,d.y);
    vec3 hz=skyAt(vec3(d.x,.02,d.z));
    for(float k=0.;k<2.;k++){ float m=bank(fract(az+k*.31),d.y,k<.5?64.:90.,k<.5?11.:17.,k<.5?1.5:1.1,k*17.+3.); float a=smoothstep(-.02,.03,m+(b.r-.5)*.10); vec3 lit=mix(uCloudSh,uCloudLit,clamp(.25+m*1.1+(b.g-.5)*.5+.3*s,0.,1.)); c=mix(c,mix(lit,hz,k<.5?.55:.30),a); }
    c+=uLan*vec3(.10,.05,.01)*smoothstep(.5,0.,d.y);
    gl_FragColor=vec4(c,1.); }` }); }

export function cloudMaterial(){ return new THREE.ShaderMaterial({ uniforms:share(), vertexShader:COMMON+/* glsl */`varying vec3 vW; varying vec3 vN; varying float vH,vR;
  float bil(vec2 p){ float t=uTime*.012; float a=abs(sin(p.x*.031+t*2.+sin(p.y*.017)*1.4)*sin(p.y*.027-t+sin(p.x*.013)*1.7)); p=mat2(.8,.6,-.6,.8)*p; float b=abs(sin(p.x*.071+t*3.+sin(p.y*.05))*sin(p.y*.066-t*2.)); p=mat2(.8,.6,-.6,.8)*p; float c=abs(sin(p.x*.17+sin(p.y*.11))*sin(p.y*.15+t*5.)); return sqrt(a)*9.+sqrt(b)*4.2+sqrt(c)*1.4; }
  void main(){ vec4 w=modelMatrix*vec4(position,1.); float L=length(w.xz-cameraPosition.xz), k=smoothstep(1500.,500.,L); float h=bil(w.xz),e=2.5; 
    vN=normalize(vec3(h-bil(w.xz+vec2(e,0.)),e,h-bil(w.xz+vec2(0.,e)))); vN=normalize(mix(vec3(0.,1.,0.),vN,k)); w.y+=(h-8.)*mix(.5,1.,k)-1.; vH=h/14.; vW=w.xyz; vR=lanReach(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:COMMON+/* glsl */`uniform sampler2D uBrush; varying vec3 vW,vN; varying float vH,vR; void main(){ vec3 b=texture2D(uBrush,vW.xz*.012).rgb, b2=texture2D(uBrush,vW.zx*.045).rgb; vec3 n=normalize(vN);
    float l=smoothstep(-.1,.75,dot(n,uSunDir)+(b.r-.5)*.5+(b2.g-.5)*.18)*.75+vH*.42-.08; vec3 c=mix(uCloudSh,uCloudLit,clamp(l,0.,1.1)); c+=vR*vec3(.22,.13,.04)*(.5+l);
    for(int i=0;i<6;i++){vec3 d=uBeacon[i]-vW;c+=uLit[i]*WARM*.35/(1.+dot(d,d)*.0004);}
    vec3 d=vW-cameraPosition; float L=length(d); d/=L; float f=1.-exp(-L*uFog*1.15); gl_FragColor=vec4(mix(c,skyAt(vec3(d.x,.02,d.z)),f),1.); }` }); }
export { share };
