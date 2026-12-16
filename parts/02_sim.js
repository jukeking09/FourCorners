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
document.addEventListener('pointerlockchange',()=>{const was=locked;locked=document.pointerLockElement===gl;if(was&&!locked&&gameActive()&&ov.style.display!=='flex'&&!G.paused)openPause();});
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
    pads[slot]={lx:g.axes[0]||0,ly:g.axes[1]||0,rx:g.axes[2]||0,up:b(12),down:b(13),left:b(14),right:b(15),atk:b(2)||b(7)||b(1)};
  });
}
function humanInput(h,dt){
  const K=SET.keys,solo=G.heroes.filter(x=>x.human&&x.local).length===1,p1=h.ctrl==='p1',k=c=>keys.has(c);
  let f=0,s=0,turn=0,dash=false,atk=false;
  const read=(m,mouse)=>{if(k(m.fwd))f++;if(k(m.back))f--;
    if(mouse){if(k(m.left))s--;if(k(m.right))s++;if(k(m.sl))turn--;if(k(m.sr))turn++;}
    else{if(k(m.left))turn--;if(k(m.right))turn++;if(k(m.sl))s--;if(k(m.sr))s++;}
    if(pressed.has(m.dash))dash=true;if(k(m.atk))atk=true;};
  if(p1){read(K.p1,SET.p1Scheme==='mouse');if(mouseDown)atk=true;if(pressed.has('Mouse2'))dash=true;
    if(mouseTurn){h.heading+=mouseTurn;mouseTurn=0;}if(mousePitch){h.pitch=clamp((h.pitch||0)+mousePitch,-0.45,0.6);mousePitch=0;}}
  if(!p1||solo)read(K.p2,false);
  const p=pads[h.ctrl];
  if(p){if(Math.abs(p.ly)>0.25)f=-p.ly;if(Math.abs(p.lx)>0.25)s=p.lx;if(Math.abs(p.rx)>0.2)turn=p.rx;if(p.up)f=1;if(p.down)f=-1;if(p.left)turn=-1;if(p.right)turn=1;if(p.atk)atk=true;}
  if(pressed.has('Pad_'+h.ctrl))dash=true;
  if(p1){const t=touchInput(h);if(t){if(t.stick){f=t.f;s=t.s;}if(t.atk)atk=true;if(t.dash)dash=true;if(t.turn)h.heading+=t.turn;if(t.pitch)h.pitch=clamp((h.pitch||0)+t.pitch,-0.45,0.6);}}
  f=clamp(f,-1,1);s=clamp(s,-1,1);turn=clamp(turn,-1,1);
  h.heading+=turn*2.7*dt;
  const c=Math.cos(h.heading),sn=Math.sin(h.heading),mx=c*f-sn*s,my=sn*f+c*s;
  if(Math.hypot(mx,my)<0.1){h.fx=c;h.fy=sn;}
  return {mx,my,dash,atk};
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
  for(const s of G.swings)s.t+=dt;G.swings=G.swings.filter(s=>s.t<0.22);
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
  h.bumped=moveEntity(h,mx*s.speed*dt,my*s.speed*dt);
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
  if(G.phase==='race'||G.phase==='duel'){if((h.comboT||0)<(G.phase==='duel'?G.duel.t:G.raceTime)-1.3)h.comboN=0;h.comboT=G.phase==='duel'?G.duel.t:G.raceTime;}
  h.comboN=(h.comboN||0)+1;if(h.comboN>=s.combo){h.comboN=0;heavy=true;}
  return heavy;
}
function meleeSwing(h,x,y,a,s,targets,hv){
  const heavy=!!hv;
  const arc=(s.arc+(s.multishot-1)*0.35)*(heavy?1.35:1),reach=s.range*(heavy?1.2:1);
  G.swings.push({x,y,a,arc,reach,t:0,col:heavy?'#ffd166':h.color});
  let landed=0;
  for(const t of targets){if(t.dead)continue;const dx=t.x-x,dy=t.y-y,d=Math.hypot(dx,dy);if(d>reach+t.r)continue;
    if(d>t.r+4&&Math.abs(angDiff(a,Math.atan2(dy,dx)))>arc/2)continue;
    if(!los(x,y,t.x,t.y))continue;
    landed++;applyHit(h,s,t,s.dmg*(heavy?2.2:1));knock(t,Math.atan2(dy,dx),heavy?320:(s.combo?110:220));
    if(heavy)fx(t.x,t.y,'#ffd166',8,1.3);}
  if(heavy&&landed){sfx('heavy',audFor(h));if(h.human&&h.local){hitStop(0.045);h.shake=Math.max(h.shake,0.12);}}
}
function chargeHits(h){
  const s=h.stats;
  for(const t of heroTargets(h)){if(t.dead||h.chargeHit.includes(t))continue;if(Math.hypot(t.x-h.x,t.y-h.y)<t.r+h.r+5){h.chargeHit.push(t);applyHit(h,s,t,s.dmg*s.chargeMult);knock(t,Math.atan2(t.y-h.y,t.x-h.x),300);
    fx(t.x,t.y,h.cls==='monk'?'#f4a261':'#cfd8e3',10,1.4);sfx('heavy',audFor(h));if(h.human&&h.local){hitStop(0.05);h.shake=Math.max(h.shake,0.15);}
    if(h.cls==='monk'&&s.combo)h.comboN=s.combo-1;}}
}
function canHurt(e){if(G.phase!=='race')return true;const qs=G.QS[e.q];return !!(qs&&qs.locked&&qs.locked.id===e.room);}
function knock(t,a,f){if(t.type&&t.type!=='boss'&&canHurt(t)){const k=t.type==='elite'?0.45:1;t.kx=Math.cos(a)*f*k;t.ky=Math.sin(a)*f*k;}}
function spawnProj(h,type,ang,s,remote,x,y){
  const sp=s.projSpeed;
  G.projs.push({x,y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,r:type==='orb'?5:3,base:s.dmg,s,team:'h',owner:h.id,q:h.q,life:s.range/sp*1.15,pierce:s.pierce,hit:null,kind:type,col:h.color,remote,aoe:type==='orb'?s.aoe:0,a:ang,rolled:0});
}
function applyHit(src,s,t,base){
  const crit=R()<s.crit;let d=base*(crit?s.critMult:1);
  if(src.local&&src.hp<src.maxHpNow*0.5)d*=1+(s.lowHpDmg||0);
  if(t.type==='boss'||t.type==='elite')d*=1+(s.bossDmg||0);
  else if(!t.type&&G.phase==='duel'&&G.duel)d*=1+Math.max(0,G.duel.t-15)*0.08;/* sudden death: duels hurt more the longer they last */
  if(t.type)damageEnemy(t,d,src,crit);
  else if(t.local){const before=t.hp;hurtHero(t,d,0.06);if(crit&&t.hp<before)addText(t.x,t.y-14,'Crit','#ffd166',0.7);
    if(src.local&&s.lifesteal)src.hp=Math.min(src.maxHpNow,src.hp+Math.max(0,before-Math.max(0,t.hp))*s.lifesteal);}
}
function explode(p){
  if(p.exploded)return;p.exploded=true;
  G.booms.push({x:p.x,y:p.y,r:p.aoe,t:0,col:p.col});
  const src=G.heroes[p.owner];sfx('boom',audFor(src)*0.8);
  for(const t of heroTargets(src)){if(t.dead||(p.hit&&p.hit.includes(t)))continue;if(Math.hypot(t.x-p.x,t.y-p.y)<p.aoe+t.r){applyHit(src,p.s,t,p.base*0.7);knock(t,Math.atan2(t.y-p.y,t.x-p.x),150);}}
}
function hurtHero(h,dmg,iframes){
  if(h.dead||h.finished||h.invuln>0||h.cine)return;
  const d=dmg*(1-h.stats.armor)*(h.shadowT>0?0.5:1);h.hp-=d;h.invuln=iframes;h.flash=0.12;h.shake=0.22;fx(h.x,h.y,'#ff5d5d',4,0.8);num(h.x,h.y,d,'#ff5d5d',h.q,false);sfx('hurt',audFor(h));if(h.human&&h.local){hitStop(0.06);if(TOUCH&&navigator.vibrate)try{navigator.vibrate(25);}catch(_){}}
  if(h.hp<=0)downOrRevive(h);
}
function drainHero(h,amt){if(h.dead)return;h.hp-=amt;if(h.hp<=0)downOrRevive(h);}
function downOrRevive(h){
  if(h.phoenixLeft>0){h.phoenixLeft--;h.hp=h.maxHpNow*0.5;h.invuln=1.5;addText(h.x,h.y-16,'Phoenix!','#ffb703',1.6);fx(h.x,h.y,'#ffb703',30,1.6);sfx('phoenix',audFor(h));return;}
  h.hp=0;h.dead=true;sfx('death',audFor(h));
  if(G.phase==='race'){h.respawnT=3.5;h.deaths++;addText(h.x,h.y-14,'Down','#ff5d5d',1.4);}
  else if(G.phase==='duel'&&amHost())duelOver(h);
}
function damageEnemy(e,d,h,crit){
  if(!canHurt(e)){{const now=G.raceTime;if(!e.immT||now-e.immT>1){e.immT=now;addText(e.x,e.y-e.r-8,'Enter the room','#9aa6bd',0.8);}return;}}
  const dealt=Math.min(e.hp,d);e.hp-=d;e.hitFlash=0.08;fx(e.x,e.y,h.color,2,0.6);num(e.x,e.y,d,crit?'#ffd166':'#ffffff',e.q,crit);sfx(crit?'crit':'hit',audFor(h)*0.8);if(crit&&h.human&&h.local)hitStop(0.03);
  if(h.local&&h.stats.lifesteal)h.hp=Math.min(h.maxHpNow,h.hp+dealt*h.stats.lifesteal);
  if(crit)addText(e.x,e.y-e.r-4,'Crit','#ffd166',0.7);
  if(e.hp<=0)killEnemy(e,h);
}
function killEnemy(e,h){
  e.dead=true;sfx('kill',audFor(h));if(h.human&&h.local)hitStop(e.type==='boss'?0.28:0.045);
  if(h.stats.killHeal)h.hp=Math.min(h.maxHpNow,h.hp+h.stats.killHeal);
  if(e.type==='boss'){
    for(const m of G.enemies)if(m.minionOf===e)m.dead=true;
    for(const p of G.projs)if(p.team==='e'&&p.q===e.q)p.life=0;
    finishHero(h);
  } else {
    if(R()<0.14)G.pickups.push({x:e.x,y:e.y,q:e.q,heal:18,t:14,taken:false});
    if(h.stats.summon&&h.local&&G.phase==='race'){const mine=G.minions.filter(m=>m.owner===h.id);
      if(mine.length>=h.stats.summon)mine[0].t=0;
      const life=h.stats.minionLife*(e.minionOf?0.6:1);G.minions.push({owner:h.id,q:h.q,x:e.x,y:e.y,r:7,t:life,max:life,atkT:0.4,yaw:0,lx:e.x,ly:e.y,id:++G.minionSeq});
      fx(e.x,e.y,'#7bd389',14,1.1);addText(e.x,e.y-14,'Rise!','#7bd389',0.8);sfx('bones',audFor(h)*0.8);}
  }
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
    if(!dead&&p.team==='h'){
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
    if(dead){if(p.kind==='orb')explode(p);}else out.push(p);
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
    if(room!==null)for(const e of G.enemies){if(e.dead||e.q!==m.q||e.room!==room)continue;const d=Math.hypot(e.x-m.x,e.y-m.y);if(d<bd){bd=d;tgt=e;}}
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
/* per-floor scaling, tuned for 3, 5 and 7 floor games: monsters grow a little faster than linearly, bosses keep pace with the drafted items */
const floorMul=f=>1.1*Math.pow(1.34,f-1);
const bossHp=f=>900*Math.pow(1.35,f-1);
function makeEnemy(type,x,y,q){
  const d=ETYPES[type],f=G.floor,mul=floorMul(f);
  const hp=type==='boss'?bossHp(f):d.hp*1.6*mul;
  return {type,x,y,hx:x,hy:y,r:d.r,hp,maxHp:hp,speed:d.speed*(1+0.03*(f-1)),cdmg:d.cdmg*(1+0.18*(f-1)),bdmg:7*(1+0.25*(f-1)),col:type==='boss'?FLOORS[clamp(f-1,0,FLOORS.length-1)].bossCol:d.col,q,room:roomId(x,y),dead:false,active:false,
    fireT:rand(0.6,1.6),patT:1.2,pat:-1,pi:-1,hitFlash:0,strafe:R()<0.5?1:-1,minionOf:null,kx:0,ky:0,thornT:0,yaw:0,rush:0,burst:null};
}
function enemyShot(e,a,speed,dmg,quiet){if(!quiet)sfx('pew',audFor(G.heroes[e.q])*0.5);G.projs.push({x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,r:4,dmg,team:'e',owner:-1,q:e.q,life:4,pierce:0,hit:null,kind:'enemy',col:'#ff7b54',rolled:0});}
function radial(e,n,speed,dmg,off){for(let i=0;i<n;i++)enemyShot(e,off+i*Math.PI*2/n,speed,dmg,i>0);}
/* boss patterns: 0 ring, 1 aimed fan, 2 summon, 3 spiral, 4 charge, 5 volley, 6 rotating cross.
   Floors 1-3 use the classic three; later bosses add their own signature moves. */
const BOSS_PATS=[[0,1,2],[0,1,2],[0,1,2,1],[0,5,1,2,5],[0,4,1,2,4],[3,1,0,2,3,5],[0,4,3,1,6,2,5,4]];
const PAT_VIS=[0,1,2,0,1,1,0];
function bossAct(e,h,dt,d,ux,uy,spawned){
  const p2=e.hp<e.maxHp*0.5,PL=BOSS_PATS[clamp(G.floor-1,0,BOSS_PATS.length-1)],late=G.floor>=4;
  if(e.daze>0)e.daze-=dt;
  if(e.rush>0){
    e.rush-=dt;const hit=moveEntity(e,e.rvx*dt,e.rvy*dt);
    if(hit||e.rush<=0){e.rush=0;e.daze=hit?0.9:0.5;if(hit){radial(e,p2?10:7,88,e.bdmg,R()*6.28);fx(e.x,e.y,e.col,18,1.5);sfx('slam',audFor(h));if(h.human&&h.local)h.shake=0.3;}}
  } else if(d>55&&!(e.daze>0)&&!(e.tele>0&&e.patK===4))moveEntity(e,ux*e.speed*dt,uy*e.speed*dt);
  if(e.burst){const B=e.burst;B.t-=dt;
    while(e.burst&&B.t<=0){
      const base=B.aim?Math.atan2(h.y-e.y,h.x-e.x):B.a;
      for(let k=0;k<B.arms;k++)enemyShot(e,base+k*Math.PI*2/B.arms,B.sp,e.bdmg,k>0);
      B.a+=B.da;B.n--;B.t+=B.gap;if(B.n<=0)e.burst=null;}}
  e.patT-=dt;
  if(!e.tele&&!e.burst&&!(e.rush>0)&&e.patT<=0.6){
    e.pi=(e.pi+1)%PL.length;e.patK=PL[e.pi];e.nextPat=PAT_VIS[e.patK];
    const td=e.patK===4?0.8:0.6;e.tele=td;e.teleDur=td;e.patT=Math.max(e.patT,td);e.teleA=Math.atan2(h.y-e.y,h.x-e.x);e.teleObj={};sfx('charge',audFor(h)*0.8);}
  if(e.tele>0){e.tele-=dt;if(e.patK===4||e.patK===5)e.teleA+=clamp(angDiff(e.teleA,Math.atan2(h.y-e.y,h.x-e.x)),-1.2*dt,1.2*dt);}
  if(e.patT>0||e.burst||e.rush>0)return;
  const k=e.patK===undefined?0:e.patK,a=e.teleA===undefined?Math.atan2(h.y-e.y,h.x-e.x):e.teleA;
  e.pat=k;e.tele=0;e.teleObj=null;sfx('bossShot',audFor(h));
  let rest=p2?1.05:1.45;if(late)rest*=0.92;
  if(k===0)radial(e,(p2?16:12)+(late?2:0),82+(late?8:0),e.bdmg,R()*6.28);
  else if(k===1){const n=(p2?5:3)+(G.floor>=6?2:0);for(let i=0;i<n;i++)enemyShot(e,a+(i-(n-1)/2)*0.22,125,e.bdmg,i>0);}
  else if(k===2){
    const alive=G.enemies.filter(m=>m.minionOf===e&&!m.dead).length+spawned.filter(m=>m.minionOf===e).length;
    if(alive<3){for(let i=0;i<2;i++){const m=makeEnemy(late&&i===1&&p2?'shooter':'grunt',e.x+rand(-28,28),e.y+rand(-28,28),e.q);if(boxHits(m.x,m.y,m.r)){m.x=e.x;m.y=e.y;}m.hx=e.hx;m.hy=e.hy;m.room=e.room;m.minionOf=e;m.hp=m.maxHp=m.maxHp*0.5;spawned.push(m);}}
    else radial(e,10,95,e.bdmg,R()*6.28);
  }
  else if(k===3){e.burst={n:p2?22:16,gap:0.07,t:0,a:R()*6.28,da:0.42*(R()<0.5?1:-1),arms:2,sp:92,aim:false};rest+=0.3;}
  else if(k===4){const sp=p2?270:235;e.rush=0.55;e.rvx=Math.cos(a)*sp;e.rvy=Math.sin(a)*sp;rest+=0.5;}
  else if(k===5){e.burst={n:p2?6:4,gap:0.16,t:0,a:0,da:0,arms:1,sp:155,aim:true};}
  else if(k===6){e.burst={n:p2?12:9,gap:0.11,t:0,a:R()*6.28,da:0.14*(R()<0.5?1:-1),arms:4,sp:100,aim:false};rest+=0.2;}
  e.patT=rest;
}
function updateEnemies(dt){
  const spawned=[],act=[[],[],[],[]];
  for(const e of G.enemies){
    if(e.dead)continue;
    e.hitFlash=Math.max(0,e.hitFlash-dt);e.thornT=Math.max(0,e.thornT-dt);
    if(e.kx||e.ky){moveEntity(e,e.kx*dt,e.ky*dt);const k=Math.exp(-10*dt);e.kx*=k;e.ky*=k;if(Math.abs(e.kx)+Math.abs(e.ky)<4)e.kx=e.ky=0;}
    const h=G.heroes[e.q];
    if(h.cine){e.active=roomId(h.x,h.y)===e.room;continue;}
    const dx=h.x-e.x,dy=h.y-e.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;
    const engaged=!h.dead&&!h.finished&&(h.shadowT<=0||e.type==='boss')&&roomId(h.x,h.y)===e.room;
    e.active=!h.dead&&!h.finished&&roomId(h.x,h.y)===e.room;
    if(!engaged){const hx=e.hx-e.x,hy=e.hy-e.y,hd=Math.hypot(hx,hy);if(hd>3&&!e.active)moveEntity(e,hx/hd*e.speed*0.5*dt,hy/hd*e.speed*0.5*dt);continue;}
    act[e.q].push(e);
    if(e.type==='grunt')moveEntity(e,ux*e.speed*dt,uy*e.speed*dt);
    else if(e.type==='shooter'){
      const m=d<75?-1:(d>125?1:0);
      moveEntity(e,(ux*m-uy*0.4*e.strafe)*e.speed*dt,(uy*m+ux*0.4*e.strafe)*e.speed*dt);
      e.fireT-=dt;e.warn=e.fireT<0.3;if(e.fireT<=0){if(los(e.x,e.y,h.x,h.y))enemyShot(e,Math.atan2(dy,dx),130,e.bdmg);e.fireT=rand(1.4,1.9);}
    }
    else if(e.type==='elite'){moveEntity(e,ux*e.speed*(e.tele>0?0.3:1)*dt,uy*e.speed*(e.tele>0?0.3:1)*dt);e.fireT-=dt;if(!e.tele&&e.fireT<=0.5){e.tele=0.5;e.teleDur=0.5;e.nextPat=0;e.teleObj={};}if(e.tele>0)e.tele-=dt;if(e.fireT<=0){radial(e,8,105,e.bdmg,R()*6.28);e.fireT=2.8;e.tele=0;e.teleObj=null;}}
    else if(e.type==='boss')bossAct(e,h,dt,d,ux,uy,spawned);
    if(Math.hypot(h.x-e.x,h.y-e.y)<e.r+h.r){
      hurtHero(h,e.cdmg*(e.rush>0?1.6:1),0.5);
      if(h.stats.thorns&&e.thornT<=0){e.thornT=0.5;damageEnemy(e,h.stats.thorns,h,false);}
      if(e.type!=='boss'){const pd=Math.hypot(e.x-h.x,e.y-h.y)||1;moveEntity(e,(e.x-h.x)/pd*2,(e.y-h.y)/pd*2);}
    }
  }
  for(const m of spawned)G.enemies.push(m);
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
function botFight(h,dt,foes,dodgeFilter,ring,box){
  if(!foes.length)return {mx:0,my:0,dash:false,atk:false};
  let t=null,bd=1e9;
  for(const e of foes){const d=Math.hypot(e.x-h.x,e.y-h.y)+(los(h.x,h.y,e.x,e.y)?0:90)-(e.type==='shooter'?18:0);if(d<bd){bd=d;t=e;}}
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
    const a=Math.atan2(h.y-t.y,h.x-t.x)+h.orbitDir*(melee?0.9:(flee?0.35:0.6));
    /* ranged duelists break away from a melee rush with their dash */
    if(flee&&!box&&h.dashCdT<=0&&d<t.r+40&&R()<0.05){const ax=Math.cos(a),ay=Math.sin(a);return {mx:ax,my:ay,dash:true,atk:see&&d-t.r<=s.range};}
    let gx=t.x+Math.cos(a)*want,gy=t.y+Math.sin(a)*want;
    if(box){const m=h.r+5;gx=clamp(gx,box[0]+m,box[2]-m);gy=clamp(gy,box[1]+m,box[3]-m);}
    mx=gx-h.x;my=gy-h.y;const l=Math.hypot(mx,my);
    if(l<2){mx=-dy/d*h.orbitDir;my=dx/d*h.orbitDir;}else{mx/=l;my/=l;}
  }
  if(t.type==='boss'&&((t.tele>0&&t.patK===4)||t.rush>0)){
    /* sidestep a telegraphed boss charge */
    const ca=t.rush>0?Math.atan2(t.rvy,t.rvx):t.teleA,cx=Math.cos(ca),cy=Math.sin(ca),rx=h.x-t.x,ry=h.y-t.y,along=rx*cx+ry*cy,off=-rx*cy+ry*cx;
    if(along>-10&&Math.abs(off)<t.r+h.r+14){const sg=off>=0?1:-1;mx=-cy*sg;my=cx*sg;if(t.rush>0&&h.dashCdT<=0&&along<70)return {mx,my,dash:true,atk:false};}
  }
  if(ring){const dc=Math.hypot(h.x-W/2,h.y-W/2)||1;if(dc>ring-40){mx=(W/2-h.x)/dc;my=(W/2-h.y)/dc;}}
  [mx,my]=unstick(h,dt,mx,my,false);
  const atk=see&&d-t.r<=s.range*(melee?1:0.95);
  const dg=botDodge(h,dodgeFilter);
  if(dg)return {mx:dg[0],my:dg[1],dash:true,atk};
  /* gap closers: melee classes dash into a target that is a little out of reach */
  if(melee&&see&&h.dashCdT<=0&&d-t.r>s.range*0.9&&d-t.r<s.range+55*s.dashDist&&R()<0.05)return {mx:dx/d,my:dy/d,dash:true,atk};
  return {mx,my,dash:false,atk};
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
    if(inp.atk)tryAttack(h,byQ[h.q]);
    for(const p of G.pickups){if(p.taken||p.q!==h.q)continue;if(Math.hypot(p.x-h.x,p.y-h.y)<h.r+(p.big?10:6)){if(p.big&&h.hp>=h.maxHpNow)continue;p.taken=true;fx(p.x,p.y,'#80ed99',10,1);sfx('heal',audFor(h));const amt=Math.min(p.heal,h.maxHpNow-h.hp);h.hp+=amt;addText(h.x,h.y-12,'+'+Math.round(amt)+' HP','#80ed99');}}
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
    heroTimers(h,dt,tg);
    if(inp.atk)tryAttack(h,tg);
    if(D.ring&&Math.hypot(h.x-W/2,h.y-W/2)>D.ring)drainHero(h,(10+h.maxHpNow*0.05)*dt);
  }
  if(!D.a.dead&&!D.b.dead&&D.a.local&&D.b.local)separate([D.a,D.b]);
  updateProjs(dt);
  if(amHost())for(const h of [D.a,D.b])if(!h.local&&(h.dead||h.gone)&&!D.winner)duelOver(h);
}
