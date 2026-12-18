/* ---------- HUD ---------- */
const PXF='Inter, system-ui, sans-serif',DISP='"Cormorant Garamond", "Cormorant", Georgia, "Times New Roman", serif';
function rrh(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();}
/* panels: dark lacquered glass with a thin gilt double rule */
function panel(x,y,w,h){const g=hctx;rrh(g,x,y,w,h,6);const gr=g.createLinearGradient(x,y,x,y+h);gr.addColorStop(0,'rgba(14,16,24,.86)');gr.addColorStop(1,'rgba(6,7,12,.9)');g.fillStyle=gr;g.fill();g.strokeStyle='rgba(214,178,110,.55)';g.lineWidth=1;g.stroke();rrh(g,x+3,y+3,w-6,h-6,4);g.strokeStyle='rgba(214,178,110,.16)';g.stroke();}
function bar(x,y,w,h,f,col){const g=hctx;g.fillStyle='rgba(0,0,0,.65)';g.fillRect(x,y,w,h);const fw=Math.max(0,w*clamp(f,0,1));g.fillStyle=col;g.fillRect(x,y,fw,h);if(h>=6&&fw>0){g.fillStyle='rgba(255,255,255,.22)';g.fillRect(x,y,fw,Math.max(1,h*0.3));}g.strokeStyle='rgba(214,178,110,.35)';g.lineWidth=1;g.strokeRect(x-0.5,y-0.5,w+1,h+1);}
const hpCol=f=>f>0.5?'#80ed99':(f>0.25?'#ffd166':'#ff5d5d');
function txt(s,x,y,size,col,align,weight){const g=hctx;g.font=size>=20?`${Math.max(600,weight||600)} ${Math.round(size*1.12)}px ${DISP}`:`${weight||600} ${size}px ${PXF}`;g.textAlign=align||'left';g.lineWidth=Math.max(2.5,size/5);g.strokeStyle='rgba(0,0,0,.85)';g.lineJoin='round';g.strokeText(s,x,y);g.fillStyle=col;g.fillText(s,x,y);}
function proj(cam,x,y,z,vx,vy,vw,vh){_v.set(x,y,z).applyMatrix4(cam.matrixWorldInverse);if(_v.z>-0.2)return null;const d=-_v.z;_v.set(x,y,z).project(cam);if(Math.abs(_v.x)>1.05||Math.abs(_v.y)>1.05)return null;return [vx+(_v.x+1)/2*vw,vy+(1-_v.y)/2*vh,d];}
function mmSize(ih){return Math.round(Math.min(210,ih*0.26));}
let views4=false;
function drawHUD(vs){
  const U=uiScale(),iw=innerWidth/U,ih=innerHeight/U,g=hctx;g.setTransform(hdpr*U,0,0,hdpr*U,0,0);g.clearRect(0,0,iw,ih);
  if(!vs.length||vs[0].orbit)return;
  views4=vs.length>=4;
  const cineAny=vs.some(v=>cineAmount(v)>0.02)||G.intro;
  for(const v of vs)viewHUD(v,v.r[0]*iw,v.r[1]*ih,v.r[2]*iw,v.r[3]*ih);
  g.fillStyle='#05070a';for(const v of vs){if(v.r[0]>0)g.fillRect(v.r[0]*iw-2,v.r[1]*ih,4,v.r[3]*ih);if(v.r[1]>0)g.fillRect(v.r[0]*iw,v.r[1]*ih-2,v.r[2]*iw,4);}
  if(G.phase==='outro'){titleCard(iw,ih,'Champion',G.outro.h.name,`The ${CLASSES[G.outro.h.cls].name.toLowerCase()} is the last one standing`,G.outro.h.color,Math.min(1,G.outro.t/0.6));return;}
  if(!(G.intro&&G.intro.t<G.intro.dur-0.4)){if(G.mapKind==='adv'&&G.adv){advTopBar(iw);advMinimap(vs,iw,ih);}else{topBar(iw);minimap(vs,iw,ih);}}
  if(G.intro&&G.intro.kind==='adv'&&G.adv){const a=Math.min(1,G.intro.t/0.4,(G.intro.dur-G.intro.t)/0.4);titleCard(iw,ih,`${G.adv.kind==='pvp'?'PvP':'Co-op'} · Floor ${G.floor}${G.adv.kind==='pvp'?' of '+ADV_PVP_FLOORS:''}`,FL().name,G.adv.kind==='pvp'?`First to ${ADV_PVP_TARGET} points · rivals, monsters and bosses all score`:'Find your friends · Slay the champions · Then the boss','#ffd166',a);}
  if(G.intro&&G.intro.kind==='floor'){const F=FL(),a=Math.min(1,G.intro.t/0.4,(G.intro.dur-G.intro.t)/0.4);titleCard(iw,ih,`Floor ${G.floor} of ${G.floors}`,F.name,'Clear the rooms · Find 2 keys · Slay the boss','#ffd166',a);}
  if(G.intro&&G.intro.kind==='duel'&&G.duel){const D=G.duel,B=G.bracket,a=Math.min(1,G.intro.t/0.4,(G.intro.dur-G.intro.t)/0.4),sd=h=>B?'#'+(B.seeds.indexOf(h)+1):'';
    titleCard(iw,ih,D.m.label,`${D.a.name}  vs  ${D.b.name}`,`${CLASSES[D.a.cls].name} ${sd(D.a)} · ${CLASSES[D.b.cls].name} ${sd(D.b)}`,'#ffd166',a);}
  if(G.banner&&!cineAny){const b=G.banner,a=b.t>2.2?1-(b.t-2.2)/0.6:1;g.globalAlpha=Math.max(0,a);txt(b.s,iw/2,vs.length>=4?ih/2-mmSize(ih)/2-22:(vs.length===2?(G.mapKind==='arena'?104+Math.round(mmSize(ih)*0.7):80+mmSize(ih))+36:(G.mapKind==='arena'?112:(G.mapKind==='adv'?146:100))),22,b.c,'center',700);g.globalAlpha=1;}
  if(G.countdown>0&&!G.intro&&(G.phase==='race'||G.phase==='duel'||G.phase==='adv'))controlsHint(iw,ih);
  if(canFF()&&!TOUCH&&(G.phase==='race'||G.phase==='duel'||G.phase==='adv'))txt(keys.has('Tab')?'Fast-forward ×4':'Hold Tab to fast-forward',vs.length>=4?iw/2:iw-14,ih-14,15,'#ffd166',vs.length>=4?'center':'right',600);
}
function titleCard(iw,ih,small,big,line,col,a){
  if(a<=0)return;const g=hctx;g.globalAlpha=clamp(a,0,1);const y=ih*0.22+40;
  txt(small,iw/2,y-44,20,'#e9edf4','center',600);txt(big,iw/2,y+10,Math.round(Math.min(64,iw/14)),col,'center',700);if(line)txt(line,iw/2,y+48,18,'#c9d1de','center',500);
  g.globalAlpha=1;
}
function viewHUD(v,vx,vy,vw,vh){
  const h=v.h,cam=v.cam,g=hctx,inArena=G.mapKind==='arena',adv=G.mapKind==='adv'&&!!G.adv,cine=cineAmount(v),cx=vx+vw/2,cy=vy+vh/2;
  const vg=g.createRadialGradient(cx,cy,Math.min(vw,vh)*0.35,cx,cy,Math.max(vw,vh)*0.75);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,`rgba(0,0,0,${SET.fx&&composer&&G.heroes.filter(o=>o.human&&o.local).length<2?0.18:0.4})`);g.fillStyle=vg;g.fillRect(vx,vy,vw,vh);
  if(h.local&&h.flash>0){g.fillStyle=`rgba(255,40,60,${h.flash*1.6})`;g.fillRect(vx,vy,vw,vh);}
  if(h.local&&!h.dead&&!h.finished&&(G.phase==='race'||G.phase==='duel'||G.phase==='adv')&&h.hp<h.maxHpNow*0.3){const a=0.22+0.14*Math.sin(performance.now()/170),lg=g.createRadialGradient(cx,cy,Math.min(vw,vh)*0.3,cx,cy,Math.max(vw,vh)*0.7);lg.addColorStop(0,'rgba(120,0,16,0)');lg.addColorStop(1,`rgba(150,0,20,${a})`);g.fillStyle=lg;g.fillRect(vx,vy,vw,vh);}
  const others=inArena&&G.duel?[G.duel.a,G.duel.b]:G.heroes;
  if(cine<0.5){
    if(adv)advPlates(h,cam,vx,vy,vw,vh);
    else for(const o of others){if(o===h||o.dead||(!inArena&&o.q!==h.q))continue;const p=proj(cam,o.x*S,1.4,o.y*S,vx,vy,vw,vh);if(!p||p[2]>(inArena?34:18))continue;txt(o.short,p[0],p[1]-7,14,o.color,'center',700);const f=o.hp/o.maxHpNow;bar(p[0]-18,p[1]-2,36,4,f,hpCol(f));}
    if(!inArena)for(const e of G.enemies){if(e.dead||(!adv&&e.q!==h.q)||!e.active||e.type==='boss'||!(e.type==='elite'||e.mini))continue;const top=0.72*(e.scale||(e.type==='elite'?1.45:1))+0.3,p=proj(cam,e.x*S,top,e.y*S,vx,vy,vw,vh);if(!p||p[2]>16)continue;
      if(e.mini){const bw2=Math.max(60,Math.min(150,700/p[2]));txt(e.name||'Champion',p[0],p[1]-8,13,e.tint&&typeof e.tint==='string'?e.tint:'#ff8fa3','center',700);bar(p[0]-bw2/2,p[1]-2,bw2,6,e.hp/e.maxHp,'#ff5d8f');}
      else bar(p[0]-16,p[1],32,4,e.hp/e.maxHp,'#c77dff');}
    for(const t of G.texts){if(!inArena&&!adv&&!sameSide(h,t.x,t.y))continue;const p=proj(cam,t.x*S,1.1+t.t*0.6,t.y*S,vx,vy,vw,vh);if(!p||p[2]>14)continue;g.globalAlpha=Math.max(0,1-t.t/t.life);txt(t.s,p[0],p[1],15,t.c,'center',700);g.globalAlpha=1;}
    for(const n of G.nums){if(!inArena&&!adv&&n.q!==h.q)continue;const p=proj(cam,n.x*S,0.9+n.t*1.4,n.y*S,vx,vy,vw,vh);if(!p||p[2]>14)continue;g.globalAlpha=Math.max(0,1-n.t/0.75);const sz=Math.round((n.big?20:14)*(n.t<0.1?1+(0.1-n.t)*4:1));txt(String(n.v),p[0],p[1],sz,n.c,'center',700);g.globalAlpha=1;}
    if(h.human&&h.local&&!h.dead&&gameActive()&&!G.intro)offscreen(h,cam,vx,vy,vw,vh,inArena);
    if(h.human&&h.local&&!h.dead&&(G.phase==='race'||G.phase==='duel'||G.phase==='adv')){const tgs=heroTargets(h),t=(CLASSES[h.cls].atk==='melee'||TOUCH)?assistTarget(h,tgs,CLASSES[h.cls].atk==='melee'?null:0.1):null;
      if(t){const p=proj(cam,t.x*S,0.5,t.y*S,vx,vy,vw,vh);if(p){const r=Math.max(10,220/p[2]);g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=2;for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){g.beginPath();g.moveTo(p[0]+sx*r,p[1]+sy*r*0.6);g.lineTo(p[0]+sx*r*0.6,p[1]+sy*r*0.6);g.lineTo(p[0]+sx*r,p[1]+sy*r*0.25);g.stroke();}}}
      else{const p=proj(cam,(h.x+Math.cos(h.heading)*90)*S,0.5,(h.y+Math.sin(h.heading)*90)*S,vx,vy,vw,vh);if(p){g.strokeStyle='rgba(255,255,255,.45)';g.lineWidth=2;g.beginPath();g.arc(p[0],p[1],5,0,Math.PI*2);g.stroke();}}}
  }
  if(cine>0.01){const bh=vh*0.1*cine;g.fillStyle='#000';g.fillRect(vx,vy,vw,bh);g.fillRect(vx,vy+vh-bh,vw,bh);
    if((h.cine&&h.cine.kind==='boss')||h.netCine){const a=h.cine?Math.min(1,h.cine.t/0.4,(h.cine.dur-h.cine.t)/0.4):1;g.globalAlpha=clamp(a,0,1);
      txt('Floor boss',vx+28,vy+vh-bh-56,16,'#e9edf4','left',600);txt(FL().boss,vx+28,vy+vh-bh-22,Math.round(Math.min(40,vw/18)),FL().bossCol,'left',700);g.globalAlpha=1;}
    if(cine>0.5)return;
  }
  const ty=vy+(v.r[1]===0?(vw>900?96:118):18),bw=Math.min(420,vw*0.6);
  if(adv)advObjective(h,cx,ty,bw,cy);
  else if(!inArena&&h.local&&h.boss&&!h.boss.dead&&!h.finished&&roomId(h.x,h.y)===h.boss.room){txt(FL().boss,cx,ty,16,'#ff8fa3','center',700);bar(cx-bw/2,ty+6,bw,10,h.boss.hp/h.boss.maxHp,FL().bossCol);}
  else if(!inArena&&G.phase==='race'&&!h.finished){const qs=G.QS[h.q];let s,c='#e9edf4';
    if(qs&&qs.locked){s='Doors locked: clear the room';c='#ff8a93';}
    else if(qs&&!qs.gateOpen){s=`Find keys in the side rooms: ${Math.min(h.keys,KEYS_NEEDED)}/${KEYS_NEEDED}`;c='#ffd166';}
    else s='The boss gate is open: find the boss';
    txt(s,cx,ty,15,c,'center',600);}
  if(inArena&&G.duel&&G.duel.a!==G.duel.b){const o=h===G.duel.a?G.duel.b:G.duel.a,f=o.hp/o.maxHpNow;txt('vs '+o.name,cx,ty,16,o.color,'center',700);bar(cx-bw/2,ty+6,bw,10,f,hpCol(f));}
  if(h.dead&&G.phase==='adv'&&G.adv)advDeadText(h,cx,cy);
  if(!h.dead&&h.local&&h.human&&G.phase==='adv'&&G.adv)advJoinHint(h,cx,cy);
  if(h.dead&&G.phase==='race')txt('Down · back in '+Math.max(0,h.respawnT).toFixed(1)+'s',cx,cy,26,'#ff8a93','center',700);
  if(G.phase==='race'&&h.finished&&h.place>=0){const m=MEDALS[h.place];txt(m.n+' · '+fmtTime(h.finishTime),cx,vy+vh*0.3,28,m.c,'center',700);txt('Waiting for the others',cx,vy+vh*0.3+26,15,'#c9d1de','center',600);}
  if(h.rune&&!h.rune.used&&h.rune.hold>0){txt('Taking the skeleton key…',cx,cy-44,18,'#f3c4fb','center',700);bar(cx-80,cy-36,160,8,h.rune.hold/0.7,'#e056fd');}
  if((G.phase==='race'||G.phase==='duel'||G.phase==='adv')&&!G.intro&&(G.countdown>0||G.goT>0))txt(G.countdown>0?String(Math.ceil(G.countdown)):'Go!',cx,cy+24,Math.round(Math.min(110,vh*0.2)),'#ffd166','center',700);
  if(h.human&&h.local&&h.ctrl==='p1'&&!TOUCH&&SET.p1Scheme==='mouse'&&!locked&&gameActive()&&!G.intro)txt('Click the game to aim with the mouse · Esc pauses',cx,vy+vh-22,14,'#c9d1de','center',600);
  const cwid=Math.min(320,vw-24),rightSide=views4&&v.r[0]>0;
  if(TOUCH&&!views4&&vy===0)card(h,vx+12,vy+(G.mapKind==='arena'?80:84)+150,Math.min(300,cwid));else card(h,rightSide?vx+vw-12-cwid:vx+12,vy+vh-12,cwid);
}
const _w=new THREE.Vector3();
function offscreen(h,cam,vx,vy,vw,vh,inArena){
  const g=hctx,list=inArena&&G.duel?[h===G.duel.a?G.duel.b:G.duel.a]:G.phase==='adv'?advArrowList(h):G.enemies.filter(e=>!e.dead&&e.q===h.q&&e.active);let n=0;
  for(const e of list){if(e.dead||n>=8)continue;
    _w.set(e.x*S,0.5,e.y*S).applyMatrix4(cam.matrixWorldInverse);let sx,sy;
    if(_w.z<-0.2){_v.set(e.x*S,0.5,e.y*S).project(cam);if(Math.abs(_v.x)<0.95&&Math.abs(_v.y)<0.95)continue;sx=_v.x;sy=-_v.y;}else{sx=_w.x;sy=Math.max(0.3,_w.z);}
    const a=Math.atan2(sy,sx),cx=vx+vw/2,cy=vy+vh/2,px=cx+Math.cos(a)*(vw/2-34),py=cy+Math.sin(a)*(vh/2-34);n++;
    g.save();g.translate(px,py);g.rotate(a);g.beginPath();g.moveTo(14,0);g.lineTo(-6,-10);g.lineTo(-2,0);g.lineTo(-6,10);g.closePath();
    g.fillStyle=e.arrowCol||(e.type==='boss'?'#ff4d6d':(inArena?e.color:'#ff8a5a'));g.globalAlpha=0.85;g.fill();g.strokeStyle='#000';g.lineWidth=1.5;g.stroke();g.restore();g.globalAlpha=1;}
}
function card(h,x,b,w){
  const H=150,y=b-H,g=hctx;panel(x,y,w,H);
  g.fillStyle=h.color;g.fillRect(x+12,y+12,10,10);
  const ptsS=G.adv?(G.adv.kind==='pvp'?h.score+' pts':(h.kills||0)+' kills'):h.points+' pts';txt(h.name,x+30,y+22,17,'#e9edf4','left',700);txt(ptsS,x+w-12,y+22,15,'#ffd166','right',700);
  g.font=`700 17px ${PXF}`;let nx=x+30+g.measureText(h.name).width+8;
  if(h.level!=null){g.font=`800 11px ${PXF}`;const t='LV '+h.level,tw=g.measureText(t).width+10;rrh(g,nx,y+10,tw,15,7);g.fillStyle='rgba(214,178,110,.22)';g.fill();g.strokeStyle='rgba(214,178,110,.7)';g.lineWidth=1;g.stroke();g.fillStyle='#f3dca6';g.textAlign='left';g.fillText(t,nx+5,y+21);nx+=tw+6;}
  if(h.gold!=null){g.font=`700 15px ${PXF}`;const pw=g.measureText(ptsS).width,gs=String(Math.floor(+h.gold||0)),gw=g.measureText(gs).width,gx=x+w-12-pw-14-gw;
    g.beginPath();g.arc(gx-9,y+17,6,0,Math.PI*2);g.fillStyle='#e0a83a';g.fill();g.strokeStyle='#7a5410';g.lineWidth=1.5;g.stroke();
    txt(gs,gx,y+22,15,'#ffe08a','left',700);}
  /* weapon line */
  const wp=h.weapon;txt(wp?wp.name:CLASSES[h.cls].name,x+12,y+40,13,wp?WRARITY[wp.rarity].c:CLASSES[h.cls].col,'left',700);
  {g.font=`700 13px ${PXF}`;const nw=g.measureText(wp?wp.name:'').width,info=`DMG ${Math.round(h.stats.dmg)} · ${h.stats.fireRate.toFixed(1)}/s`;g.font=`600 11px ${PXF}`;const full=CLASSES[h.cls].name+' · '+info,iw2=g.measureText(full).width,t2=nw+iw2+16<w-24?full:(nw+g.measureText(info).width+16<w-24?info:'');
    if(t2){g.fillStyle='#8d97aa';g.textAlign='right';g.fillText(t2,x+w-12,y+40);}}
  const f=h.hp/h.maxHpNow;bar(x+12,y+47,w-24,10,f,hpCol(f));txt(Math.ceil(Math.max(0,h.hp))+'/'+Math.round(h.maxHpNow),x+w-14,y+56,11,'#ffffff','right',600);
  const mf=h.maxMana?(h.mana||0)/h.maxMana:0;bar(x+12,y+60,w-24,6,mf,'#3a86ff');
  /* skill, potion and dash slots */
  const sks=SKILLS[h.cls]||[],K0=h.ctrl==='p2'?SET.keys.p2:SET.keys.p1,K=TOUCH&&h.ctrl==='p1'?{}:K0,slots=[
    {lab:K.sk1?keyLabel(K.sk1):'',nm:sks[0]?sks[0].n:'',cd:h.skCd?h.skCd[0]/sks[0].cd:0,ok:sks[0]&&h.mana>=sks[0].cost,col:SKILL_COL[sks[0]&&sks[0].id]||'#fff',cost:sks[0]?sks[0].cost:0},
    {lab:K.sk2?keyLabel(K.sk2):'',nm:sks[1]?sks[1].n:'',cd:h.skCd?h.skCd[1]/sks[1].cd:0,ok:sks[1]&&h.mana>=sks[1].cost,col:SKILL_COL[sks[1]&&sks[1].id]||'#fff',cost:sks[1]?sks[1].cost:0},
    {lab:K.pot1?keyLabel(K.pot1):'',nm:'×'+(h.potions|0),cd:(h.potCd||0)/2,ok:h.potions>0,col:'#ff4d6d',pot:1},
    {lab:K.pot2?keyLabel(K.pot2):'',nm:'×'+(h.manaPots|0),cd:(h.manaCd||0)/2,ok:h.manaPots>0,col:'#3a86ff',pot:2},
    {lab:K.dash?keyLabel(K.dash):'',nm:'Dash',cd:h.dashCdT>0?h.dashCdT/h.stats.dashCd:0,ok:true,col:'#4cc9f0'}];
  const sw=(w-24-4*5)/5;
  slots.forEach((sl,i)=>{const sx=x+12+i*(sw+5),sy=y+71;rrh(g,sx,sy,sw,32,5);g.fillStyle=sl.ok?'rgba(20,26,38,.9)':'rgba(30,12,16,.85)';g.fill();g.strokeStyle=sl.ok&&sl.cd<=0?sl.col:'rgba(120,130,150,.5)';g.lineWidth=sl.ok&&sl.cd<=0?1.5:1;g.stroke();
    if(sl.pot){g.beginPath();g.arc(sx+12,sy+19,6,0,Math.PI*2);g.fillStyle=sl.ok?sl.col:'#333';g.fill();g.fillStyle='#d8c8a8';g.fillRect(sx+10,sy+8,4,5);}
    else{g.fillStyle=sl.col;g.globalAlpha=sl.ok?0.9:0.35;g.beginPath();g.arc(sx+12,sy+18,6,0,Math.PI*2);g.fill();g.globalAlpha=1;}
    if(sl.cd>0){g.fillStyle='rgba(0,0,0,.6)';g.fillRect(sx,sy+32*(1-clamp(sl.cd,0,1)),sw,32*clamp(sl.cd,0,1));}
    g.font=`700 10px ${PXF}`;g.textAlign='left';g.fillStyle='#e9edf4';g.fillText(sl.nm.length>9?sl.nm.slice(0,8)+'…':sl.nm,sx+21,sy+22);
    if(sl.lab){g.font=`800 9px ${PXF}`;g.fillStyle='#ffd166';g.fillText(sl.lab.length>5?sl.lab.slice(0,5):sl.lab,sx+3,sy+9);}
    if(sl.cost){g.font=`600 9px ${PXF}`;g.fillStyle='#7fb8ff';g.textAlign='right';g.fillText(sl.cost,sx+sw-3,sy+30);}});
  let tx=x+12;
  const tag=(t,bg,fg)=>{g.font=`700 11px ${PXF}`;const tw=g.measureText(t).width+10;rrh(g,tx,y+108,tw,15,4);g.fillStyle=bg;g.fill();g.fillStyle=fg;g.textAlign='left';g.fillText(t,tx+5,y+119);tx+=tw+5;};
  if(h.debt)tag('Debt ×'+h.debt,'#3a1216','#ff8a93');if(h.bounty)tag('Bounty','#3a2e0b','#ffd166');if(h.ward>0)tag('Ward','#3a2e0b','#ffd166');if(h.frozen>0)tag('Frozen','#0b2a3a','#9be7ff');
  const bagN=h.local?(h.bag||[]).length:(h.bagN|0);g.font=`600 11px ${PXF}`;g.fillStyle='#aab4c3';g.textAlign='left';
  g.fillText(`Backpack ${bagN}/${BAG_MAX}${h.human&&h.local&&!TOUCH?' · '+keyLabel(K0.bag)+' to open':''}`,tx,y+119);
  /* the collected-items row */
  const per=Math.max(1,Math.floor((w-24)/26)),max=h.artifacts.length>per?per-1:per;
  h.artifacts.slice(-max).forEach((a,i)=>{const ax=x+12+i*26,ay=y+127;rrh(g,ax,ay,23,15,3);g.fillStyle=a.cls?'#141a10':'#0a0d13';g.fill();g.strokeStyle=RARITY[a.rarity].c;g.lineWidth=1;g.stroke();g.fillStyle=RARITY[a.rarity].c;g.font=`700 10px ${PXF}`;g.textAlign='center';g.fillText(a.ab,ax+11.5,ay+11.5);});
  if(h.artifacts.length>max){g.textAlign='right';g.fillStyle='#c9d1de';g.font=`700 12px ${PXF}`;g.fillText('+'+(h.artifacts.length-max),x+w-12,y+140);}
  if(!h.artifacts.length){g.textAlign='left';g.fillStyle='#596379';g.font=`600 12px ${PXF}`;g.fillText('No artifacts yet',x+12,y+140);}
}
function topBar(iw){
  const g=hctx;
  if(G.mapKind==='arena'&&G.duel&&G.bracket){
    const D=G.duel,w=Math.min(600,iw-24),x=(iw-w)/2;panel(x,10,w,58);txt(D.m.label,x+16,35,19,'#ffd166','left',700);txt(fmtTime(D.t),x+w-16,35,19,'#e9edf4','right',700);
    g.font=`500 12px ${PXF}`;g.fillStyle='#aab4c3';g.textAlign='center';g.fillText(G.bracket.matches.map(m=>m.a?`${m.label}: ${m.a.short} v ${m.b.short}${m.winner?' → '+m.winner.short:''}`:m.label+': to be decided').join('    '),iw/2,57);
    if(D.ring)txt('Sudden death: the ring is closing',iw/2,90,16,'#ff8a93','center',700);
    return;
  }
  const w=Math.min(800,iw-24),x=(iw-w)/2;panel(x,10,w,58);
  txt(`Floor ${G.floor}/${G.floors}`,x+14,35,19,'#ffd166','left',700);txt(fmtTime(G.raceTime),x+14,57,15,'#e9edf4','left',600);
  const cw=(w-146)/4;
  G.heroes.forEach((h,i)=>{const cx=x+140+i*cw;g.fillStyle=h.color;g.fillRect(cx,25,9,9);txt(h.short,cx+14,34,15,'#e9edf4','left',700);
    let st='',sc='#8d97aa';if(h.finished&&h.place>=0){st=MEDALS[h.place].n;sc=MEDALS[h.place].c;}else if(h.dead){st='Down';sc='#ff8a93';}else if(G.phase==='race'&&h.boss&&roomId(h.x,h.y)===h.boss.room){st='At boss';sc='#ff8fa3';}else if(G.phase==='race'){st=`Keys ${Math.min(h.keys,KEYS_NEEDED)}/${KEYS_NEEDED}`;sc=h.keys>=KEYS_NEEDED?'#ffd166':'#8d97aa';}
    txt(`${h.points} pts`+(st?' · '+st:''),cx,56,13,sc,'left',600);});
}
function sameSide(h,x,y){const m=N*T/2;return (h.sx<m)===(x<m)&&(h.sy<m)===(y<m);}
function minimap(vs,iw,ih){
  const g=hctx,arena=G.mapKind==='arena',m=arena?Math.round(mmSize(ih)*0.7):mmSize(ih);let x,y;
  if(vs.length>=4){x=(iw-m)/2;y=(ih-m)/2;}else if(vs.length===2){x=(iw-m)/2;y=arena?104:80;}else{x=iw-m-16;y=iw>1250?16:80;}
  panel(x-6,y-6,m+12,m+12);g.imageSmoothingEnabled=false;
  const r0=arena?12:0,rs=arena?30:N;g.drawImage(mapCv,r0*4,r0*4,rs*4,rs*4,x,y,m,m);
  const sc=m/(rs*T),ox=x-r0*T*sc,oy=y-r0*T*sc,list=arena&&G.duel?[G.duel.a,G.duel.b]:G.heroes;
  const hideQ=!arena&&G.phase==='race'&&G.heroes.some(o=>o.human&&o.local),visQ=o=>!hideQ||G.heroes.some(l=>l.human&&l.local&&l.q===o.q);
  if(!arena){
    g.fillStyle='#ff4d6d';for(const t of G.doorTiles)if(grid[t.t]===2){g.fillStyle=t.gate?'#ffd166':'#ff4d6d';g.fillRect(ox+(t.t%N)*T*sc,oy+((t.t/N)|0)*T*sc,Math.max(2,T*sc),Math.max(2,T*sc));}
    for(const h of G.heroes){const b=h.boss;if(b&&!b.dead){g.fillStyle='#ff4d6d';g.fillRect(ox+b.hx*sc-3,oy+b.hy*sc-3,6,6);}}
    if(hideQ)for(const o of G.heroes)if(!visQ(o)){const m2=N*T/2,qx=o.sx<m2?0:m2,qy=o.sy<m2?0:m2;g.fillStyle='#0b0e15';g.fillRect(ox+qx*sc,oy+qy*sc,m2*sc,m2*sc);g.fillStyle='#2a3142';g.font='600 11px Inter,sans-serif';g.textAlign='center';g.fillText('?',ox+(qx+m2/2)*sc,oy+(qy+m2/2)*sc+4);}
  }
  for(const h of list){if(h.dead||!visQ(h))continue;g.save();g.translate(ox+h.x*sc,oy+h.y*sc);g.rotate(h.camYaw);g.beginPath();g.moveTo(7,0);g.lineTo(-4,-4.5);g.lineTo(-4,4.5);g.closePath();g.fillStyle=h.color;g.fill();g.strokeStyle='#000';g.lineWidth=1;g.stroke();g.restore();}
}
function controlsHint(iw,ih){
  const lines=[],hs=G.heroes.filter(h=>h.human&&h.local),solo=hs.length===1;
  const m=SET.p1Scheme==='mouse';
  if(TOUCH&&hs.some(h=>h.ctrl==='p1')&&!hs.some(h=>h.ctrl==='p2')){const w=Math.min(960,iw-24),x=(iw-w)/2,y=ih*0.64;panel(x,y,w,42);txt('Left thumb moves · drag right side to look · hold ATTACK and slide to aim · tap DASH',iw/2,y+27,14,'#e9edf4','center',500);return;}
  if(hs.some(h=>h.ctrl==='p1'))lines.push(['','Skills '+kl('p1','sk1')+' '+kl('p1','sk2')+' · potions '+kl('p1','pot1')+' '+kl('p1','pot2')+' · backpack '+kl('p1','bag')+(hs.some(h=>h.ctrl==='p2')?'   |   P2 skills '+kl('p2','sk1')+' '+kl('p2','sk2')+' · potions '+kl('p2','pot1')+' '+kl('p2','pot2')+' · backpack '+kl('p2','bag'):''),'#ffd166']);
  if(hs.some(h=>h.ctrl==='p1'))lines.push(['P1',m?`${kl('p1','fwd')}${kl('p1','left')}${kl('p1','back')}${kl('p1','right')} move · mouse aims · left click or ${kl('p1','atk')} attack · right click or ${kl('p1','dash')} dash`:`${kl('p1','fwd')}/${kl('p1','back')} move · ${kl('p1','left')}/${kl('p1','right')} turn · ${kl('p1','sl')}/${kl('p1','sr')} strafe · ${kl('p1','atk')} attack · ${kl('p1','dash')} dash`,HERO_COLORS[0]]);
  if(hs.some(h=>h.ctrl==='p2'))lines.push(['P2',`${kl('p2','fwd')}/${kl('p2','back')} move · ${kl('p2','left')}/${kl('p2','right')} turn · ${kl('p2','sl')} ${kl('p2','sr')} strafe · ${kl('p2','atk')} attack · ${kl('p2','dash')} dash`,HERO_COLORS[1]]);
  if(!lines.length)return;
  const w=Math.min(820,iw-24),h=18+lines.length*24,x=(iw-w)/2,y=ih*0.7;panel(x,y,w,h);
  lines.forEach((l,i)=>{txt(l[0],x+14,y+26+i*24,15,l[2],'left',700);txt(l[1],x+48,y+26+i*24,14,'#e9edf4','left',500);});
}
