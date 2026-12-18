/* ---------- online play over the artifact room ---------- */
let roomApi=null,roomTried=false;
(async()=>{
  try{const api=await selfHostedRoomApi();if(api)roomApi=api;}catch(e){}
  for(let i=0;i<40&&!roomApi;i++){
    try{const c=window.claude;if(c&&typeof c.use==='function'){roomApi=await c.use('room');break;}}catch(e){break;}
    await new Promise(r=>setTimeout(r,400));
  }
  roomTried=true;if(G.screen==='menu')showMenu();
})();
const store={get(k,d){try{return localStorage.getItem(k)||d;}catch(e){return d;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
const CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function showOnline(err){
  G.screen='online';
  let cls=store.get('fc-cls','knight');if(!CLASSES[cls])cls='knight';
  const name=store.get('fc-name','');
  const render=(e)=>{
    openOv(`<div class="card"><h2>Play online</h2>
      <p class="sub">${roomApi&&roomApi.selfHosted?'Send this page’s link to your friends. One of you hosts and the others join with the room code. Up to four players; bots fill empty corners.':'Everyone plays from this page on claude.ai, signed in. Share the page with your friends first, then one of you hosts and the others join with the room code. Up to four players; bots fill empty corners.'}</p>
      <div class="row"><label for="nm"><b>Your name</b></label><input class="txt" id="nm" maxlength="16" placeholder="Player" value="${esc(name)}"></div>
      <div style="margin-top:12px"><b>Your class</b>${classCards(cls,-1,false)}</div>
      <div class="cols" style="margin:12px 0">
        <div class="box"><h3>Host a game</h3><p class="sub" style="margin:0 0 10px">You get a room code to give your friends.</p><button class="btn go" id="host">Host a game</button></div>
        <div class="box"><h3>Join a game</h3><div class="row"><input class="txt" id="code" maxlength="4" placeholder="Code, e.g. K7QD" style="width:180px;text-transform:uppercase"><button class="btn" id="join">Join</button></div></div>
      </div>
      ${e?`<p class="err">${esc(e)}</p>`:''}
      <button class="btn" id="back">Back</button></div>`,k=>{if(k==='Escape')showMenu();if(k==='FormEnter'){const c=ov.querySelector('#code');if(c&&c.value)go(false);}});
    ov.querySelectorAll('.cls').forEach(b=>b.onclick=()=>{cls=b.dataset.c;store.set('fc-cls',cls);keepName();render();});
    bind('#host',()=>go(true));bind('#join',()=>go(false));bind('#back',showMenu);
  };
  const keepName=()=>{const n=ov.querySelector('#nm');if(n)store.set('fc-name',n.value.trim().slice(0,16));};
  const go=async(host)=>{
    keepName();const nm=(store.get('fc-name','')||'Player').slice(0,16);
    let code;
    if(host){code='';for(let i=0;i<4;i++)code+=CODE_CHARS[Math.floor(R()*CODE_CHARS.length)];}
    else{code=(ov.querySelector('#code').value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(code.length!==4){render('Room codes are 4 letters or numbers.');return;}}
    try{
      const room=await roomApi.join('fc-'+code.toLowerCase());
      netInit(room,code,host,nm,cls);G.screen='lobby';renderLobby();
    }catch(e2){render('Could not join the room ('+((e2&&e2.code)||'unknown error')+').');}
  };
  render(err);
}
function netInit(room,code,host,name,cls){
  G.net={kind:menuKind,evSeen:0,hitSeen:new Map(),hits:[],hitSeq:0,room,code,host,name,cls,peer:null,peers:new Map(),hostPeer:null,ep:0,pubT:0,pk:null,pa:null,myHero:-1,started:false,lobbyList:[],raceFl:0,duelEp:0,phaseKey:'',drSig:'',pcSig:'',brSig:'',appliedSteal:-1,hostGoneT:0,leftShown:false};
  room.onPeers(ch=>netPeers(ch),err=>{if(G.net)netLost('The connection to the room ended ('+((err&&err.code)||'error')+').');});
}
function netLeave(){const n=G.net;if(!n)return;G.net=null;try{n.room.leave();}catch(e){}}
function netLost(msg){netLeave();G.phase='menu';G.screen='lost';openOv(`<div class="card"><h2>Game over</h2><p class="sub">${esc(msg)}</p><button class="btn go" id="menu">Back to the menu</button></div>`,k=>{if(isConfirm(k))showMenu();});bind('#menu',showMenu);}
function netPeers(ch){
  const n=G.net;if(!n)return;
  const seen=new Set();
  for(const p of ch.peers){if(p.sameTab){n.peer=p.peer;continue;}if(p.kind!=='viewer')continue;seen.add(p.peer);n.peers.set(p.peer,p.presence||{});}
  for(const k of [...n.peers.keys()])if(!seen.has(k))n.peers.delete(k);
  netApply();
}
function renderLobby(){
  const n=G.net;if(!n)return;
  const list=n.host?n.lobbyList:(n.lobbyList||[]);
  const found=n.host||n.hostPeer;
  /* only redraw when something visible changed, so buttons are not replaced mid-click */
  const sig=JSON.stringify([n.host,n.code,!!n.peer,!!found,n.kind,list.map(l=>[l[0],l[1]])]);
  if(sig===n.lobbySig&&G.screen==='lobby'&&ov.style.display==='flex'&&ov.querySelector('.code'))return;
  n.lobbySig=sig;
  openOv(`<div class="card"><h2>${n.host?'Your online game':'Joined game'}</h2>
    <p class="sub">${n.host?(roomApi&&roomApi.selfHosted?'Give your friends this code. They open this same link, choose Play online, and join with it.':'Give your friends this code. They open this same page on claude.ai, choose Play online, and join with it.'):'You are in. The host starts the game when everyone is ready.'}</p>
    <div class="code">${esc(n.code)}</div>
    ${n.host?`<div class="modes" id="lkind" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:10px 0">${[['race','Race'],['coop','Co-op'],['pvp','PvP']].map(k=>`<button class="mode${n.kind===k[0]?' on':''}" data-k="${k[0]}"><b>${k[1]}</b></button>`).join('')}</div>`:`<p class="sub" style="margin:8px 0">Game: <b>${({race:'Race',coop:'Co-op adventure',pvp:'PvP adventure'})[n.kind]||'Race'}</b></p>`}
    <ul class="plist">${list.length?list.map((l,i)=>`<li><span class="dot" style="background:${HERO_COLORS[i]}"></span><b>${esc(l[0])}</b><span class="hint" style="margin:0">${CLASSES[l[1]]?CLASSES[l[1]].name:''}${i===0?' · host':''}</span></li>`).join(''):''}
      ${!found?'<li class="hint" style="margin:0">Looking for the host… check the code if this takes long.</li>':''}
      ${list.length<4&&found?`<li class="hint" style="margin:0">${4-list.length} empty ${4-list.length===1?'corner goes':'corners go'} to bots</li>`:''}</ul>
    ${n.host?`<button class="btn go" id="go"${n.peer?'':' disabled'}>Start the game</button> `:'<span class="hint" style="margin:0 10px 0 0">Waiting for the host to start…</span>'}<button class="btn" id="leave">Leave</button></div>`,k=>{if(isConfirm(k)&&n.host&&n.peer)netStart(false);if(k==='Escape')showMenu();});
  bind('#go',()=>{if(n.peer)netStart(false);});bind('#leave',showMenu);
  ov.querySelectorAll('#lkind [data-k]').forEach(b=>b.onclick=()=>{n.kind=b.dataset.k;menuKind=n.kind;renderLobby();});
}
function netStart(rematch){
  const n=G.net;if(!n||!n.host)return;
  let roster;
  if(rematch&&G.heroes.length){
    roster=G.heroes.map(h=>({human:h.human,name:h.name,short:h.short,cls:h.cls,local:h.local,owner:h.owner,ctrl:h.local&&h.human?'p1':null,persona:h.personaKey}));
  } else {
    roster=n.lobbyList.slice(0,4).map((l,i)=>({human:true,name:l[0],short:l[0].slice(0,8),cls:l[1],local:i===0,owner:i===0?n.peer:l[2],ctrl:i===0?'p1':null}));
    const used=roster.map(r=>r.cls),free=shuffle(CLASS_KEYS.filter(c=>!used.includes(c))).concat(shuffle(CLASS_KEYS.slice())),ps=['sprinter','looter','balanced'];let bi=0;
    while(roster.length<4){roster.push({human:false,persona:ps[bi%3],cls:free[bi],name:BOT_NAMES[bi],local:true,owner:''});bi++;}
  }
  n.started=true;n.ep=(R()*1e9)|0;n.duelEp=0;n.evSeen=0;n.hitSeen=new Map();G.mode='online';
  beginGame(roster,n.kind);
}
function hostState(){
  const n=G.net;
  if(!n.started)return {ph:'lobby',kd:n.kind,lb:n.lobbyList.map(l=>[l[0],l[1]])};
  const H=G.heroes;
  return {ep:n.ep,ph:G.phase==='champion'?'outro':G.phase,fl:G.floor,nf:G.floors,sd:G.seed,pw:G.prevWooden,
    ro:H.map(h=>[h.id,h.name,h.cls,h.owner,h.personaKey]),
    pts:H.map(h=>h.points),stk:H.map(h=>h.streak),bty:H.map(h=>h.bounty),pl:H.map(h=>h.place),ft:H.map(h=>Math.round(h.finishTime*10)),fd:H.map(h=>h.finished?1:0),tt:H.map(h=>Math.round(h.totalTime*10)),hi:H.map(h=>h.places.join('')),
    dr:G.draft&&G.phase==='draft'?{p:G.draft.pool.map(a=>a.id),t:G.draft.taken.map(x=>x?x.id:-1),u:G.draft.turn,o:G.draft.order.map(h=>h.id),q:G.draft.seq}:0,
    pc:G.pact&&G.phase==='pact'?{h:G.pact.h.id,r:G.pact.relic.id,d:G.pact.d}:0,
    sp:G.shop&&G.phase==='shop'?{f:G.shop.fl,d:G.shop.st.map(x=>x.done?1:0)}:0,
    br:G.bracket?{s:G.bracket.seeds.map(h=>h.id),i:G.bracket.idx,m:G.bracket.matches.map(m=>[m.a?m.a.id:-1,m.b?m.b.id:-1,m.winner?m.winner.id:-1,m.loser?m.loser.id:-1])}:0,
    av:G.adv&&(G.phase==='adv'||G.phase==='advOver'||G.phase==='shop')?advHostAv():0,
    du:G.duel?{e:G.duel.ep,w:G.duel.winner?G.duel.winner.id:-1,l:G.duel.loser?G.duel.loser.id:-1,st:G.duel.steal||0,t:Math.round(G.duel.t*10)/10}:0};
}
function heroState(h){
  const qs=G.QS[h.q];
  const f=(h.dead?1:0)|(h.dashT>0?2:0)|(h.finished?4:0)|(h.invuln>0?8:0)|(h.shadowT>0?16:0)|(h.swingT>0?32:0)|(h.cine?64:0);
  return [h.id,Math.round(h.x),Math.round(h.y),Math.round(h.heading*100),Math.ceil(Math.max(0,h.hp)),Math.round(h.maxHpNow),f,h.keys,h.debt,qs&&qs.locked?qs.locked.id:-1,
    h.finished?Math.round(h.finishTime*10):0,G.phase==='race'?Math.round(progress(h)):0,h.artifacts.map(a=>a.id).join('.'),G.phase==='duel'||G.phase==='adv'?h.shots:0,Math.round(h.aim*100),G.floor,G.duel?G.duel.ep:-1,h.deaths,h.pacts,h.shortcuts,h.gold,h.level,h.bonusHp||0,h.potions,Math.round(h.xp*10)/10,h.hurtEvt&255,h.downed?1:0,Math.round((h.reviveT||0)*10),h.deathN||0,h.killedBy,h.lostGold||0,(h.reviveEvt||0)&255,
    h.weapon?h.weapon.code:'',Math.round(h.mana||0),Math.round(h.maxMana||0),h.manaPots|0,(h.bag||[]).length,(h.drinkEvt||0)&255,h.drinkK==='mp'?1:0,h.ward>0?Math.ceil(h.ward):0,h.frozen>0?1:0,h.human?(h.bag||[]).map(w=>w.code).join(','):''];
}
function applyHeroState(h,st){
  const sameFloor=st[15]===G.floor,inDuel=(G.phase==='duel'||G.phase==='duelResult')&&G.duel&&(h===G.duel.a||h===G.duel.b)&&st[16]===G.duel.ep;
  h.nx=st[1];h.ny=st[2];h.heading=st[3]/100;h.hp=st[4];h.maxHpNow=st[5];
  const f=st[6];
  if(G.phase==='race'&&sameFloor){h.dead=!!(f&1);if((f&4)&&!h.finished){h.finished=true;h.finishTime=st[10]/10;}}
  if(inDuel)h.dead=!!(f&1);
  if(G.phase==='adv'&&sameFloor&&st.length>26){h.dead=!!(f&1);h.downed=!!st[26];h.reviveT=st[27]/10;h.reviveEvt=st[31];
    if(st[28]>(h.seenDeath||0)){h.seenDeath=st[28];h.deathN=st[28];h.killedBy=st[29];h.lostGold=st[30];advOnDeath(h);}}
  h.dashT=f&2?0.05:0;h.invuln=f&8?0.05:0;h.shadowT=f&16?0.05:0;if(f&32)h.swingT=0.1;h.netCine=!!(f&64);
  h.keys=st[7];h.debt=st[8];h.netProg=st[11];
  if(G.phase==='race'&&sameFloor){const qs=G.QS[h.q];if(qs){const lk=st[9]>=0?qs.byId.get(st[9])||null:null,go=h.keys>=KEYS_NEEDED;if(qs.locked!==lk||qs.gateOpen!==go){qs.locked=lk;qs.gateOpen=go;applyDoorState(h.q);}}}
  if(st.length>20){h.gold=st[20]|0;h.potions=st[23]|0;h.xp=st[24]|0;if(st[25]!==undefined)h.hurtEvt=st[25];}
  const lv=st.length>21?st[21]|0:h.level,bh=st.length>22?st[22]|0:h.bonusHp;
  if(st[12]!==h.artsKey||lv!==h.level||bh!==h.bonusHp){h.artsKey=st[12];h.level=lv;h.bonusHp=bh;const hp=h.hp,mh=h.maxHpNow;h.artifacts=st[12]?st[12].split('.').map(id=>ITEM_BY_ID[id]).filter(Boolean):[];h.stats=null;recalc(h);h.hp=hp;h.maxHpNow=mh;}
  h.aim=st[14]/100;h.deaths=st[17];h.pacts=st[18];h.shortcuts=st[19];
  if(st.length>32){if(st[32]&&(!h.weapon||h.weapon.code!==st[32])){const w=weaponFromCode(st[32]);if(w){h.weapon=w;h.weaponEvt=(h.weaponEvt||0)+1;const hp=h.hp,mh=h.maxHpNow;recalc(h);h.hp=hp;h.maxHpNow=mh;}}
    h.mana=st[33];h.maxMana=st[34];h.manaPots=st[35];h.bagN=st[36];if(st[37]!==h.drinkEvt){h.drinkEvt=st[37];h.drinkK=st[38]?'mp':'hp';}h.ward=st[39]||0;h.frozen=st[40]?0.2:0;
    if(typeof st[41]==='string'&&st[41]!==h.bagKey){h.bagKey=st[41];h.bag=st[41]?st[41].split(',').map(weaponFromCode).filter(Boolean):[];}}
  if(inDuel&&G.phase==='duel'&&Array.isArray(st[13]))netShots(h,st[13]);
  if(G.phase==='adv'&&sameFloor&&Array.isArray(st[13]))netShots(h,st[13]);
}
function netLerp(h,dt){if(Math.hypot(h.nx-h.x,h.ny-h.y)>80){h.x=h.nx;h.y=h.ny;}else{const k=1-Math.exp(-14*dt);h.x+=(h.nx-h.x)*k;h.y+=(h.ny-h.y)*k;}}
function netShot(h,type,a,hv){
  if(!G.net||(G.phase!=='duel'&&G.phase!=='adv')||!h.local)return;
  const s=h.stats;h.shotSeq++;
  h.shots.push([h.shotSeq,TYPES.indexOf(type),Math.round(h.x),Math.round(h.y),Math.round(a*1000)/1000,Math.round(s.dmg*10)/10,Math.round(s.projSpeed),Math.round(s.range),s.pierce,Math.round(s.aoe),s.multishot,Math.round(s.arc*100)/100,Math.round(s.crit*100)/100,s.critMult,hv?1:0]);
  if(h.shots.length>(G.phase==='adv'?3:6))h.shots.shift();
}
function netSkill(h,slot,aim,dmg){
  if(!G.net||(G.phase!=='duel'&&G.phase!=='adv')||!h.local)return;
  h.shotSeq++;h.shots.push([h.shotSeq,20+slot,Math.round(h.x),Math.round(h.y),Math.round(aim.a*1000)/1000,Math.round(dmg*10)/10,Math.round(aim.tx),Math.round(aim.ty)]);
  if(h.shots.length>(G.phase==='adv'?3:6))h.shots.shift();
}
function netShots(h,list){
  for(const r of list){
    if(r[0]<=h.seenSeq)continue;h.seenSeq=r[0];
    if(r[1]>=20){if(SKILLS[h.cls]&&SKILLS[h.cls][r[1]-20])castSkill(h,r[1]-20,{x:r[2],y:r[3],a:r[4],dmg:r[5],tx:r[6],ty:r[7]},true);continue;}
    const type=TYPES[r[1]],s={dmg:r[5],projSpeed:r[6],range:r[7],pierce:r[8],aoe:r[9],multishot:r[10],arc:r[11],crit:r[12],critMult:r[13],lowHpDmg:0,bossDmg:0,lifesteal:0};
    const tg=heroTargets(h).filter(t=>t.local);
    h.aim=r[4];h.swingT=0.2;
    if(type==='melee')meleeSwing(h,r[2],r[3],r[4],s,tg,!!r[14]);
    else{const n=s.multishot,spread=type==='dagger'?0.17:(type==='arrow'?0.07:(type==='bolt'?0.11:0.14));for(let i=0;i<n;i++)spawnProj(h,type,r[4]+(i-(n-1)/2)*spread,s,true,r[2],r[3]);}
  }
}
function netApply(){
  const n=G.net;if(!n)return;
  if(n.host){
    if(!n.started){
      n.lobbyList=[[n.name,n.cls,n.peer||'']];
      for(const [peer,p] of n.peers)if(p&&p.v===2&&p.role==='guest'&&p.code===n.code&&n.lobbyList.length<4)n.lobbyList.push([String(p.nm||'Player').slice(0,16),CLASSES[p.cls]?p.cls:'knight',peer]);
      if(G.screen==='lobby')renderLobby();
      return;
    }
    for(const h of G.heroes){
      if(h.local)continue;
      const p=n.peers.get(h.owner);
      if(!p){if(!h.gone){h.gone=true;banner(`${h.name} left the game`,'#ff8a93');}continue;}
      h.gone=false;
      const st=Array.isArray(p.hs)?p.hs.find(s=>s&&s[0]===h.id):null;if(st)applyHeroState(h,st);
      if(G.phase==='adv'&&Array.isArray(p.ht)&&p.hf===G.floor)advApplyHits(h,h.owner,p.ht);
      if(G.phase==='adv'&&Array.isArray(p.wc)&&p.hf===G.floor)for(const c of p.wc)if(Array.isArray(c)&&c[1]===h.id)advClaimWeapon(h,c[0]);
      if(G.phase==='draft'&&G.draft&&p.pk&&p.pk.fl===G.floor&&pickerOf(G.draft)===h&&p.pk.t===G.draft.turn&&p.pk.i>=0&&p.pk.i<G.draft.pool.length&&!G.draft.taken[p.pk.i])draftTake(p.pk.i);
      if(G.phase==='pact'&&G.pact&&G.pact.h===h&&!G.pact.d&&p.pa&&p.pa.fl===G.floor)pactDecide(!!p.pa.y);
      if(G.phase==='shop'&&G.shop&&p.sh&&p.sh.fl===G.floor&&p.sh.d)G.shop.st[h.id].done=true;
    }
    return;
  }
  let hp=null,hpeer=null;
  for(const [peer,p] of n.peers)if(p&&p.v===2&&p.role==='host'&&p.code===n.code){hp=p;hpeer=peer;break;}
  if(!hp){if(G.screen==='lobby'&&n.hostPeer){n.hostPeer=null;renderLobby();}return;}
  const first=!n.hostPeer;n.hostPeer=hpeer;n.hostGoneT=0;
  if(hp.gs)applyHostState(hp.gs);
  if(G.phase==='adv'&&G.adv){if(hp.mo)advApplyMonsters(hp.mo);if(Array.isArray(hp.ev))advApplyEvents(hp.ev);if(hp.wl)advApplyWeapons(hp.wl);}
  if(first&&G.screen==='lobby')renderLobby();
  if(!n.started)return;
  for(const [peer,p] of n.peers){
    if(!Array.isArray(p.hs))continue;
    for(const st of p.hs){if(!st)continue;const h=G.heroes[st[0]];if(!h||h.local)continue;if(h.owner===peer||(h.owner===''&&peer===hpeer))applyHeroState(h,st);}
  }
}
function draftFrom(dr){return {order:dr.o.map(id=>G.heroes[id]),seq:dr.q,pool:dr.p.map(id=>ITEM_BY_ID[id]),taken:dr.t.map(x=>x<0?null:G.heroes[x]),turn:dr.u,sel:G.draft?G.draft.sel:0,botT:1};}
function bracketFrom(br){const lb=['Semifinal 1','Semifinal 2','Final'],H=i=>i>=0?G.heroes[i]:null;G.bracket={seeds:br.s.map(i=>G.heroes[i]),idx:br.i,matches:br.m.map((m,i)=>({a:H(m[0]),b:H(m[1]),winner:H(m[2]),loser:H(m[3]),label:lb[i]}))};}
function applyHostState(gs){
  const n=G.net;
  if(gs.ph==='lobby'){n.lobbyList=gs.lb||[];if(gs.kd&&gs.kd!==n.kind){n.kind=gs.kd;n.lobbySig='';}if(n.started){n.started=false;}if(G.screen==='lobby')renderLobby();return;}
  if(!Array.isArray(gs.ro))return;
  if(gs.ep!==n.ep){
    n.ep=gs.ep;n.started=true;n.evSeen=0;n.advKey='';G.adv=null;n.appliedSteal=-1;n.raceFl=0;n.duelEp=-1;n.phaseKey='';n.drSig=n.pcSig=n.brSig='';n.pk=n.pa=n.sh=null;
    G.heroes=gs.ro.map((r,i)=>makeHero(i,{human:!r[4],name:String(r[1]).slice(0,16),short:String(r[1]).slice(0,8),cls:CLASSES[r[2]]?r[2]:'knight',persona:r[4]||'',local:!!n.peer&&r[3]===n.peer,owner:r[3],ctrl:r[3]===n.peer?'p1':null}));
    n.myHero=G.heroes.findIndex(h=>h.local);
    Object.assign(G,{floor:0,mode:'online',screen:'game',bracket:null,draft:null,pact:null,duel:null,outro:null});
  }
  G.heroes.forEach((h,i)=>{h.points=gs.pts[i];h.streak=gs.stk[i];h.bounty=gs.bty[i];h.totalTime=gs.tt[i]/10;h.places=String(gs.hi[i]||'').split('').map(Number);});
  G.prevWooden=gs.pw;G.floors=gs.nf||3;
  const key=gs.ph+':'+gs.fl+':'+(gs.du?gs.du.e:0);
  if(gs.ph==='race'){
    if(n.raceFl!==gs.fl){n.raceFl=gs.fl;n.pk=n.pa=n.sh=null;buildFloor(gs.sd,gs.fl);}
    G.heroes.forEach((h,i)=>{if(gs.pl[i]>=0&&h.place<0){h.place=gs.pl[i];const m=MEDALS[h.place];banner(`${h.name} takes ${m.n.toLowerCase()}`,m.c);}});
  } else if((gs.ph==='adv'||gs.ph==='advOver')&&gs.av){
    const k2=gs.fl+':'+gs.sd;
    if(!G.adv||G.adv.kind!==gs.av.k)advInit(gs.av.k);
    if(gs.ph==='adv'&&n.advKey!==k2){n.advKey=k2;n.pk=n.pa=n.sh=null;advBuildFloor(gs.sd,gs.fl);}
    if(n.advKey===k2)advApplyHost(gs.av);
    if(gs.ph==='advOver'&&G.phase!=='advOver'){advApplyHost(gs.av);advEnd();}
  } else if(gs.ph==='results'){
    if(n.phaseKey!==key){G.heroes.forEach((h,i)=>{h.place=gs.pl[i];h.finishTime=gs.ft[i]/10;h.finished=!!gs.fd[i];});G.phase='results';showResults(G.heroes.slice().sort((a,b)=>a.place-b.place));}
  } else if(gs.ph==='shop'&&gs.sp){
    if(!G.shop||G.shop.fl!==gs.sp.f||G.phase!=='shop'){G.heroes.forEach((h,i)=>{h.place=gs.pl[i];h.finishTime=gs.ft[i]/10;});
      G.shop={fl:gs.sp.f,order:G.heroes.slice().sort((a,b)=>a.place-b.place),t:0,st:shopState(),sig:''};for(const h of G.heroes)medalGold(h);G.phase='shop';renderShop(true);}
    G.heroes.forEach((h,i)=>{if(!h.local)G.shop.st[i].done=!!gs.sp.d[i];});
    if(gs.av&&G.adv)advApplyHost(gs.av);
  } else if(gs.ph==='draft'&&gs.dr){
    const sig=JSON.stringify(gs.dr);if(n.drSig!==sig){n.drSig=sig;G.draft=draftFrom(gs.dr);G.phase='draft';renderDraft();}
  } else if(gs.ph==='pact'&&gs.pc){
    const sig=gs.fl+JSON.stringify(gs.pc);if(n.pcSig!==sig){n.pcSig=sig;const h=G.heroes[gs.pc.h];G.pact={h,relic:ITEM_BY_ID[gs.pc.r],sel:G.pact&&G.pact.h===h?G.pact.sel:1,d:gs.pc.d,botT:0};G.phase='pact';renderPact();}
  } else if(gs.ph==='bracket'&&gs.br){
    bracketFrom(gs.br);const sig=JSON.stringify(gs.br);if(n.brSig!==sig||G.phase!=='bracket'){n.brSig=sig;G.phase='bracket';showBracket();}
  } else if(gs.ph==='duel'&&gs.du&&gs.br){
    if(n.duelEp!==gs.du.e){n.duelEp=gs.du.e;bracketFrom(gs.br);startDuel();G.duel.ep=gs.du.e;}
  } else if(gs.ph==='duelResult'&&gs.du&&gs.br){
    if(n.phaseKey!==key&&G.duel){
      bracketFrom(gs.br);const D=G.duel;D.winner=G.heroes[gs.du.w];D.loser=G.heroes[gs.du.l];D.t=gs.du.t;
      let steal=null;
      if(gs.du.st&&n.appliedSteal!==gs.du.e){n.appliedSteal=gs.du.e;const [from,to,id]=gs.du.st,it=ITEM_BY_ID[id];steal=it;
        const fh=G.heroes[from],th=G.heroes[to];if(fh.local){const i=fh.artifacts.indexOf(it);if(i>=0){fh.artifacts.splice(i,1);recalc(fh);}}if(th.local&&it)giveArtifact(th,it);}
      G.phase='duelResult';showDuelResult(D,steal);
    }
  } else if(gs.ph==='outro'&&gs.br){
    if(n.phaseKey!==key){bracketFrom(gs.br);startOutro();}
  }
  n.phaseKey=key;
}
function netTick(dt){
  const n=G.net;if(!n)return;
  if(!n.host&&n.started){if(!n.hostPeer||!n.peers.has(n.hostPeer))n.hostGoneT+=dt;else n.hostGoneT=0;if(n.hostGoneT>6&&!n.leftShown){n.leftShown=true;netLost('The host left the game.');return;}}
  n.pubT-=dt;if(n.pubT>0)return;n.pubT=0.05;
  const p={v:2,role:n.host?'host':'guest',code:n.code,nm:n.name,cls:n.cls,hs:n.started?G.heroes.filter(h=>h.local).map(heroState):null,gs:n.host?hostState():null,pk:n.pk,pa:n.pa,sh:n.sh};
  if(n.started&&G.phase==='adv'&&G.adv)advPresence(p);
  else{p.mo=null;p.ev=null;p.ht=null;}
  if(JSON.stringify(p).length>3800&&p.hs)for(const s of p.hs)if(Array.isArray(s[13]))s[13]=s[13].slice(-2);
  n.room.presence(p).catch(()=>{});
}
