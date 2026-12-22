/* ---------- setup ---------- */
const BOT_NAMES=['Vex','Moss','Rook','Ash'];
let autopilot=false;
const isAuto=h=>!h.human||autopilot;
let menuKind='race';
function startLocal(mode,humans,kind){
  kind=kind||menuKind;
  const used=humans.map(h=>h.cls),free=shuffle(CLASS_KEYS.filter(c=>!used.includes(c))).concat(shuffle(CLASS_KEYS.slice()));
  const personas=mode==='2p'?['sprinter','looter']:mode==='1p'?['sprinter','looter','balanced']:['sprinter','looter','balanced','sprinter'];
  const roster=humans.map(hu=>({human:true,ctrl:hu.ctrl,cls:hu.cls,name:hu.ctrl==='p2'?'Player 2':'Player 1'}));
  let bi=0;while(roster.length<4){roster.push({human:false,persona:personas[bi],cls:free[bi],name:BOT_NAMES[bi]});bi++;}
  G.mode=mode;beginGame(roster,kind);
}
function beginGame(roster,kind){
  if(kind==='coop'||kind==='pvp'){startAdventure(kind,roster);return;}
  G.adv=null;
  G.heroes=roster.map((o,i)=>makeHero(i,o));
  if(!(G.net&&!G.net.host))G.floors=[3,5,7].includes(+SET.floors)?+SET.floors:5;
  Object.assign(G,{floor:0,prevWooden:-1,bracket:null,duel:null,draft:null,pact:null,outro:null,screen:'game'});
  nextFloor();
}
function nextFloor(){buildFloor((R()*1e9)|0,G.floor+1);}
function buildFloor(seed,floor){
  G.floor=floor;G.seed=seed;
  const L=genQuadrant(seed,floor);G.layout=L;fillGrid(L);
  actorShim();
  Object.assign(G,{casts:[],hz:[],zones:[],shop:null,minions:[],enemies:[],projs:[],pickups:[],chests:[],runes:[],texts:[],nums:[],swings:[],booms:[],keyFx:[],banner:null,QS:[],duel:null,outro:null,paused:false,hitStop:0});G.fx.length=0;
  for(const h of G.heroes){
    const k=h.q,qs=instQuadrant(L,k);G.QS[k]=qs;
    const [sx,sy]=rotPt(L.spawn.x,L.spawn.y,k);
    Object.assign(h,{x:sx,y:sy,sx,sy,nx:sx,ny:sy,dead:false,finished:false,place:-1,finishTime:0,dashT:0,dashCdT:0,invuln:0,atkT:0,echoT:0,shadowT:0,swingT:0,respawnT:0,jitterT:0,stuckT:0,flash:0,shake:0,cine:null,netCine:false,bossSeen:false,chests:[],rune:null,shots:[],seenSeq:-1,netProg:0,swing:null,potT:0});
    h.heading=h.camYaw=h.moveA=Math.atan2(W/2-sy,W/2-sx);
    h.maxHpNow=h.stats.maxHp;h.hp=h.maxHpNow;h.phoenixLeft=h.stats.phoenix;h.keys=h.stats.startKey;h.mana=h.maxMana;h.skCd=[0,0];h.ward=0;h.frozen=0;
    const [bx,by]=rotPt(L.boss.x,L.boss.y,k);h.boss=makeEnemy('boss',bx,by,k);
    if(h.local){
      for(const s of L.enemies){const [ex,ey]=rotPt(s.x,s.y,k);G.enemies.push(makeEnemy(s.type,ex,ey,k));}
      G.enemies.push(h.boss);
      for(const c of L.chests){const [cx,cy]=rotPt(c.x,c.y,k),ch={x:cx,y:cy,tier:c.tier,q:k,room:roomId(cx,cy),opened:false,warnT:0};G.chests.push(ch);h.chests.push(ch);const rm=qs.byId.get(ch.room);if(rm)rm.chest=ch;}
      for(const fo of L.fountains){const [fx2,fy2]=rotPt(fo.x,fo.y,k);G.pickups.push({kind:'heal',x:fx2,y:fy2,q:k,heal:35,t:Infinity,taken:false,big:true});}
      if(floor>1&&h.id===G.prevWooden){const [rx,ry]=rotPt(L.rune.x,L.rune.y,k);h.rune={x:rx,y:ry,q:k,hold:0,used:false};G.runes.push(h.rune);}
    } else h.boss.ghost=true;
    qs.gateOpen=h.keys>=KEYS_NEEDED;applyDoorState(k);
    if(h.local&&!h.human)planRoute(h);
  }
  G.doorTiles=[];
  for(let k=0;k<4;k++)for(const e of L.edges)for(const [x,y] of e.tiles){const [gx,gy]=rotTile(x,y,k);G.doorTiles.push({t:gy*N+gx,orient:(k%2)?(e.orient==='h'?'v':'h'):e.orient,gate:e.gate,q:k,a:0});}
  renderMap('race');build3D('race');vstate.clear();
  Object.assign(G,{phase:'race',raceTime:0,finished:0,endT:-1,intro:SET.skipCine?null:{kind:'floor',t:0,dur:3.2},countdown:SET.skipCine?3:2,goT:0});
  closeOv();
}
function endRace(){
  const rem=G.heroes.filter(h=>h.place<0).sort((a,b)=>progress(b)-progress(a));
  for(const h of rem){h.place=G.finished++;h.finishTime=G.raceTime+10;}
  const order=G.heroes.slice().sort((a,b)=>a.place-b.place);
  for(const h of G.heroes){const m=MEDALS[h.place];h.points+=m.pts;h.totalTime+=h.finishTime;h.places.push(h.place);h.streak=h.place===0?h.streak+1:0;h.bounty=h.streak>=2?h.streak-1:0;}
  G.prevWooden=order[order.length-1].id;
  G.phase='results';showResults(order);
}

/* ---------- overlays ---------- */
function openOv(html,key){ov.dataset.screen='';ov.innerHTML=html;ov.style.display='flex';ovKey=key||null;G.autoT=0;G.autoFn=null;ov.scrollTop=0;}
function closeOv(){ov.style.display='none';ov.innerHTML='';ovKey=null;G.autoT=0;G.autoFn=null;}
function autoAdvance(sec,fn){if(amHost()&&(!hasHumans()||autopilot)){G.autoT=sec;G.autoFn=fn;}}
const isConfirm=k=>k==='Enter'||k==='Space'||k==='NumpadEnter';
const bind=(sel,fn)=>{const el=ov.querySelector(sel);if(el)el.onclick=fn;};
const dotName=h=>`<span class="dot" style="background:${h.color}"></span>${esc(h.name)}`;
const tags=h=>(h.debt?`<span class="tag debt">Debt ×${h.debt}</span>`:'')+(h.bounty?`<span class="tag bounty">Bounty</span>`:'');
const who=h=>CLASSES[h.cls].name+' · '+(h.human?(G.net?(h.local?'You':'Online'):(h.ctrl==='p2'?'Arrows':(TOUCH?'Touch':SET.p1Scheme==='mouse'?'Mouse':'Keys'))):'Bot '+(h.persona?h.persona.label.toLowerCase():''));
const waitHost='<span class="hint">Waiting for the host…</span>';
const goBtn=(label)=>amHost()?`<button class="btn go" id="go">${label}</button><span class="hint">or press Enter</span>`:waitHost;
let menuMode=TOUCH?'1p':'2p';
function showMenu(){
  if(G.net)netLeave();
  G.phase='menu';G.screen='menu';G.heroes=[];G.duel=null;G.intro=null;G.outro=null;G.adv=null;
  const online=!!roomApi;
  const modes=[['2p','2 players + 2 bots',TOUCH?'Split screen, needs a keyboard':'Split screen on one keyboard'],['1p','1 player + 3 bots','You against three bots'],['online','Play online',online?'Host or join friends with a room code':(roomTried?'Open this page on claude.ai, signed in, to play online':'Checking for online play…')],['watch','Watch 4 bots','Spectate a full run']];
  const KINDS=[['race','Race','Four corners, medals, then duels'],['coop','Co-op','One big shared dungeon, endless floors'],['pvp','PvP','Same dungeon, everyone for themselves']];
  const intro={race:'Four heroes start in the corners of the dungeon. Rooms lock until you clear them, the boss gate needs two keys, and the order you kill your boss in decides your medal and your draft pick. After the last floor the standings become a bracket: Gold fights Wooden, Silver fights Bronze, and the winners meet in the final.',
    coop:'Every floor is a huge labyrinth. Everyone starts somewhere different: find each other, then find the boss arena. Its doors seal once you step in, and the stairs down lie behind it. Weapons drop with rarities and random stats, so gear up on the way. Downed heroes get back up if a friend stands next to them for 3 seconds. It never ends: each floor is harder, and so are you.',
    pvp:`The same big dungeon, but every hero is a rival. Monsters, champions and bosses score points, and so does knocking out another hero (you take a quarter of their gold). Fallen heroes come back after a few seconds. First to ${ADV_PVP_TARGET} points, or the best after floor ${ADV_PVP_FLOORS}, wins.`};
  const rules={race:`<li>Rooms with monsters lock behind you until they're cleared</li>
        <li>Each side room drops a key. Two keys open your boss gate</li>
        <li>Medals score 3, 2, 1 and 0 points and set the draft order; Gold also gets the last card</li>
        <li>Wooden is offered a <b style="color:#ff8a93">Blood Pact</b> and gets a <b style="color:#e056fd">skeleton key</b> next floor. Each costs 1 Debt: −20% max HP in duels</li>
        <li>Two Golds in a row put a bounty on you</li>`,
    coop:`<li>The map fills in as you explore it; champions, the boss and your friends are marked on it</li>
        <li>Find the boss arena in the maze. Champions in their own pits are optional, but drop rare weapons and mark the boss on your map</li>
        <li>Bosses change their attacks as they weaken, enrage if the fight drags on, and punish standing still or hiding at range</li>
        <li>No friendly fire. A downed friend is revived by standing next to them for 3 s. If everyone is down at once, the run ends</li>
        <li>After the boss, the stairs behind its throne open: when one hero arrives, the others have ${ADV_EXIT_CD} s. Then the camp shop and smith</li>
        <li>Loot you knock out of monsters is yours alone. Score: monsters, champions, bosses and floors</li>`,
    pvp:`<li>Your attacks hurt other heroes (at half strength) as well as monsters</li>
        <li>Points: monster 1, elite 3, champion 10, boss 25, rival hero 15</li>
        <li>A knocked-out hero drops a quarter of their gold to whoever did it, and respawns in a safe spot</li>
        <li>The boss kill sends everyone down a floor, with a shop in between</li>`};
  openOv(`<div class="card">
    <h1>Four Corners</h1>
    <div class="modes" id="kind" style="grid-template-columns:repeat(3,minmax(0,1fr))">${KINDS.map(k=>`<button class="mode${k[0]===menuKind?' on':''}" data-k="${k[0]}"><b>${k[1]}</b><span>${k[2]}</span></button>`).join('')}</div>
    <p class="sub" style="margin-top:10px">${intro[menuKind]}</p>
    <div class="modes">${modes.map(m=>`<button class="mode${m[0]===menuMode?' on':''}" data-m="${m[0]}"${m[0]==='online'&&!online?' disabled style="opacity:.5;cursor:not-allowed"':''}><b>${m[1]}</b><span>${m[2]}</span></button>`).join('')}</div>
    <div class="cols">
      <div class="box"><h3>Controls</h3><ul>
        ${TOUCH?'<li><b style="color:#4cc9f0">Touch</b>: left thumb moves, drag on the right side to look, hold <b>Attack</b> (slide while holding to aim), tap <b>Dash</b>, <b>II</b> pauses. Play in landscape</li>':''}
        <li><b style="color:${HERO_COLORS[0]}">Player 1</b>: ${SET.p1Scheme==='mouse'?`<kbd>${kl('p1','fwd')}</kbd><kbd>${kl('p1','left')}</kbd><kbd>${kl('p1','back')}</kbd><kbd>${kl('p1','right')}</kbd> move, mouse to aim (click the game to lock it), left click or <kbd>${kl('p1','atk')}</kbd> attack, right click or <kbd>${kl('p1','dash')}</kbd> dash`:`<kbd>${kl('p1','fwd')}</kbd><kbd>${kl('p1','back')}</kbd> move, <kbd>${kl('p1','left')}</kbd><kbd>${kl('p1','right')}</kbd> turn, <kbd>${kl('p1','sl')}</kbd><kbd>${kl('p1','sr')}</kbd> strafe, <kbd>${kl('p1','atk')}</kbd> attack, <kbd>${kl('p1','dash')}</kbd> dash`}</li>
        <li><b style="color:${HERO_COLORS[1]}">Player 2</b>: <kbd>${kl('p2','fwd')}</kbd><kbd>${kl('p2','back')}</kbd> move, <kbd>${kl('p2','left')}</kbd><kbd>${kl('p2','right')}</kbd> turn, <kbd>${kl('p2','sl')}</kbd><kbd>${kl('p2','sr')}</kbd> strafe, <kbd>${kl('p2','atk')}</kbd> attack, <kbd>${kl('p2','dash')}</kbd> dash</li>
        <li><b>Skills, potions, backpack</b>: P1 <kbd>${kl('p1','sk1')}</kbd> <kbd>${kl('p1','sk2')}</kbd> skills (cost mana), <kbd>${kl('p1','pot1')}</kbd> health potion, <kbd>${kl('p1','pot2')}</kbd> mana potion, <kbd>${kl('p1','bag')}</kbd> or <kbd>B</kbd> backpack · P2 <kbd>${kl('p2','sk1')}</kbd> <kbd>${kl('p2','sk2')}</kbd> <kbd>${kl('p2','pot1')}</kbd> <kbd>${kl('p2','pot2')}</kbd> <kbd>${kl('p2','bag')}</kbd>${TOUCH?' · on touch, use the SKILL, HP, MP and backpack buttons':''}</li>
        <li>Solo or online, Player 2's keys work for you too. Gamepads: sticks move and turn, X attacks, A dashes, Y and LB skills, B health potion, LT mana potion, Back opens the backpack</li>
        <li>${menuKind==='race'?"Shots go exactly where you aim. Monsters only take damage once you're inside their room":'Shots go exactly where you aim. Monsters notice you when you enter their room or come close'}</li>
        <li><kbd>Esc</kbd> pauses. Hold <kbd>Tab</kbd> to fast-forward while only bots play. Keys, mouse and sound are in Settings</li></ul></div>
      <div class="box"><h3>Rules</h3><ul>
        ${rules[menuKind]}</ul></div>
    </div>
    <p class="sub" style="font-size:12px;opacity:.65;margin:10px 0 0">Skeleton anatomy: BodyParts3D, © The Database Center for Life Science, CC BY 4.0, via open-anatomy-3d, modified. Bodies: MakeHuman (CC0). Stone and wood scans: ambientCG (CC0). Motion: KayKit (CC0).</p>
    ${menuKind==='race'?`<div class="row"><b style="margin-right:4px">Game length</b><div class="seg" id="len">${[3,5,7].map(n=>`<button class="btn${+SET.floors===n?' go':''}" data-n="${n}">${n} floors</button>`).join('')}</div><span class="hint" style="margin:0">${({3:'about 8 minutes',5:'about 13 minutes',7:'about 20 minutes'})[SET.floors]||''}</span></div>`:''}
    <div class="row"><button class="btn go" id="start">Continue</button><button class="btn" id="settings">Settings</button><span class="hint" style="margin:0">or press Enter</span></div>
  </div>`,k=>{if(isConfirm(k))menuGo();else if(/^Digit[1-4]$/.test(k)){const m=['2p','1p','online','watch'][+k.slice(5)-1];if(m!=='online'||online){menuMode=m;showMenu();}}});
  ov.querySelectorAll('.mode[data-m]').forEach(b=>b.onclick=()=>{if(b.disabled)return;menuMode=b.dataset.m;showMenu();});
  ov.querySelectorAll('.mode[data-k]').forEach(b=>b.onclick=()=>{menuKind=b.dataset.k;showMenu();});
  bind('#start',menuGo);bind('#settings',()=>showSettings(showMenu));
  bindLen();
}
function bindLen(){ov.querySelectorAll('#len [data-n]').forEach(b=>b.onclick=()=>{SET.floors=+b.dataset.n;saveSettings();showMenu();});}
function menuGo(){if(menuMode==='watch')startLocal('watch',[],menuKind);else if(menuMode==='online'){if(roomApi)showOnline();}else showClassSelect(menuMode);}
function classCards(sel,cursor,p2){
  return `<div class="classes">${CLASS_KEYS.map((c,i)=>{const C=CLASSES[c],b=C.base;return `<button class="cls${sel===c?' on':''}${p2?' p2':''}" data-c="${c}" style="${cursor===i&&sel!==c?'box-shadow:0 0 0 2px '+(p2?'#f72585':'#e9edf4'):''}"><img class="por" alt="" src="${PORTRAIT[c]}">
    <b style="color:${C.col}">${C.name}</b><i style="color:#8d97aa">${b.maxHp} HP · ${C.atk==='melee'?'melee':'ranged'}</i><span>${C.blurb}</span></button>`;}).join('')}</div>`;
}
function showClassSelect(mode){
  G.screen='class';
  const players=mode==='2p'?['p1','p2']:['p1'],st={p1:{c:null,i:0},p2:{c:null,i:1}};
  const render=()=>{
    openOv(`<div class="card"><h2>Choose your class</h2><p class="sub">Every class has its own attack, dash and class-only items in chests.</p>
      ${players.map(p=>`<div style="margin-top:10px"><b style="color:${p==='p1'?HERO_COLORS[0]:HERO_COLORS[1]}">${p==='p1'?'Player 1':'Player 2'}</b> <span class="hint">${TOUCH&&p==='p1'?'Tap a class to pick it':p==='p1'?'<kbd>A</kbd> <kbd>D</kbd> to choose, <kbd>Space</kbd> to lock in':'<kbd>←</kbd> <kbd>→</kbd> to choose, <kbd>Enter</kbd> to lock in'}${TOUCH&&p==='p1'?'':', or click'}</span>
        <div data-p="${p}">${classCards(st[p].c,st[p].i,p==='p2')}</div></div>`).join('')}
      <div class="row" style="margin-top:12px"><button class="btn" id="back">Back</button></div></div>`,k=>{
        if(k==='Escape'){showMenu();return;}
        for(const p of players){const L=p==='p1'?'KeyA':'ArrowLeft',Rt=p==='p1'?'KeyD':'ArrowRight',C=p==='p1'?['Space']:['Enter','NumpadEnter'];
          if(k===L){st[p].i=(st[p].i+CLASS_KEYS.length-1)%CLASS_KEYS.length;st[p].c=null;render();}else if(k===Rt){st[p].i=(st[p].i+1)%CLASS_KEYS.length;st[p].c=null;render();}else if(C.includes(k)){st[p].c=CLASS_KEYS[st[p].i];check();}}
      });
    ov.querySelectorAll('[data-p]').forEach(row=>row.querySelectorAll('.cls').forEach(b=>b.onclick=()=>{const p=row.dataset.p;st[p].c=b.dataset.c;st[p].i=CLASS_KEYS.indexOf(b.dataset.c);check();}));
    bind('#back',showMenu);
  };
  const check=()=>{if(players.every(p=>st[p].c))startLocal(mode,players.map(p=>({ctrl:p,cls:st[p].c})));else render();};
  render();
}
function showResults(order){
  const rows=order.map((h,i)=>{const m=MEDALS[i];return `<tr><td><span class="medal" style="background:${m.c}">${m.n}</span></td><td>${dotName(h)}${tags(h)}</td><td>${CLASSES[h.cls].name}</td><td>${h.finishTime<G.raceTime+5&&i<order.length-1||h.finished?fmtTime(h.finishTime):'did not finish'}</td><td>+${m.pts}</td><td><b>${h.points}</b></td></tr>`;}).join('');
  const w=order[order.length-1],notes=[`<b>${esc(w.name)}</b> finished Wooden: a Blood Pact is on offer after the draft${G.floor<G.floors?', plus a skeleton key on the next floor':''}.`];
  for(const h of G.heroes)if(h.bounty>0&&h.place===0)notes.push(`<b>${esc(h.name)}</b> has won Gold ${h.streak} floors running and now carries a bounty.`);
  const go=()=>startShop(order);
  openOv(`<div class="card"><h2>${esc(FL().name)}: results</h2>
    <p class="sub">${esc(order[0].name)} slew the boss first. Medals pay gold (${MEDAL_GOLD.join(' / ')}) for the shop, then the draft follows medal order.</p>
    <table class="tbl"><thead><tr><th>Medal</th><th>Hero</th><th>Class</th><th>Boss down at</th><th>Points</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="note">${notes.join('<br>')}</div>${goBtn('Go to the shop')}</div>`,k=>{if(isConfirm(k)&&amHost())go();});
  bind('#go',go);autoAdvance(3,go);
}
function startDraft(order){
  const w=[[0.62,0.33,0.05],[0.4,0.5,0.1],[0.28,0.55,0.17],[0.2,0.56,0.24]][Math.min(3,G.floor-1)];
  const pool=[];for(let g=0;pool.length<5&&g<300;g++){const a=rollItem(w,null,0);if(!pool.includes(a))pool.push(a);}
  G.draft={order,seq:[0,1,2,3,0],pool,taken:new Array(pool.length).fill(null),turn:0,sel:0,botT:1};
  G.phase='draft';renderDraft();
}
function pickerOf(D){return D.turn<D.seq.length?D.order[D.seq[D.turn]]:null;}
function firstFree(from,dir){const D=G.draft,n=D.pool.length;for(let i=0;i<n;i++){const j=((from+dir*i)%n+n)%n;if(!D.taken[j])return j;}return -1;}
function myPick(p){return p&&p.local&&p.human&&!autopilot&&!(G.net&&G.net.pk&&G.net.pk.fl===G.floor&&G.net.pk.t===G.draft.turn);}
function renderDraft(){
  const D=G.draft,picker=pickerOf(D);if(!picker)return;
  if(D.sel<0||D.taken[D.sel])D.sel=firstFree(Math.max(0,D.sel),1);
  const mine=myPick(picker);
  const order=D.seq.map((oi,i)=>`<span class="chip${i===D.turn?' now':''}${i<D.turn?' done':''}"><span class="dot" style="background:${MEDALS[oi].c};margin:0"></span>${esc(D.order[oi].name)}</span>`).join('');
  const cards=D.pool.map((a,i)=>{const t=D.taken[i],rc=RARITY[a.rarity].c;return `<button class="art${t?' taken':''}${!t&&mine&&i===D.sel?' sel':''}" data-i="${i}" style="border-color:${t?'var(--line)':rc}"${t?' disabled':''}>
    <div class="rar" style="color:${rc}">${RARITY[a.rarity].n}</div><div class="nm">${esc(a.name)}</div><div class="ds">${esc(a.desc)}</div>
    ${t?`<div class="by" style="color:${t.color}">Taken by ${esc(t.name)}</div>`:''}</button>`;}).join('');
  const keysTxt=picker.ctrl==='p2'?'<kbd>←</kbd> <kbd>→</kbd> to choose, <kbd>Enter</kbd> to take':'<kbd>A</kbd> <kbd>D</kbd> to choose, <kbd>Space</kbd> to take';
  const prompt=mine?`${esc(picker.name)}, take one: ${keysTxt}, or click a card`:`${esc(picker.name)} is choosing…`;
  openOv(`<div class="card"><h2>Draft after floor ${G.floor}</h2>
    <p class="sub">Five artifacts, picked in medal order. Gold chooses first and also takes the card nobody picked.</p>
    <div class="order">${order}</div><div class="cards">${cards}</div><p class="prompt" style="color:${picker.color}">${prompt}</p></div>`,k=>draftKey(k));
  ov.querySelectorAll('.art').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;if(myPick(pickerOf(G.draft))&&!G.draft.taken[i])humanDraft(i);});
}
function draftKey(k){
  const D=G.draft,p=pickerOf(D);if(!myPick(p))return;
  const L=p.ctrl==='p2'?['ArrowLeft']:['KeyA','ArrowLeft'],Rt=p.ctrl==='p2'?['ArrowRight']:['KeyD','ArrowRight'],C=p.ctrl==='p2'?['Enter','NumpadEnter']:['Space','Enter'];
  if(L.includes(k)){D.sel=firstFree(D.sel-1,-1);renderDraft();}
  else if(Rt.includes(k)){D.sel=firstFree(D.sel+1,1);renderDraft();}
  else if(C.includes(k)&&D.sel>=0)humanDraft(D.sel);
}
function humanDraft(i){
  const D=G.draft,p=pickerOf(D);
  if(amHost()){draftTake(i);return;}
  giveArtifact(p,D.pool[i]);G.net.pk={fl:G.floor,t:D.turn,i};renderDraft();
}
function draftTake(i){
  const D=G.draft,p=pickerOf(D);if(!p||D.taken[i])return;
  D.taken[i]=p;sfx('pick',0.8);if(p.local)giveArtifact(p,D.pool[i]);D.turn++;D.botT=0.9;
  if(D.turn>=D.seq.length){startPact();return;}
  D.sel=firstFree(0,1);renderDraft();
}
function updateDraftBots(dt){
  if(!G.draft)return;
  const D=G.draft,p=pickerOf(D);if(!p)return;
  if(!amHost()){if(p.local&&autopilot&&!(G.net.pk&&G.net.pk.fl===G.floor&&G.net.pk.t===D.turn)){D.botT-=dt;if(D.botT<=0){D.botT=1;const i=firstFree(0,1);if(i>=0)humanDraft(i);}}return;}
  if(p.human&&!p.gone&&!(p.local&&autopilot))return;
  D.botT-=dt;if(D.botT>0)return;
  const pr=(p.persona||PERSONAS.balanced).pref;let best=-1,bs=-1;
  D.pool.forEach((a,i)=>{if(D.taken[i])return;const s=a.rarity*10+(pr.includes(a.id)?6:0)+R()*4;if(s>bs){bs=s;best=i;}});
  if(best>=0)draftTake(best);
}
function startPact(){
  const h=G.draft.order[G.draft.order.length-1];
  G.pact={h,relic:CURSED[Math.floor(R()*CURSED.length)],sel:1,botT:1.3,d:0};
  G.phase='pact';renderPact();
}
function myPact(){const P=G.pact;return P&&!P.d&&P.h.local&&P.h.human&&!autopilot&&!(G.net&&G.net.pa&&G.net.pa.fl===G.floor);}
function renderPact(){
  const P=G.pact,h=P.h,mine=myPact();
  const keysTxt=h.ctrl==='p2'?'<kbd>←</kbd> <kbd>→</kbd> to choose, <kbd>Enter</kbd> to confirm':'<kbd>A</kbd> <kbd>D</kbd> to choose, <kbd>Space</kbd> to confirm';
  openOv(`<div class="card"><h2>A Blood Pact for ${esc(h.name)}</h2>
    <p class="sub">Wooden gets a deal: a cursed relic that is strong right now, paid back in the duels.</p>
    <div class="pact"><div class="rar" style="color:#ff5a67;font-weight:800;font-size:13px">Cursed</div><div class="nm">${esc(P.relic.name)}</div><div>${esc(P.relic.desc)}</div>
      <div style="margin-top:8px;color:#ff8a93;font-weight:700">Cost: +1 Debt, −20% max HP in every duel. ${esc(h.name)} has ${h.debt} Debt now.</div></div>
    ${mine?`<button class="btn red${P.sel===0?' on':''}" id="acc">Accept the pact</button> <button class="btn${P.sel===1?' on':''}" id="dec">Decline</button>
    <p class="prompt" style="color:${h.color}">${esc(h.name)}: ${keysTxt}, or click</p>`:`<p class="prompt" style="color:${h.color}">${esc(h.name)} is deciding…</p>`}</div>`,k=>{
      if(!myPact())return;
      const L=h.ctrl==='p2'?['ArrowLeft']:['KeyA','ArrowLeft'],Rt=h.ctrl==='p2'?['ArrowRight']:['KeyD','ArrowRight'],C=h.ctrl==='p2'?['Enter','NumpadEnter']:['Space','Enter'];
      if(L.includes(k)||Rt.includes(k)){P.sel=1-P.sel;renderPact();}else if(C.includes(k))humanPact(P.sel===0);
    });
  bind('#acc',()=>{if(myPact())humanPact(true);});bind('#dec',()=>{if(myPact())humanPact(false);});
}
function humanPact(yes){
  if(amHost()){pactDecide(yes);return;}
  const P=G.pact;if(yes){giveArtifact(P.h,P.relic);P.h.debt++;P.h.pacts++;}
  G.net.pa={fl:G.floor,y:yes?1:0};renderPact();
}
function updatePactBot(dt){
  const P=G.pact;if(!P||P.d)return;
  if(!amHost()){if(P.h.local&&autopilot&&!(G.net.pa&&G.net.pa.fl===G.floor)){P.botT=(P.botT||1)-dt;if(P.botT<=0)humanPact(R()<0.5);}return;}
  if(P.h.human&&!P.h.gone&&!(P.h.local&&autopilot))return;
  P.botT-=dt;if(P.botT<=0)pactDecide(R()<(P.h.persona||PERSONAS.balanced).pact);
}
function pactDecide(yes){
  const P=G.pact;if(!P||P.d)return;P.d=yes?1:2;
  if(yes&&P.h.local){giveArtifact(P.h,P.relic);P.h.debt++;P.h.pacts++;}
  if(yes&&!P.h.local)P.h.pacts++;
  if(G.floor<G.floors)nextFloor();else startBracket();
}
function startBracket(){
  const s=G.heroes.slice().sort((a,b)=>b.points-a.points||a.totalTime-b.totalTime);
  G.bracket={seeds:s,idx:0,matches:[{a:s[0],b:s[3],label:'Semifinal 1',winner:null,loser:null},{a:s[1],b:s[2],label:'Semifinal 2',winner:null,loser:null},{a:null,b:null,label:'Final',winner:null,loser:null}]};
  G.phase='bracket';showBracket();
}
/* duel HP grows with game length, because every floor adds drafted damage */
function duelHp(h){const n=Math.max(0,(G.floors||3)-1);return Math.round(h.stats.maxHp*2.5*(1+0.4*n)*Math.max(0.4,1-0.2*h.debt));}
function showBracket(){
  const B=G.bracket,next=B.matches[Math.min(B.idx,2)];
  const seedRows=B.seeds.map((h,i)=>`<tr><td>#${i+1}</td><td>${dotName(h)}${tags(h)}</td><td>${CLASSES[h.cls].name}</td><td>${h.points}</td><td>${h.places.map(p=>MEDALS[p].n[0]).join(' ')}</td><td>${duelHp(h)}</td><td>${h.artifacts.length}</td></tr>`).join('');
  const side=(h,m)=>h?`<div class="vs ${m.winner===h?'won':m.winner?'lost':''}"><span>${dotName(h)}</span><span>#${B.seeds.indexOf(h)+1}</span></div>`:`<div class="vs" style="color:var(--mute)">Winner of a semifinal</div>`;
  const matches=B.matches.map((m,i)=>`<div class="match${i===B.idx?' next':''}"><div class="lb">${m.label}${i===B.idx?' · next':''}</div>${side(m.a,m)}${side(m.b,m)}</div>`).join('');
  const go=()=>startDuel();
  const humanIn=next.a&&next.b&&(next.a.human||next.b.human);
  openOv(`<div class="card"><h2>${B.idx===0?'The bracket':'Bracket'}</h2>
    <p class="sub">Seeded by points, then total time. Debt lowers duel HP; a bounty is claimed by whoever knocks its holder out.</p>
    ${B.idx===0?`<table class="tbl"><thead><tr><th>Seed</th><th>Hero</th><th>Class</th><th>Points</th><th>Medals</th><th>Duel HP</th><th>Items</th></tr></thead><tbody>${seedRows}</tbody></table>`:''}
    <div class="bracket">${matches}</div>
    ${amHost()?`<button class="btn go" id="go">Start ${next.label.toLowerCase()}: ${esc(next.a.name)} vs ${esc(next.b.name)}</button><span class="hint">or press Enter${humanIn?'':' · bots only, hold Tab to fast-forward'}</span>`:waitHost}</div>`,k=>{if(isConfirm(k)&&amHost())go();});
  bind('#go',go);autoAdvance(3.5,go);
}
function startDuel(){
  const B=G.bracket,m=B.matches[B.idx];
  buildArena();
  [[m.a,-1],[m.b,1]].forEach(([h,side])=>{
    Object.assign(h,{x:W/2+side*190,y:W/2,dead:false,finished:false,invuln:0,dashT:0,dashCdT:0,atkT:0.3,echoT:0,shadowT:0,swingT:0,jitterT:0,stuckT:0,flash:0,shake:0,fx:-side,fy:0,aim:side>0?Math.PI:0,cine:null,netCine:false,shots:[],seenSeq:-1});
    h.nx=h.x;h.ny=h.y;h.heading=h.camYaw=h.moveA=side>0?Math.PI:0;
    h.swing=null;h.maxHpNow=duelHp(h);h.hp=h.maxHpNow;h.phoenixLeft=h.stats.phoenix;h.mana=h.maxMana;h.skCd=[0,0];h.ward=0;h.frozen=0;h.orbitDir=R()<0.5?1:-1;h.orbitFlipT=rand(1.5,3);
  });
  if(G.net&&G.net.host)G.net.duelEp++;
  Object.assign(G,{casts:[],hz:[],zones:[],projs:[],texts:[],nums:[],enemies:[],pickups:[],chests:[],runes:[],swings:[],booms:[],keyFx:[],banner:null,paused:false,hitStop:0});
  G.duel={m,a:m.a,b:m.b,t:0,ring:0,winner:null,loser:null,endT:-1,ep:G.net?G.net.duelEp:0,steal:0};
  Object.assign(G,{intro:SET.skipCine?null:{kind:'duel',t:0,dur:3},countdown:SET.skipCine?3:2,goT:0,phase:'duel'});closeOv();
}
function buildArena(){
  setMapSize(54,6,null);grid.fill(1);
  for(let y=12;y<=41;y++)for(let x=12;x<=41;x++)grid[y*N+x]=0;
  for(const [px,py] of [[19,19],[33,19],[19,33],[33,33],[26,15],[26,37]])for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)grid[(py+dy)*N+px+dx]=1;
  G.QS=[];G.doorTiles=[];fieldCache.clear();renderMap('arena');build3D('arena');vstate.clear();
}
function duelOver(loser){
  const D=G.duel;if(!D||D.winner)return;
  D.loser=loser;D.winner=loser===D.a?D.b:D.a;D.endT=1.8;loser.dead=true;
  banner(`${D.winner.name} wins ${D.m.label.toLowerCase()}`,D.winner.color);sfx('medal',audAll());
}
function duelResolved(){
  const D=G.duel,B=G.bracket,m=D.m;m.winner=D.winner;m.loser=D.loser;
  let steal=null;
  if(D.loser.bounty>0&&D.loser.artifacts.length){
    const pool=D.loser.artifacts.filter(a=>a.rarity<3),src=pool.length?pool:D.loser.artifacts;
    steal=src.slice().sort((a,b)=>b.rarity-a.rarity)[0];
    if(D.loser.local){D.loser.artifacts.splice(D.loser.artifacts.indexOf(steal),1);recalc(D.loser);}
    if(D.winner.local)giveArtifact(D.winner,steal);
    D.steal=[D.loser.id,D.winner.id,steal.id];D.loser.bounty=0;
  }
  B.idx++;
  if(B.idx===2){B.matches[2].a=B.matches[0].winner;B.matches[2].b=B.matches[1].winner;}
  G.phase='duelResult';showDuelResult(D,steal);
}
function showDuelResult(D,steal){
  const B=G.bracket,last=B.idx>=3;
  const go=()=>{if(last)startOutro();else{G.phase='bracket';showBracket();}};
  openOv(`<div class="card"><h2 style="color:${D.winner.color}">${esc(D.winner.name)} wins</h2>
    <p class="sub">${D.m.label}: ${esc(D.winner.name)} the ${CLASSES[D.winner.cls].name.toLowerCase()} knocked out ${esc(D.loser.name)}${D.t?` after ${D.t.toFixed(1)} s`:''}.</p>
    ${steal?`<div class="note">Bounty claimed: ${esc(D.winner.name)} steals <b style="color:${RARITY[steal.rarity].c}">${esc(steal.name)}</b> from ${esc(D.loser.name)}.</div>`:''}
    ${goBtn(last?'See the champion':'Back to the bracket')}</div>`,k=>{if(isConfirm(k)&&amHost())go();});
  bind('#go',go);autoAdvance(3,go);
}
function startOutro(){
  const B=G.bracket,champ=B.matches[2].winner;
  if(G.mapKind!=='arena')buildArena();
  champ.x=W/2;champ.y=W/2;champ.nx=champ.x;champ.ny=champ.y;champ.dead=false;
  G.duel={m:B.matches[2],a:champ,b:champ,t:0,ring:0,winner:champ,loser:B.matches[2].loser,endT:-1,ep:G.duel?G.duel.ep:0,steal:0};
  G.projs=[];G.outro={t:0,dur:5,h:champ};G.phase='outro';closeOv();
}
function showChampion(){
  const B=G.bracket,champ=B.matches[2].winner,runner=B.matches[2].loser;
  G.phase='champion';
  const fin=h=>h===champ?'Champion':h===runner?'Runner-up':'Semifinal';
  const rows=B.seeds.map(h=>`<tr><td>${dotName(h)}</td><td>${CLASSES[h.cls].name}</td><td>${fin(h)}</td><td>${h.places.map(p=>MEDALS[p].n[0]).join(' ')}</td><td>${h.points}</td><td>${h.artifacts.length}</td><td>${h.pacts} / ${h.shortcuts}</td><td>${h.deaths}</td></tr>`).join('');
  openOv(`<div class="card"><h1 style="color:${champ.color}">${esc(champ.name)} is the last one standing</h1>
    <p class="sub">The ${CLASSES[champ.cls].name.toLowerCase()} started as seed #${B.seeds.indexOf(champ)+1} with ${champ.points} points, ${champ.artifacts.length} items and ${champ.debt} Debt.</p>
    <table class="tbl"><thead><tr><th>Hero</th><th>Class</th><th>Finish</th><th>Medals</th><th>Points</th><th>Items</th><th>Pacts / keys</th><th>Deaths</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="note"><b>Questions for this playtest:</b> Did the top seed win, or did the catch-up tools turn it around? Did any class feel stronger than the rest? Did the locked rooms slow the race the right amount?</div>
    ${amHost()?`<button class="btn go" id="again">Play again</button> `:waitHost+' '}<button class="btn" id="menu">${G.net?'Leave':'Change mode'}</button></div>`,k=>{if(isConfirm(k)&&amHost())again();});
  const again=()=>{if(G.net)netStart(true);else startLocal(G.mode,G.heroes.filter(h=>h.human).map(h=>({ctrl:h.ctrl,cls:h.cls})),'race');};
  bind('#again',again);bind('#menu',showMenu);
}
/* ---------- the shop between floors: every hero shops at once ---------- */
const MEDAL_GOLD=[15,12,9,18];
const SHOP_W=[[0.6,0.37,0.03],[0.45,0.47,0.08],[0.35,0.5,0.15],[0.3,0.5,0.2]];
function shopOffers(h,rr){
  const r=mulberry32(((G.seed>>>0)^(h.id*7919+rr*104729+G.floor*7307))>>>0),w=SHOP_W[Math.min(3,G.floor-1)],out=[];
  for(let g=0;out.length<2&&g<60;g++){const x=r(),rar=x<w[0]?0:(x<w[0]+w[1]?1:2);let pool;
    if(r()<0.4){pool=CLASS_ITEMS.filter(a=>a.cls===h.cls&&a.rarity===Math.max(1,rar));if(!pool.length)pool=CLASS_ITEMS.filter(a=>a.cls===h.cls);}else pool=ITEMS.filter(a=>a.rarity===rar);
    const a=pool[Math.floor(r()*pool.length)];if(a&&!out.includes(a))out.push(a);}
  return out;
}
const ITEM_PRICE=[55,95,150];
function shopPrices(h,st){return {potion:16,mana:14,hp:25+10*(h.hpBuys||0),reroll:6+4*st.rr,weapon:Math.round(45+18*G.floor)};}
function shopOpts(h,st){
  const P=shopPrices(h,st),offers=shopOffers(h,st.rr);
  const wo=shopWeapon(h,st);
  return [{k:'potion',name:'Health potion',desc:`Drink with ${keyLabel((h.ctrl==='p2'?SET.keys.p2:SET.keys.p1).pot1)}: heals 45%. Held: ${h.potions}/${POT_MAX}`,price:P.potion,ok:h.potions<POT_MAX},
    {k:'mana',name:'Mana potion',desc:`Drink with ${keyLabel((h.ctrl==='p2'?SET.keys.p2:SET.keys.p1).pot2)}: restores 60% mana. Held: ${h.manaPots}/${POT_MAX}`,price:P.mana,ok:h.manaPots<POT_MAX},
    {k:'hp',name:'Vital tonic',desc:'+15 max HP for the rest of the game',price:P.hp,ok:true},
    ...(wo?[{k:'weapon',w:wo,name:wo.name,desc:`${WRARITY[wo.rarity].n} weapon, item level ${wo.ilvl}${wo.aff.length?': '+wo.aff.map(a=>a.txt).join(', '):''}${wo.uniq?'. '+wo.desc:''}`,price:P.weapon+wo.rarity*30,ok:!st.wb,rar:Math.min(2,wo.rarity),wcol:WRARITY[wo.rarity].c}]:[]),
    ...offers.map((a,i)=>({k:'item',i,a,name:a.name,desc:a.desc,price:ITEM_PRICE[a.rarity],ok:!st.bought[i],rar:a.rarity})),
    {k:'reroll',name:'Reroll',desc:'New item offers',price:P.reroll,ok:true},
    {k:'done',name:'Done',desc:'Leave the shop',price:0,ok:true}];
}
function shopState(){return G.heroes.map(()=>({done:false,sel:0,rr:0,bought:[false,false],botT:rand(0.7,1.5)}));}
function medalGold(h){if(h.local&&h.goldFl!==G.floor&&h.place>=0){h.goldFl=G.floor;h.gold+=MEDAL_GOLD[h.place]||0;}}
function startShop(order){
  G.shop={fl:G.floor,order,t:0,st:shopState(),sig:''};
  for(const h of G.heroes)medalGold(h);
  G.phase='shop';renderShop();
}
const myShop=h=>h.local&&h.human&&!autopilot;
function shopBuy(h,idx){
  const S=G.shop;if(!S||!h.local)return false;const st=S.st[h.id];if(st.done)return false;
  const o=shopOpts(h,st)[idx];if(!o)return false;
  if(o.k==='done'){st.done=true;}
  else{if(!o.ok||h.gold<o.price)return false;h.gold-=o.price;
    if(o.k==='potion')h.potions++;
    else if(o.k==='mana')h.manaPots++;
    else if(o.k==='weapon'){st.wb=true;gainWeapon(h,o.w);}
    else if(o.k==='hp'){h.bonusHp=(h.bonusHp||0)+15;h.hpBuys=(h.hpBuys||0)+1;recalc(h);}
    else if(o.k==='item'){st.bought[o.i]=true;giveArtifact(h,o.a);}
    else if(o.k==='reroll'){st.rr++;st.bought=[false,false];st.wb=false;}
    sfx(o.k==='reroll'?'ui':'coin',0.8);}
  if(G.net&&!G.net.host)G.net.sh={fl:G.floor,d:st.done?1:0,r:st.rr};
  return true;
}
function botShop(h){
  const st=G.shop.st[h.id],p=h.persona||PERSONAS.balanced,find=k=>shopOpts(h,st).findIndex(o=>o.k===k);
  const P=()=>shopPrices(h,st);
  if(h.potions<2&&h.gold>=P().potion)shopBuy(h,find('potion'));
  if(h.manaPots<2&&h.gold>=P().mana)shopBuy(h,find('mana'));
  {const i=find('weapon');if(i>=0){const o=shopOpts(h,st)[i];if(o.ok&&h.gold>=o.price+20&&weaponPower(h,o.w)>weaponPower(h,h.weapon)*1.1)shopBuy(h,i);}}
  for(let pass=0;pass<2;pass++){
    const opts=shopOpts(h,st);let best=-1,bs=0;
    opts.forEach((o,i)=>{if(o.k!=='item'||!o.ok||h.gold<o.price)return;const sc=o.rar*10+(p.pref.includes(o.a.id)?8:0)+(o.a.cls?4:0)+(p===PERSONAS.looter?4:0);if(sc>bs&&(o.rar>=1||h.gold>o.price*2.5)){bs=sc;best=i;}});
    if(best>=0){shopBuy(h,best);continue;}
    if(pass===0&&h.gold>=100)shopBuy(h,find('reroll'));
  }
  if(h.potions<3&&h.gold>=P().potion+25)shopBuy(h,find('potion'));
  if(h.manaPots<3&&h.gold>=P().mana+25)shopBuy(h,find('mana'));
  if(h.gold>=P().hp+15)shopBuy(h,find('hp'));
  shopBuy(h,find('done'));
}
function shopKey(k){
  const S=G.shop;if(!S)return;
  for(const h of G.heroes){if(!myShop(h))continue;const st=S.st[h.id];if(st.done)continue;
    const solo=G.heroes.filter(myShop).length===1,p2=h.ctrl==='p2';
    const L=p2?['ArrowLeft','ArrowUp']:solo?['KeyA','KeyW','ArrowLeft','ArrowUp']:['KeyA','KeyW'],Rt=p2?['ArrowRight','ArrowDown']:solo?['KeyD','KeyS','ArrowRight','ArrowDown']:['KeyD','KeyS'],C=p2?['Enter','NumpadEnter']:solo?['Space','Enter','NumpadEnter']:['Space'];
    const n=shopOpts(h,st).length;
    if(L.includes(k)){st.sel=(st.sel+n-1)%n;renderShop(true);}
    else if(Rt.includes(k)){st.sel=(st.sel+1)%n;renderShop(true);}
    else if(C.includes(k)){shopBuy(h,st.sel);renderShop(true);}
  }
}
function renderShop(force){
  const S=G.shop;if(!S)return;
  const sig=JSON.stringify(G.heroes.map(h=>[S.st[h.id].done,h.gold,S.st[h.id].sel,S.st[h.id].rr,S.st[h.id].bought,h.potions,h.manaPots,h.bonusHp,S.st[h.id].wb]));
  if(!force&&sig===S.sig&&ov.querySelector('.shop'))return;S.sig=sig;
  const mine=G.heroes.filter(myShop);
  const panel=h=>{const st=S.st[h.id],opts=shopOpts(h,st),p2=h.ctrl==='p2',solo=mine.length===1;
    const keys=p2?'<kbd>←</kbd> <kbd>→</kbd> choose, <kbd>Enter</kbd> buy':(solo?'<kbd>A</kbd> <kbd>D</kbd> or arrows choose, <kbd>Space</kbd> buy':'<kbd>A</kbd> <kbd>D</kbd> choose, <kbd>Space</kbd> buy');
    return `<div class="box" style="flex:1;min-width:280px;border-color:${h.color}"><h3 style="color:${h.color}">${esc(h.name)} · ${h.gold} gold</h3>
      <p class="hint" style="margin:0 0 6px">Level ${h.level} · ${h.potions} health / ${h.manaPots} mana potions · ${Math.round(h.stats.maxHp)} max HP · <span style="color:${WRARITY[h.weapon.rarity].c}">${esc(h.weapon.name)}</span>${st.done?' · <b>done</b>':''}</p>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px">${opts.map((o,i)=>{const can=!st.done&&(o.k==='done'||(o.ok&&h.gold>=o.price)),rc=o.wcol||(o.rar!==undefined?RARITY[o.rar].c:(o.k==='done'?'#80ed99':'#9aa6bd'));
        return `<button class="art${!st.done&&i===st.sel?' sel':''}${o.k==='item'&&!o.ok?' taken':''}" data-h="${h.id}" data-i="${i}" style="border-color:${rc};min-width:0;min-height:0;padding:6px 8px;margin:0;width:auto;font-size:12px${can?'':';opacity:.55'}">
          <div class="rar" style="color:${rc}">${o.k==='weapon'?WRARITY[o.w.rarity].n+' weapon':o.rar!==undefined?RARITY[o.rar].n:(o.k==='done'?'':'Shop')}</div><div class="nm" style="font-size:14px">${esc(o.name)}</div><div class="ds" style="font-size:11px;line-height:1.25">${esc(o.desc)}</div>
          <div class="by" style="color:#ffd166;margin-top:3px;position:static">${o.k==='done'?'':((o.k==='item'||o.k==='weapon')&&!o.ok?'Sold':o.price+' gold')}</div></button>`;}).join('')}</div>
      ${st.done?'':`<p class="prompt" style="color:${h.color}">${keys}, or click</p>`}</div>`;};
  const others=G.heroes.filter(h=>!myShop(h)).map(h=>`<span class="chip${S.st[h.id].done?' done':' now'}"><span class="dot" style="background:${h.color};margin:0"></span>${esc(h.name)} · ${S.st[h.id].done?'done':'shopping…'}</span>`).join('');
  openOv(`<div class="card shop"><h2>${G.adv?'Camp':'Shop'} after floor ${G.floor}</h2>
    <p class="sub">${G.adv?`Spend the gold from monsters${G.adv.kind==='pvp'?' and rivals':''}. Everyone shops at the same time; floor ${G.floor+1} starts when all are done.`:'Spend the gold from monsters and medals. Everyone shops at the same time; the draft starts when all are done.'}</p>
    <div style="display:flex;gap:12px;flex-wrap:wrap">${mine.map(panel).join('')}</div>
    <div class="order" style="margin-top:10px">${others}</div></div>`,k=>shopKey(k));
  ov.querySelectorAll('.art[data-h]').forEach(b=>b.onclick=()=>{const h=G.heroes[+b.dataset.h];if(!myShop(h))return;const st=G.shop.st[h.id];st.sel=+b.dataset.i;shopBuy(h,st.sel);renderShop(true);});
}
function updateShop(dt){
  const S=G.shop;if(!S)return;S.t+=dt;
  for(const h of G.heroes){const st=S.st[h.id];if(st.done)continue;
    if(h.local&&isAuto(h)){st.botT-=dt;if(st.botT<=0)botShop(h);}
    else if(amHost()&&!h.local&&h.gone)st.done=true;}
  if(amHost()){
    if(S.t>75)for(const st of S.st)st.done=true;
    if(S.st.every(st=>st.done)){const order=S.order;G.shop=null;if(G.adv){advAfterShop();return;}startDraft(order);return;}
  }
  renderShop(false);
}
/* the renderer of this build picks models by enemy type: register the new types so it can draw them */
function actorShim(){
  try{if(typeof ACTOR!=='object'||!ACTOR)return;
    const W2={sk_minion:'w_blade',sk_rogue:'w_crossbow',sk_warrior:'w_axe',sk_mage:'w_staff'};
    for(const k in ETYPES){if(ACTOR[k]||k==='boss')continue;const d=ETYPES[k];ACTOR[k]={f:d.model,rig:d.model.startsWith('sk_')?'skel':'hero',h:0.72*d.scale,w:W2[d.model]};}
    if(typeof GEO==='object'&&GEO.grunt)for(const k in ETYPES)if(!GEO[k]&&k!=='boss')GEO[k]=ETYPES[k].mini?GEO.elite:GEO.grunt;
  }catch(e){}
}
/* test hook for balance scripts: lets a headless check set up duels with chosen classes and items */
window.FCT={makeHero,giveArtifact,rollItem,startDuel,ITEMS,CLASS_ITEMS,CURSED,CLASSES,ETYPES,shopBuy,shopOpts,gainXp};

/* the camp smith: one weapon for your class each visit, a little better than the floor's drops */
function shopWeapon(h,st){const rr=mulberry32(((G.seed>>>0)^(h.id*15485863+st.rr*32452843+G.floor*49979687))>>>0);return rollWeapon(h.cls,G.floor+1,0.35,rr);}
