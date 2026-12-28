// The gloves: sculpted from rounded shapes, skinned so the fingers curl, with a brass line-reel on each wrist.
import * as THREE from 'three';
import { Builder, mat4 } from './world.js';
import { propMaterial, share, COMMON } from './shaders.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
// Right hand, thumb up, palm toward -X, fingers toward -Z. [knuckle, lengths, radius]
const F=[ {k:[.010,.031,-.020],l:[.044,.027,.022],r:.0112}, {k:[.012,.010,-.024],l:[.048,.030,.023],r:.0116}, {k:[.011,-.011,-.020],l:[.044,.028,.022],r:.0110}, {k:[.007,-.030,-.012],l:[.034,.021,.019],r:.0098} ];
const TH={k:[-.004,.030,.040],d:[-.16,.62,-.77],l:[.038,.036],r:.0135};
const smin=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25};
const seg=(p,a,b,ra,rb)=>{const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],px=p[0]-a[0],py=p[1]-a[1],pz=p[2]-a[2];const t=Math.min(1,Math.max(0,(px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz)));return Math.hypot(px-bx*t,py-by*t,pz-bz*t)-(ra+(rb-ra)*t)};
const bones=[]; // {head, tail, parent, r}
bones.push({h:[.006,0,.07],t:[.008,0,.0],p:-1});
for(const f of F){const m=[f.k[0],f.k[1],f.k[2]-f.l[0]],e=[f.k[0],f.k[1],m[2]-f.l[1]-f.l[2]*.7];bones.push({h:f.k,t:m,p:0,r:f.r});bones.push({h:m,t:e,p:bones.length-1,r:f.r*.92})}
{const d=V(...TH.d).normalize(),a=TH.k,m=[a[0]+d.x*TH.l[0],a[1]+d.y*TH.l[0],a[2]+d.z*TH.l[0]],e=[m[0]-.004,m[1]+d.y*TH.l[1]*.6,m[2]-TH.l[1]*.9];bones.push({h:a,t:m,p:0,r:TH.r});bones.push({h:m,t:e,p:bones.length-1,r:TH.r*.88})}
function sdf(p){
  let d=1; const q=[(p[0]-.006)/.0165,(p[1]-.001)/.040,(p[2]-.018)/.046], L=Math.hypot(...q); d=(L-1)*.018;           // palm
  d=smin(d,seg(p,[.007,.0,.045],[.006,0,.085],.026,.027),.03);
  d=smin(d,seg(p,[-.006,.020,.045],[-.004,.026,.020],.017,.013),.02); d=smin(d,seg(p,[-.005,-.022,.05],[-.002,-.028,.01],.014,.012),.02);
  let f=1; for(let i=0;i<4;i++){const a=bones[1+i*2],b=bones[2+i*2];const g=Math.min(seg(p,a.h,a.t,a.r*1.04,a.r*.98),seg(p,b.h,b.t,b.r,b.r*.88));f=Math.min(f,smin(g,Math.hypot(p[0]-a.h[0]-.003,p[1]-a.h[1],p[2]-a.h[2])-a.r*1.05,.006))}
  const t0=bones[9],t1=bones[10]; const t=smin(seg(p,t0.h,t0.t,t0.r*1.1,t0.r),seg(p,t1.h,t1.t,t1.r,t1.r*.9),.006);
  return smin(smin(d,f,.012),t,.014);
}
function sculpt(){ // naive surface nets
  const s=.0052,o=[-.040,-.058,-.125],n=[20,28,46],W=(i,j,k)=>(i*n[1]+j)*n[2]+k,val=new Float32Array(n[0]*n[1]*n[2]);
  for(let i=0;i<n[0];i++)for(let j=0;j<n[1];j++)for(let k=0;k<n[2];k++)val[W(i,j,k)]=sdf([o[0]+i*s,o[1]+j*s,o[2]+k*s]);
  const vid=new Int32Array(val.length).fill(-1),pos=[],E=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]],C=[...Array(8)].map((_,c)=>[c>>2&1,c>>1&1,c&1]);
  for(let i=0;i<n[0]-1;i++)for(let j=0;j<n[1]-1;j++)for(let k=0;k<n[2]-1;k++){const v=C.map(c=>val[W(i+c[0],j+c[1],k+c[2])]);let x=0,y=0,z=0,m=0;for(const[a,b]of E)if((v[a]<0)!==(v[b]<0)){const t=v[a]/(v[a]-v[b]);x+=C[a][0]+(C[b][0]-C[a][0])*t;y+=C[a][1]+(C[b][1]-C[a][1])*t;z+=C[a][2]+(C[b][2]-C[a][2])*t;m++}
    if(m){vid[W(i,j,k)]=pos.length/3;pos.push(o[0]+(i+x/m)*s,o[1]+(j+y/m)*s,o[2]+(k+z/m)*s)}}
  const ix=[];const quad=(a,b,c,d,f)=>{if(a<0||b<0||c<0||d<0)return;f?ix.push(a,b,c,a,c,d):ix.push(a,c,b,a,d,c)};
  for(let i=1;i<n[0]-1;i++)for(let j=1;j<n[1]-1;j++)for(let k=1;k<n[2]-1;k++){const v=val[W(i,j,k)]<0;
    if(v!==(val[W(i+1,j,k)]<0))quad(vid[W(i,j-1,k-1)],vid[W(i,j,k-1)],vid[W(i,j,k)],vid[W(i,j-1,k)],v);
    if(v!==(val[W(i,j+1,k)]<0))quad(vid[W(i-1,j,k-1)],vid[W(i-1,j,k)],vid[W(i,j,k)],vid[W(i,j,k-1)],v);
    if(v!==(val[W(i,j,k+1)]<0))quad(vid[W(i-1,j-1,k)],vid[W(i,j-1,k)],vid[W(i,j,k)],vid[W(i-1,j,k)],v)}
  const N=pos.length/3,nor=[],uv=[],col=[],si=[],sw=[],e=.002;
  for(let i=0;i<N;i++){const p=[pos[i*3],pos[i*3+1],pos[i*3+2]];const g=[0,1,2].map(a=>{const q=[...p],r=[...p];q[a]+=e;r[a]-=e;return sdf(q)-sdf(r)}),L=Math.hypot(...g)||1;nor.push(g[0]/L,g[1]/L,g[2]/L);uv.push(p[2]*7+p[0]*3,p[1]*7+p[0]*3);
    const w=bones.map((b,k)=>[k,seg(p,b.h,b.t,k?b.r:.018,k?b.r:.028)]).map(([k,d])=>[k,Math.exp(-Math.max(d,0)*(k?420:300))*(k?1:.8)]).sort((a,b)=>b[1]-a[1]).slice(0,3);const S=w[0][1]+w[1][1]+w[2][1];si.push(w[0][0],w[1][0],w[2][0],0);sw.push(w[0][1]/S,w[1][1]/S,w[2][1]/S,0);
    const k=w[0][0],b=bones[k];let c=[.50,.20,.17]; if(k===0)c=p[0]<0?[.72,.50,.33]:[.44,.17,.16]; if(k>0&&k%2===0&&p[2]<b.t[2]+.012&&k<9)c=[.84,.62,.33]; if(p[0]>.017&&k===0&&p[2]<.045&&p[2]>-.004&&Math.abs(p[1])<.026)c=[.84,.62,.33]; if(p[2]>.066)c=[.84,.62,.33]; col.push(...c)}
  const G=new THREE.BufferGeometry();const S=(n,a,s)=>G.setAttribute(n,new THREE.Float32BufferAttribute(a,s));S('position',pos,3);S('normal',nor,3);S('uv',uv,2);S('color',col,3);G.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));S('skinWeight',sw,4);G.setIndex(ix);return G;
}
let GEO=null;
export class Hand{
  constructor(side){ // 'left' | 'right'
    GEO??=sculpt(); this.side=side; this.group=new THREE.Group(); this.mir=new THREE.Group(); if(side==='left')this.mir.scale.x=-1; this.group.add(this.mir);
    const B=bones.map(()=>new THREE.Bone()); bones.forEach((b,i)=>{const p=b.p<0?[0,0,0]:bones[b.p].h;B[i].position.set(b.h[0]-p[0],b.h[1]-p[1],b.h[2]-p[2]);if(b.p>=0)B[b.p].add(B[i])});
    this.bones=B; const m=new THREE.SkinnedMesh(GEO,propMaterial()); m.add(B[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); m.frustumCulled=false; this.mat=m.material; this.mir.add(m);
    const leather=[.40,.19,.17],brass=[.86,.63,.32],dark=[.22,.13,.15],cream=[.90,.80,.64]; const b=new Builder(),cyl=(r0,r1,h,n=20)=>new THREE.CylinderGeometry(r0,r1,h,n,1),Rx=Math.PI/2;
    b.add(cyl(.0345,.043,.13),leather,mat4(.006,0,.145,Rx)); for(const[z,r]of[[.082,.036],[.112,.0385],[.205,.0445]])b.add(new THREE.TorusGeometry(r,.0035,6,24),brass,mat4(.006,0,z)); for(let k=0;k<4;k++)b.add(new THREE.BoxGeometry(.004,.05,.006),cream,mat4(.006-.040-k*.001,0,.125+k*.02,0,0,.6));
    b.add(cyl(.030,.034,.018,18),brass,mat4(.047,0,.150,0,0,-Math.PI/2)); b.add(new THREE.BoxGeometry(.012,.014,.05),brass,mat4(.034,.004,.095,0,-.25,0)); b.add(new THREE.TorusGeometry(.009,.003,6,14),brass,mat4(.027,.004,.070));
    const br=new THREE.Mesh(b.build(),propMaterial({uvScale:.6})); br.frustumCulled=false; this.mir.add(br);
    const r=new Builder(); r.add(cyl(.026,.026,.014,16),dark,mat4(0,0,0,0,0,-Math.PI/2)); r.add(cyl(.031,.031,.003,18),brass,mat4(.009,0,0,0,0,-Math.PI/2)); for(let k=0;k<5;k++)r.add(cyl(.0045,.0045,.004,8),dark,mat4(.0115,Math.cos(k*1.2566)*.018,Math.sin(k*1.2566)*.018,0,0,-Math.PI/2)); r.add(cyl(.004,.004,.02,8),cream,mat4(.018,.022,0,0,0,-Math.PI/2));
    this.reel=new THREE.Mesh(r.build(),propMaterial({uvScale:.6})); this.reel.position.set(.062,0,.150); this.reel.frustumCulled=false; this.mir.add(this.reel);
    // five embers set along the top of the bracer show how much flame is left
    const g=new THREE.BufferGeometry(),p=[],no=[],id=[]; for(let k=0;k<5;k++){const s=new THREE.SphereGeometry(.0068,8,6).toNonIndexed();s.translate(.006,.0405+k*.0009,.098+k*.022);p.push(...s.attributes.position.array);no.push(...s.attributes.normal.array);for(let q=0;q<s.attributes.position.count;q++)id.push(k)}
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(no,3));g.setAttribute('id',new THREE.Float32BufferAttribute(id,1)); this.flame={value:5};
    const gem=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:share({uFlame:this.flame}),vertexShader:COMMON+`attribute float id; uniform float uFlame; varying float vO,vR; void main(){ vO=smoothstep(id,id+1.,uFlame)*(.88+.12*sin(uTime*5.+id*2.)); vec3 n=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vR=dot(n,normalize(cameraPosition-w.xyz)); gl_Position=projectionMatrix*viewMatrix*w; }`,fragmentShader:`varying float vO,vR; void main(){ vec3 on=mix(vec3(1.,.42,.10),vec3(1.,.92,.62),smoothstep(.3,.95,vR)); gl_FragColor=vec4(mix(vec3(.16,.12,.17)+.15*vR,on,vO),1.); }`})); gem.frustumCulled=false; this.mir.add(gem);
    this.curl=[.5,.5,.5,.5]; this.th=.3; this.muzzle=new THREE.Object3D(); this.muzzle.position.set(.026*(side==='left'?-1:1),.004,.060); this.group.add(this.muzzle); this.palm=new THREE.Object3D(); this.palm.position.set(-.035*(side==='left'?-1:1),.012,-.05); this.group.add(this.palm);
  }
  // pose: 'relax' | 'point' | 'fist' | 'hold' | 'grab'
  pose(name,dt){ const P={relax:[[.35,.45,.55,.65],.25],point:[[.05,1.35,1.5,1.55],.9],fist:[[1.35,1.45,1.5,1.55],.95],hold:[[.55,.6,.65,.75],.45],grab:[[.85,.9,.95,1.0],.5]}[name], k=1-Math.exp(-dt*22);
    for(let i=0;i<4;i++){this.curl[i]+=(P[0][i]-this.curl[i])*k;this.bones[1+i*2].rotation.y=this.curl[i];this.bones[2+i*2].rotation.y=this.curl[i]*1.12} this.th+=(P[1]-this.th)*k; this.bones[9].rotation.set(-this.th*.25,this.th*.55,this.th*.35); this.bones[10].rotation.set(-this.th*.2,this.th*.9,0); }
}
