// Five layers of one piece of music play in lockstep; how you move decides which ones you hear.
import { fetchBytes } from './world.js';
const LAYERS=['air','harp','drums','song','threat'], LOOP=41.73913832, PAD=.25;
const FX=['shoot','latch','release','yank','form','throw','hit','gloamdie','gloamshoot','hurt','ignite','lantern','mote','gate','step','land','tick','pick','ray','wind','fire'];
export class Sound{
  constructor(){ this.raw={}; this.buf={}; this.layer={}; this.ready=false; this.music=.8; this.effects=1; }
  async load(base,tick){ await Promise.all([...LAYERS.map(n=>'m_'+n),...FX.map(n=>'s_'+n)].map(async n=>{ try{this.raw[n]=await fetchBytes(base+n+'.mp3')}catch(e){console.warn('sound missing',n)} tick?.(); })); }
  async start(){ if(this.ctx){this.ctx.resume();return}
    const c=this.ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'}); c.resume();
    const comp=c.createDynamicsCompressor(); comp.threshold.value=-10; comp.ratio.value=4; comp.attack.value=.004; comp.release.value=.18; comp.connect(c.destination);
    this.mus=c.createGain(); this.tone=c.createBiquadFilter(); this.tone.type='lowpass'; this.tone.frequency.value=16000; this.mus.connect(this.tone).connect(comp); this.sfx=c.createGain(); this.sfx.connect(comp); this.levels();
    await Promise.all(Object.entries(this.raw).map(async([k,b])=>{try{this.buf[k]=await c.decodeAudioData(b.slice(0))}catch(e){console.warn('cannot decode',k)}})); this.raw={};
    const t=c.currentTime+.08; for(const n of LAYERS){ const b=this.buf['m_'+n]; if(!b)continue; const s=c.createBufferSource(),g=c.createGain(); s.buffer=b; s.loop=true; s.loopStart=PAD; s.loopEnd=PAD+LOOP; g.gain.value=0; s.connect(g).connect(this.mus); s.start(t,PAD); this.layer[n]=g; }
    const loop=(n,node)=>{const s=c.createBufferSource(),g=c.createGain();s.buffer=this.buf[n];s.loop=true;s.loopStart=PAD;s.loopEnd=s.buffer.duration-PAD;g.gain.value=0;s.connect(node||g);if(node)node.connect(g);g.connect(this.sfx);s.start();return g};
    if(this.buf.s_wind){ this.wf=c.createBiquadFilter(); this.wf.type='bandpass'; this.wf.Q.value=.6; this.wf.frequency.value=300; this.wind=loop('s_wind',this.wf); this.wh=c.createBiquadFilter(); this.wh.type='highpass'; this.wh.frequency.value=1400; this.windHi=loop('s_wind',this.wh); }
    if(this.buf.s_fire){ this.firePan=this.panner(6); const g=c.createGain(); const s=c.createBufferSource(); s.buffer=this.buf.s_fire; s.loop=true; s.loopStart=PAD; s.loopEnd=s.buffer.duration-PAD; g.gain.value=0; s.connect(g).connect(this.firePan).connect(this.sfx); s.start(); this.fire=g; }
    this.ready=true; }
  levels(){ if(this.mus){this.mus.gain.value=this.music*.80; this.sfx.gain.value=this.effects*.9} }
  panner(ref=4){ const p=this.ctx.createPanner(); p.panningModel='HRTF'; p.distanceModel='inverse'; p.refDistance=ref; p.rolloffFactor=1; p.maxDistance=400; return p; }
  put(p,v){ if(p.positionX){const t=this.ctx.currentTime;p.positionX.setTargetAtTime(v.x,t,.01);p.positionY.setTargetAtTime(v.y,t,.01);p.positionZ.setTargetAtTime(v.z,t,.01)}else p.setPosition(v.x,v.y,v.z) }
  listener(pos,f){ if(!this.ready)return; const l=this.ctx.listener; if(l.positionX){l.positionX.value=pos.x;l.positionY.value=pos.y;l.positionZ.value=pos.z;l.forwardX.value=f.x;l.forwardY.value=f.y;l.forwardZ.value=f.z}else{l.setPosition(pos.x,pos.y,pos.z);l.setOrientation(f.x,f.y,f.z,0,1,0)} this.lp=pos; }
  play(n,pos,vol=1,rate=1,ref=5){ const b=this.buf['s_'+n]; if(!this.ready||!b)return; const c=this.ctx,s=c.createBufferSource(),g=c.createGain(); s.buffer=b; s.playbackRate.value=rate; g.gain.value=vol; s.connect(g);
    if(pos&&this.lp&&pos.distanceTo(this.lp)>.9){ const p=this.panner(ref); p.positionX?(p.positionX.value=pos.x,p.positionY.value=pos.y,p.positionZ.value=pos.z):p.setPosition(pos.x,pos.y,pos.z); g.connect(p).connect(this.sfx); } else g.connect(this.sfx); s.start(); }
  // m: target gain of each layer. slow: seconds to get there
  mix(m,slow=1.2){ if(!this.ready)return; const t=this.ctx.currentTime; for(const n of LAYERS)this.layer[n]?.gain.setTargetAtTime(m[n]||0,t,(m[n]||0)>this.layer[n].gain.value?slow*.5:slow); }
  air(speed,muffle,dt){ if(!this.ready)return; const t=this.ctx.currentTime,k=Math.min(1,speed/48); this.wind?.gain.setTargetAtTime(.05+k*k*1.5,t,.12); this.wf?.frequency.setTargetAtTime(240+k*1300,t,.12); this.windHi?.gain.setTargetAtTime(Math.max(0,k-.35)*.8,t,.12); this.tone.frequency.setTargetAtTime(muffle?700:16000,t,.15); }
}
