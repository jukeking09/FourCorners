/* ---------- dark gothic art pass: grim materials, torch light pools, layered ground fog, light shafts, loot beams and labels,
   held weapons by key, skill / boss effects, stairs and arena dressing. Everything reads sim state defensively (fields may be absent). ---------- */
const GRIM_GLSL=(sat,val)=>`{float gL=dot(diffuseColor.rgb,vec3(0.299,0.587,0.114));diffuseColor.rgb=mix(vec3(gL),diffuseColor.rgb,${sat.toFixed(2)})*${val.toFixed(2)};}`;
/* desaturate + darken a material's albedo after the texture lookup (KayKit atlases are bright candy colours) */
function grimMat(m,sat,val){if(m.userData.grim)return m;m.userData.grim=1;const prev=m.onBeforeCompile,pk=m.customProgramCacheKey();
  m.onBeforeCompile=function(sh,r){prev.call(this,sh,r);sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+GRIM_GLSL(sat,val));};
  m.customProgramCacheKey=()=>pk+'|grim'+sat+'_'+val;return m;}
function grimHex(c,sat,val){const k=new THREE.Color(c),l=k.r*0.299+k.g*0.587+k.b*0.114;k.setRGB((l+(k.r-l)*sat)*val,(l+(k.g-l)*sat)*val,(l+(k.b-l)*sat)*val);return '#'+k.getHexString();}
const WRAR_FALLBACK=[{n:'Common',c:'#c8ccd4'},{n:'Magic',c:'#4ea8ff'},{n:'Rare',c:'#ffd23f'},{n:'Unique',c:'#ff8c1a'}];
function rarCol(r,isItem){if(r==null)r=0;if(typeof r==='string'){const m={common:'#c8ccd4',magic:'#4ea8ff',rare:'#ffd23f',unique:'#ff8c1a',legendary:'#ff8c1a',cursed:'#ff4d5a'};return m[r.toLowerCase()]||'#c8ccd4';}
  if(isItem&&typeof RARITY!=='undefined'&&RARITY[r])return RARITY[r].c;const W=typeof WRARITY!=='undefined'?WRARITY:WRAR_FALLBACK;return (W[r]||W[W.length-1]).c;}

/* ---------- character proportions: smaller heads and a little more leg, so the chibi KayKit rigs read as adventurers ---------- */
function artProportions(o,A,lift){
  return null;/* the new bodies already have natural proportions */
  const list=[],hero=A.rig==='hero',_p=new THREE.Vector3();let foot=null;
  o.traverse(n=>{if(!n.isBone)return;const nm=n.name;
    if(nm==='head')list.push([n,hero?0.68:0.8,hero?0.68:0.8,hero?0.68:0.8]);
    else if(/^upperleg/.test(nm))list.push([n,1,1.16,1]);else if(/^lowerleg/.test(nm))list.push([n,1,1.1,1]);
    else if(nm==='spine')list.push([n,1,1.06,1]);
    else if(!foot&&/^foot/.test(nm))foot=n;});
  if(!list.length)return null;
  const P={list};
  if(foot){o.updateMatrixWorld(true);foot.getWorldPosition(_p);lift.worldToLocal(_p);const y0=_p.y;artApplyProportions(P);o.updateMatrixWorld(true);foot.getWorldPosition(_p);lift.worldToLocal(_p);lift.position.y=Math.max(0,y0-_p.y);}
  return P;}
function artApplyProportions(P){for(const [b,x,y,z] of P.list)b.scale.set(x,y,z);}

/* ---------- held weapons by key (KayKit Adventurers file names), main hand + off hand, glowing by rarity ---------- */
const WEAP_MAT=new Map();
function weapMat(src,rar){const key=(src.map?src.map.uuid:'c')+'|'+(rar||0);
  if(!WEAP_MAT.has(key)){const m=charMat(src);if(rar>=2){m.emissive=new THREE.Color(rarCol(rar)).multiplyScalar(rar>=3?0.55:0.32);}m.userData.shared=true;WEAP_MAT.set(key,m);}return WEAP_MAT.get(key);}
function weapModel(k,rar){const src=ASSET.weap&&ASSET.weap[k];if(!src)return null;const w=src.clone(true);w.position.set(0,0,0);w.rotation.set(0,0,0);
  w.traverse(n=>{if(n.isMesh){n.material=weapMat(n.material.userData.srcMat||n.material,rar);n.castShadow=true;n.userData.artW=1;}});return w;}
/* remember the glTF source materials before any clone swaps them */
function artPrepWeapons(){if(!ASSET.weap)return;for(const n of Object.values(ASSET.weap))n.traverse(o=>{if(o.isMesh)o.material.userData.srcMat=o.material;});}
function artSetWeapon(a,key,off,rar){
  const sig=key+'|'+off+'|'+rar;if(a.wSig===sig)return;a.wSig=sig;
  if(a.wAtt)for(const m of a.wAtt)if(m.parent)m.parent.remove(m);a.wAtt=[];
  const known=k=>k&&ASSET.weap&&ASSET.weap[k];
  if(!known(key)&&key!=='fists'&&!known(off))return;
  const hide=slot=>{if(slot)slot.traverse(n=>{if(n.isMesh&&!n.userData.artW)n.visible=false;});};
  hide(a.hand);hide(a.handL);a.acc=a.acc.filter(m=>m.visible);
  if(known(key)&&a.hand){const w=weapModel(key,rar);a.hand.add(w);a.wAtt.push(w);}
  if(known(off)&&a.handL){const w=weapModel(off,rar>=2?rar-1:0);a.handL.add(w);a.wAtt.push(w);}
  if(key==='fists'&&rar>=1){for(const s of [a.hand,a.handL])if(s){const g=new THREE.Mesh(ART.fistGeo,softGlowMat(0.9,rarCol(rar)));g.userData.artW=1;s.add(g);a.wAtt.push(g);}}
  /* the trail follows the new blade */
  a.blade=null;if(a.hand){a.hand.traverse(n=>{if(a.blade||!n.isMesh||!n.visible||!n.geometry.attributes.position)return;n.geometry.computeBoundingBox();const b=n.geometry.boundingBox;if(b.max.y-b.min.y>0.3)a.blade={node:n,b:new THREE.Vector3(0,Math.max(b.min.y,b.max.y*0.22),0),t:new THREE.Vector3(0,b.max.y,0)};});
    if(!a.blade)a.blade={node:a.hand,b:new THREE.Vector3(0,0,0),t:new THREE.Vector3(0,0.45,0)};}
  a.rarCol=rar>=1?rarCol(rar):null;
}

/* ---------- shared resources ---------- */
const ART={tl:[],fog:[],shafts:null,shaftPools:null,gates:null,labels:new Map(),beamMat:new Map(),fistGeo:null,crackTex:null,runeTex:null,stairs:null};
function artInit(){
  ART.fistGeo=new THREE.IcosahedronGeometry(0.16,1);window.__fcArt={ART,artStairs,artBuildLevel,build3D};
  /* torch light pool: a few real point lights handed to the torches nearest the cameras (desktop only) */
  if(!MOBILE)for(let i=0;i<6;i++){const l=new THREE.PointLight(0xff9a40,0,7,1.6);l.userData.k=0;scene.add(l);ART.tl.push(l);}
  MAT.liquidB=new THREE.MeshBasicMaterial({color:new THREE.Color('#3a86ff').multiplyScalar(1.7),toneMapped:false});
  if(MAT.model)grimMat(MAT.model,0.62,0.82);
  artPrepWeapons();
  /* projectile meshes for the new kinds */
  const inst=(geo,mat)=>{const m=new THREE.InstancedMesh(geo,mat,MAXB);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);for(let i=0;i<MAXB;i++)m.setColorAt(i,tmpC.set(0xffffff));m.count=0;m.frustumCulled=false;scene.add(m);return m;};
  PM.fireball=inst(new THREE.IcosahedronGeometry(0.2,2),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}));
  PM.eorb=inst(new THREE.IcosahedronGeometry(0.24,2),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}));
  PM.bonespear=inst(merge([bx(0.9,0.06,0.06,'#e8e0c8',0,0,0),part(new THREE.ConeGeometry(0.07,0.26,6).rotateZ(-Math.PI/2),'#fff6e0',MX(0.56,0,0)),bx(0.12,0.12,0.12,'#d8d0b8',-0.45,0,0,0.6,0.6,0)]),new THREE.MeshBasicMaterial({vertexColors:true}));
  PM.shard=inst(part(new THREE.OctahedronGeometry(0.1,0),'#e8f8ff',new THREE.Matrix4().makeScale(2.6,0.6,0.6)),new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
}
/* vertical fade texture for beams and shafts */
let beamTexC=null;
function beamTex(){if(beamTexC)return beamTexC;beamTexC=paintTex(64,256,(g,w,h)=>{const gr=g.createLinearGradient(0,h,0,0);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.15,'rgba(255,255,255,.7)');gr.addColorStop(0.6,'rgba(255,255,255,.18)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,w,h);
  const hz=g.createLinearGradient(0,0,w,0);hz.addColorStop(0,'rgba(0,0,0,1)');hz.addColorStop(0.3,'rgba(0,0,0,0)');hz.addColorStop(0.7,'rgba(0,0,0,0)');hz.addColorStop(1,'rgba(0,0,0,1)');g.globalCompositeOperation='multiply';g.fillStyle=hz;g.fillRect(0,0,w,h);});beamTexC.wrapS=THREE.RepeatWrapping;return beamTexC;}

/* ---------- layered ground mist: two big noise planes hugging the floor, tinted by the current haze ---------- */
const FOG_VS=`varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FOG_FS=`uniform float uT;uniform vec3 uCol;uniform float uOp;uniform float uSc;varying vec3 vW;
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hh(i),hh(i+vec2(1.0,0.0)),f.x),mix(hh(i+vec2(0.0,1.0)),hh(i+vec2(1.0,1.0)),f.x),f.y);}
void main(){vec2 p=vW.xz*uSc+vec2(uT*0.045,uT*0.026);float v=nn(p)*0.55+nn(p*2.1-vec2(uT*0.07,-uT*0.03))*0.3+nn(p*4.3+uT*0.05)*0.15;v=smoothstep(0.32,0.9,v);
  float d=distance(cameraPosition,vW);float fade=smoothstep(0.8,3.5,d)*(1.0-smoothstep(16.0,26.0,d));
  gl_FragColor=vec4(uCol,v*uOp*fade);}`;
function artFogLayers(){
  for(const m of ART.fog){if(m.parent)m.parent.remove(m);m.geometry.dispose();m.material.dispose();}ART.fog.length=0;
  if(MOBILE)return;
  for(const [y,op,sc] of [[0.14,0.5,0.16],[0.5,0.26,0.09]]){
    const mat=new THREE.ShaderMaterial({uniforms:{uT:{value:0},uCol:{value:new THREE.Color()},uOp:{value:op},uSc:{value:sc}},vertexShader:FOG_VS,fragmentShader:FOG_FS,transparent:true,depthWrite:false});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(N,N).rotateX(-Math.PI/2),mat);m.position.set(N/2,y,N/2);m.renderOrder=2;m.frustumCulled=false;
    m.onBeforeRender=()=>{mat.uniforms.uCol.value.copy(scene.fog.color).multiplyScalar(2.1).lerp(tmpC.set(0x8d97a8),0.12);};
    scene.add(m);ART.fog.push(m);}
}
/* ---------- light shafts: tilted god-rays falling into rooms from the dark above, camera-facing around their axis ---------- */
const SHAFT_VS=`varying vec2 vUv;varying vec3 vC;varying float vD;uniform vec3 uDir;
void main(){vUv=uv;vC=vec3(1.0);
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#endif
vec3 c=(instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;float sx=length(instanceMatrix[0].xyz),sy=length(instanceMatrix[1].xyz);
vec3 tc=cameraPosition-c;tc.y=0.0;vec3 rt=normalize(vec3(tc.z,0.0,-tc.x)+vec3(1e-4));
vec3 wp=c+rt*position.x*sx+normalize(uDir)*position.y*sy;vD=distance(cameraPosition,wp);gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);}`;
const SHAFT_FS=`uniform float uT;varying vec2 vUv;varying vec3 vC;varying float vD;
void main(){float e=sin(3.14159*vUv.x);e*=e;float v=smoothstep(0.0,0.12,vUv.y)*pow(1.0-vUv.y,1.4);
  float st=0.75+0.25*sin(vUv.x*23.0+uT*0.6)*sin(vUv.x*9.0-uT*0.4+vUv.y*3.0);
  float f=smoothstep(1.2,4.0,vD);gl_FragColor=vec4(vC*e*v*st*f*0.55,1.0);}`;
function artShafts(list){ART.shaftList=list;
  if(ART.shafts){for(const m of [ART.shafts,ART.shaftPools])if(m){if(m.parent)m.parent.remove(m);m.geometry.dispose();m.material.dispose();}ART.shafts=ART.shaftPools=null;}
  if(!list.length||MOBILE)return;
  const n=list.length,mat=new THREE.ShaderMaterial({uniforms:{uT:{value:0},uDir:{value:new THREE.Vector3(0.28,1,0.16)}},vertexShader:SHAFT_VS,fragmentShader:SHAFT_FS,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
  const m=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).translate(0,0.5,0),mat,n);m.frustumCulled=false;m.renderOrder=3;
  const pm=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),n);pm.frustumCulled=false;
  list.forEach((s,i)=>{dummy.position.set(s.x,0,s.z);dummy.rotation.set(0,0,0);dummy.scale.set(s.w||1.6,s.h||8,1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);m.setColorAt(i,tmpC.set(s.c||'#7f95c0').multiplyScalar(s.k||1));
    dummy.position.set(s.x,0.018,s.z);dummy.scale.set((s.w||1.6)*2.4,1,(s.w||1.6)*2.4);dummy.updateMatrix();pm.setMatrixAt(i,dummy.matrix);pm.setColorAt(i,tmpC.set(s.c||'#7f95c0').multiplyScalar(0.3*(s.k||1)));});
  m.instanceMatrix.needsUpdate=true;pm.instanceMatrix.needsUpdate=true;scene.add(m,pm);ART.shafts=m;ART.shaftPools=pm;
}
/* level-build hook: shafts in some rooms, mist, braziers handled by the builders */
function artBuildLevel(kind){
  ART.racksBuilt=false;ART.cracks=[];artFogLayers();if(ART.stairs){if(ART.stairs.parent)ART.stairs.parent.remove(ART.stairs);ART.stairs=null;}
  const rr=mulberry32((G.seed||1)%7717+29),list=[];
  if(kind==='race'&&G.layout){for(const rm of roomList()){if(rm.kind==='spawn'||rr()>0.34)continue;const x=rm.gx*CELL+1+2+rr()*3,z=rm.gy*CELL+1+2+rr()*3;list.push({x,z,w:1.3+rr()*0.8,h:8,c:rr()<0.75?'#7d93c4':'#c49a6a',k:0.8+rr()*0.4});}
    for(const h of G.heroes)if(h.boss){const r=h.boss.room,x0=(r%6)*CELL+1,y0=((r/6)|0)*CELL+1;list.push({x:x0+3.5,z:y0+3.5,w:2.6,h:9,c:'#b04a3a',k:0.9});}}
  else if(kind==='adv'&&G.layout&&G.layout.units){const L=G.layout;
    for(const u of L.units){if(u.kind==='corr'||!u.cells)continue;const big=u.kind==='boss'||u.kind==='mini';if(!big&&rr()>0.3)continue;
      const c=u.cells[Math.floor(rr()*u.cells.length)],gx=c%L.GW,gy=(c/L.GW)|0;
      list.push({x:big?u.x*S:gx*CELL+2.5+rr()*4,z:big?u.y*S:gy*CELL+2.5+rr()*4,w:big?2.2:1.3+rr()*0.9,h:big?10:8,c:big?(u.kind==='boss'?'#a8583a':'#7a6a9a'):(rr()<0.7?'#7d93c4':'#c8a070'),k:big?0.55:0.8+rr()*0.4});}}
  else if(kind==='arena')list.push({x:N/2,z:N/2,w:3.2,h:10,c:'#c49a6a',k:0.9});
  if(kind==='adv')list.push(...gfxCourtShafts());
  artShafts(list);
  if(kind==='adv'&&G.layout&&G.layout.stairs)artStairs(G.layout.stairs);
  gfxBuildLevel(kind);
}

/* ---------- descending staircase (adv): a pit cut into the floor with steps into the dark ---------- */
const STAIR_W=3,STAIR_L=4;
function stairTiles(st){if(!st)return null;const cx=Math.floor(st.x/T),cy=Math.floor(st.y/T),x0=cx-1,y0=cy-1,s=new Set();for(let y=y0;y<y0+STAIR_L;y++)for(let x=x0;x<x0+STAIR_W;x++)s.add(y*N+x);return {x0,y0,set:s};}
function artStairs(st){
  const P=stairTiles(st),x0=P.x0,z0=P.y0,W=STAIR_W,Lz=STAIR_L,D=2.6,n=9,parts=[];
  const stoneA='#4a4540',stoneB='#36322e';
  /* pit walls (facing inward) */
  parts.push(bx(W,D,0.12,stoneB,x0+W/2,-D/2,z0-0.06),bx(W,D,0.12,stoneB,x0+W/2,-D/2,z0+Lz+0.06),bx(0.12,D,Lz,stoneB,x0-0.06,-D/2,z0+Lz/2),bx(0.12,D,Lz,stoneB,x0+W+0.06,-D/2,z0+Lz/2));
  /* steps: each one lower and darker */
  for(let i=0;i<n;i++){const d=(i+1)*D/(n+1),c=new THREE.Color(stoneA).multiplyScalar(1-i/n*0.75);parts.push(bx(W-0.1,0.16,Lz/n+0.02,c,x0+W/2,-d,z0+(i+0.5)*Lz/n));}
  /* lip around the pit */
  parts.push(bx(W+0.5,0.08,0.25,'#5a544c',x0+W/2,0.04,z0-0.1),bx(W+0.5,0.08,0.25,'#5a544c',x0+W/2,0.04,z0+Lz+0.1),bx(0.25,0.08,Lz+0.4,'#5a544c',x0-0.1,0.04,z0+Lz/2),bx(0.25,0.08,Lz+0.4,'#5a544c',x0+W+0.1,0.04,z0+Lz/2));
  const g=new THREE.Group(),m=new THREE.Mesh(merge(parts),MAT.model);m.receiveShadow=true;m.userData.ownGeo=true;g.add(m);
  const dark=new THREE.Mesh(new THREE.PlaneGeometry(W,Lz).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x000000}));dark.position.set(x0+W/2,-D+0.02,z0+Lz/2);dark.userData.own=true;g.add(dark);
  /* cold glow rising from below: the landmark */
  const bm=new THREE.MeshBasicMaterial({map:beamTex(),color:new THREE.Color('#5f8fd0').multiplyScalar(0.5),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.6,6,24,1,true).translate(0,3-D,0),bm);beam.position.set(x0+W/2,0,z0+Lz/2);beam.userData.own=true;g.add(beam);
  levelGroup.add(g);ART.stairs=g;ART.stairsAt={x:x0+W/2,z:z0+Lz/2};
}

/* ---------- per-frame ---------- */
const _tlBest=[];
function artTorchLights(now,dt){
  const on=!!SET.fx&&ART.tl.length>0;for(const l of ART.tl)l.visible=on;if(!on)return;
  const refs=camUse.length?camUse:[];if(!refs.length){for(const l of ART.tl)l.intensity=0;return;}
  _tlBest.length=0;const R2=12*12;
  for(const t of torchList){let d=1e9;const tx=t.stand?t.x:t.fx,tz=t.stand?t.z:t.fz;for(const p of refs){const dd=(p.x-tx)**2+(p.z-tz)**2;if(dd<d)d=dd;}if(d>R2)continue;
    if(_tlBest.length<ART.tl.length){_tlBest.push([d,t]);_tlBest.sort((a,b)=>a[0]-b[0]);}else if(d<_tlBest[_tlBest.length-1][0]){_tlBest[_tlBest.length-1]=[d,t];_tlBest.sort((a,b)=>a[0]-b[0]);}}
  const fc=glowMesh&&glowMesh.material.uniforms?glowMesh.material.uniforms.color.value:tmpC.set(0xff9a40);
  ART.tl.forEach((l,i)=>{const b=_tlBest[i];if(!b){l.intensity=0;return;}const t=b[1],d=Math.sqrt(b[0]);
    const f=0.82+Math.sin(now*11+t.ph)*0.1+Math.sin(now*23+t.ph*2)*0.06+Math.sin(now*3.1+t.ph)*0.05,fade=clamp((12-d)/4,0,1);
    l.position.set((t.stand?t.x:t.fx)+t.dx*0.85,t.y+(t.stand?0.25:0.2),(t.stand?t.z:t.fz)+t.dy*0.85);l.color.copy(t.col||fc).lerp(tmpC.set(0xffa860),0.5);
    l.intensity=(t.big||t.brazier?3.4:2.5)*LF*f*fade;l.distance=t.big||t.brazier?8.5:6.5;l.decay=1.8;
    if(R()<dt*2.2*fade)sparkFx(l.position.x+(R()-0.5)*0.1,l.position.z+(R()-0.5)*0.1,t.y+0.1,'#ffb060',1,0.35,{g:-1.4,up:1.2,life:1.1,len:0.4,jit:0.08});});
}
function artSync(dt,now){
  for(const m of ART.fog)m.material.uniforms.uT.value=now;if(ART.shafts)ART.shafts.material.uniforms.uT.value=now;
  for(const m of ART.fog)m.visible=!!SET.fx;if(ART.shafts){ART.shafts.visible=ART.shaftPools.visible=!!SET.fx;}
  artTorchLights(now,dt);
  if(G.casts)for(const c of G.casts)artCast(c,now,dt);
  artGates(now);
  if(ART.stairs&&R()<dt*6){const s=ART.stairsAt;sparkFx(s.x+(R()-0.5)*2.4,s.z+(R()-0.5)*3,-0.4,'#9fc4ff',1,0.25,{g:-1.2,up:1.6,life:1.6,len:0.35});}
  if(G.layout&&G.layout.racks&&!ART.racksBuilt)artRacks();
}
/* hero extras: weapon by key, ward shell, frozen tint, potion gulps, skill casts */
const CAST_CLIP={slash:'1H_Melee_Attack_Slice_Horizontal',spin:'2H_Melee_Attack_Spin',cast:'Spellcast_Shoot',shoot:'2H_Ranged_Shoot',slam:'2H_Melee_Attack_Chop',raise:'Spellcast_Raise'};
function artHero(h,a,now,dt){
  if(h.weapon&&h.weapon.key)artSetWeapon(a,h.weapon.key,h.weapon.off||null,h.weapon.rarity|0);
  if(h.castEvt!==undefined){if(a.castSeen!==undefined&&a.castSeen!==h.castEvt){const clip=CAST_CLIP[h.castAnim]||'Spellcast_Shoot';play(a,clip,{once:true,restart:true,speed:1.5,hold:0.75,fade:0.05,atk:true});
      if(h.castAnim==='slash'||h.castAnim==='spin'||h.castAnim==='slam')a.trail={t:0,dur:clipDur(clip)/1.5*0.85,col:tmpC.set(a.rarCol||h.color).lerp(_white,0.25).getHex(),w:1.5,delay:0.05};
      else flashFx(h.x*S+Math.cos(h.aim||h._face||0)*0.4,h.y*S+Math.sin(h.aim||h._face||0)*0.4,0.8,h.color,0.35,0.18);}
    a.castSeen=h.castEvt;}
  if(h.drinkEvt!==undefined){if(a.drinkSeen!==undefined&&a.drinkSeen!==h.drinkEvt){const c=h.drinkK==='mp'?'#4f8dff':'#ff4d6a';sparkFx(h.x*S,h.y*S,0.3,c,18,0.6,{g:-2.5,up:2,life:0.8,jit:0.45,len:0.5});ringFx(h.x*S,h.y*S,0.05,c,1.0,0.5,0.2);flashFx(h.x*S,h.y*S,0.8,c,0.45,0.2);}a.drinkSeen=h.drinkEvt;}
  const ward=h.ward>0,frz=h.frozen>0;
  if(ward){const m=fxMesh('ward'+h.id,()=>new THREE.Mesh(new THREE.IcosahedronGeometry(0.62,3),softGlowMat(0.5,'#ffd166')));m.position.set(h.x*S,0.6,h.y*S);m.scale.set(1,1.25,1);m.material.uniforms.opacity.value=0.35+0.15*Math.sin(now*6);}
  if(frz&&R()<dt*10)sparkFx(h.x*S,h.y*S,0.5,'#bfeaff',1,0.3,{g:1,up:0.4,life:0.5,jit:0.5,len:0.4});
  return frz?{c:tmpC.set('#6fc8ff'),i:0.35}:null;
}
/* enemy extras: phases, enrage, shield bubble, frost */
function artEnemy(e,a,now,dt){
  let ex=null;const s=e.scale||(e.type==='boss'?2.4:1);
  if(e.frozen>0){ex={c:tmpC.set('#6fc8ff'),i:0.4};if(R()<dt*8)sparkFx(e.x*S,e.y*S,0.5*s,'#bfeaff',1,0.3,{g:1,up:0.4,life:0.5,jit:0.4*s,len:0.4});}
  else if(e.enraged){ex={c:tmpC.set('#ff2a1a'),i:0.25+0.15*Math.sin(now*10)};if(R()<dt*20)sparkFx(e.x*S+(R()-0.5)*0.6*s,e.y*S+(R()-0.5)*0.6*s,0.1,'#ff5a2a',1,0.5,{g:-2,up:2,life:0.7,len:0.5});}
  else if(e.type==='boss'&&(e.phase|0)>=2){ex={c:tmpC.set(e.phase>=3?'#ff3a2a':'#ff8a3a'),i:(e.phase>=3?0.16:0.09)+0.05*Math.sin(now*5)};if(R()<dt*(e.phase>=3?12:5))sparkFx(e.x*S+(R()-0.5)*0.5*s,e.y*S+(R()-0.5)*0.5*s,0.2,'#ff7a3a',1,0.4,{g:-1.5,up:1.6,life:0.8,len:0.4});}
  if(e.shielded>0){const m=fxMesh('sh'+(e.id!=null?e.id:e.x),()=>new THREE.Mesh(new THREE.IcosahedronGeometry(1,3),softGlowMat(0.8,'#9fd0ff')));m.position.set(e.x*S,0.5*s,e.y*S);m.scale.setScalar(0.5*s);m.material.uniforms.opacity.value=0.22+0.1*Math.sin(now*8);}
  if(e.type==='boss'&&e.enraged){const m=fxMesh('en'+(e.id!=null?e.id:e.x),()=>{const mm=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:glowTex(),color:new THREE.Color('#ff2a1a').multiplyScalar(0.8),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));return mm;});m.position.set(e.x*S,0.03,e.y*S);m.scale.set(3.2*s,1,3.2*s);}
  return ex;
}
/* ---------- telegraphs: ring (donut) and cross ---------- */
function artTele(e,blink){
  const k=clamp(1-e.tele/(e.teleDur||0.6),0,1),R2=(e.teleR||90)*S,pul=blink?1:0.75,col=e.mini?(e.tint||'#ff5d8f'):'#ff3b2b',key='tk'+e.teleKind;
  let st=TELE_KEY.get(e);if(!st||st.kind!==key+(e.teleN||4)){st={kind:key+(e.teleN||4)};TELE_KEY.set(e,st);}
  const m=fxMesh(st,()=>{const grp=new THREE.Group(),mk=(g,o)=>{const mat=MAT.fxAdd();mat.color.set(col);mat.opacity=o;const mm=new THREE.Mesh(g,mat);grp.add(mm);return mm;};
    if(e.teleKind==='ring'){const r0=clamp((e.teleR0||0)/(e.teleR||1),0.05,0.95);grp.userData={zone:mk(new THREE.RingGeometry(r0,1,64).rotateX(-Math.PI/2),0.1),fill:mk(new THREE.RingGeometry(r0,1,64).rotateX(-Math.PI/2),0.35),e1:mk(new THREE.RingGeometry(0.97,1,64).rotateX(-Math.PI/2),0.9),e0:mk(new THREE.RingGeometry(r0,r0+0.03,64).rotateX(-Math.PI/2),0.9),r0};}
    else{const n=e.teleN===8?8:4,w=Math.max(0.4,(e.teleW||e.r*2||24)*S),arms=[],fills=[];
      for(let i=0;i<n;i++){const a=i*Math.PI*2/n,z=mk(new THREE.PlaneGeometry(1,w).rotateX(-Math.PI/2).translate(0.5,0,0),0.1);z.rotation.y=-a;arms.push(z);const f=mk(new THREE.PlaneGeometry(1,w*0.8).rotateX(-Math.PI/2).translate(0.5,0,0),0.4);f.rotation.y=-a;fills.push(f);}
      grp.userData={arms,fills};}
    return grp;});
  m.position.set(e.x*S,0.05,e.y*S);m.rotation.y=-(e.teleA||0);const U=m.userData;
  if(e.teleKind==='ring'){m.scale.set(R2,1,R2);U.fill.material.opacity=(0.12+0.45*k*k)*pul;U.e1.material.opacity=U.e0.material.opacity=(0.5+0.45*k)*pul;U.zone.material.opacity=0.06+0.1*k;}
  else{for(const z of U.arms)z.scale.x=R2;for(const f of U.fills){f.scale.x=Math.max(0.01,R2*k);f.material.opacity=(0.25+0.4*k)*pul;}}
}
/* line / donut zones and lingering pools (G.zones with shape / linger) */
function artZone(z,now){
  const lingering=z.linger>0&&z.t>=(z.dur||1),col=z.col||(z.kind==='fire'?'#ff6a2a':z.kind==='ice'?'#7fd8ff':z.kind==='beam'?'#ffe9a8':'#ff3b3b');
  const m=fxMesh(z,()=>{const grp=new THREE.Group(),mk=(g,o)=>{const mat=MAT.fxAdd();mat.color.set(col);mat.opacity=o;const mm=new THREE.Mesh(g,mat);grp.add(mm);return mm;};
    if(z.shape==='line'){const w=Math.max(0.3,(z.w||24)*S),L=Math.max(0.3,(z.len||z.r||60)*S);grp.userData={zone:mk(new THREE.PlaneGeometry(L,w).rotateX(-Math.PI/2).translate(L/2,0,0),0.1),fill:mk(new THREE.PlaneGeometry(L,w*0.86).rotateX(-Math.PI/2).translate(L/2,0,0),0.3),L};}
    else if(z.shape==='donut'){const r0=clamp((z.r0||0)/(z.r||1),0.05,0.95);grp.userData={zone:mk(new THREE.RingGeometry(r0,1,64).rotateX(-Math.PI/2),0.1),fill:mk(new THREE.RingGeometry(r0,1,64).rotateX(-Math.PI/2),0.3),edge:mk(new THREE.RingGeometry(0.96,1,64).rotateX(-Math.PI/2),0.8)};}
    else{grp.userData={zone:mk(new THREE.CircleGeometry(1,40).rotateX(-Math.PI/2),0.1),fill:mk(new THREE.CircleGeometry(1,40).rotateX(-Math.PI/2),0.3),edge:mk(new THREE.RingGeometry(0.94,1,48).rotateX(-Math.PI/2),0.7)};}
    if(z.kind==='beam'){const bm=new THREE.MeshBasicMaterial({map:beamTex(),color:new THREE.Color(col),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false,opacity:0});const b=new THREE.Mesh(new THREE.CylinderGeometry(1,1,6,24,1,true).translate(0,3,0),bm);grp.add(b);grp.userData.beam=b;}
    return grp;});
  const U=m.userData,k=clamp(z.t/(z.dur||1),0,1),pul=0.8+0.2*Math.sin(now*14+z.x),R0=(z.r||24)*S;
  m.position.set(z.x*S,0.05,z.y*S);m.rotation.y=-(z.a||0);
  if(z.shape==='line'){U.fill.scale.x=lingering?1:Math.max(0.01,k);}else{m.scale.set(R0,1,R0);if(!lingering&&U.fill)U.fill.scale.set(Math.max(0.01,k),1,Math.max(0.01,k));}
  if(lingering){const p=0.75+0.25*Math.sin(now*5+z.x);U.fill.scale.set(1,1,1);U.fill.material.opacity=0.32*p;U.zone.material.opacity=0.12;if(U.edge)U.edge.material.opacity=0.35*p;
    if(R()<0.25)sparkFx(z.x*S+(R()-0.5)*R0,z.y*S+(R()-0.5)*R0,0.05,col,1,0.4,{g:-2,up:1.5,life:0.6,len:0.4});}
  else{U.fill.material.opacity=(0.15+0.45*k*k)*pul;U.zone.material.opacity=0.06+0.1*k;if(U.edge)U.edge.material.opacity=(0.4+0.5*k)*pul;
    if(z.done&&!U.fired){U.fired=true;flashFx(z.x*S,z.y*S,0.25,col,R0*0.6,0.18);sparkFx(z.x*S,z.y*S,0.1,col,12,1.6,{life:0.35,up:2,len:0.6});if(z.kind==='quake')artCrack(z.x*S,z.y*S,R0,0.9);}}
  if(U.beam){U.beam.scale.set(R0*0.9,1,R0*0.9);U.beam.material.opacity=lingering?0.6:(k>0.85?(k-0.85)/0.15:0.08*k);}
}
/* ground crack decal (quake / slam) */
function crackTex(){if(ART.crackTex)return ART.crackTex;ART.crackTex=paintTex(256,256,(g,w,h)=>{const r=mulberry32(42);g.clearRect(0,0,w,h);g.strokeStyle='rgba(255,255,255,1)';g.lineCap='round';
  for(let i=0;i<11;i++){let x=w/2,y=h/2,a=i/11*Math.PI*2+r()*0.4;g.lineWidth=3.2;g.beginPath();g.moveTo(x,y);for(let s=0;s<9;s++){a+=(r()-0.5)*0.7;const l=8+r()*10;x+=Math.cos(a)*l;y+=Math.sin(a)*l;g.lineTo(x,y);g.lineWidth=Math.max(0.6,3.2-s*0.35);}g.stroke();}});return ART.crackTex;}
function artCrack(x,z,r,dur){const key={};const o={x,z,r,t:0,dur:dur||1};ART.cracks=ART.cracks||[];if(ART.cracks.length<10)ART.cracks.push(o);}
function artStepCracks(dt){if(!ART.cracks)return;ART.cracks=ART.cracks.filter(c=>{c.t+=dt;const m=fxMesh(c,()=>new THREE.Mesh(new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:crackTex(),color:new THREE.Color('#ff7a2a'),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false})));
  m.position.set(c.x,0.03,c.z);m.scale.set(c.r,1,c.r);const f=1-c.t/c.dur;m.material.color.set('#ff7a2a').multiplyScalar(Math.max(0,f*f)*1.4);if(c.t>=c.dur){m.userData.seen=false;return false;}return true;});}
/* ---------- skill effects (G.casts) ---------- */
function artCast(c,now,dt){
  const x=c.x*S,z=c.y*S,r=(c.r||40)*S,k=clamp(c.t/(c.dur||0.5),0,1),col=c.col||'#ffd166',first=!c._art;c._art=1;
  switch(c.k){
    case 'whirl':{if(first){ringFx(x,z,0.08,col,r,0.4,0.3);sparkFx(x,z,0.6,col,16,2.4,{life:0.35,len:0.9});}
      const m=fxMesh(c,()=>{const mat=MAT.fxAdd();mat.color.set(col);return new THREE.Mesh(new THREE.RingGeometry(0.7,1,48,1,0,2.4).rotateX(-Math.PI/2),mat);});
      m.position.set(x,0.55,z);m.scale.set(r,1,r);m.rotation.y=-k*Math.PI*4;m.material.opacity=0.8*(1-k*k);break;}
    case 'ward':{if(first){flashFx(x,z,0.7,'#ffd166',r*0.7,0.35);ringFx(x,z,0.06,'#ffd166',r,0.5,0.2);sparkFx(x,z,0.5,'#ffe9a8',20,1.2,{g:-2,up:2,life:0.8,len:0.5});}
      const m=fxMesh(c,()=>new THREE.Mesh(new THREE.IcosahedronGeometry(1,3),softGlowMat(0.8,'#ffd166')));m.position.set(x,0.2,z);m.scale.setScalar(Math.max(0.05,r*(0.3+0.7*k)));m.material.uniforms.opacity.value=0.9*(1-k);break;}
    case 'volley':{const tx=(c.tx!=null?c.tx:c.x)*S,tz=(c.ty!=null?c.ty:c.y)*S;
      const m=fxMesh(c,()=>{const mat=MAT.fxAdd();mat.color.set(col||'#ffe0a0');return new THREE.Mesh(new THREE.RingGeometry(0.95,1,48).rotateX(-Math.PI/2),mat);});m.position.set(tx,0.05,tz);m.scale.set(r,1,r);m.material.opacity=0.6*(1-k);
      for(let i=0;i<3;i++)if(R()<dt*40&&sparks.length<MAXSP){const a=R()*6.28,d=Math.sqrt(R())*r;sparks.push({x:tx+Math.cos(a)*d-0.6,y:3.2,z:tz+Math.sin(a)*d-0.3,vx:1.2,vy:-9,vz:0.6,life:0.33,max:0.33,c:tmpC.set('#fff0c8').clone(),g:6,len:3});}
      if(R()<dt*20){const a=R()*6.28,d=Math.sqrt(R())*r;sparkFx(tx+Math.cos(a)*d,tz+Math.sin(a)*d,0.05,'#d8c8a0',3,0.8,{life:0.25,len:0.5});}break;}
    case 'fan':{if(first)flashFx(x,z,0.6,col,0.4,0.12);break;}
    case 'nova':{if(first){ringFx(x,z,0.08,'#9fe3ff',r,c.dur||0.5,0.3);ringFx(x,z,0.5,'#e8f8ff',r*0.8,(c.dur||0.5)*0.8,0.2);flashFx(x,z,0.5,'#bfeaff',0.8,0.2);}
      if(R()<0.8){const a=R()*6.28,d=r*k;sparkFx(x+Math.cos(a)*d,z+Math.sin(a)*d,0.3,'#cfefff',2,1.2,{life:0.4,len:0.8,up:0.6});}break;}
    case 'flurry':{const tx=(c.tx!=null?c.tx:c.x)*S,tz=(c.ty!=null?c.ty:c.y)*S;if(first){for(let i=0;i<=6;i++){const f=i/6;flashFx(x+(tx-x)*f,z+(tz-z)*f,0.6,'#8a5cff',0.35,0.35+f*0.2);}}
      if(R()<0.7){const f=R();sparkFx(x+(tx-x)*f,z+(tz-z)*f,0.5,'#6b3cff',2,0.6,{life:0.4,len:0.6});}break;}
    case 'palm':{if(first){const a=c.a||0;for(let i=0;i<5;i++){const aa=a+(i-2)*0.22,d=r*(0.45+0.12*(i%2));const px=x+Math.cos(aa)*d,pz=z+Math.sin(aa)*d;flashFx(px,pz,0.5,'#ffd166',0.4,0.3);ringFx(px,pz,0.05,'#ffd166',0.6,0.35,0.1);}sparkFx(x,z,0.6,'#ffe9a8',14,2.2,{life:0.3,len:0.8});}break;}
    case 'chi':{if(first){ringFx(x,z,0.06,'#9eff8a',r,c.dur||0.6,0.3);ringFx(x,z,0.4,'#ffe08a',r*0.85,(c.dur||0.6)*0.9,0.2);flashFx(x,z,0.6,'#c8ffb0',0.6,0.3);}
      if(R()<0.5)sparkFx(x+(R()-0.5)*r,z+(R()-0.5)*r,0.1,'#b8ff9a',1,0.4,{g:-2,up:2,life:0.7,len:0.5});break;}
    case 'raise':{const m=fxMesh(c,()=>{const mat=MAT.fxAdd();mat.color.set('#5dff9a');return new THREE.Mesh(new THREE.RingGeometry(0.9,1,48).rotateX(-Math.PI/2),mat);});m.position.set(x,0.05,z);m.scale.set(r,1,r);m.material.opacity=0.7*(1-k);
      if(first)flashFx(x,z,0.2,'#5dff9a',r*0.5,0.4);if(R()<0.6)sparkFx(x+(R()-0.5)*r,z+(R()-0.5)*r,0.05,'#e8e2d0',2,0.8,{g:4,up:2.5,life:0.6,len:0.6});break;}
    case 'quake':{if(first){artCrack(x,z,r,c.dur||1);ringFx(x,z,0.06,'#c8945a',r,0.5,0.2);flashFx(x,z,0.3,'#ff9a5a',r*0.4,0.2);sparkFx(x,z,0.1,'#8a7258',26,2.4,{g:9,up:2.2,life:0.7,len:0.6});}break;}
    default:{if(first){ringFx(x,z,0.06,col,r,0.45,0.2);flashFx(x,z,0.5,col,0.4,0.2);}}
  }
}
/* sealed arena gates: a glowing rune barrier over every closed gate tile */
let runeTexC=null;
function runeTex(){if(runeTexC)return runeTexC;runeTexC=paintTex(128,256,(g,w,h)=>{const r=mulberry32(7);g.fillStyle='#000';g.fillRect(0,0,w,h);const gr=g.createLinearGradient(0,h,0,0);gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,w,h);
  g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=2.5;for(let i=0;i<6;i++){const cx=20+r()*88,cy=30+i*36+r()*10;g.beginPath();g.arc(cx,cy,7+r()*5,0,Math.PI*2);g.stroke();g.beginPath();g.moveTo(cx-10,cy);g.lineTo(cx+10,cy+(r()-0.5)*10);g.stroke();}});return runeTexC;}
function artGates(now){
  const A=G.adv,sealed=A&&A.arenas&&A.arenas.some(a=>a.sealed);
  if(!sealed){if(ART.gates)ART.gates.count=0;return;}
  if(!ART.gates){ART.gates=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,WALL_H+0.3).translate(0,(WALL_H+0.3)/2,0),new THREE.MeshBasicMaterial({map:runeTex(),color:new THREE.Color('#ff5a3a'),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}),128);ART.gates.frustumCulled=false;scene.add(ART.gates);}
  let n=0;for(const d of G.doorTiles){if(!d.gate||grid[d.t]!==2||n>=128)continue;const x=(d.t%N)+0.5,z=((d.t/N)|0)+0.5;dummy.position.set(x,0,z);dummy.rotation.set(0,d.orient==='h'?Math.PI/2:0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();ART.gates.setMatrixAt(n++,dummy.matrix);}
  ART.gates.count=n;ART.gates.instanceMatrix.needsUpdate=true;ART.gates.material.opacity=0.6+0.25*Math.sin(now*4);
}
/* weapon racks in side rooms */
function artRacks(){ART.racksBuilt=true;const R0=G.layout.racks;if(!R0||!R0.length)return;
  const g=merge([bx(0.08,1.1,0.08,'#3a2a1c',-0.55,0.55,0),bx(0.08,1.1,0.08,'#3a2a1c',0.55,0.55,0),bx(1.24,0.07,0.08,'#4a3624',0,0.95,0),bx(1.24,0.07,0.08,'#4a3624',0,0.45,0),bx(1.3,0.12,0.5,'#2e2a26',0,0.06,0)]);
  const kb=kitBox('rack',1.32,g),m=new THREE.InstancedMesh(kb[0],kb[1],R0.length);R0.forEach((r,i)=>{dummy.position.set(r.x*S,0,r.y*S);dummy.rotation.set(0,r.rot||0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});m.castShadow=m.receiveShadow=true;levelGroup.add(m);}

/* ---------- ground loot: beams by rarity and name labels ---------- */
function beamMat(col){if(!ART.beamMat.has(col)){const m=new THREE.MeshBasicMaterial({map:beamTex(),color:new THREE.Color(col),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});m.userData.shared=true;ART.beamMat.set(col,m);}return ART.beamMat.get(col);}
function labelTex(text,col){const key=text+'|'+col;if(ART.labels.has(key))return ART.labels.get(key);
  const c=document.createElement('canvas'),g=c.getContext('2d'),fs=30;g.font=`700 ${fs}px "Cormorant Garamond", Georgia, serif`;const w=Math.min(512,Math.ceil(g.measureText(text).width)+34);c.width=w;c.height=48;
  g.fillStyle='rgba(6,5,4,.78)';g.fillRect(0,4,w,40);g.strokeStyle=hexA(col,0.65);g.lineWidth=2;g.strokeRect(1,5,w-2,38);
  g.font=`700 ${fs}px "Cormorant Garamond", Georgia, serif`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=col;g.fillText(text,w/2,25);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.userData.aspect=w/48;ART.labels.set(key,t);return t;}
function lootInfo(p){const kind=p.kind;
  if(kind==='weapon'){const w=p.w||{};const rar=p.rarity!=null?p.rarity:(w.rarity|0);return {name:w.name||p.name||'Weapon',col:rarCol(rar),rar,beam:true};}
  if(kind==='item'){const it=p.item!=null&&typeof ITEM_BY_ID!=='undefined'?ITEM_BY_ID[p.item]:null;const rar=it?it.rarity:(p.rarity|0);return {name:it?it.name:(p.name||'Artifact'),col:p.col||rarCol(rar,true),rar,beam:true};}
  if(kind==='potion')return {name:'Health Potion',col:'#ff6070',rar:0};if(kind==='mana')return {name:'Mana Potion',col:'#6fa0ff',rar:0};return null;}
/* adds beam + label to a pickup group (called from pickupMesh) */
function artLoot(grp,p){const info=lootInfo(p);if(!info)return;
  if(info.beam&&(info.rar|0)>=1){const r=clamp(info.rar|0,1,3),hgt=[0,2.2,3.8,6.5][r],w=[0,0.55,0.75,1.1][r],b=new THREE.Mesh(ART.beamGeo||(ART.beamGeo=new THREE.CylinderGeometry(0.1,0.17,1,16,1,true).translate(0,0.5,0)),beamMat(info.col));b.scale.set(w,hgt,w);b.renderOrder=4;grp.add(b);grp.userData.beam=b;}
  const t=labelTex(info.name,info.col),sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,depthWrite:false,transparent:true,fog:false,toneMapped:false}));const hh=0.19;sp.scale.set(hh*t.userData.aspect,hh,1);sp.position.y=0.78;sp.renderOrder=10;grp.add(sp);grp.userData.label=sp;
}
function artLootStep(m,p,now){const U=m.userData;if(!U.label)return;let d=1e9;for(const q of camUse){const dd=(q.x-m.position.x)**2+(q.z-m.position.z)**2;if(dd<d)d=dd;}d=Math.sqrt(d);
  const vis=d<11;U.label.visible=vis;if(vis)U.label.material.opacity=clamp((11-d)/3,0,1);if(U.beam)U.beam.material.opacity=0.5+0.15*Math.sin(now*3+m.position.x);}
/* the weapon itself on the floor */
function artWeaponBody(body,p){const key=p.key||(p.w&&p.w.key),rar=p.rarity!=null?p.rarity:(p.w&&p.w.rarity)|0;const w=weapModel(key,rar);
  if(!w){/* no mesh for this key (fists): a pair of glowing wraps */const col=new THREE.Color(rarCol(rar));for(const sx of [-0.09,0.09]){const c=new THREE.Mesh(GEO.itemOrb,new THREE.MeshBasicMaterial({color:col.clone().multiplyScalar(1.8),toneMapped:false}));c.scale.set(0.7,0.55,0.9);c.position.set(sx,0.3,0);body.add(c);const r=new THREE.Mesh(GEO.itemRing,new THREE.MeshBasicMaterial({color:col.clone().multiplyScalar(1.3),toneMapped:false}));r.scale.setScalar(0.45);r.position.set(sx,0.3,0);r.rotation.y=Math.PI/2;body.add(r);}return true;}
  const b=new THREE.Box3().setFromObject(w),k=0.75/Math.max(0.05,b.max.y-b.min.y,b.max.x-b.min.x,b.max.z-b.min.z);w.scale.setScalar(Math.min(1.2,k));w.rotation.z=Math.PI/2*0.85;w.position.y=0.18;body.add(w);return true;}
/* is this hero fighting a boss or champion (camera pulls back to frame the arena) */
function artArenaNear(h){if(G.phase==='menu')return false;const A=G.adv;
  for(const e of G.enemies){if(e.dead||!(e.type==='boss'||e.mini))continue;if(!e.active&&!(A&&A.arenas&&A.arenas.some(a=>a.e===e&&a.sealed)))continue;if((e.x-h.x)**2+(e.y-h.y)**2<(16*T)**2)return true;}
  return false;}
