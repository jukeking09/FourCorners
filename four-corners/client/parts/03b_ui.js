/* ---------- pause and settings ---------- */
let remapTarget=null,settingsBack=null;
const gameActive=()=>G.phase==='race'||G.phase==='duel'||G.phase==='adv';
function openPause(){
  if(!gameActive())return;
  if(document.pointerLockElement)try{document.exitPointerLock();}catch(e){}
  G.paused=!G.net;keys.clear();mouseDown=false;
  openOv(`<div class="card" style="width:min(460px,100%)"><h2>${G.net?'Menu':'Paused'}</h2>
    <p class="sub">${G.net?'Online games keep running while this is open.':'The game is frozen until you resume.'}</p>
    <div style="display:grid;gap:10px"><button class="btn go" id="res">Resume</button><button class="btn" id="set">Settings</button><button class="btn red" id="quit">${G.net?'Leave the game':'Quit to the main menu'}</button></div>
    <p class="hint" style="margin:12px 0 0">Esc or Enter to resume</p></div>`,k=>{if(k==='Escape'||k==='Enter')resume();});
  bind('#res',resume);bind('#set',()=>showSettings(openPause));bind('#quit',()=>{G.paused=false;showMenu();});
}
function resume(){G.paused=false;closeOv();}
const pct=v=>Math.round(v*100)+'%';
function showSettings(back){
  settingsBack=back;
  const oldCard=ov.querySelector('.card'),scroll=oldCard&&ov.dataset.screen==='settings'?oldCard.scrollTop:0;
  const range=(id,label,min,max,step,val,fmt)=>`<div class="setrow"><label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}o">${fmt(val)}</output></div>`;
  const tog=(k,label)=>`<div class="setrow"><span>${label}</span><button class="btn${SET[k]?' go':''}" data-tog="${k}" aria-pressed="${SET[k]}">${SET[k]?'On':'Off'}</button><span></span></div>`;
  const mouse=SET.p1Scheme==='mouse';
  const keyRow=([a,l])=>`<tr><td>${l}${a==='left'||a==='right'?`<span class="hint" style="margin-left:6px">${mouse?'P1 strafes, P2 turns':'turn'}</span>`:a==='sl'||a==='sr'?`<span class="hint" style="margin-left:6px">${mouse?'P1 turns, P2 strafes':'strafe'}</span>`:''}</td>
    <td><button class="btn key${remapTarget&&remapTarget.p==='p1'&&remapTarget.a===a?' on':''}" data-p="p1" data-a="${a}">${remapTarget&&remapTarget.p==='p1'&&remapTarget.a===a?'Press a key…':esc(kl('p1',a))}</button></td>
    <td><button class="btn key${remapTarget&&remapTarget.p==='p2'&&remapTarget.a===a?' on':''}" data-p="p2" data-a="${a}">${remapTarget&&remapTarget.p==='p2'&&remapTarget.a===a?'Press a key…':esc(kl('p2',a))}</button></td></tr>`;
  openOv(`<div class="card"><h2>Settings</h2><p class="sub">Saved in this browser.</p>
    <div class="cols" style="margin-top:0">
      <div class="box"><h3>Sound</h3>${range('vol','Master',0,1,0.05,SET.vol,pct)}${range('music','Music',0,1,0.05,SET.music,pct)}${range('sfx','Effects',0,1,0.05,SET.sfx,pct)}</div>
      <div class="box"><h3>Display</h3>
        <div class="setrow"><span>Graphics quality</span><div class="seg">${GFX_TIERS.map(v=>`<button class="btn${SET.gfx===v?' on':''}" data-gfx="${v}">${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}</div><span></span></div>
        <p class="hint" style="margin:2px 0 8px;display:block">${{low:'Fastest: baked lighting, flowing water, light particles. Best for phones.',medium:'Glow, colour grading, mist, torch lights, edge wear and translucency.',high:'Adds soft shadows, parallax stone, raymarched light shafts and ambient occlusion.',ultra:'Adds Poisson-disc soft shadows, water reflections, deeper parallax and more detail.'}[SET.gfx]}${GFX_CAP<GFX_TIERS.indexOf(SET.gfx)?' Lowered to '+GFX_TIERS[gfxI()]+' for this session because frames were slow.':''}</p>
        ${range('cam','Camera distance',0.8,1.5,0.05,SET.camDist,pct)}${tog('skipCine','Skip cutscenes')}${tog('dmgNums','Damage numbers')}${tog('shake','Screen shake')}${tog('autoPot','Auto-drink health potions')}${tog('autoEquip','Auto-equip better weapons')}</div>
    </div>
    <div class="box"><h3>Controls</h3>
      <div class="setrow"><span>Player 1 style</span><div class="seg"><button class="btn${mouse?' on':''}" data-sch="mouse">Mouse and keyboard</button><button class="btn${!mouse?' on':''}" data-sch="keys">Keyboard only</button></div><span></span></div>
      ${range('sens','Mouse sensitivity',0.3,2.5,0.05,SET.sens,v=>(+v).toFixed(2)+'×')}
      <p class="hint" style="margin:8px 0;display:block">${mouse?'Click the game to lock the mouse. Moving it turns you and tilts the camera; left button attacks, right button dashes. Esc frees the mouse and pauses.':'Left and Right turn; Alt left and Alt right strafe. You can still drag the mouse to look.'} To change a key, click it, then press the new key (Esc cancels).</p>
      <div class="scroll"><table class="tbl"><thead><tr><th>Action</th><th>Player 1</th><th>Player 2</th></tr></thead><tbody>${ACTIONS.map(keyRow).join('')}</tbody></table></div>
      <button class="btn" id="resetk">Reset keys</button></div>
    <div class="row" style="margin-top:14px"><button class="btn go" id="done">Done</button><span class="hint">or press Esc</span></div></div>`,k=>{if(k==='Escape'&&!remapTarget)back();});
  ov.dataset.screen='settings';
  const card=ov.querySelector('.card');if(card)card.scrollTop=scroll;
  const fmts={vol:pct,music:pct,sfx:pct,cam:pct,sens:v=>(+v).toFixed(2)+'×'},keysOf={vol:'vol',music:'music',sfx:'sfx',cam:'camDist',sens:'sens'};
  for(const id in keysOf){const el=ov.querySelector('#'+id);el.oninput=()=>{SET[keysOf[id]]=+el.value;ov.querySelector('#'+id+'o').textContent=fmts[id](+el.value);applyVolumes();saveSettings();};}
  ov.querySelectorAll('[data-gfx]').forEach(b=>b.onclick=()=>{SET.gfx=b.dataset.gfx;GFX_CAP=3;DYN.scale=1;saveSettings();gfxApply();showSettings(back);});
  ov.querySelectorAll('[data-sch]').forEach(b=>b.onclick=()=>{SET.p1Scheme=b.dataset.sch;saveSettings();showSettings(back);});
  ov.querySelectorAll('[data-tog]').forEach(b=>b.onclick=()=>{SET[b.dataset.tog]=!SET[b.dataset.tog];saveSettings();showSettings(back);});
  ov.querySelectorAll('.key').forEach(b=>b.onclick=()=>{remapTarget={p:b.dataset.p,a:b.dataset.a};showSettings(back);});
  bind('#resetk',()=>{SET.keys={p1:{...DEFAULT_KEYS.p1},p2:{...DEFAULT_KEYS.p2}};remapTarget=null;saveSettings();showSettings(back);});
  bind('#done',()=>{remapTarget=null;back();});
}
function finishRemap(code){
  const t=remapTarget;remapTarget=null;
  if(code&&code!=='Escape'){
    for(const p of ['p1','p2'])for(const a in SET.keys[p])if(SET.keys[p][a]===code&&!(p===t.p&&a===t.a))SET.keys[p][a]=SET.keys[t.p][t.a];
    SET.keys[t.p][t.a]=code;saveSettings();
  }
  showSettings(settingsBack||showMenu);
}
