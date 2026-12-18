/* ---------- input ---------- */
const keys=new Set(),pressed=new Set();let ovKey=null;
const BLOCK=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Enter','Slash','Tab','ShiftRight'];
addEventListener('keydown',e=>{
  if(remapTarget){e.preventDefault();finishRemap(e.code);return;}
  const tag=e.target&&e.target.tagName;
  if(tag==='INPUT'||tag==='TEXTAREA'){if(e.code==='Enter'&&ovKey)ovKey('FormEnter');return;}
  if(BLOCK.includes(e.code)||(ov.style.display!=='flex'&&isMapped(e.code)))e.preventDefault();
  if(!e.repeat&&e.code==='Escape'&&ov.style.display!=='flex'&&gameActive()){openPause();return;}
  if(!e.repeat&&G.intro&&G.intro.t<G.intro.dur-0.5&&(e.code==='Enter'||e.code==='Space'))G.intro.t=G.intro.dur-0.5;
  if(!e.repeat){pressed.add(e.code);if(ovKey&&ov.style.display==='flex')ovKey(e.code);}
  keys.add(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();mouseDown=false;});
ov.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault();});
let mouseTurn=0,mousePitch=0,dragging=false,mouseDown=false,locked=false;
const wantLock=()=>!TOUCH&&SET.p1Scheme==='mouse'&&gameActive()&&G.heroes.some(h=>h.human&&h.local&&h.ctrl==='p1');
function tryLock(){if(locked)return;try{const r=gl.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch(e){}}
gl.addEventListener('pointerdown',e=>{
  if(e.button===2)pressed.add('Mouse2');else{dragging=true;if(e.button===0)mouseDown=true;}
  try{gl.setPointerCapture(e.pointerId);}catch(_){}
  if(wantLock())tryLock();
});
addEventListener('pointerup',e=>{if(e.button!==2){dragging=false;mouseDown=false;}});
addEventListener('mousemove',e=>{if(locked||dragging){const k=SET.sens;mouseTurn+=(e.movementX||0)*(locked?0.0026:0.006)*k;mousePitch+=(e.movementY||0)*(locked?0.0022:0.004)*k;}});
document.addEventListener('pointerlockchange',()=>{const was=locked;locked=document.pointerLockElement===gl;if(was&&!locked&&gameActive()&&ov.style.display!=='flex'&&!G.paused&&!(typeof bagOpen==='function'&&bagOpen()))openPause();});
gl.addEventListener('contextmenu',e=>e.preventDefault());
const pads={p1:null,p2:null},prevPad={};
function pollPads(){
  pads.p1=pads.p2=null;
  const gps=navigator.getGamepads?navigator.getGamepads():[],list=[];
  for(const g of gps)if(g&&g.connected)list.push(g);
  const order=G.heroes.filter(h=>h.human&&h.local).length>=2?['p2','p1']:['p1','p2'];
  list.slice(0,2).forEach((g,i)=>{
    const slot=order[i],b=n=>!!(g.buttons[n]&&g.buttons[n].pressed),dash=b(0)||b(5);
    if(dash&&!prevPad[g.index])pressed.add('Pad_'+slot);
    prevPad[g.index]=dash;
    const edge=(n,name)=>{const id=g.index+'_'+n;if(b(n)&&!prevPad[id])pressed.add(name+'_'+slot);prevPad[id]=b(n);};
    edge(3,'PadSk1');edge(4,'PadSk2');edge(1,'PadPot1');edge(11,'PadPot2');edge(8,'PadBag');edge(6,'PadPot2');
    pads[slot]={lx:g.axes[0]||0,ly:g.axes[1]||0,rx:g.axes[2]||0,up:b(12),down:b(13),left:b(14),right:b(15),atk:b(2)||b(7)};
  });
}
function humanInput(h,dt){
  const K=SET.keys,solo=G.heroes.filter(x=>x.human&&x.local).length===1,p1=h.ctrl==='p1',k=c=>keys.has(c);
  let f=0,s=0,turn=0,dash=false,atk=false,sk1=false,sk2=false,pot1=false,pot2=false,bag=false;
  const read=(m,mouse)=>{if(k(m.fwd))f++;if(k(m.back))f--;if(pressed.has(m.sk1))sk1=true;if(pressed.has(m.sk2))sk2=true;if(pressed.has(m.pot1))pot1=true;if(pressed.has(m.pot2))pot2=true;if(pressed.has(m.bag)||(m.bag2&&pressed.has(m.bag2)))bag=true;
    if(mouse){if(k(m.left))s--;if(k(m.right))s++;if(k(m.sl))turn--;if(k(m.sr))turn++;}
    else{if(k(m.left))turn--;if(k(m.right))turn++;if(k(m.sl))s--;if(k(m.sr))s++;}
    if(pressed.has(m.dash))dash=true;if(k(m.atk))atk=true;};
  if(p1){read(K.p1,SET.p1Scheme==='mouse');if(mouseDown)atk=true;if(pressed.has('Mouse2'))dash=true;
    if(mouseTurn){h.heading+=mouseTurn;mouseTurn=0;}if(mousePitch){h.pitch=clamp((h.pitch||0)+mousePitch,-0.45,0.6);mousePitch=0;}}
  if(!p1||solo)read(K.p2,false);
  const p=pads[h.ctrl];
  if(p){if(Math.abs(p.ly)>0.25)f=-p.ly;if(Math.abs(p.lx)>0.25)s=p.lx;if(Math.abs(p.rx)>0.2)turn=p.rx;if(p.up)f=1;if(p.down)f=-1;if(p.left)turn=-1;if(p.right)turn=1;if(p.atk)atk=true;}
  if(pressed.has('Pad_'+h.ctrl))dash=true;
  if(pressed.has('PadSk1_'+h.ctrl))sk1=true;if(pressed.has('PadSk2_'+h.ctrl))sk2=true;if(pressed.has('PadPot1_'+h.ctrl))pot1=true;if(pressed.has('PadPot2_'+h.ctrl))pot2=true;if(pressed.has('PadBag_'+h.ctrl))bag=true;
  if(p1){const t=touchInput(h);if(t){if(t.stick){f=t.f;s=t.s;}if(t.atk)atk=true;if(t.dash)dash=true;if(t.turn)h.heading+=t.turn;if(t.pitch)h.pitch=clamp((h.pitch||0)+t.pitch,-0.45,0.6);if(t.sk1)sk1=true;if(t.sk2)sk2=true;if(t.pot1)pot1=true;if(t.pot2)pot2=true;if(t.bag)bag=true;}}
  if(bag)toggleBag(h);
  f=clamp(f,-1,1);s=clamp(s,-1,1);turn=clamp(turn,-1,1);
  h.heading+=turn*2.7*dt;
  const c=Math.cos(h.heading),sn=Math.sin(h.heading),mx=c*f-sn*s,my=sn*f+c*s;
  if(Math.hypot(mx,my)<0.1){h.fx=c;h.fy=sn;}
  return {mx,my,dash,atk,sk1,sk2,pot1,pot2};
}

/* ---------- effects ---------- */
function addText(x,y,s,c,life=1.2){G.texts.push({x,y,s,c,t:0,life});}
function hitStop(t){G.hitStop=Math.min(0.3,Math.max(G.hitStop||0,t));}
function num(x,y,v,c,q,big){if(SET.dmgNums&&G.nums.length<140)G.nums.push({x:x+rand(-5,5),y,v:Math.max(1,Math.round(v)),c,q,big,t:0});}
function fx(x,y,c,n,sp){if(G.fx.length<300)G.fx.push({x,y,c,n,sp:sp||1});}
function banner(s,c){G.banner={s,c,t:0};}
function updateTexts(dt){
  for(const t of G.texts){t.t+=dt;t.y-=14*dt;}
  G.texts=G.texts.filter(t=>t.t<t.life);
  if(G.banner){G.banner.t+=dt;if(G.banner.t>2.8)G.banner=null;}
  for(const n of G.nums)n.t+=dt;G.nums=G.nums.filter(n=>n.t<0.75);
  updateSwings(dt);updateZones(dt);updateCasts(dt);
  if(G.phase==='shop')updateShop(dt);
  for(const b of G.booms)b.t+=dt;G.booms=G.booms.filter(b=>b.t<0.35);
  for(const k of G.keyFx)k.t+=dt;G.keyFx=G.keyFx.filter(k=>k.t<1);
}

/* ---------- heroes ---------- */
function heroPhysics(h,dt,inp){
  const s=h.stats;
  h.invuln=Math.max(0,h.invuln-dt);h.dashCdT-=dt;h.atkT-=dt;h.flash=Math.max(0,h.flash-dt);h.swingT=Math.max(0,h.swingT-dt);h.shake=Math.max(0,h.shake-dt);
  if(h.shadowT>0)h.shadowT-=dt;
  if(s.regen>0&&!h.dead)h.hp=Math.min(h.maxHpNow,h.hp+s.regen*dt);
  if(h.dashT>0){h.dashT-=dt;h.bumped=moveEntity(h,h.dashVx*dt,h.dashVy*dt);if(h.chargeHit)chargeHits(h);return;}
  let mx=inp.mx,my=inp.my;const l=Math.hypot(mx,my);
  if(l>1){mx/=l;my/=l;}
  let ux=h.fx,uy=h.fy;
  if(l>0.1){ux=mx/l;uy=my/l;h.fx=ux;h.fy=uy;h.moveA=Math.atan2(uy,ux);}
  const slow=(h.swing&&h.swing.t<h.swing.dur?0.72:1)*(h.frozen>0?0.4:1);
  h.bumped=moveEntity(h,mx*s.speed*slow*dt,my*s.speed*slow*dt);
  if(inp.dash&&h.dashCdT<=0){
    const type=CLASSES[h.cls].dash;h.dashCdT=s.dashCd;fx(h.x,h.y,h.color,6,0.6);sfx(type==='blink'?'blink':'dash',audFor(h));
    if(type==='blink'){
      const d=80*s.dashDist;let bx=h.x,by=h.y;
      for(let i=1;i<=Math.ceil(d/3);i++){const nx=h.x+ux*i*3,ny=h.y+uy*i*3;if(boxHits(nx,ny,h.r))break;bx=nx;by=ny;}
      h.x=bx;h.y=by;h.invuln=Math.max(h.invuln,0.3);fx(h.x,h.y,'#b388ff',14,1.1);
    } else {
      const sp=390*s.dashDist*(type==='charge'?1.1:1);
      h.dashT=0.16;h.dashVx=ux*sp;h.dashVy=uy*sp;h.invuln=Math.max(h.invuln,0.26);h.chargeHit=type==='charge'?[]:null;
      if(type==='shadow'){h.shadowT=Math.min(1.6,0.7*s.shadowMult);if(s.shadowHeal)h.hp=Math.min(h.maxHpNow,h.hp+s.shadowHeal);}
    }
  }
}
function heroTargets(h){
  if(G.phase==='adv')return advTargets(h);
  if(G.phase==='duel'&&G.duel){const o=h===G.duel.a?G.duel.b:G.duel.a;return o.dead?[]:[o];}
  const out=[];for(const e of G.enemies)if(!e.dead&&e.q===h.q)out.push(e);return out;
}
function assistTarget(h,targets,cone){
  let best=null,bs=1e9;const range=h.stats.range*1.05+12;
  for(const t of targets){if(t.dead)continue;const dx=t.x-h.x,dy=t.y-h.y,d=Math.hypot(dx,dy)-t.r;if(d>range)continue;
    const da=Math.abs(angDiff(h.heading,Math.atan2(dy,dx)));if(da>(cone||(h.ctrl==='p1'&&locked?0.3:0.45)))continue;if(!los(h.x,h.y,t.x,t.y))continue;const sc=da*140+d;if(sc<bs){bs=sc;best=t;}}
  return best;
}
function tryAttack(h,targets){
  if(h.atkT>0||h.cine)return;
  let a=h.heading;
  if(h.human&&(CLASSES[h.cls].atk==='melee'||TOUCH)){const t=assistTarget(h,targets,CLASSES[h.cls].atk==='melee'?null:0.1);if(t)a=Math.atan2(t.y-h.y,t.x-h.x);}
  attackNow(h,a,targets);
  h.atkT=1/h.stats.fireRate;
  if(h.stats.echo){h.atkN++;if(h.atkN%3===0){h.echoT=0.12;h.echoA=a;}}
}
function heroTimers(h,dt,targets){if(h.echoT>0){h.echoT-=dt;if(h.echoT<=0)attackNow(h,h.echoA,targets);}}
function attackNow(h,a,targets){
  const s=h.stats,type=CLASSES[h.cls].atk;h.aim=a;h.swingT=0.2;
  const hv=type==='melee'&&s.combo?comboStep(h,s):undefined;
  netShot(h,type,a,hv);sfx(type==='melee'?'swing':type,audFor(h));
  if(type==='melee'){meleeSwing(h,h.x,h.y,a,s,targets,hv);return;}
  const n=s.multishot,spread=type==='dagger'?0.17:(type==='arrow'?0.07:(type==='bolt'?0.11:0.14));
  for(let i=0;i<n;i++)spawnProj(h,type,a+(i-(n-1)/2)*spread,s,false,h.x,h.y);
}
function comboStep(h,s){
  let heavy=false;
  if(G.phase==='race'||G.phase==='duel'||G.phase==='adv'){if((h.comboT||0)<(G.phase==='duel'?G.duel.t:G.raceTime)-1.3)h.comboN=0;h.comboT=G.phase==='duel'?G.duel.t:G.raceTime;}
  h.comboN=(h.comboN||0)+1;if(h.comboN>=s.combo){h.comboN=0;heavy=true;}
  return heavy;
}
/* melee is a timed swing: a short wind-up, then the blade sweeps across the arc and hits whatever it passes over */
function meleeSwing(h,x,y,a,s,targets,hv){
  const heavy=!!hv;
  const arc=(s.arc+(s.multishot-1)*0.35)*(heavy?1.35:1),reach=s.range*(heavy?1.2:1);
  const dur=Math.min(0.34,0.85/Math.max(0.6,s.fireRate||2))*(heavy?1.25:1);
  h.swingN=(h.swingN||0)+1;
  const sw={x,y,a,arc,reach,t:0,col:heavy?'#ffd166':h.color,dur,heavy,hitAt:0.4,dir:h.swingN%2?1:-1,owner:h.id,
    h,st:s,tg:targets.slice(),hit:[],dmg:s.dmg*(heavy?2.2:1),kb:heavy?320:(s.combo?110:220),landed:0,follow:!!h.local,done:false};
  G.swings.push(sw);h.swing=sw;h.swingT=Math.max(h.swingT,dur);
}
function updateSwings(dt){
  for(const sw of G.swings){
    sw.t+=dt;const h=sw.h;
    if(sw.done)continue;
    if(!h||h.dead||(G.phase==='race'&&h.finished)){sw.done=true;continue;}
    if(sw.follow){sw.x=h.x;sw.y=h.y;}
    /* the sweep runs from 28% to 52% of the swing; hits land as the blade passes */
    const k=sw.t/sw.dur,p=clamp((k-(sw.hitAt-0.12))/0.24,0,1);
    if(p<=0)continue;
    for(const t of sw.tg){
      if(t.dead||sw.hit.includes(t))continue;
      const dx=t.x-sw.x,dy=t.y-sw.y,d=Math.hypot(dx,dy);if(d>sw.reach+t.r+6)continue;
      let rel=0;
      if(d>t.r+4){const da=angDiff(sw.a,Math.atan2(dy,dx))*sw.dir,slack=Math.min(0.5,(t.r+4)/Math.max(1,d));if(Math.abs(da)>sw.arc/2+slack)continue;rel=clamp((da+sw.arc/2)/sw.arc,0,1);}
      if(rel>p)continue;
      if(!los(sw.x,sw.y,t.x,t.y))continue;
      sw.hit.push(t);sw.landed++;
      applyHit(h,sw.st,t,sw.dmg);knock(t,Math.atan2(dy,dx),sw.kb);
      if(sw.heavy)fx(t.x,t.y,'#ffd166',8,1.3);
      if(sw.heavy&&sw.landed===1){sfx('heavy',audFor(h));if(h.human&&h.local){hitStop(0.045);h.shake=Math.max(h.shake,0.12);}}
    }
    if(p>=1)sw.done=true;
  }
  if(G.swings.length)G.swings=G.swings.filter(sw=>sw.t<sw.dur);
}
function chargeHits(h){
  const s=h.stats;
  for(const t of heroTargets(h)){if(t.dead||h.chargeHit.includes(t))continue;if(Math.hypot(t.x-h.x,t.y-h.y)<t.r+h.r+5){h.chargeHit.push(t);applyHit(h,s,t,s.dmg*s.chargeMult);knock(t,Math.atan2(t.y-h.y,t.x-h.x),300);
    fx(t.x,t.y,h.cls==='monk'?'#f4a261':'#cfd8e3',10,1.4);sfx('heavy',audFor(h));if(h.human&&h.local){hitStop(0.05);h.shake=Math.max(h.shake,0.15);}
    if(h.cls==='monk'&&s.combo)h.comboN=s.combo-1;}}
}
function canHurt(e){if(G.phase!=='race')return true;const qs=G.QS[e.q];return !!(qs&&qs.locked&&qs.locked.id===e.room);}
function knock(t,a,f){if(t.type&&advGuest()){advKnockNote(t,a,f);return;}if(t.type&&t.type!=='boss'&&!t.leap&&canHurt(t)){const k=t.mini?0.15:(t.type==='elite'||t.type==='guard'?0.45:1);t.kx=Math.cos(a)*f*k;t.ky=Math.sin(a)*f*k;}}
function spawnProj(h,type,ang,s,remote,x,y,base){
  const sp=s.projSpeed;
  const p={x,y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,r:type==='orb'?5:3,base:base!=null?base:s.dmg,s,team:'h',owner:h.id,q:h.q,life:s.range/sp*1.15,pierce:s.pierce,hit:null,kind:type,col:h.color,remote,aoe:type==='orb'?s.aoe:0,a:ang,rolled:0};
  G.projs.push(p);return p;
}
function applyHit(src,s,t,base){
  const crit=R()<s.crit;let d=base*(crit?s.critMult:1);
  if(src.local&&src.maxMana&&CLASSES[src.cls].atk==='melee'&&!t.dead)src.mana=Math.min(src.maxMana,(src.mana||0)+1.5);
  if(src.local&&src.hp<src.maxHpNow*0.5)d*=1+(s.lowHpDmg||0);
  if(t.type==='boss'||t.type==='elite'||t.mini)d*=1+(s.bossDmg||0);
  else if(!t.type&&G.phase==='duel'&&G.duel)d*=1+Math.max(0,G.duel.t-15)*0.08;/* sudden death: duels hurt more the longer they last */
  else if(!t.type&&G.phase==='adv'){d*=ADV_PVP_DMG;t.lastAtk=src.id;t.lastAtkT=G.raceTime;if(!src.local&&t.local&&G.adv)G.adv.netPvpHits=(G.adv.netPvpHits||0)+1;}
  if(t.type)damageEnemy(t,d,src,crit);
  else if(t.local){const before=t.hp;hurtHero(t,d,0.06);if(crit&&t.hp<before)addText(t.x,t.y-14,'Crit','#ffd166',0.7);
    if(src.local&&s.lifesteal)src.hp=Math.min(src.maxHpNow,src.hp+Math.max(0,before-Math.max(0,t.hp))*s.lifesteal);}
}
function explode(p){
  if(p.exploded)return;p.exploded=true;
  G.booms.push({x:p.x,y:p.y,r:p.aoe,t:0,col:p.col});
  const src=G.heroes[p.owner];sfx('boom',audFor(src)*0.8);
  for(const t of heroTargets(src)){if(t.dead||(p.hit&&p.hit.includes(t)))continue;if(p.remote&&(t.type||!t.local))continue;if(Math.hypot(t.x-p.x,t.y-p.y)<p.aoe+t.r){applyHit(src,p.s,t,p.base*(p.aoeMul||0.7));knock(t,Math.atan2(t.y-p.y,t.x-p.x),150);}}
}
function hurtHero(h,dmg,iframes){
  if(G.phase==='adv'&&!h.local){advRemoteHurt(h,dmg,iframes);return;}
  if(h.dead||h.finished||h.invuln>0||h.cine)return;
  const d=dmg*(1-h.stats.armor)*(h.shadowT>0?0.5:1)*(h.ward>0?0.5:1);h.hp-=d;h.hurtEvt=(h.hurtEvt||0)+1;h.invuln=iframes;h.flash=0.12;h.shake=0.22;fx(h.x,h.y,'#ff5d5d',4,0.8);num(h.x,h.y,d,'#ff5d5d',h.q,false);sfx('hurt',audFor(h));if(h.human&&h.local){hitStop(0.06);if(TOUCH&&navigator.vibrate)try{navigator.vibrate(25);}catch(_){}}
  if(h.hp<=0)downOrRevive(h);
}
function drainHero(h,amt){if(h.dead)return;h.hp-=amt;if(h.hp<=0)downOrRevive(h);}
function areaHurt(e,h,x,y,R2,dmg,ifr){if(G.phase!=='adv'){if(Math.hypot(h.x-x,h.y-y)<R2+h.r)hurtHero(h,dmg,ifr);return;}for(const o of G.heroes)if(!o.dead&&Math.hypot(o.x-x,o.y-y)<R2+o.r)hurtHero(o,dmg,ifr);}
function downOrRevive(h){
  if(h.phoenixLeft>0){h.phoenixLeft--;h.hp=h.maxHpNow*0.5;h.invuln=1.5;addText(h.x,h.y-16,'Phoenix!','#ffb703',1.6);fx(h.x,h.y,'#ffb703',30,1.6);sfx('phoenix',audFor(h));return;}
  h.hp=0;h.dead=true;sfx('death',audFor(h));
  if(G.phase==='race'){h.respawnT=3.5;h.deaths++;addText(h.x,h.y-14,'Down','#ff5d5d',1.4);}
  else if(G.phase==='duel'&&amHost())duelOver(h);
  else if(G.phase==='adv')advHeroDown(h);
}
function damageEnemy(e,d,h,crit){
  if(G.phase==='adv'&&(e.type==='boss'||e.mini)){
    if(roomId(h.x,h.y)!==e.room){const now=G.raceTime;if(h.local&&(!e.immT||now-e.immT>1)){e.immT=now;addText(e.x,e.y-e.r-8,'Enter the arena to fight','#9aa6bd',0.9);}return;}
    if(e.shielded>0){const now=G.raceTime;if(h.local&&(!e.immT||now-e.immT>0.6)){e.immT=now;addText(e.x,e.y-e.r-8,'Shielded','#9be7ff',0.6);}return;}}
  if(advGuest()){advGuestHit(e,d,h,crit);return;}
  if(!canHurt(e)){{const now=G.raceTime;if(!e.immT||now-e.immT>1){e.immT=now;addText(e.x,e.y-e.r-8,'Enter the room','#9aa6bd',0.8);}return;}}
  if(e.type==='guard'&&!(e.tele>0)&&!(e.daze>0)&&Math.abs(angDiff(e.face,Math.atan2(h.y-e.y,h.x-e.x)))<1.1){
    d*=0.25;e.blockEvt=(e.blockEvt||0)+1;sfx('block',audFor(h)*0.8);
    if(!e.blkT||G.raceTime-e.blkT>0.8){e.blkT=G.raceTime;addText(e.x,e.y-e.r-6,'Blocked','#cfd8e3',0.6);}}
  const dealt=Math.min(e.hp,d);e.hp-=d;e.hitFlash=0.08;e.hurtEvt=(e.hurtEvt||0)+1;fx(e.x,e.y,h.color,2,0.6);num(e.x,e.y,d,crit?'#ffd166':'#ffffff',e.q,crit);sfx(crit?'crit':'hit',audFor(h)*0.8);if(crit&&h.human&&h.local)hitStop(0.03);
  if(h.local&&h.stats.lifesteal)h.hp=Math.min(h.maxHpNow,h.hp+dealt*h.stats.lifesteal);
  if(crit)addText(e.x,e.y-e.r-4,'Crit','#ffd166',0.7);
  if(e.hp<=0)killEnemy(e,h);
}
function killEnemy(e,h){
  e.dead=true;sfx('kill',audFor(h));if(h.human&&h.local)hitStop(e.type==='boss'?0.28:(e.mini?0.12:0.045));
  if(G.phase==='adv'){advKill(e,h);return;}
  if(h.stats.killHeal)h.hp=Math.min(h.maxHpNow,h.hp+h.stats.killHeal);
  for(const m of G.enemies)if(m.minionOf===e&&!m.dead){m.dead=true;fx(m.x,m.y,m.col,6,0.8);}
  if(e.type==='boss'){
    for(const p of G.projs)if(p.team==='e'&&p.q===e.q)p.life=0;
    for(const z of G.zones)if(z.q===e.q)z.done=true;
    if(h.local)gainXp(h,3);
    finishHero(h);
  } else {
    if(h.local)dropLoot(e,h);
    if(e.mini&&h.local){gainXp(h,3);banner(`${h.name} topples the ${ETYPES[e.type]?e.type:'champion'}`,e.col);for(const z of G.zones)if(z.q===e.q)z.done=true;}
    if(h.stats.summon&&h.local&&G.phase==='race'){const mine=G.minions.filter(m=>m.owner===h.id);
      if(mine.length>=h.stats.summon)mine[0].t=0;
      const life=h.stats.minionLife*(e.minionOf?0.6:1);G.minions.push({owner:h.id,q:h.q,x:e.x,y:e.y,r:7,t:life,max:life,atkT:0.4,yaw:0,lx:e.x,ly:e.y,id:++G.minionSeq});
      fx(e.x,e.y,'#7bd389',14,1.1);addText(e.x,e.y-14,'Rise!','#7bd389',0.8);sfx('bones',audFor(h)*0.8);}
  }
}
/* loot: heal orbs are common, gold drops from most monsters, items are rare (and certain from a mini-boss) */
const GOLD_DROP={grunt:1,shooter:1,bomber:1,archer:2,charger:2,caster:2,leaper:2,guard:3,summoner:3,elite:6};
function dropLoot(e,h){
  const f=G.adv?Math.min(G.floor,7):G.floor,adds=!!e.minionOf,sc=a=>({x:e.x+rand(-8,8),y:e.y+rand(-8,8)});e={x:e.x,y:e.y,type:e.type,mini:e.mini,minionOf:e.minionOf,q:G.phase==='adv'?h.id:e.q};
  if(e.mini){
    const it=rollItem(f>=4?[0,0.6,0.4]:[0,0.75,0.25],h.cls,0.5);
    G.pickups.push({kind:'item',item:it.id,...sc(),q:e.q,t:Infinity,taken:false});
    G.pickups.push({kind:'gold',gold:Math.round(12*(1+0.1*(f-1))),...sc(),q:e.q,t:Infinity,taken:false});
    G.pickups.push({kind:'heal',heal:30,...sc(),q:e.q,t:20,taken:false});
    G.pickups.push({kind:'potion',...sc(),q:e.q,t:Infinity,taken:false},{kind:'mana',...sc(),q:e.q,t:Infinity,taken:false});
    return;
  }
  if(R()<(adds?0.08:0.16))G.pickups.push({kind:'heal',heal:18,x:e.x,y:e.y,q:e.q,t:14,taken:false});
  if(!adds&&R()<(e.type==='elite'?0.2:0.035))G.pickups.push({kind:'potion',...sc(),q:e.q,t:40,taken:false});
  if(!adds&&R()<(e.type==='elite'?0.2:0.045))G.pickups.push({kind:'mana',...sc(),q:e.q,t:40,taken:false});
  const g=GOLD_DROP[e.type]||1;
  if(!adds&&R()<(g>1?0.8:0.5))G.pickups.push({kind:'gold',gold:Math.max(1,Math.round(g*(1+0.1*(f-1))*rand(0.8,1.3))),...sc(),q:e.q,t:30,taken:false});
  const ic=adds?0:(e.type==='elite'||e.type==='guard'||e.type==='summoner'?0.05:0.008);
  if(R()<ic){const it=rollItem([[0.75,0.24,0.01],[0.6,0.36,0.04],[0.45,0.45,0.1],[0.35,0.5,0.15]][Math.min(3,f-1)],h.cls,0.3);G.pickups.push({kind:'item',item:it.id,...sc(),q:e.q,t:Infinity,taken:false});}
}
function gainXp(h,n){
  h.xp=(h.xp||0)+n;let up=false;
  while(h.xp>=xpNeed(h.level)){h.xp-=xpNeed(h.level);h.level++;up=true;}
  if(up){recalc(h);h.lvlEvt=(h.lvlEvt||0)+1;addText(h.x,h.y-24,'Level '+h.level+'!','#9be7ff',1.8);fx(h.x,h.y,'#9be7ff',18,1.3);sfx('levelup',audFor(h));}
}
function takePickup(h,p){
  p.taken=true;
  if(p.kind==='gold'){h.gold+=p.gold;fx(p.x,p.y,'#ffd166',5,0.7);sfx('coin',audFor(h));addText(h.x,h.y-12,'+'+p.gold+' gold','#ffd166',0.9);}
  else if(p.kind==='item'){const a=ITEM_BY_ID[p.item];if(a){giveArtifact(h,a);addText(h.x,h.y-16,a.name,RARITY[a.rarity].c,2.4);sfx('chest',audFor(h));fx(p.x,p.y,RARITY[a.rarity].c,16,1.2);}}
  else if(p.kind==='potion'){if(h.potions<POT_MAX){h.potions++;addText(h.x,h.y-12,'+1 health potion','#ff8fab',1);}else{const amt=Math.min(25,h.maxHpNow-h.hp);h.hp+=amt;addText(h.x,h.y-12,'+'+Math.round(amt)+' HP','#80ed99');}sfx('pick',audFor(h)*0.7);fx(p.x,p.y,'#ff4d6d',8,0.9);}
  else if(p.kind==='mana'){if(h.manaPots<POT_MAX){h.manaPots++;addText(h.x,h.y-12,'+1 mana potion','#7fb8ff',1);}else{h.mana=Math.min(h.maxMana,h.mana+30);addText(h.x,h.y-12,'+30 mana','#7fb8ff');}sfx('pick',audFor(h)*0.7);fx(p.x,p.y,'#3a86ff',8,0.9);}
  else{fx(p.x,p.y,'#80ed99',10,1);sfx('heal',audFor(h));const amt=Math.min(p.heal,h.maxHpNow-h.hp);h.hp+=amt;addText(h.x,h.y-12,'+'+Math.round(amt)+' HP','#80ed99');}
}
function finishHero(h){
  if(h.finished||G.phase!=='race')return;
  h.finished=true;h.dead=false;h.finishTime=G.raceTime;
  fx(h.x,h.y,'#ffd166',30,1.8);
  if(amHost())assignPlaces();
}
function assignPlaces(){
  const fresh=G.heroes.filter(h=>h.finished&&h.place<0).sort((a,b)=>a.finishTime-b.finishTime);
  for(const h of fresh){h.place=G.finished++;const m=MEDALS[h.place];banner(`${h.name} takes ${m.n.toLowerCase()} in ${fmtTime(h.finishTime)}`,m.c);sfx('medal',audAll());addText(h.x,h.y-18,m.n+'!',m.c,2);}
}
function updateProjs(dt){
  const out=[],duel=G.phase==='duel'&&G.duel;
  for(const p of G.projs){
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
    let dead=p.life<=0||solidAt(p.x,p.y);
    if(!dead&&G.phase==='adv'){dead=advProjHit(p);}
    else if(!dead&&p.team==='h'){
      if(G.phase==='race'){
        for(const e of G.enemies){
          if(e.dead||e.q!==p.q||(p.hit&&p.hit.includes(e)))continue;
          if(Math.hypot(e.x-p.x,e.y-p.y)<e.r+p.r){applyHit(G.heroes[p.owner],p.s,e,p.base);knock(e,Math.atan2(p.vy,p.vx),p.kind==='arrow'?90:p.kind==='dagger'?50:p.kind==='bolt'?60:70);(p.hit||(p.hit=[])).push(e);if(p.pierce>0)p.pierce--;else{dead=true;break;}}
        }
      } else if(duel){
        for(const h of [G.duel.a,G.duel.b]){
          if(h.id===p.owner||h.dead||h.invuln>0)continue;
          if(Math.hypot(h.x-p.x,h.y-p.y)<h.r+p.r){applyHit(G.heroes[p.owner],p.s,h,p.base);(p.hit||(p.hit=[])).push(h);dead=true;break;}
        }
      }
    } else if(!dead&&p.team==='e'){
      const h=G.heroes[p.q];
      if(h&&h.local&&!h.dead&&!h.finished&&h.invuln<=0&&Math.hypot(h.x-p.x,h.y-p.y)<h.r+p.r-1){hurtHero(h,p.dmg,0.25);dead=true;}
    }
    if(dead){if(p.aoe>0&&(p.kind==='orb'||p.kind==='fireball'))explode(p);}else out.push(p);
  }
  G.projs=out;
}
function separate(list){
  for(let i=0;i<list.length;i++){const a=list[i];for(let j=i+1;j<list.length;j++){const b=list[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),m=a.r+b.r;
    if(d>0.01&&d<m){const push=(m-d)/2,ux=dx/d,uy=dy/d;if(a.type!=='boss')moveEntity(a,-ux*push,-uy*push);if(b.type!=='boss')moveEntity(b,ux*push,uy*push);}}}
}

/* ---------- enemies ---------- */
/* necromancer's raised skeletons: chase monsters in the room their owner is fighting in, else follow the owner */
function updateMinions(dt){
  if(!G.minions.length)return;
  for(const m of G.minions){
    m.t-=dt;const h=G.heroes[m.owner];if(!h||h.finished||!h.local){m.t=0;continue;}
    const qs=G.QS[m.q],room=qs&&qs.locked?qs.locked.id:null;let tgt=null,bd=1e9;
    if(G.phase==='adv'){for(const e of G.enemies){if(e.dead)continue;const d=Math.hypot(e.x-m.x,e.y-m.y);if(d<bd&&Math.hypot(e.x-h.x,e.y-h.y)<170){bd=d;tgt=e;}}}
    else if(room!==null)for(const e of G.enemies){if(e.dead||e.q!==m.q||e.room!==room)continue;const d=Math.hypot(e.x-m.x,e.y-m.y);if(d<bd){bd=d;tgt=e;}}
    let gx,gy,stop;
    if(tgt){gx=tgt.x;gy=tgt.y;stop=tgt.r+m.r+2;}else{const a=m.id*2.1+G.raceTime*0.6;gx=h.x+Math.cos(a)*22;gy=h.y+Math.sin(a)*22;stop=4;}
    const dx=gx-m.x,dy=gy-m.y,d=Math.hypot(dx,dy);
    if(d>stop){const sp=(tgt?118:Math.min(150,60+d*2))*dt,nx=m.x+dx/d*Math.min(sp,d-stop),ny=m.y+dy/d*Math.min(sp,d-stop);if(!boxHits(nx,m.y,5))m.x=nx;if(!boxHits(m.x,ny,5))m.y=ny;if(d>160&&!tgt){m.x=h.x;m.y=h.y;}}
    m.yaw=Math.atan2(dy,dx);m.atkT-=dt;
    if(tgt&&bd<tgt.r+m.r+6&&m.atkT<=0){m.atkT=0.55;m.swing=0.25;applyHit(h,Object.assign({},h.stats,{crit:0,lifesteal:0}),tgt,h.stats.minionDmg*Math.sqrt(Math.max(1,h.stats.dmg/CLASSES[h.cls].base.dmg)));/* skeletons grow with your damage items */knock(tgt,m.yaw,45);}
    if(m.swing)m.swing=Math.max(0,m.swing-dt);
  }
  G.minions=G.minions.filter(m=>{if(m.t>0)return true;fx(m.x,m.y,'#7bd389',8,0.8);return false;});
}
/* per-floor scaling, tuned for 3, 5 and 7 floor games: monsters grow a little faster than linearly, bosses keep pace with the drafted items and hero levels */
const floorMul=f=>1.1*Math.pow(1.43,f-1);
const bossHp=f=>900*Math.pow(1.47,f-1);
/* every room a hero clears makes the rest of their quadrant a little tougher */
const tierHp=(t,boss)=>1+(boss?0.025:0.05)*t,tierDmg=t=>1+0.03*t;
function makeEnemy(type,x,y,q){
  const d=ETYPES[type],f=G.floor,adv=!!G.adv&&G.phase!=='duel',mul=adv?advMul(f):floorMul(f),fl=adv?(Math.max(1,f)-1)%FLOORS.length:clamp(f-1,0,FLOORS.length-1);
  const pvpK=adv&&G.adv&&G.adv.kind==='pvp'?0.45:1,hp=type==='boss'?(adv?bossHp(Math.min(f,7))*Math.pow(1.25,Math.max(0,f-7))*ADV_BOSS_K*pvpK:bossHp(f)):d.hp*1.6*mul*(adv?(d.mini?ADV_MINI_K*(pvpK<1?0.6:1):ADV_MOB_K):1);
  let model=d.model,scale=d.scale,tint=d.tint;
  if(type==='boss'){model=BOSS_MODELS[fl][0];scale=+(BOSS_MODELS[fl][1]/0.72).toFixed(2);tint=fl>2?FLOORS[fl].bossCol:null;}
  return {type,x,y,hx:x,hy:y,r:d.r,hp,maxHp:hp,speed:d.speed*(1+0.03*Math.min(f-1,9)),cdmg:d.cdmg*(1+0.18*(f-1))*(adv?1.25:1),bdmg:7*(1+0.25*(f-1))*(adv?(type==='boss'?1.75+0.1*Math.min(f,4):d.mini?1.6:1.25):1),col:type==='boss'?FLOORS[fl].bossCol:d.col,q,room:roomId(x,y),dead:false,active:false,
    fireT:rand(0.6,1.6),patT:1.2,pat:-1,pi:-1,hitFlash:0,strafe:R()<0.5?1:-1,minionOf:null,kx:0,ky:0,thornT:0,yaw:0,rush:0,burst:null,
    model,scale,tint,mini:!!d.mini,hurtEvt:0,atkEvt:0,atkKind:'',blockEvt:0,face:0,cd:rand(0.6,1.6),air:0,leap:null,spin:0,daze:0,tier:0,teleKind:'',teleR:0,teleArc:0};
}
function setTier(e,t){
  if(t===e.tier)return;const boss=e.type==='boss',k=tierHp(t,boss)/tierHp(e.tier,boss),kd=tierDmg(t)/tierDmg(e.tier);
  e.hp*=k;e.maxHp*=k;e.cdmg*=kd;e.bdmg*=kd;e.tier=t;
}
function makeAdd(e,type,spawned){
  const m=makeEnemy(type,e.x+rand(-26,26),e.y+rand(-26,26),e.q);if(boxHits(m.x,m.y,m.r)||roomId(m.x,m.y)!==e.room||!los(e.x,e.y,m.x,m.y)){m.x=e.x;m.y=e.y;}
  m.hx=e.hx;m.hy=e.hy;m.room=e.room;m.minionOf=e;m.hp=m.maxHp=m.maxHp*0.5;m.scale=+(m.scale*0.75).toFixed(2);setTier(m,e.tier);m.active=true;fx(m.x,m.y,'#c77dff',8,0.9);spawned.push(m);return m;
}
function enemyShot(e,a,speed,dmg,quiet){if(!quiet)sfx('pew',audFor(G.heroes[e.q]||e)*0.5);if(G.phase==='adv'&&!G._noEv)advNetEv([0,Math.round(e.x),Math.round(e.y),Math.round(a*100),Math.round(speed),Math.round(dmg*10)]);G.projs.push({x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,r:4,dmg,team:'e',owner:-1,q:e.q,life:4,pierce:0,hit:null,kind:'enemy',col:'#ff7b54',rolled:0});}
function radial(e,n,speed,dmg,off){G._noEv=true;try{for(let i=0;i<n;i++)enemyShot(e,off+i*Math.PI*2/n,speed,dmg,i>0);}finally{G._noEv=false;}if(G.phase==='adv')advNetEv([5,Math.round(e.x),Math.round(e.y),n,Math.round(speed),Math.round(off*100),Math.round(dmg*10)]);}
const atkStart=(e,kind)=>{e.atkEvt=(e.atkEvt||0)+1;e.atkKind=kind;};
function teleStart(e,dur,kind,a,R2,arc,circleFx){e.tele=dur;e.teleDur=dur;e.teleKind=kind;e.teleA=a;e.teleR=R2||0;e.teleArc=arc||0;e.teleObj=circleFx?{}:null;}
/* ground hazards: a circle that fills up, then hurts the hero standing in it */
function addZone(e,x,y,r,dur,dmg,col,kind){
  if(G.zones.length>80)return null;
  for(let i=0;i<8&&solidAt(x,y);i++){x+=(e.x-x)*0.25;y+=(e.y-y)*0.25;}
  const z={x,y,r,t:0,dur,dmg,q:e.q,col:col||'#ff3b3b',kind:kind||'zone',done:false,fxT:0,src:e.type,e};G.zones.push(z);
  if(G.phase==='adv')advNetEv([1,Math.round(x),Math.round(y),Math.round(r),Math.round(dur*100),Math.round(dmg*10),z.col,z.kind]);return z;
}
const ZONE_FALLBACK_FX=false;
function updateZones(dt){
  if(!G.zones.length)return;
  for(const z of G.zones){
    z.t+=dt;
    if(z.done)continue;
    if(z.t>=z.dur){z.done=true;const h=G.heroes[z.q];
      if(G.phase==='adv'){for(const o of G.heroes)if(o.local&&!o.dead&&z.dmg>0&&zoneHits(z,o))hurtHero(o,z.dmg,0.3);}
      else if(h&&h.local&&!h.dead&&!h.finished&&G.phase==='race'&&zoneHits(z,h))hurtHero(h,z.dmg,0.3);
      G.booms.push({x:z.x,y:z.y,r:z.r,t:0,col:z.col});sfx('boom',audFor(h||z)*0.45);continue;}
    if(ZONE_FALLBACK_FX){z.fxT-=dt;if(z.fxT<=0){z.fxT=0.22;const n=Math.max(6,Math.round(z.r/4));for(let i=0;i<n;i++){const a=i/n*Math.PI*2+z.t;fx(z.x+Math.cos(a)*z.r,z.y+Math.sin(a)*z.r,z.col,1,0.15);}}}
  }
  for(const z of G.zones){if(!z.done||!z.linger||z.t>z.dur+z.linger)continue;z.tk=(z.tk||0)-dt;if(z.tk>0)continue;z.tk=0.5;
    for(const o of G.heroes){if(!o.local||o.dead)continue;if(G.phase!=='adv'&&z.q!==o.q)continue;if(zoneHits(z,o))hurtHero(o,(z.dmg||(z.e?z.e.bdmg:8))*0.35,0.1);}}
  G.zones=G.zones.filter(z=>z.t<z.dur+0.3+(z.linger||0));
}
/* pick a landing spot near (x,y) that the body fits in */
function freeSpot(e,x,y){
  for(let i=0;i<10;i++){if(!boxHits(x,y,e.r)&&roomId(x,y)===e.room)return [x,y];x+=(e.x-x)*0.2;y+=(e.y-y)*0.2;}
  return [e.x,e.y];
}
function leapStep(e,h,dt){
  const L=e.leap;L.t+=dt;const k=Math.min(1,L.t/L.dur);
  e.x=L.x0+(L.x1-L.x0)*k;e.y=L.y0+(L.y1-L.y0)*k;e.air=Math.sin(Math.PI*k);
  if(k>=1){e.leap=null;e.air=0;e.daze=e.type==='leaper'?0.5:0.35;fx(e.x,e.y,e.col,14,1.3);sfx('slam',audFor(h)*0.8);
    if(e.type==='boss'||e.mini){radial(e,e.hp<e.maxHp*0.5?10:8,90,e.bdmg,R()*6.28);if(h.human&&h.local)h.shake=Math.max(h.shake,0.25);}}
}
function rushStep(e,h,dt){
  e.rush-=dt;const hit=moveEntity(e,e.rvx*dt,e.rvy*dt);
  if(hit||e.rush<=0){e.rush=0;e.daze=hit?0.9:0.45;
    if(hit){fx(e.x,e.y,e.col,14,1.3);sfx('slam',audFor(h)*0.8);if(e.type==='boss'||e.mini){radial(e,e.hp<e.maxHp*0.5?10:7,88,e.bdmg,R()*6.28);if(h.human&&h.local)h.shake=0.3;}}}
}
function startLeap(e,h,tele,flight,zr,zdmg){
  const [tx,ty]=freeSpot(e,h.x,h.y);e.leapTo={x:tx,y:ty,flight};
  addZone(e,tx,ty,zr,tele+flight,zdmg,e.col,'land');
  teleStart(e,tele,'circle',Math.atan2(ty-e.y,tx-e.x),zr,0,false);e.teleX=tx;e.teleY=ty;atkStart(e,'leap');sfx('charge',audFor(h)*0.6);
}
function beginLeap(e){const L=e.leapTo;if(!L)return;e.leap={t:0,dur:L.flight,x0:e.x,y0:e.y,x1:L.x,y1:L.y};e.leapTo=null;}
/* boss and mini-boss attack patterns, each with a telegraph:
   ring, fan (aimed cone), summon, spiral, charge (line), volley (aimed bursts), cross (rotating 4-way),
   slam (circle around the body), leap (jump onto the hero's spot), pools (ground circles), rain (many small circles), spin (whirlwind) */
const BOSS_PATS=[
  ['ring','fan','summon','ring','slam'],
  ['ring','fan','pools','summon','fan'],
  ['ring','fan','spin','summon','fan','charge'],
  ['ring','volley','fan','summon','rain','volley'],
  ['ring','charge','fan','summon','leap','charge'],
  ['spiral','fan','pools','ring','summon','spiral','volley'],
  ['ring','charge','spiral','fan','leap','cross','summon','rain','volley'],
];
const MINI_PATS={brute:['slam','charge','ring','leap'],warlock:['pools','ring','summon','spiral'],deadeye:['fan','volley','rain','fan'],blademaster:['spin','charge','slam','cross']};
const PAT_VIS={ring:0,fan:1,summon:2,spiral:0,charge:1,volley:1,cross:0,slam:0,leap:0,pools:2,rain:2,spin:0};
const PAT_ATK={ring:'cast',fan:'shoot',summon:'summon',spiral:'spin',charge:'charge',volley:'shoot',cross:'spin',slam:'slam',leap:'leap',pools:'cast',rain:'cast',spin:'spin'};
const PAT_TELE={charge:0.8,slam:0.75,leap:0.6,spin:0.55};
function patAct(e,h,dt,d,ux,uy,spawned){
  const boss=e.type==='boss',p2=e.hp<e.maxHp*0.5,late=boss&&G.floor>=4;
  const PL=boss?BOSS_PATS[clamp(G.floor-1,0,BOSS_PATS.length-1)]:MINI_PATS[e.type];
  const kite=!boss&&(e.type==='warlock'||e.type==='deadeye');
  if(e.daze>0)e.daze-=dt;
  if(e.spin>0){
    e.spin-=dt;moveEntity(e,ux*e.speed*1.5*dt,uy*e.speed*1.5*dt);e.spinA=(e.spinA||0)+dt*7;e.spinFT=(e.spinFT||0)-dt;
    if(e.spinFT<=0){e.spinFT=boss?0.13:0.17;for(let k=0;k<2;k++)enemyShot(e,e.spinA+k*Math.PI,92,e.bdmg*0.8,true);}
    if(e.spin<=0){e.spin=0;e.daze=0.5;}
  }
  else if(!(e.daze>0)&&!(e.tele>0&&(e.patK==='charge'||e.patK==='slam'||e.patK==='leap'))){
    if(kite){const m=d<95?-1:(d>150?1:0);moveEntity(e,(ux*m-uy*0.5*e.strafe)*e.speed*dt,(uy*m+ux*0.5*e.strafe)*e.speed*dt);if(R()<0.004)e.strafe*=-1;}
    else if(d>(boss?55:42))moveEntity(e,ux*e.speed*dt,uy*e.speed*dt);
  }
  if(e.burst){const B=e.burst;B.t-=dt;
    while(e.burst&&B.t<=0){
      const base=B.aim?Math.atan2(h.y-e.y,h.x-e.x):B.a;
      for(let k=0;k<B.arms;k++)enemyShot(e,base+k*Math.PI*2/B.arms,B.sp,e.bdmg,k>0);
      B.a+=B.da;B.n--;B.t+=B.gap;if(B.n<=0)e.burst=null;}}
  e.patT-=dt;
  const busy=()=>e.tele>0||e.burst||e.rush>0||e.leap||e.spin>0||e.leapTo;
  if(!busy()&&e.patT<=0.6){
    e.pi=(e.pi+1)%PL.length;let k=PL[e.pi];
    if(k==='summon'&&!boss&&G.enemies.filter(m=>m.minionOf===e&&!m.dead).length>=2)k='ring';
    e.patK=k;e.nextPat=PAT_VIS[k];atkStart(e,PAT_ATK[k]);
    const td=PAT_TELE[k]||0.6,aim=Math.atan2(h.y-e.y,h.x-e.x);
    if(k==='leap'){startLeap(e,h,td,0.55,boss?36:30,e.bdmg*2.4);e.patK='leap';e.nextPat=0;}
    else if(k==='charge')teleStart(e,td,'line',aim,220,0,false);
    else if(k==='slam')teleStart(e,td,'circle',aim,boss?54:46,0,true);
    else if(k==='fan'||k==='volley')teleStart(e,td,'cone',aim,150,0.8,true);
    else teleStart(e,td,'circle',aim,e.r+40,0,true);
    e.patT=Math.max(e.patT,td);sfx('charge',audFor(h)*0.8);}
  if(e.tele>0){e.tele-=dt;if(e.patK==='charge'||e.patK==='volley'||e.patK==='fan')e.teleA+=clamp(angDiff(e.teleA,Math.atan2(h.y-e.y,h.x-e.x)),-1.2*dt,1.2*dt);}
  if(e.patT>0||e.burst||e.rush>0||e.leap||e.spin>0)return;
  const k=e.patK||'ring',a=e.teleA===undefined?Math.atan2(h.y-e.y,h.x-e.x):e.teleA;
  e.pat=k;e.tele=0;e.teleObj=null;sfx(boss?'bossShot':'pew',audFor(h));
  let rest=boss?(p2?1.05:1.45):(p2?1.25:1.6);if(late)rest*=0.92;
  if(k==='ring')radial(e,boss?(p2?16:12)+(late?2:0):(p2?12:10),82+(late?8:0),e.bdmg,R()*6.28);
  else if(k==='fan'){const n=boss?(p2?5:3)+(G.floor>=6?2:0):(e.type==='deadeye'?(p2?7:5):(p2?5:3));for(let i=0;i<n;i++)enemyShot(e,a+(i-(n-1)/2)*0.2,125,e.bdmg,i>0);}
  else if(k==='summon'){
    const alive=G.enemies.filter(m=>m.minionOf===e&&!m.dead).length+spawned.filter(m=>m.minionOf===e).length;
    if(alive<3){for(let i=0;i<2;i++)makeAdd(e,G.floor>=4&&i===1&&p2?'shooter':(G.floor>=3&&i===1&&boss?'bomber':'grunt'),spawned);}
    else radial(e,10,95,e.bdmg,R()*6.28);
  }
  else if(k==='spiral'){e.burst={n:p2?22:16,gap:0.07,t:0,a:R()*6.28,da:0.42*(R()<0.5?1:-1),arms:boss?2:3,sp:92,aim:false};rest+=0.3;}
  else if(k==='charge'){const sp=boss?(p2?270:235):(p2?250:225);e.rush=0.55;e.rvx=Math.cos(a)*sp;e.rvy=Math.sin(a)*sp;rest+=0.5;}
  else if(k==='volley'){e.burst={n:p2?6:4,gap:0.16,t:0,a:0,da:0,arms:1,sp:155,aim:true};}
  else if(k==='cross'){e.burst={n:p2?12:9,gap:0.11,t:0,a:R()*6.28,da:0.14*(R()<0.5?1:-1),arms:4,sp:100,aim:false};rest+=0.2;}
  else if(k==='slam'){const R2=e.teleR||46;G.booms.push({x:e.x,y:e.y,r:R2,t:0,col:e.col});sfx('slam',audFor(h));
    areaHurt(e,h,e.x,e.y,R2,e.bdmg*2.2,0.4);if(G.phase==='adv')advNetEv([4,Math.round(e.x),Math.round(e.y),Math.round(R2),e.col]);
    if(p2||boss)radial(e,8,80,e.bdmg,R()*6.28);if(h.human&&h.local)h.shake=Math.max(h.shake,0.25);}
  else if(k==='leap'){beginLeap(e);rest+=0.3;}
  else if(k==='pools'){const n=boss?(p2?5:3):(p2?4:3);addZone(e,h.x,h.y,24,0.95,e.bdmg*1.8,'#7b2cbf','pool');for(let i=1;i<n;i++){const an=R()*6.28,rr=rand(30,70);addZone(e,h.x+Math.cos(an)*rr,h.y+Math.sin(an)*rr,24,0.95+i*0.12,e.bdmg*1.8,'#7b2cbf','pool');}}
  else if(k==='rain'){const n=p2?9:6;for(let i=0;i<n;i++){const an=R()*6.28,rr=i===0?0:rand(18,85);addZone(e,h.x+Math.cos(an)*rr,h.y+Math.sin(an)*rr,16,0.7+i*0.09,e.bdmg*1.3,'#e9c46a','rain');}rest+=0.2;}
  else if(k==='spin'){e.spin=p2?1.4:1.1;e.spinFT=0;rest+=0.3;}
  e.patT=rest;
}
/* the regular monsters: every attack starts with a readable wind-up */
const AI={
  grunt(e,h,dt,d,ux,uy){
    if(e.tele>0){e.tele-=dt;moveEntity(e,ux*e.speed*0.25*dt,uy*e.speed*0.25*dt);
      if(e.tele<=0){e.tele=0;if(d<e.r+h.r+13&&Math.abs(angDiff(e.teleA,Math.atan2(h.y-e.y,h.x-e.x)))<1.4)hurtHero(h,e.cdmg*1.3,0.35);e.cd=0.75;}return;}
    moveEntity(e,ux*e.speed*dt,uy*e.speed*dt);e.cd-=dt;
    if(d<e.r+h.r+9&&e.cd<=0){teleStart(e,0.3,'cone',Math.atan2(h.y-e.y,h.x-e.x),e.r+14,1.6,false);atkStart(e,'melee');}
  },
  shooter(e,h,dt,d,ux,uy,dx,dy){
    const m=d<75?-1:(d>125?1:0);
    moveEntity(e,(ux*m-uy*0.4*e.strafe)*e.speed*dt,(uy*m+ux*0.4*e.strafe)*e.speed*dt);
    e.fireT-=dt;const w=e.fireT<0.3;if(w&&!e.warn)atkStart(e,'shoot');e.warn=w;
    if(e.fireT<=0){if(los(e.x,e.y,h.x,h.y))enemyShot(e,Math.atan2(dy,dx),130,e.bdmg);e.fireT=rand(1.4,1.9);}
  },
  archer(e,h,dt,d,ux,uy,dx,dy){
    const m=d<85?-1:(d>150?1:0),w=e.fireT<0.5;
    if(!w)moveEntity(e,(ux*m-uy*0.45*e.strafe)*e.speed*dt,(uy*m+ux*0.45*e.strafe)*e.speed*dt);
    e.fireT-=dt;
    if(w&&!e.warn){atkStart(e,'shoot');e.teleA=Math.atan2(dy,dx);e.teleKind='fan';e.teleArc=0.42;e.teleR=150;}
    e.warn=e.fireT<0.5;if(e.warn)e.teleA+=clamp(angDiff(e.teleA,Math.atan2(dy,dx)),-1.5*dt,1.5*dt);
    if(e.fireT<=0){if(los(e.x,e.y,h.x,h.y))for(let i=-1;i<=1;i++)enemyShot(e,e.teleA+i*0.21,120,e.bdmg*0.8,i!==0);e.fireT=rand(2,2.6);e.warn=false;}
  },
  charger(e,h,dt,d,ux,uy,dx,dy){
    if(e.daze>0){e.daze-=dt;return;}
    if(e.tele>0){e.tele-=dt;if(e.tele>e.teleDur*0.35)e.teleA+=clamp(angDiff(e.teleA,Math.atan2(dy,dx)),-2.2*dt,2.2*dt);
      if(e.tele<=0){e.tele=0;const sp=250+8*G.floor;e.rush=0.5;e.rvx=Math.cos(e.teleA)*sp;e.rvy=Math.sin(e.teleA)*sp;}return;}
    const m=d>105?1:(d<55?-0.6:0);moveEntity(e,(ux*m-uy*0.3*e.strafe)*e.speed*dt,(uy*m+ux*0.3*e.strafe)*e.speed*dt);
    e.cd-=dt;if(e.cd<=0&&d<150&&los(e.x,e.y,h.x,h.y)){teleStart(e,0.65,'line',Math.atan2(dy,dx),140,0,false);atkStart(e,'charge');sfx('charge',audFor(h)*0.6);e.cd=rand(2.4,3.2);}
  },
  caster(e,h,dt,d,ux,uy,dx,dy){
    if(e.tele>0){e.tele-=dt;if(e.tele<=0){e.tele=0;addZone(e,h.x,h.y,26,0.95,e.bdmg*1.7,'#9d4edd','pool');
      if(G.floor>=4){const an=R()*6.28;addZone(e,h.x+Math.cos(an)*34,h.y+Math.sin(an)*34,26,1.1,e.bdmg*1.7,'#9d4edd','pool');}e.cd=rand(2.8,3.6);}return;}
    const m=d<100?-1:(d>160?1:0);moveEntity(e,(ux*m-uy*0.4*e.strafe)*e.speed*dt,(uy*m+ux*0.4*e.strafe)*e.speed*dt);
    e.cd-=dt;if(e.cd<=0&&d<230&&los(e.x,e.y,h.x,h.y)){teleStart(e,0.45,'cast',Math.atan2(dy,dx),0,0,false);atkStart(e,'cast');}
  },
  bomber(e,h,dt,d,ux,uy){
    if(e.fuse>0){e.fuse-=dt;e.tele=Math.max(0.001,e.fuse);
      if(e.fuse<=0){e.dead=true;e.exploded=true;e.tele=0;G.booms.push({x:e.x,y:e.y,r:36,t:0,col:'#ff4d00'});sfx('boom',audFor(h));fx(e.x,e.y,'#ff7b39',20,1.6);
        areaHurt(e,h,e.x,e.y,36,e.cdmg*2.4,0.4);if(G.phase==='adv')advNetEv([4,Math.round(e.x),Math.round(e.y),36,'#ff4d00']);if(h.human&&h.local)h.shake=Math.max(h.shake,0.2);}return;}
    moveEntity(e,ux*e.speed*dt,uy*e.speed*dt);
    if(d<e.r+h.r+16){e.fuse=0.7;teleStart(e,0.7,'circle',0,36,0,true);atkStart(e,'slam');sfx('charge',audFor(h)*0.6);}
  },
  guard(e,h,dt,d,ux,uy,dx,dy){
    const want=Math.atan2(dy,dx);
    if(e.tele>0){e.tele-=dt;
      if(e.tele<=0){e.tele=0;G.booms.push({x:e.x+Math.cos(e.face)*18,y:e.y+Math.sin(e.face)*18,r:22,t:0,col:'#cfd8e3'});sfx('slam',audFor(h)*0.6);
        if(d<e.r+h.r+30&&Math.abs(angDiff(e.face,want))<0.95)hurtHero(h,e.cdmg*1.5,0.4);e.cd=1.5;e.daze=0.35;}return;}
    if(e.daze>0){e.daze-=dt;return;}
    e.face+=clamp(angDiff(e.face,want),-1.5*dt,1.5*dt);
    if(d>e.r+h.r+10)moveEntity(e,Math.cos(e.face)*e.speed*dt,Math.sin(e.face)*e.speed*dt);
    e.cd-=dt;if(e.cd<=0&&d<e.r+h.r+24&&Math.abs(angDiff(e.face,want))<0.8){teleStart(e,0.55,'cone',e.face,32,1.9,false);atkStart(e,'slam');}
  },
  leaper(e,h,dt,d,ux,uy,dx,dy){
    if(e.daze>0){e.daze-=dt;return;}
    if(e.tele>0){e.tele-=dt;if(e.tele<=0){e.tele=0;beginLeap(e);}return;}
    const m=d>95?1:(d<60?-0.7:0);moveEntity(e,(ux*m-uy*0.5*e.strafe)*e.speed*dt,(uy*m+ux*0.5*e.strafe)*e.speed*dt);
    e.cd-=dt;if(e.cd<=0&&d<170&&los(e.x,e.y,h.x,h.y)){startLeap(e,h,0.45,0.5,24,e.cdmg*1.6);e.cd=rand(2.8,3.6);}
  },
  summoner(e,h,dt,d,ux,uy,dx,dy,spawned){
    if(e.tele>0){e.tele-=dt;if(e.tele<=0){e.tele=0;for(let i=0;i<2;i++)makeAdd(e,'grunt',spawned);e.cd=rand(4.2,5);}return;}
    const m=d<130?-1:(d>185?1:0);moveEntity(e,(ux*m-uy*0.35*e.strafe)*e.speed*dt,(uy*m+ux*0.35*e.strafe)*e.speed*dt);
    e.cd-=dt;
    if(e.cd<=0){const n=G.enemies.filter(m2=>m2.minionOf===e&&!m2.dead).length;
      if(n<3){teleStart(e,0.8,'circle',0,e.r+22,0,true);e.nextPat=2;atkStart(e,'summon');sfx('charge',audFor(h)*0.5);}
      else{if(los(e.x,e.y,h.x,h.y)){atkStart(e,'cast');enemyShot(e,Math.atan2(dy,dx),105,e.bdmg);}e.cd=1.7;}}
  },
  elite(e,h,dt,d,ux,uy){
    moveEntity(e,ux*e.speed*(e.tele>0?0.3:1)*dt,uy*e.speed*(e.tele>0?0.3:1)*dt);e.fireT-=dt;
    if(!e.tele&&e.fireT<=0.5){teleStart(e,0.5,'circle',0,e.r+30,0,true);e.nextPat=0;atkStart(e,'spin');}
    if(e.tele>0)e.tele-=dt;
    if(e.fireT<=0){radial(e,8,105,e.bdmg,R()*6.28);e.fireT=2.8;e.tele=0;e.teleObj=null;}
  },
};
function calmDown(e){
  e.tele=0;e.teleObj=null;e.rush=0;e.spin=0;e.burst=null;e.warn=false;e.fuse=0;if(e.mv){e.mv=null;e.moveK='';e.restT=1;}
  if(e.leap){e.x=e.leap.x1;e.y=e.leap.y1;e.leap=null;e.air=0;}e.leapTo=null;
}
function updateEnemies(dt){
  const spawned=[],act=[[],[],[],[]];
  for(const e of G.enemies){
    if(e.dead)continue;
    e.hitFlash=Math.max(0,e.hitFlash-dt);e.thornT=Math.max(0,e.thornT-dt);
    if(e.kx||e.ky){moveEntity(e,e.kx*dt,e.ky*dt);const k=Math.exp(-10*dt);e.kx*=k;e.ky*=k;if(Math.abs(e.kx)+Math.abs(e.ky)<4)e.kx=e.ky=0;}
    const adv=G.phase==='adv',h=adv?advEnemyTarget(e,dt):G.heroes[e.q];
    if(adv&&!h){e.active=false;if(e.tele>0||e.rush>0||e.leap||e.spin>0||e.fuse>0||e.leapTo)calmDown(e);const hx=e.hx-e.x,hy=e.hy-e.y,hd=Math.hypot(hx,hy);if(hd>3)moveEntity(e,hx/hd*e.speed*0.6*dt,hy/hd*e.speed*0.6*dt);continue;}
    if(h.cine){e.active=roomId(h.x,h.y)===e.room;continue;}
    const dx=h.x-e.x,dy=h.y-e.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
    const engaged=adv||(!h.dead&&!h.finished&&(h.shadowT<=0||e.type==='boss'||e.mini)&&roomId(h.x,h.y)===e.room);
    e.active=adv||(!h.dead&&!h.finished&&roomId(h.x,h.y)===e.room);
    if(!engaged){
      if(e.tele>0||e.rush>0||e.leap||e.spin>0||e.fuse>0||e.leapTo)calmDown(e);
      const hx=e.hx-e.x,hy=e.hy-e.y,hd=Math.hypot(hx,hy);if(hd>3&&!e.active)moveEntity(e,hx/hd*e.speed*0.5*dt,hy/hd*e.speed*0.5*dt);continue;}
    act[adv?0:e.q].push(e);
    /* safety net: a monster shoved out of its room drifts back instead of holding the doors shut */
    if(!adv&&roomId(e.x,e.y)!==e.room&&!e.leap){e.outT=(e.outT||0)+dt;if(e.outT>2.5){e.x=e.hx;e.y=e.hy;e.outT=0;calmDown(e);}}else e.outT=0;
    if(e.frozen>0){e.frozen-=dt;e.tele=Math.max(0,(e.tele||0));if(!(e.type==='boss'||e.mini))continue;}
    if((e.type==='boss'||e.mini)&&useKits())bossAct(e,h,dt,d,ux,uy,spawned);
    else if(e.leap)leapStep(e,h,dt);
    else if(e.rush>0&&e.type!=='boss'&&!e.mini)rushStep(e,h,dt);
    else if(e.type==='boss'||e.mini){if(e.rush>0)rushStep(e,h,dt);else patAct(e,h,dt,d,ux,uy,spawned);}
    else if(e.leapTo&&!(e.tele>0))beginLeap(e);
    else if(AI[e.type])AI[e.type](e,h,dt,d,ux,uy,dx,dy,spawned);
    if(e.dead)continue;
    if(e.type!=='guard')e.face=Math.atan2(h.y-e.y,h.x-e.x);
    if(adv)advContact(e,h);
    else if(e.type!=='grunt'&&!(e.air>0.3)&&Math.hypot(h.x-e.x,h.y-e.y)<e.r+h.r){
      hurtHero(h,e.cdmg*(e.rush>0?1.6:(e.spin>0?1.3:1)),0.5);
      if(h.stats.thorns&&e.thornT<=0){e.thornT=0.5;damageEnemy(e,h.stats.thorns,h,false);}
      if(e.type!=='boss'&&!e.mini){const pd=Math.hypot(e.x-h.x,e.y-h.y)||1;moveEntity(e,(e.x-h.x)/pd*2,(e.y-h.y)/pd*2);}
    } else if(e.type==='grunt'&&h.stats.thorns&&e.thornT<=0&&Math.hypot(h.x-e.x,h.y-e.y)<e.r+h.r+1){e.thornT=0.5;damageEnemy(e,h.stats.thorns,h,false);}
  }
  for(const m of spawned){if(G.adv&&G.phase==='adv'){m.id=G.adv.eSeq++;G.adv.eMap.set(m.id,m);}G.enemies.push(m);}
  for(const l of act)if(l.length>1)separate(l);
}

/* ---------- rooms, keys and the boss gate ---------- */
function roomAlive(k,id){for(const e of G.enemies)if(!e.dead&&e.q===k&&e.room===id)return true;return false;}
function roomClear(c){return !roomAlive(c.q,c.room);}
function deepInside(h,id){const [x0,y0,x1,y1]=roomRect(id),m=T*1.1;return h.x>x0+m&&h.x<x1-m&&h.y>y0+m&&h.y<y1-m;}
function doorsBusy(k,rm){
  for(const t of rm.doors){const tx=(t%N)*T,ty=((t/N)|0)*T;
    for(const e of G.enemies){if(e.dead||e.q!==k)continue;if(e.x+e.r>tx&&e.x-e.r<tx+T&&e.y+e.r>ty&&e.y-e.r<ty+T)return true;}}
  return false;
}
function updateRooms(k,dt){
  const qs=G.QS[k],h=G.heroes[k];if(!qs)return;
  if(qs.locked){
    const L=qs.locked;qs.lockT+=dt;const alive=roomAlive(k,L.id);
    if(!alive||h.dead||roomId(h.x,h.y)!==L.id||qs.lockT>90){
      qs.locked=null;applyDoorState(k);sfx('open',audFor(h));
      if(!alive&&!L.cleared){L.cleared=true;roomCleared(h,L);}
    }
    return;
  }
  if(h.dead||h.finished)return;
  const rm=qs.byId.get(roomId(h.x,h.y));
  if(!rm||rm.kind==='spawn'||rm.cleared)return;
  if(roomAlive(k,rm.id)){if(deepInside(h,rm.id)&&!doorsBusy(k,rm)){qs.locked=rm;qs.lockT=0;applyDoorState(k);addText(h.x,h.y-18,'The doors slam shut','#ff8a93',1.3);sfx('door',audFor(h));}}
  else{rm.cleared=true;roomCleared(h,rm);}
}
function roomCleared(h,rm){
  if(rm.kind==='boss')return;
  addText(rm.x,rm.y-10,'Room cleared','#80ed99',1.4);
  const qs=G.QS[h.q];
  if(qs&&h.local){qs.tier=(qs.tier||0)+1;for(const e of G.enemies)if(!e.dead&&e.q===h.q&&!e.active&&e.room!==rm.id)setTier(e,qs.tier);}
  if(h.local)gainXp(h,2);
  if(h.stats.clearHeal){const a=Math.min(h.stats.clearHeal,h.maxHpNow-h.hp);if(a>0){h.hp+=a;addText(h.x,h.y-26,'+'+Math.round(a)+' HP','#80ed99');}}
  if(rm.key){h.keys++;G.keyFx.push({x:rm.x,y:rm.y,h:h.id,t:0});addText(h.x,h.y-18,`Key ${Math.min(h.keys,KEYS_NEEDED)}/${KEYS_NEEDED}`,'#ffd166',1.8);sfx('key',audFor(h));fx(rm.x,rm.y,'#ffd166',16,1.2);checkGate(h);}
}
function checkGate(h){
  const qs=G.QS[h.q];if(!qs||qs.gateOpen||h.keys<KEYS_NEEDED)return;
  qs.gateOpen=true;applyDoorState(h.q);addText(h.x,h.y-30,'The boss gate opens','#ffd166',2);sfx('gate',audFor(h));
}

/* ---------- bots ---------- */
function steer(h,gx,gy){
  const d=Math.hypot(gx-h.x,gy-h.y);
  if(d<1)return [0,0];
  if(d<110&&losWide(h.x,h.y,gx,gy,h.r+1))return [(gx-h.x)/d,(gy-h.y)/d];
  const f=flowField(tileIdx(gx,gy)),tx=Math.floor(h.x/T),ty=Math.floor(h.y/T),ci=ty*N+tx;
  if(f[ci]<=0)return [(gx-h.x)/d,(gy-h.y)/d];
  let best=-1,bv=f[ci];
  for(const [dx,dy] of DIRS8){const nx=tx+dx,ny=ty+dy;if(solidT(nx,ny))continue;if(dx&&dy&&(solidT(tx+dx,ty)||solidT(tx,ty+dy)))continue;const v=f[ny*N+nx];if(v>=0&&v<bv){bv=v;best=ny*N+nx;}}
  if(best<0)return [0,0];
  const cx=(best%N+0.5)*T,cy=(Math.floor(best/N)+0.5)*T,l=Math.hypot(cx-h.x,cy-h.y)||1;
  return [(cx-h.x)/l,(cy-h.y)/l];
}
function botDodge(h,filter){
  if(h.dashCdT>0)return null;
  const bit=1<<h.id;
  for(const p of G.projs){
    if(!filter(p)||(p.rolled&bit))continue;
    const rx=h.x-p.x,ry=h.y-p.y,vv=p.vx*p.vx+p.vy*p.vy;if(!vv)continue;
    const t=(rx*p.vx+ry*p.vy)/vv;if(t<0||t>0.32)continue;
    const cx=p.x+p.vx*t-h.x,cy=p.y+p.vy*t-h.y;if(Math.hypot(cx,cy)>h.r+p.r+5)continue;
    p.rolled|=bit;
    if(R()<(h.persona||PERSONAS.balanced).dodge){const vl=Math.sqrt(vv);let px=-p.vy/vl,py=p.vx/vl;if(px*-cx+py*-cy<0){px=-px;py=-py;}return [px,py];}
  }
  return null;
}
function unstick(h,dt,mx,my,allowStill){
  h.stuckT+=dt;
  if(h.stuckT>1.2){if(!allowStill&&Math.hypot(h.x-h.lastX,h.y-h.lastY)<8){h.jitterT=0.35;const a=R()*Math.PI*2;h.jx=Math.cos(a);h.jy=Math.sin(a);}h.stuckT=0;h.lastX=h.x;h.lastY=h.y;}
  if(h.jitterT>0){h.jitterT-=dt;return [h.jx,h.jy];}
  return [mx,my];
}
function planRoute(h){
  const qs=G.QS[h.q],p=h.persona||PERSONAS.balanced,route=[];
  let need=Math.max(0,KEYS_NEEDED-h.keys);
  if(h.rune&&need>0&&R()<p.rune){route.push({kind:'rune',ref:h.rune});need--;}
  const side=qs.rooms.filter(rm=>rm.key).sort((a,b)=>(a.depth*10+a.rootIdx*3)-(b.depth*10+b.rootIdx*3));
  let picks;
  if(p===PERSONAS.looter)picks=side.slice();
  else if(p===PERSONAS.balanced){picks=side.filter(rm=>rm.hasChest).slice(0,2);for(const rm of side)if(picks.length<need&&!picks.includes(rm))picks.push(rm);if(picks.length<3&&R()<0.5){const x=side.find(rm=>!picks.includes(rm));if(x)picks.push(x);}}
  else picks=side.slice(0,need);
  picks.sort((a,b)=>a.rootIdx-b.rootIdx||a.branch-b.branch||a.depth-b.depth);
  for(const rm of picks)route.push({kind:'room',ref:rm});
  route.push({kind:'boss'});
  h.route=route;h.ri=0;
}
function nearestKeyRoom(h){
  const qs=G.QS[h.q],ti=tileIdx(h.x,h.y);let best=null,bd=1e9;
  for(const rm of qs.rooms){if(!rm.key||rm.cleared)continue;const d=flowField(tileIdx(rm.x,rm.y))[ti];if(d>=0&&d<bd){bd=d;best=rm;}}
  return best;
}
const FOE_PRIO={shooter:-18,archer:-15,summoner:-30,bomber:-22,caster:-10,guard:35};
/* bots step out of ground circles, slam radii and guard swings they have noticed */
function dangerDir(h,foes){
  let px=0,py=0,urgent=false,any=false;const bit=1<<h.id,p=h.persona||PERSONAS.balanced;
  const away=(x,y,w,left)=>{let dx=h.x-x,dy=h.y-y,l=Math.hypot(dx,dy);if(l<0.5){dx=Math.cos(h.id);dy=Math.sin(h.id);l=1;}px+=dx/l*w;py+=dy/l*w;any=true;if(left<0.22)urgent=true;};
  for(const z of G.zones){if(z.done||(G.phase!=='adv'&&z.q!==h.q))continue;if(Math.hypot(h.x-z.x,h.y-z.y)>z.r+h.r+5)continue;
    if(!(z.seen&bit)){z.seen=(z.seen||0)|bit;if(R()>p.dodge+0.35)z.ign=(z.ign||0)|bit;}
    if(z.ign&bit)continue;away(z.x,z.y,1,z.dur-z.t);}
  for(const e of foes){if(!(e.tele>0)||!e.teleR)continue;
    if(e.teleKind==='circle'&&e.teleObj&&((e.patK==='slam'&&(e.type==='boss'||e.mini))||e.fuse>0)&&Math.hypot(h.x-e.x,h.y-e.y)<e.teleR+h.r+5)away(e.x,e.y,1.2,e.tele);
    else if(e.teleKind==='cone'&&e.teleArc&&Math.hypot(h.x-e.x,h.y-e.y)<e.teleR+e.r+h.r+4&&Math.abs(angDiff(e.teleA,Math.atan2(h.y-e.y,h.x-e.x)))<e.teleArc/2+0.2)away(e.x,e.y,1,e.tele);}
  if(!any)return null;const l=Math.hypot(px,py)||1;return [px/l,py/l,urgent];
}
function botFight(h,dt,foes,dodgeFilter,ring,box){
  if(!foes.length)return {mx:0,my:0,dash:false,atk:false};
  let t=null,bd=1e9;
  for(const e of foes){const d=Math.hypot(e.x-h.x,e.y-h.y)+(los(h.x,h.y,e.x,e.y)?0:90)+(FOE_PRIO[e.type]||0);if(d<bd){bd=d;t=e;}}
  const s=h.stats,melee=CLASSES[h.cls].atk==='melee',dx=t.x-h.x,dy=t.y-h.y,d=Math.hypot(dx,dy)||1,see=los(h.x,h.y,t.x,t.y);
  /* ranged bots lead moving targets (imperfectly), like a decent human would */
  if(h.tgt!==t){h.tgt=t;h.tvx=h.tvy=0;}else if(dt>0){const k=Math.min(1,dt*8);h.tvx+=((t.x-h.tlx)/dt-h.tvx)*k;h.tvy+=((t.y-h.tly)/dt-h.tvy)*k;}
  h.tlx=t.x;h.tly=t.y;
  if(!melee&&s.projSpeed>0){const lt=d/s.projSpeed*(h.leadK||0.75);h.heading=Math.atan2(dy+h.tvy*lt,dx+h.tvx*lt);if(h.atkT<=0)h.leadK=rand(0.45,1.05);}
  else h.heading=Math.atan2(dy,dx);
  h.orbitFlipT-=dt;if(h.orbitFlipT<=0||(h.bumped&&R()<0.08)){h.orbitDir*=-1;h.orbitFlipT=rand(1.4,3.2);}
  let mx,my;
  if(!see)[mx,my]=steer(h,t.x,t.y);
  else if(melee&&d>t.r+s.range*0.75){mx=dx/d;my=dy/d;}
  else{
    let want=melee?t.r+s.range*0.55:clamp(s.range*0.55,55,135)+t.r;
    if(box&&!melee)want=Math.min(want,t.type==='boss'?78:66);
    const tMelee=t.type?t.type!=='shooter':CLASSES[t.cls].atk==='melee',flee=!melee&&tMelee&&d<want*0.6;
    const a=Math.atan2(h.y-t.y,h.x-t.x)+h.orbitDir*(t.type==='guard'?1.4:(melee?0.9:(flee?0.35:0.6)));
    /* ranged duelists break away from a melee rush with their dash */
    if(flee&&!box&&h.dashCdT<=0&&d<t.r+40&&R()<0.05){const ax=Math.cos(a),ay=Math.sin(a);return {mx:ax,my:ay,dash:true,atk:see&&d-t.r<=s.range};}
    let gx=t.x+Math.cos(a)*want,gy=t.y+Math.sin(a)*want;
    if(box){const m=h.r+5;gx=clamp(gx,box[0]+m,box[2]-m);gy=clamp(gy,box[1]+m,box[3]-m);}
    mx=gx-h.x;my=gy-h.y;const l=Math.hypot(mx,my);
    if(l<2){mx=-dy/d*h.orbitDir;my=dx/d*h.orbitDir;}else{mx/=l;my/=l;}
  }
  for(const c of foes){
    if(!c.type||!((c.tele>0&&c.teleKind==='line')||c.rush>0))continue;
    /* sidestep a telegraphed charge */
    const ca=c.rush>0?Math.atan2(c.rvy,c.rvx):c.teleA,cx=Math.cos(ca),cy=Math.sin(ca),rx=h.x-c.x,ry=h.y-c.y,along=rx*cx+ry*cy,off=-rx*cy+ry*cx;
    if(along>-10&&Math.abs(off)<c.r+h.r+14){const sg=off>=0?1:-1;mx=-cy*sg;my=cx*sg;if(c.rush>0&&h.dashCdT<=0&&along<70)return {mx,my,dash:true,atk:false};}
  }
  if(t.type){const dz=dangerDir(h,foes);if(dz){mx=dz[0];my=dz[1];if(dz[2]&&h.dashCdT<=0&&R()<0.5)return {mx,my,dash:true,atk:false};}}
  if(ring){const dc=Math.hypot(h.x-W/2,h.y-W/2)||1;if(dc>ring-40){mx=(W/2-h.x)/dc;my=(W/2-h.y)/dc;}}
  [mx,my]=unstick(h,dt,mx,my,false);
  const atk=see&&d-t.r<=s.range*(melee?0.92:0.95);
  const dg=botDodge(h,dodgeFilter);
  if(dg)return {mx:dg[0],my:dg[1],dash:true,atk};
  /* gap closers: melee classes dash into a target that is a little out of reach */
  if(melee&&see&&h.dashCdT<=0&&d-t.r>s.range*0.9&&d-t.r<s.range+55*s.dashDist&&R()<0.05)return {mx:dx/d,my:dy/d,dash:true,atk};
  return {mx,my,dash:false,atk};
}
function botPickup(h,rid){
  const bit=1<<h.id;let best=null,bd=130;
  for(const p of G.pickups){if(p.taken||p.q!==h.q||p.big||(p.skip&bit))continue;if(p.kind==='heal'&&h.hp>h.maxHpNow*0.75)continue;
    if(roomId(p.x,p.y)!==rid)continue;const d=Math.hypot(p.x-h.x,p.y-h.y);if(d<bd){bd=d;best=p;}}
  if(best){if(h.pickRef!==best){h.pickRef=best;h.pickT=0;}h.pickT+=STEP;if(h.pickT>3){best.skip=(best.skip||0)|bit;return null;}}
  return best;
}
function botRace(h,dt){
  const qs=G.QS[h.q],rid=roomId(h.x,h.y);
  const foes=G.enemies.filter(e=>!e.dead&&e.q===h.q&&e.room===rid&&e.active);
  if(foes.length){
    const L=qs.locked;
    if(L&&L.id===rid)return botFight(h,dt,foes,p=>p.team==='e'&&p.q===h.q,0,roomRect(rid));
    /* monsters only take damage once the doors are shut: walk deep into the room first */
    const rm=qs.byId.get(rid);
    if(rm){let [mx,my]=steer(h,rm.x,rm.y);[mx,my]=unstick(h,dt,mx,my,false);if(mx||my)h.heading=Math.atan2(my,mx);
      const dg=botDodge(h,p=>p.team==='e'&&p.q===h.q);if(dg&&deepInside(h,rid))return {mx:dg[0],my:dg[1],dash:true,atk:false};
      return {mx,my,dash:false,atk:false};}
  }
  const pk=botPickup(h,rid);
  if(pk){let [mx,my]=steer(h,pk.x,pk.y);[mx,my]=unstick(h,dt,mx,my,false);if(mx||my)h.heading=Math.atan2(my,mx);return {mx,my,dash:false,atk:false};}
  const done=g=>g.kind==='room'?(g.ref.cleared&&(!g.ref.hasChest||!g.ref.chest||g.ref.chest.opened)):g.kind==='rune'?g.ref.used:false;
  let g=h.route[h.ri];
  while(g&&done(g)){h.ri++;g=h.route[h.ri];}
  if(!g||(g.kind==='boss'&&!qs.gateOpen)){const rm=nearestKeyRoom(h);if(rm){h.route.splice(h.ri,0,{kind:'room',ref:rm});g=h.route[h.ri];}else g={kind:'boss'};}
  const gx=g.kind==='boss'?h.boss.hx:g.ref.x,gy=g.kind==='boss'?h.boss.hy:g.ref.y;
  let mx=0,my=0,still=false;
  if((g.kind==='rune'||g.kind==='room')&&Math.hypot(gx-h.x,gy-h.y)<3)still=true;else [mx,my]=steer(h,gx,gy);
  [mx,my]=unstick(h,dt,mx,my,still);
  if(mx||my)h.heading=Math.atan2(my,mx);
  const dg=botDodge(h,p=>p.team==='e'&&p.q===h.q);
  if(dg)return {mx:dg[0],my:dg[1],dash:true,atk:false};
  return {mx,my,dash:false,atk:false};
}

/* ---------- race loop ---------- */
function countdownStep(dt){
  if(G.intro){G.intro.t+=dt;if(G.intro.t>=G.intro.dur){G.intro=null;sfx('beep',audAll());}return true;}
  if(G.countdown>0){const c0=Math.ceil(G.countdown);G.countdown-=dt;if(G.countdown<=0){G.goT=0.8;sfx('go',audAll());}else if(Math.ceil(G.countdown)!==c0)sfx('beep',audAll());return true;}
  if(G.goT>0)G.goT-=dt;
  return false;
}
function updateRace(dt){
  updateTexts(dt);
  for(const h of G.heroes)if(!h.local)netLerp(h,dt);
  if(countdownStep(dt))return;
  G.raceTime+=dt;
  const byQ=[[],[],[],[]];for(const e of G.enemies)if(!e.dead)byQ[e.q].push(e);
  for(const h of G.heroes){
    if(!h.local)continue;
    if(h.dead){h.respawnT-=dt;if(h.respawnT<=0){h.dead=false;h.x=h.sx;h.y=h.sy;h.hp=h.maxHpNow;h.invuln=1.5;h.dashT=0;}continue;}
    if(h.cine){h.cine.t+=dt;h.invuln=Math.max(h.invuln,0.2);if(h.cine.t>=h.cine.dur)h.cine=null;continue;}
    const inp=h.human&&!autopilot?humanInput(h,dt):(h.finished?NOIN:botRace(h,dt));
    heroPhysics(h,dt,inp);
    if(h.finished){h.invuln=1;continue;}
    heroTimers(h,dt,byQ[h.q]);
    heroActions(h,dt,inp);
    if(inp.atk)tryAttack(h,byQ[h.q]);
    for(const p of G.pickups){if(p.taken||p.q!==h.q)continue;const pd=Math.hypot(p.x-h.x,p.y-h.y);
      if(!p.big&&p.kind!=='heal'&&pd<42&&pd>1){const m=Math.min(pd,170*dt);p.x+=(h.x-p.x)/pd*m;p.y+=(h.y-p.y)/pd*m;}
      if(pd<h.r+(p.big?10:7)){if(p.big&&h.hp>=h.maxHpNow)continue;takePickup(h,p);}}
    for(const c of h.chests){if(c.opened)continue;if(Math.hypot(c.x-h.x,c.y-h.y)<h.r+10){
      if(!roomClear(c)){if(!c.warnT||G.raceTime-c.warnT>1.5){c.warnT=G.raceTime;addText(c.x,c.y-14,'Clear the room first','#ffca3a',1.2);}continue;}
      c.opened=true;sfx('chest',audFor(h));const a=rollItem(c.tier===1?[0.35,0.55,0.10]:[0.8,0.2,0],h.cls,0.55);giveArtifact(h,a);addText(c.x,c.y-14,a.name,RARITY[a.rarity].c,2.4);}}
    const r=h.rune;
    if(r&&!r.used){if(Math.hypot(r.x-h.x,r.y-h.y)<11){r.hold+=dt;if(r.hold>=0.7){r.used=true;h.keys++;h.debt++;h.shortcuts++;sfx('key',audFor(h));fx(r.x,r.y,'#e056fd',24,1.4);addText(h.x,h.y-16,'Skeleton key: +1 key, +1 Debt','#ff8a93',2.4);banner(`${h.name} takes the skeleton key (+1 Debt)`,'#e056fd');checkGate(h);}}else r.hold=0;}
    updateRooms(h.q,dt);
    if(!h.bossSeen&&h.boss&&!h.boss.dead&&roomId(h.x,h.y)===h.boss.room){h.bossSeen=true;sfx('roar',audFor(h));if(!SET.skipCine)h.cine={kind:'boss',t:0,dur:2.4};}
  }
  updateEnemies(dt);updateProjs(dt);updateMinions(dt);
  G.pickups=G.pickups.filter(p=>!p.taken&&(p.t-=dt)>0);
  if(amHost()){
    assignPlaces();
    if(G.endT<0&&G.finished>=G.heroes.length-1)G.endT=1.6;
    if(G.endT<0&&G.raceTime>420)G.endT=0.01;
    if(G.endT>0){G.endT-=dt;if(G.endT<=0)endRace();}
  }
}
function progress(h){
  if(!h.local)return h.netProg;
  const b=h.boss,f=flowField(tileIdx(b.hx,b.hy)),d=f[tileIdx(h.x,h.y)];
  return h.keys*200+(b.maxHp-b.hp)/b.maxHp*1000-(d<0?999:d);
}

/* ---------- duels ---------- */
function updateDuel(dt){
  const D=G.duel;updateTexts(dt);
  for(const h of [D.a,D.b])if(!h.local)netLerp(h,dt);
  if(countdownStep(dt))return;
  if(D.endT>0){D.endT-=dt;updateProjs(dt);if(D.endT<=0&&amHost())duelResolved();return;}
  D.t+=dt;
  if(D.t>25)D.ring=300-240*Math.min(1,(D.t-25)/20);
  for(const [h,o] of [[D.a,D.b],[D.b,D.a]]){
    if(h.dead||!h.local)continue;
    const inp=h.human&&!autopilot?humanInput(h,dt):botFight(h,dt,o.dead?[]:[o],p=>p.team==='h'&&p.owner!==h.id,D.ring);
    heroPhysics(h,dt,inp);
    const tg=o.dead?[]:[o];
    heroTimers(h,dt,tg);heroActions(h,dt,inp);
    if(inp.atk)tryAttack(h,tg);
    if(D.ring&&Math.hypot(h.x-W/2,h.y-W/2)>D.ring)drainHero(h,(10+h.maxHpNow*0.05)*dt);
  }
  if(!D.a.dead&&!D.b.dead&&D.a.local&&D.b.local)separate([D.a,D.b]);
  updateProjs(dt);
  if(amHost())for(const h of [D.a,D.b])if(!h.local&&(h.dead||h.gone)&&!D.winner)duelOver(h);
}
