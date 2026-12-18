/* ---------- Backpack: equipped weapon, spare weapons, potions, skills and every artifact collected ---------- */
(()=>{const st=document.createElement('style');st.textContent=`
#bag{position:fixed;inset:0;z-index:8;display:none;align-items:center;justify-content:center;background:rgba(4,6,10,.55);font:500 14px Inter,system-ui,sans-serif;color:#e9edf4}
#bag.on{display:flex}
#bag .bp{width:min(980px,96vw);max-height:92vh;overflow:auto;background:linear-gradient(#10131c,#07080d);border:1px solid rgba(214,178,110,.55);border-radius:10px;box-shadow:0 20px 60px rgba(0,0,0,.6);padding:16px 18px}
#bag h2{margin:0;font:600 26px "Cormorant Garamond",Georgia,serif;color:#f3dca6;letter-spacing:.02em}
#bag .sub{color:#8d97aa;font-size:12px;margin:2px 0 10px}
#bag .grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:12px}
#bag .box{border:1px solid #242c3b;border-radius:8px;padding:10px 12px;background:rgba(14,17,26,.8)}
#bag .box h3{margin:0 0 8px;font:700 12px Inter,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:#aab4c3}
#bag .wpn{border:1px solid #2a3142;border-radius:7px;padding:8px 10px;margin-bottom:7px;background:#0b0e15;position:relative}
#bag .wpn.sel{box-shadow:0 0 0 2px #ffd166}
#bag .wpn .nm{font-weight:800;font-size:15px}
#bag .wpn .ty{color:#8d97aa;font-size:11px;margin:1px 0 4px}
#bag .wpn .st{font-size:12px;color:#c9d1de}
#bag .wpn .af{font-size:12px;color:#7fb8ff;margin-top:2px}
#bag .wpn .uq{font-size:12px;color:#ff8c1a;margin-top:2px}
#bag .wpn .btns{position:absolute;right:8px;top:8px;display:flex;gap:6px}
#bag button{font:700 12px Inter,sans-serif;border-radius:6px;border:1px solid #3a4458;background:#182030;color:#e9edf4;padding:5px 10px;cursor:pointer;touch-action:manipulation}
#bag button.go{background:#2d6a4f;border-color:#52b788}
#bag button.x{background:#3a1216;border-color:#7a2a33}
#bag .up{color:#80ed99;font-weight:800;font-size:11px;margin-left:6px}
#bag .down{color:#ff8a93;font-weight:800;font-size:11px;margin-left:6px}
#bag .arts{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
#bag .art2{border:1px solid #2a3142;border-radius:6px;padding:5px 7px;background:#0b0e15;font-size:11px;color:#aab4c3}
#bag .art2 b{display:block;font-size:12px}
#bag .pots{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#bag .pot{display:flex;align-items:center;gap:6px;border:1px solid #2a3142;border-radius:7px;padding:6px 10px;background:#0b0e15}
#bag .dot2{width:14px;height:14px;border-radius:50%;display:inline-block}
#bag .sk{font-size:12px;color:#c9d1de;margin:3px 0}
#bag .sk b{color:#ffd166}
#bag .foot{display:flex;justify-content:space-between;align-items:center;margin-top:10px;color:#8d97aa;font-size:12px}
#bag .tabs{display:flex;gap:6px;margin-bottom:8px}
@media (max-width:720px){#bag .grid{grid-template-columns:1fr}}
`;document.head.appendChild(st);})();
const bagEl=document.createElement('div');bagEl.id='bag';document.body.appendChild(bagEl);
const BAG={h:null,sel:-1,sig:'',at:0};
const bagOpen=()=>bagEl.classList.contains('on');
function toggleBag(h){if(bagOpen()){closeBag();return;}openBag(h);}
function openBag(h){
  if(!h||!h.local||!h.human||!gameActive())return;
  BAG.h=h;BAG.sel=h.bag.length?0:-1;BAG.sig='';BAG.at=performance.now();
  if(document.pointerLockElement)try{bagUnlock=true;document.exitPointerLock();}catch(e){}
  if(!G.net)G.paused=true;keys.clear();mouseDown=false;
  bagEl.classList.add('on');renderBag(true);sfx('ui',0.7);
}
let bagUnlock=false;
function closeBag(){if(!bagOpen())return;bagEl.classList.remove('on');BAG.h=null;if(!G.net&&ov.style.display!=='flex')G.paused=false;keys.clear();sfx('ui',0.5);}
const statLine=w=>`${Math.round(w.dmg*100)}% damage · ${Math.round(w.rate*100)}% speed · ${Math.round(w.range*100)}% reach`;
function wCard(h,w,i,equipped){
  const ok=canWield(h,w),pw=weaponPower(h,w),cur=weaponPower(h,h.weapon),cmp=equipped?'':(pw>cur*1.02?`<span class="up">▲ ${Math.round((pw/cur-1)*100)}%</span>`:pw<cur*0.98?`<span class="down">▼ ${Math.round((1-pw/cur)*100)}%</span>`:'');
  return `<div class="wpn${!equipped&&i===BAG.sel?' sel':''}" data-i="${i}" style="border-color:${WRARITY[w.rarity].c}55">
    <div class="nm" style="color:${WRARITY[w.rarity].c}">${esc(w.name)}${cmp}</div>
    <div class="ty">${WRARITY[w.rarity].n} ${esc(WBASES[w.base].n.toLowerCase())} · item level ${w.ilvl}${ok?'':' · <span style="color:#ff8a93">not for a '+CLASSES[h.cls].name.toLowerCase()+'</span>'}</div>
    <div class="st">${statLine(w)}</div>
    ${w.aff.map(a=>`<div class="af">${esc(a.txt)}</div>`).join('')}${w.uniq?`<div class="uq">${esc(w.desc)}</div>`:''}
    ${equipped?'':`<div class="btns">${ok?`<button class="go" data-eq="${i}">Equip</button>`:''}<button class="x" data-sv="${i}">Salvage ${salvageGold(w)}g</button></div>`}</div>`;
}
const salvageGold=w=>3+w.rarity*6+Math.floor(w.ilvl/2);
function renderBag(force){
  const h=BAG.h;if(!h)return;
  const sig=JSON.stringify([h.weapon.code,h.bag.map(w=>w.code),BAG.sel,h.potions,h.manaPots,h.artifacts.length,h.gold,Math.round(h.hp),Math.round(h.mana),h.level]);
  if(!force&&sig===BAG.sig)return;BAG.sig=sig;
  const sks=SKILLS[h.cls]||[],K=h.ctrl==='p2'?SET.keys.p2:SET.keys.p1,found=(h.found||[]).map(weaponFromCode).filter(Boolean);
  bagEl.innerHTML=`<div class="bp"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
    <div><h2 style="color:${h.color}">${esc(h.name)}'s backpack</h2><div class="sub">${CLASSES[h.cls].name} · level ${h.level} · ${Math.ceil(h.hp)}/${Math.round(h.maxHpNow)} HP · ${Math.round(h.mana)}/${Math.round(h.maxMana)} mana · <span style="color:#ffe08a">${h.gold} gold</span>${G.net?' · the game keeps running':' · paused'}</div></div>
    <button id="bagClose">Close</button></div>
    <div class="grid">
      <div>
        <div class="box"><h3>Equipped</h3>${wCard(h,h.weapon,-1,true)}</div>
        <div class="box" style="margin-top:10px"><h3>Spare weapons ${h.bag.length}/${BAG_MAX}</h3>${h.bag.length?h.bag.map((w,i)=>wCard(h,w,i,false)).join(''):'<div class="sub">Weapons you pick up and do not equip land here. Look for light beams on the floor: the colour is the rarity.</div>'}</div>
      </div>
      <div>
        <div class="box"><h3>Potion belt</h3><div class="pots">
          <div class="pot"><span class="dot2" style="background:#ff4d6d"></span><b>${h.potions}</b>/${POT_MAX} health<button data-pot="hp"${h.potions&&h.hp<h.maxHpNow?'':' disabled'}>Drink (${esc(keyLabel(K.pot1))})</button></div>
          <div class="pot"><span class="dot2" style="background:#3a86ff"></span><b>${h.manaPots}</b>/${POT_MAX} mana<button data-pot="mp"${h.manaPots&&h.mana<h.maxMana?'':' disabled'}>Drink (${esc(keyLabel(K.pot2))})</button></div></div>
          <div class="sub" style="margin:6px 0 0">Health potions heal 45%, mana potions restore 60%. ${SET.autoPot?'Auto-drink is on (Settings).':'Auto-drink can be turned on in Settings.'}</div></div>
        <div class="box" style="margin-top:10px"><h3>Skills</h3>${sks.map((sk,i)=>`<div class="sk"><b>${esc(keyLabel(i?K.sk2:K.sk1))} · ${esc(sk.n)}</b> (${sk.cost} mana, ${sk.cd}s): ${esc(sk.d)}</div>`).join('')}</div>
        <div class="box" style="margin-top:10px"><h3>Artifacts collected (${h.artifacts.length})</h3>${h.artifacts.length?`<div class="arts">${h.artifacts.map(a=>`<div class="art2" style="border-color:${RARITY[a.rarity].c}66"><b style="color:${RARITY[a.rarity].c}">${esc(a.name)}</b>${esc(a.desc)}</div>`).join('')}</div>`:'<div class="sub">Chests, champions and bosses drop artifacts. Their effects stack.</div>'}</div>
        ${found.length?`<div class="box" style="margin-top:10px"><h3>Weapons found this run</h3><div class="sub" style="margin:0">${found.slice(-16).map(w=>`<span style="color:${WRARITY[w.rarity].c}">${esc(w.name)}</span>`).join(' · ')}</div></div>`:''}
      </div></div>
    <div class="foot"><span>${TOUCH?'Tap Equip to swap weapons.':`${esc(keyLabel(K.bag))} or Esc closes · ↑ ↓ choose a spare · Enter equips · X salvages`}</span></div></div>`;
  bagEl.querySelector('#bagClose').onclick=closeBag;
  bagEl.querySelectorAll('[data-eq]').forEach(b=>b.onclick=()=>{const w=h.bag[+b.dataset.eq];if(w){equipWeapon(h,w);BAG.sel=Math.min(BAG.sel,h.bag.length-1);renderBag(true);}});
  bagEl.querySelectorAll('[data-sv]').forEach(b=>b.onclick=()=>bagSalvage(h,+b.dataset.sv));
  bagEl.querySelectorAll('[data-pot]').forEach(b=>b.onclick=()=>{drinkPotion(h,b.dataset.pot);renderBag(true);});
  bagEl.querySelectorAll('.wpn[data-i]').forEach(d=>{if(+d.dataset.i>=0)d.onmouseenter=()=>{BAG.sel=+d.dataset.i;};});
}
function bagSalvage(h,i){const w=h.bag[i];if(!w)return;h.bag.splice(i,1);const g=salvageGold(w);h.gold+=g;h.weaponEvt=(h.weaponEvt||0)+1;sfx('coin',0.8);addText(h.x,h.y-14,'+'+g+' gold','#ffd166',1);BAG.sel=Math.min(BAG.sel,h.bag.length-1);renderBag(true);}
bagEl.addEventListener('click',e=>{if(e.target===bagEl&&performance.now()-BAG.at>500)closeBag();});
addEventListener('keydown',e=>{
  if(!bagOpen())return;const h=BAG.h,K=h&&h.ctrl==='p2'?SET.keys.p2:SET.keys.p1;
  if(e.code==='Escape'||e.code===K.bag||e.code===K.bag2||e.code==='Tab'){e.preventDefault();e.stopImmediatePropagation();closeBag();return;}
  if(!h){return;}
  if(e.code==='ArrowDown'||e.code==='KeyS'){BAG.sel=Math.min(h.bag.length-1,BAG.sel+1);renderBag(true);}
  else if(e.code==='ArrowUp'||e.code==='KeyW'){BAG.sel=Math.max(0,BAG.sel-1);renderBag(true);}
  else if((e.code==='Enter'||e.code==='Space')&&h.bag[BAG.sel]){equipWeapon(h,h.bag[BAG.sel]);BAG.sel=Math.min(BAG.sel,h.bag.length-1);renderBag(true);}
  else if((e.code==='KeyX'||e.code==='Delete')&&h.bag[BAG.sel])bagSalvage(h,BAG.sel);
  else if(e.code===K.pot1){drinkPotion(h,'hp');renderBag(true);}else if(e.code===K.pot2){drinkPotion(h,'mp');renderBag(true);}
  e.preventDefault();e.stopImmediatePropagation();
},{capture:true});
/* keep the panel fresh while it is open (online the game runs on); close it when the hero's game ends */
(function bagTick(){requestAnimationFrame(bagTick);if(!bagOpen())return;const h=BAG.h;if(!h||!gameActive()||!G.heroes.includes(h)){closeBag();return;}renderBag(false);})();
