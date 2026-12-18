/* ---------- Labyrinth floors (co-op / PvP): a 12x12 grid of 9-tile cells carved as a maze.
   The boss arena (3x3 cells) sits at a random far edge with the stairs room behind it; champion arenas (2x2) are optional;
   side rooms off dead ends hold chests and weapon racks. Corridors and doors are 5 tiles wide so the camera has room. ---------- */
const LAB_GW=12;
function genLabyrinth(seed,f){
  const r=mulberry32(seed>>>0),GA=LAB_GW,NC=GA*GA,NA=GA*CELL,ri=n=>Math.floor(r()*n),T2=T;
  const cid=(x,y)=>y*GA+x,cx=c=>c%GA,cy=c=>(c/GA)|0,inb=(x,y)=>x>=0&&y>=0&&x<GA&&y<GA,mid=(GA-1)/2;
  const unitOf=new Int16Array(NC).fill(-1),units=[],voidC=new Uint8Array(NC);
  const mk=(cells,kind)=>{const id=units.length;units.push({id,cells,kind,deg:0,links:[]});for(const c of cells)unitOf[c]=id;return id;};
  const isFree=c=>unitOf[c]===-1&&!voidC[c];
  const block=(x,y,w,h)=>{const o=[];for(let j=0;j<h;j++)for(let i=0;i<w;i++){if(!inb(x+i,y+j))return null;o.push(cid(x+i,y+j));}return o;};
  /* 1. boss arena 3x3 near an edge, stairs cell behind it on the edge side */
  let bossU=null,stairsU=null,bossEntrySide=null;
  for(let t=0;t<200&&!bossU;t++){
    const side=ri(4),along=1+ri(GA-5);let bx,by,sx,sy,ex,ey;
    if(side===0){bx=1;by=along;sx=0;sy=by+1;ex=bx+3;ey=by+1;}else if(side===1){bx=GA-4;by=along;sx=GA-1;sy=by+1;ex=bx-1;ey=by+1;}
    else if(side===2){bx=along;by=1;sx=bx+1;sy=0;ex=bx+1;ey=by+3;}else{bx=along;by=GA-4;sx=bx+1;sy=GA-1;ex=bx+1;ey=by-1;}
    const cs=block(bx,by,3,3);if(!cs||!inb(sx,sy)||!inb(ex,ey))continue;
    bossU=units[mk(cs,'boss')];stairsU=units[mk([cid(sx,sy)],'stairs')];bossEntrySide=cid(ex,ey);
  }
  const far=(cells,d)=>{for(const c of cells){for(const b of bossU.cells)if(Math.max(Math.abs(cx(c)-cx(b)),Math.abs(cy(c)-cy(b)))<d)return false;}return true;};
  const touchesBig=(cells)=>{for(const c of cells)for(const [dx,dy] of DIRS8){const nx=cx(c)+dx,ny=cy(c)+dy;if(!inb(nx,ny))continue;const u=unitOf[cid(nx,ny)];if(u>=0&&!cells.includes(cid(nx,ny))&&units[u].cells.length>1)return true;}return false;};
  /* keep the boss entrance cell free for a corridor */
  const reserved=new Set([bossEntrySide]);
  /* 2. champion arenas (2x2), spread out and away from the boss */
  const minisU=[],nMini=f===1?2:3;
  for(let t=0;t<600&&minisU.length<nMini;t++){const x=ri(GA-1),y=ri(GA-1),cs=block(x,y,2,2);if(!cs||!cs.every(isFree)||cs.some(c=>reserved.has(c))||!far(cs,3)||touchesBig(cs))continue;
    let ok=true;for(const m of minisU){const [mx,my]=[cx(m.cells[0]),cy(m.cells[0])];if(Math.hypot(mx-x,my-y)<4.5)ok=false;}if(!ok)continue;minisU.push(units[mk(cs,'mini')]);}
  /* 3. a few halls and long rooms for the monster packs */
  let halls=0;for(let t=0;t<400&&halls<2;t++){const x=ri(GA-1),y=ri(GA-1),cs=block(x,y,2,2);if(cs&&cs.every(isFree)&&!cs.some(c=>reserved.has(c))&&!touchesBig(cs)){mk(cs,'hall');halls++;}}
  let longs=0;for(let t=0;t<400&&longs<6;t++){const hz=r()<0.5,cs=block(ri(GA),ri(GA),hz?2:1,hz?1:2);if(cs&&cs.every(isFree)&&!cs.some(c=>reserved.has(c))){mk(cs,'long');longs++;}}
  /* 4. a few solid gaps (kept connected) */
  const connected=()=>{let start=-1,tot=0;for(let c=0;c<NC;c++)if(!voidC[c]){tot++;if(start<0)start=c;}
    const seen=new Uint8Array(NC),q=[start];seen[start]=1;let n=1;
    while(q.length){const c=q.pop();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx(c)+dx,ny=cy(c)+dy;if(!inb(nx,ny))continue;const k=cid(nx,ny);if(voidC[k]||seen[k])continue;seen[k]=1;n++;q.push(k);}}
    return n===tot;};
  let voids=0;for(let t=0;t<300&&voids<7;t++){const c=ri(NC);if(!isFree(c)||reserved.has(c))continue;voidC[c]=1;if(!connected())voidC[c]=0;else voids++;}
  for(let c=0;c<NC;c++)if(isFree(c))mk([c],r()<0.68?'corr':'room');
  /* candidate links between neighbouring units */
  const pairs=new Map();
  for(let c=0;c<NC;c++){if(voidC[c])continue;for(const [dx,dy] of [[1,0],[0,1]]){const nx=cx(c)+dx,ny=cy(c)+dy;if(!inb(nx,ny))continue;const d=cid(nx,ny);if(voidC[d])continue;const a=unitOf[c],b=unitOf[d];if(a===b)continue;
    const k=Math.min(a,b)+'_'+Math.max(a,b);if(!pairs.has(k))pairs.set(k,{a:Math.min(a,b),b:Math.max(a,b),list:[]});pairs.get(k).list.push([c,d]);}}
  const nb=new Map();for(const p of pairs.values()){(nb.get(p.a)||nb.set(p.a,[]).get(p.a)).push(p);(nb.get(p.b)||nb.set(p.b,[]).get(p.b)).push(p);}
  const special=u=>u===bossU||u===stairsU;
  /* 5. the maze: a randomised depth-first walk over the units (long winding corridors), then a few loops */
  const edgesU=[],vis=new Uint8Array(units.length),link=p=>{edgesU.push(p);units[p.a].deg++;units[p.b].deg++;units[p.a].links.push(p.b);units[p.b].links.push(p.a);};
  const start=units[unitOf[bossEntrySide]]&&!special(units[unitOf[bossEntrySide]])?units[unitOf[bossEntrySide]]:(units.find(u=>u.kind==='corr'&&!special(u))||units.find(u=>!special(u)));
  const stack=[start.id];vis[start.id]=1;
  while(stack.length){const u=stack[stack.length-1],opts=shuffle((nb.get(u)||[]).filter(p=>{const o=p.a===u?p.b:p.a;return !vis[o]&&!special(units[o])&&!(units[o].kind==='mini'&&units[o].deg>=2);}),r);
    if(!opts.length){stack.pop();continue;}
    /* mild bias: corridors keep going straight more often, so the maze has long runs */
    const p=opts[0],o=p.a===u?p.b:p.a;link(p);vis[o]=1;stack.push(o);}
  /* islands (cut off behind a champion pit or the arena): join them to the explored part, or fill them in */
  for(let changed=true;changed;){changed=false;for(const u of units){if(vis[u.id]||special(u))continue;const p=(nb.get(u.id)||[]).find(p=>{const o=p.a===u.id?p.b:p.a;return vis[o]&&!special(units[o]);});if(p){link(p);vis[u.id]=1;changed=true;}}}
  for(const u of units)if(!vis[u.id]&&!special(u)){u.kind='void';for(const c of u.cells)voidC[c]=1;}
  const has=p=>edgesU.includes(p);
  for(const p of shuffle([...pairs.values()],r)){if(has(p)||special(units[p.a])||special(units[p.b]))continue;const ua=units[p.a],ub=units[p.b];
    if((ua.kind==='mini'&&ua.deg>=2)||(ub.kind==='mini'&&ub.deg>=2))continue;
    const pr=ua.kind==='corr'&&ub.kind==='corr'?0.14:0.1;if(r()<pr)link(p);}
  /* boss entrance (one door, facing inwards) and the stairs behind it */
  let entryU=unitOf[bossEntrySide];if(!vis[entryU]){const alt=(nb.get(bossU.id)||[]).find(p=>{const o=p.a===bossU.id?p.b:p.a;return vis[o]&&!special(units[o]);});if(alt){entryU=alt.a===bossU.id?alt.b:alt.a;bossEntrySide=alt.list[0][alt.a===bossU.id?1:0];}}
  const bossPair=(nb.get(bossU.id)||[]).find(p=>(p.a===entryU||p.b===entryU)),stairsPair=(nb.get(bossU.id)||[]).find(p=>p.a===stairsU.id||p.b===stairsU.id);
  /* force the link through the middle cell of the boss side */
  if(bossPair){const pick=bossPair.list.find(([c,d])=>c===bossEntrySide||d===bossEntrySide)||bossPair.list[0];bossPair.list=[pick];link(bossPair);}
  if(stairsPair){stairsPair.list=[stairsPair.list[Math.floor(stairsPair.list.length/2)]];link(stairsPair);}
  /* 6. carve */
  const g=new Uint8Array(NA*NA).fill(1),carve=(x,y)=>{if(x>0&&y>0&&x<NA-1&&y<NA-1)g[y*NA+x]=0;},rect=(x0,y0,x1,y1)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)carve(x,y);};
  for(const u of units){if(u.kind==='corr'||u.kind==='void')continue;
    for(const c of u.cells){const X=cx(c)*CELL,Y=cy(c)*CELL;rect(X+1,Y+1,X+7,Y+7);
      const R2=cx(c)+1<GA&&unitOf[c+1]===u.id,D2=cy(c)+1<GA&&unitOf[c+GA]===u.id;
      if(R2)rect(X+8,Y+1,X+9,Y+7);if(D2)rect(X+1,Y+8,X+7,Y+9);if(R2&&D2&&unitOf[c+GA+1]===u.id)rect(X+8,Y+8,X+9,Y+9);}}
  const edges=[],sideOf=new Map();
  for(const p of edgesU){const [a,b]=p.list.length>1?p.list[ri(p.list.length)]:p.list[0],ax=cx(a),ay=cy(a),bx=cx(b),by=cy(b),tiles=[];let orient;
    if(ay===by){const lx=Math.min(ax,bx);orient='h';for(let yy=2;yy<=6;yy++)tiles.push([lx*CELL+8,ay*CELL+yy],[lx*CELL+9,ay*CELL+yy]);}
    else{const ly=Math.min(ay,by);orient='v';for(let xx=2;xx<=6;xx++)tiles.push([ax*CELL+xx,ly*CELL+8],[ax*CELL+xx,ly*CELL+9]);}
    for(const [x,y] of tiles)carve(x,y);
    const gate=p===bossPair,stairs=p===stairsPair,mini=units[p.a].kind==='mini'||units[p.b].kind==='mini';
    edges.push({a:p.a,b:p.b,ca:a,cb:b,tiles,orient,gate,stairs,mini});
    const addSide=(c,o)=>{if(!sideOf.has(c))sideOf.set(c,{});const s=sideOf.get(c),dx=cx(o)-cx(c),dy=cy(o)-cy(c);if(dx>0)s.R=1;else if(dx<0)s.L=1;else if(dy>0)s.D=1;else s.U=1;};addSide(a,b);addSide(b,a);}
  for(const u of units){if(u.kind!=='corr')continue;const c=u.cells[0],X=cx(c)*CELL,Y=cy(c)*CELL,s=sideOf.get(c)||{};
    rect(X+2,Y+2,X+6,Y+6);if(s.R)rect(X+6,Y+2,X+7,Y+6);if(s.L)rect(X+1,Y+2,X+2,Y+6);if(s.D)rect(X+2,Y+6,X+6,Y+7);if(s.U)rect(X+2,Y+1,X+6,Y+2);u.wide=true;}
  /* 7. regions: four biomes */
  const looks=[(f-1)%7,(f+1)%7,(f+3)%7,(f+5)%7];
  const q1=GA*0.25,q3=GA*0.75,seeds=[[q1,q1],[q3,q1],[q3,q3],[q1,q3]].map(([x,y])=>[x+(r()-0.5)*2.6,y+(r()-0.5)*2.6]),rot=ri(4);
  const regC=new Uint8Array(NC);
  for(let c=0;c<NC;c++){let b=0,bd=1e9;seeds.forEach(([sx,sy],i)=>{const d=Math.hypot(cx(c)+0.5-sx,cy(c)+0.5-sy)+(r()-0.5)*0.9;if(d<bd){bd=d;b=i;}});regC[c]=(b+rot)%4;}
  for(const u of units){const rg=regC[u.cells[0]];for(const c of u.cells)regC[c]=rg;u.region=rg;}
  /* 8. roles */
  for(const u of units){let x0=1e9,y0=1e9,x1=-1,y1=-1;for(const c of u.cells){x0=Math.min(x0,cx(c));y0=Math.min(y0,cy(c));x1=Math.max(x1,cx(c));y1=Math.max(y1,cy(c));}
    u.gx0=x0;u.gy0=y0;u.gx1=x1;u.gy1=y1;u.bx0=x0*CELL+1;u.by0=y0*CELL+1;u.bx1=x1*CELL+7;u.by1=y1*CELL+7;u.x=(u.bx0+u.bx1+1)/2*T2;u.y=(u.by0+u.by1+1)/2*T2;}
  const cdist=(a,b)=>Math.hypot((a.gx0+a.gx1)/2-(b.gx0+b.gx1)/2,(a.gy0+a.gy1)/2-(b.gy0+b.gy1)/2);
  const singles=units.filter(u=>u.kind==='room');
  /* spawn camps: four single rooms, spread, far from the boss */
  const camps=[];for(let k=0;k<4;k++){let best=null,bs=-1;for(const u of singles){if(camps.includes(u))continue;let m=cdist(u,bossU)*0.8;for(const c of camps)m=Math.min(m,cdist(u,c));m+=r()*1.5;if(cdist(u,bossU)<4)m-=6;if(m>bs){bs=m;best=u;}}if(best)camps.push(best);}
  for(const u of camps)u.kind='camp';
  while(camps.length<4){const u=units.find(u=>u.kind==='corr'&&!camps.includes(u)&&cdist(u,bossU)>=4)||units.find(u=>u.kind==='corr'&&!camps.includes(u));if(!u)break;u.kind='camp';u.wasCorr=true;camps.push(u);}
  /* side rooms: dead ends become optional loot rooms */
  const sides=shuffle(units.filter(u=>(u.kind==='room'||u.kind==='corr')&&u.deg===1&&cdist(u,bossU)>1.5),r).slice(0,6);
  for(const u of sides){u.kind='side';if(u.cells.length===1&&!g[(u.by0+3)*NA+u.bx0+3]){/* corridors become full rooms */const c=u.cells[0],X=cx(c)*CELL,Y=cy(c)*CELL;rect(X+1,Y+1,X+7,Y+7);}}
  const plaza=units.filter(u=>u.kind==='hall').sort((a,b)=>Math.hypot((a.gx0+a.gx1)/2-mid,(a.gy0+a.gy1)/2-mid)-Math.hypot((b.gx0+b.gx1)/2-mid,(b.gy0+b.gy1)/2-mid))[0];
  if(plaza)plaza.kind='plaza';
  const treasures=shuffle(units.filter(u=>u.kind==='long'),r).slice(0,2);for(const u of treasures)u.kind='treasure';
  for(const u of units)if(['room','long','hall'].includes(u.kind))u.kind='combat';
  for(const u of units){const lt=LOOK_THEMES[looks[u.region]];u.theme=u.kind==='camp'?'sanctum':u.kind==='boss'?'throne':u.kind==='mini'?'pit':u.kind==='plaza'?'shrine':u.kind==='stairs'?'shrine':u.kind==='side'?(r()<0.5?'storeroom':'armory'):lt[ri(lt.length)];u.shape='hall';}
  /* 9. a little cover: pillars in the arenas and big halls, nothing that blocks a door */
  const open=(x,y)=>x>=0&&y>=0&&x<NA&&y<NA&&!g[y*NA+x];
  const doorNear=new Uint8Array(NA*NA);for(const e of edges)for(const [x,y] of e.tiles)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<NA&&Y<NA)doorNear[Y*NA+X]=1;}
  const pill=(x,y,s)=>{for(let j=0;j<s;j++)for(let i=0;i<s;i++)if(open(x+i,y+j)&&!doorNear[(y+j)*NA+x+i])g[(y+j)*NA+x+i]=1;};
  {const X=bossU.bx0,Y=bossU.by0;for(const [a,b] of [[5,5],[18,5],[5,18],[18,18]])pill(X+a,Y+b,2);}
  for(const u of minisU){const X=u.bx0,Y=u.by0;pill(X+4,Y+4,1);pill(X+11,Y+11,1);pill(X+11,Y+4,1);pill(X+4,Y+11,1);}
  for(const u of units)if((u.kind==='combat'||u.kind==='plaza')&&u.cells.length===4){const X=u.bx0,Y=u.by0;if(u.kind==='plaza')for(const [a,b] of [[5,5],[10,5],[5,10],[10,10]])pill(X+a,Y+b,1);else if(r()<0.6)for(const [a,b] of [[4,4],[11,4],[4,11],[11,11]])pill(X+a,Y+b,1);}
  /* 10. spawns */
  const freeAround=(tx,ty)=>{for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!open(tx+dx,ty+dy))return false;return true;};
  const randIn=u=>{for(let t=0;t<80;t++){const c=u.cells[ri(u.cells.length)],tx=cx(c)*CELL+2+ri(5),ty=cy(c)*CELL+2+ri(5);if(freeAround(tx,ty)&&!doorNear[ty*NA+tx])return {x:(tx+0.2+r()*0.6)*T2,y:(ty+0.2+r()*0.6)*T2};}
    for(let t=0;t<80;t++){const c=u.cells[ri(u.cells.length)],tx=cx(c)*CELL+1+ri(7),ty=cy(c)*CELL+1+ri(7);if(open(tx,ty))return {x:(tx+0.5)*T2,y:(ty+0.5)*T2};}return {x:u.x,y:u.y};};
  const nUnl=Math.min(ENEMY_UNLOCK.length,4+f),unlocked=ENEMY_UNLOCK.slice(0,nUnl);
  /* packs: a theme-flavoured mix, always at least one ranged and one melee, led by an elite from floor 2 */
  const squad=(u,budget)=>{const pal=(THEME_FOES[u.theme]||[]).filter(t=>unlocked.includes(t)),out=[];let ranged=0,left=budget,guards=0,summ=0;
    while(left>0.45){let t;if(pal.length&&r()<0.6)t=pal[ri(pal.length)];else t=ranged<1||r()<0.35?(unlocked.includes('archer')&&r()<0.4?'archer':'shooter'):'grunt';
      if(t==='guard'&&guards>=1)t='grunt';if(t==='summoner'&&summ>=1)t='shooter';if(t==='guard')guards++;if(t==='summoner')summ++;
      if(['shooter','archer','caster','summoner'].includes(t))ranged++;out.push(t);left-=FOE_COST[t]||1;}return out;};
  const enemies=[],chests=[],fountains=[],minisOut=[],racks=[];const ff=Math.min(f,4);
  const pack=(u,budget,elite)=>{const home=randIn(u);for(const t of squad(u,budget)){const p=randIn(u);/* packs huddle: pull each member towards the pack centre */enemies.push({type:t,x:(p.x+home.x*2)/3,y:(p.y+home.y*2)/3});}if(elite)enemies.push({type:'elite',...randIn(u)});};
  for(const u of units){
    if(u.kind==='combat'){const n=u.cells.length;if(r()<0.12)fountains.push({x:u.x,y:u.y});if(n===1&&r()<0.62)continue;pack(u,(1.3+0.45*ff)*Math.pow(n,0.6),f>=2&&n>=2&&r()<0.7);if(n>=4&&r()<0.35)pack(u,1.3+0.3*ff,false);}
    else if(u.kind==='treasure'){pack(u,1.5+0.5*ff,true);chests.push({x:u.x,y:u.y,tier:1,rot:ri(4)*Math.PI/2});}
    else if(u.kind==='side'){if(r()<0.55)pack(u,0.9+0.35*ff,f>=3&&r()<0.4);if(r()<0.6)chests.push({x:u.x,y:u.y,tier:r()<0.3?1:0,rot:ri(4)*Math.PI/2});
      const a=r()*6.28;racks.push({x:u.x+Math.cos(a)*30,y:u.y+Math.sin(a)*30,rot:ri(4)*Math.PI/2,seed:(r()*1e9)>>>0,rar:r()});}
    else if(u.kind==='corr'){if(r()<0.04){const n=1+ri(2),c0=u.cells[0];for(let i=0;i<n;i++)enemies.push({type:unlocked.includes('leaper')&&r()<0.4?'leaper':'grunt',x:(cx(c0)*CELL+4.5)*T2+(r()-0.5)*30,y:(cy(c0)*CELL+4.5)*T2+(r()-0.5)*30});}}
    else if(u.kind==='mini'){const i=minisOut.length,type=MINI_TYPES[(f-1+i+ri(2))%MINI_TYPES.length];minisOut.push({type,x:u.x,y:u.y,room:u.id});}
    else if(u.kind==='camp'||u.kind==='plaza')fountains.push({x:u.x,y:u.y,camp:u.kind==='camp'});}
  /* 11. props, torches and braziers */
  const props=[],torches=[],stands=[];
  for(const u of units){if(u.kind==='corr'||u.kind==='boss'||u.kind==='stairs'||u.kind==='void')continue;const kinds=THEME_PROPS[u.theme]||['crate','barrel','skull','deco'],cand=[];
    for(let ty=u.by0;ty<=u.by1;ty++)for(let tx=u.bx0;tx<=u.bx1;tx++){if(!open(tx,ty)||doorNear[ty*NA+tx])continue;if(Math.abs(tx+0.5-u.x/T2)<2.5&&Math.abs(ty+0.5-u.y/T2)<2.5)continue;
      let wx=0,wy=0;if(!open(tx-1,ty))wx--;if(!open(tx+1,ty))wx++;if(!open(tx,ty-1))wy--;if(!open(tx,ty+1))wy++;if(wx||wy)cand.push([tx+0.5+wx*0.3,ty+0.5+wy*0.3]);}
    shuffle(cand,r);const n=Math.min(cand.length,Math.round((1+ri(2)+(u.kind==='side'?2:0))*Math.sqrt(u.cells.length)));
    for(let i=0;i<n;i++)props.push({x:cand[i][0]*T2,y:cand[i][1]*T2,kind:kinds[ri(kinds.length)],rot:r()*6.28,theme:u.theme,region:u.region});}
  for(const u of units){if(u.kind==='void')continue;
    for(const c of u.cells){const X=cx(c)*CELL,Y=cy(c)*CELL,cand=u.kind==='corr'?[[4,2,0,1],[4,6,0,-1],[2,4,1,0],[6,4,-1,0]]:[[2,1,0,1],[6,7,0,-1],[1,6,1,0],[7,2,-1,0]];let n=0;
      for(const [lx,ly,dx,dy] of cand){if(n>=(u.kind==='corr'?1:2))break;const tx=X+lx,ty=Y+ly;if(!open(tx,ty)||open(tx-dx,ty-dy)||doorNear[ty*NA+tx])continue;
        torches.push({x:(tx+0.5-dx*0.48)*T2,y:(ty+0.5-dy*0.48)*T2,dx,dy,region:u.region});n++;}}}
  for(const u of units){const cxp=u.x/T2,cyp=u.y/T2;
    if(u.kind==='boss')for(const [a,b] of [[-4,-8],[4,-8],[-4,8],[4,8],[-8,-4],[8,-4],[-8,4],[8,4]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region,big:true});
    else if(u.kind==='plaza')for(const [a,b] of [[-3,-3],[3,-3],[-3,3],[3,3]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region,big:true});
    else if(u.kind==='camp')for(const [a,b] of [[-2.2,-2.2],[2.2,2.2]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region});
    else if(u.kind==='mini')for(const [a,b] of [[-5.5,-5.5],[5.5,-5.5],[-5.5,5.5],[5.5,5.5]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region});
    else if(u.kind==='stairs')for(const [a,b] of [[-2.5,-2.5],[2.5,2.5]])stands.push({x:(cxp+a)*T2,y:(cyp+b)*T2,region:u.region,big:true});}
  for(const s of stands){const tx=Math.floor(s.x/T2),ty=Math.floor(s.y/T2);if(open(tx,ty)&&!doorNear[ty*NA+tx]){s.ok=true;}}
  const cellmap=new Int16Array(NC);for(let c=0;c<NC;c++)cellmap[c]=voidC[c]?-1:unitOf[c];
  /* arenas: the boss (gate + stairs door) and every champion pit seal their doors while a fight is on */
  const arenas=[{room:bossU.id,kind:'boss',doors:[]},...minisU.map(u=>({room:u.id,kind:'mini',doors:[]}))],stairsDoor=[];
  for(const e of edges){for(const ar of arenas)if((e.a===ar.room||e.b===ar.room)&&!e.stairs){for(const [x,y] of e.tiles)ar.doors.push(y*NA+x);
      /* a gate: its centre, a spot just inside and one just outside (co-op friends can join a sealed fight from there) */
      let gx=0,gy=0;for(const [x,y] of e.tiles){gx+=x+0.5;gy+=y+0.5;}gx=gx/e.tiles.length*T2;gy=gy/e.tiles.length*T2;const u=units[ar.room],dx=e.orient==='h'?Math.sign(u.x-gx):0,dy=e.orient==='v'?Math.sign(u.y-gy):0;
      (ar.gates=ar.gates||[]).push({x:gx,y:gy,ix:gx+dx*45,iy:gy+dy*45,ox:gx-dx*45,oy:gy-dy*45});}
    if(e.stairs)for(const [x,y] of e.tiles)stairsDoor.push(y*NA+x);}
  let bossDoor=null;{const ge=edges.find(e=>e.gate);if(ge){let x=0,y=0;for(const [tx,ty] of ge.tiles){x+=tx+0.5;y+=ty+0.5;}x=x/ge.tiles.length*T2;y=y/ge.tiles.length*T2;const dx=x-bossU.x,dy=y-bossU.y,l=Math.hypot(dx,dy)||1;bossDoor={x,y,ox:x+dx/l*50,oy:y+dy/l*50};}}
  return {adv:true,lab:true,bossDoor,g,N:NA,GW:GA,cellmap,units,edges,enemies,minis:minisOut,boss:{x:bossU.x,y:bossU.y,room:bossU.id},stairs:{x:stairsU.x,y:stairsU.y,room:stairsU.id},stairsDoor,
    chests,fountains,props,torches,stands:stands.filter(s=>s.ok),camps:camps.map(u=>u.id),regC,looks,seed,racks,arenas};
}
