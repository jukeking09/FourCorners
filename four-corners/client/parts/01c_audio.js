/* ---------- sound: everything is synthesized, no audio files ---------- */
const AU={ctx:null,master:null,sfx:null,music:null,noise:null,last:{},track:'',drones:[],step:0,next:0};
function audioInit(){
  if(AU.ctx)return;
  try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;AU.ctx=new C();}catch(e){return;}
  const c=AU.ctx,comp=c.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.connect(c.destination);
  AU.master=c.createGain();AU.master.connect(comp);
  AU.sfx=c.createGain();AU.sfx.connect(AU.master);AU.music=c.createGain();AU.music.connect(AU.master);
  const b=c.createBuffer(1,c.sampleRate,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;AU.noise=b;
  applyVolumes();setInterval(musicTick,60);
  const t=AU.track;AU.track='';if(t)setMusic(t);
}
function applyVolumes(){if(!AU.ctx)return;AU.master.gain.value=SET.vol;AU.sfx.gain.value=SET.sfx;AU.music.gain.value=SET.music*0.7;}
function audioWake(){audioInit();if(AU.ctx&&AU.ctx.state==='suspended')AU.ctx.resume().catch(()=>{});}
addEventListener('pointerdown',audioWake,true);addEventListener('keydown',audioWake,true);
function tone(o){
  const c=AU.ctx,t=c.currentTime+(o.delay||0),osc=c.createOscillator(),g=c.createGain();
  osc.type=o.type||'square';osc.frequency.setValueAtTime(o.f0,t);if(o.f1)osc.frequency.exponentialRampToValueAtTime(Math.max(20,o.f1),t+o.dur);
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(0.0002,o.vol),t+(o.attack||0.005));g.gain.exponentialRampToValueAtTime(0.0001,t+o.dur);
  let n=osc;if(o.filter){const f=c.createBiquadFilter();f.type=o.filter;f.frequency.value=o.ff||1200;f.Q.value=o.q||1;osc.connect(f);n=f;}
  n.connect(g);g.connect(o.dest||AU.sfx);osc.start(t);osc.stop(t+o.dur+0.05);
}
function hiss(o){
  const c=AU.ctx,t=c.currentTime+(o.delay||0),src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
  src.buffer=AU.noise;f.type=o.filter||'bandpass';f.frequency.setValueAtTime(o.f0||1000,t);if(o.f1)f.frequency.exponentialRampToValueAtTime(o.f1,t+o.dur);f.Q.value=o.q||1;
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(0.0002,o.vol),t+(o.attack||0.004));g.gain.exponentialRampToValueAtTime(0.0001,t+o.dur);
  src.connect(f);f.connect(g);g.connect(o.dest||AU.sfx);src.start(t,Math.random()*0.5);src.stop(t+o.dur+0.05);
}
const arp=(notes,base,step,o)=>notes.forEach((n,i)=>tone(Object.assign({},o,{f0:base*Math.pow(2,n/12),delay:(o.delay||0)+i*step})));
const SFX={
  swing:v=>hiss({dur:0.15,vol:0.4*v,f0:2600,f1:450,q:1.3}),
  arrow:v=>{hiss({dur:0.06,vol:0.25*v,filter:'highpass',f0:3000});tone({type:'triangle',f0:1500,f1:850,dur:0.09,vol:0.08*v});},
  orb:v=>{tone({type:'sine',f0:300,f1:950,dur:0.2,vol:0.16*v});tone({type:'triangle',f0:600,f1:1400,dur:0.15,vol:0.06*v,delay:0.03});},
  bolt:v=>{tone({type:'sawtooth',f0:520,f1:180,dur:0.12,vol:0.05*v,filter:'lowpass',ff:1400});hiss({dur:0.06,vol:0.1*v,filter:'bandpass',f0:900});},
  dagger:v=>{hiss({dur:0.045,vol:0.24*v,filter:'highpass',f0:4200});tone({type:'square',f0:1900,f1:1200,dur:0.045,vol:0.03*v,filter:'lowpass',ff:3000});},
  hit:v=>{tone({type:'square',f0:210+Math.random()*90,f1:105,dur:0.07,vol:0.12*v,filter:'lowpass',ff:1800});hiss({dur:0.05,vol:0.12*v,f0:1800,q:0.8});},
  crit:v=>{tone({type:'square',f0:900,f1:430,dur:0.1,vol:0.1*v,filter:'lowpass',ff:3000});hiss({dur:0.08,vol:0.2*v,filter:'highpass',f0:2500});},
  kill:v=>{tone({type:'square',f0:420,f1:70,dur:0.2,vol:0.14*v,filter:'lowpass',ff:1500});hiss({dur:0.16,vol:0.2*v,filter:'lowpass',f0:1500,f1:200});},
  hurt:v=>{tone({type:'sawtooth',f0:190,f1:70,dur:0.22,vol:0.2*v,filter:'lowpass',ff:900});hiss({dur:0.1,vol:0.15*v,filter:'lowpass',f0:900});},
  dash:v=>hiss({dur:0.2,vol:0.24*v,f0:500,f1:2600,q:0.7}),
  blink:v=>{tone({type:'sine',f0:500,f1:1900,dur:0.16,vol:0.13*v});tone({type:'sine',f0:760,f1:2700,dur:0.12,vol:0.06*v,delay:0.04});},
  door:v=>{tone({type:'sine',f0:95,f1:42,dur:0.4,vol:0.38*v});hiss({dur:0.28,vol:0.26*v,f0:1300,q:7});hiss({dur:0.12,vol:0.2*v,filter:'lowpass',f0:400});},
  open:v=>{hiss({dur:0.35,vol:0.18*v,f0:450,f1:1900,q:3});tone({type:'sine',f0:70,f1:115,dur:0.28,vol:0.16*v});},
  key:v=>arp([0,4,7,12],1047,0.07,{type:'triangle',dur:0.2,vol:0.12*v}),
  chest:v=>{tone({type:'sine',f0:150,f1:90,dur:0.15,vol:0.22*v});arp([0,7,12,16,19],784,0.06,{type:'triangle',dur:0.22,vol:0.09*v,delay:0});},
  gate:v=>{tone({type:'sine',f0:110,dur:1.5,vol:0.32*v});tone({type:'sine',f0:165,dur:1.2,vol:0.15*v});tone({type:'triangle',f0:220,dur:1,vol:0.08*v,delay:0.05});},
  roar:v=>{tone({type:'sawtooth',f0:95,f1:52,dur:1,vol:0.26*v,filter:'lowpass',ff:520});hiss({dur:0.9,vol:0.26*v,filter:'lowpass',f0:850,f1:180});tone({type:'square',f0:62,f1:40,dur:0.95,vol:0.09*v,filter:'lowpass',ff:300});},
  charge:v=>tone({type:'sawtooth',f0:120,f1:380,dur:0.55,vol:0.08*v,filter:'lowpass',ff:900}),
  bossShot:v=>{tone({type:'square',f0:210,f1:80,dur:0.16,vol:0.13*v,filter:'lowpass',ff:800});hiss({dur:0.13,vol:0.13*v,filter:'lowpass',f0:650});},
  pew:v=>tone({type:'square',f0:720,f1:320,dur:0.09,vol:0.05*v,filter:'lowpass',ff:2000}),
  heal:v=>arp([0,4,7],523,0.06,{type:'sine',dur:0.22,vol:0.1*v}),
  medal:v=>arp([0,4,7,12,7,12],523,0.09,{type:'square',dur:0.17,vol:0.07*v,filter:'lowpass',ff:2500}),
  death:v=>tone({type:'sawtooth',f0:320,f1:40,dur:0.75,vol:0.2*v,filter:'lowpass',ff:1200}),
  phoenix:v=>arp([0,7,12,19],330,0.07,{type:'sawtooth',dur:0.3,vol:0.07*v,filter:'lowpass',ff:2500}),
  beep:v=>tone({type:'sine',f0:660,dur:0.13,vol:0.16*v}),
  go:v=>{tone({type:'sine',f0:990,dur:0.32,vol:0.18*v});tone({type:'triangle',f0:1320,dur:0.26,vol:0.08*v});},
  ui:v=>tone({type:'triangle',f0:880,f1:660,dur:0.06,vol:0.08*v}),
  boom:v=>{hiss({dur:0.3,vol:0.3*v,filter:'lowpass',f0:1300,f1:150});tone({type:'sine',f0:125,f1:48,dur:0.26,vol:0.2*v});},
  pick:v=>arp([0,5,9],659,0.05,{type:'triangle',dur:0.15,vol:0.1*v}),
  heavy:v=>{tone({type:'sine',f0:150,f1:45,dur:0.16,vol:0.32*v});hiss({dur:0.09,vol:0.26*v,filter:'lowpass',f0:2200,f1:300});tone({type:'square',f0:330,f1:110,dur:0.06,vol:0.06*v,filter:'lowpass',ff:1200});},
  bones:v=>{for(let i=0;i<3;i++)tone({type:'square',f0:900+i*260,f1:500,dur:0.04,vol:0.05*v,delay:i*0.045,filter:'bandpass',ff:1800,q:3});},
  levelup:v=>{arp([0,4,7,12,16],523,0.06,{type:'triangle',dur:0.25,vol:0.11*v});tone({type:'sine',f0:262,f1:523,dur:0.35,vol:0.08*v});},
  coin:v=>{tone({type:'square',f0:1320,dur:0.05,vol:0.05*v,filter:'lowpass',ff:4000});tone({type:'square',f0:1760,dur:0.09,vol:0.05*v,delay:0.05,filter:'lowpass',ff:4000});},
  block:v=>{tone({type:'square',f0:1400,f1:900,dur:0.06,vol:0.07*v,filter:'bandpass',ff:2200,q:4});hiss({dur:0.05,vol:0.12*v,filter:'highpass',f0:3500});},
  slam:v=>{tone({type:'sine',f0:80,f1:30,dur:0.45,vol:0.4*v});hiss({dur:0.35,vol:0.3*v,filter:'lowpass',f0:900,f1:120});},
};
const SFX_GAP={coin:0.05,block:0.08,levelup:0.3,hit:0.035,pew:0.07,swing:0.03,arrow:0.03,dagger:0.035,bolt:0.04,orb:0.04,kill:0.04,bossShot:0.08,crit:0.05,boom:0.05,hurt:0.08,door:0.1,open:0.1,heavy:0.06,bones:0.08,slam:0.15};
function sfx(name,v){if(v===undefined)v=1;if(!AU.ctx||AU.ctx.state!=='running'||v<=0.01||!SFX[name])return;const now=AU.ctx.currentTime,gap=SFX_GAP[name]||0.02;if(AU.last[name]&&now-AU.last[name]<gap)return;AU.last[name]=now;try{SFX[name](v);}catch(e){}}
function audAt(x,y){let best=1e9,any=false;for(const h of G.heroes)if(h.human&&h.local){any=true;const d=Math.hypot(h.x-x,h.y-y);if(d<best)best=d;}if(!any)return 0.35;return best<70?1:Math.max(0,1-(best-70)/330);}
function audFor(h){
  if(!h)return 0;
  if(G.phase==='adv'){if(h.human&&h.local)return 1;return audAt(h.x,h.y);}let any=false;for(const x of G.heroes)if(x.human&&x.local){any=true;break;}
  if(!any)return 0.35;if(h.human&&h.local)return 1;
  if(G.duel&&(h===G.duel.a||h===G.duel.b))return 0.7;return 0;
}
const audAll=()=>G.heroes.some(x=>x.human&&x.local)?1:0.4;
const NOTE=m=>440*Math.pow(2,(m-69)/12);
const TRACKS={
  menu:{bpm:64,root:50,scale:[0,3,5,7,10],lead:[0,2,4,3,2,1,0,-1,0,2,4,5,4,3,2,-1],drone:[38,45],drums:0,bass:0},
  f1:{bpm:80,root:50,scale:[0,2,3,5,7,8,10],lead:[0,-1,4,-1,2,3,4,-1,7,-1,6,4,3,-1,2,-1],drone:[38,45],drums:1,bass:1},
  f2:{bpm:72,root:52,scale:[0,1,3,5,7,8,10],lead:[0,1,0,-1,3,-1,4,3,1,-1,0,-1,5,-1,4,-1],drone:[40,47],drums:1,bass:1},
  f3:{bpm:96,root:45,scale:[0,2,3,5,7,8,11],lead:[0,2,3,4,6,4,3,2,0,-1,4,-1,7,6,4,-1],drone:[33,40],drums:2,bass:1},
  duel:{bpm:128,root:45,scale:[0,3,5,6,7,10],lead:[0,-1,0,3,-1,0,5,4,0,-1,0,3,-1,6,5,3],drone:[33],drums:3,bass:1},
  champ:{bpm:100,root:48,scale:[0,2,4,5,7,9,11],lead:[0,2,4,7,4,7,9,7,11,9,7,4,7,-1,7,-1],drone:[36,43],drums:2,bass:1},
};
function setMusic(name){
  if(AU.track===name)return;AU.track=name;
  const c=AU.ctx;if(!c)return;
  for(const d of AU.drones){try{d.g.gain.setTargetAtTime(0.0001,c.currentTime,0.4);d.o.stop(c.currentTime+2);}catch(e){}}
  AU.drones=[];
  const tr=TRACKS[name];if(!tr)return;
  for(const m of tr.drone)for(const det of [-4,4]){const o=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();o.type='sawtooth';o.frequency.value=NOTE(m);o.detune.value=det;f.type='lowpass';f.frequency.value=280;g.gain.value=0.0001;g.gain.setTargetAtTime(0.022,c.currentTime,0.8);o.connect(f);f.connect(g);g.connect(AU.music);o.start();AU.drones.push({o,g});}
  AU.step=0;AU.next=c.currentTime+0.15;
}
function musicTick(){
  const c=AU.ctx;if(!c||c.state!=='running'||!AU.track)return;
  const tr=TRACKS[AU.track];if(!tr)return;
  const sp=60/tr.bpm/2;
  if(AU.next<c.currentTime)AU.next=c.currentTime+0.05;
  while(AU.next<c.currentTime+0.3){
    const st=AU.step,t=AU.next-c.currentTime,deg=tr.lead[st%tr.lead.length],sc=tr.scale;
    if(deg>-1){const m=tr.root+12+sc[deg%sc.length]+12*Math.floor(deg/sc.length);tone({type:'triangle',f0:NOTE(m),dur:sp*0.9,vol:0.045,delay:t,dest:AU.music,filter:'lowpass',ff:2200});}
    if(tr.bass&&st%4===0){const m=tr.root-12+(st%16===8?sc[Math.min(3,sc.length-1)]:0);tone({type:'square',f0:NOTE(m),dur:sp*1.8,vol:0.04,delay:t,dest:AU.music,filter:'lowpass',ff:520});}
    if(tr.drums){
      if(st%8===0||(tr.drums>=3&&st%4===2))tone({type:'sine',f0:140,f1:45,dur:0.18,vol:0.2,delay:t,dest:AU.music});
      if(tr.drums>=2&&st%8===4)hiss({dur:0.12,vol:0.1,f0:1800,delay:t,dest:AU.music});
      if(st%2===1)hiss({dur:0.03,vol:0.035,filter:'highpass',f0:7000,delay:t,dest:AU.music});
    }
    AU.step++;AU.next+=sp;
  }
}
function musicFor(){
  const p=G.phase;
  if(p==='menu'||!G.heroes.length)return 'menu';
  if(p==='race'||p==='results'||p==='shop'||p==='draft'||p==='pact'||p==='adv')return 'f'+(G.adv?((Math.max(1,G.floor)-1)%3+1):clamp(G.floor,1,3));
  if(p==='advOver')return 'menu';
  if(p==='outro'||p==='champion')return 'champ';
  return 'duel';
}
