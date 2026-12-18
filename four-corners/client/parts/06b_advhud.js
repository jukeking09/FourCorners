/* ---------- Adventure HUD: scoreboard bar, fog-of-war minimap, name plates, objectives ---------- */
const fogCv=document.createElement('canvas'),fogCtx=fogCv.getContext('2d');let fogImg=null,fogKey='';
function advTopBar(iw){
  const g=hctx,A=G.adv,coop=A.kind==='coop',w=Math.min(820,iw-24),x=(iw-w)/2;panel(x,10,w,58);
  txt(`Floor ${G.floor}${coop?'':'/'+ADV_PVP_FLOORS}`,x+14,35,19,'#ffd166','left',700);
  txt(coop?`Score ${A.score}`:`First to ${ADV_PVP_TARGET}`,x+14,57,14,coop?'#e9edf4':'#c9d1de','left',600);
  const list=coop?G.heroes:G.heroes.slice().sort((a,b)=>b.score-a.score),cw=(w-150)/4;
  list.forEach((h,i)=>{const cx=x+144+i*cw;g.fillStyle=h.color;g.fillRect(cx,25,9,9);txt((coop?'':'#'+(i+1)+' ')+h.short,cx+14,34,15,'#e9edf4','left',700);
    let st,sc='#8d97aa';if(h.dead&&coop){st='DOWN';sc='#ff5d5d';}else if(h.dead){st='respawning';sc='#ff8a93';}else if(h.gone){st='left';}else st=coop?`${h.kills||0} kills · LV ${h.level}`:`${h.score} pts · ${h.pk||0} KO`;
    txt(st,cx,56,13,coop||h.dead?sc:(i===0?'#ffd166':'#c9d1de'),'left',600);});
}
function advMinimap(vs,iw,ih){
  const g=hctx,A=G.adv,m=Math.round(Math.min(250,ih*0.32));let x,y;
  if(vs.length>=4){x=(iw-m)/2;y=(ih-m)/2;}else if(vs.length===2){x=(iw-m)/2;y=80;}else{x=iw-m-16;y=iw>1250?16:80;}
  panel(x-6,y-6,m+12,m+12);g.imageSmoothingEnabled=false;g.drawImage(mapCv,0,0,N*4,N*4,x,y,m,m);
  /* fog of war: unexplored tiles stay dark (soft edged) */
  if(fogCv.width!==N){fogCv.width=fogCv.height=N;fogImg=fogCtx.createImageData(N,N);A.seenDirty=true;}
  if(A.seenDirty&&fogImg){A.seenDirty=false;const d=fogImg.data;for(let i=0;i<N*N;i++){d[i*4]=6;d[i*4+1]=8;d[i*4+2]=12;d[i*4+3]=A.seen[i]?0:235;}fogCtx.putImageData(fogImg,0,0);}
  g.imageSmoothingEnabled=true;g.drawImage(fogCv,x,y,m,m);
  const sc=m/(N*T),P=(px,py)=>[x+px*sc,y+py*sc],seen=(px,py)=>A.seen[Math.floor(py/T)*N+Math.floor(px/T)];
  const now=performance.now()/1000;
  for(const t of G.doorTiles)if(grid[t.t]===2){g.fillStyle='#ffd166';g.fillRect(x+(t.t%N)*T*sc,y+((t.t/N)|0)*T*sc,Math.max(2,T*sc),Math.max(2,T*sc));}
  /* champions are always marked; the boss once the gate is open or its room has been seen */
  for(const e of A.minis||[]){if(e.dead||!seen(e.hx,e.hy))continue;const [px,py]=P(e.hx,e.hy);g.fillStyle=e.col;g.beginPath();g.arc(px,py,4.5,0,Math.PI*2);g.fill();g.strokeStyle='#000';g.lineWidth=1.5;g.stroke();g.fillStyle='#fff';g.fillRect(px-1,py-1,2,2);}
  if(G.layout.stairs&&(seen(G.layout.stairs.x,G.layout.stairs.y)||A.revealed||A.bossDown)){const [px,py]=P(G.layout.stairs.x,G.layout.stairs.y);g.fillStyle=A.bossDown?'#9be7ff':'#5c6f86';for(let i=0;i<3;i++)g.fillRect(px-5+i*2,py-3+i*2,10-i*2,2);}
  for(const e of A.minis||[]){if(e.dead)continue;}
  if(A.boss&&!A.boss.dead&&(A.revealed||A.bossFound||seen(A.boss.hx,A.boss.hy))){const [px,py]=P(A.boss.hx,A.boss.hy),r=5+Math.sin(now*4);g.fillStyle='#ff4d6d';g.beginPath();g.moveTo(px,py-r-2);g.lineTo(px+r,py);g.lineTo(px,py+r+2);g.lineTo(px-r,py);g.closePath();g.fill();g.strokeStyle='#000';g.stroke();}
  for(const p of G.pickups){if(p.kind!=='weapon'||p.taken||p.pend||!seen(p.x,p.y))continue;const [px,py]=P(p.x,p.y);g.fillStyle=WRARITY[p.rarity|0].c;g.fillRect(px-2,py-2,4,4);}
  if(A.exit){const [px,py]=P(A.exit.x,A.exit.y);g.strokeStyle='#9be7ff';g.lineWidth=2;g.beginPath();g.arc(px,py,5+2*Math.sin(now*5),0,Math.PI*2);g.stroke();}
  const me=G.heroes.filter(h=>h.human&&h.local);
  for(const h of G.heroes){const [px,py]=P(h.x,h.y);
    if(h.dead){if(A.kind==='coop'&&h.downed){g.strokeStyle='#ff5d5d';g.lineWidth=2;g.beginPath();g.arc(px,py,4+3*(0.5+0.5*Math.sin(now*6)),0,Math.PI*2);g.stroke();}continue;}
    g.save();g.translate(px,py);g.rotate(h.camYaw);g.beginPath();g.moveTo(7,0);g.lineTo(-4,-4.5);g.lineTo(-4,4.5);g.closePath();g.fillStyle=h.color;g.fill();g.strokeStyle=me.includes(h)?'#fff':'#000';g.lineWidth=me.includes(h)?1.6:1;g.stroke();g.restore();}
}
/* names over the other heroes: team colour, health, and whether they're a friend or a rival */
function advPlates(h,cam,vx,vy,vw,vh){
  const g=hctx,pvp=G.adv.kind==='pvp';
  for(const o of G.heroes){if(o===h||o.gone)continue;const top=o.dead?0.5:1.45,p=proj(cam,o.x*S,top,o.y*S,vx,vy,vw,vh);if(!p||p[2]>32)continue;
    if(!los(h.x,h.y,o.x,o.y)&&p[2]>6)continue;
    const a=clamp(1.4-p[2]/32,0.35,1);g.globalAlpha=a;
    const tag=pvp?'RIVAL':'ALLY',tc=pvp?'#ff6b6b':'#80ed99';
    g.font=`800 10px ${PXF}`;const tw=g.measureText(tag).width+8;rrh(g,p[0]-tw/2,p[1]-34,tw,13,6);g.fillStyle=pvp?'rgba(90,10,20,.8)':'rgba(10,60,30,.8)';g.fill();g.fillStyle=tc;g.textAlign='center';g.fillText(tag,p[0],p[1]-24);
    txt(o.short,p[0],p[1]-8,14,o.color,'center',700);
    if(o.dead){txt(pvp?'respawning':(o.downed?'DOWN · stand close to revive':''),p[0],p[1]+8,12,'#ff8a93','center',700);if(!pvp&&o.reviveT>0)bar(p[0]-26,p[1]+12,52,5,o.reviveT/ADV_REVIVE,'#80ed99');}
    else{const f=o.hp/o.maxHpNow;bar(p[0]-22,p[1]-2,44,5,f,hpCol(f));}
    g.globalAlpha=1;}
}
function advArrowList(h){
  const out=[];
  for(const e of G.enemies)if(!e.dead&&e.active&&(e.tgtH===h||Math.abs(e.x-h.x)+Math.abs(e.y-h.y)<200))out.push(e);
  if(G.adv.kind==='coop')for(const o of G.heroes)if(o!==h&&o.dead&&o.downed)out.unshift({x:o.x,y:o.y,arrowCol:'#80ed99',dead:false});
  return out;
}
function bossBar(e,name,cx,ty,bw,col){
  txt(name,cx,ty,16,'#ff8fa3','center',700);bar(cx-bw/2,ty+6,bw,10,e.hp/e.maxHp,col);
  const phs=e.type==='boss'?3:2;for(let i=1;i<phs;i++){const fx2=cx-bw/2+bw*(e.type==='boss'?(i===1?0.66:0.33):0.5);hctx.fillStyle='rgba(255,255,255,.7)';hctx.fillRect(fx2-1,ty+4,2,14);}
  let s2='';if(e.enraged)s2='ENRAGED';else if(e.enrageT!=null&&e.enrageT<40)s2='Enrage in '+Math.ceil(e.enrageT)+' s';
  if(e.shielded>0)s2=(s2?s2+' · ':'')+'Shielded';
  if(s2)txt(s2,cx,ty+34,13,e.enraged?'#ff3b3b':'#ffb3b3','center',700);
}
function advObjective(h,cx,ty,bw,cy){
  const A=G.adv,B=A.boss,rid=roomId(h.x,h.y);
  if(B&&!B.dead&&rid===B.room){bossBar(B,FL().boss,cx,ty,bw,FL().bossCol);return;}
  const mi=(A.minis||[]).find(e=>!e.dead&&e.room===rid);if(mi){bossBar(mi,mi.name||'Champion',cx,ty,bw*0.8,'#ff5d8f');return;}
  let s,c='#e9edf4';
  if(A.over)s=A.kind==='coop'?'The party has fallen':'Match over';
  else if(A.bossDown&&A.kind==='coop'){const d=Math.hypot(A.exit.x-h.x,A.exit.y-h.y);s=A.exitCd>=0?`Reach the stairs: ${Math.ceil(A.exitCd)} s`:(d<44?'Waiting for the others on the stairs':'The boss is slain: the stairs behind its throne are open');c='#9be7ff';}
  else if(A.bossDown)s=`Next floor in ${Math.max(0,Math.ceil(A.nextT||0))} s`;
  else if(!A.bossFound&&!A.revealed){s='Explore the labyrinth: find the boss arena. The stairs lie behind it';c='#ffd166';}
  else {const ar=(A.arenas||[]).find(a=>a.kind==='boss');s=ar&&ar.sealed?'The boss arena is sealed: a fight is on inside':'The boss arena is found (red mark): defeat the boss to open the stairs';c='#ff8fa3';}
  txt(s,cx,ty,15,c,'center',600);
  const reg=REGION_NAMES[G.layout.looks[advRegionAt(h.x,h.y)]];if(reg)txt(reg[(G.floor+advRegionAt(h.x,h.y))%2],cx,ty+20,13,'#9aa6bd','center',500);
}
function advJoinHint(h,cx,cy){if(!h.joinG||h.dead)return;txt('Hold here to join the sealed fight',cx,cy-60,16,'#9be7ff','center',700);bar(cx-80,cy-52,160,7,(h.joinT||0)/1.5,'#9be7ff');}
function advDeadText(h,cx,cy){
  const A=G.adv;
  if(A.kind==='coop'){txt('Downed',cx,cy-10,30,'#ff8a93','center',700);txt(h.reviveT>0?'A friend is reviving you…':'Hold on: a friend can revive you by standing next to you',cx,cy+18,15,'#e9edf4','center',600);if(h.reviveT>0)bar(cx-90,cy+28,180,8,h.reviveT/ADV_REVIVE,'#80ed99');}
  else{const k=h.killedBy>=0?G.heroes[h.killedBy]:null;txt(k?`${k.name} knocked you out`:'Knocked out',cx,cy-10,26,k?k.color:'#ff8a93','center',700);txt('Back in '+Math.max(0,h.respawnT).toFixed(1)+' s',cx,cy+18,16,'#e9edf4','center',600);}
}
function advRenderMap(){
  const m=mctx,s=4,L=G.layout,{RF}=advRegionLooks();m.fillStyle='#05070a';m.fillRect(0,0,N*s,N*s);
  const tint=RF.map(F=>new THREE.Color(F.slab[2]).lerp(new THREE.Color(F.torch),0.18).multiplyScalar(1.25)),wallC=RF.map(F=>'#'+new THREE.Color(F.wall).multiplyScalar(1.1).getHexString());
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const rg=L.regC[Math.min(L.GW-1,(y/CELL)|0)*L.GW+Math.min(L.GW-1,(x/CELL)|0)];
    if(grid[y*N+x]!==1){m.fillStyle='#'+tint[rg].getHexString();m.fillRect(x*s,y*s,s,s);}
    else if(nearFloor(x,y)){m.fillStyle=wallC[rg];m.fillRect(x*s,y*s,s,s);}}
  for(const u of L.units){const col=u.kind==='boss'?'rgba(255,77,109,.3)':u.kind==='mini'?'rgba(255,93,143,.18)':u.kind==='camp'?'rgba(155,231,255,.2)':u.kind==='plaza'?'rgba(255,209,102,.18)':null;
    if(col){m.fillStyle=col;m.fillRect(u.bx0*s,u.by0*s,(u.bx1-u.bx0+1)*s,(u.by1-u.by0+1)*s);}
    if(u.kind==='side'){m.fillStyle='rgba(255,209,102,.12)';m.fillRect(u.bx0*s,u.by0*s,(u.bx1-u.bx0+1)*s,(u.by1-u.by0+1)*s);}}
}
