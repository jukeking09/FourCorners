/* ---------- Weapons, skills, mana and potions ---------- */
const WRARITY=[{n:'Common',c:'#c8ccd4'},{n:'Magic',c:'#4ea8ff'},{n:'Rare',c:'#ffd23f'},{n:'Unique',c:'#ff8c1a'}];
/* weapon bases: key/off are KayKit model names (see CONTRACT2.md); dmg/rate/range multiply the class's base stats */
const WBASES=[
  {n:'Arming Sword',key:'sword_1handed',off:'shield_round',cls:['knight'],dmg:1,rate:1,range:1},
  {n:'Greatsword',key:'sword_2handed',off:null,cls:['knight'],dmg:1.36,rate:0.8,range:1.18},
  {n:'Bearded Axe',key:'axe_1handed',off:'shield_spikes',cls:['knight'],dmg:1.14,rate:0.93,range:0.96},
  {n:'Great Axe',key:'axe_2handed',off:null,cls:['knight'],dmg:1.5,rate:0.72,range:1.12},
  {n:'Hunting Crossbow',key:'crossbow_2handed',off:null,cls:['ranger'],dmg:1,rate:1,range:1},
  {n:'Hand Crossbow',key:'crossbow_1handed',off:null,cls:['ranger'],dmg:0.82,rate:1.28,range:0.88},
  {n:'Siege Crossbow',key:'crossbow_2handed',off:null,cls:['ranger'],dmg:1.42,rate:0.76,range:1.22,ex:{pierce:1}},
  {n:'Oak Staff',key:'staff',off:null,cls:['mage','necro'],dmg:1,rate:1,range:1,ex:{aoeK:1.12}},
  {n:'Ember Wand',key:'wand',off:'spellbook_closed',cls:['mage','necro'],dmg:0.84,rate:1.26,range:0.95},
  {n:'Grimoire',key:'spellbook_open',off:null,cls:['necro','mage'],dmg:1.08,rate:0.95,range:1.02,ex:{minionK:1.3}},
  {n:'Dagger',key:'dagger',off:'dagger',cls:['rogue'],dmg:1,rate:1,range:1},
  {n:'Stiletto',key:'dagger',off:'dagger',cls:['rogue'],dmg:0.85,rate:1.22,range:0.95,ex:{crit:0.05}},
  {n:'Kris',key:'dagger',off:null,cls:['rogue'],dmg:1.26,rate:0.86,range:1.06},
  {n:'Hand Wraps',key:'fists',off:null,cls:['monk'],dmg:1,rate:1,range:1},
  {n:'Iron Knuckles',key:'fists',off:null,cls:['monk'],dmg:1.22,rate:0.9,range:1},
  {n:'Tiger Claws',key:'fists',off:null,cls:['monk'],dmg:0.9,rate:1.18,range:1.1},
];
const START_BASE={knight:0,ranger:4,mage:7,necro:9,rogue:10,monk:13};
/* affixes: [id, text, min, max, apply(stats, v)] */
const WAFF=[
  ['dmg','+{v}% damage',8,20,(s,v)=>{s.dmg*=1+v/100;}],
  ['spd','+{v}% attack speed',6,15,(s,v)=>{s.fireRate*=1+v/100;}],
  ['crit','+{v}% critical chance',4,10,(s,v)=>{s.crit+=v/100;}],
  ['hp','+{v} max HP',10,28,(s,v)=>{s.maxHp+=v;}],
  ['mana','+{v} max mana',15,40,(s,v)=>{s.maxMana+=v;}],
  ['mreg','+{v} mana per second',1,3,(s,v)=>{s.manaRegen+=v;}],
  ['ls','{v}% life steal',2,5,(s,v)=>{s.lifesteal+=v/100;}],
  ['move','+{v}% move speed',4,10,(s,v)=>{s.speed*=1+v/100;}],
  ['skill','+{v}% skill damage',10,30,(s,v)=>{s.skillDmg+=v/100;}],
  ['boss','+{v}% damage to bosses',10,30,(s,v)=>{s.bossDmg+=v/100;}],
  ['armor','{v}% less damage taken',3,8,(s,v)=>{s.armor=Math.min(0.6,s.armor+v/100);}],
];
const WAFF_BY={};for(const a of WAFF)WAFF_BY[a[0]]=a;
/* uniques: a fixed name, base and power */
const WUNIQ=[
  {id:'bloodreaver',n:'Bloodreaver',base:1,desc:'Heal 12 HP on every kill',aff:[['dmg',22],['ls',4]],fx:s=>{s.killHeal+=12;}},
  {id:'oathkeeper',n:'Oathkeeper',base:0,desc:'Shield charge hits 3× harder',aff:[['hp',30],['armor',8]],fx:s=>{s.chargeMult*=3;}},
  {id:'stormcaller',n:'Stormcaller',base:6,desc:'+1 bolt per shot',aff:[['dmg',18],['crit',8]],fx:s=>{s.multishot+=1;}},
  {id:'starfall',n:'Staff of Starfall',base:7,desc:'Orb bursts 50% bigger, +30% skill damage',aff:[['mana',40],['mreg',3]],fx:s=>{s.aoe*=1.5;s.skillDmg+=0.3;}},
  {id:'whisper',n:'Whisper',base:11,desc:'Critical hits deal 3× damage',aff:[['crit',12],['spd',12]],fx:s=>{s.critMult=Math.max(s.critMult,3);}},
  {id:'heaven',n:'Fist of Heaven',base:14,desc:'Every second punch is a heavy blow',aff:[['dmg',20],['move',8]],fx:s=>{s.combo=2;}},
  {id:'codex',n:"Bone Lord's Codex",base:9,desc:'+2 skeletons at once',aff:[['skill',25],['mana',30]],fx:s=>{s.summon+=2;}},
];
const UNIQ_BY_BASE={};for(const u of WUNIQ)(UNIQ_BY_BASE[u.base]=UNIQ_BY_BASE[u.base]||[]).push(u);
const PREFIX=['Cruel','Keen','Sturdy','Swift','Vicious','Gleaming','Grim','Runed','Ancient','Hallowed'],SUFFIX=['of Embers','of the Fox','of Ruin','of Frost','of the Wolf','of Echoes','of Thorns','of the Deep'];
/* a weapon is fully defined by base.rarity.level.seed, so it costs a few bytes to sync */
function makeWeapon(base,rar,ilvl,seed){
  const B=WBASES[base]||WBASES[0],r=mulberry32((seed>>>0)^0x9e3779b9);rar=clamp(rar|0,0,3);ilvl=Math.max(1,ilvl|0);
  const lv=1+0.075*(ilvl-1),rk=[1,1.06,1.13,1.2][rar];
  const w={code:base+'.'+rar+'.'+ilvl+'.'+(seed>>>0),base,key:B.key,off:B.off,cls:B.cls,rarity:rar,ilvl,dmg:B.dmg*lv*rk,rate:B.rate,range:B.range,ex:B.ex||null,aff:[],uniq:null,name:B.n,desc:''};
  let uq=null;
  if(rar===3){const list=UNIQ_BY_BASE[base];if(list)uq=list[Math.floor(r()*list.length)];else w.rarity=rar=2;}
  if(uq){w.uniq=uq.id;w.name=uq.n;w.desc=uq.desc;for(const [id,v] of uq.aff)w.aff.push({id,v:Math.round(v*(id==='hp'||id==='mana'?lv:1)),txt:''});}
  else{const n=rar===0?0:rar===1?1+Math.floor(r()*2):3,pool=shuffle(WAFF.map(a=>a[0]),r);
    for(let i=0;i<n;i++){const a=WAFF_BY[pool[i]];let v=a[2]+Math.round(r()*(a[3]-a[2]));if(a[0]==='hp'||a[0]==='mana')v=Math.round(v*lv);w.aff.push({id:a[0],v,txt:''});}
    if(rar===1)w.name=PREFIX[Math.floor(r()*PREFIX.length)]+' '+B.n;if(rar===2)w.name=PREFIX[Math.floor(r()*PREFIX.length)]+' '+B.n+' '+SUFFIX[Math.floor(r()*SUFFIX.length)];}
  for(const a of w.aff)a.txt=WAFF_BY[a.id][1].replace('{v}',a.v);
  return w;
}
function weaponFromCode(code){if(!code)return null;const p=String(code).split('.').map(Number);if(p.length<4||p.some(isNaN))return null;return makeWeapon(p[0],p[1],p[2],p[3]);}
function starterWeapon(cls){return makeWeapon(START_BASE[cls]||0,0,1,1);}
function weaponBasesFor(cls){const o=[];WBASES.forEach((b,i)=>{if(b.cls.includes(cls))o.push(i);});return o;}
const canWield=(h,w)=>!!w&&WBASES[w.base].cls.includes(h.cls);
/* roll a drop: rarity from the source, level from the floor */
function rollWeapon(cls,ilvl,boost,rr){
  rr=rr||R;const bases=weaponBasesFor(cls),base=bases[Math.floor(rr()*bases.length)];
  const x=rr()+(boost||0)*0.45;let rar=x>1.02?3:x>0.86?2:x>0.55?1:0;
  if(rar===3&&!UNIQ_BY_BASE[base])rar=2;
  return makeWeapon(base,rar,ilvl,(rr()*4294967295)>>>0);
}
/* rough power, for bots and the "better" arrow */
function weaponPower(h,w){if(!w)return 0;let p=w.dmg*w.rate*(1+0.15*(w.range-1));for(const a of w.aff){if(a.id==='dmg')p*=1+a.v/100;else if(a.id==='spd')p*=1+a.v/100;else if(a.id==='crit')p*=1+a.v/100;else p*=1.03;}if(w.uniq)p*=1.15;return p;}
function applyWeapon(s,w){
  if(!w)return;s.dmg*=w.dmg;s.fireRate*=w.rate;s.range*=w.range;
  if(w.ex){if(w.ex.pierce)s.pierce+=w.ex.pierce;if(w.ex.aoeK)s.aoe*=w.ex.aoeK;if(w.ex.minionK)s.minionDmg*=w.ex.minionK;if(w.ex.crit)s.crit+=w.ex.crit;}
  for(const a of w.aff)WAFF_BY[a.id][4](s,a.v);
  if(w.uniq){const u=WUNIQ.find(x=>x.id===w.uniq);if(u)u.fx(s);}
}
function equipWeapon(h,w,quiet){
  if(!canWield(h,w))return false;
  const old=h.weapon;h.weapon=w;h.weaponEvt=(h.weaponEvt||0)+1;
  const i=(h.bag||[]).indexOf(w);if(i>=0)h.bag.splice(i,1);
  if(old&&old!==w){h.bag.push(old);while(h.bag.length>BAG_MAX){let wi=0;h.bag.forEach((b,k)=>{if(weaponPower(h,b)<weaponPower(h,h.bag[wi]))wi=k;});const x=h.bag.splice(wi,1)[0];if(h.local)h.gold+=3+x.rarity*6;}}
  recalc(h);noteFound(h,w);
  if(!quiet&&h.local){addText(h.x,h.y-18,'Equipped '+w.name,WRARITY[w.rarity].c,1.8);sfx('pick',audFor(h));}
  return true;
}
const BAG_MAX=6;
function noteFound(h,w){h.found=h.found||[];if(!h.found.includes(w.code)){h.found.push(w.code);if(h.found.length>40)h.found.shift();}}
/* take a weapon from the ground: equip it if it is clearly better, else into the backpack */
function gainWeapon(h,w){
  if(!canWield(h,w))return false;
  noteFound(h,w);
  if(weaponPower(h,w)>weaponPower(h,h.weapon)*1.08&&(isAuto(h)||SET.autoEquip!==false)){equipWeapon(h,w);return true;}
  if((h.bag||[]).length>=BAG_MAX){/* full: drop the weakest spare to make room */let wi=0;h.bag.forEach((b,i)=>{if(weaponPower(h,b)<weaponPower(h,h.bag[wi]))wi=i;});if(weaponPower(h,h.bag[wi])>=weaponPower(h,w))return false;h.bag.splice(wi,1);}
  h.bag.push(w);h.weaponEvt=(h.weaponEvt||0)+1;
  if(h.local)addText(h.x,h.y-18,w.name+(h.human?' (backpack)':''),WRARITY[w.rarity].c,2);sfx('pick',audFor(h)*0.8);
  return true;
}

/* ---------- skills: two per class, Q and E ---------- */
const SKILLS={
  knight:[{id:'whirl',n:'Whirlwind',cost:28,cd:6,anim:'spin',d:'Spin and cut everything around you (2.4× damage)'},{id:'ward',n:'Iron Ward',cost:35,cd:15,anim:'slam',d:'Take 50% less damage for 5 s and heal 15% HP'}],
  ranger:[{id:'volley',n:'Arrow Rain',cost:30,cd:7,anim:'shoot',d:'Arrows pour onto the aimed spot for 1.5 s'},{id:'fan',n:'Fan Shot',cost:24,cd:5,anim:'shoot',d:'Seven piercing arrows in a wide fan'}],
  mage:[{id:'fireball',n:'Fireball',cost:28,cd:4.5,anim:'cast',d:'A blazing orb that bursts for 3× damage'},{id:'nova',n:'Frost Nova',cost:35,cd:10,anim:'cast',d:'Freeze everything near you for 2 s'}],
  rogue:[{id:'flurry',n:'Shadow Flurry',cost:25,cd:6,anim:'slash',d:'Dash through foes, cutting each one twice'},{id:'fan',n:'Fan of Knives',cost:30,cd:7,anim:'spin',d:'Fourteen knives in every direction'}],
  monk:[{id:'palm',n:'Hundred Palms',cost:24,cd:5,anim:'slash',d:'A storm of blows in front of you (3.4× damage)'},{id:'chi',n:'Chi Wave',cost:40,cd:14,anim:'cast',d:'Heal you and nearby allies by 25%, hurl foes back'}],
  necro:[{id:'spear',n:'Bone Spear',cost:24,cd:4,anim:'cast',d:'A lance of bone that pierces a whole line'},{id:'raise',n:'Raise Dead',cost:40,cd:12,anim:'raise',d:'Raise three skeletons at once'}],
};
const SKILL_COL={whirl:'#cfd8e3',ward:'#ffd166',volley:'#90be6d',fan:'#ffe08a',fireball:'#ff7b39',nova:'#9be7ff',flurry:'#b388ff',palm:'#f4a261',chi:'#80ed99',spear:'#e9e4d0',raise:'#7bd389'};
function initHeroKit(h){
  if(!h.weapon||!canWield(h,h.weapon))h.weapon=starterWeapon(h.cls);
  h.bag=h.bag||[];h.found=h.found||[];h.skCd=[0,0];h.weaponEvt=h.weaponEvt||0;h.castEvt=h.castEvt||0;h.drinkEvt=h.drinkEvt||0;
  h.manaPots=h.manaPots||0;h.potCd=0;h.manaCd=0;h.ward=0;h.frozen=0;
}
function skillAim(h,range){
  const tg=heroTargets(h);let t=null;
  if(isAuto(h)||TOUCH||CLASSES[h.cls].atk==='melee')t=assistTarget(h,tg,isAuto(h)?0.7:0.35);
  if(t&&Math.hypot(t.x-h.x,t.y-h.y)<range+20)return {a:Math.atan2(t.y-h.y,t.x-h.x),tx:t.x,ty:t.y};
  const a=h.heading;let d=range,tx=h.x,ty=h.y;for(let s=8;s<=range;s+=8){const nx=h.x+Math.cos(a)*s,ny=h.y+Math.sin(a)*s;if(solidAt(nx,ny))break;tx=nx;ty=ny;}
  return {a,tx,ty};
}
function tryCast(h,slot){
  const sk=(SKILLS[h.cls]||[])[slot];if(!sk||h.dead||h.cine||h.frozen>0)return false;
  if(h.skCd[slot]>0)return false;
  if(h.mana<sk.cost){if(h.local&&h.human&&(!h.noManaT||G.raceTime-h.noManaT>1)){h.noManaT=G.raceTime;addText(h.x,h.y-18,'Not enough mana','#4ea8ff',0.9);}return false;}
  h.mana-=sk.cost;h.skCd[slot]=sk.cd;
  const s=h.stats,aim=skillAim(h,sk.id==='volley'?170:sk.id==='flurry'?110:140);
  const dmg=s.dmg*(1+(s.skillDmg||0));
  castSkill(h,slot,{x:h.x,y:h.y,a:aim.a,tx:aim.tx,ty:aim.ty,dmg},false);
  netSkill(h,slot,aim,dmg);
  return true;
}
/* run a skill: on the caster's own client it hurts everything; replayed on other clients it only touches heroes simulated there (PvP) */
function castSkill(h,slot,o,remote){
  const sk=SKILLS[h.cls][slot],s=h.stats,col=SKILL_COL[sk.id]||h.color,{x,y,a,tx,ty,dmg}=o;
  h.castEvt=(h.castEvt||0)+1;h.castK=sk.id;h.castSlot=slot;h.castAnim=sk.anim;h.swingT=Math.max(h.swingT,0.25);h.aim=a;
  if(!remote)h.heading=h.heading;/* camera stays where the player put it */
  const tg=()=>{const l=heroTargets(h);return remote?l.filter(t=>!t.type&&t.local):l;};
  const cast=(k,r,dur,extra)=>{G.casts.push(Object.assign({k,x,y,a,r,t:0,dur,col,owner:h.id,tx,ty},extra||{}));};
  const hitAll=(list,mul,kb,fxCol)=>{for(const t of list){applyHit(h,s,t,dmg*mul);knock(t,Math.atan2(t.y-h.y,t.x-h.x),kb);fx(t.x,t.y,fxCol||col,6,1.1);}};
  const inR=(cx2,cy2,R2)=>tg().filter(t=>!t.dead&&Math.hypot(t.x-cx2,t.y-cy2)<R2+t.r);
  sfx(sk.anim==='cast'?'orb':sk.anim==='shoot'?'arrow':'heavy',audFor(h));
  switch(sk.id){
    case 'whirl':{const R2=s.range*1.3+26;cast('whirl',R2,0.5);hitAll(inR(x,y,R2),2.4,260);if(h.human&&h.local)h.shake=Math.max(h.shake,0.15);break;}
    case 'ward':{h.ward=5;if(!remote&&h.local)h.hp=Math.min(h.maxHpNow,h.hp+h.maxHpNow*0.15);cast('ward',40,0.6);sfx('block',audFor(h));break;}
    case 'volley':{cast('volley',50,1.5);G.hz.push({x:tx,y:ty,r:50,t:0,dur:1.5,tick:0.3,next:0.15,dmg:dmg*0.8,h,remote});break;}
    case 'fan':{const n=h.cls==='rogue'?14:7,spread=h.cls==='rogue'?Math.PI*2/14:0.13,ps=Object.assign({},s,{pierce:h.cls==='rogue'?0:s.pierce+2,multishot:1}),type=h.cls==='rogue'?'dagger':'arrow';
      for(let i=0;i<n;i++)spawnProj(h,type,a+(h.cls==='rogue'?i*spread:(i-(n-1)/2)*spread),ps,remote,x,y,dmg*(h.cls==='rogue'?1.5:1.1));cast('fan',30,0.3);break;}
    case 'fireball':{const ps=Object.assign({},s,{projSpeed:300,range:260,pierce:0,aoe:62});const p=spawnProj(h,'orb',a,ps,remote,x,y,dmg*3);p.kind='fireball';p.r=7;p.aoeMul=1;cast('fireball',62,0.4);break;}
    case 'nova':{const R2=95;cast('nova',R2,0.55);for(const t of inR(x,y,R2)){applyHit(h,s,t,dmg*1.2);if(t.type){t.frozen=t.type==='boss'||t.mini?0.6:2;if(advGuest()&&G.net.lastHit&&G.net.lastHit[1]===t.id)G.net.lastHit[7]=Math.round(t.frozen*10);}else t.frozen=1.2;fx(t.x,t.y,'#9be7ff',8,1.1);}sfx('block',audFor(h));break;}
    case 'flurry':{let bx=x,by=y;const ux=Math.cos(a),uy=Math.sin(a);for(let d=4;d<=110;d+=4){const nx=x+ux*d,ny=y+uy*d;if(boxHits(nx,ny,h.r))break;bx=nx;by=ny;}
      if(!remote){h.x=bx;h.y=by;h.invuln=Math.max(h.invuln,0.35);}
      cast('flurry',Math.hypot(bx-x,by-y),0.35,{tx:bx,ty:by});
      for(const t of tg()){if(t.dead)continue;const rx=t.x-x,ry=t.y-y,al=rx*ux+ry*uy,off=Math.abs(-rx*uy+ry*ux);if(al<-10||al>Math.hypot(bx-x,by-y)+16||off>t.r+20)continue;applyHit(h,s,t,dmg*2.2);applyHit(h,s,t,dmg*1.6);fx(t.x,t.y,col,8,1.2);}break;}
    case 'palm':{const reach=s.range*1.8+20;cast('palm',reach,0.45);for(const t of tg()){if(t.dead)continue;const d=Math.hypot(t.x-x,t.y-y);if(d>reach+t.r||Math.abs(angDiff(a,Math.atan2(t.y-y,t.x-x)))>0.75)continue;applyHit(h,s,t,dmg*3.4);knock(t,Math.atan2(t.y-y,t.x-x),200);fx(t.x,t.y,col,10,1.3);}if(h.human&&h.local)h.shake=Math.max(h.shake,0.12);break;}
    case 'chi':{const R2=100;cast('chi',R2,0.7);
      for(const o2 of G.heroes){if(o2.dead||o2.gone||!o2.local)continue;if(G.adv&&G.adv.kind==='pvp'&&o2!==h)continue;if(G.phase==='duel'&&o2!==h)continue;if(Math.hypot(o2.x-x,o2.y-y)>R2)continue;if(o2===h&&remote)continue;const amt=Math.min(o2.maxHpNow*0.25,o2.maxHpNow-o2.hp);o2.hp+=amt;if(amt>1)addText(o2.x,o2.y-14,'+'+Math.round(amt)+' HP','#80ed99',1.1);fx(o2.x,o2.y,'#80ed99',10,1.1);}
      hitAll(inR(x,y,R2),0.9,320,'#80ed99');sfx('heal',audFor(h));break;}
    case 'spear':{const ps=Object.assign({},s,{projSpeed:430,range:300,pierce:99,aoe:0});const p=spawnProj(h,'bolt',a,ps,remote,x,y,dmg*2.6);p.kind='bonespear';p.r=5;cast('spear',30,0.3);break;}
    case 'raise':{cast('raise',40,0.8,{tx:x,ty:y});if(!remote&&h.local){const mine=G.minions.filter(m=>m.owner===h.id),cap=Math.max(3,s.summon+1);while(mine.length+3>cap+1&&mine.length){mine.shift().t=0;}
        for(let i=0;i<3;i++){const an=a+(i-1)*0.9,mx=x+Math.cos(an)*20,my=y+Math.sin(an)*20,ok=!boxHits(mx,my,6);const life=s.minionLife*1.2;G.minions.push({owner:h.id,q:h.q,x:ok?mx:x,y:ok?my:y,r:7,t:life,max:life,atkT:0.4,yaw:an,lx:x,ly:y,id:++G.minionSeq});}}
      sfx('bones',audFor(h));break;}
  }
}
/* hero-owned ground effects (arrow rain) */
function updateCasts(dt){
  if(G.casts.length){for(const c of G.casts)c.t+=dt;G.casts=G.casts.filter(c=>c.t<c.dur);}
  if(G.hz.length){for(const z of G.hz){z.t+=dt;z.next-=dt;if(z.next<=0&&z.t<=z.dur){z.next+=z.tick;const h=z.h;if(!h||!G.heroes.includes(h))continue;
      const l=heroTargets(h);for(const t of (z.remote?l.filter(t=>!t.type&&t.local):l)){if(t.dead||Math.hypot(t.x-z.x,t.y-z.y)>z.r+t.r)continue;applyHit(h,h.stats,t,z.dmg);fx(t.x,t.y,'#90be6d',3,0.7);}}}
    G.hz=G.hz.filter(z=>z.t<z.dur);}
}
/* ---------- potions and mana ---------- */
function drinkPotion(h,kind){
  if(h.dead||h.cine)return false;
  if(kind==='hp'){if(h.potions<=0||h.potCd>0||h.hp>=h.maxHpNow)return false;h.potions--;h.potCd=2;const amt=Math.min(h.maxHpNow*0.45,h.maxHpNow-h.hp);h.hp+=amt;h.potEvt=(h.potEvt||0)+1;addText(h.x,h.y-16,'+'+Math.round(amt)+' HP','#ff8fab',1.2);fx(h.x,h.y,'#ff4d6d',12,1.1);}
  else{if(h.manaPots<=0||h.manaCd>0||h.mana>=h.maxMana)return false;h.manaPots--;h.manaCd=2;const amt=Math.min(h.maxMana*0.6,h.maxMana-h.mana);h.mana+=amt;addText(h.x,h.y-16,'+'+Math.round(amt)+' mana','#7fb8ff',1.2);fx(h.x,h.y,'#3a86ff',12,1.1);}
  h.drinkEvt=(h.drinkEvt||0)+1;h.drinkK=kind;sfx('heal',audFor(h));return true;
}
const POT_MAX=5;
/* every frame for a hero simulated here: timers, regen, and the extra buttons */
function heroActions(h,dt,inp){
  h.potCd=Math.max(0,(h.potCd||0)-dt);h.manaCd=Math.max(0,(h.manaCd||0)-dt);h.ward=Math.max(0,(h.ward||0)-dt);h.frozen=Math.max(0,(h.frozen||0)-dt);
  if(h.skCd){h.skCd[0]=Math.max(0,h.skCd[0]-dt);h.skCd[1]=Math.max(0,h.skCd[1]-dt);}
  if(!h.dead)h.mana=Math.min(h.maxMana,(h.mana||0)+h.stats.manaRegen*dt);
  if(h.dead||h.finished||h.cine)return;
  if(isAuto(h))botExtras(h,inp);
  else if(SET.autoPot){if(h.hp<h.maxHpNow*0.35)inp.pot1=true;}
  if(inp.sk1)tryCast(h,0);if(inp.sk2)tryCast(h,1);
  if(inp.pot1)drinkPotion(h,'hp');if(inp.pot2)drinkPotion(h,'mp');
}
/* bots: cast when something is in reach, drink when low */
function botExtras(h,inp){
  if(h.hp<h.maxHpNow*0.4&&h.potions>0)inp.pot1=true;
  if(h.mana<h.maxMana*0.25&&h.manaPots>0&&G.raceTime-(h.botFightT||-9)<2)inp.pot2=true;
  const sks=SKILLS[h.cls];if(!sks)return;
  h.botSkT=(h.botSkT||0)-STEP;if(h.botSkT>0)return;h.botSkT=0.25;
  const tg=heroTargets(h);let near=0,closest=1e9,big=false;
  for(const t of tg){if(t.dead)continue;const d=Math.hypot(t.x-h.x,t.y-h.y);if(d<closest)closest=d;if(d<120)near++;if(t.type==='boss'||t.mini||t.type==='elite')big=big||d<200;}
  if(closest>230)return;h.botFightT=G.raceTime;
  const want=[false,false];
  switch(h.cls){
    case 'knight':want[0]=near>=2||(big&&closest<70);want[1]=h.hp<h.maxHpNow*0.6&&closest<120;break;
    case 'ranger':want[0]=closest<170&&(near>=2||big);want[1]=closest<160;break;
    case 'mage':want[0]=closest<220;want[1]=closest<70;break;
    case 'rogue':want[0]=closest<100&&(big||near>=2);want[1]=near>=3||(closest<60&&big);break;
    case 'monk':want[0]=closest<60;want[1]=h.hp<h.maxHpNow*0.55||G.heroes.some(o=>o!==h&&!o.dead&&o.hp<o.maxHpNow*0.4&&Math.hypot(o.x-h.x,o.y-h.y)<100&&!(G.adv&&G.adv.kind==='pvp'));break;
    case 'necro':want[0]=closest<240;want[1]=closest<200&&G.minions.filter(m=>m.owner===h.id).length<2;break;
  }
  if(want[0]&&R()<0.6)inp.sk1=true;else if(want[1]&&R()<0.6)inp.sk2=true;
}
/* small helpers the other parts call */
function heroManaInit(h){h.maxMana=h.stats.maxMana;h.mana=h.maxMana;}
