/* ---------- loop ---------- */
let lowW=1,lowH=1,hdpr=1;
/* full device resolution, capped (2x desktop, 1.5x phones); the old "pixel size" setting now only lowers resolution on its chunkiest step, for slow devices */
const DYN={scale:1,acc:0,n:0,t:0,low:false};
function renderScale(){let pr=Math.min(MOBILE?1.5:2,window.devicePixelRatio||1)*DYN.scale;pr*=[0.72,0.85,1,1][gfxI()];return Math.max(0.5,pr);}
function resize(){const iw=innerWidth,ih=innerHeight,pr=renderScale();lowW=Math.max(1,Math.round(iw*pr));lowH=Math.max(1,Math.round(ih*pr));if(renderer){renderer.setSize(lowW,lowH,false);if(composer)composer.setSize(lowW,lowH,false);}hdpr=window.devicePixelRatio||1;hud.width=Math.floor(iw*hdpr);hud.height=Math.floor(ih*hdpr);}
function canFF(){
  if(G.net)return false;
  if(!hasHumans()||autopilot)return true;
  if(G.phase==='race')return !G.heroes.some(h=>h.human&&h.local&&!h.finished);
  if(G.phase==='adv')return !G.heroes.some(h=>h.human&&h.local);
  if(G.phase==='duel')return !(G.duel.a.human||G.duel.b.human);
  return false;
}
function update(dt){
  switch(G.phase){
    case 'race':updateRace(dt);break;
    case 'adv':updateAdv(dt);break;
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
  if(gameActive()&&!G.paused&&document.visibilityState==='visible'){DYN.acc+=dt;DYN.n++;DYN.t+=dt;
    if(DYN.t>1.5&&!GFX.lockAuto){const ms=DYN.acc/DYN.n*1000;DYN.acc=DYN.n=DYN.t=0;const old=DYN.scale;
      if(ms>21&&DYN.scale>0.5)DYN.scale=Math.max(0.5,DYN.scale-0.1);else if(ms<14&&DYN.scale<1)DYN.scale=Math.min(1,DYN.scale+0.05);
      DYN.low=DYN.scale<0.75;if(DYN.scale!==old)resize();gfxAutoStep(ms);}}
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
window.FC={solid(x,y){return x<0||y<0||x>=N||y>=N||grid[y*N+x]===1;},gfx(t,lock){if(t){SET.gfx=t;GFX_CAP=3;DYN.scale=1;}if(lock!==undefined)GFX.lockAuto=!!lock;gfxApply();return {tier:gfxTierName(),cap:GFX_CAP,buildMs:Math.round(GFX.buildMs),planMs:Math.round(GFX.planMs||0),texMs:Math.round(GFX.texMs),texReady:GFX.texReady,tm:GFX.tm,build3DMs:Math.round(GFX.build3DMs||0)};},get GFX(){return GFX;},breakdown(){const r={};scene.traverseVisible(o=>{if(!(o.isMesh||o.isPoints||o.isLine))return;const k=(o.isSkinnedMesh?'skinned':o.isInstancedMesh?'instanced':'mesh')+':'+(o.parent&&o.parent.name||o.name||'').slice(0,18);const g=o.geometry,t=(g.index?g.index.count:g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);r[k]=r[k]||[0,0];r[k][0]++;r[k][1]+=Math.round(t);});const tot={};for(const [k,v] of Object.entries(r)){const c=k.split(':')[0];tot[c]=tot[c]||[0,0];tot[c][0]+=v[0];tot[c][1]+=v[1];}return {tot,top:Object.entries(r).sort((a,b)=>b[1][1]-a[1][1]).slice(0,12)};},perf(){renderer.info.autoReset=false;renderer.info.reset();const t=performance.now();drawHUD(render3D(1/60));const r={ms:Math.round(performance.now()-t),calls:renderer.info.render.calls,tris:renderer.info.render.triangles,geos:renderer.info.memory.geometries,progs:renderer.info.programs.length};renderer.info.autoReset=true;return r;},G,startLocal,showMenu,hurt(i,d){hurtHero(G.heroes[i],d,0);},simulate(sec){const n=Math.round(sec/STEP);G.hitStop=0;for(let i=0;i<n;i++){update(STEP);pressed.clear();}},draw(){drawHUD(render3D(1/60));},set auto(v){autopilot=!!v;},get auto(){return autopilot;},bag(i){openBag(G.heroes[i||0]);},genLabyrinth,closeBag(){closeBag();},rollWeapon,gainWeapon,equipWeapon,weaponFromCode,cast(i,slot){return tryCast(G.heroes[i],slot);},drink(i,k){return drinkPotion(G.heroes[i],k);},
  online:{host(name,cls){return new Promise(res=>{const check=()=>{if(roomApi){showOnline();ov.querySelector('#nm').value=name;ov.querySelector(`.cls[data-c="${cls}"]`).click();ov.querySelector('#nm').value=name;ov.querySelector('#host').click();res(true);}else setTimeout(check,200);};check();});},
    code(){return G.net&&G.net.code;},start(){netStart(false);},
    join(name,cls,code){return new Promise(res=>{const check=()=>{if(roomApi){showOnline();ov.querySelector(`.cls[data-c="${cls}"]`).click();ov.querySelector('#nm').value=name;ov.querySelector('#code').value=code;ov.querySelector('#join').click();res(true);}else setTimeout(check,200);};check();});}}};
