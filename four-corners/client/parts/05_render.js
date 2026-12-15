/* ---------- minimap texture ---------- */
const mapCv=document.createElement('canvas');mapCv.width=N*4;mapCv.height=N*4;const mctx=mapCv.getContext('2d');
function nearFloor(x,y){for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<N&&ny<N&&grid[ny*N+nx]!==1)return true;}return false;}
function renderMap(kind){
  G.mapKind=kind;
  const m=mctx,s=4;m.fillStyle='#05070a';m.fillRect(0,0,N*s,N*s);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    if(grid[y*N+x]!==1){m.fillStyle=kind==='arena'?'#3a3524':'#262d3d';m.fillRect(x*s,y*s,s,s);if(kind==='race'){m.fillStyle=hexA(HERO_COLORS[quadOf(x,y)],0.3);m.fillRect(x*s,y*s,s,s);}}
    else if(nearFloor(x,y)){m.fillStyle='#6a7592';m.fillRect(x*s,y*s,s,s);}
  }
  if(kind==='race')for(const h of G.heroes)if(h.boss){const r=h.boss.room,gx=r%6,gy=(r/6)|0;m.fillStyle='rgba(255,77,109,.28)';m.fillRect((gx*CELL+1)*s,(gy*CELL+1)*s,7*s,7*s);}
}

/* ---------- 3D scene ---------- */
const LF=Math.PI,S=1/T,WALL_H=1.15,CAM_D=3.6,CAM_H=2.9,MAXB=700,MAXP=700,MAXS=400,MAXD=600;
const GEO={},MAT={},vstate=new Map(),pickMeshes=new Map(),fxMeshes=new Map(),dummy=new THREE.Object3D(),tmpC=new THREE.Color(),_v=new THREE.Vector3();
let teamRing=null,renderer=null,scene,levelGroup,entGroup,partMesh,shadowMesh,ringMesh,doorMesh,orbitCam,cams=[],parts=[],heroCols=[],enemyCol,hemi,sun;
const PM={},heroLights=[],bossLights=[],torchList=[];let flameMesh=null,glowMesh=null;
function pixTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;return t;}
function part(geo,color,mx){const g=geo.index?geo.toNonIndexed():geo;g.applyMatrix4(mx);const n=g.attributes.position.count,c=new THREE.Color(color),a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));if(!g.attributes.normal)g.computeVertexNormals();return g;}
function merge(ps){let n=0;for(const p of ps)n+=p.attributes.position.count;const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3);let o=0;
  for(const p of ps){pos.set(p.attributes.position.array,o);nor.set(p.attributes.normal.array,o);col.set(p.attributes.color.array,o);o+=p.attributes.position.count*3;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeBoundingSphere();return g;}
const MX=(x,y,z,rx=0,ry=0,rz=0)=>new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).setPosition(x,y,z);
const bx=(w,h,d,c,x,y,z,rx,ry,rz)=>part(new THREE.BoxGeometry(w,h,d),c,MX(x,y,z,rx,ry,rz));
const dark=(c,f)=>new THREE.Color(c).multiplyScalar(f);
const eyes=(y,z)=>[bx(0.05,0.06,0.02,'#14161c',-0.07,y,z),bx(0.05,0.06,0.02,'#14161c',0.07,y,z)];
const MODELS={
  knight:c=>merge([bx(0.13,0.28,0.14,'#3c4350',-0.09,0.14,0),bx(0.13,0.28,0.14,'#3c4350',0.09,0.14,0),
    bx(0.4,0.38,0.28,'#9aa3b5',0,0.47,0),bx(0.3,0.32,0.02,c,0,0.46,0.145),bx(0.41,0.05,0.29,'#4a3420',0,0.31,0),
    bx(0.15,0.1,0.3,'#b8c0d0',-0.25,0.64,0),bx(0.15,0.1,0.3,'#b8c0d0',0.25,0.64,0),bx(0.1,0.28,0.12,'#8a93a5',-0.26,0.45,0.02),bx(0.1,0.28,0.12,'#8a93a5',0.26,0.45,0.02),
    bx(0.32,0.3,0.3,'#c3cad8',0,0.81,0),bx(0.24,0.04,0.02,'#14161c',0,0.83,0.152),bx(0.04,0.14,0.02,'#14161c',0,0.77,0.152),bx(0.06,0.16,0.28,c,0,1.02,-0.02),
    bx(0.06,0.42,0.34,c,-0.34,0.46,0.08),bx(0.02,0.12,0.12,'#ffd166',-0.375,0.48,0.08),
    bx(0.05,0.58,0.03,'#eef2f8',0.33,0.64,0.16),bx(0.2,0.04,0.06,'#ffd166',0.33,0.34,0.16),bx(0.04,0.13,0.04,'#5a3a1a',0.33,0.26,0.16)]),
  ranger:c=>{const dk=dark(c,0.5);return merge([bx(0.13,0.28,0.14,'#3b3226',-0.09,0.14,0),bx(0.13,0.28,0.14,'#3b3226',0.09,0.14,0),
    bx(0.38,0.36,0.27,'#5b6b3a',0,0.46,0),bx(0.39,0.05,0.28,'#4a3420',0,0.33,0),bx(0.11,0.3,0.12,'#5b6b3a',-0.25,0.47,0.02,0,0,0.15),bx(0.11,0.3,0.12,'#5b6b3a',0.25,0.47,0.02,0,0,-0.15),
    bx(0.3,0.27,0.27,'#f0c8a0',0,0.78,0.01),bx(0.36,0.1,0.33,c,0,0.95,-0.01),bx(0.36,0.32,0.08,c,0,0.8,-0.15),bx(0.06,0.24,0.3,c,-0.17,0.8,-0.01),bx(0.06,0.24,0.3,c,0.17,0.8,-0.01),...eyes(0.8,0.15),
    bx(0.38,0.46,0.04,dk,0,0.5,-0.16,0.12,0,0),
    bx(0.04,0.32,0.04,'#7a5230',-0.33,0.66,0.12,0.4,0,0),bx(0.04,0.32,0.04,'#7a5230',-0.33,0.36,0.12,-0.4,0,0),bx(0.06,0.1,0.06,'#4a3018',-0.33,0.51,0.06),bx(0.012,0.6,0.012,'#eeeeee',-0.33,0.51,0.0),
    bx(0.12,0.38,0.12,'#6b4a24',0.12,0.6,-0.2,0,0,0.3),bx(0.1,0.07,0.07,'#f4f4f4',0.17,0.82,-0.2)]);},
  mage:c=>{const dk=dark(c,0.55);return merge([bx(0.44,0.5,0.34,c,0,0.27,0),bx(0.46,0.06,0.36,dk,0,0.04,0),bx(0.36,0.24,0.28,c,0,0.62,0),bx(0.37,0.05,0.29,'#ffd166',0,0.52,0),
    bx(0.11,0.3,0.12,c,-0.25,0.55,0.02,0,0,0.15),bx(0.11,0.3,0.12,c,0.25,0.55,0.02,0,0,-0.15),
    bx(0.28,0.26,0.26,'#f0c8a0',0,0.86,0.01),bx(0.22,0.18,0.04,'#e8e8f0',0,0.75,0.14),...eyes(0.89,0.145),
    bx(0.48,0.05,0.48,dk,0,1.0,0),bx(0.32,0.14,0.32,c,0,1.09,0),bx(0.33,0.04,0.33,'#ffd166',0,1.04,0),bx(0.22,0.14,0.22,c,0.02,1.22,-0.02,0,0,0.12),bx(0.12,0.14,0.12,c,0.05,1.34,-0.04,0,0,0.25),
    bx(0.05,0.92,0.05,'#7a5230',0.31,0.5,0.1),bx(0.14,0.14,0.14,'#d9c2ff',0.31,0.99,0.1,0.6,0.6,0)]);},
  rogue:c=>{const dk=dark(c,0.5);return merge([bx(0.13,0.28,0.14,'#22232e',-0.09,0.14,0),bx(0.13,0.28,0.14,'#22232e',0.09,0.14,0),
    bx(0.36,0.34,0.26,'#2e2f3e',0,0.46,0),bx(0.05,0.4,0.27,'#5a3a1a',0.05,0.47,0,0,0,0.6),bx(0.37,0.05,0.27,'#5a3a1a',0,0.31,0),
    bx(0.1,0.28,0.11,'#2e2f3e',-0.24,0.46,0.02,0,0,0.15),bx(0.1,0.28,0.11,'#2e2f3e',0.24,0.46,0.02,0,0,-0.15),
    bx(0.3,0.27,0.27,'#f0c8a0',0,0.8,0),bx(0.31,0.13,0.29,c,0,0.73,0.01),bx(0.05,0.04,0.02,'#14161c',-0.07,0.84,0.14),bx(0.05,0.04,0.02,'#14161c',0.07,0.84,0.14),
    bx(0.34,0.1,0.32,'#22232e',0,0.97,-0.01),bx(0.34,0.3,0.08,'#22232e',0,0.82,-0.15),bx(0.36,0.36,0.04,dk,0,0.52,-0.15,0.15,0,0),
    bx(0.04,0.22,0.03,'#d8dee9',-0.23,0.27,0.08,0,0,0.35),bx(0.04,0.22,0.03,'#d8dee9',0.23,0.27,0.08,0,0,-0.35),bx(0.04,0.24,0.03,'#eef2f8',0.29,0.55,0.15,0.5,0,0)]);},
};
function bossGeo(col){
  const bp=[bx(1.4,1.05,1.25,col,0,0.55,0),bx(0.95,0.62,0.05,new THREE.Color(col).lerp(new THREE.Color('#ffffff'),0.45),0,0.45,0.64),bx(0.24,0.24,0.04,'#ffffff',-0.28,0.78,0.64),bx(0.24,0.24,0.04,'#ffffff',0.28,0.78,0.64),
    bx(0.12,0.12,0.04,'#111111',-0.28,0.75,0.665),bx(0.12,0.12,0.04,'#111111',0.28,0.75,0.665),bx(0.12,0.1,0.04,'#ffffff',-0.18,0.3,0.645),bx(0.12,0.1,0.04,'#ffffff',0.18,0.3,0.645),
    bx(0.9,0.16,0.8,'#ffd166',0,1.15,0),bx(0.12,0.12,0.04,'#4cc9f0',0,1.15,0.41),bx(0.3,0.5,0.3,dark(col,0.7),-0.72,0.4,0.1),bx(0.3,0.5,0.3,dark(col,0.7),0.72,0.4,0.1)];
  for(const [x,z] of [[-0.38,0.33],[0,0.33],[0.38,0.33],[-0.38,-0.33],[0.38,-0.33],[0,-0.33]])bp.push(bx(0.13,0.28,0.13,'#ffd166',x,1.36,z));
  return merge(bp);
}
function heroGeo(h){const k=h.cls+h.id;if(!GEO['h_'+k])GEO['h_'+k]=MODELS[h.cls](HERO_COLORS[h.id]);return GEO['h_'+k];}
function buildModels(){
  GEO.grunt=merge([bx(0.52,0.42,0.52,'#d64550',0,0.21,0),bx(0.42,0.05,0.42,'#ff7a85',0,0.44,0),
    bx(0.12,0.12,0.02,'#ffffff',-0.12,0.28,0.265),bx(0.12,0.12,0.02,'#ffffff',0.12,0.28,0.265),bx(0.06,0.07,0.02,'#111111',-0.11,0.27,0.276),bx(0.06,0.07,0.02,'#111111',0.11,0.27,0.276),
    bx(0.05,0.07,0.02,'#ffffff',-0.07,0.12,0.265),bx(0.05,0.07,0.02,'#ffffff',0.07,0.12,0.265)]);
  GEO.shooter=merge([part(new THREE.IcosahedronGeometry(0.25,0),'#e8b923',MX(0,0.62,0)),bx(0.2,0.2,0.05,'#ffffff',0,0.64,0.21),bx(0.09,0.09,0.04,'#111111',0,0.63,0.24),
    bx(0.05,0.18,0.05,'#a77c10',0,0.92,0),bx(0.24,0.05,0.12,'#a77c10',-0.27,0.66,-0.02,0,0,0.5),bx(0.24,0.05,0.12,'#a77c10',0.27,0.66,-0.02,0,0,-0.5)]);
  GEO.elite=merge([bx(0.62,0.55,0.5,'#8e4ec6',0,0.36,0),bx(0.44,0.34,0.38,'#a66ad9',0,0.8,0.04),bx(0.08,0.28,0.08,'#efe4ff',-0.17,1.04,0.02,0,0,0.4),bx(0.08,0.28,0.08,'#efe4ff',0.17,1.04,0.02,0,0,-0.4),
    bx(0.09,0.06,0.02,'#ffef8a',-0.1,0.84,0.235),bx(0.09,0.06,0.02,'#ffef8a',0.1,0.84,0.235),bx(0.17,0.46,0.17,'#7a3fb0',-0.41,0.38,0.05),bx(0.17,0.46,0.17,'#7a3fb0',0.41,0.38,0.05),
    bx(0.18,0.12,0.2,'#2a1640',-0.13,0.06,0),bx(0.18,0.12,0.2,'#2a1640',0.13,0.06,0)]);
  GEO.boss=FLOORS.map(f=>bossGeo(f.bossCol));
  const chest=(tier,open)=>{const lc=tier?'#4ea8ff':'#e0b04a';const p=[bx(0.56,0.3,0.4,'#6b4a24',0,0.15,0),bx(0.04,0.31,0.41,'#3b2a14',-0.18,0.15,0),bx(0.04,0.31,0.41,'#3b2a14',0.18,0.15,0)];
    if(open)p.push(bx(0.5,0.02,0.34,tier?'#bfe0ff':'#ffe9a8',0,0.3,0),bx(0.58,0.42,0.12,lc,0,0.47,-0.24));else p.push(bx(0.58,0.14,0.42,lc,0,0.37,0),bx(0.08,0.1,0.03,'#1a1208',0,0.28,0.215));
    return merge(p);};
  GEO.chestC=[chest(0,false),chest(1,false)];GEO.chestO=[chest(0,true),chest(1,true)];
  GEO.lock=merge([bx(0.2,0.16,0.08,'#cfd8e3',0,0,0),bx(0.04,0.12,0.04,'#cfd8e3',-0.07,0.12,0),bx(0.04,0.12,0.04,'#cfd8e3',0.07,0.12,0),bx(0.14,0.04,0.04,'#cfd8e3',0,0.18,0),bx(0.04,0.06,0.02,'#222222',0,-0.01,0.045)]);
  GEO.key=merge([bx(0.06,0.3,0.04,'#ffd166',0,0,0),bx(0.16,0.16,0.04,'#ffd166',0,0.2,0),bx(0.08,0.08,0.05,'#7a5a10',0,0.2,0),bx(0.1,0.04,0.04,'#ffd166',0.06,-0.1,0),bx(0.07,0.04,0.04,'#ffd166',0.05,-0.04,0)]);
  GEO.fountain=merge([part(new THREE.CylinderGeometry(0.42,0.5,0.28,6),'#4a5570',MX(0,0.14,0)),bx(0.12,0.36,0.12,'#6a7590',0,0.45,0),bx(0.24,0.06,0.24,'#8a95b0',0,0.62,0)]);
  GEO.water=new THREE.CylinderGeometry(0.34,0.34,0.05,6);
  GEO.orb=new THREE.OctahedronGeometry(0.14);
  GEO.tomb=merge([bx(0.32,0.42,0.12,'#7b8494',0,0.21,0),bx(0.06,0.2,0.04,'#5b6474',0,0.3,0.065),bx(0.16,0.05,0.04,'#5b6474',0,0.32,0.065)]);
  GEO.coin=new THREE.CylinderGeometry(0.2,0.2,0.05,10).rotateX(Math.PI/2);
  GEO.ring=new THREE.TorusGeometry(0.36,0.05,4,16).rotateX(Math.PI/2);
  GEO.star=new THREE.OctahedronGeometry(0.15);
  GEO.wall=new THREE.BoxGeometry(1,WALL_H,1);
  const bars=[bx(1,0.08,0.12,'#5b6272',0,WALL_H/2-0.06,0),bx(1,0.08,0.12,'#5b6272',0,-WALL_H/2+0.1,0)];
  for(const x of [-0.36,-0.12,0.12,0.36])bars.push(bx(0.07,WALL_H,0.07,'#8a93a5',x,0,0),bx(0.1,0.1,0.1,'#c3cad8',x,WALL_H/2+0.02,0));
  GEO.bars=merge(bars);
  GEO.arrow=merge([bx(0.5,0.04,0.04,'#d9c49a',0,0,0),bx(0.12,0.08,0.08,'#eef2f8',0.29,0,0),bx(0.12,0.1,0.02,'#ffffff',-0.24,0,0),bx(0.12,0.02,0.1,'#ffffff',-0.24,0,0)]);
  GEO.dagger=merge([bx(0.24,0.03,0.08,'#eef2f8',0.04,0,0),bx(0.08,0.05,0.05,'#5a3a1a',-0.13,0,0),bx(0.03,0.04,0.16,'#ffd166',-0.08,0,0)]);
  GEO.props={crate:merge([bx(0.44,0.44,0.44,'#7a5530',0,0.22,0),bx(0.46,0.06,0.46,'#4a3018',0,0.44,0),bx(0.46,0.06,0.46,'#4a3018',0,0.02,0),bx(0.06,0.44,0.46,'#4a3018',0,0.22,0,0,0,0.78)]),
    barrel:merge([part(new THREE.CylinderGeometry(0.2,0.2,0.5,8),'#8a5a2b',MX(0,0.25,0)),part(new THREE.CylinderGeometry(0.215,0.215,0.05,8),'#3b3f48',MX(0,0.12,0)),part(new THREE.CylinderGeometry(0.215,0.215,0.05,8),'#3b3f48',MX(0,0.38,0))]),
    skull:merge([bx(0.18,0.16,0.18,'#e8e2d0',0,0.08,0),bx(0.04,0.04,0.02,'#222222',-0.04,0.1,0.09),bx(0.04,0.04,0.02,'#222222',0.04,0.1,0.09),bx(0.26,0.04,0.05,'#d8d2c0',0.12,0.02,0.1,0,0.6,0),bx(0.26,0.04,0.05,'#d8d2c0',-0.1,0.02,-0.08,0,-0.4,0)]),
    moss:merge([bx(0.3,0.12,0.26,'#3f7a3a',0,0.06,0),bx(0.2,0.1,0.2,'#5aa04f',0.1,0.12,0.05),bx(0.14,0.08,0.14,'#2f5e2b',-0.12,0.04,-0.08)]),
    puddle:merge([bx(0.06,0.18,0.06,'#d8d0b0',0,0.09,0),bx(0.24,0.08,0.24,'#2a9d8f',0,0.2,0),bx(0.05,0.14,0.05,'#d8d0b0',0.14,0.07,0.1),bx(0.16,0.06,0.16,'#e76f51',0.14,0.16,0.1)]),
    ember:merge([bx(0.12,0.36,0.12,'#ff9e5e',0,0.18,0,0.2,0,0.15),bx(0.1,0.26,0.1,'#ffd166',0.12,0.13,0.05,-0.2,0,-0.2),bx(0.08,0.2,0.08,'#ff6b3d',-0.1,0.1,-0.06,0.25,0,0.1),bx(0.3,0.05,0.3,'#3a2a28',0,0.02,0)])};
  MAT.model=new THREE.MeshLambertMaterial({vertexColors:true});
  MAT.flash=new THREE.MeshLambertMaterial({vertexColors:true,emissive:new THREE.Color(0xffffff),emissiveIntensity:0.75});
  MAT.hero=HERO_COLORS.map(()=>new THREE.MeshLambertMaterial({vertexColors:true,transparent:true}));
  MAT.water=new THREE.MeshBasicMaterial({color:0x5ee6a0});
  MAT.orb=new THREE.MeshBasicMaterial({color:0x80ed99});
  MAT.rune=new THREE.MeshBasicMaterial({color:0xe056fd});
  MAT.star=new THREE.MeshBasicMaterial({color:0xf3c4fb});
  MAT.key=new THREE.MeshBasicMaterial({vertexColors:true});
  MAT.coin=MEDALS.map(m=>new THREE.MeshLambertMaterial({color:m.c,emissive:new THREE.Color(m.c).multiplyScalar(0.35)}));
  MAT.fxAdd=()=>new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  heroCols=HERO_COLORS.map(c=>new THREE.Color(c));enemyCol=new THREE.Color('#ff7b54');
}
function init3D(){
  renderer=new THREE.WebGLRenderer({canvas:gl,antialias:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);
  scene=new THREE.Scene();scene.background=new THREE.Color(0x07090d);scene.fog=new THREE.Fog(0x07090d,9,24);
  hemi=new THREE.HemisphereLight(0xa8b6e8,0x241420,0.6*LF);scene.add(hemi);
  sun=new THREE.DirectionalLight(0xffe3b8,0.38*LF);sun.position.set(0.6,1,0.35);scene.add(sun);
  for(let i=0;i<4;i++){const l=new THREE.PointLight(0xffffff,1.25*LF,7.5,1.4);heroLights.push(l);scene.add(l);}
  for(let i=0;i<4;i++){const l=new THREE.PointLight(0xff4d6d,1.5*LF,9,1.4);bossLights.push(l);scene.add(l);}
  levelGroup=new THREE.Group();entGroup=new THREE.Group();scene.add(levelGroup,entGroup);
  buildModels();
  const inst=(geo,mat,n)=>{const m=new THREE.InstancedMesh(geo,mat,n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);for(let i=0;i<n;i++)m.setColorAt(i,tmpC.set(0xffffff));m.count=0;m.frustumCulled=false;scene.add(m);return m;};
  PM.arrow=inst(GEO.arrow,new THREE.MeshBasicMaterial({vertexColors:true}),MAXB);
  PM.dagger=inst(GEO.dagger,new THREE.MeshBasicMaterial({vertexColors:true}),MAXB);
  PM.orb=inst(new THREE.IcosahedronGeometry(0.13,0),new THREE.MeshBasicMaterial({color:0xffffff}),MAXB);
  PM.glow=inst(new THREE.IcosahedronGeometry(0.28,0),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.35,blending:THREE.AdditiveBlending,depthWrite:false}),MAXB);
  PM.enemy=inst(new THREE.BoxGeometry(0.2,0.2,0.2),new THREE.MeshBasicMaterial({color:0xffffff}),MAXB);
  partMesh=inst(new THREE.BoxGeometry(0.1,0.1,0.1),new THREE.MeshBasicMaterial({color:0xffffff}),MAXP);
  doorMesh=inst(GEO.bars,new THREE.MeshLambertMaterial({vertexColors:true}),MAXD);
  shadowMesh=new THREE.InstancedMesh(new THREE.CircleGeometry(1,10),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.38,depthWrite:false}),MAXS);
  shadowMesh.count=0;shadowMesh.frustumCulled=false;scene.add(shadowMesh);
  ringMesh=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1.4,48,1,true),new THREE.MeshBasicMaterial({color:0xe63946,transparent:true,opacity:0.28,side:THREE.DoubleSide,depthWrite:false}));
  ringMesh.visible=false;scene.add(ringMesh);
  orbitCam=new THREE.PerspectiveCamera(50,1,0.1,200);
  for(let i=0;i<4;i++)cams.push(new THREE.PerspectiveCamera(62,1,0.1,45));
  teamRing=new THREE.InstancedMesh(new THREE.RingGeometry(0.62,0.92,24),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.75,depthWrite:false}),8);teamRing.count=0;teamRing.frustumCulled=false;scene.add(teamRing);
  initFX();
}
function floorTexture(kind,F){
  const P=8;
  return pixTex(N*P,N*P,g=>{
    const rnd=mulberry32(kind==='arena'?5:G.seed%100000+7);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const px=x*P,py=y*P;
      if(grid[y*N+x]!==1){
        const n=rnd();g.fillStyle=F.slab[n<0.5?0:(n<0.85?1:2)];g.fillRect(px,py,P,P);
        g.fillStyle=F.grout;g.fillRect(px,py+P-1,P,1);g.fillRect(px+P-1,py,1,P);
        if(n>0.86){g.fillStyle='rgba(255,255,255,.07)';g.fillRect(px+2+((n*97|0)%3),py+2+((n*31|0)%3),2,1);}
        if(n<0.05){g.fillStyle='rgba(0,0,0,.35)';g.fillRect(px+1,py+3,5,1);g.fillRect(px+4,py+4,1,2);}
        if(kind==='race'){g.fillStyle=hexA(HERO_COLORS[quadOf(x,y)],0.09);g.fillRect(px,py,P,P);
          if(F.deco==='moss'&&rnd()<0.06&&nearWall(x,y)){g.fillStyle='rgba(70,140,60,.45)';g.fillRect(px+rnd()*4,py+rnd()*4,4,3);}
          if(F.deco==='puddle'&&rnd()<0.025){g.fillStyle='rgba(60,170,160,.32)';g.beginPath();g.ellipse(px+4,py+4,5,3,0,0,7);g.fill();}
          if(F.deco==='ember'&&rnd()<0.04){g.fillStyle='rgba(255,120,50,.55)';g.fillRect(px+rnd()*5,py+rnd()*6,3,1);g.fillRect(px+3,py+2,1,3);}}
        else{g.fillStyle='rgba(255,200,90,.06)';g.fillRect(px,py,P,P);}
      } else {g.fillStyle='#0b0e14';g.fillRect(px,py,P,P);}
    }
    if(kind==='race'&&G.layout){
      for(let k=0;k<4;k++){
        const pts=G.layout.centers.map(c=>rotPt(c.x,c.y,k).map(v=>v*S*P));
        g.lineCap='square';
        g.strokeStyle=F.trim;g.lineWidth=2.4*P;g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();
        g.strokeStyle=F.carpet;g.lineWidth=2*P;g.stroke();
        g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=1;g.setLineDash([2,6]);g.stroke();g.setLineDash([]);
      }
      for(const h of G.heroes){
        if(h.boss){const r=h.boss.room,gx=r%6,gy=(r/6)|0,x0=(gx*CELL+1)*P,y0=(gy*CELL+1)*P,cx=x0+3.5*P,cy=y0+3.5*P;
          g.fillStyle=hexA(F.bossCol,0.16);g.fillRect(x0,y0,7*P,7*P);g.strokeStyle=hexA(F.trim,0.6);g.lineWidth=2;
          for(const rr of [2.8,2.2])  {g.beginPath();g.arc(cx,cy,rr*P,0,Math.PI*2);g.stroke();}
          for(let i=0;i<8;i++){const a=i*Math.PI/4;g.beginPath();g.moveTo(cx+Math.cos(a)*2.2*P,cy+Math.sin(a)*2.2*P);g.lineTo(cx+Math.cos(a)*2.8*P,cy+Math.sin(a)*2.8*P);g.stroke();}}
        const sx=h.sx*S*P,sy=h.sy*S*P;g.strokeStyle=hexA(h.color,0.8);g.lineWidth=2;g.beginPath();g.arc(sx,sy,1.6*P,0,Math.PI*2);g.stroke();
        const gr=g.createRadialGradient(sx,sy,2,sx,sy,3.4*P);gr.addColorStop(0,hexA(h.color,0.4));gr.addColorStop(1,hexA(h.color,0));g.fillStyle=gr;g.fillRect(sx-4*P,sy-4*P,8*P,8*P);
      }
    } else if(kind==='arena'){
      g.strokeStyle='rgba(255,209,102,.5)';g.lineWidth=2;g.beginPath();g.arc(N*P/2,N*P/2,5*P,0,Math.PI*2);g.stroke();g.beginPath();g.arc(N*P/2,N*P/2,9*P,0,Math.PI*2);g.stroke();
      g.beginPath();g.moveTo(N*P/2,12*P);g.lineTo(N*P/2,42*P);g.stroke();
    }
  });
}
function nearWall(x,y){return solidT(x-1,y)||solidT(x+1,y)||solidT(x,y-1)||solidT(x,y+1);}
function stoneTex(F){
  return pixTex(16,16,g=>{const r=mulberry32(3),base=new THREE.Color(F.wall);g.fillStyle=F.wall;g.fillRect(0,0,16,16);
    const sh=f=>'#'+base.clone().multiplyScalar(f).getHexString();
    for(let row=0;row<4;row++){const y=row*4,off=(row%2)*4;g.fillStyle=sh(0.55);g.fillRect(0,y+3,16,1);for(let x=off;x<16;x+=8)g.fillRect(x,y,1,3);
      for(let i=0;i<7;i++){g.fillStyle=r()<0.5?sh(1.15):sh(0.82);g.fillRect((r()*16)|0,y+((r()*3)|0),1,1);}}
    g.fillStyle=sh(1.25);g.fillRect(0,0,16,1);});
}
function clearEntityRefs(){for(const h of G.heroes){h.mesh=h.tomb=h.coin=null;}pickMeshes.clear();for(const m of fxMeshes.values()){if(m.geometry)m.geometry.dispose();if(m.material&&m.material.dispose)m.material.dispose();}fxMeshes.clear();parts=[];}
function build3D(kind){
  if(!renderer)return;
  for(const o of levelGroup.children){if(o.userData.own){if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}}if(o.userData.ownMat&&o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}if(o.userData.ownGeo&&o.geometry)o.geometry.dispose();if(o.isInstancedMesh&&o.dispose)o.dispose();}
  levelGroup.clear();entGroup.clear();clearEntityRefs();torchList.length=0;flameMesh=glowMesh=null;
  const F=kind==='arena'?{slab:['#3a3428','#3e382b','#443d2f'],grout:'#1f1b14',wall:'#8a7a5a',torch:'#ffb347',bg:0x0d0a06,deco:'',trim:'#ffd166',carpet:'#6b1d2a',bossCol:'#ffd166'}:FLOORS[clamp(G.floor-1,0,2)];
  scene.background.setHex(F.bg);scene.fog.color.setHex(F.bg);
  const fm=new THREE.Mesh(new THREE.PlaneGeometry(N,N),new THREE.MeshPhongMaterial({map:floorTexture(kind,F),shininess:8,specular:0x111111}));
  fm.rotation.x=-Math.PI/2;fm.position.set(N/2,0,N/2);fm.userData.own=true;levelGroup.add(fm);
  const list=[];for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y*N+x]===1&&nearFloor(x,y))list.push([x,y]);
  const wmat=new THREE.MeshPhongMaterial({map:stoneTex(F),shininess:4,specular:0x080808});
  const wm=new THREE.InstancedMesh(GEO.wall,wmat,list.length),white=new THREE.Color(0xffffff),rnd=mulberry32(9);wm.userData.ownMat=true;
  list.forEach(([x,y],i)=>{dummy.position.set(x+0.5,WALL_H/2,y+0.5);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();wm.setMatrixAt(i,dummy.matrix);
    const v=0.88+rnd()*0.2;tmpC.copy(white);if(kind==='race')tmpC.lerp(heroCols[quadOf(x,y)],0.18);tmpC.multiplyScalar(v);wm.setColorAt(i,tmpC);});
  wm.instanceMatrix.needsUpdate=true;if(wm.instanceColor)wm.instanceColor.needsUpdate=true;levelGroup.add(wm);
  const torches=[];
  if(kind==='race'&&G.layout){for(let k=0;k<4;k++)for(const t of G.layout.torches){const [x,y]=rotPt(t.x,t.y,k),[dx,dy]=rotDir(t.dx,t.dy,k);torches.push({x:x*S,z:y*S,dx,dy});}
    const props={};for(let k=0;k<4;k++)for(const p of G.layout.props){const [x,y]=rotPt(p.x,p.y,k);const kind2=p.kind==='deco'?F.deco:p.kind;(props[kind2]=props[kind2]||[]).push({x:x*S,z:y*S,rot:p.rot+k});}
    if(assetsReady){const alt={crate:['crate','crates'],barrel:['barrel','keg']};for(const kd of Object.keys(alt))if(props[kd]){const ps=props[kd];delete props[kd];ps.forEach((p,i)=>{const k2=alt[kd][(i*7+3)%3===0?1:0];(props['kk_'+k2]=props['kk_'+k2]||[]).push(p);});}
      const PS={kk_crate:0.46,kk_crates:0.8,kk_barrel:0.42,kk_keg:0.5};for(const k2 of Object.keys(PS))if(props[k2]){const b=bakeProp(k2.slice(3),PS[k2]);if(b){const m=new THREE.InstancedMesh(b.geo,b.mat,props[k2].length);m.userData.ownGeo=true;props[k2].forEach((p,i)=>{dummy.position.set(p.x,0,p.z);dummy.rotation.set(0,p.rot,0);dummy.scale.set(1,1,1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});m.instanceMatrix.needsUpdate=true;levelGroup.add(m);}delete props[k2];}}
    for(const [kd,ps] of Object.entries(props)){const g=GEO.props[kd];if(!g)continue;const m=new THREE.InstancedMesh(g,MAT.model,ps.length);ps.forEach((p,i)=>{dummy.position.set(p.x,0,p.z);dummy.rotation.set(0,p.rot,0);dummy.scale.set(1,1,1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);});m.instanceMatrix.needsUpdate=true;levelGroup.add(m);}
  } else if(kind==='arena'){for(const [x,y] of [[13,13],[41,13],[41,41],[13,41],[27,13],[27,41],[13,27],[41,27]]){const cx=x+0.5,cz=y+0.5;torches.push({x:cx,z:cz,dx:0,dy:0,stand:true});}}
  if(torches.length){
    const kkS=assetsReady&&bakeProp('torch_mounted',0.42),sconce=kkS?kkS.geo:merge([bx(0.12,0.3,0.12,'#2b2f38',0,-0.12,0),bx(0.2,0.06,0.2,'#3b404c',0,0.04,0)]),stand=merge([bx(0.12,0.9,0.12,'#2b2f38',0,0.45,0),bx(0.36,0.12,0.36,'#3b404c',0,0.92,0)]);
    const sm=new THREE.InstancedMesh(sconce,kkS?kkS.mat:MAT.model,torches.length),st=new THREE.InstancedMesh(stand,MAT.model,torches.length);let ns=0,nt=0;
    flameMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.14,0.2,0.14),new THREE.MeshBasicMaterial({color:new THREE.Color(F.torch)}),torches.length);
    glowMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.34,0.4,0.34),new THREE.MeshBasicMaterial({color:new THREE.Color(F.torch),transparent:true,opacity:0.28,blending:THREE.AdditiveBlending,depthWrite:false}),torches.length);
    flameMesh.userData.own=true;glowMesh.userData.own=true;
    for(const t of torches){t.y=t.stand?1.08:0.82;t.fx=t.x+t.dx*0.12;t.fz=t.z+t.dy*0.12;t.ph=R()*6;
      dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);
      if(t.stand){dummy.position.set(t.x,0,t.z);dummy.updateMatrix();st.setMatrixAt(nt++,dummy.matrix);}else{if(kkS){dummy.position.set(t.x+t.dx*0.02,0.5,t.z+t.dy*0.02);dummy.rotation.set(0,Math.atan2(t.dx,t.dy),0);}else dummy.position.set(t.fx,0.72,t.fz);dummy.updateMatrix();sm.setMatrixAt(ns++,dummy.matrix);}
      torchList.push(t);}
    sm.userData.ownGeo=st.userData.ownGeo=true;sm.count=ns;st.count=nt;sm.instanceMatrix.needsUpdate=true;st.instanceMatrix.needsUpdate=true;
    levelGroup.add(sm,st,flameMesh,glowMesh);
  }
  for(let i=0;i<4;i++){const l=bossLights[i];l.color.set(F.bossCol);l.visible=false;}
  if(kind==='race')G.heroes.forEach((h,i)=>{if(h.boss&&i<4){const l=bossLights[i];l.visible=true;l.position.set(h.boss.hx*S,2.3,h.boss.hy*S);}});
  else for(let i=0;i<4;i++){const l=bossLights[i],c=[[16,16],[38,16],[38,38],[16,38]][i];l.visible=true;l.color.set('#ffb347');l.position.set(c[0],2.2,c[1]);}
  for(const d of G.doorTiles)d.a=grid[d.t]===2?1:0;
}
function burst(x,y,col,n,sp,hgt){const c=new THREE.Color(col);for(let i=0;i<n&&parts.length<MAXP;i++){const a=R()*Math.PI*2,s=sp*(0.4+R()*0.9);parts.push({x:x*S,y:hgt||0.5,z:y*S,vx:Math.cos(a)*s,vy:1+R()*2.2*sp,vz:Math.sin(a)*s,life:0.45+R()*0.5,c});}}
function angLerp(a,b,k){return a+angDiff(a,b)*k;}
function wantYaw(h){
  if(h.human)return h.heading;
  if(G.mapKind==='arena'&&G.duel&&G.duel.a!==G.duel.b){const o=h===G.duel.a?G.duel.b:G.duel.a;return Math.atan2(o.y-h.y,o.x-h.x);}
  if(h.local&&G.phase==='race'&&!h.finished){const rid=roomId(h.x,h.y);for(const e of G.enemies)if(!e.dead&&e.q===h.q&&e.active&&e.room===rid)return h.heading;}
  return h.local?h.moveA:h.heading;
}
function fxMesh(key,make){let m=fxMeshes.get(key);if(!m){m=make();fxMeshes.set(key,m);entGroup.add(m);}m.userData.seen=true;return m;}
function sync(dt,now){
  const inArena=G.mapKind==='arena';let sN=0,ringN=0;
  const sh=(x,y,r)=>{if(sN>=MAXS)return;dummy.position.set(x*S,0.02,y*S);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(r,r,1);dummy.updateMatrix();shadowMesh.setMatrixAt(sN++,dummy.matrix);};
  for(const m of fxMeshes.values())m.userData.seen=false;
  const playing=h=>!inArena||!!(G.duel&&(h===G.duel.a||h===G.duel.b));
  G.heroes.forEach((h,i)=>{
    const inPlay=playing(h)&&G.phase!=='menu';
    if(h.mesh&&assetsReady&&!h.actor){entGroup.remove(h.mesh);h.mesh=null;}
    if(!h.mesh){if(assetsReady){h.actor=makeActor(h.cls,HERO_COLORS[h.id]);h.mesh=h.actor.grp;}else h.mesh=new THREE.Mesh(heroGeo(h),MAT.hero[h.id]);h.tomb=new THREE.Mesh(GEO.tomb,MAT.model);h.coin=new THREE.Mesh(GEO.coin,MAT.coin[0]);entGroup.add(h.mesh,h.tomb,h.coin);h.lx=h.x;h.ly=h.y;}
    h.camYaw=h.human?h.heading:angLerp(h.camYaw,wantYaw(h),1-Math.exp(-6*dt));
    const vis=inPlay&&!h.dead;h.mesh.visible=vis;
    const l=heroLights[i];l.visible=vis;
    if(vis){const mv=Math.hypot(h.x-h.lx,h.y-h.ly);if(mv>0.05)h.walk+=dt*13;
      const sw=h.swingT>0?Math.sin((0.2-h.swingT)/0.2*Math.PI)*0.25:0;
      const blink=h.invuln>0&&!h.finished&&h.dashT<=0&&Math.floor(now*16)%2===0,op=h.shadowT>0?0.25:(h.dashT>0?0.55:(blink?0.5:1));
      if(h.actor){const a=h.actor;h.mesh.position.set(h.x*S,0,h.y*S);h.mesh.rotation.set(0,Math.PI/2-(h.swingT>0?h.aim:h.camYaw),0);a.mat.opacity=op;a.mat.emissiveIntensity=h.flash>0?0.9:0.12;a.mat.emissive.copy(h.flash>0?tmpC.set(0xff6060):a.tint);
        heroAnim(h,a,dt,mv>0.05);stepActor(a,dt,true);if(ringN<8){dummy.position.set(h.x*S,0.03,h.y*S);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(0.42,0.42,1);dummy.updateMatrix();teamRing.setMatrixAt(ringN,dummy.matrix);teamRing.setColorAt(ringN,heroCols[h.id]);ringN++;}}
      else{h.mesh.position.set(h.x*S,mv>0.05?Math.abs(Math.sin(h.walk))*0.07:0,h.y*S);h.mesh.rotation.set(sw*0.4,Math.PI/2-(h.swingT>0?h.aim:h.camYaw),0);MAT.hero[h.id].opacity=op;}
      l.color.set(HERO_COLORS[h.id]).lerp(tmpC.set(0xffd9a0),0.55);l.position.set(h.x*S,1.5,h.y*S);l.intensity=(1.15+Math.sin(now*9+i)*0.06)*LF;sh(h.x,h.y,0.34);}
    h.lx=h.x;h.ly=h.y;
    h.tomb.visible=inPlay&&h.dead;if(h.dead)h.tomb.position.set(h.x*S,0,h.y*S);
    const coin=!inArena&&h.finished&&h.place>=0;h.coin.visible=coin;
    if(coin){h.coin.material=MAT.coin[h.place];h.coin.position.set(h.x*S,1.65+Math.sin(now*3)*0.06,h.y*S);h.coin.rotation.y=now*3;}
  });
  for(let i=G.heroes.length;i<4;i++)heroLights[i].visible=false;
  teamRing.count=ringN;teamRing.instanceMatrix.needsUpdate=true;if(teamRing.instanceColor)teamRing.instanceColor.needsUpdate=true;
  const camPos=cams.map(c=>c.position),near=(x,z,r)=>{for(const p of camPos)if((p.x-x)**2+(p.z-z)**2<r*r)return true;return G.intro&&G.intro.kind==='floor';};
  const fl=clamp(G.floor-1,0,2);
  for(const e of G.enemies){
    if(!e.mesh){if(e.dead)continue;e.s0=e.minionOf?0.75:1;e.yaw=R()*Math.PI*2;
      if(assetsReady){e.actor=makeActor(e.type==='boss'?'boss'+fl:e.type);e.mesh=e.actor.grp;e.mesh.scale.setScalar(e.s0);}
      else e.mesh=new THREE.Mesh(e.type==='boss'?GEO.boss[fl]:GEO[e.type],MAT.model);
      e.lx=e.x;e.ly=e.y;entGroup.add(e.mesh);}
    const a=e.actor;
    if(e.dead){
      if(a){if(!a.dying){a.dying=1.3;burst(e.x,e.y,e.col,e.type==='boss'?40:8,e.type==='boss'?2.4:1);play(a,a.rig==='skel'?'Death_C_Skeletons':'Death_A',{once:true,clamp:true,fade:0.05,speed:1.4});a.mat.emissiveIntensity=0;}
        if(a.dying>0){a.dying-=dt;const vis=a.dying>0;e.mesh.visible=vis;if(vis){a.mat.opacity=Math.min(1,a.dying*2.5);stepActor(a,dt,true);}}}
      else if(e.mesh.visible){e.mesh.visible=false;burst(e.x,e.y,e.col,e.type==='boss'?50:12,e.type==='boss'?2.6:1.2);}
      continue;}
    const h=G.heroes[e.q];
    if(e.active||h.cine)e.yaw=angLerp(e.yaw,Math.atan2(h.y-e.y,h.x-e.x),1-Math.exp(-8*dt));
    const moving=Math.hypot(e.x-e.lx,e.y-e.ly)>0.03;e.lx=e.x;e.ly=e.y;
    const blink=Math.floor(now*14)%2===0,flash=e.hitFlash>0||((e.tele>0||(e.warn&&e.active))&&blink);
    if(a){const vis=near(e.x*S,e.y*S,26);e.mesh.visible=vis;e.mesh.position.set(e.x*S,0,e.y*S);e.mesh.rotation.y=Math.PI/2-e.yaw;
      a.mat.emissive.set(e.tele>0?0xff3b3b:0xffffff);a.mat.emissiveIntensity=flash?(e.hitFlash>0?0.8:0.35):0;
      if(vis){enemyAnim(e,a,dt,moving);stepActor(a,dt,true);}}
    else{let y=0,sx=e.s0,sy=e.s0;
      if(e.type==='grunt'&&e.active){const q=Math.sin(now*14+e.hx);sy=e.s0*(1+q*0.12);sx=e.s0*(1-q*0.06);}
      if(e.type==='shooter')y=Math.sin(now*3+e.hx)*0.08;
      if(e.type==='boss'){const q=Math.sin(now*(e.hp<e.maxHp*0.5?10:4));sy=1+q*0.04;sx=1-q*0.02;if(h.cine)sy*=1+Math.sin(now*20)*0.03;}
      e.mesh.position.set(e.x*S,y,e.y*S);e.mesh.scale.set(sx,sy,sx);e.mesh.rotation.y=Math.PI/2-e.yaw;
      e.mesh.material=flash?MAT.flash:MAT.model;}
    if(e.teleObj&&e.tele>0){const k=1-e.tele/(e.teleDur||0.6),aimed=e.type==='boss'&&e.nextPat===1;
      const m=fxMesh(e.teleObj,()=>{const mat=MAT.fxAdd();mat.color.set(e.type==='boss'&&e.nextPat===2?'#c77dff':'#ff3b3b');
        const g=aimed?new THREE.RingGeometry(0.6,5.5,16,1,-e.teleA-0.4,0.8):new THREE.RingGeometry(0.88,1,32);const mm=new THREE.Mesh(g,mat);mm.rotation.x=-Math.PI/2;return mm;});
      m.position.set(e.x*S,0.04,e.y*S);if(!aimed){const r=e.r*S+k*(e.type==='boss'?3.2:2.2);m.scale.set(r,r,1);}m.material.opacity=0.25+0.45*k*(blink?1:0.7);}
    sh(e.x,e.y,e.type==='boss'?0.9:(e.type==='elite'?0.5:0.32));
  }
  for(const c of G.chests){
    if(!c.mesh){if(assetsReady&&ASSET.prop.chest){c.mesh=ASSET.prop[c.tier?'chest_gold':'chest'].clone(true);c.mesh.traverse(n=>{if(n.isMesh)n.material=ASSET.propMat||(ASSET.propMat=lambertFrom(n.material));});const b=new THREE.Box3().setFromObject(c.mesh),k=0.62/Math.max(0.01,b.max.x-b.min.x,b.max.z-b.min.z);c.mesh.scale.setScalar(k);c.lid=c.mesh.getObjectByName(c.tier?'chest_gold_lid':'chest_lid');}
      else c.mesh=new THREE.Mesh(GEO.chestC[c.tier],MAT.model);c.mesh.position.set(c.x*S,0,c.y*S);const o=G.heroes[c.q];c.mesh.rotation.y=Math.PI/2-Math.atan2(o.sy-c.y,o.sx-c.x);c.lockM=new THREE.Mesh(GEO.lock,MAT.model);entGroup.add(c.mesh,c.lockM);c.shown=false;}
    if(c.lid&&c.shown)c.lid.rotation.x=Math.max(c.lid.rotation.x-dt*6,-1.9);
    if(c.opened&&!c.shown){c.shown=true;if(!c.lid)c.mesh.geometry=GEO.chestO[c.tier];burst(c.x,c.y,c.tier?'#4ea8ff':'#ffd166',20,1.4,0.4);}
    const locked=!c.opened&&!roomClear(c);c.lockM.visible=locked;
    if(locked){c.lockM.position.set(c.x*S,0.85+Math.sin(now*3)*0.05,c.y*S);c.lockM.rotation.y=now*1.5;}
  }
  const seen=new Set();
  for(const p of G.pickups){seen.add(p);let m=pickMeshes.get(p);
    if(!m){if(p.big){m=new THREE.Group();m.add(new THREE.Mesh(GEO.fountain,MAT.model));const w=new THREE.Mesh(GEO.water,MAT.water);w.position.y=0.3;m.add(w);m.userData.w=w;}else m=new THREE.Mesh(GEO.orb,MAT.orb);
      m.position.set(p.x*S,0,p.y*S);entGroup.add(m);pickMeshes.set(p,m);}
    if(!p.big){m.position.y=0.3+Math.sin(now*4+p.x)*0.06;m.rotation.y=now*2;}
  }
  for(const [p,m] of pickMeshes)if(!seen.has(p)){if(p.big)m.userData.w.visible=false;else{entGroup.remove(m);pickMeshes.delete(p);}}
  for(const r of G.runes){
    if(!r.mesh){r.mesh=new THREE.Group();const ring=new THREE.Mesh(GEO.ring,MAT.rune);ring.position.y=0.05;const k=new THREE.Mesh(GEO.key,MAT.key);r.mesh.add(ring,k);r.mesh.userData.k=k;r.mesh.position.set(r.x*S,0,r.y*S);entGroup.add(r.mesh);}
    r.mesh.visible=!r.used;const k=r.mesh.userData.k;k.rotation.y=now*2;k.position.y=0.6+Math.sin(now*3)*0.08;const s=1+r.hold;r.mesh.scale.set(s,1,s);
  }
  for(const f of G.fx)burst(f.x,f.y,f.c,f.n,f.sp,0.55);G.fx.length=0;
  for(const s of G.swings){const m=fxMesh(s,()=>{const g=new THREE.RingGeometry(0.12,s.reach*S+0.15,14,1,-s.a-s.arc/2,s.arc);const mat=MAT.fxAdd();mat.color.set(s.col);const mm=new THREE.Mesh(g,mat);mm.rotation.x=-Math.PI/2;mm.position.set(s.x*S,0.45,s.y*S);return mm;});m.material.opacity=0.75*(1-s.t/0.22);}
  for(const b of G.booms){const m=fxMesh(b,()=>{const mat=MAT.fxAdd();mat.color.set(b.col);const mm=new THREE.Mesh(new THREE.RingGeometry(0.75,1,20),mat);mm.rotation.x=-Math.PI/2;mm.position.set(b.x*S,0.3,b.y*S);return mm;});const k=b.t/0.35,r=b.r*S*(0.35+0.65*k);m.scale.set(r,r,1);m.material.opacity=0.8*(1-k);}
  for(const kf of G.keyFx){const m=fxMesh(kf,()=>new THREE.Mesh(GEO.key,MAT.key));const h=G.heroes[kf.h],t=kf.t;const ex=h.x*S,ez=h.y*S,sx0=kf.x*S,sz0=kf.y*S;const k=ease(clamp((t-0.35)/0.6,0,1));m.position.set(sx0+(ex-sx0)*k,0.5+Math.min(t,0.35)*3-k*0.6,sz0+(ez-sz0)*k);m.rotation.y=now*6;}
  for(const [k2,m] of fxMeshes)if(!m.userData.seen){entGroup.remove(m);if(m.geometry&&m.geometry!==GEO.key)m.geometry.dispose();if(m.material&&m.material!==MAT.key)m.material.dispose();fxMeshes.delete(k2);}
  const cnt={arrow:0,dagger:0,orb:0,enemy:0};
  for(const p of G.projs){
    const kind=p.kind==='melee'?'orb':p.kind,M=PM[kind],n=cnt[kind];if(n>=MAXB)continue;
    dummy.position.set(p.x*S,p.team==='h'?0.55:0.5,p.y*S);dummy.scale.set(1,1,1);
    if(kind==='arrow')dummy.rotation.set(0,-Math.atan2(p.vy,p.vx),0);
    else if(kind==='dagger')dummy.rotation.set(0,-Math.atan2(p.vy,p.vx)+now*25,0);
    else if(kind==='orb'){dummy.rotation.set(now*5,now*4,0);const s=(p.s&&p.multishot>1)?0.9:1.1;dummy.scale.set(s,s,s);}
    else{dummy.rotation.set(now*9+n,now*7,0);dummy.scale.setScalar(1.2);}
    dummy.updateMatrix();M.setMatrixAt(n,dummy.matrix);
    const col=p.team==='h'?heroCols[p.owner]:enemyCol;
    if(kind==='orb'){M.setColorAt(n,col);PM.glow.setMatrixAt(n,dummy.matrix);PM.glow.setColorAt(n,col);}
    else if(kind==='enemy')M.setColorAt(n,col);
    else M.setColorAt(n,tmpC.copy(col).lerp(new THREE.Color(0xffffff),0.6));
    cnt[kind]++;
  }
  for(const k of ['arrow','dagger','orb','enemy']){const M=PM[k];M.count=cnt[k];M.instanceMatrix.needsUpdate=true;M.instanceColor.needsUpdate=true;}
  PM.glow.count=cnt.orb;PM.glow.instanceMatrix.needsUpdate=true;PM.glow.instanceColor.needsUpdate=true;
  let k=0;const keep=[];
  for(const q of parts){q.life-=dt;if(q.life<=0)continue;q.vy-=9*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;if(q.y<0.05){q.y=0.05;q.vy*=-0.3;q.vx*=0.7;q.vz*=0.7;}keep.push(q);
    dummy.position.set(q.x,q.y,q.z);dummy.rotation.set(q.life*5,q.life*3,0);const s=Math.min(1,q.life*2.2);dummy.scale.set(s,s,s);dummy.updateMatrix();partMesh.setMatrixAt(k,dummy.matrix);partMesh.setColorAt(k,q.c);k++;}
  parts=keep;partMesh.count=k;partMesh.instanceMatrix.needsUpdate=true;partMesh.instanceColor.needsUpdate=true;
  let nd=0;const gold=new THREE.Color('#ffd166'),iron=new THREE.Color(0xffffff);
  for(const d of G.doorTiles){
    const tgt=grid[d.t]===2?1:0;d.a+=(tgt-d.a)*Math.min(1,dt*9);if(d.a<0.01||nd>=MAXD)continue;
    const x=(d.t%N)+0.5,z=((d.t/N)|0)+0.5;dummy.position.set(x,WALL_H/2-(1-d.a)*(WALL_H+0.05),z);dummy.rotation.set(0,d.orient==='h'?Math.PI/2:0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
    doorMesh.setMatrixAt(nd,dummy.matrix);doorMesh.setColorAt(nd,d.gate?gold:iron);nd++;
  }
  doorMesh.count=nd;doorMesh.instanceMatrix.needsUpdate=true;doorMesh.instanceColor.needsUpdate=true;
  if(flameMesh){torchList.forEach((t,i)=>{const f=0.85+Math.sin(now*11+t.ph)*0.12+Math.sin(now*23+t.ph*2)*0.06;dummy.rotation.set(0,now*2+t.ph,0);
    dummy.position.set(t.stand?t.x:t.fx,t.y+f*0.05,t.stand?t.z:t.fz);dummy.scale.set(f,f*1.2,f);dummy.updateMatrix();flameMesh.setMatrixAt(i,dummy.matrix);dummy.scale.set(f*1.1,f*1.1,f*1.1);dummy.updateMatrix();glowMesh.setMatrixAt(i,dummy.matrix);});
    flameMesh.instanceMatrix.needsUpdate=true;glowMesh.instanceMatrix.needsUpdate=true;}
  for(const l of bossLights)if(l.visible)l.intensity=(1.4+Math.sin(now*7+l.position.x)*0.15)*LF;
  shadowMesh.count=sN;shadowMesh.instanceMatrix.needsUpdate=true;
  const ring=inArena&&G.duel&&G.duel.ring>0;ringMesh.visible=!!ring;if(ring){const r=G.duel.ring*S;ringMesh.scale.set(r,1,r);ringMesh.position.set(N/2,0.7,N/2);}
  if(G.phase==='outro'&&G.outro&&Math.floor(now*6)!==Math.floor((now-dt)*6)){const h=G.outro.h;burst(h.x+rand(-30,30),h.y+rand(-30,30),HERO_COLORS[(R()*4)|0],10,1.6,1.8);}
}
function views(){
  if(G.phase==='menu'||!G.heroes.length)return [{orbit:true,r:[0,0,1,1]}];
  if((G.phase==='outro'||G.phase==='champion')&&G.outro)return [{h:G.outro.h,r:[0,0,1,1]}];
  let list;
  if(G.mapKind==='arena'&&G.duel){const d=[G.duel.a,G.duel.b],hum=d.filter(h=>h.human&&h.local);list=hum.length?hum:d;}
  else{const hum=G.heroes.filter(h=>h.human&&h.local);list=hum.length?hum:G.heroes;}
  if(list.length===1)return [{h:list[0],r:[0,0,1,1]}];
  if(list.length===2)return [{h:list[0],r:[0,0,0.5,1]},{h:list[1],r:[0.5,0,0.5,1]}];
  const pos=[[0,0],[0.5,0],[0.5,0.5],[0,0.5]];
  return list.map(h=>({h,r:[pos[h.q][0],pos[h.q][1],0.5,0.5]}));
}
function chasePose(h,dt){
  const yaw=h.camYaw,cd=SET.camDist,pt=h.pitch||0,dist=CAM_D*cd*(1-pt*0.25),ht=Math.max(1.2,CAM_H*cd+pt*2.2),tx=h.x*S-Math.cos(yaw)*dist,tz=h.y*S-Math.sin(yaw)*dist;
  let st=vstate.get(h.id);if(!st){st={x:tx,z:tz};vstate.set(h.id,st);}
  const k=Math.hypot(st.x-tx,st.z-tz)>5?1:1-Math.exp(-10*dt);st.x+=(tx-st.x)*k;st.z+=(tz-st.z)*k;
  return [st.x,ht,st.z,h.x*S+Math.cos(yaw)*1.5,0.4-pt*0.7,h.y*S+Math.sin(yaw)*1.5];
}
const QC=[[13.5,13.5],[40.5,13.5],[40.5,40.5],[13.5,40.5]];
function cineAmount(v){
  const h=v.h;if(!h)return 0;
  if(G.intro)return G.intro.t<G.intro.dur-0.5?1:(G.intro.dur-G.intro.t)/0.5;
  if(G.outro)return 1;
  if(h.cine)return h.cine.t<0.3?h.cine.t/0.3:(h.cine.dur-h.cine.t<0.4?(h.cine.dur-h.cine.t)/0.4:1);
  if(h.netCine)return 1;
  return 0;
}
function placeCam(cam,v,dt,now){
  const h=v.h;let p=chasePose(h,dt);
  if(G.intro&&G.intro.kind==='floor'&&G.mapKind==='race'){
    const t=ease(G.intro.t/(G.intro.dur-0.3)),[qx,qz]=QC[h.q],ox=(qx-N/2)*0.7,oz=(qz-N/2)*0.7,a=now*0.15;
    const s=[qx+ox+Math.cos(a)*4,24,qz+oz+Math.sin(a)*4,qx,0,qz];p=s.map((v2,i)=>v2+(p[i]-v2)*t);
  } else if(G.intro&&G.intro.kind==='duel'&&G.duel){
    const D=G.duel,mx=(D.a.x+D.b.x)/2*S,mz=(D.a.y+D.b.y)/2*S,a=now*0.45+(h===D.b?Math.PI:0),t=ease((G.intro.t-(G.intro.dur-0.8))/0.8);
    const s=[mx+Math.cos(a)*6,2.8,mz+Math.sin(a)*6,mx,0.6,mz];p=s.map((v2,i)=>v2+(p[i]-v2)*t);
  } else if(G.outro){
    const a=now*0.5,hx=h.x*S,hz=h.y*S;p=[hx+Math.cos(a)*3.2,1.9,hz+Math.sin(a)*3.2,hx,0.75,hz];
  } else if((h.cine&&h.cine.kind==='boss')||h.netCine){
    const b=h.boss,t=h.cine?h.cine.t/h.cine.dur:0.5,ba=Math.atan2(h.y-b.y,h.x-b.x),d=3.6-1.2*t,bx2=b.x*S,bz=b.y*S;
    p=[bx2+Math.cos(ba+0.35)*d,1.7-0.3*t,bz+Math.sin(ba+0.35)*d,bx2,0.85,bz];
  } else if(G.phase==='race'&&h.finished&&!h.dead){
    const a=now*0.4,hx=h.x*S,hz=h.y*S;p=[hx+Math.cos(a)*3.2,2,hz+Math.sin(a)*3.2,hx,0.6,hz];
  }
  let sx=0,sz=0;if(SET.shake&&h.local&&h.shake>0){sx=(R()-0.5)*h.shake*0.6;sz=(R()-0.5)*h.shake*0.6;}
  cam.position.set(p[0]+sx,p[1],p[2]+sz);cam.lookAt(p[3],p[4],p[5]);
}
function render3D(dt){
  const now=performance.now()/1000,vs=views();
  sync(dt,now);
  vs.forEach((v,i)=>{
    const w=Math.max(1,Math.round(v.r[2]*lowW)),hh=Math.max(1,Math.round(v.r[3]*lowH));
    const cam=v.cam=v.orbit?orbitCam:cams[i];
    if(v.orbit){const t=now*0.06;cam.position.set(N/2+Math.cos(t)*36,25,N/2+Math.sin(t)*36);cam.lookAt(N/2,0,N/2);v.fog=[40,110];}
    else{placeCam(cam,v,dt,now);const ar=G.mapKind==='arena',wide=G.intro&&G.intro.kind==='floor';v.fog=[wide?30:(ar?16:9),wide?70:(ar?42:24)];}
    cam.aspect=w/hh;cam.updateProjectionMatrix();
  });
  if(SET.fx&&composer){vigFx.blendMode.opacity.value=vs.length>1?0.35:1;viewsPass.vs=vs;composer.render(dt);}
  else drawViews(null,vs);
  return vs;
}
