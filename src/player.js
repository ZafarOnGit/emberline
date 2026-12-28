// The body: gravity, two lines, climbing, running. Tuned for weight; speed is something you build and keep.
import * as THREE from 'three';
import { Hand } from './hands.js';
import { share, COMMON } from './shaders.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), UP=V(0,1,0);
export const TUNE={ gravity:13.5, range:115, autoReel:2.4, reel:17, reelPull:17, yank:15, steer:7.5, swingPush:4.6, jump:8, run:6.5, gust:10, maxSpeed:64 };

export class Player{
  constructor(scene,camera,world,fx){
    this.world=world; this.fx=fx; this.camera=camera; this.rig=new THREE.Group(); scene.add(this.rig); this.rig.add(camera);
    this.vel=V(); this.head=V(0,1.65,0); this.headW=V(); this.look=V(0,0,1); this.grounded=false; this.coyote=0; this.gustReady=true; this.frozen=true; this.speed=0; this.onRay=false; this.accel=0; this.airTime=0; this.stepD=0; this.noCloudCost=0;
    this.hands=['left','right'].map(s=>this.makeHand(s,scene));
  }
  makeHand(side,scene){ const h={side,view:new Hand(side),pos:V(),prev:V(),vel:V(),hist:[],dir:V(0,0,-1),quat:new THREE.Quaternion(),trig:0,sq:0,pt:false,ps:false,line:null,grab:null,ember:0,aim:null,active:false,stick:{x:0,y:0},local:V(),source:null};
    scene.add(h.view.group); h.view.group.visible=false;
    const g=new THREE.CylinderGeometry(1,1,1,6,24,true); g.translate(0,.5,0);
    h.lm=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:share({uA:{value:V()},uB:{value:V()},uSlack:{value:0},uTaut:{value:0}}),vertexShader:COMMON+/* glsl */`uniform vec3 uA,uB; uniform float uSlack; varying float vT; varying vec4 vF; varying float vR;
      void main(){ float t=position.y; vec3 d=uB-uA; float L=length(d); d/=L; vec3 s=normalize(cross(d,abs(d.y)>.95?vec3(1.,0.,0.):vec3(0.,1.,0.))),u=cross(s,d); vec3 c=mix(uA,uB,t); float e=sin(t*3.1416); c.y-=e*uSlack*L*.10; c+=(s*sin(t*28.-uTime*50.)+u*cos(t*23.-uTime*46.))*e*uSlack*.35;
        float r=.0042+distance(c,cameraPosition)*.00075; vec3 n=s*position.x+u*position.z; vR=dot(n,normalize(cameraPosition-c)); vec4 w=vec4(c+n*r,1.); vT=t; vF=fogAt(w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader:/* glsl */`uniform float uTime,uTaut; varying float vT,vR; varying vec4 vF; void main(){ float p=.5+.5*sin(vT*60.-uTime*22.); vec3 c=mix(vec3(.96,.45,.16),vec3(1.,.90,.62),clamp(p*.5+vR*.35+uTaut*.35,0.,1.)); gl_FragColor=vec4(mix(c,vF.rgb,vF.a*.4),1.); }`})); h.lm.frustumCulled=false; h.lm.visible=false; h.lm.renderOrder=4; scene.add(h.lm);
    h.dot=new THREE.Mesh(new THREE.RingGeometry(.55,1,20),new THREE.ShaderMaterial({transparent:true,depthTest:false,uniforms:{uC:{value:1}},vertexShader:`varying vec2 p2; void main(){ p2=position.xy; vec4 c=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*max(.03,-c.z*.0095); gl_Position=projectionMatrix*c; }`,fragmentShader:`uniform float uC; void main(){ gl_FragColor=vec4(mix(vec3(1.,.95,.85),vec3(1.,.62,.22),uC),.9); }`})); h.dot.renderOrder=60; h.dot.visible=false; h.dot.frustumCulled=false; scene.add(h.dot); return h; }

  teleport(p,yaw){ // feet to p, eyes toward yaw (0 = +Z)
    const e=new THREE.Euler().setFromQuaternion(this.camera.quaternion,'YXZ'); this.rig.rotation.y=this.desktop?0:yaw+Math.PI-e.y; if(this.desktop)this.desktop.yaw=yaw+Math.PI;
    this.head.copy(this.camera.position).applyAxisAngle(UP,this.rig.rotation.y); this.rig.position.set(p.x-this.head.x,p.y,p.z-this.head.z); this.vel.set(0,0,0); this.drop(0);this.drop(1); this.grounded=true; this.headW.copy(this.head).add(this.rig.position); this.look.set(Math.sin(yaw),0,Math.cos(yaw)); this.inCloud=false; }
  drop(i){ const h=this.hands[i]; if(h.line){h.line=null;h.lm.visible=false} h.grab=null; }

  fire(h){ const a=this.world.aim(h.muzzleW,h.dir,TUNE.range); if(!a){ this.fx.sound('release',h.muzzleW,.4,1.5); h.miss=.18; h.missDir=h.dir.clone(); return; }
    h.line={p:a.point.clone(),ref:a.ref||null,off:a.ref?.off||null,L:a.dist,fly:0,flyT:Math.min(.16,a.dist/700),on:false}; this.fx.sound('shoot',h.muzzleW,.7,.95+Math.random()*.1); this.fx.pulse(h,.35,30); }
  release(h){ const l=h.line; h.line=null; h.lm.visible=false; if(l?.on){ const s=this.vel.length(); if(s>6){ this.vel.addScaledVector(this.vel.clone().normalize(),Math.min(3.2,s*.08)); this.vel.y+=clamp(this.vel.y*.12+1.6,0,3.4); } this.fx.sound('release',h.muzzleW,.35+Math.min(.4,s/80),.9+s/120); this.fx.pulse(h,.2,25);} }
  anchor(l){ if(l.ref){ l.p.copy(l.ref.pos); if(l.off)l.p.add((this._o??=V()).copy(l.off).applyQuaternion(l.ref.ray.mesh.quaternion)); } return l.p; }

  input(dt){ // edges → actions
    for(const h of this.hands){ if(!h.active)continue; const t=h.trig>(h.pt?.35:.55), s=h.sq>(h.ps?.35:.55);
      if(t&&!h.pt&&!this.ui){ if(h.grab)h.grab=null; this.fire(h);} if(!t&&h.pt&&h.line)this.release(h);
      if(t&&h.pt&&!this.ui&&!h.line&&!h.grab&&!h.ember){ h.again=(h.again||0)+dt; if(h.again>.14){ h.again=0; if(h.held!==false&&this.world.aim(h.muzzleW,h.dir,TUNE.range))this.fire(h); } } else h.again=0;   // keep the trigger down and the line goes as soon as it can bite
      if(s&&!h.ps&&!this.ui&&!h.line){ const n=h.simulated?null:this.world.near(h.pos,.26); if(n&&!this.nearFloorOnly(h)){ h.grab=n.point.clone(); h.gOff=h.pos.clone(); this.fx.sound('latch',h.pos,.3,1.6); this.fx.pulse(h,.6,30);} else if(this.canEmber!==false){ h.ember=.01; this.fx.sound('form',h.pos,.5); } }
      if(!s&&h.ps){ if(h.grab){ h.grab=null; const f=this.climbV; if(f){this.vel.copy(f).multiplyScalar(1.35).clampLength(0,11);} } if(h.ember){ this.throwEmber(h); h.ember=0; } }
      if(h.ember&&s)h.ember=Math.min(1,h.ember+dt*3.5); h.pt=t; h.ps=s; if(this.ui){h.ember=0} } }
  nearFloorOnly(h){ return this.grounded&&h.pos.y-this.rig.position.y<.35; }
  throwEmber(h){ const v=V(); let best=0; for(const q of h.hist)if(q.v.lengthSq()>best){best=q.v.lengthSq();v.copy(q.v)} const sp=Math.sqrt(best); if(sp<.9){ this.fx.fizzle(h.palmW); return; } this.fx.throwEmber(h.palmW,v.divideScalar(sp),sp,h); }
  jump(){ if(this.frozen)return; if(this.grounded||this.coyote>0||this.hands.some(h=>h.grab)){ for(const h of this.hands)h.grab=null; this.vel.y=Math.max(this.vel.y,0)+TUNE.jump; const f=this.flat(); this.vel.addScaledVector(f,2.2); this.grounded=false; this.coyote=0; this.rig.position.y+=.05; this.fx.sound('yank',this.headW,.35,1.3); }
    else if(this.gustReady){ this.gustReady=false; this.vel.y=Math.max(this.vel.y,-4)*.6; this.vel.addScaledVector(this.look,TUNE.gust); this.vel.y+=5; this.fx.sound('yank',this.headW,.8,.8); this.fx.burst(this.headW.clone().addScaledVector(this.look,-.4).add(V(0,-.9,0)),14,[1,.86,.62],3,.10); for(const h of this.hands)this.fx.pulse(h,.5,70);} }
  flat(){ return (this._fl??=V()).set(this.look.x,0,this.look.z).normalize(); }
  turn(a){ const c=this.headW.clone(); this.rig.position.sub(c).applyAxisAngle(UP,a).add(c); this.rig.rotation.y+=a; }

  update(dt){
    const W=this.world, rp=this.rig.position; this.head.copy(this.camera.position).applyAxisAngle(UP,this.rig.rotation.y); this.headW.copy(this.head).add(rp); this.camera.getWorldDirection(this.look); if(this.desktop)this.look.normalize();
    for(const h of this.hands){ h.muzzleW??=V(); h.palmW??=V(); if(!h.active){h.line=null;h.grab=null;continue} h.local.subVectors(h.pos,rp); const v=V().subVectors(h.local,h.prev).divideScalar(Math.max(dt,.004)); h.prev.copy(h.local); if(v.length()>14||h.fresh){v.set(0,0,0);h.fresh=false} h.hist.push({v}); if(h.hist.length>7)h.hist.shift(); h.vel.lerp(v,.5); }
    if(this.turned){for(const h of this.hands){h.vel.set(0,0,0);h.hist.length=0} this.turned=false}
    this.input(dt); if(this.frozen){ this.sync(dt); return; }
    const v0=this.vel.clone(); const N=clamp(Math.ceil(dt/.0075),1,8), d=dt/N, A=V(),T=V(),D=V(),C=V(),nrm=V(); const L=this.hands[0].stick; const f=this.flat(), side=V(-f.z,0,f.x); const wish=V().addScaledVector(f,-L.y).addScaledVector(side,L.x); const wl=Math.min(1,wish.length()); if(wl>.01)wish.normalize();
    let grabbing=this.hands.some(h=>h.grab), taut=0; const wasG=this.grounded; const impactV=this.vel.y;
    const carry=this.onRay?W.ray:null; if(carry){ rp.addScaledVector(carry.vel,dt); const c=T.copy(this.headW).sub(carry.pos); const a=carry.dyaw; const r=c.clone().applyAxisAngle(UP,a); rp.x+=r.x-c.x; rp.z+=r.z-c.z; }
    if(grabbing){ const m=V(); let n=0; for(const h of this.hands)if(h.grab){ m.add(T.copy(h.gOff).sub(h.pos)); n++; } m.divideScalar(n); m.clampLength(0,.5); rp.add(m); this.climbV=(this.climbV||V()).lerp(T.copy(m).divideScalar(dt),.35); this.vel.set(0,0,0); this.gustReady=true; this.grounded=false; this.push(nrm,true); }
    else for(let k=0;k<N;k++){
      A.set(0,-TUNE.gravity,0); let roped=false;
      for(const h of this.hands){ const l=h.line; if(!l)continue; const p=this.anchor(l); if(!l.on){ l.fly+=d; if(l.fly>=l.flyT){ l.on=true; l.L=h.muzzleW.distanceTo(p); this.gustReady=true; if(l.ref&&'dv'in l.ref)l.ref.dv-=5; this.fx.sound('latch',p,.9,.95+Math.random()*.1); this.fx.pulse(h,.7,45); this.fx.burst(p,8,[1,.72,.35],2.4,.12); this.onLatch?.(l,h); } continue; }
        const hx=T.copy(h.local).add(rp); D.subVectors(p,hx); const dist=D.length(); D.divideScalar(dist||1); roped=true;
        const reel=h.ps?1:0; if(reel){ l.L=Math.max(3,Math.min(l.L,dist)-TUNE.reel*d); A.addScaledVector(D,TUNE.reelPull+TUNE.gravity*Math.max(0,D.y)*.6); } else if(!this.grounded&&l.L>9)l.L=Math.max(9,l.L-TUNE.autoReel*d);
        l.L=Math.min(l.L,dist+.6);
        const pull=-h.vel.dot(D)-.45; if(pull>0){ this.vel.addScaledVector(D,Math.min(pull,5)*TUNE.yank*d); l.pull=(l.pull||0)+pull*d; if(l.pull>.16&&!l.yanked){ l.yanked=1; this.fx.sound('yank',h.pos,.8); this.fx.pulse(h,.9,90); this.onYank?.(); } } else {l.pull=Math.max(0,(l.pull||0)-d);if(l.pull===0)l.yanked=0}
        const rv=l.ref?.vel; if(rv)this.vel.sub(rv);
        if(dist>l.L){ const out=this.vel.dot(D); if(out<0){ const s0=this.vel.length(); this.vel.addScaledVector(D,-out); const s1=this.vel.length(); if(s1>.5)this.vel.multiplyScalar(clamp(1+(s0/s1-1)*.7,1,1.22)); taut=Math.max(taut,-out*4); if(this.grounded&&D.y>.1){this.grounded=false} } const e=Math.min(dist-l.L,.5); rp.addScaledVector(D,e*.3); this.vel.addScaledVector(D,Math.min(4,e*3)*d*6); l.taut=1; } else l.taut=Math.max(0,(l.taut||0)-d*5);
        if(rv)this.vel.add(rv);
      }
      if(roped&&!this.grounded){ const below=this.hands.some(h=>h.line?.on&&h.line.p.y>this.headW.y+3); if(below)A.addScaledVector(f,TUNE.swingPush); }
      if(!this.grounded&&wl>.05){ const along=this.vel.dot(wish); if(along<30)A.addScaledVector(wish,TUNE.steer*wl); }
      if(rp.y<11){ // the clouds throw you back
        A.y+=TUNE.gravity+clamp((11-rp.y)*9,12,95)+(this.vel.y<0?-this.vel.y*5:0); if(!this.inCloud){this.inCloud=true;this.onCloud?.()} } else if(this.inCloud){ if(this.vel.y<24&&rp.y<40)A.y+=TUNE.gravity+22; else if(rp.y>40||this.vel.y<=0)this.inCloud=false; }
      const rr=Math.hypot(rp.x,rp.z); if(rr>440){ A.x-=rp.x/rr*(rr-440)*.4; A.z-=rp.z/rr*(rr-440)*.4; } if(rp.y>330)A.y-=(rp.y-330)*.5;
      this.vel.addScaledVector(A,d); const s=this.vel.length(); if(!this.grounded)this.vel.multiplyScalar(1-(.010+.00055*s)*d); if(s>TUNE.maxSpeed)this.vel.multiplyScalar(TUNE.maxSpeed/s);
      if(this.grounded){ const hs=Math.hypot(this.vel.x,this.vel.z); const k2=1-Math.exp(-(hs>10?2.2:11)*d); const run=TUNE.run*wl; this.vel.x+=(wish.x*run-this.vel.x)*k2; this.vel.z+=(wish.z*run-this.vel.z)*k2; }
      const mv=T.copy(this.vel).multiplyScalar(d), ml=mv.length(); if(ml>.18){ C.copy(this.head).add(rp); C.y=rp.y+.9; const h=W.cast(C,D.copy(mv).divideScalar(ml),ml+.4); if(h)mv.multiplyScalar(clamp((h.distance-.38)/ml,0,1)); }
      rp.add(mv); this.push(nrm,false); if(this.onRay)this.grounded=true;
    }
    // the Old Ray's back is a place you can stand
    { const r=W.ray, q=T.copy(this.head).add(rp); q.y=rp.y; const lp=q.sub(r.pos).applyQuaternion(D4.copy(r.mesh.quaternion).invert()); const a=Math.abs(lp.x)/32; const top=3.1*Math.pow(1-Math.min(1,a),2.2)*Math.max(0,1-Math.pow(lp.z/12,2))+.1; const was=this.onRay; this.onRay=false;
      if(Math.abs(lp.x)<9&&lp.z>-9&&lp.z<9&&lp.y<top+.05&&lp.y>top-2.2&&(was||this.vel.y-r.vel.y<=.5)&&!this.hands.some(h=>h.line?.on&&h.ps)){ rp.y+=(top-lp.y); if(!was){this.vel.sub(r.vel);this.fx.sound('land',this.headW,.6);this.onRide?.()} this.vel.y=0; this.grounded=true; this.onRay=true; this.gustReady=true; } else if(was)this.vel.add(r.vel); }
    if(!this.grounded){this.airTime+=dt} else { if(!wasG){ const imp=-impactV; if(imp>4){ this.fx.sound('land',this.headW,clamp(imp/22,.2,1)); this.fx.pulse(null,clamp(imp/26,.15,.9),60); if(imp>13)this.fx.burst(V(this.headW.x,rp.y+.1,this.headW.z),16,[.9,.8,.66],4,.16); } } this.airTime=0; this.gustReady=true; const hs=Math.hypot(this.vel.x,this.vel.z); this.stepD+=hs*dt; if(this.stepD>1.9&&hs>1){this.stepD=0;this.fx.sound('step',this.headW,.35,.9+Math.random()*.25)} }
    this.coyote=this.grounded?.14:this.coyote-dt; this.speed=this.vel.length(); this.accel+=(v0.distanceTo(this.vel)/dt-this.accel)*.1; this.taut=taut;
    for(const h of this.hands)if(h.line?.on&&h.line.taut&&this.speed>16)this.fx.pulse(h,clamp((this.speed-14)/120,.04,.28),18,true);
    this.sync(dt);
  }
  push(n,soft){ const rp=this.rig.position,C=this._c??=V(),o=V(); this.grounded=false; C.copy(this.head).add(rp); const hx=C.x,hz=C.z;
    C.y=rp.y+.40; let y0=C.y; if(this.world.collide(C,.40,n)){ rp.x+=C.x-hx; rp.y+=C.y-y0; rp.z+=C.z-hz; this.hit(n,soft); }
    C.copy(this.head).add(rp); C.y=rp.y+Math.max(.8,this.head.y-.05); o.copy(C); if(this.world.collide(C,.27,n)){ rp.add(o.subVectors(C,o)); const g=this.grounded; this.hit(n,soft); this.grounded=g||this.grounded&&n.y>.6; } }
  hit(n,soft){ if(n.y>.58)this.grounded=true; if(soft)return; const v=this.vel.dot(n); if(v<0){ if(v<-9&&n.y<.58){ this.fx.pulse(null,.7,80); this.fx.sound('land',this.headW,.5,.8);} this.vel.addScaledVector(n,-v*(n.y<.4?1.12:1)); } }
  sync(dt){ // carry the hands with the body and draw lines and reticles
    const rp=this.rig.position; for(const h of this.hands){ const g=h.view.group; g.visible=h.active; if(!h.active){h.lm.visible=h.dot.visible=false;continue}
      if(h.simulated)h.pos.copy(h.local).add(rp); else h.pos.copy(h.local).add(rp); g.position.copy(h.grab&&h.gOff?h.gOff:h.pos); g.quaternion.copy(h.quat); g.updateMatrixWorld(); h.view.muzzle.getWorldPosition(h.muzzleW); h.view.palm.getWorldPosition(h.palmW);
      h.view.pose(this.ui?'point':h.line?'fist':h.grab?'grab':h.ember?'hold':h.pt?'fist':'relax',dt||.016); const l=h.line,u=h.lm.material.uniforms;
      if(l){ const p=this.anchor(l),k=l.on?1:clamp(l.fly/l.flyT,0.02,1); u.uA.value.copy(h.muzzleW); u.uB.value.copy(h.muzzleW).lerp(p,k); u.uSlack.value+=((l.on&&l.taut?0:l.on?.35:1)-u.uSlack.value)*Math.min(1,(dt||.016)*16); u.uTaut.value=l.taut||0; h.lm.visible=true; h.view.reel.rotation.x-=(l.on?(h.ps?26:(l.taut?3:0)):90)*(dt||0); h.dot.visible=false; }
      else { if(h.miss>0){h.miss-=dt;const k=1-Math.abs(h.miss/.18*2-1);u.uA.value.copy(h.muzzleW);u.uB.value.copy(h.muzzleW).addScaledVector(h.missDir,1+k*28);u.uSlack.value=1;h.lm.visible=true}else h.lm.visible=false;
        if(this.ui||h.ember||h.grab||this.noAim)h.dot.visible=false; else { h.scan=(h.scan||0)+1; if(h.scan%2===(h.side==='left'?0:1)||!h.aim)h.aim=this.world.aim(h.muzzleW,h.dir,TUNE.range); h.dot.visible=!!h.aim; if(h.aim){h.dot.position.lerp(h.aim.point,h.dot.position.distanceTo(h.aim.point)>6?1:.45);h.dot.material.uniforms.uC.value=h.aim.ref?1:0} } } } }
}
const D4=new THREE.Quaternion();
