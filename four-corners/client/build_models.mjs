// Builds optimized glTF bundles for Four Corners from the CC0 KayKit packs.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, quantize, resample, mergeDocuments, weld } from '@gltf-transform/functions';
import fs from 'node:fs';

// Put the three KayKit packs (CC0) from github.com/KayKit-Game-Assets in ./kaykit before running this.
const A=new URL('./kaykit',import.meta.url).pathname;
const ADV=A+'/KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures';
const SK=A+'/KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons';
const DG=A+'/KayKit-Dungeon-Remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf';
const OUT=new URL('./models',import.meta.url).pathname;fs.mkdirSync(OUT,{recursive:true});
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);

async function finish(doc,file,{anims=false}={}){
  await doc.transform(dedup(),prune({keepLeaves:true,keepAttributes:false}),weld(),...(anims?[resample()]:[]),quantize({quantizeNormal:10,quantizePosition:14,quantizeTexcoord:12}));
  for(const a of doc.getRoot().listAccessors())if(!a.listParents().some(p=>p.propertyType!=='Root'))a.dispose();
  await io.write(OUT+'/'+file,doc);
  console.log(file,(fs.statSync(OUT+'/'+file).size/1024).toFixed(0)+' KB');
}
const killAnim=a=>{for(const c of a.listChannels())c.dispose();for(const s of a.listSamplers())s.dispose();a.dispose();};
const ACCESSORY=/Sword|Shield|Crossbow|Knife|Throwable|Spellbook|Wand|Staff|Axe|Mug|Helmet|Hat|Cape|Hood|Cloak/;
async function character(src,file,keep){
  const doc=await io.read(src);const root=doc.getRoot();
  for(const a of root.listAnimations())killAnim(a);
  for(const n of root.listNodes()){const nm=n.getName();if(n.getMesh()&&!n.getSkin()&&ACCESSORY.test(nm)&&!keep.includes(nm)){n.getMesh().dispose();n.dispose();}}
  await finish(doc,file);
}
async function animations(src,file,keep){
  const doc=await io.read(src);const root=doc.getRoot();
  for(const a of root.listAnimations())if(!keep.includes(a.getName()))killAnim(a);
  for(const n of root.listNodes()){if(n.getMesh())n.setMesh(null);if(n.getSkin())n.setSkin(null);}
  for(const m of root.listMeshes())m.dispose();for(const s of root.listSkins())s.dispose();
  const got=root.listAnimations().map(a=>a.getName());const miss=keep.filter(k=>!got.includes(k));if(miss.length)console.log('MISSING',file,miss);
  await finish(doc,file,{anims:true});
}
async function bundle(list,file){
  const doc=new Document();doc.createBuffer();const scene=doc.createScene('props');
  for(const [name,src] of list){
    const d=await io.read(src);const map=mergeDocuments(doc,d);
    const grp=doc.createNode(name);scene.addChild(grp);
    for(const s of d.getRoot().listScenes()){const ts=map.get(s);for(const c of ts.listChildren()){ts.removeChild(c);grp.addChild(c);}ts.dispose();}
  }
  for(const b of doc.getRoot().listBuffers().slice(1)){for(const a of doc.getRoot().listAccessors())if(a.getBuffer()===b)a.setBuffer(doc.getRoot().listBuffers()[0]);b.dispose();}
  doc.getRoot().setDefaultScene(scene);
  await finish(doc,file);
}

const C=ADV+'/Characters/gltf',S=SK+'/Characters/gltf';
await character(C+'/Knight.glb','knight.glb',['1H_Sword','Round_Shield','Knight_Helmet','Knight_Cape']);
await character(C+'/Rogue_Hooded.glb','ranger.glb',['2H_Crossbow','Rogue_Cape']);
await character(C+'/Mage.glb','mage.glb',['2H_Staff','Mage_Hat','Mage_Cape']);
await character(C+'/Rogue.glb','rogue.glb',['Knife','Knife_Offhand','Rogue_Cape']);
await character(C+'/Barbarian.glb','barbarian.glb',['2H_Axe','Barbarian_Hat','Barbarian_Cape']);
for(const k of ['Minion','Rogue','Warrior','Mage'])await character(S+'/Skeleton_'+k+'.glb','sk_'+k.toLowerCase()+'.glb',['Skeleton_Warrior_Helmet','Skeleton_Mage_Hat','Skeleton_Rogue_Hood','Skeleton_Rogue_Cape']);
await animations(C+'/Knight.glb','anim_hero.glb',['Idle','Running_A','1H_Melee_Attack_Slice_Diagonal','1H_Melee_Attack_Chop','2H_Ranged_Shoot','Spellcast_Shoot','Throw','Dualwield_Melee_Attack_Stab','Dodge_Forward','Hit_A','Death_A','Cheer','2H_Melee_Attack_Chop','2H_Melee_Idle']);
await animations(S+'/Skeleton_Minion.glb','anim_skel.glb',['Idle','Idle_Combat','Running_C','Walking_D_Skeletons','1H_Melee_Attack_Chop','1H_Ranged_Shoot','2H_Melee_Attack_Chop','2H_Melee_Attack_Spin','Spellcast_Shoot','Spellcast_Summon','Taunt','Hit_A','Death_C_Skeletons','Spawn_Ground_Skeletons','Cheer']);
const D=n=>DG+'/'+(fs.existsSync(DG+'/'+n+'.gltf.glb')?n+'.gltf.glb':n+'.glb');
await bundle([['chest',D('chest')],['chest_gold',D('chest_gold')],['torch_mounted',D('torch_mounted')],['torch_stand',D('torch')],['barrel',D('barrel_small')],['crate',D('box_small')],['crates',D('crates_stacked')],['keg',D('keg')],
  ['banner_red',D('banner_patternA_red')],['banner_blue',D('banner_patternB_blue')],['banner_green',D('banner_patternC_green')],['candles',D('candle_triple')],['rubble',D('rubble_half')],['coins',D('coin_stack_small')],['pillar',D('pillar_decorated')],['key',D('key')],
  ['w_blade',SK+'/Assets/gltf/Skeleton_Blade.gltf'],['w_crossbow',SK+'/Assets/gltf/Skeleton_Crossbow.gltf'],['w_axe',SK+'/Assets/gltf/Skeleton_Axe.gltf'],['w_staff',SK+'/Assets/gltf/Skeleton_Staff.gltf']],'props.glb');
