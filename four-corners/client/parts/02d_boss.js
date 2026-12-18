/* ---------- Boss and champion movesets: every boss has its own kit, phases at HP thresholds, an enrage timer,
   gap closers for heroes who kite at range, punishes for standing still, and it cannot be hurt from outside its arena ---------- */
const BOSS_KEYS=['gorbo','mirelle','vaxx','hollow','aldric','ozren','king'];
/* w = weight, ph = first phase it appears in, far = only when the target is beyond this distance, near = only within */
const KITS={
  gorbo:{style:'melee',enrage:150,adds:['grunt','bomber'],moves:[{k:'slam',w:3},{k:'cleave',w:3,near:110},{k:'charge',w:2,far:90},{k:'leap',w:2,far:120},{k:'quake',w:2,ph:2},{k:'summon',w:1,ph:2},{k:'charge2',w:2,ph:3}]},
  mirelle:{style:'ranged',enrage:160,adds:['leaper','caster'],moves:[{k:'pools',w:3},{k:'beam',w:3},{k:'ring',w:2},{k:'teleport',w:2,near:90},{k:'summon',w:1,ph:2},{k:'mines',w:2,ph:2},{k:'wall',w:2,ph:3}]},
  vaxx:{style:'melee',enrage:150,adds:['guard','grunt'],moves:[{k:'cleave',w:4,near:120},{k:'spin',w:2},{k:'cross',w:2},{k:'leap',w:2,far:110},{k:'wall',w:2,ph:2},{k:'charge',w:2,far:100},{k:'summon',w:1,ph:3}]},
  hollow:{style:'ranged',enrage:160,adds:['archer','shooter'],moves:[{k:'barrage',w:4},{k:'rain',w:2},{k:'beam',w:2,far:120},{k:'teleport',w:2,near:110},{k:'mines',w:2,ph:2},{k:'summon',w:1,ph:2},{k:'spiral',w:2,ph:3}]},
  aldric:{style:'melee',enrage:155,adds:['guard','charger'],moves:[{k:'charge',w:3},{k:'cleave',w:3,near:110},{k:'nova',w:2},{k:'quake',w:2},{k:'leap',w:2,far:120},{k:'cross',w:2,ph:2},{k:'wall',w:2,ph:3}]},
  ozren:{style:'ranged',enrage:160,adds:['caster','summoner'],moves:[{k:'spiral',w:3},{k:'beam',w:3},{k:'pools',w:2},{k:'teleport',w:2,near:100},{k:'rain',w:2},{k:'cross',w:2,ph:2},{k:'summon',w:1,ph:2},{k:'mines',w:2,ph:3}]},
  king:{style:'melee',enrage:170,adds:['elite','archer'],moves:[{k:'cleave',w:3,near:120},{k:'charge',w:2,far:90},{k:'quake',w:2},{k:'beam',w:2},{k:'cross',w:2},{k:'leap',w:2,far:120},{k:'spiral',w:2,ph:2},{k:'summon',w:1,ph:2},{k:'wall',w:2,ph:3},{k:'teleport',w:2,ph:3,near:110}]},
  brute:{style:'melee',enrage:100,adds:[],moves:[{k:'slam',w:3},{k:'charge',w:3,far:80},{k:'leap',w:2,far:110},{k:'quake',w:2,ph:2}]},
  warlock:{style:'ranged',enrage:100,adds:['grunt'],moves:[{k:'pools',w:3},{k:'ring',w:2},{k:'teleport',w:2,near:90},{k:'summon',w:1},{k:'mines',w:2,ph:2}]},
  deadeye:{style:'ranged',enrage:100,adds:[],moves:[{k:'barrage',w:4},{k:'rain',w:2},{k:'beam',w:2,far:110},{k:'teleport',w:2,near:90},{k:'mines',w:2,ph:2}]},
  blademaster:{style:'melee',enrage:100,adds:[],moves:[{k:'cleave',w:4,near:110},{k:'spin',w:2},{k:'charge',w:2,far:90},{k:'cross',w:2,ph:2}]},
};
const MOVE_ANIM={slam:'slam',cleave:'melee',charge:'charge',charge2:'charge',leap:'leap',quake:'slam',spin:'spin',barrage:'shoot',ring:'cast',spiral:'spin',pools:'cast',rain:'cast',mines:'cast',beam:'shoot',wall:'cast',cross:'spin',teleport:'cast',summon:'summon',nova:'cast'};
const bossLoud=e=>G.phase==='adv'||!!(G.heroes[e.q]&&G.heroes[e.q].human&&G.heroes[e.q].local);
function bossKit(e){return KITS[e.boss]||KITS.brute;}
function bossSetup(e){
  e.boss=e.type==='boss'?BOSS_KEYS[(Math.max(1,G.floor)-1)%BOSS_KEYS.length]:e.type;
  const K=bossKit(e);e.phase=1;e.enraged=false;e.fightT=0;e.enrageT=K.enrage;e.mv=null;e.restT=1.2;e.farT=0;e.stillT=0;e.stillX=e.x;e.stillY=e.y;e.shielded=0;e.lastMv='';e.punishT=0;e.idleT=0;
}
/* heroes this boss can see: in its arena, alive */
function bossFoes(e){
  if(G.phase==='adv')return G.heroes.filter(o=>!o.dead&&!o.gone&&roomId(o.x,o.y)===e.room);
  const h=G.heroes[e.q];return h&&!h.dead&&!h.finished?[h]:[];
}
function hurtWhere(e,test,dmg,ifr){for(const o of (G.phase==='adv'?G.heroes:[G.heroes[e.q]])){if(!o||o.dead||o.gone)continue;if(test(o))hurtHero(o,dmg,ifr||0.4);}}
const inCone=(e,o,a,len,arc)=>{const d=Math.hypot(o.x-e.x,o.y-e.y);return d<len+o.r&&(d<e.r+o.r||Math.abs(angDiff(a,Math.atan2(o.y-e.y,o.x-e.x)))<arc/2+0.12);};
const inLine=(x,y,a,len,w,o)=>{const rx=o.x-x,ry=o.y-y,c=Math.cos(a),s=Math.sin(a),al=rx*c+ry*s,off=Math.abs(-rx*s+ry*c);return al>-o.r&&al<len+o.r&&off<w/2+o.r;};
/* the arena's half size, so the same kit works in a race room (small) and a labyrinth arena (big) */
function arenaSize(e){if(e.arenaR)return e.arenaR;const L=G.layout;let R0=G.phase==='race'?66:120;if(G.phase==='adv'&&L&&L.units&&L.units[e.room]){const u=L.units[e.room];R0=Math.min(u.bx1-u.bx0+1,u.by1-u.by0+1)*T/2;}e.arenaR=R0;return R0;}
function pickMove(e,h,d){
  const K=bossKit(e),list=K.moves.filter(m=>(m.ph||1)<=e.phase&&(!m.far||d>m.far)&&(!m.near||d<m.near)&&!(m.k===e.lastMv&&K.moves.length>2));
  const adds=G.enemies.filter(m=>m.minionOf===e&&!m.dead).length;
  const L=list.filter(m=>!(m.k==='summon'&&(adds>=2||!K.adds.length)));
  if(!L.length)return 'slam';
  let tot=0;for(const m of L)tot+=m.w;let x=R()*tot;for(const m of L){x-=m.w;if(x<=0)return m.k;}return L[0].k;
}
/* gap closers each kit owns, for heroes who stay out of reach */
function closerOf(e){const K=bossKit(e),ks=K.moves.filter(m=>(m.ph||1)<=e.phase).map(m=>m.k);for(const k of ['leap','charge','teleport','quake','beam'])if(ks.includes(k))return k;return null;}
function bossAct(e,h,dt,d,ux,uy,spawned){
  if(e.phase==null)bossSetup(e);
  const K=bossKit(e),big=e.type==='boss',R0=arenaSize(e),foes=bossFoes(e);
  /* phases */
  const f=e.hp/e.maxHp,ph=big?(f<0.33?3:f<0.66?2:1):(f<0.5?2:1);
  if(ph>e.phase){e.phase=ph;e.shielded=1.3;e.mv=null;e.tele=0;e.teleObj=null;e.burst=null;e.restT=1.4;atkStart(e,'cast');
    if(bossLoud(e))banner(`${e.name||(big?FL().boss:'The champion')} ${ph===3?'is desperate':'grows furious'}!`,e.col);sfx('roar',audFor(h));
    radial(e,big?14:10,88,e.bdmg,R()*6.28);G.booms.push({x:e.x,y:e.y,r:70,t:0,col:e.col});
    if(K.adds.length&&big)for(let i=0;i<2;i++)makeAdd(e,K.adds[i%K.adds.length],spawned);}
  e.shielded=Math.max(0,(e.shielded||0)-dt);
  /* enrage */
  e.fightT+=dt;e.enrageT=Math.max(0,K.enrage-e.fightT);
  if(!e.enraged&&e.enrageT<=0){e.enraged=true;e.bdmg*=1.5;e.cdmg*=1.4;e.speed*=1.35;if(bossLoud(e))banner(`${e.name||FL().boss} is enraged!`,'#ff3b3b');sfx('roar',audFor(h));}
  /* anti-kite and anti-camping */
  e.farT=d>Math.max(150,R0*0.55)?(e.farT||0)+dt:Math.max(0,(e.farT||0)-dt*2);
  e.stillT=(e.stillT||0)+dt;if(e.stillT>2.2){const moved=Math.hypot(h.x-e.stillX,h.y-e.stillY);if(moved<22&&!(e.mv&&e.mv.k==='mines')){punishStill(e,h);}e.stillT=0;e.stillX=h.x;e.stillY=h.y;}
  if(e.frozen>0)return;
  if(e.daze>0){e.daze-=dt;return;}
  const sp=e.speed*(e.enraged?1:1);
  /* move execution */
  if(e.mv){stepMove(e,h,dt,d,ux,uy,spawned,foes);return;}
  /* idle: close in or keep a medium range */
  if(K.style==='melee'){if(d>e.r+h.r+18)moveEntity(e,ux*sp*dt,uy*sp*dt);}
  else{const m=d<90?-1:(d>170?1:0);moveEntity(e,(ux*m-uy*0.6*e.strafe)*sp*dt,(uy*m+ux*0.6*e.strafe)*sp*dt);if(R()<0.006)e.strafe*=-1;}
  e.restT-=dt*(e.enraged?1.6:1)*(e.phase===3?1.25:1);
  if(e.restT>0)return;
  let k;const closer=closerOf(e);
  if(e.farT>2.4&&closer){k=closer;e.farT=0;}else k=pickMove(e,h,d);
  startMove(e,h,k,d,spawned);
}
function punishStill(e,h){
  if(G.zones.length>70)return;const z=addZone(e,h.x,h.y,30,0.85,e.bdmg*1.7,'#ff3b3b','quake');if(z)z.punish=true;
}
function startMove(e,h,k,d,spawned){
  const big=e.type==='boss',R0=arenaSize(e),aim=Math.atan2(h.y-e.y,h.x-e.x),T0=e.enraged?0.8:1;
  e.mv={k,t:0,n:0};e.moveK=k;e.lastMv=k;e.patK=k;atkStart(e,MOVE_ANIM[k]||'cast');e.nextPat=k==='summon'?2:(k==='cleave'||k==='barrage'||k==='beam'||k==='charge'||k==='charge2')?1:0;
  const tele=(dur,kind,a,R2,arc,obj)=>{teleStart(e,dur*T0,kind,a,R2,arc,obj);};
  switch(k){
    case 'slam':tele(0.8,'circle',aim,big?78:62,0,true);e.teleX=null;e.teleY=null;e.mv.n=e.phase>=2?2:1;break;
    case 'cleave':tele(0.55,'cone',aim,e.r+72,1.7,true);e.mv.n=Math.min(3,e.phase+(big?0:1));break;
    case 'charge':case 'charge2':tele(0.75,'line',aim,Math.min(300,R0*1.6),0,false);e.teleW=e.r*2+10;e.mv.n=k==='charge2'?3:(e.phase>=3?2:1);break;
    case 'leap':startLeap(e,h,0.6*T0,0.55,big?44:34,e.bdmg*2.6);e.mv.leap=true;break;
    case 'quake':tele(1.05,'ring',aim,R0*1.6,0,true);e.teleR0=Math.min(big?58:48,e.r+R0*0.25);e.teleX=null;e.teleY=null;break;
    case 'spin':tele(0.55,'circle',aim,e.r+40,0,true);break;
    case 'barrage':tele(0.6,'cone',aim,220,0.9,true);e.mv.n=3+e.phase;break;
    case 'ring':tele(0.6,'circle',aim,e.r+40,0,true);e.mv.n=e.phase>=2?2:1;break;
    case 'spiral':tele(0.6,'circle',aim,e.r+40,0,true);break;
    case 'pools':case 'rain':case 'mines':case 'wall':tele(0.5,'cast',aim,0,0,false);break;
    case 'beam':tele(0.95,'line',aim,R0*2.4,0,false);e.teleW=34;e.mv.n=e.phase>=3?2:1;break;
    case 'cross':tele(0.95,'cross',R()*0.8,R0*2,0,false);e.teleW=30;e.teleN=e.phase>=3?8:4;break;
    case 'nova':tele(0.75,'circle',aim,big?82:64,0,true);break;
    case 'teleport':tele(0.45,'cast',aim,0,0,false);break;
    case 'summon':tele(0.8,'circle',aim,e.r+30,0,true);break;
  }
  sfx('charge',audFor(h)*0.8);
}
function endMove(e){const big=e.type==='boss';e.mv=null;e.tele=0;e.teleObj=null;e.restT=(big?1.25:1.45)*(e.phase>=3?0.8:1);e.moveK='';}
function stepMove(e,h,dt,d,ux,uy,spawned,foes){
  const M=e.mv,big=e.type==='boss',R0=arenaSize(e),dm=e.bdmg,T0=e.enraged?0.8:1;M.t+=dt;
  if(M.leap){if(!e.leapTo&&!e.leap){endMove(e);}else if(e.leapTo&&!(e.tele>0))beginLeap(e);else if(e.tele>0)e.tele-=dt;if(e.leap)leapStep(e,h,dt);return;}
  if(M.rush){if(e.rush>0){rushStep(e,h,dt);return;}M.rush=false;M.n--;if(M.n>0){const a=Math.atan2(h.y-e.y,h.x-e.x);teleStart(e,0.45*T0,'line',a,Math.min(300,R0*1.6),0,false);e.teleW=e.r*2+10;return;}endMove(e);return;}
  if(M.spin){e.spin-=dt;moveEntity(e,ux*e.speed*1.5*dt,uy*e.speed*1.5*dt);e.spinA=(e.spinA||0)+dt*7;e.spinFT=(e.spinFT||0)-dt;
    if(e.spinFT<=0){e.spinFT=big?0.12:0.16;for(let k=0;k<2;k++)enemyShot(e,e.spinA+k*Math.PI,95,dm*0.8,true);}
    hurtWhere(e,o=>Math.hypot(o.x-e.x,o.y-e.y)<e.r+o.r+14,dm*0.9,0.5);
    if(e.spin<=0){e.spin=0;M.spin=false;e.daze=0.6;endMove(e);}return;}
  if(M.wait>0){M.wait-=dt;if(M.wait<=0&&M.then)M.then();return;}
  if(e.tele>0){e.tele-=dt;
    /* aimed telegraphs track the target during their first half, then lock */
    if((e.teleKind==='cone'||e.teleKind==='line')&&e.tele>e.teleDur*0.45)e.teleA+=clamp(angDiff(e.teleA,Math.atan2(h.y-e.y,h.x-e.x)),-1.4*dt,1.4*dt);
    if(e.teleKind==='cross')e.teleA+=dt*0.25;
    if(M.k==='cleave'||M.k==='slam')moveEntity(e,ux*e.speed*0.25*dt,uy*e.speed*0.25*dt);
    if(e.tele>0)return;}
  e.tele=0;
  const a=e.teleA!=null?e.teleA:Math.atan2(h.y-e.y,h.x-e.x);
  switch(M.k){
    case 'slam':{const R2=e.teleR||70;G.booms.push({x:e.x,y:e.y,r:R2,t:0,col:e.col});sfx('slam',audFor(h));areaHurt(e,h,e.x,e.y,R2,dm*2.4,0.45);if(G.phase==='adv')advNetEv([4,Math.round(e.x),Math.round(e.y),Math.round(R2),e.col]);
      if(e.phase>=2)radial(e,10,85,dm,R()*6.28);if(h.human&&h.local)h.shake=Math.max(h.shake,0.25);
      if(--M.n>0){teleStart(e,0.5*T0,'circle',a,e.teleR,0,true);return;}endMove(e);return;}
    case 'cleave':{G.booms.push({x:e.x+Math.cos(a)*e.r*1.5,y:e.y+Math.sin(a)*e.r*1.5,r:e.r+30,t:0,col:e.col});sfx('heavy',audFor(h));
      hurtWhere(e,o=>inCone(e,o,a,e.teleR,e.teleArc),dm*2.1,0.4);moveEntity(e,Math.cos(a)*18,Math.sin(a)*18);
      if(--M.n>0){const a2=Math.atan2(h.y-e.y,h.x-e.x);teleStart(e,0.38*T0,'cone',a2,e.r+72,1.7,true);atkStart(e,'melee');return;}endMove(e);return;}
    case 'charge':case 'charge2':{const sp=big?(e.enraged?340:290):260;e.rush=Math.min(1.1,R0*1.6/sp);e.rvx=Math.cos(a)*sp;e.rvy=Math.sin(a)*sp;M.rush=true;return;}
    case 'quake':{const r0=e.teleR0||55,R2=e.teleR;G.booms.push({x:e.x,y:e.y,r:R2*0.5,t:0,col:e.col});G.booms.push({x:e.x,y:e.y,r:r0,t:0,col:'#ffffff'});sfx('slam',audFor(h));
      hurtWhere(e,o=>{const dd=Math.hypot(o.x-e.x,o.y-e.y);return dd>r0+o.r*0.5&&dd<R2;},dm*1.9,0.5);if(G.phase==='adv')advNetEv([4,Math.round(e.x),Math.round(e.y),Math.round(R0),e.col]);
      if(h.human&&h.local)h.shake=Math.max(h.shake,0.35);endMove(e);return;}
    case 'spin':e.spin=e.phase>=2?1.6:1.2;e.spinFT=0;M.spin=true;return;
    case 'barrage':{const n=big?5:4;for(let i=0;i<n;i++)enemyShot(e,Math.atan2(h.y-e.y,h.x-e.x)+(i-(n-1)/2)*0.17,150,dm,i>0);
      if(--M.n>0){M.wait=0.26;M.then=()=>{};e.tele=0;M.wait=0.26;return;}endMove(e);return;}
    case 'ring':{radial(e,(big?14:11)+e.phase*2,86,dm,R()*6.28);if(--M.n>0){M.wait=0.45;return;}endMove(e);return;}
    case 'spiral':{e.burst={n:big?26:18,gap:0.07,t:0,a:R()*6.28,da:0.4*(R()<0.5?1:-1),arms:e.phase>=3?3:2,sp:95,aim:false};M.k='_burst';return;}
    case '_burst':{if(e.burst){const B=e.burst;B.t-=dt;while(e.burst&&B.t<=0){for(let k2=0;k2<B.arms;k2++)enemyShot(e,B.a+k2*Math.PI*2/B.arms,B.sp,dm,k2>0);B.a+=B.da;B.n--;B.t+=B.gap;if(B.n<=0)e.burst=null;}return;}endMove(e);return;}
    case 'pools':{const tg=foes.length?foes:[h];for(const o of tg){const z=addZone(e,o.x,o.y,30,1.0,dm*1.6,'#7b2cbf','fire');if(z)z.linger=3.5;}
      for(let i=0;i<e.phase+1;i++){const an=R()*6.28,rr=rand(40,R0*0.8);const z=addZone(e,e.x+Math.cos(an)*rr,e.y+Math.sin(an)*rr,28,1.1+i*0.1,dm*1.6,'#7b2cbf','fire');if(z)z.linger=3.5;}endMove(e);return;}
    case 'rain':{const n=6+e.phase*3;for(let i=0;i<n;i++){const o=foes.length?foes[i%foes.length]:h,an=R()*6.28,rr=i<foes.length?0:rand(18,95);addZone(e,o.x+Math.cos(an)*rr,o.y+Math.sin(an)*rr,18,0.75+i*0.07,dm*1.3,'#e9c46a','rain');}endMove(e);return;}
    case 'mines':{const n=5+e.phase*2,ar=G.layout&&G.layout.units&&G.layout.units[e.room];for(let i=0;i<n;i++){let x,y;if(ar&&G.phase==='adv'){x=(ar.bx0+1+R()*(ar.bx1-ar.bx0-1))*T;y=(ar.by0+1+R()*(ar.by1-ar.by0-1))*T;}else{const an=R()*6.28,rr=rand(30,R0);x=e.x+Math.cos(an)*rr;y=e.y+Math.sin(an)*rr;}
      addZone(e,x,y,26,2.4+R()*0.8,dm*2,'#ff9f1c','mine');}endMove(e);return;}
    case 'beam':{const len=e.teleR,w=e.teleW||34;hurtWhere(e,o=>inLine(e.x,e.y,a,len,w,o),dm*2.6,0.5);const z=addZoneShape(e,e.x,e.y,'line',{a,len,w},0.01,0,'#ffe066','beam');if(z)z.linger=0.35;sfx('bossShot',audFor(h));
      if(--M.n>0){teleStart(e,0.6*T0,'line',Math.atan2(h.y-e.y,h.x-e.x),len,0,false);e.teleW=w;return;}endMove(e);return;}
    case 'wall':{const base=Math.atan2(h.y-e.y,h.x-e.x),pa=base+Math.PI/2,n=1+e.phase;for(let i=0;i<n;i++){const off=(i-(n-1)/2)*70+rand(-10,10),cxp=h.x+Math.cos(base)*off,cyp=h.y+Math.sin(base)*off,len=R0*2.2;
      const z=addZoneShape(e,cxp-Math.cos(pa)*len/2,cyp-Math.sin(pa)*len/2,'line',{a:pa,len,w:26},1.1+i*0.25,dm*1.5,'#ff5d1c','fire');if(z)z.linger=2.5;}endMove(e);return;}
    case 'cross':{const n=e.teleN||4,len=e.teleR,w=e.teleW||30;for(let i=0;i<n;i++){const an=e.teleA+i*Math.PI*2/n;hurtWhere(e,o=>inLine(e.x,e.y,an,len,w,o),dm*2,0.5);const z=addZoneShape(e,e.x,e.y,'line',{a:an,len,w},0.01,0,e.col,'beam');if(z)z.linger=0.3;}sfx('bossShot',audFor(h));endMove(e);return;}
    case 'nova':{const R2=e.teleR||80;G.booms.push({x:e.x,y:e.y,r:R2,t:0,col:'#9be7ff'});areaHurt(e,h,e.x,e.y,R2,dm*1.8,0.4);for(const o of foes)if(Math.hypot(o.x-e.x,o.y-e.y)<R2+o.r&&o.local)o.frozen=0.9;radial(e,16,80,dm*0.9,R()*6.28);endMove(e);return;}
    case 'teleport':{const ang=Math.atan2(e.y-h.y,e.x-h.x)+Math.PI+rand(-0.6,0.6),dist=Math.min(R0*0.8,150),ranged=bossKit(e).style==='ranged';
      const tx=ranged?h.x+Math.cos(ang+Math.PI)*dist:h.x+Math.cos(ang)*40,ty=ranged?h.y+Math.sin(ang+Math.PI)*dist:h.y+Math.sin(ang)*40;const [nx,ny]=freeSpot(e,tx,ty);
      fx(e.x,e.y,e.col,16,1.4);e.x=nx;e.y=ny;fx(e.x,e.y,e.col,16,1.4);sfx('blink',audFor(h));
      if(ranged){M.k='barrage';M.n=2+e.phase;teleStart(e,0.45*T0,'cone',Math.atan2(h.y-e.y,h.x-e.x),220,0.9,true);}else{M.k='cleave';M.n=1;teleStart(e,0.42*T0,'cone',Math.atan2(h.y-e.y,h.x-e.x),e.r+72,1.7,true);atkStart(e,'melee');}return;}
    case 'summon':{const K=bossKit(e),n=e.type==='boss'?2+(e.phase>=3?1:0):2;for(let i=0;i<n;i++)makeAdd(e,K.adds.length?K.adds[i%K.adds.length]:'grunt',spawned);endMove(e);return;}
    default:endMove(e);
  }
}
/* ground hazards with a shape: lines and rings */
function addZoneShape(e,x,y,shape,o,dur,dmg,col,kind){
  if(G.zones.length>80)return null;
  const z={x,y,r:shape==='line'?Math.max(10,(o.w||20)/2):o.r||30,t:0,dur,dmg,q:e.q,col:col||'#ff3b3b',kind:kind||'zone',done:false,fxT:0,src:e.type,e,shape,a:o.a||0,len:o.len||0,w:o.w||0,r0:o.r0||0};G.zones.push(z);
  if(G.phase==='adv')advNetEv([1,Math.round(x),Math.round(y),Math.round(z.r),Math.round(dur*100),Math.round(dmg*10),z.col,z.kind,shape,Math.round(z.a*100),Math.round(z.len),Math.round(z.w),Math.round(z.r0)]);
  return z;
}
function zoneHits(z,o){
  if(z.shape==='line')return inLine(z.x,z.y,z.a,z.len,z.w,o);
  const d=Math.hypot(o.x-z.x,o.y-z.y);if(z.shape==='donut')return d>z.r0&&d<z.r+o.r;
  return d<z.r+o.r-1;
}
/* arena sealing (host): doors shut a moment after a hero steps in, open again when the fight is over or everyone inside is down */
function advArenaStep(dt){
  const A=G.adv,L=G.layout;if(!A||!A.arenas)return;
  for(const ar of A.arenas){
    const e=ar.e;if(!e)continue;
    const inside=G.heroes.filter(h=>!h.dead&&!h.gone&&roomId(h.x,h.y)===ar.room);
    if(e.dead){if(ar.sealed||ar.sealT>=0){ar.sealed=false;ar.sealT=-1;advArenaDoors();}continue;}
    if(!ar.sealed){
      if(inside.length){if(ar.sealT<0){ar.sealT=2.5;banner(ar.kind==='boss'?`${FL().boss} awaits. The arena seals!`:`A champion's pit: the doors are closing`,'#ff8a93');sfx('door',audAll());}
        ar.sealT-=dt;
        if(ar.sealT<=0){/* nobody may stand in a doorway when it shuts */
          let blocked=false;for(const t of ar.doors){const tx=(t%N)*T,ty=((t/N)|0)*T;for(const h of G.heroes)if(!h.dead&&h.x+h.r>tx&&h.x-h.r<tx+T&&h.y+h.r>ty&&h.y-h.r<ty+T)blocked=true;for(const m of G.enemies)if(!m.dead&&m.x+m.r>tx&&m.x-m.r<tx+T&&m.y+m.r>ty&&m.y-m.r<ty+T)blocked=true;}
          if(!blocked){ar.sealed=true;advArenaDoors();sfx('gate',audAll());}}}
      else ar.sealT=-1;
      /* nobody fighting: the boss recovers */
      ar.emptyT=inside.length?0:(ar.emptyT||0)+dt;
      if(ar.emptyT>6&&e.hp<e.maxHp){e.hp=Math.min(e.maxHp,e.hp+e.maxHp*(G.adv.kind==='pvp'?0.004:0.012)*dt);if(e.fightT>0)e.fightT=Math.max(0,e.fightT-dt*2);}
    } else if(!inside.length){ar.sealed=false;ar.sealT=-1;advArenaDoors();banner('The arena doors open again','#9aa6bd');}
  }
}
function advArenaDoors(){
  const A=G.adv,L=G.layout;if(!A||!A.arenas)return;
  for(const ar of A.arenas)for(const t of ar.doors)grid[t]=ar.sealed?2:0;
  if(L&&L.stairsDoor)for(const t of L.stairsDoor)grid[t]=A.bossDown?0:2;
  fieldCache.clear();
}
