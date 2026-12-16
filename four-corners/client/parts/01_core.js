const gl=document.getElementById('gl'),hud=document.getElementById('hud'),hctx=hud.getContext('2d'),ov=document.getElementById('ov');
const T=18,CELL=9,Q=27,N=54,W=N*T,STEP=1/60,KEYS_NEEDED=2;

/* ---------- utils ---------- */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const R=Math.random,rand=(a,b)=>a+R()*(b-a),clamp=(v,a,b)=>v<a?a:(v>b?b:v);
function shuffle(a,r=R){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function fmtTime(t){const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(1);}
function hexA(h,a){const n=parseInt(h.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function angDiff(a,b){let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;else if(d<-Math.PI)d+=Math.PI*2;return d;}
const ease=t=>t<0?0:t>1?1:t*t*(3-2*t);

/* ---------- data ---------- */
const HERO_COLORS=['#4cc9f0','#f72585','#f8961e','#80ed99'];
const MEDALS=[{n:'Gold',c:'#ffd166',pts:3},{n:'Silver',c:'#cfd8e3',pts:2},{n:'Bronze',c:'#d08c4f',pts:1},{n:'Wooden',c:'#a47148',pts:0}];
const RARITY=[{n:'Common',c:'#aab4c3'},{n:'Rare',c:'#4ea8ff'},{n:'Legendary',c:'#ffb703'},{n:'Cursed',c:'#ff5a67'}];
const CLASSES={
  knight:{name:'Knight',col:'#cfd8e3',atk:'melee',dash:'charge',blurb:'Sword and shield. Tough, brutal up close and extra hard on bosses. Dash is a shield charge that hits whatever it touches.',
    base:{maxHp:120,dmg:24,fireRate:1.8,range:40,projSpeed:0,speed:100,dashCd:1.5,armor:0.05,arc:2.1,bossDmg:0.2}},
  ranger:{name:'Ranger',col:'#90be6d',atk:'arrow',dash:'roll',blurb:'Bow. Long reach and fast arrows that pierce two foes. Dash is a quick roll.',
    base:{maxHp:110,dmg:13.5,fireRate:2.5,range:230,projSpeed:440,speed:104,dashCd:1.3,pierce:2}},
  mage:{name:'Mage',col:'#b388ff',atk:'orb',dash:'blink',blurb:'Staff. Slow orbs that burst and hurt everything nearby. Dash is a short blink.',
    base:{maxHp:108,dmg:23,fireRate:1.7,range:200,projSpeed:330,speed:99,dashCd:1.7,aoe:34}},
  rogue:{name:'Rogue',col:'#ffd166',atk:'dagger',dash:'shadow',blurb:'Throwing knives. Fans of blades and big crits. Dash hides you in shadow.',
    base:{maxHp:105,dmg:6.5,fireRate:2.6,range:140,projSpeed:350,speed:110,dashCd:1.45,multishot:3,crit:0.15}},
  monk:{name:'Monk',col:'#f4a261',atk:'melee',dash:'charge',blurb:'Bare fists. Very fast punch combos; every third hit is a heavy blow. Dash is a flying kick.',
    base:{maxHp:110,dmg:11,fireRate:3.4,range:34,projSpeed:0,speed:108,dashCd:1.1,armor:0.08,arc:1.5,combo:3,chargeMult:1.4}},
  necro:{name:'Necromancer',col:'#7bd389',atk:'bolt',dash:'blink',blurb:'Bone bolts. Kills raise skeletons that fight for you, and every hit drains a little life.',
    base:{maxHp:115,dmg:15,fireRate:2.3,range:210,projSpeed:380,speed:100,dashCd:1.6,lifesteal:0.08,pierce:1,summon:2,minionDmg:6}},
};
const CLASS_KEYS=['knight','ranger','mage','rogue','monk','necro'];
const TYPES=['melee','arrow','orb','dagger','bolt'];
const PERSONAS={
  sprinter:{label:'Sprinter',extra:0,pact:0.45,rune:0.8,dodge:0.55,pref:['boots','hourglass','cloak','storm','feather','skeleton']},
  looter:{label:'Looter',extra:2,pact:0.75,rune:0.45,dodge:0.45,pref:['hydra','split','vamp','giant','iron']},
  balanced:{label:'Balanced',extra:1,pact:0.55,rune:0.6,dodge:0.5,pref:['storm','phoenix','clover','troll','whet']},
};
const FLOORS=[
  {name:'The Mossy Cells',boss:'Gorbo, the Crowned Glutton',bossCol:'#c9184a',bg:0x0a0e16,slab:['#2e3547','#323a4e','#384157'],grout:'#1c2130',wall:'#646e88',torch:'#ffb347',deco:'moss',carpet:'#6b1d2a',trim:'#c9a227'},
  {name:'The Sunken Halls',boss:'Queen Mirelle of the Mire',bossCol:'#2a9d8f',bg:0x06120f,slab:['#263833','#2a3d38','#30463f'],grout:'#15201d',wall:'#557a70',torch:'#7dffc0',deco:'puddle',carpet:'#1d4f5a',trim:'#9ad1c0'},
  {name:'The Ember Vault',boss:'Vaxx, the Last King',bossCol:'#9d4edd',bg:0x150808,slab:['#3b2b29','#40302c','#473430'],grout:'#1f1514',wall:'#86655a',torch:'#ff7b39',deco:'ember',carpet:'#4a1d6b',trim:'#ff9e5e'},
  {name:'The Bone Choir',boss:'Sister Hollow, the Bone Archer',bossCol:'#e9c46a',bg:0x0d0b10,slab:['#38343f','#3d3945','#433e4c'],grout:'#1d1a22',wall:'#8a8296',torch:'#e0d4ff',deco:'moss',carpet:'#3d2b56',trim:'#e9c46a'},
  {name:'The Frozen Crypt',boss:'Ser Aldric the Hollow',bossCol:'#8ecae6',bg:0x070d16,slab:['#2c3a4a','#304051','#36475a'],grout:'#172029',wall:'#7d93ab',torch:'#9be7ff',deco:'puddle',carpet:'#1f3b5c',trim:'#cfe8ff'},
  {name:'The Ashen Library',boss:'Archivist Ozren',bossCol:'#f77f00',bg:0x120c06,slab:['#3d3124','#433528','#4a3b2c'],grout:'#201910',wall:'#9a7f5f',torch:'#ffb347',deco:'ember',carpet:'#5c2a12',trim:'#f4d35e'},
  {name:'The Throne Below',boss:'The Corner King',bossCol:'#ffd166',bg:0x0b0710,slab:['#33283f','#382c45','#3e314c'],grout:'#1a1320',wall:'#7e6a96',torch:'#ff5d8f',deco:'ember',carpet:'#6b1d2a',trim:'#ffd166'},
];
const FL=()=>FLOORS[clamp(G.floor-1,0,FLOORS.length-1)];
const def=(rows,cls)=>rows.map(([id,ab,name,rarity,desc,apply])=>({id,ab,name,rarity,desc,apply,cls:cls||null}));
const ITEMS=def([
  ['boots','SB','Swift Boots',0,'+15% move speed',s=>{s.speed*=1.15;}],
  ['whet','WS','Whetstone',0,'+15% damage',s=>{s.dmg*=1.15;}],
  ['feather','HF','Hummingbird Feather',0,'+20% attack speed',s=>{s.fireRate*=1.2;}],
  ['iron','IS','Iron Skin',0,'+25 max HP',s=>{s.maxHp+=25;}],
  ['lens','EL','Eagle Lens',0,'+25% range and projectile speed',s=>{s.range*=1.25;s.projSpeed*=1.25;}],
  ['clover','LC','Lucky Clover',0,'+10% critical hit chance',s=>{s.crit+=0.1;}],
  ['cape','FC','Feather Cape',0,'Dash goes 40% farther',s=>{s.dashDist*=1.4;}],
  ['bandage','BR','Bandage Roll',0,'Heal 20 HP whenever you clear a room',s=>{s.clearHeal+=20;}],
  ['thorn','TM','Thorn Mail',0,'Monsters that touch you take 15 damage',s=>{s.thorns+=15;}],
  ['ironboots','IB','Iron Boots',0,'Take 12% less damage, move 5% slower',s=>{s.armor=Math.min(0.6,s.armor+0.12);s.speed*=0.95;}],
  ['split','SS','Split Shot',1,'+1 projectile, or a wider sword swing',s=>{s.multishot+=1;}],
  ['vamp','VT','Vampire Tooth',1,'Heal 8% of the damage you deal',s=>{s.lifesteal+=0.08;}],
  ['cloak','PC','Phase Cloak',1,'Dash recharges 35% faster',s=>{s.dashCd*=0.65;}],
  ['pierce','PR','Piercing Rune',1,'Projectiles pass through +1 target',s=>{s.pierce+=1;}],
  ['troll','TH','Troll Heart',1,'Regenerate 2 HP per second',s=>{s.regen+=2;}],
  ['coin','AC',"Assassin's Coin",1,'Critical hits deal 3× damage instead of 2×',s=>{s.critMult=Math.max(s.critMult,3);}],
  ['berserk','BC','Berserker Charm',1,'+40% damage while below half HP',s=>{s.lowHpDmg+=0.4;}],
  ['slayer','GS','Giant Slayer',1,'+35% damage to elites and bosses',s=>{s.bossDmg+=0.35;}],
  ['glass','GC','Glass Cannon',1,'+45% damage, −25% max HP',s=>{s.dmg*=1.45;s.maxHp*=0.75;}],
  ['skeleton','SK','Skeleton Charm',1,'Start every floor already holding one boss key',s=>{s.startKey+=1;}],
  ['storm','SC','Storm Crown',2,'+25% damage and +15% attack speed',s=>{s.dmg*=1.25;s.fireRate*=1.15;}],
  ['hydra','HY','Hydra Sigil',2,'+2 projectiles, or a much wider swing',s=>{s.multishot+=2;}],
  ['phoenix','PE','Phoenix Ember',2,'Revive once at 50% HP on each floor and in each duel',s=>{s.phoenix+=1;}],
  ['giant','GB',"Giant's Belt",2,'+60 max HP and take 10% less damage',s=>{s.maxHp+=60;s.armor=Math.min(0.6,s.armor+0.1);}],
  ['hourglass','HG','Hourglass',2,'+25% move speed, dash recharges 30% faster',s=>{s.speed*=1.25;s.dashCd*=0.7;}],
  ['echo','ES','Echo Stone',2,'Every third attack repeats itself',s=>{s.echo=1;}],
]);
const CLASS_ITEMS=[
  ...def([
    ['greatsword','GW','Greatsword',1,'+30% damage and +20% reach',s=>{s.dmg*=1.3;s.range*=1.2;}],
    ['towershield','TS','Tower Shield',1,'Take 15% less damage, +30 max HP',s=>{s.armor=Math.min(0.6,s.armor+0.15);s.maxHp+=30;}],
    ['cleave','CE','Cleaving Edge',1,'Sword swings are 35% wider',s=>{s.arc*=1.35;}],
    ['banner','WB',"Warlord's Banner",1,'Heal 8 HP for every kill',s=>{s.killHeal+=8;}],
    ['whirl','WC','Whirlwind Charm',2,'Shield charge hits 3× harder and goes 40% farther',s=>{s.chargeMult*=3;s.dashDist*=1.4;}],
    ['plate','CP','Crusader Plate',2,'+80 max HP, and monsters that touch you take 20 damage',s=>{s.maxHp+=80;s.thorns+=20;}],
  ],'knight'),
  ...def([
    ['longbow','LB','Longbow',1,'+40% range and +30% arrow speed',s=>{s.range*=1.4;s.projSpeed*=1.3;}],
    ['mark','HM',"Hunter's Mark",1,'+20% critical hit chance',s=>{s.crit+=0.2;}],
    ['ricochet','RF','Ricochet Fletching',1,'Arrows pass through +2 targets',s=>{s.pierce+=2;}],
    ['quickdraw','QD','Quickdraw',1,'+30% attack speed',s=>{s.fireRate*=1.3;}],
    ['windboots','WD','Wind Boots',1,'+20% move speed, roll recharges 25% faster',s=>{s.speed*=1.2;s.dashCd*=0.75;}],
    ['splitarrows','SA','Split Arrows',2,'+2 arrows per shot',s=>{s.multishot+=2;}],
  ],'ranger'),
  ...def([
    ['firestaff','FS','Fire Staff',1,'Orb bursts are 50% bigger',s=>{s.aoe*=1.5;}],
    ['focus','AF','Arcane Focus',1,'+30% damage',s=>{s.dmg*=1.3;}],
    ['chain','CS','Chain Spark',1,'Orbs pass through +1 target before bursting',s=>{s.pierce+=1;}],
    ['surge','MS','Mana Surge',1,'+30% attack speed',s=>{s.fireRate*=1.3;}],
    ['blinkm','BM','Blink Mastery',1,'Blink recharges 40% faster and goes 30% farther',s=>{s.dashCd*=0.6;s.dashDist*=1.3;}],
    ['archhat','AH','Archmage Hat',2,'+2 orbs per cast',s=>{s.multishot+=2;}],
  ],'mage'),
  ...def([
    ['ironfist','IF','Iron Knuckles',1,'+30% damage',s=>{s.dmg*=1.3;}],
    ['flurry','FL','Flurry Wraps',1,'+25% attack speed',s=>{s.fireRate*=1.25;}],
    ['stillmind','SM2','Still Mind',1,'Take 15% less damage, +25 max HP',s=>{s.armor=Math.min(0.6,s.armor+0.15);s.maxHp+=25;}],
    ['cranekick','CK','Crane Kick',1,'Flying kick hits 2.5× harder and goes 30% farther',s=>{s.chargeMult*=2.5;s.dashDist*=1.3;}],
    ['palm','PS','Palm Strike',1,'Every second hit is heavy, not every third',s=>{s.combo=2;}],
    ['dragon','DF','Dragon Fist',2,'+40% reach, punches hit in a wider arc, +20% damage',s=>{s.range*=1.4;s.arc*=1.4;s.dmg*=1.2;}],
  ],'monk'),
  ...def([
    ['gravedust','GD','Grave Dust',1,'+30% damage',s=>{s.dmg*=1.3;}],
    ['legion','LG','Legion Bell',1,'+2 skeletons at once',s=>{s.summon+=2;}],
    ['marrow','MW','Marrow Feast',1,'Skeletons hit 70% harder and last longer',s=>{s.minionDmg*=1.7;s.minionLife*=1.4;}],
    ['soulsiphon','SS','Soul Siphon',1,'Drain 3× more life from every hit',s=>{s.lifesteal*=3;}],
    ['bonestorm','BS','Bone Storm',1,'+30% attack speed',s=>{s.fireRate*=1.3;}],
    ['lich','LC','Lich Crown',2,'+2 bolts per cast, and bolts pass through +1 target',s=>{s.multishot+=2;s.pierce+=1;}],
  ],'necro'),
  ...def([
    ['poison','PB','Poisoned Blades',1,'+35% damage',s=>{s.dmg*=1.35;}],
    ['assassin','AM',"Assassin's Mark",1,'+20% crit chance, and crits deal 3×',s=>{s.crit+=0.2;s.critMult=Math.max(s.critMult,3);}],
    ['shadowstep','SH','Shadow Step',1,'Dash recharges 40% faster',s=>{s.dashCd*=0.6;}],
    ['twin','TB','Twin Blades',1,'+30% attack speed',s=>{s.fireRate*=1.3;}],
    ['smoke','SM','Smoke Bomb',1,'Shadow lasts twice as long and heals 10 HP',s=>{s.shadowMult*=2;s.shadowHeal+=10;}],
    ['fan','FK','Fan of Knives',2,'+2 knives per throw',s=>{s.multishot+=2;}],
  ],'rogue'),
];
const CURSED=def([
  ['demon','DC','Demon Contract',3,'+30% damage and +30% attack speed',s=>{s.dmg*=1.3;s.fireRate*=1.3;}],
  ['shadowpact','SP','Shadow Pact',3,'+30% move speed and +1 projectile',s=>{s.speed*=1.3;s.multishot+=1;}],
  ['chalice','CH','Blood Chalice',3,'+50 max HP and heal 12% of damage dealt',s=>{s.maxHp+=50;s.lifesteal+=0.12;}],
]);
const ITEM_BY_ID={};for(const a of [...ITEMS,...CLASS_ITEMS,...CURSED])ITEM_BY_ID[a.id]=a;
const ETYPES={
  grunt:{r:6,hp:26,speed:64,cdmg:10,col:'#e05561'},
  shooter:{r:6,hp:20,speed:46,cdmg:6,col:'#ffca3a'},
  elite:{r:10,hp:100,speed:52,cdmg:16,col:'#c77dff'},
  boss:{r:15,hp:300,speed:30,cdmg:16,col:'#ff4d6d'},
};
const DIRS8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function baseStats(cls){return Object.assign({maxHp:100,dmg:10,fireRate:2,range:150,projSpeed:300,speed:100,dashCd:1.5,multishot:1,pierce:0,lifesteal:0,regen:0,crit:0,critMult:2,armor:0,phoenix:0,aoe:0,arc:2,thorns:0,clearHeal:0,lowHpDmg:0,bossDmg:0,dashDist:1,echo:0,killHeal:0,startKey:0,chargeMult:1,shadowMult:1,shadowHeal:0,combo:0,summon:0,minionDmg:0,minionLife:9},CLASSES[cls].base);}
function rollItem(w,cls,classShare){
  const r=R(),rar=r<w[0]?0:(r<w[0]+w[1]?1:2);
  let pool;
  if(cls&&R()<(classShare||0)){pool=CLASS_ITEMS.filter(a=>a.cls===cls&&a.rarity===Math.max(1,rar));if(!pool.length)pool=CLASS_ITEMS.filter(a=>a.cls===cls);}
  else pool=ITEMS.filter(a=>a.rarity===rar);
  return pool[Math.floor(R()*pool.length)];
}

/* ---------- grid ---------- */
const grid=new Uint8Array(N*N);
const solidT=(tx,ty)=>tx<0||ty<0||tx>=N||ty>=N||grid[ty*N+tx]!==0;
const solidAt=(x,y)=>solidT(Math.floor(x/T),Math.floor(y/T));
const tileIdx=(x,y)=>Math.floor(y/T)*N+Math.floor(x/T);
const roomId=(x,y)=>Math.floor(x/T/CELL)+Math.floor(y/T/CELL)*6;
const quadOf=(tx,ty)=>tx<Q?(ty<Q?0:3):(ty<Q?1:2);
function roomRect(id){const gx=id%6,gy=(id/6)|0;return [(gx*CELL+1)*T,(gy*CELL+1)*T,(gx*CELL+8)*T,(gy*CELL+8)*T];}
function boxHits(x,y,r){
  const x0=Math.floor((x-r)/T),x1=Math.floor((x+r-0.01)/T),y0=Math.floor((y-r)/T),y1=Math.floor((y+r-0.01)/T);
  for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++)if(solidT(tx,ty))return true;
  return false;
}
function moveEntity(e,dx,dy){
  let hit=false;
  if(dx){const nx=e.x+dx;if(!boxHits(nx,e.y,e.r))e.x=nx;else{hit=true;const st=Math.sign(dx);let rem=Math.abs(dx);while(rem>0){const s=Math.min(1,rem);if(boxHits(e.x+st*s,e.y,e.r))break;e.x+=st*s;rem-=s;}}}
  if(dy){const ny=e.y+dy;if(!boxHits(e.x,ny,e.r))e.y=ny;else{hit=true;const st=Math.sign(dy);let rem=Math.abs(dy);while(rem>0){const s=Math.min(1,rem);if(boxHits(e.x,e.y+st*s,e.r))break;e.y+=st*s;rem-=s;}}}
  return hit;
}
function los(ax,ay,bx,by){const d=Math.hypot(bx-ax,by-ay),n=Math.ceil(d/6);for(let i=1;i<n;i++){const t=i/n;if(solidAt(ax+(bx-ax)*t,ay+(by-ay)*t))return false;}return true;}
function losWide(ax,ay,bx,by,r){const dx=bx-ax,dy=by-ay,l=Math.hypot(dx,dy)||1,px=-dy/l*r,py=dx/l*r;return los(ax,ay,bx,by)&&los(ax+px,ay+py,bx+px,by+py)&&los(ax-px,ay-py,bx-px,by-py);}
const fieldCache=new Map();
function flowField(gi){
  let f=fieldCache.get(gi);if(f)return f;
  if(fieldCache.size>400)fieldCache.clear();
  f=new Int16Array(N*N).fill(-1);
  if(grid[gi]===1){fieldCache.set(gi,f);return f;}
  const q=new Int32Array(N*N);let h=0,t=0;q[t++]=gi;f[gi]=0;
  while(h<t){const c=q[h++],x=c%N,y=(c/N)|0,d=f[c]+1;
    if(x>0&&f[c-1]<0&&!grid[c-1]){f[c-1]=d;q[t++]=c-1;}
    if(x<N-1&&f[c+1]<0&&!grid[c+1]){f[c+1]=d;q[t++]=c+1;}
    if(y>0&&f[c-N]<0&&!grid[c-N]){f[c-N]=d;q[t++]=c-N;}
    if(y<N-1&&f[c+N]<0&&!grid[c+N]){f[c+N]=d;q[t++]=c+N;}}
  fieldCache.set(gi,f);return f;
}
function rotTile(x,y,k){for(let i=0;i<k;i++){const nx=N-1-y;y=x;x=nx;}return [x,y];}
function rotPt(x,y,k){for(let i=0;i<k;i++){const nx=W-y;y=x;x=nx;}return [x,y];}
function rotDir(dx,dy,k){for(let i=0;i<k;i++){const nx=-dy;dy=dx;dx=nx;}return [dx,dy];}

/* ---------- floor generation: one quadrant, rotated 4 times ---------- */
function genQuadrant(seed,f){
  const r=mulberry32(seed),id=(x,y)=>y*3+x,cxy=c=>[c%3,(c/3)|0];
  const moves=shuffle(['R','R','D','D'],r),main=[0];let x=0,y=0;
  for(const m of moves){if(m==='R')x++;else y++;main.push(id(x,y));}
  const inTree=new Array(9).fill(false);main.forEach(c=>inTree[c]=true);
  const adj=[...Array(9)].map(()=>[]),link=(a,b)=>{adj[a].push(b);adj[b].push(a);};
  for(let i=0;i<main.length-1;i++)link(main[i],main[i+1]);
  for(let guard=0;inTree.some(v=>!v)&&guard<100;guard++){
    const cands=[];
    for(let c=0;c<9;c++){if(inTree[c])continue;const [cx,cy]=cxy(c);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>2||ny>2)continue;const n=id(nx,ny);if(n===8||!inTree[n])continue;cands.push([c,n]);}}
    if(!cands.length)break;
    const [c,n]=cands[Math.floor(r()*cands.length)];link(c,n);inTree[c]=true;
  }
  const depth=new Array(9).fill(-1),root=new Array(9).fill(-1),branch=new Array(9).fill(-1),qd=[];
  main.forEach(c=>{depth[c]=0;root[c]=c;branch[c]=c;qd.push(c);});
  while(qd.length){const c=qd.shift();for(const n of adj[c])if(depth[n]<0){depth[n]=depth[c]+1;root[n]=root[c];branch[n]=depth[c]===0?n:branch[c];qd.push(n);}}
  const g=new Uint8Array(Q*Q).fill(1),carve=(tx,ty)=>{g[ty*Q+tx]=0;};
  for(let c=0;c<9;c++){const [cx,cy]=cxy(c);for(let yy=1;yy<=7;yy++)for(let xx=1;xx<=7;xx++)carve(cx*CELL+xx,cy*CELL+yy);}
  const edges=[],done=new Set();
  for(let a=0;a<9;a++)for(const b of adj[a]){const k=Math.min(a,b)+'_'+Math.max(a,b);if(done.has(k))continue;done.add(k);
    const [ax,ay]=cxy(a),[bx,by]=cxy(b),tiles=[];let orient;
    if(ay===by){const lx=Math.min(ax,bx);orient='h';for(let yy=3;yy<=5;yy++)tiles.push([lx*CELL+8,ay*CELL+yy],[lx*CELL+9,ay*CELL+yy]);}
    else{const ly=Math.min(ay,by);orient='v';for(let xx=3;xx<=5;xx++)tiles.push([ax*CELL+xx,ly*CELL+8],[ax*CELL+xx,ly*CELL+9]);}
    for(const [tx,ty] of tiles)carve(tx,ty);
    edges.push({a,b,tiles,orient,gate:a===8||b===8});
  }
  const center=c=>{const [cx,cy]=cxy(c);return {x:(cx*CELL+4.5)*T,y:(cy*CELL+4.5)*T};};
  const rooms=[];
  for(let c=0;c<9;c++){
    const kind=c===0?'spawn':c===8?'boss':depth[c]===0?'combat':'treasure';
    rooms.push({c,kind,depth:depth[c],key:kind==='treasure',rootIdx:main.indexOf(root[c]),branch:branch[c],hasChest:false});
    if(kind==='combat'||kind==='treasure'){const [cx,cy]=cxy(c),spots=shuffle([[2,2],[6,2],[2,6],[6,6]],r),np=Math.floor(r()*3);for(let i=0;i<np;i++)g[(cy*CELL+spots[i][1])*Q+cx*CELL+spots[i][0]]=1;}
  }
  const randIn=c=>{const [cx,cy]=cxy(c),m=1.6;for(let t=0;t<40;t++){const px=(cx*CELL+1+m+r()*(7-2*m))*T,py=(cy*CELL+1+m+r()*(7-2*m))*T,tx=Math.floor(px/T),ty=Math.floor(py/T);let ok=true;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(g[(ty+dy)*Q+tx+dx])ok=false;if(ok)return {x:px,y:py};}return center(c);};
  const enemies=[],chests=[],fountains=[];
  const chestRooms=new Set(shuffle(rooms.filter(rm=>rm.kind==='treasure'),r).sort((a,b)=>b.depth-a.depth).slice(0,2).map(rm=>rm.c));
  for(const rm of rooms){
    if(rm.kind==='combat'){
      /* room size grows until floor 3; after that rooms get nastier (more shooters, extra elites) rather than more crowded */
      const ng=1+Math.min(f,3)+(f>=6&&rm.c===main[2]?1:0),ns=(f>=2?2:1)+(f>=5&&rm.c===main[2]?1:0);
      for(let i=0;i<ng;i++)enemies.push({type:'grunt',...randIn(rm.c)});
      for(let i=0;i<ns;i++)enemies.push({type:'shooter',...randIn(rm.c)});
      if((f>=3&&rm.c===main[3])||(f>=5&&rm.c===main[1]))enemies.push({type:'elite',...randIn(rm.c)});
    } else if(rm.kind==='treasure'){
      if(rm.depth===1){const ng=f===1?1:2;for(let i=0;i<ng;i++)enemies.push({type:'grunt',...randIn(rm.c)});enemies.push({type:'shooter',...randIn(rm.c)});}
      else{enemies.push({type:'elite',...randIn(rm.c)});enemies.push({type:'shooter',...randIn(rm.c)});}
      const ce=center(rm.c);
      if(chestRooms.has(rm.c)){rm.hasChest=true;chests.push({x:ce.x,y:ce.y,tier:rm.depth>=2?1:0,cell:rm.c});}
      else fountains.push({...ce,cell:rm.c});
    }
  }
  const props=[],kinds=['crate','barrel','skull','deco'];
  for(const rm of rooms){if(rm.kind==='spawn'||rm.kind==='boss')continue;const [cx,cy]=cxy(rm.c),corners=shuffle([[1.45,1.45],[7.55,1.45],[1.45,7.55],[7.55,7.55]],r),n=1+Math.floor(r()*3);
    for(let i=0;i<n;i++)props.push({x:(cx*CELL+corners[i][0])*T,y:(cy*CELL+corners[i][1])*T,kind:kinds[Math.floor(r()*4)],rot:r()*6.28});}
  const torches=[];
  for(let c=0;c<9;c++){const [cx,cy]=cxy(c);torches.push({x:(cx*CELL+2.5)*T,y:(cy*CELL+1.02)*T,dx:0,dy:1},{x:(cx*CELL+6.5)*T,y:(cy*CELL+7.98)*T,dx:0,dy:-1});}
  return {g,main,edges,rooms,enemies,chests,fountains,props,torches,spawn:center(0),boss:center(8),preBoss:center(main[main.length-2]),rune:{x:2.5*T,y:2.5*T},centers:main.map(center)};
}
function fillGrid(L){
  grid.fill(1);
  for(let y=0;y<Q;y++)for(let x=0;x<Q;x++)for(let k=0;k<4;k++){const [gx,gy]=rotTile(x,y,k);grid[gy*N+gx]=L.g[y*Q+x];}
  fieldCache.clear();
}
function instQuadrant(L,k){
  const rooms=L.rooms.map(rm=>{const cx=((rm.c%3)*CELL+4.5)*T,cy=(((rm.c/3)|0)*CELL+4.5)*T,[x,y]=rotPt(cx,cy,k);return {...rm,x,y,id:roomId(x,y),doors:[],cleared:rm.kind==='spawn',chest:null};});
  const byId=new Map(rooms.map(rm=>[rm.id,rm]));let gate=[];
  for(const e of L.edges){const ts=e.tiles.map(([x,y])=>{const [gx,gy]=rotTile(x,y,k);return gy*N+gx;});rooms[e.a].doors.push(...ts);rooms[e.b].doors.push(...ts);if(e.gate)gate=ts;}
  return {k,rooms,byId,gate,gateOpen:false,locked:null,lockT:0};
}
function applyDoorState(k){
  const qs=G.QS[k];if(!qs)return;
  for(const rm of qs.rooms)for(const t of rm.doors)grid[t]=0;
  if(qs.locked)for(const t of qs.locked.doors)grid[t]=2;
  if(!qs.gateOpen)for(const t of qs.gate)grid[t]=2;
  fieldCache.clear();
}

/* ---------- state ---------- */
const G={minions:[],minionSeq:0,fx:[],nums:[],hitStop:0,paused:false,phase:'menu',mode:'2p',heroes:[],floor:0,floors:3,seed:0,layout:null,QS:[],enemies:[],projs:[],pickups:[],chests:[],runes:[],texts:[],swings:[],booms:[],keyFx:[],
  raceTime:0,finished:0,endT:-1,prevWooden:-1,duel:null,bracket:null,draft:null,pact:null,countdown:0,goT:0,intro:null,outro:null,banner:null,autoT:0,autoFn:null,mapKind:'race',net:null,doorTiles:[]};
const NOIN={mx:0,my:0,dash:false,atk:false};

function makeHero(i,o){
  const human=!!o.human;
  const h={id:i,q:i,name:o.name,short:o.short||(human?(o.ctrl==='p2'?'P2':'P1'):o.name),human,ctrl:o.ctrl||null,personaKey:o.persona||'',persona:o.persona?PERSONAS[o.persona]:null,cls:o.cls,color:HERO_COLORS[i],
    local:o.local!==false,owner:o.owner||'',gone:false,
    x:0,y:0,sx:0,sy:0,r:6,artifacts:[],stats:null,hp:100,maxHpNow:100,points:0,debt:0,streak:0,bounty:0,totalTime:0,places:[],pacts:0,shortcuts:0,deaths:0,
    dashT:0,dashCdT:0,dashVx:0,dashVy:0,invuln:0,atkT:0,echoT:0,echoA:0,atkN:0,swingT:0,shadowT:0,chargeHit:null,fx:1,fy:0,aim:0,heading:0,pitch:0,camYaw:0,moveA:0,walk:0,lx:0,ly:0,
    dead:false,respawnT:0,finished:false,finishTime:0,place:-1,phoenixLeft:0,flash:0,shake:0,keys:0,cine:null,bossSeen:false,
    route:[],ri:0,orbitDir:1,orbitFlipT:2,stuckT:0,lastX:0,lastY:0,jitterT:0,jx:0,jy:0,bumped:false,boss:null,chests:[],rune:null,
    shots:[],shotSeq:0,seenSeq:-1,nx:0,ny:0,netProg:0,artsKey:'',mesh:null};
  recalc(h);h.hp=h.maxHpNow=h.stats.maxHp;
  return h;
}
function recalc(h){
  const old=h.stats?h.stats.maxHp:null,s=baseStats(h.cls);
  for(const a of h.artifacts)a.apply(s);
  h.stats=s;
  if(old!==null&&s.maxHp>old){h.maxHpNow+=s.maxHp-old;h.hp+=s.maxHp-old;}
  if(old!==null&&s.maxHp<old){h.maxHpNow=Math.max(1,h.maxHpNow-(old-s.maxHp));}
  h.hp=Math.min(h.hp,h.maxHpNow);
}
function giveArtifact(h,a){h.artifacts.push(a);recalc(h);if(a.id==='phoenix')h.phoenixLeft++;if(a.id==='skeleton'&&G.phase==='race'){h.keys++;checkGate(h);}}
const hasHumans=()=>G.heroes.some(h=>h.human&&h.local);
const amHost=()=>!G.net||G.net.host;
