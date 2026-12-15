/* ---------- loop ---------- */
let lowW=1,lowH=1,hdpr=1;
function resize(){const iw=innerWidth,ih=innerHeight,PXS=SET.pixel;lowW=Math.max(1,Math.ceil(iw/PXS));lowH=Math.max(1,Math.ceil(ih/PXS));if(renderer){renderer.setSize(lowW,lowH,false);if(composer)composer.setSize(lowW,lowH,false);}hdpr=window.devicePixelRatio||1;hud.width=Math.floor(iw*hdpr);hud.height=Math.floor(ih*hdpr);}
function canFF(){
  if(G.net)return false;
  if(!hasHumans()||autopilot)return true;
  if(G.phase==='race')return !G.heroes.some(h=>h.human&&h.local&&!h.finished);
  if(G.phase==='duel')return !(G.duel.a.human||G.duel.b.human);
  return false;
}
function update(dt){
  switch(G.phase){
    case 'race':updateRace(dt);break;
    case 'duel':updateDuel(dt);break;
    case 'draft':updateDraftBots(dt);updateTexts(dt);break;
    case 'pact':updatePactBot(dt);updateTexts(dt);break;
    case 'outro':G.outro.t+=dt;updateTexts(dt);if(G.outro.t>=G.outro.dur)showChampion();break;
    default:updateTexts(dt);
  }
  netTick(dt);
  setMusic(musicFor());
  if(G.autoT>0){G.autoT-=dt;if(G.autoT<=0&&G.autoFn){const f=G.autoFn;G.autoFn=null;f();}}
}
let last=performance.now(),acc=0,errShown=false;
function frame(now){
  const dt=Math.min(0.1,(now-last)/1000);last=now;
  pollPads();
  if(G.paused){acc=0;if(G.net)netTick(dt);}
  else if(G.hitStop>0){G.hitStop-=dt;acc=0;}
  else{
    acc+=dt*(keys.has('Tab')&&canFF()?4:1);
    let n=0;
    while(acc>=STEP&&n<24){update(STEP);acc-=STEP;n++;pressed.clear();}
    if(n>=24)acc=0;
  }
  try{drawHUD(render3D(dt));}catch(err){if(!errShown){errShown=true;console.error(err);}}
  requestAnimationFrame(frame);
}
async function boot(){
  try{init3D();}catch(err){ov.style.display='flex';ov.innerHTML='<div class="card"><h2>WebGL isn’t available</h2><p class="sub">This game draws in 3D with WebGL, which this browser has turned off. Try another browser, or turn on hardware acceleration.</p></div>';return;}
  resize();addEventListener('resize',resize);
  ov.addEventListener('click',e=>{if(e.target.closest('button'))sfx('ui',0.8);});
  const msg=document.getElementById('loadmsg');
  try{await loadAssets(f=>{if(msg)msg.textContent='Loading models… '+Math.round(f*100)+'%';});}catch(err){console.warn('Models failed to load, using the simple ones',err);}
  G.layout=genQuadrant(12345,1);G.seed=12345;fillGrid(G.layout);G.floor=1;renderMap('race');build3D('race');G.floor=0;
  showMenu();
  requestAnimationFrame(frame);
}
boot();

/* test hook: lets a headless check drive the game without waiting */
window.FC={G,startLocal,showMenu,simulate(sec){const n=Math.round(sec/STEP);G.hitStop=0;for(let i=0;i<n;i++){update(STEP);pressed.clear();}},draw(){drawHUD(render3D(1/60));},set auto(v){autopilot=!!v;},get auto(){return autopilot;},
  online:{host(name,cls){return new Promise(res=>{const check=()=>{if(roomApi){showOnline();ov.querySelector('#nm').value=name;ov.querySelector(`.cls[data-c="${cls}"]`).click();ov.querySelector('#nm').value=name;ov.querySelector('#host').click();res(true);}else setTimeout(check,200);};check();});},
    code(){return G.net&&G.net.code;},start(){netStart(false);},
    join(name,cls,code){return new Promise(res=>{const check=()=>{if(roomApi){showOnline();ov.querySelector(`.cls[data-c="${cls}"]`).click();ov.querySelector('#nm').value=name;ov.querySelector('#code').value=code;ov.querySelector('#join').click();res(true);}else setTimeout(check,200);};check();});}}};
