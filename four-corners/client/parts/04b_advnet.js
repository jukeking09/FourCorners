/* ---------- online Adventure: the host owns the monsters; guests send hits, the host sends monster state and events ---------- */
const ETYPE_KEYS=Object.keys(ETYPES),ATK_KEYS=['melee','shoot','cast','slam','spin','charge','summon','leap'],TELE_KEYS=['circle','cone','line','fan','cast','ring','cross'];
const MOVE_KEYS=['','slam','cleave','charge','charge2','leap','quake','spin','barrage','ring','spiral','_burst','pools','rain','mines','beam','wall','cross','nova','teleport','summon'];
const NET_PRES_MAX=3850;
function advInit(kind){
  G.adv={kind,score:0,floorsCleared:0,teamKills:0,goldTotal:0,over:false,winner:-1,evSeq:0,ev:[]};G.floors=kind==='pvp'?ADV_PVP_FLOORS:0;
  for(const h of G.heroes)Object.assign(h,{score:0,kills:0,pk:0,deathN:0,seenDeath:0,killedBy:-1,lostGold:0,downed:false,reviveT:0});
}
function advHostAv(){
  const A=G.adv,H=G.heroes;
  return {k:A.kind,ts:A.score,sc:H.map(h=>h.score|0),kl:H.map(h=>h.kills|0),pk:H.map(h=>h.pk|0),go:A.gateOpen?1:0,ml:A.minisLeft|0,bd:A.bossDown?1:0,
    ex:A.exit?[Math.round(A.exit.x),Math.round(A.exit.y)]:0,ec:Math.round((A.exitCd||0)*10),ov:A.over?1:0,wn:A.winner,fc:A.floorsCleared,tk:A.teamKills,
    as:(A.arenas||[]).reduce((m,a,i)=>m|(a.sealed?1<<i:0),0),rv:A.revealed?1:0};
}
function advApplyHost(av){
  const A=G.adv;if(!A)return;
  A.score=av.ts;A.teamKills=av.tk;A.floorsCleared=av.fc;A.winner=av.wn;A.over=!!av.ov;
  G.heroes.forEach((h,i)=>{h.score=av.sc[i]|0;h.kills=av.kl[i]|0;h.pk=av.pk[i]|0;});
  if(G.phase!=='adv')return;
  A.minisLeft=av.ml;
  if(A.arenas&&av.as!=null){let ch=false;A.arenas.forEach((a,i)=>{const sl=!!(av.as&(1<<i));if(sl!==a.sealed){a.sealed=sl;ch=true;}});if(ch)advArenaDoors();}
  if(av.rv&&!A.revealed)advRevealBoss('The boss arena is marked on your map');
  if(av.bd&&!A.bossDown){A.bossDown=true;if(A.stairs)A.stairs.open=true;A.exit=av.ex?{x:av.ex[0],y:av.ex[1]}:{x:A.stairs.x,y:A.stairs.y};A.boss.dead=true;advArenaDoors();banner(`${FL().boss} is slain!`,'#ffd166');sfx('medal',audAll());advBossItems();}
  A.exitCd=av.ec>0?av.ec/10:-1;
}
/* ---------- host side ---------- */
function advMonsterRow(e){
  let fl=(e.active?1:0)|(e.spin>0?2:0)|(e.daze>0?4:0)|(e.fuse>0?8:0)|(e.warn?16:0)|(e.rush>0?32:0)|(e.teleObj&&e.tele>0?64:0)|(e.minionOf?128:0)|((e.nextPat|0)&3)<<8|(e.enraged?1024:0)|(e.shielded>0?2048:0)|(e.frozen>0?4096:0)|((e.phase|0)&3)<<13;
  const row=[e.id,ETYPE_KEYS.indexOf(e.type),Math.round(e.x),Math.round(e.y),Math.max(1,Math.round(e.hp/e.maxHp*1000)),Math.round((e.face||0)*100),fl,
    ((e.atkEvt|0)&255)|((ATK_KEYS.indexOf(e.atkKind)+1)<<8),((e.hurtEvt|0)&255)|(((e.blockEvt|0)&255)<<8),Math.round((e.air||0)*10),e.type==='boss'||e.mini?Math.max(0,MOVE_KEYS.indexOf(e.moveK||''))+100*Math.round(e.enrageT||0):0];
  if(e.tele>0||(e.warn&&e.teleKind==='fan'))row.push(Math.max(0,TELE_KEYS.indexOf(e.teleKind)),Math.round((e.teleA||0)*100),Math.round(e.teleR||0),Math.round((e.tele||0)*100),Math.round((e.teleDur||0.6)*100),e.teleX!=null?Math.round(e.teleX):-1,e.teleY!=null?Math.round(e.teleY):-1,Math.round(e.teleW||0),Math.round(e.teleR0||0),e.teleN|0);
  return row;
}
function advMonsterState(cap){
  const A=G.adv,rem=G.heroes.filter(h=>!h.local&&!h.gone),list=[];
  if(rem.length)for(const e of G.enemies){if(e.dead)continue;let d=1e9;for(const h of rem){const dd=Math.abs(h.x-e.x)+Math.abs(h.y-e.y);if(dd<d)d=dd;}if(d>620)continue;
    const home=!e.active&&Math.abs(e.x-e.hx)<2&&Math.abs(e.y-e.hy)<2&&e.hp>=e.maxHp;list.push([d+(home?2000:0)+(e.type==='boss'||e.mini?-200:0),e]);}
  list.sort((a,b)=>a[0]-b[0]);
  /* dead monsters as a hex bit mask over ids */
  let dm='';for(let i=0;i<A.eSeq;i+=4){let v=0;for(let b=0;b<4;b++){const e=A.eMap.get(i+b);if(e&&e.dead)v|=1<<b;}dm+=v.toString(16);}
  return {f:G.floor,d:dm,l:list.slice(0,cap).map(x=>advMonsterRow(x[1]))};
}
function advPresence(p){
  const n=G.net,A=G.adv;
  if(n.host){
    const now=G.raceTime;let evs=A.ev.filter(e=>e.t>now-0.45).map(e=>[e.s,...e.d]);
    let cap=36;p.mo=advMonsterState(cap);p.ev=evs.slice(-40);p.ht=null;p.wl=advWeaponState();
    let len=JSON.stringify(p).length;
    while(len>NET_PRES_MAX&&cap>6){cap-=6;p.mo.l=p.mo.l.slice(0,cap);len=JSON.stringify(p).length;}
    if(len>NET_PRES_MAX&&p.hs)for(const s of p.hs)if(Array.isArray(s[13]))s[13]=s[13].slice(-1);
    len=JSON.stringify(p).length;
    /* last resort: drop the oldest monster-shot events, never hurts, kills or hazards */
    while(len>NET_PRES_MAX){const i=p.ev.findIndex(e=>e[1]===0);if(i<0)break;len-=JSON.stringify(p.ev[i]).length+1;p.ev.splice(i,1);}
    A.presLen=len;A.presMo=p.mo.l.length;
  } else {
    const t=performance.now();n.hits=(n.hits||[]).filter(x=>t-x.t<700);if(n.hits.length>24)n.hits=n.hits.slice(-24);
    p.ht=n.hits.map(x=>x.d);p.hf=G.floor;p.mo=null;p.ev=null;
    n.wc=(n.wc||[]).filter(c=>t-c[2]<3000);p.wc=n.wc.map(c=>[c[0],c[1]]);
  }
}
function advApplyHits(h,peer,list){
  const n=G.net,A=G.adv;let seen=n.hitSeen.get(peer)||0;
  for(const r of list){if(!Array.isArray(r)||r[0]<=seen)continue;seen=r[0];
    const e=A.eMap.get(r[1]);if(!e||e.dead)continue;
    damageEnemy(e,Math.max(0,r[2]/10),h,!!r[3]);if(r[5]&&!e.dead)knock(e,r[4]/100,r[5]);if(r[7]&&!e.dead)e.frozen=r[7]/10;}
  n.hitSeen.set(peer,seen);
}
/* ---------- guest side ---------- */
function advApplyMonsters(mo){
  const A=G.adv;if(!mo||mo.f!==G.floor||!A.eMap)return;
  const dm=String(mo.d||''),isDead=id=>{const c=dm[id>>2];return c!==undefined&&(parseInt(c,16)>>(id&3))&1;};
  for(let i=0;i<dm.length;i++){const v=parseInt(dm[i],16);if(!v)continue;for(let b=0;b<4;b++)if(v&(1<<b)){const e=A.eMap.get(i*4+b);if(e&&!e.dead){e.dead=true;e.hp=0;}}}
  const now=performance.now();
  for(const r of mo.l||[]){let e=A.eMap.get(r[0]);
    if(!e){if(isDead(r[0]))continue;const type=ETYPE_KEYS[r[1]];if(!type)continue;e=makeEnemy(type,r[2],r[3],-1);e.id=r[0];if(r[6]&128){e.minionOf={};e.scale=+(e.scale*0.75).toFixed(2);}A.eMap.set(e.id,e);G.enemies.push(e);}
    if(e.dead)continue;
    e.nx=r[2];e.ny=r[3];e.hp=r[4]/1000*e.maxHp;e.face=r[5]/100;const fl=r[6];
    e.active=!!(fl&1);e.spin=fl&2?0.1:0;e.daze=fl&4?0.1:0;e.fuse=fl&8?0.1:0;e.warn=!!(fl&16);e.rush=fl&32?0.1:0;e.nextPat=(fl>>8)&3;
    e.atkEvt=r[7]&255;e.atkKind=ATK_KEYS[(r[7]>>8)-1]||'melee';e.hurtEvt=r[8]&255;e.blockEvt=(r[8]>>8)&255;e.air=(r[9]||0)/10;
    e.enraged=!!(fl&1024);e.shielded=fl&2048?0.2:0;e.frozen=fl&4096?0.2:0;e.phase=((fl>>13)&3)||1;if(e.type==='boss'||e.mini){e.moveK=MOVE_KEYS[(r[10]|0)%100]||'';e.enrageT=Math.floor((r[10]|0)/100);}
    if(r.length>11){e.teleKind=TELE_KEYS[r[11]]||'circle';e.teleA=r[12]/100;e.teleR=r[13];e.tele=r[14]/100;e.teleDur=r[15]/100;e.teleX=r[16]>=0?r[16]:null;e.teleY=r[17]>=0?r[17]:null;e.teleW=r[18]||0;e.teleR0=r[19]||0;e.teleN=r[20]||0;
      if(fl&64){if(!e.teleObj)e.teleObj={};}else e.teleObj=null;}
    else{e.tele=0;e.teleObj=null;if(!(fl&16))e.warn=false;}
    e.netAt=now;}
}
function advApplyEvents(list){
  const n=G.net;let seen=n.evSeen||0;
  for(const r of list){if(!Array.isArray(r)||r[0]<=seen)continue;seen=r[0];const c=r[1];
    if(c===0){const [x,y,a,sp,dm]=[r[2],r[3],r[4]/100,r[5],r[6]/10];G.projs.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:4,dmg:dm,team:'e',owner:-1,q:-1,life:4,pierce:0,hit:null,kind:'enemy',col:'#ff7b54',rolled:0});sfx('pew',audAt(x,y)*0.5);}
    else if(c===1){if(G.zones.length<80){const z={x:r[2],y:r[3],r:r[4],t:0,dur:r[5]/100,dmg:r[6]/10,q:-1,col:r[7]||'#ff3b3b',kind:r[8]||'zone',done:false,fxT:0};if(r[9]){z.shape=r[9];z.a=r[10]/100;z.len=r[11];z.w=r[12];z.r0=r[13];}if(r[14])z.linger=r[14]/10;G.zones.push(z);}}
    else if(c===2){const h=G.heroes[r[2]];if(h&&h.local)hurtHero(h,r[3]/10,r[4]/100);}
    else if(c===3){const h=G.heroes[r[2]],e=G.adv.eMap.get(r[3]);if(h&&h.local&&e){advKillLocal(h,e);}}
    else if(c===5){const [x,y,nn,sp,off,dm]=[r[2],r[3],r[4],r[5],r[6]/100,r[7]/10];for(let i=0;i<nn;i++){const a=off+i*Math.PI*2/nn;G.projs.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:4,dmg:dm,team:'e',owner:-1,q:-1,life:4,pierce:0,hit:null,kind:'enemy',col:'#ff7b54',rolled:0});}sfx('bossShot',audAt(x,y)*0.6);}
    else if(c===4){G.booms.push({x:r[2],y:r[3],r:r[4],t:0,col:r[5]||'#ff7b39'});sfx('slam',audAt(r[2],r[3])*0.7);}}
  n.evSeen=seen;
}

/* ---------- shared weapons: the host lists what lies on the ground and who took what ---------- */
function advWeaponState(){
  const A=G.adv,rem=G.heroes.filter(h=>!h.local&&!h.gone),d=[];
  for(const p of G.pickups){if(p.kind!=='weapon'||p.taken||p.rack)continue;let near=!rem.length;for(const h of rem)if(Math.abs(h.x-p.x)+Math.abs(h.y-p.y)<900)near=true;if(near)d.push([p.id,Math.round(p.x),Math.round(p.y),p.w.code]);}
  const rk=[];for(const id of A.wTaken)if(id<1000)rk.push(id);
  return {f:G.floor,d:d.slice(-14),k:A.claims.map(c=>[c[0],c[1]]),r:rk};
}
function advApplyWeapons(wl){
  const A=G.adv;if(!wl||wl.f!==G.floor||!A.wTaken)return;
  for(const [id,hid] of wl.k||[]){if(A.wTaken.has(id))continue;A.wTaken.add(id);const p=G.pickups.find(q=>q.kind==='weapon'&&q.id===id);const h=G.heroes[hid];
    if(p){p.taken=true;if(h&&h.local)gainWeapon(h,p.w);else if(h)fx(p.x,p.y,WRARITY[p.w.rarity].c,10,1);}}
  for(const id of wl.r||[]){if(A.wTaken.has(id))continue;A.wTaken.add(id);const p=G.pickups.find(q=>q.kind==='weapon'&&q.id===id);if(p)p.taken=true;}
  const live=new Set();
  for(const [id,x,y,code] of wl.d||[]){live.add(id);if(A.wTaken.has(id))continue;if(G.pickups.some(q=>q.kind==='weapon'&&q.id===id))continue;const w=weaponFromCode(code);if(!w)continue;
    G.pickups.push({kind:'weapon',id,w,key:w.key,rarity:w.rarity,x,y,q:-1,shared:true,t:Infinity,taken:false});}
}
