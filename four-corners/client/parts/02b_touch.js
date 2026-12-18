/* ---------- touch controls (phones and tablets) ---------- */
let TOUCH=(()=>{try{return matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&matchMedia('(hover:none)').matches);}catch(e){return false;}})();
function uiScale(){return TOUCH?clamp(Math.min(innerWidth,innerHeight)/600,0.6,1):1;}
const TS={sk:{},stick:null,look:null,atkId:null,atk:false,dashAt:0,f:0,s:0,turn:0,pitch:0,ff:null,on:false};
(()=>{
  const st=document.createElement('style');
  st.textContent=`#ov{z-index:10}
#touch{position:fixed;inset:0;z-index:5;display:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
#touch.on{display:block}
#tStickZone{position:absolute;left:0;top:18%;bottom:0;width:45%}
#tLook{position:absolute;left:45%;right:0;top:18%;bottom:0}
#tBase{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(233,237,244,.35);background:rgba(10,14,22,.28);display:none;pointer-events:none}
#tKnob{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(233,237,244,.55);box-shadow:0 2px 10px rgba(0,0,0,.4)}
#tGhost{position:absolute;left:calc(16px + env(safe-area-inset-left));bottom:calc(24px + env(safe-area-inset-bottom));width:110px;height:110px;border-radius:50%;border:2px dashed rgba(233,237,244,.22);pointer-events:none;display:flex;align-items:center;justify-content:center;color:rgba(233,237,244,.4);font:600 12px Inter,sans-serif;text-align:center}
#touch button{position:absolute;border-radius:50%;border:2px solid rgba(233,237,244,.5);color:#fff;font:800 13px "Pixelify Sans",Inter,sans-serif;letter-spacing:.04em;touch-action:none;padding:0}
#tAtk{right:calc(22px + env(safe-area-inset-right));bottom:calc(26px + env(safe-area-inset-bottom));width:96px;height:96px;background:rgba(230,57,70,.55)}
#tAtk.down{background:rgba(255,90,100,.85);transform:scale(.94)}
#tDash{right:calc(132px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));width:70px;height:70px;background:rgba(76,201,240,.5)}
#tDash.cd{opacity:.4}
#tSk1{right:calc(36px + env(safe-area-inset-right));bottom:calc(134px + env(safe-area-inset-bottom));width:62px;height:62px;background:rgba(180,120,40,.55);font-size:11px!important}
#tSk2{right:calc(108px + env(safe-area-inset-right));bottom:calc(102px + env(safe-area-inset-bottom));width:62px;height:62px;background:rgba(120,80,200,.55);font-size:11px!important}
#tPotH{right:calc(184px + env(safe-area-inset-right));bottom:calc(116px + env(safe-area-inset-bottom));width:46px;height:46px;background:rgba(200,40,70,.6)}
#tPotM{right:calc(238px + env(safe-area-inset-right));bottom:calc(92px + env(safe-area-inset-bottom));width:46px;height:46px;background:rgba(40,100,220,.6)}
#tBag{right:calc(118px + env(safe-area-inset-right));top:calc(54px + env(safe-area-inset-top));width:44px;height:44px;background:rgba(16,20,29,.7);font-size:18px!important}
#touch .cd{opacity:.4}
#touch.watch #tSk1,#touch.watch #tSk2,#touch.watch #tPotH,#touch.watch #tPotM,#touch.watch #tBag{display:none}
#tPause{right:calc(10px + env(safe-area-inset-right));top:calc(54px + env(safe-area-inset-top));width:44px;height:44px;background:rgba(16,20,29,.7);font-size:15px}
#tFF{right:calc(64px + env(safe-area-inset-right));top:calc(54px + env(safe-area-inset-top));width:44px;height:44px;background:rgba(16,20,29,.7);font-size:15px;display:none}
#touch.watch #tAtk,#touch.watch #tDash,#touch.watch #tGhost{display:none}
#touch.watch #tFF{display:block}
#tTip{position:absolute;left:50%;bottom:calc(128px + env(safe-area-inset-bottom));transform:translateX(-50%);background:rgba(16,20,29,.8);border:1px solid #242c3b;border-radius:10px;padding:6px 12px;font:600 13px Inter,sans-serif;color:#e9edf4;display:none;white-space:nowrap;pointer-events:none}
.mode,.cls,.art,.btn{touch-action:manipulation;-webkit-tap-highlight-color:transparent}`;
  document.head.appendChild(st);
})();
const tc=document.createElement('div');tc.id='touch';
tc.innerHTML=`<div id="tStickZone"></div><div id="tLook"></div><div id="tGhost">move</div><div id="tBase"><div id="tKnob"></div></div>
<button id="tDash" aria-label="Dash">DASH</button><button id="tAtk" aria-label="Attack (hold, slide to aim)">ATTACK</button>
<button id="tSk1" aria-label="Skill 1">SKILL</button><button id="tSk2" aria-label="Skill 2">SKILL</button><button id="tPotH" aria-label="Health potion">HP</button><button id="tPotM" aria-label="Mana potion">MP</button><button id="tBag" aria-label="Backpack">🎒</button>
<button id="tPause" aria-label="Pause">II</button><button id="tFF" aria-label="Hold to fast-forward">»</button><div id="tTip"></div>`;
document.body.appendChild(tc);
const $t=id=>tc.querySelector('#'+id),tBase=$t('tBase'),tKnob=$t('tKnob'),tAtk=$t('tAtk'),tDash=$t('tDash'),tTip=$t('tTip'),tGhost=$t('tGhost');
const STICK_R=55;
function capture(el,e){try{el.setPointerCapture(e.pointerId);}catch(_){}}
function skipIntro(){if(G.intro&&G.intro.t<G.intro.dur-0.5)G.intro.t=G.intro.dur-0.5;}
function lookMove(e,last){const k=SET.sens,dx=e.clientX-last.x,dy=e.clientY-last.y;TS.turn+=dx*0.0075*k;TS.pitch+=dy*0.0045*k;last.x=e.clientX;last.y=e.clientY;}
/* left half: floating joystick */
$t('tStickZone').addEventListener('pointerdown',e=>{
  if(TS.stick)return;e.preventDefault();capture(e.currentTarget,e);skipIntro();
  TS.stick={id:e.pointerId,ox:e.clientX,oy:e.clientY};TS.f=TS.s=0;
  tBase.style.left=e.clientX+'px';tBase.style.top=e.clientY+'px';tBase.style.display='block';tKnob.style.transform='';tGhost.style.display='none';
});
/* right half: drag to look */
$t('tLook').addEventListener('pointerdown',e=>{
  if(TS.look)return;e.preventDefault();capture(e.currentTarget,e);skipIntro();
  TS.look={id:e.pointerId,x:e.clientX,y:e.clientY};
});
/* attack: hold to fire, slide while holding to aim */
tAtk.addEventListener('pointerdown',e=>{e.preventDefault();capture(tAtk,e);skipIntro();TS.atk=true;TS.atkId={id:e.pointerId,x:e.clientX,y:e.clientY};tAtk.classList.add('down');});
tDash.addEventListener('pointerdown',e=>{e.preventDefault();skipIntro();TS.dashAt=performance.now();});
for(const [id,k] of [['tSk1','sk1'],['tSk2','sk2'],['tPotH','pot1'],['tPotM','pot2'],['tBag','bag']])$t(id).addEventListener('pointerdown',e=>{e.preventDefault();skipIntro();TS.sk[k]=performance.now();});
$t('tPause').addEventListener('click',e=>{e.preventDefault();if(gameActive()&&ov.style.display!=='flex')openPause();});
const tFF=$t('tFF');
tFF.addEventListener('pointerdown',e=>{e.preventDefault();capture(tFF,e);TS.ff=e.pointerId;keys.add('Tab');});
tc.addEventListener('pointermove',e=>{
  const S=TS.stick;
  if(S&&e.pointerId===S.id){
    let dx=e.clientX-S.ox,dy=e.clientY-S.oy;const d=Math.hypot(dx,dy);
    if(d>STICK_R){dx*=STICK_R/d;dy*=STICK_R/d;}
    tKnob.style.transform=`translate(${dx}px,${dy}px)`;
    const m=Math.min(1,d/STICK_R),dead=0.15,a=m<dead?0:(m-dead)/(1-dead),l=Math.hypot(dx,dy)||1;
    TS.f=-dy/l*a;TS.s=dx/l*a;
  }
  if(TS.look&&e.pointerId===TS.look.id)lookMove(e,TS.look);
  if(TS.atkId&&e.pointerId===TS.atkId.id)lookMove(e,TS.atkId);
});
function touchEnd(e){
  if(TS.stick&&e.pointerId===TS.stick.id){TS.stick=null;TS.f=TS.s=0;tBase.style.display='none';}
  if(TS.look&&e.pointerId===TS.look.id)TS.look=null;
  if(TS.atkId&&e.pointerId===TS.atkId.id){TS.atkId=null;TS.atk=false;tAtk.classList.remove('down');}
  if(TS.ff===e.pointerId){TS.ff=null;keys.delete('Tab');}
}
tc.addEventListener('pointerup',touchEnd);tc.addEventListener('pointercancel',touchEnd);tc.addEventListener('lostpointercapture',touchEnd);
tc.addEventListener('contextmenu',e=>e.preventDefault());
/* a real touch anywhere turns touch mode on (laptops with touch screens) */
addEventListener('touchstart',()=>{if(!TOUCH){TOUCH=true;if(G.screen==='menu'&&G.phase==='menu'&&typeof showMenu==='function')showMenu();}},{passive:true,capture:true});
function touchReset(){TS.sk={};TS.stick=TS.look=TS.atkId=null;TS.atk=false;TS.f=TS.s=TS.turn=TS.pitch=0;TS.dashAt=0;tBase.style.display='none';tAtk.classList.remove('down');if(TS.ff!==null){TS.ff=null;keys.delete('Tab');}}
/* read by humanInput for Player 1 */
function touchInput(h){
  if(!TS.on)return null;
  const dash=TS.dashAt&&performance.now()-TS.dashAt<250;if(dash)TS.dashAt=0;
  const o={f:TS.f,s:TS.s,stick:!!TS.stick,atk:TS.atk,dash,turn:TS.turn,pitch:TS.pitch};TS.turn=TS.pitch=0;
  for(const k of ['sk1','sk2','pot1','pot2','bag'])if(TS.sk[k]&&performance.now()-TS.sk[k]<250){o[k]=true;TS.sk[k]=0;}
  return o;
}
let tipT=0,tipShown=false,tPPos='';const tPause=$t('tPause');
function touchUI(){
  requestAnimationFrame(touchUI);
  const open=ov.style.display==='flex',act=typeof gameActive==='function'&&gameActive()&&!open&&!G.paused;
  const me=G.heroes.find(h=>h.human&&h.local&&h.ctrl==='p1');
  let playing=TOUCH&&act&&!!me;
  if(playing&&G.phase==='duel')playing=!!G.duel&&(G.duel.a===me||G.duel.b===me);
  if(playing&&G.phase==='race')playing=!me.finished;
  if(playing&&G.phase==='adv')playing=!me.dead;
  const show=TOUCH&&act;
  if(!playing&&TS.on)touchReset();
  TS.on=playing;
  tc.classList.toggle('on',show);
  tc.classList.toggle('watch',show&&!playing);
  tFF.style.display=show&&!playing&&typeof canFF==='function'&&canFF()?'block':'none';
  if(!show)return;
  if(playing){
    tDash.classList.toggle('cd',me.dashCdT>0);
    const sks=typeof SKILLS==='object'&&SKILLS[me.cls];if(sks){for(const [i,id] of [[0,'tSk1'],[1,'tSk2']]){const b=$t(id),sk=sks[i],cd=me.skCd?me.skCd[i]:0,lab=cd>0?Math.ceil(cd)+'s':sk.n.split(' ')[0].toUpperCase();if(b.textContent!==lab)b.textContent=lab;b.classList.toggle('cd',cd>0||me.mana<sk.cost);}}
    {const a='HP '+(me.potions|0),b2='MP '+(me.manaPots|0);if($t('tPotH').textContent!==a)$t('tPotH').textContent=a;if($t('tPotM').textContent!==b2)$t('tPotM').textContent=b2;$t('tPotH').classList.toggle('cd',!me.potions||me.potCd>0);$t('tPotM').classList.toggle('cd',!me.manaPots||me.manaCd>0);}
    if(!TS.stick)tGhost.style.display='flex';
    if(!tipShown&&G.countdown>0){tipShown=true;tipT=6;}
  }
  const U=uiScale(),ihL=innerHeight/U,iwL=innerWidth/U,arena=G.mapKind==='arena',mm=G.mapKind==='adv'?Math.round(Math.min(250,ihL*0.32)):(arena?Math.round(mmSize(ihL)*0.7):mmSize(ihL));
  const mmBottom=arena?(iwL>1250?16:80)+mm:(iwL>1250?16:80)+mm;const top=Math.round((mmBottom+12)*U)+'px';
  if(tPPos!==top){tPPos=top;tPause.style.top=tFF.style.top=`calc(${top} + env(safe-area-inset-top))`;}
  const portrait=innerHeight>innerWidth*1.1;
  let tip='';
  if(portrait)tip='Turn your phone sideways for a wider view';
  tipT=Math.max(0,tipT-1/60);
  tTip.textContent=tip;tTip.style.display=tip?'block':'none';
}
requestAnimationFrame(touchUI);
