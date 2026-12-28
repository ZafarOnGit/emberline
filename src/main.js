// Starts everything, reads the headset and controllers, and runs the frame loop.
import * as THREE from 'three';
import { World, fetchBytes } from './world.js';
import { U } from './shaders.js';
import { Player } from './player.js';
import { FX } from './fx.js';
import { UI } from './ui.js';
import { Sound } from './audio.js';
import { Game } from './game.js';
import { LAYOUT } from './layout.js';
const $=id=>document.getElementById(id), V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const base='assets/';

const renderer=new THREE.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'}); renderer.setPixelRatio(Math.min(devicePixelRatio,1.75)); renderer.xr.enabled=true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.outputColorSpace=THREE.LinearSRGBColorSpace; renderer.setClearColor(0x1a2438);
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(78,1,.08,4200); camera.position.set(0,1.65,0);
const fit=()=>{ if(renderer.xr.isPresenting)return; const w=innerWidth,h=innerHeight; renderer.setSize(w,h,false); camera.aspect=w/h; camera.fov=w<h?92:78; camera.updateProjectionMatrix(); }; addEventListener('resize',fit); fit();
const sound=new Sound(); let world,player,fx,ui,game,mode='wait',vrOK=false;

async function boot(){
  const total=LAYOUT.chunks.reduce((m,c)=>Math.max(m,c.J+c.jc*(c.big?4:2)),0); let snd=0; const bar=(k,s)=>{$('bar').style.transform=`scaleX(${k})`;if(s)$('msg').textContent=s};
  const tl=new THREE.TextureLoader(), tex=async n=>{const t=await tl.loadAsync(base+n);t.colorSpace=THREE.NoColorSpace;t.anisotropy=4;return t};
  const fonts=Promise.all([new FontFace('Fondamento',`url(${base}fondamento.woff2)`),new FontFace('Alegreya Sans',`url(${base}alegreya-500.woff2)`,{weight:'500'}),new FontFace('Alegreya Sans',`url(${base}alegreya-800.woff2)`,{weight:'800'})].map(f=>f.load().then(x=>document.fonts.add(x)).catch(()=>{})));
  const [buf,b,l]=await Promise.all([fetchBytes(base+'world.bin',n=>bar(.8*Math.min(1,n/total),'Loading the ring')),tex('brush.jpg'),tex('leaves.png'),sound.load(base,()=>{snd++}),fonts]);
  b.wrapS=b.wrapT=THREE.RepeatWrapping; U.uBrush.value=b; U.uLeaves.value=l; bar(.88,'Raising the pillars'); await new Promise(r=>setTimeout(r,30));
  world=new World(scene); world.buildTerrain(buf); bar(.95); await new Promise(r=>setTimeout(r)); world.buildSky(); world.buildKites(); world.buildRay(); world.buildMoving();
  fx=new FX(scene,camera); player=new Player(scene,camera,world,fx); ui=new UI(scene); fx.sound=(n,p,v,r,ref)=>sound.play(n,p,v,r,ref); fx.pulse=pulse;
  game=new Game({scene,world,player,fx,ui,sound}); game.onSettings=applyXR; game.onClose=()=>{ if(mode==='desk')lock(); };
  world.update(0,0,V(300,70,0)); game.mode='title'; mode='show'; bar(1,'');
  try{ vrOK=!!navigator.xr&&await navigator.xr.isSessionSupported('immersive-vr'); }catch{ vrOK=false }
  if(vrOK&&navigator.xr.requestSession){ $('vr').hidden=false; $('desk').classList.add('second'); } else { $('vr').hidden=true; $('novr').hidden=false; if(/OculusBrowser|Quest/i.test(navigator.userAgent))$('novr').textContent='This page is not allowed to start VR. Open the game from its own web address, not inside another page.'; }
  $('load').hidden=true; $('go').hidden=false; window.emberline={game,player,world,fx,ui,sound,renderer,scene,camera,step};
}
boot().catch(e=>{ console.error(e); $('msg').textContent='The world did not load. Check your connection and reload the page.'; });

// ---------- haptics ----------
const lastP=[0,0]; function pulse(h,a,ms,soft){ if(!h){player.hands.forEach(q=>pulse(q,a,ms,soft));return} const i=h.side==='left'?0:1,n=performance.now(); if(soft&&n-lastP[i]<ms*1.5)return; lastP[i]=n; const g=h.source?.gamepad; const k=g?.hapticActuators?.[0]; try{k?.pulse?.(Math.min(1,a),ms)}catch{} }

// ---------- headset ----------
let session=null, baseRef=null, turnHeld=false, slow=0, frames=0;
async function enterVR(){ $('err').textContent=''; const audio=sound.start();
  try{ renderer.xr.setFramebufferScaleFactor(game.set.quality); session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']}); await renderer.xr.setSession(session); }
  catch(e){ console.warn(e); session=null; $('err').textContent=e.name==='SecurityError'||e.name==='NotAllowedError'?'The browser did not allow VR on this page. If the game is inside another page, open it in its own tab.':'VR did not start. Take the headset off standby and try again.'; return; }
  mode='xr'; document.body.classList.add('playing'); player.desktop=null; player.hands.forEach(h=>{h.simulated=false;h.active=false}); baseRef=renderer.xr.getReferenceSpace(); renderer.xr.setFoveation(.8); applyXR(); session.addEventListener('end',()=>{ session=null; mode='show'; document.body.classList.remove('playing'); ui.close(); player.ui=false; player.frozen=true; game.mode='title'; game.reset&&game.gloams.clear(); fit(); }); session.addEventListener('visibilitychange',()=>{ if(session?.visibilityState!=='visible'&&game.mode!=='title'&&!ui.def)game.openMenu(); }); firstPose=true; await audio; }
function applyXR(){ if(!session)return; try{ const f=session.supportedFrameRates; if(f&&session.updateTargetFrameRate){const hz=[...f].filter(x=>x<=game.set.hz+.5).pop();if(hz)session.updateTargetFrameRate(hz).catch(()=>{})} }catch{} if(baseRef)renderer.xr.setReferenceSpace(game.set.seated?baseRef.getOffsetReferenceSpace(new XRRigidTransform({x:0,y:-.45,z:0})):baseRef); }
let firstPose=false; const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),P=V();
function readXR(frame,dt){ const ref=renderer.xr.getReferenceSpace(); const vp=frame.getViewerPose(ref); if(!vp)return false; const o=vp.transform; camera.position.copy(o.position); camera.quaternion.copy(o.orientation); camera.updateMatrixWorld();
  if(firstPose){ firstPose=false; game.fx.fade.value=1; game.toTitle(); }
  const rq=player.rig.quaternion; for(const h of player.hands)h.seen=false;
  for(const s of session.inputSources){ const h=player.hands.find(q=>q.side===s.handedness); if(!h||h.seen||!s.gamepad&&!s.hand)continue; const ray=frame.getPose(s.targetRaySpace,ref),grip=s.gripSpace&&frame.getPose(s.gripSpace,ref)||ray; if(!ray)continue; h.seen=true; h.source=s; if(!h.active)h.fresh=true;
    h.pos.copy(P.copy(grip.transform.position)).applyQuaternion(rq).add(player.rig.position); Q.copy(ray.transform.orientation); h.quat.copy(rq).multiply(Q); h.dir.set(0,0,-1).applyQuaternion(h.quat); const g=s.gamepad,b=g?.buttons||[]; h.trig=b[0]?.value||0; h.sq=b[1]?.value||0; const ax=g?.axes||[]; const dz=x=>Math.abs(x)<.15?0:x; h.stick.x=dz(ax[2]??0); h.stick.y=dz(ax[3]??0); const A=!!b[4]?.pressed,B=!!b[5]?.pressed; if(A&&!h.bA&&!player.ui)player.jump(); if(B&&!h.bB)game.toggleMenu(); h.bA=A;h.bB=B; }
  for(const h of player.hands){ h.active=h.seen; if(!h.seen){h.trig=h.sq=0;h.stick.x=h.stick.y=0} }
  const x=player.hands[1].stick.x; player.turning=0; if(!player.ui){ if(game.set.smooth){ if(x){ player.turn(-x*2.1*dt); player.turned=true; player.turning=.5*Math.abs(x); } } else if(Math.abs(x)>.6&&!turnHeld){ turnHeld=true; player.turn(-Math.sign(x)*Math.PI/4); player.turned=true; } if(Math.abs(x)<.35)turnHeld=false; } return true; }

// ---------- mouse and keyboard ----------
const keys={},btn=[0,0,0]; function startDesk(){ sound.start(); mode='desk'; document.body.classList.add('playing'); player.desktop={yaw:0,pitch:0,cursor:null}; camera.position.set(0,1.65,0); player.hands.forEach(h=>{h.active=true;h.simulated=true}); game.toTitle(); }
const lock=()=>{ if(mode==='desk'&&!document.pointerLockElement){ try{ $('view').requestPointerLock()?.catch?.(()=>{}) }catch{} } };
addEventListener('mousemove',e=>{ if(mode!=='desk')return; const d=player.desktop; if(ui.def){ const n=V(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2,.5).unproject(camera); d.cursor=n.sub(player.headW).normalize(); return } d.yaw-=e.movementX*.0023; d.pitch=THREE.MathUtils.clamp(d.pitch-e.movementY*.0023,-1.45,1.45); });
$('view').addEventListener('mousedown',e=>{ if(mode!=='desk')return; btn[e.button]=1; if(!ui.def)lock(); }); addEventListener('mouseup',e=>{btn[e.button]=0}); addEventListener('contextmenu',e=>{ if(mode==='desk')e.preventDefault() }); addEventListener('blur',()=>{btn.fill(0);for(const k in keys)keys[k]=false});
document.addEventListener('pointerlockchange',()=>{ if(!document.pointerLockElement&&mode==='desk'&&!ui.def&&game.mode!=='title')game.openMenu(); });
addEventListener('keydown',e=>{ if(mode!=='desk'||e.repeat)return; keys[e.code]=true; if(e.code==='Space'){e.preventDefault();player.jump()} if(e.code==='KeyE'&&!player.ui&&!player.frozen){fx.sound('form',null,.3);game.throwEmber(player.headW.clone().addScaledVector(player.look,.6).add(V(0,-.2,0)),player.look.clone(),7)} if(e.code==='KeyM'||e.code==='KeyP'){document.exitPointerLock?.();if(!document.pointerLockElement||ui.def)game.toggleMenu()} }); addEventListener('keyup',e=>{keys[e.code]=false});
function readDesk(){ const d=player.desktop; camera.quaternion.setFromEuler(new THREE.Euler(d.pitch,d.yaw,0,'YXZ')); camera.updateMatrixWorld(); if(ui.def)document.exitPointerLock?.(); const [l,r]=player.hands; l.stick.x=(keys.KeyD?1:0)-(keys.KeyA?1:0); l.stick.y=(keys.KeyS?1:0)-(keys.KeyW?1:0); const head=V().copy(camera.position).add(player.rig.position),look=V(0,0,-1).applyQuaternion(camera.quaternion),tgt=head.clone().addScaledVector(look,45);
  player.hands.forEach((h,i)=>{ const s=i?1:-1; h.pos.set(s*.30,-.27,-.52).applyQuaternion(camera.quaternion).add(head); h.dir.subVectors(tgt,h.pos).normalize(); const m=new THREE.Matrix4().lookAt(h.pos,h.line?h.line.p:tgt,V(0,1,0)); h.quat.setFromRotationMatrix(m); h.trig=btn[i?2:0]; h.sq=keys.ShiftLeft||keys.ShiftRight?1:0; if(!h.line)h.sq=0; h.vel.set(0,0,0); h.hist.length=0; }); }

// ---------- frame ----------
let last=0,T=0; function frame(now,xf){ const dt=Math.min(.05,Math.max(0,(now-last)/1000)); last=now; if(mode==='wait')return; step(dt,xf); renderer.render(scene,camera); if(session)watch(dt); }
function step(dt,xf){ T+=dt;
  if(mode==='show'){ const a=T*.018+5.98; camera.position.set(Math.cos(a)*220,108+Math.sin(T*.13)*4,Math.sin(a)*220); player.rig.position.set(0,0,0); player.rig.rotation.set(0,0,0); const b=a+.95; camera.lookAt(Math.cos(b)*236,112,Math.sin(b)*236); camera.updateMatrixWorld(); player.hands.forEach(h=>{h.active=false;h.view.group.visible=h.lm.visible=h.dot.visible=false}); fx.fade.value=0; game.sky=game.skyT=.12; for(let i=0;i<6;i++)game.litT[i]=1; const k=ui.def; ui.def=null; game.update(dt,T); ui.def=k; ui.cap.mesh.visible=false; player.speed=0; world.update(T,dt,camera.position); fx.update(dt,T,player,0); sound.air(0,false,dt); return; }
  if(mode==='xr'){ if(!xf||!readXR(xf,dt))return; } else if(mode==='desk')readDesk();
  world.update(T,dt,player.headW); player.update(dt); game.update(dt,T); ui.update(dt,player); fx.update(dt,T,player,[0,.55,1][game.set.hood]*(mode==='xr'?1:0)); player.rig.updateMatrixWorld(); sound.listener(player.headW,player.look); sound.air(player.frozen?0:player.speed,!!ui.def&&game.mode!=='title',dt); if(mode==='desk')deskHud(); }
function watch(dt){ frames++; if(frames<200)return; slow+=((dt>1/62?1:0)-slow)*.01; if(slow>.5&&game.set.quality>.8){ slow=0; frames=0; game.set.quality=.8; game.save(); renderer.xr.setFoveation(1); } }   // if the headset struggles: stronger foveation now, a smaller frame next time
function deskHud(){ const h=game.hud||['','']; $('hud').textContent=game.mode==='title'||ui.def?'':`${h[0]} ${h[1]}${game.mode==='story'?`   flame ${Math.ceil(game.flame)} / 5`:''}`; $('cross').hidden=!!ui.def; }
renderer.setAnimationLoop(frame); $('vr').onclick=enterVR; $('desk').onclick=startDesk;
