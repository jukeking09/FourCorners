/* ---------- glTF models (CC0 KayKit packs) and post-processing ---------- */
const ASSET={clips:{hero:{},skel:{}},prop:{}};let assetsReady=false;const ADV_CULL_ACC=true;
const CHAR_FILES=['knight','ranger','mage','rogue','barbarian','monk','necro','sk_minion','sk_rogue','sk_warrior','sk_mage','ghoul','demon'];
const MODEL_FILES=[...CHAR_FILES,'anim_hero','anim_skel','props','weapons'];
function toFloatGeo(src,mx){
  const g=new THREE.BufferGeometry();
  for(const [name,a] of Object.entries(src.attributes)){
    if(name!=='position'&&name!=='normal'&&name!=='uv')continue;
    const n=a.count,s=a.itemSize,out=new Float32Array(n*s);
    for(let i=0;i<n;i++)for(let c=0;c<s;c++)out[i*s+c]=a.getComponent(i,c);
    g.setAttribute(name,new THREE.BufferAttribute(out,s));
  }
  if(src.index)g.setIndex(Array.from(src.index.array));
  if(mx)g.applyMatrix4(mx);
  if(!g.attributes.normal)g.computeVertexNormals();
  return g;
}
/* KayKit models share one small gradient atlas: keep it crisp (no bleeding between swatches) but light it like paint */
function lambertFrom(m){if(m.userData.kitGame)return m;const t=m.map;if(t){t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapLinearFilter;}return grimMat(litMat({map:t||null,color:t?0xffffff:(m.color||0xffffff),roughness:0.82}),0.55,0.72);}
/* bake a prop node (with all its meshes) into one geometry, scaled so its largest side is `size` and its base sits at y=0 */
/* wall-mounted variant: scale k (KayKit units), keep the height, back side flush at z=0 so it sits on a wall face; y0 lifts it */
function bakeMount(name,k,y0){const b=bakeProp(name,1,true);if(!b)return null;const g=b.geo;g.computeBoundingBox();const bb=g.boundingBox;g.translate(-(bb.min.x+bb.max.x)/2,0,-bb.min.z);g.scale(k,k,k);g.translate(0,y0,0);g.computeBoundingSphere();return b;}
function bakeProp(name,size,raw){
  const kr=ASSET.prop[name];if(kr&&KIT.on){const g=kitGeo(kr);g.computeBoundingBox();const b=g.boundingBox,sz=Math.max(b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z)||1,k=size/sz;if(!raw){g.translate(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);g.scale(k,k,k);}g.computeBoundingBox();g.computeBoundingSphere();return {geo:g,mat:ASSET.propMat};}
  const root=ASSET.prop[name];if(!root)return null;root.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),geos=[];let mat=null;
  root.traverse(o=>{if(o.isMesh){const m=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);geos.push(toFloatGeo(o.geometry,m));mat=mat||o.material;}});
  const merged=new THREE.BufferGeometry(),pos=[],nor=[],uv=[];
  for(const g0 of geos){const g=g0.index?g0.toNonIndexed():g0;pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);if(g.attributes.uv)uv.push(...g.attributes.uv.array);else for(let i=0;i<g.attributes.position.count;i++)uv.push(0,0);}
  merged.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));merged.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));merged.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  merged.computeBoundingBox();const b=merged.boundingBox,sz=Math.max(b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z)||1,k=size/sz;
  if(!raw){merged.translate(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);merged.scale(k,k,k);}merged.computeBoundingSphere();
  return {geo:merged,mat:ASSET.propMat||(ASSET.propMat=lambertFrom(mat))};
}
async function loadAssets(onProgress){
  const L=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);let done=0;
  if(onProgress)onProgress(0.05);
  const data=(await import('./models_data.js')).default;
  await kitLoad({a:b64(data.tex_detail_a),n:b64(data.tex_detail_n)});await kitLevelImgs(data);kitEnv(renderer);
  for(const f of MODEL_FILES){
    const s=atob(data[f]),bytes=new Uint8Array(s.length);for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);
    const gl0=ASSET[f]=await L.parseAsync(bytes.buffer,'');await kitLods(gl0);done++;if(onProgress)onProgress(0.1+0.9*done/MODEL_FILES.length);
  }
  for(const c of ASSET.anim_hero.animations)ASSET.clips.hero[c.name]=c;
  for(const c of ASSET.anim_skel.animations)ASSET.clips.skel[c.name]=c;
  for(const n of ASSET.props.scene.children)ASSET.prop[n.name]=n;
  ASSET.weap={};if(ASSET.weapons)for(const n of ASSET.weapons.scene.children)ASSET.weap[n.name]=n;
  const cm=kitGameMat({char:1});for(const f of CHAR_FILES){ASSET[f].scene.userData.h=2.4;ASSET[f].scene.traverse(o=>{if(o.isMesh)o.material=cm;});}
  ASSET.propMat=kitGameMat();ASSET.weapSrc=kitGameMat({char:1});
  for(const n of Object.values(ASSET.weap))n.traverse(o=>{if(o.isMesh)o.material=ASSET.weapSrc;});
  assetsReady=true;kitSwap();
}
/* character material: painted look plus a rim light (backlit edge) shared by every actor through one uniform */
const RIM={value:new THREE.Color(0x9ec5ff)};
function rimHook(sh){sh.uniforms.uRim=(this&&this.userData&&this.userData.rim)||RIM;sh.fragmentShader='uniform vec3 uRim;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+GRIM_GLSL(0.6,0.8)).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float rf=1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0);totalEmissiveRadiance+=uRim*(rf*rf*rf)*1.4;}');gfxPatch(sh,GFX_CHARF,this);}
const GFX_CHARF={gi:2,sss:'skin'};
function charMat(m){if(m.userData.kitGame)return kitClone(m);const t=m.map;if(t){t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapLinearFilter;}
  const mat=litMat({map:t||null,color:t?0xffffff:(m.color||0xffffff),roughness:0.62,metalness:0.08});addRim(mat);return mat;}
function addRim(mat){mat.onBeforeCompile=rimHook;mat.customProgramCacheKey=rimKey;return mat;}
function rimKey(){return 'rim2|'+gfxKey(GFX_CHARF);}
function cloneCharMat(src){if(src.userData.kitGame)return kitClone(src,{rim:1});const m=src.clone();m.userData={rim:{value:RIM.value.clone()}};m.onBeforeCompile=rimHook;m.customProgramCacheKey=rimKey;return m;}
/* actor kinds: model file, rig (which clip set), height in world units, weapon prop for the right hand */
const ACTOR={
  knight:{f:'knight',rig:'hero',h:0.86},monk:{f:'monk',rig:'hero',h:0.86},necro:{f:'necro',rig:'skel',h:0.88,w:'w_staff'},minion:{f:'sk_minion',rig:'skel',h:0.6,w:'w_blade'},ranger:{f:'ranger',rig:'hero',h:0.84},mage:{f:'mage',rig:'hero',h:0.9},rogue:{f:'rogue',rig:'hero',h:0.82},
  grunt:{f:'sk_minion',rig:'skel',h:0.72,w:'w_blade'},shooter:{f:'sk_rogue',rig:'skel',h:0.74,w:'w_crossbow'},elite:{f:'sk_warrior',rig:'skel',h:1.05,w:'w_axe'},
  boss0:{f:'barbarian',rig:'hero',h:1.7,w:'w_axe'},boss1:{f:'sk_mage',rig:'skel',h:1.75,w:'w_staff'},boss2:{f:'sk_warrior',rig:'skel',h:1.8,w:'w_axe'},boss3:{f:'sk_rogue',rig:'skel',h:1.75,w:'w_crossbow'},boss4:{f:'knight',rig:'hero',h:1.8,w:'w_sword2'},boss5:{f:'mage',rig:'hero',h:1.85,w:'w_staff'},boss6:{f:'demon',rig:'hero',h:2.05,w:'w_axe'},
};
/* enemy models named by the simulation (e.model); heights scale from the grunt (e.scale) */
const MODEL_DEF={sk_minion:{rig:'skel',w:'w_blade'},sk_rogue:{rig:'skel',w:'w_crossbow'},sk_warrior:{rig:'skel',w:'w_axe'},sk_mage:{rig:'skel',w:'w_staff'},barbarian:{rig:'hero',w:'w_axe'},knight:{rig:'hero',w:'w_sword1'},mage:{rig:'hero',w:'w_staff'},rogue:{rig:'hero',w:'w_dagger'},ranger:{rig:'hero',w:'w_crossbow'},ghoul:{rig:'skel'},demon:{rig:'hero',w:'w_axe'}};
function enemyDef(e,fl){const d=enemyDef0(e,fl);
  /* half of the plain skeletons are flesh-eating ghouls instead (looks only) */
  if(d.f==='sk_minion'&&!e.mini&&((e.id!=null?e.id:Math.round(e.hx||e.x))%5)<2)return {...d,f:'ghoul',w:null};return d;}
function enemyDef0(e,fl){
  const base=e.type==='boss'?ACTOR['boss'+fl]:ACTOR[e.type];
  if(e.model&&MODEL_DEF[e.model]&&ASSET[e.model]){const d=MODEL_DEF[e.model];return {f:e.model,rig:d.rig,w:d.w,h:e.scale?0.72*e.scale:(base?base.h:0.72)};}
  if(base)return e.scale&&e.type!=='boss'?{...base,h:0.72*e.scale}:base;
  return {...ACTOR.grunt,h:0.72*(e.scale||1)};
}
const ATTACK_CLIP={knight:'1H_Melee_Attack_Slice_Diagonal',ranger:'2H_Ranged_Shoot',mage:'Spellcast_Shoot',rogue:'Throw',monk:'Unarmed_Melee_Attack_Punch_A',necro:'Spellcast_Shoot'};
const _bb=new THREE.Box3();
function floatAttr(a,T){const n=a.count,s=a.itemSize,o=new T(n*s);for(let i=0;i<n;i++)for(let c=0;c<s;c++)o[i*s+c]=a.getComponent(i,c);return new THREE.BufferAttribute(o,s);}
function mergeSkinned(root){
  const parts=[];root.traverse(o=>{if(o.isSkinnedMesh)parts.push(o);});
  if(parts.length<2)return;
  const r=parts[0],rb=r.skeleton.bones;
  const ok=parts.every(p=>p.parent===r.parent&&p.matrix.equals(r.matrix)&&p.bindMatrix.equals(r.bindMatrix)&&p.skeleton.bones.length===rb.length&&p.skeleton.bones.every((b,i)=>b===rb[i]&&p.skeleton.boneInverses[i].equals(r.skeleton.boneInverses[i])));
  if(!ok){console.warn('Could not merge character parts');return;}
  const geos=parts.map(p=>{const s=p.geometry,g=new THREE.BufferGeometry();
    g.setAttribute('position',floatAttr(s.attributes.position,Float32Array));
    if(s.attributes.normal)g.setAttribute('normal',floatAttr(s.attributes.normal,Float32Array));
    g.setAttribute('uv',s.attributes.uv?floatAttr(s.attributes.uv,Float32Array):new THREE.BufferAttribute(new Float32Array(s.attributes.position.count*2),2));
    g.setAttribute('skinIndex',floatAttr(s.attributes.skinIndex,Uint16Array));g.setAttribute('skinWeight',floatAttr(s.attributes.skinWeight,Float32Array));
    g.setIndex(s.index?Array.from(s.index.array):null);return g;});
  const g=mergeGeometries(geos,false);if(!g){console.warn('Could not merge character parts');return;}
  if(!g.attributes.normal)g.computeVertexNormals();
  const m=new THREE.SkinnedMesh(g,r.material);m.name='Body';m.position.copy(r.position);m.quaternion.copy(r.quaternion);m.scale.copy(r.scale);
  r.parent.add(m);m.bind(r.skeleton,r.bindMatrix);for(const p of parts)p.parent.remove(p);
}
/* distant characters (and every one on Low) draw with the lighter index list */
function actorLod(a,d){const lo=gfxI()<1||d>(gfxI()>=2?9:6);if(a.lodOn===lo)return;a.lodOn=lo;a.obj.traverse(n=>{if(n.isSkinnedMesh){const g=n.userData.g0||(n.userData.g0=n.geometry);n.geometry=lo&&g.userData.lodG?g.userData.lodG:g;}});}
function makeActor(kind,tint){
  const A=typeof kind==='string'?ACTOR[kind]:kind,src=ASSET[A.f].scene,o=SkeletonUtils.clone(src);
  const base=src.userData.h||(src.userData.h=(()=>{const b=new THREE.Box3().setFromObject(src);return b.max.y-b.min.y||2.4;})());
  const mat=cloneCharMat(ASSET[A.f].scene.getObjectByProperty('isMesh',true).material);
  mat.transparent=true;mat.emissive=new THREE.Color(0);if(tint){mat.color.set(0xffffff).lerp(tmpC.set(tint),0.28);}
  o.traverse(n=>{if(n.isMesh){n.material=mat;if(n.isSkinnedMesh){if(!n.geometry.boundingSphere)n.geometry.computeBoundingSphere();const bs=n.geometry.boundingSphere.clone();bs.radius*=1.6;n.boundingSphere=bs;n.frustumCulled=true;}else n.frustumCulled=G.mapKind==='adv'||ADV_CULL_ACC;n.castShadow=true;if(A.hide&&A.hide.test(n.name))n.visible=false;}});
  o.scale.setScalar(A.h/base*1.05);
  let hand=null;o.traverse(n=>{if(!hand&&/handslot.?r/i.test(n.name))hand=n;});
  const wsrc=A.w&&(ASSET.prop[A.w]||ASSET.weap[{w_sword1:'sword_1handed',w_sword2:'sword_2handed',w_dagger:'dagger'}[A.w]]);
  if(wsrc&&hand){const w=wsrc.clone(true);w.position.set(0,0,0);w.traverse(n=>{if(n.isMesh){n.material=mat;n.castShadow=true;}});hand.add(w);}
  /* the blade: the first visible mesh in the right hand, from its grip to its tip (KayKit weapons point along +y) */
  let blade=null;
  if(hand){hand.traverse(n=>{if(blade||!n.isMesh||!n.visible)return;n.geometry.computeBoundingBox();const b=n.geometry.boundingBox;if(b.max.y-b.min.y>0.3)blade={node:n,b:new THREE.Vector3(0,Math.max(b.min.y,b.max.y*0.22),0),t:new THREE.Vector3(0,b.max.y,0)};});
    if(!blade)blade={node:hand,b:new THREE.Vector3(0,0,0),t:new THREE.Vector3(0,0.45,0)};}
  const grp=new THREE.Group(),lift=new THREE.Group();grp.add(lift);lift.add(o);
  const prop=artProportions(o,A,lift);
  const acc=[];o.traverse(n=>{if(n.isMesh&&!n.isSkinnedMesh&&n.visible)acc.push(n);});
  const a={acc,kind,rig:A.rig,grp,obj:o,mat,prop,hand,handL:(()=>{let l=null;o.traverse(n=>{if(!l&&/handslot.?l/i.test(n.name))l=n;});return l;})(),mixer:new THREE.AnimationMixer(o),cur:'',act:null,lockT:0,tint:tint?new THREE.Color(tint):null,blade,hitT:9,hitS:0,hx:0,hz:0,flashT:0,flashC:new THREE.Color(1,1,1),trail:null};
  const cb=['cape1','cape2','cape3'].map(n=>o.getObjectByName(n));if(cb.every(Boolean))a.cape={b:cb};
  grp.userData.actor=a;return a;
}
function play(a,name,o={}){
  const clip=ASSET.clips[a.rig][name]||ASSET.clips.hero[name]||ASSET.clips.skel[name];if(!clip)return false;
  if(a.cur===name&&!o.restart){if(o.speed)a.act.timeScale=o.speed;return true;}
  const next=a.mixer.clipAction(clip);next.reset();next.enabled=true;next.setEffectiveWeight(1);
  next.setLoop(o.once?THREE.LoopOnce:THREE.LoopRepeat,Infinity);next.clampWhenFinished=!!o.clamp;next.timeScale=o.speed||1;
  if(a.act&&a.act!==next)next.crossFadeFrom(a.act,o.fade!=null?o.fade:0.12,false);
  next.play();a.act=next;a.cur=name;a.lockT=o.once?(clip.duration/(o.speed||1))*(o.hold!=null?o.hold:0.9):0;a.atkClip=!!o.atk;return true;
}
const clipDur=n=>{const c=ASSET.clips.hero[n]||ASSET.clips.skel[n];return c?c.duration:0.8;};
/* per-frame pose on top of the clip: knockback lean away from the hit, and the hit flash */
const _lv=new THREE.Vector3();
function stepActor(a,dt,visible){a.lockT=Math.max(0,a.lockT-dt);if(!visible)return;a.mixer.update(dt);if(a.prop)artApplyProportions(a.prop);stepCape(a,dt);if(KIT.on){let d=1e9;const g=a.grp.position;for(const c of camUse){const q=Math.hypot(c.x-g.x,c.z-g.z);if(q<d)d=q;}actorLod(a,d);}
  a.hitT+=dt;const o=a.obj;
  if(a.hitT<0.6){const t=a.hitT,k=(t<0.05?t/0.05:Math.exp(-(t-0.05)*9))*a.hitS;o.rotation.x=-a.hz*k*0.42;o.rotation.z=a.hx*k*0.42;o.position.set(-a.hx*k*0.12,0,-a.hz*k*0.12);}
  else if(o.rotation.x||o.rotation.z){o.rotation.x=o.rotation.z=0;o.position.set(0,0,0);}
  a.flashT=Math.max(0,a.flashT-dt);
}
/* a hit from world point (sx,sz): lean away from it, flash, and (optionally) the flinch clip */
function hitReact(a,sx,sz,strength,clip){
  const g=a.grp;_lv.set(sx-g.position.x,0,sz-g.position.z);const l=_lv.length();
  if(l>1e-4){_lv.multiplyScalar(1/l);_lv.applyAxisAngle(_yAxis,-g.rotation.y);a.hx=_lv.x;a.hz=_lv.z;}else{a.hx=0;a.hz=1;}
  a.hitT=0;a.hitS=strength;a.flashT=0.13;
  if(clip&&!(a.atkClip&&a.lockT>0))play(a,clip,{once:true,restart:true,speed:1.7,hold:0.55,fade:0.04});
}
const _yAxis=new THREE.Vector3(0,1,0);
function applyFlash(a,base,extra){if(a.mat.userData.kitGame){const k0=a.flashT/0.13;if(k0>0){a.mat.emissive.copy(a.flashC);a.mat.emissiveIntensity=0.34*k0;return;}}const k=a.flashT/0.13;
  if(k>0){a.mat.emissive.copy(a.flashC);const m=a.flashMax||1.6;a.mat.emissiveIntensity=m<1?0.1+m*0.45*k:0.25+m*k;}
  else if(extra){a.mat.emissive.copy(extra.c);a.mat.emissiveIntensity=extra.i;}
  else{a.mat.emissive.setRGB(0,0,0);a.mat.emissiveIntensity=base||0;}}
/* the hero's animation state, picked each frame from the simulation */
function heroAnim(h,a,dt,moving){
  const atkFired=h.atkT>(a.lastAtk||0)+0.02;a.lastAtk=h.atkT;
  if(h.dashT>0||(h.shadowT>0&&!a.shadowSeen)){if(a.cur!=='Dodge_Forward')play(a,'Dodge_Forward',{once:true,speed:2.2,hold:0.7});a.shadowSeen=h.shadowT>0;return;}
  a.shadowSeen=h.shadowT>0;
  if(atkFired){a.atkN=(a.atkN||0)+1;let clip=ATTACK_CLIP[h.cls]||'1H_Melee_Attack_Chop';
    if(h.cls==='monk')clip=h.comboN===0?'Unarmed_Melee_Attack_Kick':(a.atkN%2?'Unarmed_Melee_Attack_Punch_A':'Unarmed_Melee_Attack_Punch_B');
    else if(CLASSES[h.cls]&&CLASSES[h.cls].atk==='melee'){const sw=a.lastSwing;clip=sw&&sw.heavy?'1H_Melee_Attack_Chop':(a.atkN%2?'1H_Melee_Attack_Slice_Diagonal':'1H_Melee_Attack_Slice_Horizontal');}
    const d=clipDur(clip),sw=a.lastSwing,want=sw&&sw.dur?sw.dur*1.6:1/h.stats.fireRate*0.9,sp=clamp(d/Math.max(0.2,want),1.1,3.2);
    play(a,clip,{once:true,restart:true,speed:sp,hold:0.78,fade:0.05,atk:true});return;}
  if(a.lockT>0)return;
  if(moving)play(a,'Running_A',{speed:clamp(h.stats.speed/100,0.8,1.5)});
  else if(h.finished&&!G.duel)play(a,'Cheer');
  else play(a,h.cls==='monk'?'Unarmed_Idle':'Idle');
}
/* enemy attack clips by the kind of attack the simulation started (e.atkKind) */
const ATK_KIND={melee:['1H_Melee_Attack_Chop',1.5],shoot:['1H_Ranged_Shoot',1.4],cast:['Spellcast_Shoot',1.3],slam:['2H_Melee_Attack_Chop',1.1],spin:['2H_Melee_Attack_Spin',1.2],charge:['Running_B',1.7],summon:['Spellcast_Summon',1.1],leap:['1H_Melee_Attack_Jump_Chop',1.2]};
function enemyAnim(e,a,dt,moving){
  const sk=a.rig==='skel',boss=e.type==='boss';
  if(e.active&&!a.woke){a.woke=true;if(sk&&!boss&&!e.mini){play(a,'Spawn_Ground_Skeletons',{once:true,speed:1.8,hold:0.8,fade:0});return;}}
  /* attack starts: the new event counter when the simulation has it, otherwise the telegraph */
  let atk=null;
  if(e.atkEvt!==undefined){if(a.atkSeen===undefined)a.atkSeen=e.atkEvt;if(e.atkEvt!==a.atkSeen){a.atkSeen=e.atkEvt;atk=e.atkKind||'melee';}}
  else{const tele=e.tele>0||(e.warn&&e.active);
    if(tele&&!a.teleSeen){a.teleSeen=true;atk=e.type==='shooter'?'shoot':boss?(e.nextPat===2?'summon':(sk?'spin':'slam')):(e.type==='elite'?'slam':'melee');}
    if(!tele)a.teleSeen=false;}
  if(atk){const k=ATK_KIND[atk]||ATK_KIND.melee;let clip=k[0];if(atk==='shoot'&&!sk)clip=a.kind&&a.kind.f==='ranger'?'2H_Ranged_Shoot':'1H_Ranged_Shoot';
    const sp=k[1]*(boss?0.85:1);play(a,clip,{once:atk!=='charge',restart:true,speed:sp,hold:0.85,fade:0.06,atk:true});if(atk==='charge')a.lockT=0.7;
    if(atk==='melee'||atk==='slam'||atk==='spin'||atk==='leap')a.trail={t:0,dur:clipDur(clip)/sp*0.8,col:tmpC.set(e.mini?'#ff7a5c':'#ff9a6a').getHex(),w:boss||e.mini?1.4:1,delay:0.12/sp};
    return;}
  if(a.lockT>0)return;
  if(!e.active){play(a,'Idle');return;}
  if(moving)play(a,e.type==='grunt'?'Running_C':(sk?'Walking_D_Skeletons':'Running_A'),{speed:e.type==='grunt'?1.1:1.2});
  else if(e.type==='grunt'&&e.atkEvt===undefined){const h=G.heroes[e.q];if(h&&Math.hypot(h.x-e.x,h.y-e.y)<e.r+h.r+10)play(a,'1H_Melee_Attack_Chop',{speed:1.3});else play(a,sk?'Idle_Combat':'Idle');}
  else play(a,sk?'Idle_Combat':'Idle');
}
/* ---------- weapon trails: a ribbon from the blade's grip to its tip, sampled every frame while a swing plays ---------- */
const TRAIL_N=30,TRAIL_LIFE=0.22,_tb=new THREE.Vector3(),_tt=new THREE.Vector3();const trailMeshes=[];
function makeTrailMesh(){const g=new THREE.BufferGeometry(),n=TRAIL_N*2;
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));
  const idx=[];for(let i=0;i<TRAIL_N-1;i++){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}g.setIndex(idx);g.setDrawRange(0,0);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false,toneMapped:false}));m.frustumCulled=false;m.renderOrder=5;trailMeshes.push(m);return m;}
function crPt(p0,p1,p2,p3,t,out){const t2=t*t,t3=t2*t;for(const k of ['x','y','z'])out[k]=0.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3);return out;}
const _c0=new THREE.Vector3(),_c1=new THREE.Vector3(),_tcol=new THREE.Color();
function stepTrail(a,dt){
  const T=a.trail;if(!a.samples)a.samples=[];const S=a.samples;
  for(const s of S)s.age+=dt;while(S.length&&S[0].age>TRAIL_LIFE)S.shift();
  if(T){T.t+=dt;if(T.t>T.dur)a.trail=null;
    else if(a.blade&&T.t>=(T.delay||0)){a.grp.updateMatrixWorld(true);const n=a.blade.node;_tb.copy(a.blade.b);_tt.copy(a.blade.t);n.localToWorld(_tb);n.localToWorld(_tt);
      /* push the tip out a little so the arc reads past the blade */
      _tt.sub(_tb).multiplyScalar(1.22).add(_tb);const pv=S[S.length-1],spd=pv&&dt>0?pv.t.distanceTo(_tt)/dt:0;
      /* brightness follows the blade speed: the wind-up stays faint, the cut itself flares */
      S.push({b:_tb.clone(),t:_tt.clone(),age:0,k:pv?Math.min(1,Math.max(0.08,(spd-1.2)/4)):0.1});if(S.length>14)S.shift();
      a.trailCol=T.col;a.trailW=T.w||1;}}
  if(!a.trailM){if(!S.length)return;a.trailM=makeTrailMesh();entGroup.add(a.trailM);}
  const m=a.trailM,g=m.geometry;if(S.length<2){g.setDrawRange(0,0);m.visible=false;return;}
  m.visible=true;const P=g.attributes.position.array,C=g.attributes.color.array,sub=Math.max(1,Math.floor((TRAIL_N-1)/(S.length-1)));let v=0;
  const base=_tcol.set(a.trailCol||0xffffff);
  for(let i=0;i<S.length-1&&v<TRAIL_N;i++){const p0=S[Math.max(0,i-1)],p1=S[i],p2=S[i+1],p3=S[Math.min(S.length-1,i+2)];
    for(let j=0;j<sub&&v<TRAIL_N;j++){const t=j/sub,age=p1.age+(p2.age-p1.age)*t,kk=(p1.k!=null?p1.k:1)+((p2.k!=null?p2.k:1)-(p1.k!=null?p1.k:1))*t;crPt(p0.b,p1.b,p2.b,p3.b,t,_c0);crPt(p0.t,p1.t,p2.t,p3.t,t,_c1);
      const f=Math.max(0,1-age/TRAIL_LIFE),fa=f*f*(a.trailW||1)*kk;
      /* the grip edge stays dim, the tip edge is hot and whitish */
      _c0.lerp(_c1,0.2);P[v*6]=_c0.x;P[v*6+1]=_c0.y;P[v*6+2]=_c0.z;P[v*6+3]=_c1.x;P[v*6+4]=_c1.y;P[v*6+5]=_c1.z;
      C[v*6]=base.r*fa*0.3;C[v*6+1]=base.g*fa*0.3;C[v*6+2]=base.b*fa*0.3;
      C[v*6+3]=Math.min(2,(base.r*0.7+0.5)*fa*2.2);C[v*6+4]=Math.min(2,(base.g*0.7+0.5)*fa*2.2);C[v*6+5]=Math.min(2,(base.b*0.7+0.5)*fa*2.2);v++;}}
  if(v<TRAIL_N){const l=S[S.length-1];P[v*6]=l.b.x+(l.t.x-l.b.x)*0.35;P[v*6+1]=l.b.y+(l.t.y-l.b.y)*0.35;P[v*6+2]=l.b.z+(l.t.z-l.b.z)*0.35;P[v*6+3]=l.t.x;P[v*6+4]=l.t.y;P[v*6+5]=l.t.z;const f=Math.max(0,1-l.age/TRAIL_LIFE)*(a.trailW||1)*(l.k!=null?l.k:1);for(let k=0;k<3;k++){C[v*6+k]=0.15*f*[base.r,base.g,base.b][k];C[v*6+3+k]=Math.min(2,([base.r,base.g,base.b][k]*0.7+0.5)*f*2.2);}v++;}
  g.attributes.position.needsUpdate=true;g.attributes.color.needsUpdate=true;g.setDrawRange(0,Math.max(0,(v-1)*6));
}
/* ---------- post-processing: split-screen aware scene pass, bloom, filmic tone mapping, painterly grade, vignette, SMAA, grain ---------- */
class ViewsPass extends Pass{constructor(){super('ViewsPass');this.needsSwap=false;this.vs=[];}
  render(renderer,inputBuffer){drawViews(this.renderToScreen?null:inputBuffer,this.vs);}}
/* split-tone grade: cool shadows, warm highlights, a soft S-curve and a touch of saturation, all in perceptual space */
const GRADE_FRAG=`uniform vec3 uShadow;uniform vec3 uHigh;uniform float uSplit;uniform float uSat;uniform float uCon;uniform float uLift;
void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
  vec3 g=pow(max(inputColor.rgb,0.0),vec3(1.0/2.2));float l=dot(g,vec3(0.2126,0.7152,0.0722));
  float hw=smoothstep(0.18,0.85,l);g+=((uShadow-0.5)*(1.0-hw)+(uHigh-0.5)*hw)*uSplit*(0.35+0.65*(1.0-abs(l-0.5)*1.2));
  g=pow(max(g,0.0),vec3(0.86));g=mix(g,g*g*(3.0-2.0*g),uCon);g=uLift+g*(1.0-uLift);
  float l2=dot(g,vec3(0.2126,0.7152,0.0722));g=mix(vec3(l2),g,uSat);
  outputColor=vec4(pow(clamp(g,0.0,1.0),vec3(2.2)),inputColor.a);}`;
class GradeEffect extends Effect{constructor(){super('GradeEffect',GRADE_FRAG,{uniforms:new Map([['uShadow',new THREE.Uniform(new THREE.Color(0.38,0.47,0.62))],['uHigh',new THREE.Uniform(new THREE.Color(0.66,0.55,0.4))],['uSplit',new THREE.Uniform(0.55)],['uSat',new THREE.Uniform(0.85)],['uCon',new THREE.Uniform(0.24)],['uLift',new THREE.Uniform(0.004)]])});}}
/* painterly smoothing: a small 4-sector Kuwahara filter flattens texture noise into brush-like patches, blended over the image (desktop only) */
const PAINT_FRAG=`uniform float uAmt;
void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
  vec3 m[4];vec3 s[4];for(int k=0;k<4;k++){m[k]=vec3(0.0);s[k]=vec3(0.0);}
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec3 c=texture2D(inputBuffer,uv+vec2(float(i),float(j))*texelSize*1.15).rgb;c=c/(1.0+c);vec3 c2=c*c;
    if(i<=0&&j<=0){m[0]+=c;s[0]+=c2;}if(i>=0&&j<=0){m[1]+=c;s[1]+=c2;}if(i<=0&&j>=0){m[2]+=c;s[2]+=c2;}if(i>=0&&j>=0){m[3]+=c;s[3]+=c2;}}
  float best=1e9;vec3 col=inputColor.rgb/(1.0+inputColor.rgb);
  for(int k=0;k<4;k++){vec3 mu=m[k]/9.0;vec3 v=abs(s[k]/9.0-mu*mu);float sv=v.r+v.g+v.b;if(sv<best){best=sv;col=mu;}}
  vec3 o=inputColor.rgb/(1.0+inputColor.rgb);o=mix(o,col,uAmt);o=o/max(vec3(1e-4),1.0-o);outputColor=vec4(o,inputColor.a);}`;
class PaintEffect extends Effect{constructor(){super('PaintEffect',PAINT_FRAG,{attributes:EffectAttribute.CONVOLUTION,uniforms:new Map([['uAmt',new THREE.Uniform(0.55)]])});}}
let composer=null,viewsPass=null,fxPass=null,bloomFx=null,vigFx=null,gradeFx=null,paintPass=null,aaPass=null,toneFx=null;
function initFX(){
  try{
    composer=new EffectComposer(renderer,{frameBufferType:THREE.HalfFloatType});
    viewsPass=new ViewsPass();composer.addPass(viewsPass);
    bloomFx=new BloomEffect({mipmapBlur:true,luminanceThreshold:0.62,luminanceSmoothing:0.35,intensity:1.35,radius:0.78});
    toneFx=new ToneMappingEffect({mode:ToneMappingMode.AGX!=null?ToneMappingMode.AGX:ToneMappingMode.ACES_FILMIC});
    gradeFx=new GradeEffect();
    vigFx=new VignetteEffect({offset:0.18,darkness:0.66});
    const ca=MOBILE?null:new ChromaticAberrationEffect({offset:new THREE.Vector2(0.0009,0.0006),radialModulation:true,modulationOffset:0.35});
    fxPass=ca?new EffectPass(orbitCam,bloomFx,toneFx,gradeFx,vigFx,ca):new EffectPass(orbitCam,bloomFx,toneFx,gradeFx,vigFx);composer.addPass(fxPass);
    const grain=new NoiseEffect({blendFunction:BlendFunction.OVERLAY,premultiply:false});grain.blendMode.opacity.value=MOBILE?0.05:0.11;
    aaPass=new EffectPass(orbitCam,new SMAAEffect({preset:MOBILE?SMAAPreset.LOW:SMAAPreset.HIGH}),grain);composer.addPass(aaPass);
  }catch(e){console.warn('Effects unavailable',e);composer=null;}
}
function setGrade(L){if(!gradeFx)return;const u=gradeFx.uniforms;u.get('uShadow').value.set(L.gShadow||'#5f7aa0');u.get('uHigh').value.set(L.gHigh||'#a88c66');u.get('uSplit').value=L.gSplit!=null?L.gSplit:0.55;u.get('uSat').value=L.gSat||0.85;}
const CLIP=[new THREE.Plane(),new THREE.Plane()],_cx=new THREE.Vector3();
function drawViews(t,vs){
  const W=t?t.width:lowW,H=t?t.height:lowH;
  renderer.setRenderTarget(t);
  if(t){t.scissorTest=false;t.viewport.set(0,0,W,H);renderer.setRenderTarget(t);}
  renderer.setScissorTest(false);renderer.setClearColor(clearCol,1);renderer.clear();
  for(const v of vs){
    const x=Math.round(v.r[0]*W),w=Math.round(v.r[2]*W),hh=Math.round(v.r[3]*H),y=H-Math.round(v.r[1]*H)-hh;
    scene.fog.near=v.fog[0];scene.fog.far=v.fog[1];
    keyLightFor(v);{const up=!v.orbit&&v.cam.position.y<4;for(const m of upperMs)m.visible=up;
      /* scenery far below the camera, or beyond the fog, is not drawn */
      const cp=v.cam.position,R2=v.orbit?0:Math.min(26,(v.fog?v.fog[1]:27)+1);for(const m of kitMs){const c=m.geometry.boundingSphere.center;m.visible=Math.hypot(c.x-cp.x,c.z-cp.z)<R2+m.geometry.boundingSphere.radius*(v.orbit?0:1);}}
    /* during the race each view only shows its own corner of the dungeon */
    if(v.h&&G.phase==='race'&&!(G.intro&&G.intro.kind==='floor')&&G.mapKind!=='arena'){const m=N/2;CLIP[0].set(_cx.set(v.h.sx*S<m?-1:1,0,0),v.h.sx*S<m?m:-m);CLIP[1].set(_cx.set(0,0,v.h.sy*S<m?-1:1),v.h.sy*S<m?m:-m);renderer.clippingPlanes=CLIP;
      const qv=quadOf(Math.floor(v.h.sx/T),Math.floor(v.h.sy/T));qGroups.forEach((g,q)=>g.visible=q===qv);
      /* enemies of other corners are clipped away anyway: skip drawing them */
      for(const e of G.enemies)if(e.mesh){if(e._v0===undefined)e._v0=e.mesh.visible;e.mesh.visible=e._v0&&e.q===v.h.q;}}
    else if(G.mapKind==='adv'){renderer.clippingPlanes=[];advCull(v);advViewMood(v);advHideUnseen(v);}
    else{renderer.clippingPlanes=[];qGroups.forEach(g=>g.visible=true);for(const e of G.enemies)if(e._v0!==undefined&&e.mesh)e.mesh.visible=e._v0;}
    /* the camera never ends up inside its own hero: fade the hero when the camera is pulled in tight */
    if(v.h&&v.h.actor){const a=v.h.actor;a._op=a.mat.opacity;const d=v.cam.position.distanceTo(a.grp.position.clone().setY(0.6));if(d<0.75)a.mat.opacity*=clamp((d-0.3)/0.45,0.35,1);}
    if(t){t.viewport.set(x,y,w,hh);t.scissor.set(x,y,w,hh);t.scissorTest=true;renderer.setRenderTarget(t);}
    else{renderer.setScissorTest(true);renderer.setViewport(x,y,w,hh);renderer.setScissor(x,y,w,hh);}
    renderer.render(scene,v.cam);
    if(v.h&&v.h.actor&&v.h.actor._op!==undefined){v.h.actor.mat.opacity=v.h.actor._op;v.h.actor._op=undefined;}
    if(_hid.length)advShowAll();
  }
  renderer.clippingPlanes=[];qGroups.forEach(g=>g.visible=true);for(const e of G.enemies)if(e._v0!==undefined){if(e.mesh)e.mesh.visible=e._v0;e._v0=undefined;}
  if(t){t.scissorTest=false;t.viewport.set(0,0,W,H);}else{renderer.setScissorTest(false);renderer.setViewport(0,0,lowW,lowH);}
}
