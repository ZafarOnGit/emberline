// Loads the sculpted world, builds sky, cloud sea, kites, the Old Ray, and answers "what does this ray hit?"
import * as THREE from 'three';
import { MeshBVH } from '../lib/three-mesh-bvh.js';
import { LAYOUT as L } from './layout.js';
import { U, COMMON, share, solidMaterial, leafMaterial, propMaterial, skyMaterial, cloudMaterial } from './shaders.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), TAU=Math.PI*2;

export async function fetchBytes(url,onProgress){
  const r=await fetch(url); if(!r.ok)throw new Error(url+' '+r.status);
  if(!r.body){const b=new Uint8Array(await r.arrayBuffer());onProgress?.(b.length);return b.buffer}
  const rd=r.body.getReader(),parts=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;onProgress?.(n)}
  const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out.buffer;
}

// A small helper for building props with vertex colours
export class Builder{ constructor(){this.g=[]} add(geo,color,m){geo=geo.index?geo.toNonIndexed():geo;if(m)geo.applyMatrix4(m);const n=geo.attributes.position.count,c=new Float32Array(n*3);for(let i=0;i<n;i++)c.set(color,i*3);geo.setAttribute('color',new THREE.BufferAttribute(c,3));this.g.push(geo);return this}
  build(){const out=new THREE.BufferGeometry();for(const[k,s]of[['position',3],['normal',3],['uv',2],['color',3]]){let n=0;for(const g of this.g)n+=g.attributes[k].array.length;const a=new Float32Array(n);let o=0;for(const g of this.g){a.set(g.attributes[k].array,o);o+=g.attributes[k].array.length}out.setAttribute(k,new THREE.BufferAttribute(a,s))}return out} }
export const mat4=(x,y,z,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>new THREE.Matrix4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),V(sx,sy,sz));

export class World{
  constructor(scene){ this.scene=scene; this.L=L; this.kites=[]; this.lod=[]; this.group=new THREE.Group(); scene.add(this.group); }
  buildTerrain(buf){
    const solid=solidMaterial(), leaf=leafMaterial(), P=[],I=[]; let nv=0;
    for(const h of L.chunks){
      const g=new THREE.BufferGeometry(), n=h.n;
      g.setAttribute('position',new THREE.BufferAttribute(new Int16Array(buf,h.P,n*4),4));
      g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(buf,h.N,n*4),4,true));
      g.setAttribute('aCol',new THREE.BufferAttribute(new Uint8Array(buf,h.C,n*4),4,true));
      g.setAttribute('aBake',new THREE.BufferAttribute(new Uint8Array(buf,h.B,n*4),4,true));
      const uv=new Int16Array(buf,h.U,n*2), f=new Float32Array(n*2), k=h.k?1/32000:1/512; for(let i=0;i<n*2;i++)f[i]=uv[i]*k; g.setAttribute('uv',new THREE.BufferAttribute(f,2));
      const idx=h.big?new Uint32Array(buf,h.I,h.ic):new Uint16Array(buf,h.I,h.ic); g.setIndex(new THREE.BufferAttribute(idx,1));
      const m=new THREE.Mesh(g,h.k?leaf:solid); m.scale.setScalar(h.q); m.position.set(...h.c); m.matrixAutoUpdate=false; m.updateMatrix(); m.renderOrder=h.k?2:h.s===7?3:1; this.group.add(m);
      if(h.s!==7){ m.userData.near=g.index; m.userData.far=new THREE.BufferAttribute(h.big?new Uint32Array(buf,h.J,h.jc):new Uint16Array(buf,h.J,h.jc),1); this.lod.push(m); }
      if(!h.k&&h.s!==7){ const a=new Int16Array(buf,h.P,n*4), p=new Float32Array(n*3); for(let i=0;i<n;i++)for(let j=0;j<3;j++)p[i*3+j]=a[i*4+j]*h.q+h.c[j]; const ix=new Uint32Array(h.ic); for(let i=0;i<h.ic;i++)ix[i]=idx[i]+nv; P.push(p);I.push(ix);nv+=n; }
    }
    const cat=(A,T)=>{let n=0;for(const a of A)n+=a.length;const o=new T(n);n=0;for(const a of A){o.set(a,n);n+=a.length}return o};
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(cat(P,Float32Array),3)); g.setIndex(new THREE.BufferAttribute(cat(I,Uint32Array),1));
    this.bvh=new MeshBVH(g,{maxLeafTris:8});
  }
  buildSky(){
    U.uSunDir.value.set(...L.sun).normalize(); U.uLanPos.value.set(0,L.lantern.y,0); L.beacons.forEach((b,i)=>U.uBeacon.value[i].set(b.x,b.y+3,b.z));
    const s=new THREE.Mesh(new THREE.SphereGeometry(10,32,20),skyMaterial()); s.frustumCulled=false; s.renderOrder=20; this.scene.add(s); this.sky=s;
    const R=110,S=80,p=[],ix=[]; for(let i=0;i<=R;i++){const r=i?3*Math.pow(1.066,i)*(i/R)+i*1.6:0;for(let j=0;j<S;j++){const a=j/S*TAU+(i%2)*.04;p.push(Math.cos(a)*r,0,Math.sin(a)*r)}}
    for(let i=0;i<R;i++)for(let j=0;j<S;j++){const a=i*S+j,b=i*S+(j+1)%S;ix.push(a,b,a+S,b,b+S,a+S)}
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(ix); this.clouds=new THREE.Mesh(g,cloudMaterial()); this.clouds.frustumCulled=false; this.clouds.renderOrder=10; this.scene.add(this.clouds);
  }
  buildKites(){
    const pos=[],uv=[],tl=[],ix=[]; const N=8;
    for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){ // diamond, bellied by the wind
      const u=i/N*2-1,v=j/N*2-1, x=(u-v)*.5,y=(u+v)*.5, w=x*4.6, h=y>0?y*3.6:y*5.6; pos.push(w,h,-Math.pow(Math.abs(x),1.4)*1.5+.25*Math.cos(y*3)); uv.push(x,y); tl.push(0); }
    for(let i=0;i<N;i++)for(let j=0;j<N;j++){const a=i*(N+1)+j;ix.push(a,a+N+1,a+1,a+1,a+N+1,a+N+2)}
    for(const t of[-1,0,1]){const b=pos.length/3,M=16;for(let k=0;k<=M;k++)for(const s of[-1,1]){pos.push(t*(t?4.4:0)+s*(t?.32:.5),t?-k*.55:-5.5-k*.85,0);uv.push(s,k/M);tl.push(k/M+.001)}for(let k=0;k<M;k++){const a=b+k*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}}
    const g=new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setAttribute('aT',new THREE.Float32BufferAttribute(tl,1)); g.setIndex(ix); g.instanceCount=L.kites.length;
    const n=L.kites.length; this.kP=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4).setUsage(THREE.DynamicDrawUsage); const kD=new THREE.InstancedBufferAttribute(new Float32Array(n*2),2); g.setAttribute('iP',this.kP); g.setAttribute('iD',kD);
    const tg=new THREE.InstancedBufferGeometry(), c=new THREE.CylinderGeometry(1,1,1,4,8,true); c.translate(0,.5,0); tg.index=c.index; tg.attributes.position=c.attributes.position; tg.instanceCount=n; tg.setAttribute('iP',this.kP); const tT=new THREE.InstancedBufferAttribute(new Float32Array(n*3),3); tg.setAttribute('iT',tT);
    L.kites.forEach((k,i)=>{const yaw=k.spire?Math.atan2(k.x,k.z):Math.atan2(-Math.sin(k.yaw),Math.cos(k.yaw))+Math.PI; // face the traveller coming round the ring
      kD.setXY(i,yaw,k.c); tT.setXYZ(i,...k.t); this.kites.push({x:k.x,y:k.y,z:k.z,pos:V(k.x,k.y,k.z),vel:V(),s:k.s,dip:0,dv:0,ph:i*1.7,spire:k.spire}); });
    const KM=new THREE.ShaderMaterial({uniforms:share(),side:THREE.DoubleSide,vertexShader:COMMON+/* glsl */`attribute float aT; attribute vec4 iP; attribute vec2 iD; varying vec2 vUv; varying float vT,vK,vS; varying vec4 vF; varying vec3 vL;
      void main(){ vec3 p=position; float ph=iP.w+iP.x; if(aT>0.){ p.x+=sin(uTime*3.2-aT*7.+ph)*aT*1.3; p.z+=cos(uTime*2.6-aT*6.+ph)*aT*2.2+aT*3.; } else p.z+=sin(uTime*5.+p.y+ph)*.10*abs(p.x);
        float t=-.55+sin(uTime*.9+ph)*.07, r=sin(uTime*.7+ph)*.10; p.yz=mat2(cos(t),sin(t),-sin(t),cos(t))*p.yz; p.xy=mat2(cos(r),sin(r),-sin(r),cos(r))*p.xy; float a=iD.x; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
        vec4 w=vec4(p*iP.w+iP.xyz,1.); vUv=uv; vT=aT; vK=iD.y; vec3 v=normalize(w.xyz-cameraPosition); vS=pow(max(dot(v,uSunDir),0.),2.); vL=beaconLight(w.xyz,-v)+LANC*lanReach(w.xyz)*.5; vF=fogAt(w.xyz); vF.a*=.75; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader:COMMON+/* glsl */`uniform sampler2D uBrush; varying vec2 vUv; varying float vT,vK,vS; varying vec4 vF; varying vec3 vL;
      void main(){ vec3 A,B; if(vK<.5){A=vec3(.86,.20,.16);B=vec3(.98,.88,.70);}else if(vK<1.5){A=vec3(.98,.74,.26);B=vec3(.75,.20,.18);}else if(vK<2.5){A=vec3(.97,.91,.80);B=vec3(.12,.36,.45);}else if(vK<3.5){A=vec3(.10,.38,.46);B=vec3(.99,.78,.36);}else{A=vec3(.95,.45,.30);B=vec3(.30,.13,.26);}
        vec3 b=texture2D(uBrush,vUv*.45+vK*.3).rgb; vec3 c; if(vT>0.){ c=mix(A,B,step(.5,fract(vUv.y*5.))); } else { vec2 q=vUv; float r=length(q*vec2(1.,.9)+vec2(0.,-.06)), m=0.; float e=abs(q.x)+abs(q.y);
          m=max(m,step(.86,e+(b.g-.5)*.03)); m=max(m,step(r,.20)); float an=atan(q.y-.06,q.x); m=max(m,step(.25,r)*step(r,.40+.05*sin(an*8.))*step(.0,sin(an*8.+1.6))); m=max(m,step(.62,e)*step(e,.70)); c=mix(A,B,m); c*=1.-.35*step(abs(q.x),.012)-.3*step(abs(q.y),.012); }
        c*=.82+.36*b.r; vec3 l=uAmbSky*.75+uAmbGnd*.25+uSunCol*(.45+.6*vS)+vL; gl_FragColor=vec4(mix(c*l,vF.rgb,vF.a),1.); }`});
    const km=new THREE.Mesh(g,KM); km.frustumCulled=false; km.renderOrder=2; this.scene.add(km);
    const tm=new THREE.Mesh(tg,new THREE.ShaderMaterial({uniforms:share(),vertexShader:COMMON+`attribute vec4 iP; attribute vec3 iT; varying vec4 vF; void main(){ float t=position.y; vec3 c=mix(iP.xyz,iT,t); float L=distance(iP.xyz,iT); c.y-=sin(t*3.1416)*L*.06; float r=.045+distance(c,cameraPosition)*.0006; vec4 w=vec4(c+vec3(position.x*r,0.,position.z*r),1.); vF=fogAt(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,fragmentShader:COMMON+`varying vec4 vF; void main(){ gl_FragColor=vec4(mix(vec3(.55,.42,.36)*(uAmbSky+uSunCol*.4),vF.rgb,vF.a),1.); }`})); tm.frustumCulled=false; tm.renderOrder=2; this.scene.add(tm);
  }
  buildRay(){
    // a manta the size of a village green
    const pos=[],uv=[],ix=[],nx=36,nz=16, half=32; const lead=a=>-13*Math.pow(1-a,1.0)*(1-.2*a)+a*a*9, trail=a=>13*(1-Math.pow(a,.75))+a*11;
    for(const side of[1,-1]){const b=pos.length/3;for(let i=0;i<=nx;i++){const u=i/nx*2-1,a=Math.abs(u);for(let j=0;j<=nz;j++){const v=j/nz,z=lead(a)+(trail(a)-lead(a))*v,th=(3.4*Math.pow(1-a,2.2)+.35*(1-a))*Math.pow(Math.sin(Math.PI*Math.pow(v,.75)),.8);pos.push(u*half,side*th*(side>0?1:.55),z);uv.push(u,v)}}
      for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const a=b+i*(nz+1)+j,c=a+nz+1;side>0?ix.push(a,a+1,c,a+1,c+1,c):ix.push(a,c,a+1,a+1,c,c+1)}}
    const tb=pos.length/3;for(let k=0;k<=16;k++)for(let j=0;j<5;j++){const q=j/5*TAU,r=.8*(1-k/16)+.06;pos.push(Math.cos(q)*r,Math.sin(q)*r,11+k*2.4);uv.push(0,1+k/16)}for(let k=0;k<16;k++)for(let j=0;j<5;j++){const a=tb+k*5+j,b=tb+k*5+(j+1)%5;ix.push(a,b,a+5,b,b+5,a+5)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
    const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:share(),vertexShader:COMMON+/* glsl */`varying vec2 vUv; varying vec3 vN,vP; varying vec4 vF; varying vec3 vW;
      void main(){ vec3 p=position; float a=abs(uv.x), w0=uTime*.95; float f=sin(w0-a*2.1), df=cos(w0-a*2.1); p.y+=pow(a,1.6)*11.*f+a*a*2.; if(uv.y>1.){float t=uv.y-1.;p.x+=sin(uTime*.8-t*4.)*t*5.;p.y+=sin(uTime*.6-t*3.)*t*3.;}
        vec3 n=normal; n.x-=sign(uv.x)*pow(a,.6)*.55*f*sign(n.y)*abs(n.y); vP=position; vUv=uv; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); vF=fogAt(w.xyz); vF.a*=.8; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader:COMMON+/* glsl */`uniform sampler2D uBrush; varying vec2 vUv; varying vec3 vN,vP,vW; varying vec4 vF;
      void main(){ vec3 n=normalize(vN),b=texture2D(uBrush,vP.xz*.045).rgb; float up=smoothstep(-.15,.15,vP.y+(b.r-.5)*.3); vec2 q=vec2(abs(vP.x),vP.z); vec3 c=mix(vec3(1.12,1.0,.90),mix(vec3(.10,.27,.36),vec3(.17,.42,.47),b.r),up);
        float bands=smoothstep(.55,.75,sin(q.x*.9+q.y*.35+(b.g-.5)*2.)*.5+.5)*up; c=mix(c,vec3(.24,.52,.54),bands*.5);
        vec2 g=q/3.1; vec2 id=floor(g); float h=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5); float dot1=smoothstep(.30*h+.06,.30*h,length(fract(g)-.5))*step(.45,h)*up;
        float on=0.; for(int i=0;i<6;i++)on+=uLit[i]/6.; on=max(on,uLan); float l=smoothstep(-.1,.5,dot(n,uSunDir)+(b.r-.5)*.4); vec3 col=c*(mix(uAmbGnd,uAmbSky,n.y*.5+.5)+uSunCol*l+LANC*uLan*.3);
        col=mix(col,vec3(.98,.76,.42)*(.5+.42*on)*(.86+.28*b.g)*(.8+.2*sin(uTime*2.+h*20.)),dot1); vec3 e=vec3(abs(vP.x)-3.1,vP.y-.9,vP.z+10.6); float ey=length(e); col=mix(col,vec3(.05,.06,.09),smoothstep(.85,.75,ey)); col+=smoothstep(.22,.1,length(e+vec3(.15,-.25,.1)))*.9;
        gl_FragColor=vec4(mix(col,vF.rgb,vF.a),1.); }`}));
    m.frustumCulled=false; m.renderOrder=1; this.scene.add(m); this.ray={mesh:m,a:.55,pos:V(),vel:V(),prev:V(),quat:new THREE.Quaternion(),yaw:0,dyaw:0};
  }
  buildMoving(){
    // windmill sails
    this.mills=L.mills.map(o=>{const b=new Builder();for(let k=0;k<4;k++){const r=k*Math.PI/2,R=(x,y,z,sx,sy,sz,c)=>b.add(new THREE.BoxGeometry(sx,sy,sz),c,new THREE.Matrix4().makeRotationZ(r).multiply(mat4(x,y,z)));R(0,4.2,0,.22,8.4,.22,[.36,.24,.22]);R(.85,4.9,.06,1.5,6.4,.06,k%2?[.88,.30,.22]:[.97,.87,.70]);for(let i=0;i<5;i++)R(.8,2.2+i*1.35,.12,1.6,.1,.08,[.36,.24,.22])}b.add(new THREE.SphereGeometry(.5,8,6),[.8,.58,.28]);
      const g=new THREE.Group(),m=new THREE.Mesh(b.build(),propMaterial({side:THREE.DoubleSide,uvScale:.5}));g.position.set(o.x+Math.sin(o.ry)*3,o.y+9.2,o.z+Math.cos(o.ry)*3);g.rotation.y=o.ry;g.add(m);this.scene.add(g);return m});
    // waterfalls: bent ribbons of streaming paint
    {const p=[],u=[],ix=[];for(const f of L.falls){const b=p.length/3,N=26,H=f.y+14;for(let i=0;i<=N;i++){const t=i/N,y=f.y-H*t*t*.4-H*t*.6,o=f.r*(1-Math.pow(1-t,3))+1.2*Math.sin(Math.min(1,t*6)*1.57);for(const s of[-1,0,1]){const w=f.w*(1+t*1.6)*.5*s,d=o-(s?0:-.5);p.push(f.x+Math.cos(f.a)*d-Math.sin(f.a)*w,y,f.z+Math.sin(f.a)*d+Math.cos(f.a)*w);u.push(s*.5+.5,H*t/14)}}for(let i=0;i<N;i++)for(const k of[0,1]){const a=b+i*3+k;ix.push(a,a+1,a+3,a+1,a+4,a+3)}}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.setIndex(ix);
      const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:share(),side:THREE.DoubleSide,alphaToCoverage:true,vertexShader:COMMON+`varying vec2 vUv; varying vec4 vF; varying vec3 vL; void main(){ vec4 w=vec4(position,1.); w.xz+=sin(uTime*2.+position.y*.2)*.25; vUv=uv; vF=fogAt(w.xyz); vL=beaconLight(w.xyz,vec3(0.,1.,0.))+LANC*lanReach(w.xyz)*.3; gl_Position=projectionMatrix*viewMatrix*w; }`,fragmentShader:COMMON+`uniform sampler2D uBrush; varying vec2 vUv; varying vec4 vF; varying vec3 vL; void main(){ vec3 b=texture2D(uBrush,vec2(vUv.y*.35-uTime*.55,vUv.x*.8)).rgb,b2=texture2D(uBrush,vec2(vUv.y*.2-uTime*.8,vUv.x*.5+.3)).rgb; float e=min(vUv.x,1.-vUv.x)*2.; float a=smoothstep(.12,.28,e+(b.r-.5)*.7+(b2.g-.5)*.4-vUv.y*.02); if(a<.05)discard; vec3 c=mix(uCloudSh*1.1,uCloudLit*1.05,smoothstep(.3,.7,b.r*.6+b2.r*.5)); gl_FragColor=vec4(mix(c+vL*.3,vF.rgb,vF.a),a); }`}));m.frustumCulled=false;m.renderOrder=2;this.scene.add(m)}
    // fires, one quad each, and the pillar of light that marks where to go next
    {const n=8,g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);g.instanceCount=n;const P=new Float32Array(n*4);L.beacons.forEach((b,i)=>P.set([b.x,b.y-1.6,b.z,i],i*4));P.set([0,L.lantern.bowl-2,0,6],24);P.set([0,0,0,7],28);this.fireAttr=new THREE.InstancedBufferAttribute(P,4);g.setAttribute('iP',this.fireAttr);this.shaft={value:0};
      const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:share({uShaft:this.shaft}),transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,vertexShader:COMMON+/* glsl */`attribute vec4 iP; uniform float uShaft; varying vec2 vUv; varying float vI,vS; void main(){ vI=iP.w; int i=int(iP.w+.5); vS=i<6?uLit[i]:i==6?uLan:uShaft; vec2 s=i<6?vec2(2.7,7.5):i==6?vec2(7.,20.):vec2(3.2+distance(iP.xyz,cameraPosition)*.008,230.); if(i<7)s*=smoothstep(0.,1.,vS); else if(vS<.01)s*=0.; vec3 d=cameraPosition-iP.xyz; vec3 r=normalize(vec3(d.z,0.,-d.x)); vUv=vec2(position.x,position.y); vec4 w=vec4(iP.xyz+r*position.x*s.x+vec3(0.,position.y*s.y,0.),1.); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader:/* glsl */`uniform sampler2D uBrush; uniform float uTime; varying vec2 vUv; varying float vI,vS; void main(){ if(vI>6.5){ float a=pow(1.-abs(vUv.x),2.)*(1.-vUv.y)*vS*smoothstep(0.,.02,vUv.y); a*=.75+.25*texture2D(uBrush,vec2(vUv.y*3.-uTime*.08,vUv.x*.3)).r; gl_FragColor=vec4(vec3(1.,.72,.36)*a*.55,a*.12); return; }
        float y=vUv.y, t=uTime*1.3+vI*3.; vec3 b=texture2D(uBrush,vec2(vUv.x*.22+vI*.17,y*.42-t*.5)).rgb, c=texture2D(uBrush,vec2(vUv.x*.4+.5,y*.6-t*.8)).rgb; float x=vUv.x+(b.r-.5)*.85*y+(c.g-.5)*.3*y; float w=(1.-y)*(.75+.35*sin(y*4.))*smoothstep(0.,.12,y)+.02; float e=1.-abs(x)/w; float o=smoothstep(0.,.10,e),m=smoothstep(.28,.42,e+(c.r-.5)*.3),k=smoothstep(.55,.7,e+(c.r-.5)*.3-y*.3); vec3 q=mix(vec3(.93,.28,.08),vec3(1.,.62,.16),m); q=mix(q,vec3(1.,.93,.66),k); gl_FragColor=vec4(q*o,o*.92); }`}));m.frustumCulled=false;m.renderOrder=30;this.scene.add(m)}
    // birds
    {const n=30,g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,-.5,-1.7,0,.1,0,0,.35, 0,0,-.5,0,0,.35,1.7,0,.1],3));g.instanceCount=n;const a=new Float32Array(n*4);for(let i=0;i<n;i++){const f=Math.floor(i/6);a.set([f*1.26+(i%6)*.05,235+f*22+(i%6)*3,105+f*9+(i%6)*2.2,i],i*4)}g.setAttribute('iB',new THREE.InstancedBufferAttribute(a,4));
      const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:share(),side:THREE.DoubleSide,vertexShader:COMMON+`attribute vec4 iB; varying vec4 vF; void main(){ float a=iB.x-uTime*11./iB.y; vec3 p=position; p.y+=abs(p.x)*.55*sin(uTime*7.+iB.w*1.3)*(.4+.6*step(0.,sin(uTime*.5+iB.w))); vec3 c=vec3(cos(a)*iB.y,iB.z+sin(uTime*.4+iB.w)*4.,sin(a)*iB.y); vec3 f=vec3(sin(a),0.,-cos(a)),r=vec3(-f.z,0.,f.x); vec4 w=vec4(c+r*p.x-f*p.z+vec3(0.,p.y,0.),1.); vF=fogAt(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,fragmentShader:COMMON+`varying vec4 vF; void main(){ gl_FragColor=vec4(mix(vec3(.97,.92,.88)*(uAmbSky*.9+uSunCol*.5),vF.rgb,vF.a),1.); }`}));m.frustumCulled=false;m.renderOrder=2;this.scene.add(m)}
    // the Great Lantern's heart
    this.core=new THREE.Mesh(new THREE.IcosahedronGeometry(3.4,3),new THREE.ShaderMaterial({uniforms:share(),vertexShader:COMMON+`varying vec3 vN,vP; varying vec4 vF; void main(){ vP=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position*(1.+uLan*.25*sin(uTime*2.)*.2),1.); vF=fogAt(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,fragmentShader:COMMON+`uniform sampler2D uBrush; varying vec3 vN,vP; varying vec4 vF; void main(){ vec3 b=texture2D(uBrush,vP.xy*.12+vP.z*.1+uTime*.02*uLan).rgb; vec3 n=normalize(vN); vec3 cold=mix(vec3(.30,.36,.50),vec3(.62,.70,.80),b.r)*(uAmbSky+uSunCol*max(dot(n,uSunDir),0.)); vec3 hot=mix(vec3(1.,.70,.30),vec3(1.,.97,.80),b.r); gl_FragColor=vec4(mix(mix(cold,hot,uLan),vF.rgb,vF.a*(1.-uLan*.8)),1.); }`})); this.core.position.set(0,L.lantern.y,0); this.core.renderOrder=2; this.scene.add(this.core);
  }
  update(t,dt,cam){
    U.uTime.value=t; this.sky.position.copy(cam); this.clouds.position.set(cam.x,0,cam.z);
    for(const m of this.lod){ const d=Math.hypot(m.position.x-cam.x,m.position.z-cam.z), far=d>(m.geometry.index===m.userData.far?225:240); const ix=far?m.userData.far:m.userData.near; if(m.geometry.index!==ix)m.geometry.setIndex(ix); }
    for(const m of this.mills)m.rotation.z+=dt*.55;
    this.kites.forEach((k,i)=>{ k.dv+=(-k.dip*14-k.dv*3.2)*dt; k.dip+=k.dv*dt; const y=k.y+Math.sin(t*.8+k.ph)*.7+k.dip,x=k.x+Math.sin(t*.5+k.ph)*.6; if(dt>0)k.vel.set((x-k.pos.x)/dt,(y-k.pos.y)/dt,0); k.pos.set(x,y,k.z); this.kP.setXYZW(i,x,y,k.z,k.s*1.05); }); this.kP.needsUpdate=true;
    this.core.rotation.y=t*.2;
    const r=this.ray; r.a-=dt*9.5/185; const a=r.a, R=185+Math.sin(t*.07)*16; r.prev.copy(r.pos); r.pos.set(Math.cos(a)*R,138+Math.sin(t*.11)*16,Math.sin(a)*R); if(r.prev.lengthSq()&&dt>0)r.vel.subVectors(r.pos,r.prev).divideScalar(dt); 
    const yaw=Math.atan2(-Math.sin(a),Math.cos(a)); r.dyaw=THREE.MathUtils.euclideanModulo(yaw-r.yaw+Math.PI,TAU)-Math.PI; r.yaw=yaw; r.mesh.position.copy(r.pos); r.mesh.rotation.set(Math.sin(t*.95)*.03,yaw,-.10,'YXZ'); r.mesh.updateMatrixWorld();
  }
  // ----- queries -----
  cast(o,d,far){ this._r??=new THREE.Ray(); this._r.origin.copy(o); this._r.direction.copy(d); return this.bvh.raycastFirst(this._r,THREE.DoubleSide,0,far); }
  // Find something for a line to bite, forgiving a near miss. Moving things win inside a wider cone.
  aim(o,d,far=115){
    let best=null, bs=.965; const T=this._t??=V();
    const tryPt=(p,ref,cone)=>{T.subVectors(p,o);const L=T.length();if(L>far||L<4)return;T.divideScalar(L);const c=T.dot(d)+(L<30?.012:0);if(c>Math.max(bs,cone)){const h=this.cast(o,T,L-3);if(h&&h.distance<L-5)return;bs=c;best={point:p.clone(),ref,dist:L}}};
    for(const k of this.kites)tryPt(k.pos,k,.972);
    const r=this.ray; for(const z of[-8,0,8]){(this._w??=V()).set(0,-1.2,z).applyQuaternion(r.mesh.quaternion).add(r.pos);const w=this._w.clone();tryPt(w,{pos:r.pos,vel:r.vel,ray:r,off:V(0,-1.2,z)},.94)}
    if(best)return best;
    let h=this.cast(o,d,far); if(h&&h.distance>1.5)return{point:h.point.clone(),dist:h.distance};
    const s=this._s??=V(),u=this._u??=V(),q=this._q??=V(); s.set(d.z,0,-d.x).normalize(); u.crossVectors(s,d).negate();
    for(const ring of[.045,.09])for(let k=0;k<6;k++){const a=k*1.047+Math.PI/2; q.copy(d).addScaledVector(s,Math.cos(a)*ring).addScaledVector(u,Math.abs(Math.sin(a))*ring*(k<3?1:-1)).normalize(); h=this.cast(o,q,far); if(h&&h.distance>4)return{point:h.point.clone(),dist:h.distance}}
    return null;
  }
  // Push a ball out of the rock. Returns the averaged contact normal, or null.
  collide(c,r,out){
    const sph=this._sp??=new THREE.Sphere(), box=this._bx??=new THREE.Box3(), cp=this._cp??=V(), dl=this._dl??=V(); let hit=false; out.set(0,0,0);
    sph.center.copy(c); sph.radius=r;
    this.bvh.shapecast({intersectsBounds:b=>b.intersectsSphere(sph),intersectsTriangle:t=>{t.closestPointToPoint(sph.center,cp);dl.subVectors(sph.center,cp);const d=dl.length();if(d<r&&d>1e-5){dl.multiplyScalar((r-d)/d);sph.center.add(dl);out.add(dl);hit=true}return false}});
    if(hit){c.copy(sph.center);out.normalize();return out}return null;
  }
  near(p,r){ this._near??={point:V(),distance:0,faceIndex:0}; const h=this.bvh.closestPointToPoint(p,this._near,0,r); return h&&h.distance<=r?h:null; }
}
