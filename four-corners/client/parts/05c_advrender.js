/* ---------- Adventure renderer: four biomes on one big floor, built in 18-tile chunks that are culled per view ---------- */
let ADVR=null;
function advRegionLooks(){const L=G.layout;return {RF:L.looks.map(i=>FLOORS[i]),RL:L.looks.map(i=>LOOK[i]),RM:L.looks.map(i=>MOOD[i])};}
function advFloorTexture(RF,RL){
  const L=G.layout,P=16,ec=document.createElement('canvas');ec.width=ec.height=N*P;const e=ec.getContext('2d');e.fillStyle='#000';e.fillRect(0,0,N*P,N*P);
  const sls=RF.map(F=>F.slab.map(c=>liftCol(c,1.12,0.14)));
  const tex=paintTex(N*P,N*P,g=>{
    const rnd=mulberry32(G.seed%100000+7),hx=c=>'#'+c.getHexString(),wall=(x,y)=>x<0||y<0||x>=N||y>=N||grid[y*N+x]===1;
    const h2=(x,y)=>{let t=Math.imul(x*374761393+y*668265263,1274126177);t^=t>>>13;return ((t>>>0)%1000)/1000;};
    g.fillStyle='#07090d';g.fillRect(0,0,N*P,N*P);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      if(grid[y*N+x]===1)continue;
      const px=x*P,py=y*P,rg=L.regC[Math.min(L.GW-1,(y/CELL)|0)*L.GW+Math.min(L.GW-1,(x/CELL)|0)],Lk=RL[rg],sl=sls[rg],n=rnd();let c;
      if(Lk.pat==='checker')c=sl[(x+y)%2?0:2].clone().multiplyScalar((x+y)%2?0.8:1.22);
      else if(Lk.pat==='large'){const id=h2(x>>1,y>>1);c=sl[id<0.45?0:(id<0.8?1:2)].clone().multiplyScalar(0.92+id*0.14);}
      else c=sl[n<0.5?0:(n<0.85?1:2)].clone().multiplyScalar(0.92+n*0.14);
      g.fillStyle=hx(c);g.fillRect(px,py,P,P);
      for(let i=0;i<2;i++){const bx2=px+rnd()*P,by2=py+rnd()*P,r=4+rnd()*8,gr=g.createRadialGradient(bx2,by2,0,bx2,by2,r);gr.addColorStop(0,rnd()<0.5?'rgba(255,240,220,.07)':'rgba(0,0,10,.1)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(px-P/2,py-P/2,P*2,P*2);}
      const ao=(x0,y0,w,h,ax,ay,bx2,by2)=>{const gr=g.createLinearGradient(ax,ay,bx2,by2);gr.addColorStop(0,'rgba(0,0,0,.6)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x0,y0,w,h);};
      if(wall(x,y-1))ao(px,py,P,11,px,py,px,py+11);if(wall(x,y+1))ao(px,py+P-11,P,11,px,py+P,px,py+P-11);if(wall(x-1,y))ao(px,py,11,P,px,py,px+11,py);if(wall(x+1,y))ao(px+P-11,py,11,P,px+P,py,px+P-11,py);
      const nw=nearWall(x,y),fd=Lk.fdeco,glowCol=Lk.glow||'#ff7a39',blob=(col,r)=>{const cx=px+P/2+(rnd()-0.5)*P,cy=py+P/2+(rnd()-0.5)*P,gr=g.createRadialGradient(cx,cy,0,cx,cy,r);gr.addColorStop(0,col);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(cx-r,cy-r,r*2,r*2);};
      if(fd==='moss'&&rnd()<(nw?0.3:0.05))blob('rgba(70,130,55,.55)',7+rnd()*5);
      if(fd==='puddle'&&rnd()<0.05){blob('rgba(20,70,80,.6)',9);e.fillStyle='rgba(60,160,150,.25)';e.beginPath();e.ellipse(px+8,py+8,6,3,0,0,7);e.fill();}
      if(fd==='ember'&&rnd()<0.06){blob('rgba(25,12,8,.6)',8);e.fillStyle=glowCol;e.globalAlpha=0.8;e.beginPath();e.arc(px+4+rnd()*8,py+4+rnd()*8,1.4,0,7);e.fill();e.globalAlpha=1;}
      if(fd==='bones'&&rnd()<0.06)blob('rgba(225,218,200,.35)',5);
      if(fd==='frost'&&rnd()<(nw?0.6:0.15)){blob('rgba(225,240,255,.35)',8);if(rnd()<0.3){e.fillStyle='rgba(127,216,255,.35)';e.fillRect(px+rnd()*15,py+rnd()*15,1,1);}}
      if(fd==='ash'&&rnd()<0.1)blob(rnd()<0.5?'rgba(20,14,10,.4)':'rgba(235,225,200,.25)',7);
      if(fd==='gold'&&rnd()<0.05)blob('rgba(255,209,102,.5)',3);
    }
    /* landmark floor art: rune circles in the boss arena, champion pits and camps, a mosaic in the plaza, a carpet to the throne */
    const circ=(cx,cy,R0,col,glow,star)=>{for(const c2 of [g,e]){c2.strokeStyle=c2===g?col:glow;c2.lineWidth=c2===g?2.5:2;
      for(const rr of [R0,R0*0.78]){c2.beginPath();c2.arc(cx,cy,rr*P,0,Math.PI*2);c2.stroke();}
      for(let i=0;i<12;i++){const a=i*Math.PI/6;c2.beginPath();c2.moveTo(cx+Math.cos(a)*R0*0.78*P,cy+Math.sin(a)*R0*0.78*P);c2.lineTo(cx+Math.cos(a)*R0*P,cy+Math.sin(a)*R0*P);c2.stroke();}
      if(star){c2.beginPath();for(let i=0;i<=5;i++){const a=-Math.PI/2+i*Math.PI*4/5,fx2=cx+Math.cos(a)*R0*0.74*P,fy2=cy+Math.sin(a)*R0*0.74*P;i?c2.lineTo(fx2,fy2):c2.moveTo(fx2,fy2);}c2.stroke();}}};
    for(const u of L.units){const cx=u.x/T*P,cy=u.y/T*P,F=RF[u.region];
      if(u.kind==='boss'){const gr=g.createRadialGradient(cx,cy,0,cx,cy,7*P);gr.addColorStop(0,hexA(F.bossCol,0.25));gr.addColorStop(1,hexA(F.bossCol,0));g.fillStyle=gr;g.fillRect(cx-7*P,cy-7*P,14*P,14*P);circ(cx,cy,4.2,hexA(F.trim,0.65),hexA(F.bossCol,0.35),true);circ(cx,cy,6.4,hexA(F.trim,0.35),hexA(F.bossCol,0.18),false);}
      else if(u.kind==='mini')circ(cx,cy,2.6,'rgba(255,93,143,.5)','rgba(255,60,100,.3)',true);
      else if(u.kind==='camp'){circ(cx,cy,1.9,'rgba(155,231,255,.55)','rgba(120,200,255,.3)',false);}
      else if(u.kind==='plaza'){for(let k=0;k<4;k++)circ(cx,cy,1.6+k*1.3,hexA(F.trim,0.5-k*0.08),hexA(F.torch,0.22-k*0.04),k===1);}}
  });
  const et=new THREE.CanvasTexture(ec);et.colorSpace=THREE.SRGBColorSpace;et.anisotropy=ANISO;
  return [tex,et];
}
/* merged floor quads per chunk and biome, uv mapped onto the one big painted texture */
function advFloorGeo(tiles){
  const n=tiles.length,pos=new Float32Array(n*12),nor=new Float32Array(n*12),uv=new Float32Array(n*8),idx=new Uint32Array(n*6);
  tiles.forEach(([x,y],i)=>{const v=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
    v.forEach(([a,b],k)=>{pos.set([a,0,b],i*12+k*3);nor.set([0,1,0],i*12+k*3);uv.set([a/N,1-b/N],i*8+k*2);});
    idx.set([i*4,i*4+3,i*4+1,i*4+1,i*4+3,i*4+2],i*6);});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(new THREE.BufferAttribute(idx,1));g.computeBoundingSphere();return g;
}
function build3DAdv(){
  const L=G.layout,{RF,RL,RM}=advRegionLooks(),F=RF[0],LK=RL[0],M=RM[0];MERGE_SINK=[];
  try{build3DAdvInner(L,RF,RL,RM,F,LK,M);}finally{const s=MERGE_SINK;MERGE_SINK=null;advFlushMerge(s);}
}
function build3DAdvInner(L,RF,RL,RM,F,LK,M){
  ADVR={RF,RL,RM,mood:new Map()};curLook=LK;curMood=M;
  scene.fog.color.set(M.haze);clearCol.set(M.haze).multiplyScalar(0.55);setBackdrop(M);
  hemi.color.set(M.sky);hemi.groundColor.set(M.gnd);hemi.intensity=M.hemiI*HEMI_K*LF;sun.color.set(M.key);sun.intensity=M.keyI*SUN_K*LF;RIM.value.set(M.rim).multiplyScalar(M.rimI);setGrade(M);
  const regAt=(x,y)=>L.regC[Math.min(L.GW-1,(y/CELL)|0)*L.GW+Math.min(L.GW-1,(x/CELL)|0)];
  /* floor */
  const [ftex,etex]=advFloorTexture(RF,RL);ftex.userData={};
  const fmats=RL.map(Lk=>{const wet=Lk.fdeco==='puddle'||Lk.fdeco==='frost'||Lk.pat==='checker';const m=floorMatFor(ftex,Lk.pat,wet);m.emissiveMap=etex;m.emissive=new THREE.Color(0xffffff);m.emissiveIntensity=1.4;return m;});
  const buckets=new Map(),stS=L.stairs?stairTiles(L.stairs).set:null;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){if(grid[y*N+x]===1||(stS&&stS.has(y*N+x)))continue;const k=chunkOf(x+0.5,y+0.5)*4+regAt(x,y);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push([x,y]);}
  for(const [k,tiles] of buckets){const m=new THREE.Mesh(advFloorGeo(tiles),fmats[k%4]);m.receiveShadow=true;m.userData.ownGeo=true;qGroups[(k/4)|0].add(m);}
  levelGroup.userData.fmats=fmats;levelGroup.userData.ftex=[ftex,etex];
  /* walls */
  const list=[];for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y*N+x]===1&&nearFloor(x,y))list.push([x,y]);
  const isW=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&grid[y*N+x]===1,doorSet=new Set(G.doorTiles.map(d=>d.t)),isD=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&doorSet.has(y*N+x);
  const pillars=[],skip=new Set();
  if(assetsReady&&ASSET.prop.column)for(const [x,y] of list)if(!isW(x-1,y)&&!isW(x+1,y)&&!isW(x,y-1)&&!isW(x,y+1)&&x>0&&y>0&&x<N-1&&y<N-1&&!isD(x,y)){skip.add(y*N+x);tallT[y*N+x]=1;/* courtyard pillars become fractal trees (gfx pass) */if(!gfxCourtTile(x,y))pillars.push({x:x+0.5,z:y+0.5,r:regAt(x,y)});}
  const wmats=RL.map(Lk=>{const m=wallMatFor(Lk.wall);m.userData.keepMap=true;return m;});
  const wb=new Map();for(const p of list){const k=chunkOf(p[0]+0.5,p[1]+0.5)*4+regAt(p[0],p[1]);if(!wb.has(k))wb.set(k,[]);wb.get(k).push(p);}
  for(const [k,ls] of wb){const r=k%4,wm=new THREE.Mesh(buildWallGeo(ls,'adv',RF[r],skip),wmats[r]);wm.userData.ownGeo=true;wm.castShadow=wm.receiveShadow=true;qGroups[(k/4)|0].add(wm);addUpper(ls.filter(([x,y])=>!skip.has(y*N+x)),RF[r],wmats[r],qGroups[(k/4)|0],G.doorTiles.filter(d=>chunkOf(d.t%N+0.5,((d.t/N)|0)+0.5)*4+regAt(d.t%N,(d.t/N)|0)===k));}
  levelGroup.userData.wmats=wmats;
  const stoneT=RF.map(f=>new THREE.Color(f.wall).lerp(new THREE.Color(0xffffff),0.55));
  if(pillars.length){const b=baked(ASSET.prop.pillar?'pillar':'column',1);if(b){b.geo.computeBoundingBox();const bb=b.geo.boundingBox,wx=0.98/Math.max(0.05,bb.max.x-bb.min.x),wz=0.98/Math.max(0.05,bb.max.z-bb.min.z),hy=WALL_H/Math.max(0.05,bb.max.y-bb.min.y);instAt(b.geo,b.mat,pillars.map(p=>({...p,s:[wx,hy,wz],c:stoneT[p.r]})),stoneT[0]);if(KIT.on)instAt(b.geo,b.mat,pillars.map(p=>({...p,y:WALL_H-0.02,s:[wx*0.86,hy*1.1,wz*0.86],c:stoneT[p.r].clone().multiplyScalar(0.22)})),stoneT[0]);}}
  const cols=[];
  if(assetsReady&&ASSET.prop.column)for(let vy=1;vy<N;vy++)for(let vx=1;vx<N;vx++){
    const T4=[[vx-1,vy-1],[vx,vy-1],[vx-1,vy],[vx,vy]];let w=0,d=0,wx=0,wz=0,fx=0,fz=0;
    for(const [tx,ty] of T4){if(isW(tx,ty)){w++;wx+=tx+0.5-vx;wz+=ty+0.5-vy;}else{if(isD(tx,ty))d++;fx+=tx+0.5-vx;fz+=ty+0.5-vy;}}
    if(w===3&&d===0)cols.push({x:vx-Math.sign(fx)*0.06,z:vy-Math.sign(fz)*0.06,r:regAt(vx,vy)});
    else if(w===1&&d>=1)cols.push({x:vx+Math.sign(wx)*0.22,z:vy+Math.sign(wz)*0.22,r:regAt(vx,vy)});}
  if(cols.length){const b=baked('column',1);if(b)instAt(b.geo,b.mat,cols.map(p=>({...p,s:[0.78,WALL_H+0.08,0.78],c:stoneT[Math.min(3,p.r)]})),stoneT[0]);}
  /* props, banners and room dressing per biome */
  const torches=[];for(const t of L.torches)torches.push({x:t.x*S,z:t.y*S,dx:t.dx,dy:t.dy,col:new THREE.Color(RF[t.region].torch)});
  for(const s of L.stands)torches.push({x:s.x*S,z:s.y*S,dx:0,dy:0,stand:true,big:!!s.big,col:new THREE.Color(RF[s.region].torch)});
  /* arena atmosphere: a ring of braziers, rubble and bones around every boss / champion arena */
  const arenaJunk=[],ra=mulberry32(G.seed%4049+17),flo=(x,z)=>{const tx=Math.floor(x),tz=Math.floor(z);return tx>1&&tz>1&&tx<N-2&&tz<N-2&&grid[tz*N+tx]!==1&&grid[tz*N+tx+1]!==1&&grid[tz*N+tx-1]!==1&&grid[(tz+1)*N+tx]!==1&&grid[(tz-1)*N+tx]!==1;};
  for(const u of L.units){if(u.kind!=='boss'&&u.kind!=='mini')continue;const cx=u.x*S,cz=u.y*S,R0=u.kind==='boss'?Math.max(6,(u.cells?Math.sqrt(u.cells.length):3)*CELL*0.36):Math.max(4,(u.cells?Math.sqrt(u.cells.length):2)*CELL*0.34),nb=u.kind==='boss'?8:6;
    for(let i=0;i<nb;i++){const a=i/nb*Math.PI*2+Math.PI/nb,x=cx+Math.cos(a)*R0,z=cz+Math.sin(a)*R0;if(flo(x,z)&&torches.every(t=>(t.x-x)**2+(t.z-z)**2>2))torches.push({x,z,dx:0,dy:0,stand:true,big:u.kind==='boss',brazier:true,col:new THREE.Color(u.kind==='boss'?'#ff8a3a':'#d070ff')});}
    for(let i=0;i<(u.kind==='boss'?16:9);i++){const a=ra()*Math.PI*2,d=R0*(0.75+ra()*0.5),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;if(flo(x,z))arenaJunk.push({x,z,rot:ra()*6.28,kind:ra()<0.45?'rubble':(ra()<0.5?'#bones':'#skull')});}}
  for(const kind of ['rubble','#bones','#skull']){const it=arenaJunk.filter(j=>j.kind===kind);if(!it.length)continue;if(kind[0]==='#'){const g=hashProp(kind.slice(1));if(g)instAt(g[0],g[1],it);}else{const b=assetsReady&&baked(ASSET.prop.rubble_large?'rubble_large':'rubble',0.9);if(b)instAt(b.geo,b.mat,it);}}
  const props={},rp=mulberry32(G.seed%9973+3);
  for(const p of L.props){const Lk=RL[p.region],Fr=RF[p.region],opts=Lk.props[p.kind]||[['#'+p.kind]],o=opts[Math.floor(rp()*opts.length)];
    let key=o[0];if(key[0]!=='#'&&!(assetsReady&&ASSET.prop[key]))key='#'+(p.kind==='deco'?Fr.deco:p.kind);
    (props[key]=props[key]||{size:o[1],list:[]}).list.push({x:p.x*S,z:p.y*S,rot:p.rot});}
  for(const [key,v] of Object.entries(props)){
    if(key[0]==='#'){const g=hashProp(key.slice(1));if(g)instAt(g[0],g[1],v.list);}
    else{const b=baked(key,v.size);if(b)instAt(b.geo,b.mat,v.list);}}
  if(assetsReady){const deco={},rw=mulberry32(G.seed%7919+11),tq=torches.map(t=>[t.x,t.z]),free=(x,z)=>tq.every(([a,b])=>(a-x)**2+(b-z)**2>0.8);
    const add=(name,wx,wy,dx,dy)=>{if(!isW(wx,wy)||isW(wx+dx,wy+dy)||isD(wx+dx,wy+dy)||!ASSET.prop[name])return;const x=wx+0.5+dx*0.5,z=wy+0.5+dy*0.5;if(!free(x,z))return;(deco[name]=deco[name]||[]).push({x:x+dx*0.01,z:z+dy*0.01,rot:Math.atan2(dx,dy)});};
    for(const u of L.units){if(u.kind==='corr')continue;const Lk=RL[u.region],isB=u.kind==='boss'||u.kind==='camp';
      for(const c of u.cells){const gx=c%L.GW,gy=(c/L.GW)|0,x0=gx*CELL,y0=gy*CELL,bn=Lk.banners[(gx+gy)%Lk.banners.length];
        const sides=[[(o)=>[x0+o,y0],0,1],[(o)=>[x0+o,y0+8],0,-1],[(o)=>[x0,y0+o],1,0],[(o)=>[x0+8,y0+o],-1,0]];
        for(const [at,dx,dy] of sides){const [cx,cy]=at(4);if(bn)add(bn,cx,cy,dx,dy);
          for(const o of [2,6]){const [wx,wy]=at(o);if(isB&&bn)add(bn,wx,wy,dx,dy);else if(Lk.wallProps.length&&rw()<0.25)add(Lk.wallProps[Math.floor(rw()*Lk.wallProps.length)],wx,wy,dx,dy);}}}}
    for(const [name,items] of Object.entries(deco)){const b=baked(name,0,true);if(b)instAt(b.geo,b.mat,items);}
    advDecorate(RF,RL,isW,isD,free);}
  /* landmarks: the plaza fountain and the throne */
  const big=[];for(const u of L.units)if(u.kind==='plaza'||u.kind==='camp')big.push({x:u.x*S,z:u.y*S,k:u.kind==='plaza'?2.4:1.3});
  if(big.length){const kf=kitBox('fountain',1.15,GEO.fountain);instAt(kf[0],kf[1],big);}
  const water=[];for(const u of L.units)if(u.kind==='plaza'||u.kind==='camp')water.push({x:u.x*S,y:0.3*(u.kind==='plaza'?2.4:1.3),z:u.y*S,k:u.kind==='plaza'?2.4:1.3});
  if(water.length){const wm=new THREE.MeshBasicMaterial({color:0x5ee6a0,transparent:true,opacity:0.85});instAt(GEO.water,wm,water);}
  const bu=L.units.find(u=>u.kind==='boss');
  if(bu&&assetsReady){const rugM=litMat({map:rugTex(),color:new THREE.Color(grimHex(RF[bu.region].carpet,0.5,0.7)).lerp(_white,0.15),roughness:0.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    instAt(new THREE.PlaneGeometry(3.2,9).rotateX(-Math.PI/2).translate(0,0.006,0),rugM,[{x:bu.x*S,z:bu.y*S,rot:0},{x:bu.x*S,z:bu.y*S,rot:Math.PI/2}]);
    const ch=baked('chair',1.4);if(ch)instAt(ch.geo,ch.mat,[{x:bu.x*S,z:bu.by0+1.2,rot:0}]);}
  /* torches and braziers: per-instance biome colours */
  if(torches.length){
    const kkS=assetsReady&&baked('torch_mounted',0.42),kkT=assetsReady&&baked('torch_stand',1.25),kkB=assetsReady&&baked('brazier',1.15),sconce=kkS?kkS.geo:merge([bx(0.12,0.3,0.12,'#2b2f38',0,-0.12,0),bx(0.2,0.06,0.2,'#3b404c',0,0.04,0)]),stand=merge([bx(0.12,0.9,0.12,'#2b2f38',0,0.45,0),bx(0.36,0.12,0.36,'#3b404c',0,0.92,0)]);
    const smL=[],stL=[],brL=[];
    flameMesh=flameMake(torches.length);
    glowMesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.26,2),softGlowMat(0.9,'#ffffff'),torches.length);
    flameMesh.userData.own=true;glowMesh.userData.own=true;flameMesh.frustumCulled=glowMesh.frustumCulled=false;
    poolMesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),torches.length*2);poolMesh.userData.ownGeo=true;poolMesh.userData.ownMat=true;poolMesh.frustumCulled=false;
    let np=0;
    torches.forEach((t,i)=>{const sc=t.big?1.25:1;t.y=t.stand?(t.brazier&&kkB?1.0*sc:kkT?1.3*sc:1.08):1.22;t.fx=t.x+t.dx*0.12;t.fz=t.z+t.dy*0.12;t.ph=R()*6;t.sc=sc;
      flameMesh.setColorAt(i,tmpC.copy(t.col).multiplyScalar(1.7));glowMesh.setColorAt(i,t.col);
      dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);
      if(t.stand)(t.brazier&&kkB?brL:stL).push({x:t.x,z:t.z,k:sc,rot:t.ph});else if(kkS)smL.push({x:t.x+t.dx*0.02,y:0.9,z:t.z+t.dy*0.02,rot:Math.atan2(t.dx,t.dy)});else smL.push({x:t.fx,y:1.12,z:t.fz});
      if(t.stand){dummy.position.set(t.x,0.02,t.z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(4.2*sc,4.2*sc,1);dummy.updateMatrix();torchPools.push({i:np,t,k:1});poolMesh.setMatrixAt(np++,dummy.matrix);}
      else{dummy.position.set(t.x+t.dx*0.02,1.2,t.z+t.dy*0.02);dummy.rotation.set(0,Math.atan2(t.dx,t.dy),0);dummy.scale.set(2.6,2.4,1);dummy.updateMatrix();torchPools.push({i:np,t,k:0.8});poolMesh.setMatrixAt(np++,dummy.matrix);
        dummy.position.set(t.x+t.dx*1.0,0.015,t.z+t.dy*1.0);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(3,3,1);dummy.updateMatrix();torchPools.push({i:np,t,k:0.55});poolMesh.setMatrixAt(np++,dummy.matrix);}
      torchList.push(t);});
    poolMesh.count=np;for(let i=0;i<np;i++)poolMesh.setColorAt(i,tmpC.set(0xffffff));poolMesh.instanceMatrix.needsUpdate=true;poolMesh.instanceColor.needsUpdate=true;flameMesh.instanceColor.needsUpdate=true;glowMesh.instanceColor.needsUpdate=true;
    if(smL.length)instAt(sconce,kkS?kkS.mat:MAT.model,smL);if(brL.length)instAt(kkB.geo,kkB.mat,brL);if(stL.length){if(kkT)instAt(kkT.geo,kkT.mat,stL);else instAt(stand,MAT.model,stL);}
    levelGroup.add(flameMesh,glowMesh,poolMesh);
  }
  kitDress(isW,isD,(x,y)=>stoneT[Math.min(3,regAt(x,y))],G.doorTiles);
  advMotes(RL);
  for(let i=0;i<4;i++)bossLights[i].visible=false;
  const lit=[[L.boss,FL().bossCol],...G.adv.minis.slice(0,3).map(m=>[{x:m.hx,y:m.hy},m.col])];
  lit.forEach(([p,c],i)=>{const l=bossLights[i];l.visible=true;l.color.set(c);l.position.set(p.x*S,2.4,p.y*S);});
  for(const d of G.doorTiles)d.a=grid[d.t]===2?1:0;
}
/* themed dressing for every room cell (the race version works on the 6x6 grid) */
function advDecorate(RF,RL,isW,isD,free){
  const L=G.layout,rr=mulberry32(G.seed%6151+5),bag={},rugs=[],waters=[],glows=[];
  const put=(key,size,x,z,rot,k)=>{(bag[key+'|'+size]=bag[key+'|'+size]||[]).push({x,z,rot,k});};
  for(const u of L.units){
    if(u.kind==='corr'||u.kind==='boss'||u.kind==='camp'||u.kind==='plaza')continue;
    let th=String(u.theme||'').toLowerCase();th=THEMES[th]?th:(THEME_ALIAS[th]||'crypt');const D=THEMES[th],F=RF[u.region];
    for(const c of u.cells){const x0=(c%L.GW)*CELL+1,y0=((c/L.GW)|0)*CELL+1,slots=[];
      for(const o of [1.5,5.5])for(const [wx,wy,dx,dy] of [[x0+o,y0,0,1],[x0+o,y0+7,0,-1],[x0,y0+o,1,0],[x0+7,y0+o,-1,0]]){
        const fx=dx===0?Math.floor(wx):(dx>0?x0:x0+6),fy=dy===0?Math.floor(wy):(dy>0?y0:y0+6);
        if(isW(fx,fy))continue;const bx2=fx-dx,by2=fy-dy;if(!isW(bx2,by2)||isD(bx2,by2))continue;if(!free(fx+0.5,fy+0.5))continue;slots.push({x:fx+0.5,z:fy+0.5,dx,dy});}
      for(let i=slots.length-1;i>0;i--){const j=Math.floor(rr()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]];}
      const nWall=Math.min(slots.length,D.wall.length-1+(rr()<0.5?1:0));
      for(let i=0;i<nWall;i++){const sl=slots[i],[key,size,off]=D.wall[i%D.wall.length];put(key,size,sl.x-sl.dx*(0.5-off),sl.z-sl.dy*(0.5-off),Math.atan2(sl.dx,sl.dy),1);}
      if(D.mount)for(let i=nWall;i<slots.length&&i<nWall+1;i++){const sl=slots[i],name=D.mount[i%D.mount.length];if(ASSET.prop[name])put('@'+name,0,sl.x-sl.dx*0.49,sl.z-sl.dy*0.49,Math.atan2(sl.dx,sl.dy),1);}
      for(const [key,size] of D.floor){if(rr()<0.4)continue;const a=rr()*6.28,cx=x0+3.5+Math.cos(a)*2.2,cz=y0+3.5+Math.sin(a)*2.2;if(grid[Math.floor(cz)*N+Math.floor(cx)]!==1)put(key,size,cx,cz,rr()*6.28,1);}
      if(D.rug&&u.cells.length===1)rugs.push({x:x0+3.5,z:y0+3.5,rot:rr()<0.5?0:Math.PI/2,c:new THREE.Color(grimHex(F.carpet,0.5,0.7)).lerp(_white,0.15)});
      if(D.water&&u.cells.length===1&&u.shape==='hall')waters.push({x:x0+3.5,z:y0+3.5,c:new THREE.Color(F.slab[1]).lerp(new THREE.Color('#1d5a60'),0.7)});
      if(D.glow||D.candles)for(let i=0;i<Math.min(slots.length,Math.min(2,D.candles||1));i++){const sl=slots[(i+nWall)%slots.length];glows.push({x:sl.x-sl.dx*0.15,z:sl.z-sl.dy*0.15,c:D.glow||F.torch});}}}
  for(const [k,items] of Object.entries(bag)){const [key,size]=k.split('|');
    if(key[0]==='@'){const b=baked(key.slice(1),0,true);if(b)instAt(b.geo,b.mat,items);}
    else if(key[0]==='#'){const g=hashProp(key.slice(1));if(g)instAt(g[0],g[1],items);}
    else{const b=baked(key,+size);if(b)instAt(b.geo,b.mat,items);}}
  if(rugs.length){const m=litMat({map:rugTex(),color:0xffffff,roughness:0.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});instAt(new THREE.PlaneGeometry(3.4,4.6).rotateX(-Math.PI/2).translate(0,0.006,0),m,rugs,new THREE.Color(1,1,1));}
  for(const w of waters)GFX.waters.push({x:w.x,z:w.z,w:7,h:7,c:'#'+w.c.getHexString()});
  if(glows.length){const m=new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
    instAt(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0.02,0),m,glows.map(g=>({...g,k:2.2,c:tmpC.set(g.c).multiplyScalar(0.32).clone()})),new THREE.Color(1,1,1));}
}
/* drifting motes in each biome's colour and motion */
function advMotes(RL){
  const L=G.layout,NM=MOBILE?900:1600,pos=new Float32Array(NM*3),col=new Float32Array(NM*3),seed=new Float32Array(NM),kinds=[];let n=0;
  for(let i=0;i<NM*4&&n<NM;i++){const x=R()*N,z=R()*N;if(grid[Math.floor(z)*N+Math.floor(x)]===1)continue;const rg=L.regC[Math.min(L.GW-1,(z/CELL)|0)*L.GW+Math.min(L.GW-1,(x/CELL)|0)],Lk=RL[rg];
    pos[n*3]=x;pos[n*3+1]=R()*2.6;pos[n*3+2]=z;seed[n]=R()*100;tmpC.set(Lk.moteCol).multiplyScalar(Lk.motes==='dust'?0.35:(Lk.motes==='drip'?0.5:0.8));col.set([tmpC.r,tmpC.g,tmpC.b],n*3);kinds.push(Lk.motes);n++;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setDrawRange(0,n);
  const m=new THREE.Points(g,new THREE.PointsMaterial({vertexColors:true,size:0.05,transparent:true,opacity:0.9,blending:THREE.AdditiveBlending,depthWrite:false}));
  m.material.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <fog_vertex>','gl_PointSize=min(gl_PointSize,2.5);\n#include <fog_vertex>');};
  m.frustumCulled=false;m.userData.own=true;m.userData.seed=seed;m.userData.base=Float32Array.from(pos);m.userData.n=n;m.userData.kinds=kinds;levelGroup.add(m);motes=m;
}
/* per view: hide chunks beyond the fog */
function advCull(v){
  const c=v.cam.position,far=(v.fog?v.fog[1]:27)+2,rad=CHUNK*0.72;
  for(const g of qGroups){const u=g.userData.c;if(!u){g.visible=true;continue;}g.visible=Math.hypot(c.x-u[0],c.z-u[1])-rad<far;}
}
/* per view lighting: each biome has its own haze, key light and rim, eased as the hero walks between them */
const _mc=new THREE.Color();
function advMoodTarget(v){const h=v.h;if(!h||!ADVR)return null;return ADVR.RM[advRegionAt(h.x,h.y)];}
function advMoodStep(vs,dt){
  if(!ADVR)return;
  vs.forEach((v,i)=>{const M=advMoodTarget(v);if(!M)return;const key='m'+(v.h?v.h.id:i);let st=ADVR.mood.get(key);
    if(!st){st={haze:new THREE.Color(M.haze),sky:new THREE.Color(M.sky),gnd:new THREE.Color(M.gnd),key:new THREE.Color(M.key),rim:new THREE.Color(M.rim).multiplyScalar(M.rimI),hemiI:M.hemiI,keyI:M.keyI,sh:new THREE.Color(M.gShadow),hi:new THREE.Color(M.gHigh),split:M.gSplit,sat:M.gSat};ADVR.mood.set(key,st);}
    const k=1-Math.exp(-1.6*dt);
    st.haze.lerp(_mc.set(M.haze),k);st.sky.lerp(_mc.set(M.sky),k);st.gnd.lerp(_mc.set(M.gnd),k);st.key.lerp(_mc.set(M.key),k);st.rim.lerp(_mc.set(M.rim).multiplyScalar(M.rimI),k);
    st.hemiI+=(M.hemiI-st.hemiI)*k;st.keyI+=(M.keyI-st.keyI)*k;st.sh.lerp(_mc.set(M.gShadow),k);st.hi.lerp(_mc.set(M.gHigh),k);st.split+=(M.gSplit-st.split)*k;st.sat+=(M.gSat-st.sat)*k;
    v.mood=st;
    if(i===0&&gradeFx){const u=gradeFx.uniforms;u.get('uShadow').value.copy(st.sh);u.get('uHigh').value.copy(st.hi);u.get('uSplit').value=st.split;u.get('uSat').value=st.sat;}});
}
function advViewMood(v){
  const st=v.mood;if(!st)return;
  scene.fog.color.copy(st.haze);hemi.color.copy(st.sky);hemi.groundColor.copy(st.gnd);hemi.intensity=st.hemiI*HEMI_K*LF;sun.color.copy(st.key);sun.intensity=st.keyI*SUN_K*LF;RIM.value.copy(st.rim);
}
/* exit stairs, champion beacons, revive rings */
function reviveFx(h){const x=h.x*S,z=h.y*S,c=G.adv&&G.adv.kind==='pvp'?h.color:'#80ed99';ringFx(x,z,0.05,c,1.8,0.6,0.2);ringFx(x,z,0.9,'#fff2c0',1.1,0.5,0.1);sparkFx(x,z,0.2,c,30,0.9,{g:-4,up:3,life:1,jit:0.5,len:0.7});flashFx(x,z,0.8,'#e8ffe8',0.7,0.35);}
function advSyncExtra(dt,now){
  const A=G.adv;
  if(A.exit){const m=fxMesh('advExit',()=>{const grp=new THREE.Group(),mk=(g,c,o)=>{const mat=MAT.fxAdd();mat.color.set(c);mat.opacity=o;const mm=new THREE.Mesh(g,mat);grp.add(mm);return mm;};
      const disc=mk(new THREE.CircleGeometry(1.2,40).rotateX(-Math.PI/2),'#4cc9f0',0.35),ring=mk(new THREE.RingGeometry(1.1,1.25,48).rotateX(-Math.PI/2),'#9be7ff',0.9),col=mk(new THREE.CylinderGeometry(1.1,1.2,7,32,1,true).translate(0,3.5,0),'#4cc9f0',0.12);
      grp.userData={disc,ring,col};return grp;});
    m.position.set(A.exit.x*S,0.05,A.exit.y*S);const p=0.5+0.5*Math.sin(now*3);m.userData.ring.scale.setScalar(1+p*0.08);m.userData.col.material.opacity=0.1+0.08*p;m.userData.disc.rotation.y=now;
    if(R()<dt*20)sparkFx(A.exit.x*S+(R()-0.5)*2,A.exit.y*S+(R()-0.5)*2,0.1,'#9be7ff',1,0.4,{g:-3,up:2,life:1,len:0.5});}
  /* light beacons over the living champions, and over the boss once the gate is open: visible across the map */
  const beac=[];for(const e of A.minis||[])if(!e.dead)beac.push([e,e.col,'b'+e.id]);if(A.gateOpen&&A.boss&&!A.boss.dead)beac.push([A.boss,'#ff4d6d','bB']);
  for(const [e,c,k] of beac){const m=fxMesh(k,()=>{const mat=MAT.fxAdd();mat.color.set(c);mat.opacity=0.1;return new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.6,14,16,1,true).translate(0,7,0),mat);});m.position.set(e.hx*S,0,e.hy*S);m.material.opacity=0.07+0.04*Math.sin(now*2+e.hx);}
  for(const h of G.heroes){if(!(h.dead&&h.downed))continue;const k='rv'+h.id,m=fxMesh(k,()=>{const grp=new THREE.Group(),a=MAT.fxAdd();a.color.set('#ff5d6d');a.opacity=0.5;const r1=new THREE.Mesh(new THREE.RingGeometry(0.95,1,48).rotateX(-Math.PI/2),a);
      const b=MAT.fxAdd();b.color.set('#80ed99');b.opacity=0.6;const r2=new THREE.Mesh(new THREE.RingGeometry(0.8,1,48,1,0,Math.PI*2).rotateX(-Math.PI/2),b);grp.add(r1,r2);grp.userData={r1,r2};return grp;});
    const f=clamp(h.reviveT/ADV_REVIVE,0,1),R0=30*S;m.position.set(h.x*S,0.04,h.y*S);m.userData.r1.scale.setScalar(R0);m.userData.r1.material.opacity=0.35+0.25*Math.sin(now*6);m.userData.r2.scale.setScalar(Math.max(0.01,R0*f));m.userData.r2.material.opacity=0.25+0.5*f;
    if(f>0&&R()<dt*25)sparkFx(h.x*S,h.y*S,0.2,'#80ed99',1,0.4,{g:-2,up:1.5,life:0.7,jit:0.6,len:0.5});}
}
/* static props of one chunk and one material become one merged mesh (instead of an instanced mesh per prop kind per chunk) */
function advFlushMerge(sink){
  const groups=new Map(),white=new THREE.Color(1,1,1),kitG=new Map();
  for(const it of sink)if(it.geo.userData.kit)for(const p of it.items){const k=chunkOf(p.x,p.z)+'|'+((p.x/9)|0)+'|'+((p.z/9)|0);if(!kitG.has(k))kitG.set(k,[]);kitG.get(k).push([it.geo,p,it.tint]);}
  for(const [k,l] of kitG){const mesh=new THREE.Mesh(kitMergePlaced(l),ASSET.propMat);mesh.castShadow=mesh.receiveShadow=true;mesh.userData.ownGeo=true;qGroups[parseInt(k)].add(mesh);kitMs.push(mesh);}
  sink=sink.filter(it=>!it.geo.userData.kit);
  for(const it of sink)for(const p of it.items){const k=chunkOf(p.x,p.z)+'|'+(it.mat===MAT.model?'m':'p');if(!groups.has(k))groups.set(k,[]);groups.get(k).push([it.geo,p,it.tint]);}
  if(!MAT.propVC&&ASSET.propMat&&!ASSET.propMat.userData.kitGame){MAT.propVC=ASSET.propMat.clone();MAT.propVC.vertexColors=true;delete MAT.propVC.userData.gfxF;grimMat(MAT.propVC,0.55,0.72);gfxHookMat(MAT.propVC,{gi:1});}
  const m4=new THREE.Matrix4(),n3=new THREE.Matrix3(),v=new THREE.Vector3(),c=new THREE.Color();
  for(const [k,list] of groups){
    const isM=k.endsWith('|m');let n=0;for(const [g] of list)n+=g.attributes.position.count;
    const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),uv=isM?null:new Float32Array(n*2);let o=0;
    for(const [g,p,tint] of list){
      dummy.position.set(p.x,p.y||0,p.z);dummy.rotation.set(0,p.rot||0,0);if(p.s)dummy.scale.set(p.s[0],p.s[1],p.s[2]);else dummy.scale.setScalar(p.k||1);dummy.updateMatrix();m4.copy(dummy.matrix);n3.getNormalMatrix(m4);
      const P=g.attributes.position,Nn=g.attributes.normal,C=g.attributes.color,U=g.attributes.uv,tc=p.c||tint||white;
      for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(m4);pos[(o+i)*3]=v.x;pos[(o+i)*3+1]=v.y;pos[(o+i)*3+2]=v.z;
        if(Nn){v.fromBufferAttribute(Nn,i).applyMatrix3(n3).normalize();nor[(o+i)*3]=v.x;nor[(o+i)*3+1]=v.y;nor[(o+i)*3+2]=v.z;}
        if(C)c.fromBufferAttribute(C,i);else c.setRGB(1,1,1);col[(o+i)*3]=c.r*tc.r;col[(o+i)*3+1]=c.g*tc.g;col[(o+i)*3+2]=c.b*tc.b;
        if(uv&&U){uv[(o+i)*2]=U.getX(i);uv[(o+i)*2+1]=U.getY(i);}}
      o+=P.count;}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.BufferAttribute(nor,3));geo.setAttribute('color',new THREE.BufferAttribute(col,3));if(uv)geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.computeBoundingSphere();
    const mesh=new THREE.Mesh(geo,isM?MAT.model:(MAT.propVC||MAT.model));mesh.castShadow=mesh.receiveShadow=true;mesh.userData.ownGeo=true;qGroups[+k.split('|')[0]].add(mesh);}
}
/* per view: monsters, other heroes and chests the camera cannot see (behind walls, or far) are not drawn */
const _hid=[];
function advHideUnseen(v){
  if(!v.cam)return;const cp=v.cam.position;let cx=cp.x*T,cz=cp.z*T;if(solidAt(cx,cz)&&v.h){cx=v.h.x;cz=v.h.y;}
  const far=(v.fog?v.fog[1]:27)*T,test=(o,x,y,r)=>{if(!o||!o.visible)return;const d=Math.hypot(x-cx,y-cz);if(d>far+r||(d>40&&!los(cx,cz,x,y)&&!los(cx,cz,x+r,y)&&!los(cx,cz,x-r,y))){o.visible=false;_hid.push(o);}};
  for(const e of G.enemies)if(e.mesh&&!e.dead)test(e.mesh,e.x,e.y,(e.r||6)+6);
  for(const h of G.heroes)if(h!==v.h&&h.mesh)test(h.mesh,h.x,h.y,10);
  for(const c of G.chests)if(c.mesh)test(c.mesh,c.x,c.y,8);
  for(const a of MIN_ACT.values())test(a.grp,a.grp.position.x*T,a.grp.position.z*T,8);
}
function advShowAll(){for(const o of _hid)o.visible=true;_hid.length=0;}
