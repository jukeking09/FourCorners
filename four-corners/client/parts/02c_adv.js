/* ---------- Adventure: one big shared floor for co-op and PvP (endless co-op, PvP to a score) ---------- */
const ADV_GW=10,ADV_PVP_TARGET=250,ADV_PVP_FLOORS=5,ADV_PVP_DMG=0.5,ADV_BOSS_K=8.5,ADV_MINI_K=4.2,ADV_MOB_K=1.3,ADV_REVIVE=3,ADV_EXIT_CD=10;
const ADV_PTS={coop:{kill:10,elite:25,mini:100,boss:300,floor:200},pvp:{kill:1,elite:3,mini:10,boss:25,player:15}};
/* endless scaling: the race curve up to floor 5, then a steady 22% a floor */
const advMul=f=>floorMul(Math.min(f,5))*Math.pow(1.22,Math.max(0,f-5));
const LOOK_THEMES=[['crypt','armory','barracks','storeroom'],['flooded','flooded','crypt','barracks'],['armory','storeroom','barracks','shrine'],['crypt','ossuary','shrine','library'],['crypt','flooded','armory','ossuary'],['library','library','shrine','storeroom'],['shrine','armory','library','barracks']];
const REGION_NAMES=[['Mossy Cells','Gaol Ward'],['Sunken Halls','Drowned Quarter'],['Ember Vault','Forge Rows'],['Bone Choir','Ossuary Nave'],['Frozen Crypt','Rime Galleries'],['Ashen Library','Scriptorium'],['Throne Below','Gilded Court']];
const advGuest=()=>G.phase==='adv'&&!!G.net&&!G.net.host;
const advHostNet=()=>G.phase==='adv'&&!!G.net&&G.net.host;

/* ---------- generation: a 10x10 grid of 9-tile cells; big halls, long halls, rooms, corridor junctions and solid gaps ---------- */
function genAdventure(seed,f){
  const r=mulberry32(seed>>>0),GA=ADV_GW,NC=GA*GA,NA=GA*CELL,ri=n=>Math.floor(r()*n);
  const cid=(x,y)=>y*GA+x,cx=c=>c%GA,cy=c=>(c/GA)|0,inb=(x,y)=>x>=0&&y>=0&&x<GA&&y<GA;
  const unitOf=new Int16Array(NC).fill(-1),units=[],voidC=new Uint8Array(NC);
  const mk=(cells,kind)=>{const id=units.length;units.push({id,cells,kind,deg:0});for(const c of cells)unitOf[c]=id;return id;};
  const isFree=c=>unitOf[c]===-1&&!voidC[c];
  let bigs=0;
  for(let t=0;t<400&&bigs<4;t++){const x=ri(GA-1),y=ri(GA-1),cs=[cid(x,y),cid(x+1,y),cid(x,y+1),cid(x+1,y+1)];if(!cs.every(isFree))continue;
    let ok=true;for(const c of cs)for(const [dx,dy] of DIRS8){const nx=cx(c)+dx,ny=cy(c)+dy;if(!inb(nx,ny))continue;const u=unitOf[cid(nx,ny)];if(u>=0&&u!==unitOf[c]&&units[u].kind==='hall')ok=false;}
    if(ok){mk(cs,'hall');bigs++;}}
  let longs=0;
  for(let t=0;t<400&&longs<7;t++){const hz=r()<0.5,x=ri(GA-(hz?1:0)),y=ri(GA-(hz?0:1)),cs=[cid(x,y),hz?cid(x+1,y):cid(x,y+1)];if(cs.every(isFree)){mk(cs,'long');longs++;}}
  const connected=()=>{let start=-1,tot=0;for(let c=0;c<NC;c++)if(!voidC[c]){tot++;if(start<0)start=c;}
    const seen=new Uint8Array(NC),q=[start];seen[start]=1;let n=1;
    while(q.length){const c=q.pop();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx(c)+dx,ny=cy(c)+dy;if(!inb(nx,ny))continue;const k=cid(nx,ny);if(voidC[k]||seen[k])continue;seen[k]=1;n++;q.push(k);}}
    return n===tot;};
  let voids=0;
  for(let t=0;t<300&&voids<9;t++){const c=ri(NC);if(!isFree(c))continue;voidC[c]=1;if(!connected())voidC[c]=0;else voids++;}
  for(let c=0;c<NC;c++)if(isFree(c))mk([c],r()<0.26?'corr':'room');
  /* candidate doors between neighbouring units */
  const pairs=new Map();
  for(let c=0;c<NC;c++){if(voidC[c])continue;for(const [dx,dy] of [[1,0],[0,1]]){const nx=cx(c)+dx,ny=cy(c)+dy;if(!inb(nx,ny))continue;const d=cid(nx,ny);if(voidC[d])continue;const a=unitOf[c],b=unitOf[d];if(a===b)continue;
    const k=Math.min(a,b)+'_'+Math.max(a,b);if(!pairs.has(k))pairs.set(k,{a:Math.min(a,b),b:Math.max(a,b),list:[]});pairs.get(k).list.push([c,d]);}}
  /* the boss lives in a big hall away from the middle */
  const center=u=>{let x=0,y=0;for(const c of u.cells){x+=cx(c);y+=cy(c);}return [x/u.cells.length+0.5,y/u.cells.length+0.5];};
  const halls=units.filter(u=>u.kind==='hall');
  const bossU=halls.length?halls.slice().sort((a,b)=>{const [ax,ay]=center(a),[bx,by]=center(b);return Math.hypot(bx-5,by-5)-Math.hypot(ax-5,ay-5);})[0]:units.find(u=>u.kind==='long')||units[0];
  /* spanning tree (random Kruskal), then extra links for loops so heroes keep running into each other */
  const par=units.map((_,i)=>i),fnd=i=>par[i]===i?i:(par[i]=fnd(par[i]));
  const plist=shuffle([...pairs.values()],r),edgesU=[];
  for(const p of plist){const ra=fnd(p.a),rb=fnd(p.b);if(ra===rb)continue;if((p.a===bossU.id||p.b===bossU.id)&&units[bossU.id].deg>=2)continue;par[ra]=rb;edgesU.push(p);units[p.a].deg++;units[p.b].deg++;}
  for(const p of plist){if(fnd(p.a)!==fnd(p.b)){par[fnd(p.a)]=fnd(p.b);edgesU.push(p);units[p.a].deg++;units[p.b].deg++;}}
  for(const p of plist){if(edgesU.includes(p)||p.a===bossU.id||p.b===bossU.id)continue;const corr=units[p.a].kind==='corr'||units[p.b].kind==='corr';if(r()<(corr?0.55:0.3)){edgesU.push(p);units[p.a].deg++;units[p.b].deg++;}}
  /* carve */
  const g=new Uint8Array(NA*NA).fill(1),carve=(x,y)=>{if(x>0&&y>0&&x<NA-1&&y<NA-1)g[y*NA+x]=0;},rect=(x0,y0,x1,y1)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)carve(x,y);};
  for(const u of units){if(u.kind==='corr')continue;
    for(const c of u.cells){const X=cx(c)*CELL,Y=cy(c)*CELL;rect(X+1,Y+1,X+7,Y+7);
      const R2=cx(c)+1<GA&&unitOf[c+1]===u.id,D2=cy(c)+1<GA&&unitOf[c+GA]===u.id;
      if(R2)rect(X+8,Y+1,X+9,Y+7);if(D2)rect(X+1,Y+8,X+7,Y+9);if(R2&&D2&&unitOf[c+GA+1]===u.id)rect(X+8,Y+8,X+9,Y+9);}}
  const edges=[],sideOf=new Map();
  for(const p of edgesU){const [a,b]=p.list[ri(p.list.length)],ax=cx(a),ay=cy(a),bx=cx(b),by=cy(b),tiles=[];let orient;
    if(ay===by){const lx=Math.min(ax,bx);orient='h';for(let yy=3;yy<=5;yy++)tiles.push([lx*CELL+8,ay*CELL+yy],[lx*CELL+9,ay*CELL+yy]);}
    else{const ly=Math.min(ay,by);orient='v';for(let xx=3;xx<=5;xx++)tiles.push([ax*CELL+xx,ly*CELL+8],[ax*CELL+xx,ly*CELL+9]);}
    for(const [x,y] of tiles)carve(x,y);
    const gate=p.a===bossU.id||p.b===bossU.id;edges.push({a:p.a,b:p.b,ca:a,cb:b,tiles,orient,gate});
    const addSide=(c,o)=>{if(!sideOf.has(c))sideOf.set(c,{});const s=sideOf.get(c),dx=cx(o)-cx(c),dy=cy(o)-cy(c);if(dx>0)s.R=1;else if(dx<0)s.L=1;else if(dy>0)s.D=1;else s.U=1;};addSide(a,b);addSide(b,a);}
  for(const u of units){if(u.kind!=='corr')continue;const c=u.cells[0],X=cx(c)*CELL,Y=cy(c)*CELL,s=sideOf.get(c)||{},wide=r()<0.35;
    if(wide)rect(X+2,Y+2,X+6,Y+6);else rect(X+3,Y+3,X+5,Y+5);
    if(s.R)rect(X+5,Y+3,X+7,Y+5);if(s.L)rect(X+1,Y+3,X+3,Y+5);if(s.D)rect(X+3,Y+5,X+5,Y+7);if(s.U)rect(X+3,Y+1,X+5,Y+3);
    u.wide=wide;}
  /* regions: four biomes, nearest of four jittered seeds */
  const looks=[(f-1)%7,(f+1)%7,(f+3)%7,(f+5)%7];
  const seeds=[[2.5,2.5],[7.5,2.5],[7.5,7.5],[2.5,7.5]].map(([x,y])=>[x+(r()-0.5)*2.4,y+(r()-0.5)*2.4]),rot=ri(4);
  const regC=new Uint8Array(NC);
  for(let c=0;c<NC;c++){let b=0,bd=1e9;seeds.forEach(([sx,sy],i)=>{const d=Math.hypot(cx(c)+0.5-sx,cy(c)+0.5-sy)+(r()-0.5)*0.9;if(d<bd){bd=d;b=i;}});regC[c]=(b+rot)%4;}
  for(const u of units){const rg=regC[u.cells[0]];for(const c of u.cells)regC[c]=rg;u.region=rg;}
  /* room roles */
  const cen=u=>{const [x,y]=center(u);return [x,y];},dist=(a,b)=>{const [ax,ay]=cen(a),[bx,by]=cen(b);return Math.hypot(ax-bx,ay-by);};
  bossU.kind='boss';
  const pick=(pool,n,avoid)=>{const out=[];for(let k=0;k<n&&pool.length;k++){let best=null,bs=-1;for(const u of pool){if(out.includes(u))continue;let m=1e9;for(const a of avoid.concat(out))m=Math.min(m,dist(u,a));m+=r()*1.2;if(m>bs){bs=m;best=u;}}if(best)out.push(best);}return out;};
  const rest=()=>units.filter(u=>['room','long','hall'].includes(u.kind));
  const plaza=units.filter(u=>u.kind==='hall').sort((a,b)=>{const [ax,ay]=cen(a),[bx,by]=cen(b);return Math.hypot(ax-5,ay-5)-Math.hypot(bx-5,by-5);})[0];
  if(plaza)plaza.kind='plaza';
  const minis=pick(rest().filter(u=>u.kind!=='room'||r()<0.5),f===1?2:3,[bossU]);for(const u of minis)u.kind='mini';
  const camps=pick(units.filter(u=>u.kind==='room'),5,[bossU,...minis]);for(const u of camps)u.kind='camp';
  for(const u of shuffle(units.filter(u=>u.kind==='room'),r).slice(0,6))u.kind='treasure';
  for(const u of units)if(u.kind==='room'||u.kind==='long'||u.kind==='hall')u.kind='combat';
  /* per-unit geometry facts */
  const T2=T;
  for(const u of units){let x0=1e9,y0=1e9,x1=-1,y1=-1;for(const c of u.cells){x0=Math.min(x0,cx(c));y0=Math.min(y0,cy(c));x1=Math.max(x1,cx(c));y1=Math.max(y1,cy(c));}
    u.bx0=x0*CELL+1;u.by0=y0*CELL+1;u.bx1=x1*CELL+7;u.by1=y1*CELL+7;u.x=(u.bx0+u.bx1+1)/2*T2;u.y=(u.by0+u.by1+1)/2*T2;
    const lt=LOOK_THEMES[looks[u.region]];u.theme=u.kind==='camp'?'sanctum':u.kind==='boss'?'throne':u.kind==='mini'?'pit':u.kind==='plaza'?'shrine':lt[ri(lt.length)];}
  /* obstacles: pillars in halls, shapes in rooms; any placement that cuts the floor in two is undone */
  const open=(x,y)=>x>=0&&y>=0&&x<NA&&y<NA&&!g[y*NA+x];
  let floorN=0;for(let i=0;i<g.length;i++)if(!g[i])floorN++;
  const whole=()=>{let s=-1;for(let i=0;i<g.length;i++)if(!g[i]){s=i;break;}const seen=new Uint8Array(g.length),q=[s];seen[s]=1;let n=1;
    while(q.length){const i=q.pop(),x=i%NA,y=(i/NA)|0;for(const j of [i-1,i+1,i-NA,i+NA]){if(j<0||j>=g.length||seen[j]||g[j])continue;const jx=j%NA;if(Math.abs(jx-x)>1)continue;seen[j]=1;n++;q.push(j);}}return n===floorN;};
  const doorNear=new Uint8Array(NA*NA);for(const e of edges)for(const [x,y] of e.tiles)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<NA&&Y<NA)doorNear[Y*NA+X]=1;}
  const block=(list)=>{const done=[];for(const [x,y] of list){if(!open(x,y)||doorNear[y*NA+x])continue;g[y*NA+x]=1;floorN--;done.push([x,y]);}if(done.length&&!whole()){for(const [x,y] of done){g[y*NA+x]=0;floorN++;}return false;}return true;};
  for(const u of units){const X=u.bx0-1,Y=u.by0-1,w=u.bx1-u.bx0+1,h=u.by1-u.by0+1;
    if(u.kind==='corr')continue;
    if(w>=16&&h>=16){if(u.kind==='boss')block([[X+4,Y+4],[X+13,Y+4],[X+4,Y+13],[X+13,Y+13]]);else if(u.kind==='plaza')block([[X+6,Y+6],[X+11,Y+6],[X+6,Y+11],[X+11,Y+11]]);else block(r()<0.5?[[X+5,Y+5],[X+12,Y+5],[X+5,Y+12],[X+12,Y+12]]:[[X+4,Y+8],[X+4,Y+9],[X+13,Y+8],[X+13,Y+9],[X+8,Y+4],[X+9,Y+4],[X+8,Y+13],[X+9,Y+13]]);u.shape='pillared';continue;}
    if(w>=16){block([[X+7,Y+2],[X+11,Y+2],[X+7,Y+6],[X+11,Y+6]]);u.shape='colonnade';continue;}
    if(h>=16){block([[X+2,Y+7],[X+2,Y+11],[X+6,Y+7],[X+6,Y+11]]);u.shape='colonnade';continue;}
    if(u.kind==='camp'||u.kind==='mini'){u.shape='hall';continue;}
    const opts=[['pillared',[[2,2],[6,2],[2,6],[6,6]]],['cross',[[1,1],[2,1],[1,2],[6,1],[7,1],[7,2],[1,6],[1,7],[2,7],[7,6],[6,7],[7,7]]],['ring',[[3,3],[4,3],[5,3],[3,5],[4,5],[5,5]]],['cover',[[3,2],[3,3],[5,5],[6,5]]],['hall',[]]];
    const sh=u.kind==='treasure'?opts[ri(2)]:opts[ri(opts.length)];
    if(block(sh[1].map(([a,b])=>[X+a,Y+b])))u.shape=sh[0];else u.shape='hall';}
  /* spawning helpers */
  const freeAround=(tx,ty)=>{for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!open(tx+dx,ty+dy))return false;return true;};
  const randIn=u=>{for(let t=0;t<80;t++){const c=u.cells[ri(u.cells.length)],tx=cx(c)*CELL+2+ri(5),ty=cy(c)*CELL+2+ri(5);if(freeAround(tx,ty)&&!doorNear[ty*NA+tx])return {x:(tx+0.2+r()*0.6)*T2,y:(ty+0.2+r()*0.6)*T2};}
    for(let t=0;t<80;t++){const c=u.cells[ri(u.cells.length)],tx=cx(c)*CELL+1+ri(7),ty=cy(c)*CELL+1+ri(7);if(open(tx,ty))return {x:(tx+0.5)*T2,y:(ty+0.5)*T2};}return {x:u.x,y:u.y};};
  const nUnl=Math.min(ENEMY_UNLOCK.length,4+f),unlocked=ENEMY_UNLOCK.slice(0,nUnl);
  const squad=(u,budget)=>{const pal=(THEME_FOES[u.theme]||[]).filter(t=>unlocked.includes(t)),out=[];let ranged=0,left=budget,guards=0,summ=0;
    while(left>0.45){let t;if(pal.length&&r()<0.55)t=pal[ri(pal.length)];else t=ranged<1||r()<0.4?(unlocked.includes('archer')&&r()<0.35?'archer':'shooter'):'grunt';
      if(t==='guard'&&guards>=1+(f>=5?1:0))t='grunt';if(t==='summoner'&&summ>=1)t='shooter';if(t==='guard')guards++;if(t==='summoner')summ++;
      if(['shooter','archer','caster','summoner'].includes(t))ranged++;out.push(t);left-=FOE_COST[t]||1;}return out;};
  const enemies=[],chests=[],fountains=[],minisOut=[];
  const ff=Math.min(f,4);
  units.forEach(u=>{
    if(u.kind==='combat'){const budget=(1.5+0.7*ff)*Math.pow(u.cells.length,0.85);for(const t of squad(u,budget))enemies.push({type:t,...randIn(u)});
      if(f>=2&&u.cells.length>=4)enemies.push({type:'elite',...randIn(u)});else if(f>=3&&u.cells.length>=2&&r()<0.5)enemies.push({type:'elite',...randIn(u)});
      if(r()<0.14)fountains.push({x:u.x,y:u.y});}
    else if(u.kind==='treasure'){enemies.push({type:f>=2?'elite':'guard',...randIn(u)});for(const t of squad(u,1+ff*0.5))enemies.push({type:t,...randIn(u)});
      chests.push({x:u.x,y:u.y,tier:r()<0.25+0.1*ff?1:0,rot:ri(4)*Math.PI/2});}
    else if(u.kind==='corr'){if(r()<0.22){const n=1+ri(2);for(let i=0;i<n;i++)enemies.push({type:unlocked.includes('leaper')&&r()<0.4?'leaper':'grunt',x:(cx(u.cells[0])*CELL+4.5)*T2+(r()-0.5)*20,y:(cy(u.cells[0])*CELL+4.5)*T2+(r()-0.5)*20});}}
    else if(u.kind==='mini'){const i=minisOut.length,type=MINI_TYPES[(f-1+i+ri(2))%MINI_TYPES.length];minisOut.push({type,x:u.x,y:u.y,room:u.id});
      const adds=f>=2?3:2;for(let k=0;k<adds;k++)enemies.push({type:k===1&&unlocked.includes('archer')?'archer':'grunt',...randIn(u)});}
    else if(u.kind==='camp'||u.kind==='plaza')fountains.push({x:u.x,y:u.y,camp:u.kind==='camp'});});
  /* props against the walls of every room (not corridors), torches on the walls */
  const props=[],torches=[],stands=[];
  for(const u of units){if(u.kind==='corr'||u.kind==='boss')continue;const kinds=THEME_PROPS[u.theme]||['crate','barrel','skull','deco'],cand=[];
    for(let ty=u.by0;ty<=u.by1;ty++)for(let tx=u.bx0;tx<=u.bx1;tx++){if(!open(tx,ty)||doorNear[ty*NA+tx])continue;if(Math.abs(tx+0.5-u.x/T2)<2&&Math.abs(ty+0.5-u.y/T2)<2)continue;
      let wx=0,wy=0;if(!open(tx-1,ty))wx--;if(!open(tx+1,ty))wx++;if(!open(tx,ty-1))wy--;if(!open(tx,ty+1))wy++;if(wx||wy)cand.push([tx+0.5+wx*0.3,ty+0.5+wy*0.3]);}
    shuffle(cand,r);const n=Math.min(cand.length,Math.round((1+ri(3)+(u.theme==='storeroom'||u.theme==='armory'?1:0))*Math.sqrt(u.cells.length)));
    for(let i=0;i<n;i++)props.push({x:cand[i][0]*T2,y:cand[i][1]*T2,kind:kinds[ri(kinds.length)],rot:r()*6.28,theme:u.theme,region:u.region});}
  for(const u of units){const cells=u.kind==='corr'?u.cells:u.cells;
    for(const c of cells){const X=cx(c)*CELL,Y=cy(c)*CELL,cand=u.kind==='corr'?[[4,u.wide?2:3,0,1],[4,u.wide?6:5,0,-1]]:[[2,1,0,1],[6,7,0,-1],[1,6,1,0],[7,2,-1,0]];let n=0;
      for(const [lx,ly,dx,dy] of cand){if(n>=(u.kind==='corr'?1:2))break;const tx=X+lx,ty=Y+ly;if(!open(tx,ty)||open(tx-dx,ty-dy)||doorNear[ty*NA+tx])continue;
        torches.push({x:(tx+0.5-dx*0.48)*T2,y:(ty+0.5-dy*0.48)*T2,dx,dy,region:u.region});n++;}}}
  /* landmark braziers: around the boss throne, the plaza fountain, each camp and each mini-boss pit */
  for(const u of units){const cxp=u.x/T2,cyp=u.y/T2;
    if(u.kind==='boss')for(const [a,b] of [[-3,-5],[3,-5],[-3,5],[3,5],[-6,0],[6,0]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region,big:true});
    else if(u.kind==='plaza')for(const [a,b] of [[-3,-3],[3,-3],[-3,3],[3,3]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region,big:true});
    else if(u.kind==='camp')for(const [a,b] of [[-2.2,-2.2],[2.2,2.2]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region});
    else if(u.kind==='mini')for(const [a,b] of [[-2.4,-2.4],[2.4,-2.4],[-2.4,2.4],[2.4,2.4]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region});}
  for(const s of stands){const tx=Math.floor(s.x/T2),ty=Math.floor(s.y/T2);if(open(tx,ty)){g[ty*NA+tx]=0;s.ok=true;}}
  const cellmap=new Int16Array(NC);for(let c=0;c<NC;c++)cellmap[c]=voidC[c]?-1:unitOf[c];
  return {adv:true,g,N:NA,GW:GA,cellmap,units,edges,enemies,minis:minisOut,boss:{x:bossU.x,y:bossU.y,room:bossU.id},chests,fountains,props,torches,stands:stands.filter(s=>s.ok),camps:camps.map(u=>u.id),regC,looks,seed};
}
function advRegionAt(x,y){const L=G.layout;if(!L||!L.adv)return 0;const cxx=clamp(Math.floor(x/T/CELL),0,L.GW-1),cyy=clamp(Math.floor(y/T/CELL),0,L.GW-1);return L.regC[cyy*L.GW+cxx];}
function advRoom(id){const L=G.layout;return L&&L.adv&&id>=0?L.units[id]:null;}

/* ---------- starting and building floors ---------- */
function startAdventure(kind,roster){
  G.heroes=roster.map((o,i)=>makeHero(i,o));
  for(const h of G.heroes)Object.assign(h,{score:0,kills:0,deathN:0,killedBy:-1,lostGold:0,downed:false,reviveT:0});
  Object.assign(G,{floor:0,floors:kind==='pvp'?ADV_PVP_FLOORS:0,prevWooden:-1,bracket:null,duel:null,draft:null,pact:null,outro:null,screen:'game'});
  G.adv={kind,score:0,floorsCleared:0,teamKills:0,goldTotal:0,over:false,winner:-1,evSeq:0,ev:[]};
  advBuildFloor((R()*1e9)|0,1);
}
function advBuildFloor(seed,floor){
  const A=G.adv;G.floor=floor;G.seed=seed;
  const L=genLabyrinth(seed,floor);G.layout=L;
  setMapSize(L.N,L.GW,L.cellmap);grid.set(L.g);fieldCache.clear();
  actorShim();
  Object.assign(G,{casts:[],hz:[],zones:[],shop:null,minions:[],enemies:[],projs:[],pickups:[],chests:[],runes:[],texts:[],nums:[],swings:[],booms:[],keyFx:[],banner:null,QS:[],duel:null,outro:null,paused:false,hitStop:0});G.fx.length=0;
  Object.assign(A,{t:0,minisTotal:L.minis.length,minisLeft:L.minis.length,gateOpen:true,bossDown:false,exit:null,exitCd:-1,nextT:-1,endT:-1,eMap:new Map(),eSeq:0,seen:new Uint8Array(L.N*L.N),known:new Uint8Array(L.N*L.N),seenT:0,seenDirty:true,mmSig:'',over:false,bossItems:false,evSeq:A.evSeq||0,ev:[],
    stairs:{x:L.stairs.x,y:L.stairs.y,room:L.stairs.room,open:false},bossFound:false,revealed:false,wSeq:1000,claims:[],wTaken:new Set(),arenas:L.arenas.map(a=>({room:a.room,kind:a.kind,doors:a.doors,gates:a.gates||[],sealed:false,sealT:-1,e:null}))});
  const add=(e,id)=>{e.id=id;A.eMap.set(id,e);G.enemies.push(e);return e;};
  L.enemies.forEach((s,i)=>add(makeEnemy(s.type,s.x,s.y,-1),i));
  let id=L.enemies.length;
  A.minis=L.minis.map(m=>{const e=add(makeEnemy(m.type,m.x,m.y,-1),id++);e.name=m.type[0].toUpperCase()+m.type.slice(1)+' Champion';return e;});
  A.boss=add(makeEnemy('boss',L.boss.x,L.boss.y,-1),id++);A.eSeq=id;A.layoutN=id;A.boss.name=FL().boss;
  for(const ar of A.arenas)ar.e=ar.kind==='boss'?A.boss:A.minis.find(m=>m.room===ar.room)||null;
  for(const e of [A.boss,...A.minis])bossSetup(e);
  /* weapons lying in the side rooms: the same on every client, claimed by whoever reaches them first */
  const cls=G.heroes.map(h=>h.cls);
  L.racks.forEach((rk,i)=>{const rr=mulberry32(rk.seed),w=rollWeapon(cls[Math.floor(rr()*cls.length)],floor,rk.rar>0.75?0.5:0.15,rr);G.pickups.push({kind:'weapon',id:i+1,w,key:w.key,rarity:w.rarity,x:rk.x,y:rk.y,q:-1,shared:true,t:Infinity,taken:false,rack:true});});
  for(const c of L.chests)G.chests.push({x:c.x,y:c.y,tier:c.tier,q:-1,room:roomId(c.x,c.y),opened:false,warnT:0,rot:c.rot});
  for(const fo of L.fountains)G.pickups.push({kind:'heal',x:fo.x,y:fo.y,q:-1,heal:40,t:Infinity,taken:false,big:true,used:0});
  /* spawn spots: each hero in a different camp, picked from the seed so every client agrees */
  const pr=mulberry32((seed^0x5bd1e995)>>>0),camps=shuffle(L.camps.slice(),pr);
  for(const h of G.heroes){
    const u=L.units[camps[h.id%camps.length]],a=pr()*6.28,sx=u.x+Math.cos(a)*14,sy=u.y+Math.sin(a)*14;
    Object.assign(h,{x:sx,y:sy,sx,sy,nx:sx,ny:sy,dead:false,downed:false,reviveT:0,finished:false,place:-1,finishTime:0,dashT:0,dashCdT:0,invuln:0,atkT:0,echoT:0,shadowT:0,swingT:0,respawnT:0,jitterT:0,stuckT:0,flash:0,shake:0,cine:null,netCine:false,bossSeen:false,chests:[],rune:null,shots:[],seenSeq:-1,netProg:0,swing:null,potT:0,route:[],ri:0,goal:null,boss:A.boss,keys:0,ward:0,frozen:0,skCd:[0,0],explT:0,bossGo:false,waitT:0});
    {let best=0,bd=-1;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){let d=0;for(let s2=6;s2<200;s2+=6){if(solidAt(sx+dx*s2,sy+dy*s2))break;d=s2;}if(d>bd){bd=d;best=Math.atan2(dy,dx);}}h.heading=h.camYaw=h.moveA=best;}
    h.maxHpNow=h.stats.maxHp;h.hp=h.maxHpNow;h.phoenixLeft=h.stats.phoenix;h.mana=h.maxMana;
  }
  G.doorTiles=[];for(const e of L.edges)if(e.gate||e.stairs||e.mini)for(const [x,y] of e.tiles)G.doorTiles.push({t:y*N+x,orient:e.orient,gate:true,stairs:!!e.stairs,q:-1,a:0});
  advArenaDoors();
  renderMap('adv');build3D('adv');vstate.clear();
  Object.assign(G,{phase:'adv',raceTime:0,finished:0,endT:-1,intro:SET.skipCine?null:{kind:'adv',t:0,dur:3},countdown:SET.skipCine?2:1.5,goT:0});
  closeOv();
}
function advApplyGate(){advArenaDoors();}
function advOpenGate(){const A=G.adv;A.gateOpen=true;}
/* the boss arena shows up on the map: a champion's map, or a long search */
function advRevealBoss(why){const A=G.adv,L=G.layout;if(!A||A.revealed)return;A.revealed=true;const u=L.units[L.boss.room];for(let y=u.by0-1;y<=u.by1+1;y++)for(let x=u.bx0-1;x<=u.bx1+1;x++){const i=y*N+x;if(i>=0&&i<A.seen.length){A.seen[i]=1;A.known[i]=1;}}A.seenDirty=true;if(why)banner(why,'#ffd166');}

/* ---------- targets ---------- */
function advTargets(h){
  const out=[],rr=(h.stats.range||100)+220;
  for(const e of G.enemies)if(!e.dead&&Math.abs(e.x-h.x)<rr&&Math.abs(e.y-h.y)<rr)out.push(e);
  if(G.adv&&G.adv.kind==='pvp')for(const o of G.heroes)if(o!==h&&!o.dead&&!o.gone&&Math.abs(o.x-h.x)<rr&&Math.abs(o.y-h.y)<rr)out.push(o);
  return out;
}
function advFindTarget(e,cur){
  let best=null,bs=1e9;const big=e.type==='boss'||e.mini;
  for(const h of G.heroes){if(h.dead||h.gone)continue;if(h.shadowT>0&&!big)continue;
    const d=Math.hypot(h.x-e.x,h.y-e.y);if(d>(h===cur?330:210))continue;
    const same=roomId(h.x,h.y)===e.room;if(big&&!same)continue;
    if(!same&&d>40&&!los(e.x,e.y,h.x,h.y))continue;
    const sc=d-(h===cur?60:0);if(sc<bs){bs=sc;best=h;}}
  return best;
}
function advEnemyTarget(e,dt){
  e.tgtT=(e.tgtT||0)-dt;let h=e.tgtH;
  if(h&&(h.dead||h.gone))h=null;
  if(e.tgtT<=0||!h){e.tgtT=0.25+R()*0.2;h=advFindTarget(e,h);}
  if(h){if((e.type==='boss'||e.mini)&&roomId(h.x,h.y)!==e.room&&!e.leap)h=null;else if(Math.hypot(e.x-e.hx,e.y-e.hy)>420&&roomId(h.x,h.y)!==e.room)h=null;}
  e.tgtH=h;return h;
}
function advContact(e,h){
  if(e.air>0.3)return;
  for(const o of G.heroes){if(o.dead||o.gone)continue;const d=Math.hypot(o.x-e.x,o.y-e.y);if(d>=e.r+o.r+(e.type==='grunt'?1:0))continue;
    if(e.type!=='grunt'&&d<e.r+o.r){hurtHero(o,e.cdmg*(e.rush>0?1.6:(e.spin>0?1.3:1)),0.5);if(e.type!=='boss'&&!e.mini){const pd=d||1;moveEntity(e,(e.x-o.x)/pd*2,(e.y-o.y)/pd*2);}}
    if(o.local&&o.stats.thorns&&e.thornT<=0){e.thornT=0.5;damageEnemy(e,o.stats.thorns,o,false);}}
}
/* projectiles on the shared map: hero shots hit monsters (and rivals in PvP), monster shots hit any hero simulated here */
function advProjHit(p){
  if(p.team==='h'){
    for(const e of G.enemies){if(e.dead||(p.hit&&p.hit.includes(e)))continue;if(Math.abs(e.x-p.x)>e.r+p.r||Math.abs(e.y-p.y)>e.r+p.r)continue;
      if(Math.hypot(e.x-p.x,e.y-p.y)<e.r+p.r){(p.hit||(p.hit=[])).push(e);
        if(!p.remote){applyHit(G.heroes[p.owner],p.s,e,p.base);knock(e,Math.atan2(p.vy,p.vx),p.kind==='arrow'?90:p.kind==='dagger'?50:p.kind==='bolt'?60:70);}
        else fx(e.x,e.y,p.col,2,0.5);
        if(p.pierce>0)p.pierce--;else return true;}}
    if(G.adv.kind==='pvp')for(const o of G.heroes){if(o.id===p.owner||o.dead||(p.hit&&p.hit.includes(o)))continue;if(Math.hypot(o.x-p.x,o.y-p.y)<o.r+p.r){
      if(o.local&&o.invuln<=0)applyHit(G.heroes[p.owner],p.s,o,p.base);(p.hit||(p.hit=[])).push(o);return true;}}
    return false;
  }
  for(const h of G.heroes){if(!h.local||h.dead||h.invuln>0||h.cine)continue;if(Math.hypot(h.x-p.x,h.y-p.y)<h.r+p.r-1){hurtHero(h,p.dmg,0.25);return true;}}
  return false;
}

/* ---------- deaths, revives, kills, score ---------- */
function advHeroDown(h){
  const A=G.adv;h.deaths++;h.dead=true;h.respawnT=0;h.swing=null;
  if(A.kind==='coop'){h.downed=true;h.reviveT=0;addText(h.x,h.y-16,'Downed!','#ff5d5d',1.6);banner(`${h.name} is down: stand next to them to revive`,'#ff8a93');}
  else{h.respawnT=4.5;const k=(G.raceTime-(h.lastAtkT==null?-99:h.lastAtkT)<4&&h.lastAtk!=null&&h.lastAtk!==h.id)?h.lastAtk:-1;h.killedBy=k;
    const lost=Math.floor((h.gold||0)*0.25);h.gold-=lost;h.lostGold=lost;h.deathN=(h.deathN||0)+1;h.seenDeath=h.deathN;advOnDeath(h);}
}
/* every client calls this once per PvP death it learns about: the killer's owner takes the gold, the host keeps the score */
function advOnDeath(v){
  const k=v.killedBy>=0?G.heroes[v.killedBy]:null;
  if(k&&k!==v){
    if(k.local){k.gold+=v.lostGold||0;if(v.lostGold)addText(k.x,k.y-14,'+'+v.lostGold+' gold','#ffd166',1.2);gainXp(k,2);}
    if(amHost()){k.score+=ADV_PTS.pvp.player;k.pk=(k.pk||0)+1;}
    banner(`${k.name} defeats ${v.name}${v.lostGold?' and takes '+v.lostGold+' gold':''}`,k.color);
  } else banner(`${v.name} fell to the monsters`,'#ff8a93');
  sfx('death',audFor(v));
}
function advRevive(h,hp){
  h.dead=false;h.downed=false;h.reviveT=0;h.hp=Math.max(1,h.maxHpNow*hp);h.invuln=2;h.reviveEvt=(h.reviveEvt||0)+1;
  addText(h.x,h.y-16,'Back up!','#80ed99',1.4);fx(h.x,h.y,'#80ed99',24,1.4);sfx('phoenix',audFor(h));
}
function advRespawnPoint(h){
  const L=G.layout;let best=null,bs=-1;
  const cands=L.units.filter(u=>u.kind==='camp'||u.kind==='plaza'||u.kind==='combat');
  for(let t=0;t<14;t++){const u=t<L.camps.length?L.units[L.camps[t]]:cands[Math.floor(R()*cands.length)];if(!u)continue;let m=1e9;
    for(const o of G.heroes){if(o===h||o.dead)continue;m=Math.min(m,Math.hypot(o.x-u.x,o.y-u.y));}
    for(const e of G.enemies){if(e.dead||Math.abs(e.x-u.x)>120||Math.abs(e.y-u.y)>120)continue;m=Math.min(m,Math.hypot(e.x-u.x,e.y-u.y)*2.5);}
    m+=R()*60;if(m>bs){bs=m;best=u;}}
  const a=R()*6.28;let x=best.x+Math.cos(a)*10,y=best.y+Math.sin(a)*10;if(boxHits(x,y,7)){x=best.x;y=best.y;}return [x,y];
}
function advDeadStep(h,dt){
  const A=G.adv;
  if(A.kind==='coop'){
    let helper=false;for(const o of G.heroes)if(o!==h&&!o.dead&&!o.gone&&Math.hypot(o.x-h.x,o.y-h.y)<30){helper=true;break;}
    h.reviveT=helper?h.reviveT+dt:Math.max(0,h.reviveT-dt*0.5);
    if(h.reviveT>=ADV_REVIVE)advRevive(h,0.45);
  } else {
    h.respawnT-=dt;
    if(h.respawnT<=0){const [x,y]=advRespawnPoint(h);h.x=h.nx=x;h.y=h.ny=y;h.dead=false;h.hp=h.maxHpNow;h.invuln=2.5;h.dashT=0;h.reviveEvt=(h.reviveEvt||0)+1;fx(x,y,h.color,24,1.4);sfx('phoenix',audFor(h));addText(x,y-14,'Respawned','#9be7ff',1.2);}
  }
}
function advScore(h,pts){if(!amHost())return;if(G.adv.kind==='coop')G.adv.score+=pts.coop;else if(h)h.score+=pts.pvp;}
function advKill(e,h){
  const A=G.adv;
  for(const m of G.enemies)if(m.minionOf===e&&!m.dead){m.dead=true;fx(m.x,m.y,m.col,6,0.8);}
  if(e.type==='boss'||e.mini){for(const z of G.zones)if(z.e===e)z.done=true;}
  h.kills=(h.kills||0)+1;A.teamKills++;
  const k=e.type==='boss'?'boss':e.mini?'mini':(e.type==='elite'?'elite':'kill');
  advScore(h,{coop:ADV_PTS.coop[k],pvp:ADV_PTS.pvp[k]});
  if(e.mini){A.minisLeft=Math.max(0,A.minisLeft-1);banner(`${h.name} topples the ${e.type} champion`,e.col);if(!A.bossDown)setTimeout(()=>{if(G.adv===A)advRevealBoss("The champion's map marks the boss arena");},1200);}
  if(e.type==='boss')advBossDown(e,h);
  if(amHost())advWeaponDrop(e,h);
  if(h.local)advKillLocal(h,e);else advNetEv([3,h.id,e.id]);
}
/* loot, experience and kill effects for the hero that landed the blow, run on that hero's own client */
function advKillLocal(h,e){
  if(!e)return;
  if(h.stats.killHeal)h.hp=Math.min(h.maxHpNow,h.hp+h.stats.killHeal);
  gainXp(h,e.type==='boss'?6:e.mini?4:(e.type==='elite'?1.5:0.5));
  if(e.type!=='boss')dropLoot(e,h);
  if(e.type!=='boss'&&!e.mini&&h.stats.summon){const mine=G.minions.filter(m=>m.owner===h.id);if(mine.length>=h.stats.summon)mine[0].t=0;
    const life=h.stats.minionLife*(e.minionOf?0.6:1);G.minions.push({owner:h.id,q:h.q,x:e.x,y:e.y,r:7,t:life,max:life,atkT:0.4,yaw:0,lx:e.x,ly:e.y,id:++G.minionSeq});
    fx(e.x,e.y,'#7bd389',14,1.1);addText(e.x,e.y-14,'Rise!','#7bd389',0.8);sfx('bones',audFor(h)*0.8);}
}
function advBossDown(e,h){
  const A=G.adv;if(A.bossDown)return;A.bossDown=true;
  for(const p of G.projs)if(p.team==='e')p.life=0;for(const z of G.zones)z.done=true;
  banner(`${h.name} slays ${FL().boss}!`,'#ffd166');sfx('medal',audAll());
  A.stairs.open=true;A.exit={x:A.stairs.x,y:A.stairs.y};advArenaDoors();A.bossLog=(A.bossLog||[]);(G.bossLog=G.bossLog||[]).push([G.floor,Math.round(e.fightT||0),G.heroes.reduce((n,o)=>n+(o.deaths||0),0)]);
  if(A.kind==='coop'){A.exitCd=-1;}
  else{A.nextT=8;}
  advBossItems();
}
/* the boss pays everyone: one item per hero simulated on this client, dropped by the stairs */
function advBossItems(){
  const A=G.adv;if(A.bossItems)return;A.bossItems=true;
  for(const h of G.heroes){if(!h.local)continue;const it=rollItem(G.floor>=4?[0.1,0.6,0.3]:[0.3,0.55,0.15],h.cls,0.45),a=R()*6.28;
    G.pickups.push({kind:'item',item:it.id,x:A.boss.x+Math.cos(a)*30,y:A.boss.y+Math.sin(a)*30,q:h.id,t:Infinity,taken:false});
    G.pickups.push({kind:'potion',x:A.boss.x+Math.cos(a+1)*26,y:A.boss.y+Math.sin(a+1)*26,q:h.id,t:Infinity,taken:false},{kind:'mana',x:A.boss.x+Math.cos(a+2)*26,y:A.boss.y+Math.sin(a+2)*26,q:h.id,t:Infinity,taken:false});}
}
function advNetEv(ev){
  if(!advHostNet())return;const A=G.adv;A.evSeq++;A.ev.push({s:A.evSeq,t:G.raceTime,d:ev});if(A.ev.length>90)A.ev.splice(0,A.ev.length-90);
}
function advRemoteHurt(h,dmg,ifr){
  if(!advHostNet()||h.dead||h.gone)return;
  if((h._nInv||0)>G.raceTime)return;h._nInv=G.raceTime+Math.max(0.25,ifr);
  advNetEv([2,h.id,Math.round(dmg*10),Math.round(ifr*100)]);
}

/* ---------- the floor loop ---------- */
function updateAdv(dt){
  const A=G.adv;updateTexts(dt);
  for(const h of G.heroes)if(!h.local)netLerp(h,dt);
  if(advGuest())advGuestEnemies(dt);
  if(countdownStep(dt)){advMarkSeen(dt);return;}
  G.raceTime+=dt;A.t+=dt;
  for(const h of G.heroes){
    if(!h.local)continue;
    if(h.dead){advDeadStep(h,dt);continue;}
    if(h.cine){h.cine.t+=dt;h.invuln=Math.max(h.invuln,0.2);if(h.cine.t>=h.cine.dur)h.cine=null;continue;}
    const inp=h.human&&!autopilot?humanInput(h,dt):botAdv(h,dt);
    heroPhysics(h,dt,inp);
    const tg=advTargets(h);
    heroTimers(h,dt,tg);
    heroActions(h,dt,inp);
    if(inp.atk&&!(h.frozen>0))tryAttack(h,tg);
    for(const p of G.pickups){if(p.taken)continue;const own=p.q===h.id,pd=Math.hypot(p.x-h.x,p.y-h.y);
      if(p.big){if(pd<h.r+10&&!(p.used&(1<<h.id))&&(h.hp<h.maxHpNow||h.mana<h.maxMana)){p.used|=1<<h.id;const amt=Math.min(p.heal,h.maxHpNow-h.hp);h.hp+=amt;h.mana=h.maxMana;addText(h.x,h.y-12,'+'+Math.round(amt)+' HP · mana restored','#80ed99');fx(p.x,p.y,'#80ed99',12,1);sfx('heal',audFor(h));}continue;}
      if(p.kind==='weapon'){if(!p.pend&&pd<h.r+10)advTouchWeapon(h,p);continue;}
      if(!own)continue;
      if(p.kind!=='heal'&&pd<42&&pd>1){const m=Math.min(pd,170*dt);p.x+=(h.x-p.x)/pd*m;p.y+=(h.y-p.y)/pd*m;}
      if(pd<h.r+7)takePickup(h,p);}
    for(const c of G.chests){if(c.opened||Math.abs(c.x-h.x)>20||Math.abs(c.y-h.y)>20)continue;if(Math.hypot(c.x-h.x,c.y-h.y)<h.r+10){
      if(!roomClear(c)){if(!c.warnT||G.raceTime-c.warnT>1.5){c.warnT=G.raceTime;addText(c.x,c.y-14,'Clear the room first','#ffca3a',1.2);}continue;}
      c.opened=true;sfx('chest',audFor(h));const a=rollItem(c.tier===1?[0.35,0.55,0.10]:[0.8,0.2,0],h.cls,0.55);giveArtifact(h,a);addText(c.x,c.y-14,a.name,RARITY[a.rarity].c,2.4);
      if(R()<(c.tier===1?0.7:0.35)){const w=rollWeapon(h.cls,G.floor,c.tier===1?0.45:0.15);setTimeout(()=>{if(G.adv===A)gainWeapon(h,w);},700);}
      if(R()<0.5&&h.potions<POT_MAX)h.potions++;if(R()<0.4&&h.manaPots<POT_MAX)h.manaPots++;}}
    advJoinStep(h,dt);
    if(h.human&&!h.bossSeen&&A.boss&&!A.boss.dead&&roomId(h.x,h.y)===A.boss.room){h.bossSeen=true;sfx('roar',audFor(h));if(!SET.skipCine)h.cine={kind:'boss',t:0,dur:2.2};}
  }
  if(amHost()){updateEnemies(dt);for(const e of G.enemies)if(e.id==null&&G.adv){e.id=A.eSeq++;A.eMap.set(e.id,e);}}
  updateProjs(dt);updateMinions(dt);
  for(const p of G.pickups)if(p.pend&&performance.now()-p.pend>2500)p.pend=0;
  G.pickups=G.pickups.filter(p=>!p.taken&&(p.t-=dt)>0);
  advMarkSeen(dt);
  if(amHost())advHostStep(dt);
}
function advHostStep(dt){
  const A=G.adv;
  if(A.over){A.endT-=dt;if(A.endT<=0&&G.phase==='adv')advEnd();return;}
  const live=G.heroes.filter(h=>!h.gone);
  if(A.kind==='coop'&&live.length&&live.every(h=>h.dead)){A.over=true;A.endT=2.4;banner('The whole party is down','#ff5d5d');sfx('death',audAll());return;}
  if(A.kind==='pvp'){const top=G.heroes.reduce((a,b)=>b.score>a.score?b:a,G.heroes[0]);if(top.score>=ADV_PVP_TARGET){A.over=true;A.winner=top.id;A.endT=2.4;banner(`${top.name} reaches ${ADV_PVP_TARGET} points!`,top.color);return;}}
  advArenaStep(dt);
  /* a long search: the boss roars and the arena shows up on the map */
  if(!A.revealed&&A.t>(A.kind==='pvp'?200:300))advRevealBoss('A distant roar: the boss arena is marked on your map');
  if(A.claims.length)A.claims=A.claims.filter(c=>G.raceTime-c[2]<4);
  if(A.bossDown){
    if(A.kind==='coop'){
      const alive=live.filter(h=>!h.dead),inEx=alive.filter(h=>roomId(h.x,h.y)===A.stairs.room||Math.hypot(h.x-A.exit.x,h.y-A.exit.y)<44);
      if(alive.length&&inEx.length===alive.length){advFloorDone();return;}
      if(inEx.length&&A.exitCd<0){A.exitCd=ADV_EXIT_CD;banner(`${inEx[0].name} is at the stairs: ${ADV_EXIT_CD} s to join`,'#9be7ff');}
      if(A.exitCd>=0){A.exitCd-=dt;if(A.exitCd<=0){advFloorDone();return;}}
    } else {A.nextT-=dt;if(A.nextT<=0){if(G.floor>=ADV_PVP_FLOORS){A.over=true;A.endT=0.5;const top=G.heroes.reduce((a,b)=>b.score>a.score?b:a,G.heroes[0]);A.winner=top.id;}else advFloorDone();}}
  }
}
function advFloorDone(){
  const A=G.adv;A.floorsCleared++;if(A.kind==='coop')A.score+=ADV_PTS.coop.floor*G.floor;
  for(const h of G.heroes){if(h.dead&&h.local){h.dead=false;h.downed=false;}if(h.local){h.hp=h.maxHpNow;h.mana=h.maxMana;}}
  startShop(G.heroes.slice());
}
function advAfterShop(){advBuildFloor((R()*1e9)|0,G.floor+1);}
function advEnd(){G.phase='advOver';G.screen='advOver';showAdvEnd();}
function showAdvEnd(){
  const A=G.adv,coop=A.kind==='coop',gold=G.heroes.reduce((s,h)=>s+(h.gold||0),0);
  const rows=G.heroes.slice().sort((a,b)=>coop?(b.kills||0)-(a.kills||0):b.score-a.score).map((h,i)=>`<tr><td>${coop?'':'#'+(i+1)}</td><td>${dotName(h)}</td><td>${CLASSES[h.cls].name}</td><td>${coop?'':'<b>'+h.score+'</b>'}</td><td>${h.kills||0}</td><td>${coop?h.deaths:(h.pk||0)+' / '+h.deaths}</td><td>LV ${h.level}</td><td>${h.gold||0}</td></tr>`).join('');
  const win=!coop&&A.winner>=0?G.heroes[A.winner]:null;
  const again=()=>{if(G.net)netStart(true);else startLocal(G.mode,G.heroes.filter(h=>h.human).map(h=>({ctrl:h.ctrl,cls:h.cls})),A.kind);};
  openOv(`<div class="card">${coop?`<h1>The party has fallen</h1><p class="sub">Your team cleared <b>${A.floorsCleared}</b> floor${A.floorsCleared===1?'':'s'} and fell on floor ${G.floor}.</p>
      <div class="note" style="font-size:20px">Final score <b style="color:#ffd166">${A.score}</b> · floors cleared ${A.floorsCleared} · monsters slain ${A.teamKills} · gold ${gold}</div>`
    :`<h1 style="color:${win?win.color:'#ffd166'}">${win?esc(win.name)+' wins':'Match over'}</h1><p class="sub">${win?`${esc(win.name)} the ${CLASSES[win.cls].name.toLowerCase()} finished with ${win.score} points`:''} after ${G.floor} floor${G.floor===1?'':'s'}.</p>`}
    <table class="tbl"><thead><tr><th>${coop?'':'Rank'}</th><th>Hero</th><th>Class</th><th>${coop?'':'Score'}</th><th>Monsters</th><th>${coop?'Downs':'Kills / deaths'}</th><th>Level</th><th>Gold</th></tr></thead><tbody>${rows}</tbody></table>
    ${amHost()?`<button class="btn go" id="again">Play again</button> `:waitHost+' '}<button class="btn" id="menu">${G.net?'Leave':'Change mode'}</button></div>`,k=>{if(isConfirm(k)&&amHost())again();});
  bind('#again',again);bind('#menu',showMenu);
}

/* ---------- fog of war: tiles near any hero on this screen are explored ---------- */
function advMarkSeen(dt){
  const A=G.adv;A.seenT-=dt;if(A.seenT>0)return;A.seenT=0.25;
  const hs=G.heroes.filter(h=>h.human&&h.local),mine=A.kind==='coop'||!hs.length?null:hs;
  for(const h of G.heroes){if(h.gone)continue;const tx=Math.floor(h.x/T),ty=Math.floor(h.y/T),rr=7,rm=roomId(h.x,h.y),u=advRoom(rm),me=!mine||mine.includes(h);
    const mark=i=>{if(!A.known[i])A.known[i]=1;if(me&&!A.seen[i]){A.seen[i]=1;A.seenDirty=true;}};
    for(let y=ty-rr;y<=ty+rr;y++)for(let x=tx-rr;x<=tx+rr;x++){if(x<0||y<0||x>=N||y>=N)continue;if((x-tx)**2+(y-ty)**2>rr*rr)continue;mark(y*N+x);}
    if(u&&u.kind!=='corr')for(let y=u.by0-1;y<=u.by1+1;y++)for(let x=u.bx0-1;x<=u.bx1+1;x++){const i=y*N+x;if(i>=0&&i<A.seen.length)mark(i);}
    if(u&&u.kind==='boss'&&!A.bossFound){A.bossFound=true;}}
  const L=G.layout;if(L&&L.boss&&A.known[Math.floor(L.boss.y/T)*N+Math.floor(L.boss.x/T)])A.bossFound=true;
}

/* ---------- bots ---------- */
function botGo(h,dt,gx,gy,still){
  let mx=0,my=0;if(!still)[mx,my]=steer(h,gx,gy);
  [mx,my]=unstick(h,dt,mx,my,still);if(mx||my)h.heading=Math.atan2(my,mx);
  const dg=botDodge(h,p=>p.team==='e'||(G.adv.kind==='pvp'&&p.team==='h'&&p.owner!==h.id));
  if(dg)return {mx:dg[0],my:dg[1],dash:true,atk:false};
  return {mx,my,dash:false,atk:false};
}
function botAdv(h,dt){
  const A=G.adv,coop=A.kind==='coop',p=h.persona||PERSONAS.balanced;
  /* 1. help a downed friend */
  if(coop){let tgt=null,bd=1e9;for(const o of G.heroes){if(o===h||!o.dead||!o.downed)continue;const d=Math.hypot(o.x-h.x,o.y-h.y);if(d<bd){bd=d;tgt=o;}}
    if(tgt){let threat=false;for(const e of G.enemies)if(!e.dead&&e.tgtH===h&&Math.hypot(e.x-h.x,e.y-h.y)<45){threat=true;break;}
      if(!threat||h.hp<h.maxHpNow*0.3){if(bd<16){h.heading=Math.atan2(tgt.y-h.y,tgt.x-h.x);return {mx:0,my:0,dash:false,atk:false};}return botGo(h,dt,tgt.x,tgt.y,false);}}}
  /* 2. fight what is close */
  const rid=roomId(h.x,h.y),foes=[];
  for(const e of G.enemies){if(e.dead)continue;const d=Math.hypot(e.x-h.x,e.y-h.y);if(d>190)continue;
    if((e.type==='boss'||e.mini)&&roomId(e.x,e.y)!==rid)continue;
    if(roomId(e.x,e.y)===rid||(d<130&&los(h.x,h.y,e.x,e.y)))foes.push(e);}
  if(!coop){const brave=h.hp>h.maxHpNow*0.45;for(const o of G.heroes){if(o===h||o.dead||o.invuln>0.5)continue;const d=Math.hypot(o.x-h.x,o.y-h.y);if(d<(brave?170:90)&&los(h.x,h.y,o.x,o.y))foes.push(o);}}
  if(foes.length)return botFight(h,dt,foes,p2=>p2.team==='e'||(!coop&&p2.team==='h'&&p2.owner!==h.id),0,null);
  /* 3. own loot nearby */
  const bit=1<<h.id;let pk=null,pd=120;
  for(const q of G.pickups){if(q.taken||q.big||q.q!==h.id||(q.skip&bit))continue;if(q.kind==='heal'&&h.hp>h.maxHpNow*0.75)continue;const d=Math.hypot(q.x-h.x,q.y-h.y);if(d<pd&&los(h.x,h.y,q.x,q.y)){pd=d;pk=q;}}
  if(pk){if(h.pickRef!==pk){h.pickRef=pk;h.pickT=0;}h.pickT+=dt;if(h.pickT>3)pk.skip=(pk.skip||0)|bit;else return botGo(h,dt,pk.x,pk.y,false);}
  /* a fountain when hurt */
  if(h.hp<h.maxHpNow*0.5){for(const q of G.pickups){if(!q.big||(q.used&bit))continue;if(Math.hypot(q.x-h.x,q.y-h.y)<200)return botGo(h,dt,q.x,q.y,false);}}
  /* 4. the floor objective, with detours to nearby fights for looters and to rivals in PvP */
  h.goalT=(h.goalT||0)-dt;
  if(!h.goal||h.goalT<=0||(h.goal.e&&h.goal.e.dead)||(h.goal.h&&h.goal.h.dead)||(h.goal.explore&&A.known[tileIdx(h.goal.x,h.goal.y)])){h.goalT=h.goal&&h.goal.wait?1:2.5;h.goal=botAdvGoal(h);}
  const g=h.goal;if(!g)return {mx:0,my:0,dash:false,atk:false};
  const gx=g.h?g.h.x:g.x,gy=g.h?g.h.y:g.y,near=Math.hypot(gx-h.x,gy-h.y)<(g.exit?10:6);
  return botGo(h,dt,gx,gy,near);
}
function botAdvGoal(h){
  const A=G.adv,ti=tileIdx(h.x,h.y),p=h.persona||PERSONAS.balanced,L=G.layout;
  if(A.bossDown&&A.exit)return {x:A.exit.x,y:A.exit.y,exit:true};
  if((A.bossFound||A.revealed)&&!A.boss.dead&&!h.bossGo&&(h.level>=1+G.floor*1.5||A.t>140||R()<0.15||G.heroes.some(o=>o!==h&&o.bossGo)))h.bossGo=true;
  if((A.bossFound||A.revealed)&&!A.boss.dead&&h.bossGo){
    const ar=A.arenas.find(a=>a.kind==='boss'),inside=roomId(h.x,h.y)===A.boss.room;
    if(!inside&&ar&&ar.sealed){const gt=advNearGate(ar,h);if(A.kind==='coop'&&gt)return {x:gt.ox,y:gt.oy,wait:true};}
    if(A.kind==='coop'&&!inside&&ar&&!ar.sealed&&L.bossDoor){/* gather at the door, then go in together */
      const d0=Math.hypot(h.x-L.bossDoor.ox,h.y-L.bossDoor.oy),mates=G.heroes.filter(o=>o!==h&&!o.dead&&!o.gone&&isAuto(o)),near=mates.filter(o=>Math.hypot(o.x-L.bossDoor.ox,o.y-L.bossDoor.oy)<120||roomId(o.x,o.y)===A.boss.room).length;
      h.waitT=d0<70?(h.waitT||0)+1:0;
      if(near<mates.length&&h.waitT<20&&!G.heroes.some(o=>roomId(o.x,o.y)===A.boss.room&&!o.dead))return {x:L.bossDoor.ox,y:L.bossDoor.oy,wait:true};}
    return {x:A.boss.x,y:A.boss.y,e:A.boss};}
  if(A.kind==='pvp'&&h.hp>h.maxHpNow*0.6&&R()<0.25){let best=null,bd=1e9;for(const o of G.heroes){if(o===h||o.dead)continue;const d=Math.hypot(o.x-h.x,o.y-h.y);if(d<bd){bd=d;best=o;}}if(best&&bd<400)return {h:best};}
  /* optional champions are worth it for the loot */
  for(const e of A.minis)if(!e.dead&&A.known[tileIdx(e.hx,e.hy)]&&!(A.arenas.find(a=>a.e===e)||{}).sealed&&R()<(p===PERSONAS.looter?0.8:0.45)){const d=flowField(tileIdx(e.hx,e.hy))[ti];if(d>=0&&d<45)return {x:e.hx,y:e.hy,e};}
  if(R()<(p===PERSONAS.looter?0.6:0.3)){let best=null,bd=30;for(const e of G.enemies){if(e.dead||e.type==='boss'||e.mini||Math.abs(e.x-h.x)>400||Math.abs(e.y-h.y)>400||!A.known[tileIdx(e.hx,e.hy)])continue;const d=flowField(tileIdx(e.hx,e.hy))[ti];if(d>=0&&d<bd){bd=d;best=e;}}if(best)return {x:best.hx,y:best.hy,e:best};}
  /* shared weapons nearby that this hero can use */
  for(const q of G.pickups){if(q.kind!=='weapon'||q.taken||q.pend||!canWield(h,q.w)||!A.known[tileIdx(q.x,q.y)])continue;if(weaponPower(h,q.w)<=weaponPower(h,h.weapon)*1.02&&h.bag.length>=BAG_MAX)continue;const d=flowField(tileIdx(q.x,q.y))[ti];if(d>=0&&d<40)return {x:q.x,y:q.y};}
  /* explore: the nearest room nobody has seen yet (spread out in co-op) */
  const fromMe=flowField(ti),taken=G.heroes.filter(o=>o!==h&&o.goal&&o.goal.explore).map(o=>o.goal.u);let best=null,bs=1e9;
  for(const u of L.units){if(u.kind==='stairs')continue;const ci=Math.floor(u.y/T)*N+Math.floor(u.x/T);if(A.known[ci])continue;const d=fromMe[ci];if(d<0)continue;const sc=d+(taken.includes(u.id)?60:0)+R()*14;if(sc<bs){bs=sc;best=u;}}
  if(best)return {x:best.x,y:best.y,explore:true,u:best.id};
  /* PvP: sometimes go hunting the nearest rival */
  if(A.kind==='pvp'&&h.hp>h.maxHpNow*0.6&&R()<0.25){let best=null,bd=1e9;for(const o of G.heroes){if(o===h||o.dead)continue;const d=Math.hypot(o.x-h.x,o.y-h.y);if(d<bd){bd=d;best=o;}}if(best&&bd<500)return {h:best};}
  /* looters and anyone under-levelled clear nearby rooms first */
  const detour=p===PERSONAS.looter?0.7:(h.level<G.floor*3?0.5:0.25);
  const goals=[];
  for(const e of A.minis)if(!e.dead){const d=flowField(tileIdx(e.hx,e.hy))[ti];if(d>=0)goals.push({x:e.hx,y:e.hy,e,d});}
  goals.sort((a,b)=>a.d-b.d);
  if(R()<detour){let best=null,bd=40;for(const e of G.enemies){if(e.dead||e.type==='boss'||e.mini||Math.abs(e.x-h.x)>500||Math.abs(e.y-h.y)>500)continue;const d=flowField(tileIdx(e.hx,e.hy))[ti];if(d>=0&&d<bd){bd=d;best=e;}}if(best)return {x:best.hx,y:best.hy,e:best};}
  if(goals.length){const k=goals.length>1&&h.id%2&&R()<0.4?1:0;return goals[k];}
  /* nothing left but the gate: wait near it, clearing on the way */
  for(const e of G.enemies){if(!e.dead&&e.type!=='boss'&&!e.mini)return {x:e.hx,y:e.hy,e};}
  return {x:A.boss.hx,y:A.boss.hy};
}

/* ---------- online guests: monsters are the host's ---------- */
function advGuestEnemies(dt){
  const now=G.raceTime;
  for(const e of G.enemies){
    if(e.dead)continue;
    if(e.nx!=null){const k=1-Math.exp(-12*dt);if(Math.hypot(e.nx-e.x,e.ny-e.y)>90){e.x=e.nx;e.y=e.ny;}else{e.x+=(e.nx-e.x)*k;e.y+=(e.ny-e.y)*k;}}
    e.hitFlash=Math.max(0,e.hitFlash-dt);if(e.tele>0)e.tele=Math.max(0.0001,e.tele-dt);
    if(e.netAt!=null&&performance.now()-e.netAt>1500)e.active=false;
    if(e.active){let b=null,bd=1e9;for(const h of G.heroes){if(h.dead)continue;const d=(h.x-e.x)**2+(h.y-e.y)**2;if(d<bd){bd=d;b=h;}}e.tgtH=b;}
  }
}
function advGuestHit(e,d,h,crit){
  const n=G.net;if(e.dead)return;
  e.hitFlash=0.08;fx(e.x,e.y,h.color,2,0.6);num(e.x,e.y,d,crit?'#ffd166':'#ffffff',e.q,crit);sfx(crit?'crit':'hit',audFor(h)*0.8);if(crit&&h.human&&h.local)hitStop(0.03);
  if(crit)addText(e.x,e.y-e.r-4,'Crit','#ffd166',0.7);
  const dealt=Math.min(Math.max(0,e.hp),d);if(h.local&&h.stats.lifesteal)h.hp=Math.min(h.maxHpNow,h.hp+dealt*h.stats.lifesteal);
  e.hp=Math.max(1,e.hp-d);
  n.hitSeq=(n.hitSeq||0)+1;const ev=[n.hitSeq,e.id,Math.round(d*10),crit?1:0,0,0,h.id];
  n.hits=n.hits||[];n.hits.push({t:performance.now(),d:ev});n.lastHit=ev;
}
function advKnockNote(t,a,f){const n=G.net;if(!n||!n.lastHit||n.lastHit[1]!==t.id)return;n.lastHit[4]=Math.round(a*100);n.lastHit[5]=Math.round(f);}

/* ---------- shared weapons on the ground: the host decides who got there first ---------- */
function advTouchWeapon(h,p){
  if(!canWield(h,p.w))return;
  const better=weaponPower(h,p.w)>weaponPower(h,h.weapon)*1.08;if(!better&&(h.bag||[]).length>=BAG_MAX)return;
  if(advGuest()){p.pend=performance.now();const n=G.net;n.wc=(n.wc||[]).filter(c=>performance.now()-c[2]<3000);n.wc.push([p.id,h.id,performance.now()]);return;}
  p.taken=true;G.adv.wTaken.add(p.id);gainWeapon(h,p.w);fx(p.x,p.y,WRARITY[p.w.rarity].c,14,1.2);
  if(advHostNet())G.adv.claims.push([p.id,h.id,G.raceTime]);
}
/* host: a guest says its hero touched a weapon */
function advClaimWeapon(h,id){
  const A=G.adv;if(!A||A.wTaken.has(id))return;const p=G.pickups.find(q=>q.kind==='weapon'&&q.id===id&&!q.taken);if(!p)return;
  p.taken=true;A.wTaken.add(id);A.claims.push([id,h.id,G.raceTime]);
}
/* host: weapons from kills, for the classes in the game (the killer's class more often) */
function advWeaponDrop(e,h){
  const A=G.adv,cls=G.heroes.filter(o=>!o.gone).map(o=>o.cls);if(!cls.length)return;
  const pickCls=()=>R()<0.5&&h&&!h.gone?h.cls:cls[Math.floor(R()*cls.length)];
  let n=0,boost=0;
  if(e.type==='boss'){n=Math.min(4,cls.length);boost=1.0;}
  else if(e.mini){n=1+(R()<0.4?1:0);boost=0.7;}
  else if(e.type==='elite'){n=R()<0.22?1:0;boost=0.3;}
  else if(e.minionOf)n=0;
  else n=R()<({guard:0.07,summoner:0.07,caster:0.05}[e.type]||0.03)?1:0;
  for(let i=0;i<n;i++){const c=e.type==='boss'?G.heroes[i%G.heroes.length].cls:pickCls(),w=rollWeapon(c,G.floor,boost),a=R()*6.28,d=e.type==='boss'?40:14;
    let x=e.x+Math.cos(a)*d,y=e.y+Math.sin(a)*d;if(boxHits(x,y,6)){x=e.x;y=e.y;}
    G.pickups.push({kind:'weapon',id:A.wSeq++,w,key:w.key,rarity:w.rarity,x,y,q:-1,shared:true,t:Infinity,taken:false});
    if(w.rarity>=2)banner(`${w.rarity===3?'A unique':'A rare'} weapon drops: ${w.name}`,WRARITY[w.rarity].c);}
}
const useKits=()=>G.phase==='adv'||G.phase==='race';

/* co-op: a friend outside a sealed arena can hold position at its gate to be let in */
function advNearGate(ar,h){let best=null,bd=1e9;for(const g of ar.gates||[]){const d=Math.hypot(g.ox-h.x,g.oy-h.y);if(d<bd){bd=d;best=g;}}return best;}
function advJoinStep(h,dt){
  const A=G.adv;h.joinT=h.joinT||0;let near=null;
  if(A.kind==='coop')for(const ar of A.arenas||[]){if(!ar.sealed||!ar.e||ar.e.dead||roomId(h.x,h.y)===ar.room)continue;for(const g of ar.gates||[])if(Math.hypot(g.ox-h.x,g.oy-h.y)<40||Math.hypot(g.x-h.x,g.y-h.y)<34){near=g;break;}if(near)break;}
  if(!near){h.joinT=0;h.joinG=null;return;}
  h.joinG=near;h.joinT+=dt;
  if(h.joinT>=1.5){h.joinT=0;h.joinG=null;const [x,y]=[near.ix,near.iy];if(!boxHits(x,y,h.r)){h.x=h.nx=x;h.y=h.ny=y;h.invuln=Math.max(h.invuln,0.8);fx(x,y,'#9be7ff',18,1.3);sfx('blink',audFor(h));addText(x,y-16,'Joined the fight','#9be7ff',1.2);}}
}
