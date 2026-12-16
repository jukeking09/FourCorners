/* ---------- glTF models (CC0 KayKit packs) and post-processing ---------- */
const ASSET={clips:{hero:{},skel:{}},prop:{}};let assetsReady=false;
const MODEL_FILES=['knight','ranger','mage','rogue','barbarian','sk_minion','sk_rogue','sk_warrior','sk_mage','anim_hero','anim_skel','props'];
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
function lambertFrom(m){const t=m.map;if(t){t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapLinearFilter;}return new THREE.MeshLambertMaterial({map:t||null,color:t?0xffffff:(m.color||0xffffff)});}
/* bake a prop node (with all its meshes) into one geometry, scaled so its largest side is `size` and its base sits at y=0 */
/* wall-mounted variant: scale k (KayKit units), keep the height, back side flush at z=0 so it sits on a wall face; y0 lifts it */
function bakeMount(name,k,y0){const b=bakeProp(name,1,true);if(!b)return null;const g=b.geo;g.computeBoundingBox();const bb=g.boundingBox;g.translate(-(bb.min.x+bb.max.x)/2,0,-bb.min.z);g.scale(k,k,k);g.translate(0,y0,0);g.computeBoundingSphere();return b;}
function bakeProp(name,size,raw){
  const root=ASSET.prop[name];if(!root)return null;root.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),geos=[];let mat=null;
  root.traverse(o=>{if(o.isMesh){const m=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);geos.push(toFloatGeo(o.geometry,m));mat=mat||o.material;}});
  let n=0;for(const g of geos)n+=g.index?g.index.count:g.attributes.position.count;
  const merged=new THREE.BufferGeometry(),pos=[],nor=[],uv=[];
  for(const g0 of geos){const g=g0.index?g0.toNonIndexed():g0;pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);if(g.attributes.uv)uv.push(...g.attributes.uv.array);else for(let i=0;i<g.attributes.position.count;i++)uv.push(0,0);}
  merged.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));merged.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));merged.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  merged.computeBoundingBox();const b=merged.boundingBox,sz=Math.max(b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z)||1,k=size/sz;
  if(!raw){merged.translate(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);merged.scale(k,k,k);}merged.computeBoundingSphere();
  return {geo:merged,mat:ASSET.propMat||(ASSET.propMat=lambertFrom(mat))};
}
async function loadAssets(onProgress){
  const L=new GLTFLoader();let done=0;
  if(onProgress)onProgress(0.05);
  const data=(await import('./models_data.js')).default;
  for(const f of MODEL_FILES){
    const s=atob(data[f]),bytes=new Uint8Array(s.length);for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);
    ASSET[f]=await L.parseAsync(bytes.buffer,'');done++;if(onProgress)onProgress(0.1+0.9*done/MODEL_FILES.length);
  }
  for(const c of ASSET.anim_hero.animations)ASSET.clips.hero[c.name]=c;
  for(const c of ASSET.anim_skel.animations)ASSET.clips.skel[c.name]=c;
  for(const n of ASSET.props.scene.children)ASSET.prop[n.name]=n;
  for(const f of MODEL_FILES.slice(0,9)){let mat=null;ASSET[f].scene.traverse(o=>{if(o.isMesh){mat=mat||lambertFrom(o.material);o.material=mat;}});}
  assetsReady=true;
}
/* actor kinds: model file, rig (which clip set), height in world units, weapon prop for the right hand */
const ACTOR={
  knight:{f:'knight',rig:'hero',h:0.86},monk:{f:'barbarian',rig:'hero',h:0.84,hide:/Axe|Hat|Mug|Shield/},necro:{f:'sk_mage',rig:'skel',h:0.9,w:'w_staff'},minion:{f:'sk_minion',rig:'skel',h:0.6,w:'w_blade'},ranger:{f:'ranger',rig:'hero',h:0.84},mage:{f:'mage',rig:'hero',h:0.9},rogue:{f:'rogue',rig:'hero',h:0.82},
  grunt:{f:'sk_minion',rig:'skel',h:0.72,w:'w_blade'},shooter:{f:'sk_rogue',rig:'skel',h:0.74,w:'w_crossbow'},elite:{f:'sk_warrior',rig:'skel',h:1.05,w:'w_axe'},
  boss0:{f:'barbarian',rig:'hero',h:1.7},boss1:{f:'sk_mage',rig:'skel',h:1.75,w:'w_staff'},boss2:{f:'sk_warrior',rig:'skel',h:1.8,w:'w_axe'},boss3:{f:'sk_rogue',rig:'skel',h:1.75,w:'w_crossbow'},boss4:{f:'knight',rig:'hero',h:1.8},boss5:{f:'mage',rig:'hero',h:1.85},boss6:{f:'sk_warrior',rig:'skel',h:2.05,w:'w_axe'},
};
const ATTACK_CLIP={knight:'1H_Melee_Attack_Slice_Diagonal',ranger:'2H_Ranged_Shoot',mage:'Spellcast_Shoot',rogue:'Throw',monk:'Unarmed_Melee_Attack_Punch_A',necro:'Spellcast_Shoot'};
function makeActor(kind,tint){
  const A=ACTOR[kind],src=ASSET[A.f].scene,o=SkeletonUtils.clone(src);
  const base=src.userData.h||(src.userData.h=(()=>{const b=new THREE.Box3().setFromObject(src);return b.max.y-b.min.y||2.4;})());
  const mat=ASSET[A.f].scene.getObjectByProperty('isMesh',true).material.clone();
  mat.transparent=true;if(tint){mat.emissive=new THREE.Color(tint);mat.emissiveIntensity=0.12;}
  o.traverse(n=>{if(n.isMesh){n.material=mat;n.frustumCulled=false;if(A.hide&&A.hide.test(n.name))n.visible=false;}});
  o.scale.setScalar(A.h/base*1.05);
  if(A.w&&ASSET.prop[A.w]){let hand=null;o.traverse(n=>{if(!hand&&/handslot.?r/i.test(n.name))hand=n;});
    if(hand){const w=ASSET.prop[A.w].clone(true);w.position.set(0,0,0);w.traverse(n=>{if(n.isMesh)n.material=mat;});hand.add(w);}}
  const grp=new THREE.Group();grp.add(o);
  const a={kind,rig:A.rig,grp,obj:o,mat,mixer:new THREE.AnimationMixer(o),cur:'',act:null,lockT:0,tint:tint?new THREE.Color(tint):null};
  grp.userData.actor=a;return a;
}
function play(a,name,o={}){
  const clip=ASSET.clips[a.rig][name]||ASSET.clips.hero[name]||ASSET.clips.skel[name];if(!clip)return;
  if(a.cur===name&&!o.restart){if(o.speed)a.act.timeScale=o.speed;return;}
  const next=a.mixer.clipAction(clip);next.reset();next.enabled=true;next.setEffectiveWeight(1);
  next.setLoop(o.once?THREE.LoopOnce:THREE.LoopRepeat,Infinity);next.clampWhenFinished=!!o.clamp;next.timeScale=o.speed||1;
  if(a.act&&a.act!==next)next.crossFadeFrom(a.act,o.fade!=null?o.fade:0.12,false);
  next.play();a.act=next;a.cur=name;a.lockT=o.once?(clip.duration/(o.speed||1))*(o.hold!=null?o.hold:0.9):0;
}
function stepActor(a,dt,visible){a.lockT=Math.max(0,a.lockT-dt);if(visible)a.mixer.update(dt);}
/* the hero's animation state, picked each frame from the simulation */
function heroAnim(h,a,dt,moving){
  const atkFired=h.atkT>(a.lastAtk||0)+0.02;a.lastAtk=h.atkT;
  if(h.dashT>0||(h.shadowT>0&&!a.shadowSeen)){if(a.cur!=='Dodge_Forward')play(a,'Dodge_Forward',{once:true,speed:2.2,hold:0.7});a.shadowSeen=h.shadowT>0;return;}
  a.shadowSeen=h.shadowT>0;
  if(atkFired){a.atkN=(a.atkN||0)+1;const clip=h.cls==='monk'?(h.comboN===0?'Unarmed_Melee_Attack_Kick':(a.atkN%2?'Unarmed_Melee_Attack_Punch_A':'Unarmed_Melee_Attack_Punch_B')):ATTACK_CLIP[h.cls],cl=ASSET.clips.hero[clip]||ASSET.clips.skel[clip],d=cl?cl.duration:0.8,sp=clamp(d*h.stats.fireRate*0.9,1.1,3.2);play(a,clip,{once:true,restart:true,speed:sp,hold:0.75,fade:0.05});return;}
  if(a.lockT>0)return;
  if(moving)play(a,'Running_A',{speed:clamp(h.stats.speed/100,0.8,1.5)});
  else if(h.finished&&!G.duel)play(a,'Cheer');
  else play(a,h.cls==='monk'?'Unarmed_Idle':'Idle');
}
function enemyAnim(e,a,dt,moving){
  const sk=a.rig==='skel';
  if(e.active&&!a.woke){a.woke=true;if(sk&&e.type!=='boss'){play(a,'Spawn_Ground_Skeletons',{once:true,speed:1.8,hold:0.8,fade:0});return;}}
  if(e.hitFlash>0&&!a.hitSeen&&a.lockT<=0&&e.type!=='boss'){a.hitSeen=true;play(a,'Hit_A',{once:true,speed:1.6,hold:0.6,fade:0.05});return;}
  if(e.hitFlash<=0)a.hitSeen=false;
  const tele=e.tele>0||(e.warn&&e.active);
  if(tele&&!a.teleSeen){a.teleSeen=true;
    const clip=e.type==='shooter'?'1H_Ranged_Shoot':e.type==='boss'?(e.nextPat===2?'Spellcast_Summon':(sk?'2H_Melee_Attack_Spin':'2H_Melee_Attack_Chop')):(e.type==='elite'?'2H_Melee_Attack_Chop':'1H_Melee_Attack_Chop');
    play(a,clip,{once:true,restart:true,speed:e.type==='boss'?1.1:1.4,hold:0.85,fade:0.06});return;}
  if(!tele)a.teleSeen=false;
  if(a.lockT>0)return;
  if(!e.active){play(a,sk?'Idle':'Idle');return;}
  if(moving)play(a,e.type==='grunt'?'Running_C':(sk?'Walking_D_Skeletons':'Running_A'),{speed:e.type==='grunt'?1.1:1.2});
  else if(e.type==='grunt'){const h=G.heroes[e.q];if(h&&Math.hypot(h.x-e.x,h.y-e.y)<e.r+h.r+10)play(a,'1H_Melee_Attack_Chop',{speed:1.3});else play(a,sk?'Idle_Combat':'Idle');}
  else play(a,sk?'Idle_Combat':'Idle');
}
/* ---------- post-processing: split-screen aware scene pass + bloom, grading, vignette ---------- */
class ViewsPass extends Pass{constructor(){super('ViewsPass');this.needsSwap=false;this.vs=[];}
  render(renderer,inputBuffer){drawViews(this.renderToScreen?null:inputBuffer,this.vs);}}
let composer=null,viewsPass=null,fxPass=null,bloomFx=null,vigFx=null;
function initFX(){
  try{
    composer=new EffectComposer(renderer,{frameBufferType:THREE.HalfFloatType});
    viewsPass=new ViewsPass();composer.addPass(viewsPass);
    bloomFx=new BloomEffect({mipmapBlur:true,luminanceThreshold:0.7,luminanceSmoothing:0.25,intensity:0.85,radius:0.62});
    vigFx=new VignetteEffect({offset:0.3,darkness:0.6});
    fxPass=new EffectPass(orbitCam,bloomFx,new HueSaturationEffect({saturation:0.14}),new BrightnessContrastEffect({brightness:0.02,contrast:0.1}),vigFx);
    composer.addPass(fxPass);
  }catch(e){console.warn('Effects unavailable',e);composer=null;}
}
const CLIP=[new THREE.Plane(),new THREE.Plane()],_cx=new THREE.Vector3();
function drawViews(t,vs){
  const W=t?t.width:lowW,H=t?t.height:lowH;
  renderer.setRenderTarget(t);
  if(t){t.scissorTest=false;t.viewport.set(0,0,W,H);renderer.setRenderTarget(t);}
  renderer.setScissorTest(false);renderer.setClearColor(scene.background,1);renderer.clear();
  for(const v of vs){
    const x=Math.round(v.r[0]*W),w=Math.round(v.r[2]*W),hh=Math.round(v.r[3]*H),y=H-Math.round(v.r[1]*H)-hh;
    scene.fog.near=v.fog[0];scene.fog.far=v.fog[1];
    /* during the race each view only shows its own corner of the dungeon */
    if(v.h&&G.phase==='race'&&!(G.intro&&G.intro.kind==='floor')&&G.mapKind!=='arena'){const m=N/2;CLIP[0].set(_cx.set(v.h.sx*S<m?-1:1,0,0),v.h.sx*S<m?m:-m);CLIP[1].set(_cx.set(0,0,v.h.sy*S<m?-1:1),v.h.sy*S<m?m:-m);renderer.clippingPlanes=CLIP;
      const qv=quadOf(Math.floor(v.h.sx/T),Math.floor(v.h.sy/T));qGroups.forEach((g,q)=>g.visible=q===qv);
      /* enemies of other corners are clipped away anyway: skip drawing them */
      for(const e of G.enemies)if(e.mesh){if(e._v0===undefined)e._v0=e.mesh.visible;e.mesh.visible=e._v0&&e.q===v.h.q;}}
    else{renderer.clippingPlanes=[];qGroups.forEach(g=>g.visible=true);for(const e of G.enemies)if(e._v0!==undefined&&e.mesh)e.mesh.visible=e._v0;}
    if(t){t.viewport.set(x,y,w,hh);t.scissor.set(x,y,w,hh);t.scissorTest=true;renderer.setRenderTarget(t);}
    else{renderer.setScissorTest(true);renderer.setViewport(x,y,w,hh);renderer.setScissor(x,y,w,hh);}
    renderer.render(scene,v.cam);
  }
  renderer.clippingPlanes=[];qGroups.forEach(g=>g.visible=true);for(const e of G.enemies)if(e._v0!==undefined){if(e.mesh)e.mesh.visible=e._v0;e._v0=undefined;}
  if(t){t.scissorTest=false;t.viewport.set(0,0,W,H);}else{renderer.setScissorTest(false);renderer.setViewport(0,0,lowW,lowH);}
}
