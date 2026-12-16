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
const MIN_ACT=new Map(),_white=new THREE.Color(0xffffff);let teamRing=null,renderer=null,scene,levelGroup,entGroup,partMesh,shadowMesh,ringMesh,doorMesh,orbitCam,cams=[],parts=[],heroCols=[],enemyCol,hemi,sun;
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
  monk:c=>MODELS.knight(c),
  necro:c=>MODELS.mage(c)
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
    bones:merge([bx(0.34,0.05,0.06,'#e8e2d0',0,0.03,0,0,0.4,0),bx(0.07,0.07,0.09,'#d8d2c0',0.17,0.04,-0.07),bx(0.07,0.07,0.09,'#d8d2c0',-0.17,0.04,0.07),bx(0.26,0.05,0.05,'#d8d2c0',0.05,0.03,0.12,0,-0.9,0),bx(0.16,0.13,0.16,'#ece6d4',-0.14,0.07,-0.12,0,0.5,0),bx(0.04,0.04,0.02,'#222222',-0.12,0.09,-0.04,0,0.5,0)]),
    ice:merge([part(new THREE.OctahedronGeometry(0.16,0),'#bfe9ff',new THREE.Matrix4().compose(new THREE.Vector3(0,0.3,0),new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1,0.3,0.15)),new THREE.Vector3(0.7,2.2,0.7))),
      part(new THREE.OctahedronGeometry(0.12,0),'#8fd3ff',new THREE.Matrix4().compose(new THREE.Vector3(0.14,0.18,0.06),new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2,0,-0.5)),new THREE.Vector3(0.7,1.9,0.7))),
      part(new THREE.OctahedronGeometry(0.1,0),'#e8f7ff',new THREE.Matrix4().compose(new THREE.Vector3(-0.12,0.14,-0.05),new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2,0,0.55)),new THREE.Vector3(0.7,1.8,0.7))),bx(0.42,0.04,0.36,'#dff3ff',0,0.02,0)]),
    books:merge([bx(0.26,0.07,0.2,'#7a2e2e',0,0.035,0,0,0.2,0),bx(0.24,0.06,0.18,'#2e4a7a',0.01,0.1,0,0,-0.15,0),bx(0.22,0.06,0.17,'#5a6b2e',-0.01,0.16,0.01,0,0.35,0),bx(0.2,0.05,0.16,'#e8dcc0',0.2,0.025,0.14,0,0.9,0),bx(0.16,0.04,0.2,'#6b4a24',-0.2,0.02,-0.12,0,-0.4,0)]),
    ember:merge([bx(0.12,0.36,0.12,'#ff9e5e',0,0.18,0,0.2,0,0.15),bx(0.1,0.26,0.1,'#ffd166',0.12,0.13,0.05,-0.2,0,-0.2),bx(0.08,0.2,0.08,'#ff6b3d',-0.1,0.1,-0.06,0.25,0,0.1),bx(0.3,0.05,0.3,'#3a2a28',0,0.02,0)])};
  MAT.model=new THREE.MeshLambertMaterial({vertexColors:true});
  MAT.ice=new THREE.MeshLambertMaterial({vertexColors:true,emissive:new THREE.Color('#3a8fc0'),emissiveIntensity:0.6,transparent:true,opacity:0.92});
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
  GEO.bolt=merge([bx(0.3,0.05,0.05,'#e8fff0',0,0,0),bx(0.09,0.09,0.09,'#7bd389',0.14,0,0),bx(0.06,0.02,0.12,'#d8ffe4',-0.1,0,0)]);PM.bolt=inst(GEO.bolt,new THREE.MeshBasicMaterial({vertexColors:true}),MAXB);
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
  initFxPools();initFX();
}
/* ---------- per-floor look: floor pattern, wall style, props, light mood, ambient particles ---------- */
const LOOK=[
  {pat:'slab',wall:'brick',fdeco:'moss',hemi:[0x9fb2e8,0x1c1424,0.62],sun:[0xffe3b8,0.36],motes:'dust',moteCol:0xaab8ff,banners:['banner_red','banner_shield'],wallProps:['sword_shield','keyring'],
    props:{crate:[['crate',0.46],['crates',0.8]],barrel:[['barrel',0.42],['keg',0.5]],skull:[['#skull']],deco:[['#moss'],['rubble',0.7]]}},
  {pat:'large',wall:'block',fdeco:'puddle',hemi:[0x8fe0d0,0x0c1c18,0.62],sun:[0xc8fff0,0.32],motes:'drip',moteCol:0x8fffd8,banners:['banner_green','banner_thin_white'],wallProps:['keyring','sword_shield'],
    props:{crate:[['crate',0.46],['trunk',0.42]],barrel:[['barrel_large',0.5],['barrel_stack',0.72]],skull:[['#skull']],deco:[['#puddle'],['bottles',0.3]]}},
  {pat:'cracked',wall:'rough',fdeco:'ember',hemi:[0xffb08a,0x2a0c08,0.56],sun:[0xffb070,0.4],motes:'ember',moteCol:0xff8a3a,banners:['banner_purple_red','banner_red'],wallProps:['sword_shield'],glow:'#ff6a2a',
    props:{crate:[['crates',0.8],['crate',0.46]],barrel:[['keg',0.5],['barrel',0.42]],skull:[['#skull']],deco:[['#ember'],['rubble',0.7]]}},
  {pat:'slab',wall:'block',fdeco:'bones',hemi:[0xd8ccff,0x18121e,0.6],sun:[0xe8e0ff,0.34],motes:'dust',moteCol:0xe0d4ff,banners:['banner_white','banner_thin_white'],wallProps:['shelf_candles','sword_shield'],
    props:{crate:[['candle_lit',0.36],['trunk',0.42]],barrel:[['candles',0.32]],skull:[['#skull'],['#bones']],deco:[['#bones'],['candle_melted',0.3]]}},
  {pat:'large',wall:'brick',fdeco:'frost',hemi:[0xbfe6ff,0x101c2a,0.68],sun:[0xd8f0ff,0.44],motes:'snow',moteCol:0xe8f6ff,banners:['banner_blue','banner_shield'],wallProps:['sword_shield'],glow:'#7fd8ff',
    props:{crate:[['#ice'],['crate',0.46]],barrel:[['barrel',0.42]],skull:[['#skull']],deco:[['#ice'],['#ice']]}},
  {pat:'plank',wall:'block',fdeco:'ash',hemi:[0xffd8a0,0x24160a,0.6],sun:[0xffd090,0.38],motes:'ash',moteCol:0xffc890,banners:['banner_yellow','banner_shield_y'],wallProps:['shelves','shelf_candles','shelves'],
    props:{crate:[['table_deco',0.62],['trunk',0.42]],barrel:[['candles',0.32],['barrel',0.42]],skull:[['#books']],deco:[['#books'],['candle_lit',0.36]]}},
  {pat:'checker',wall:'block',fdeco:'gold',hemi:[0xe0b8ff,0x1c0c1c,0.62],sun:[0xffd8e8,0.4],motes:'ember',moteCol:0xffd166,banners:['banner_purple_red','banner_shield_y'],wallProps:['sword_shield_gold'],glow:'#ffb347',
    props:{crate:[['coins_large',0.5],['crates',0.8]],barrel:[['keg',0.5]],skull:[['#skull']],deco:[['coins',0.34],['candles',0.32]]}},
];
const LOOK_ARENA={pat:'large',wall:'block',fdeco:'',hemi:[0xffe0b0,0x241808,0.64],sun:[0xffe3b8,0.4],motes:'dust',moteCol:0x806a48,banners:[],wallProps:[],props:{}};
const MOUNT={banner_red:[0.27,0],banner_blue:[0.27,0],banner_green:[0.27,0],banner_yellow:[0.27,0],banner_white:[0.27,0],banner_thin_white:[0.27,0],banner_purple_red:[0.25,0],banner_shield:[0.27,0],banner_shield_y:[0.27,0],
  sword_shield:[0.25,0.62],sword_shield_gold:[0.25,0.62],shelves:[0.34,0],shelf_candles:[0.32,0.5],keyring:[0.32,0.98]};
const BAKED=new Map();
function baked(name,size,mount){const key=name+'|'+size+'|'+(mount?1:0);if(!BAKED.has(key))BAKED.set(key,mount?bakeMount(name,MOUNT[name][0],MOUNT[name][1]):bakeProp(name,size));return BAKED.get(key);}
function floorTexture(kind,F,L){
  const P=16,glowCol=L.glow;let eTex=null;const ec=document.createElement('canvas');ec.width=ec.height=N*P;const e=ec.getContext('2d');e.fillStyle='#000';e.fillRect(0,0,N*P,N*P);let eUsed=false;
  const tex=pixTex(N*P,N*P,g=>{
    const rnd=mulberry32(kind==='arena'?5:G.seed%100000+7),sl=F.slab.map(c=>new THREE.Color(c)),hx=c=>'#'+c.getHexString(),wall=(x,y)=>x<0||y<0||x>=N||y>=N||grid[y*N+x]===1;
    const shade=(c,f)=>hx(c.clone().multiplyScalar(f)),h2=(x,y)=>{let t=Math.imul(x*374761393+y*668265263,1274126177);t^=t>>>13;return ((t>>>0)%1000)/1000;};
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const px=x*P,py=y*P;
      if(grid[y*N+x]===1){g.fillStyle='#07090d';g.fillRect(px,py,P,P);continue;}
      const n=rnd();
      if(L.pat==='plank'){
        for(let r=0;r<4;r++){const off=((y*4+r)*7)%16,id=h2(Math.floor((x*P+off)/32),y*4+r),c=sl[id<0.4?0:(id<0.8?1:2)].clone().multiplyScalar(0.92+id*0.16);
          g.fillStyle=hx(c);g.fillRect(px,py+r*4,P,4);g.fillStyle=shade(c,0.7);g.fillRect(px,py+r*4+3,P,1);
          g.fillStyle=shade(c,1.12);g.fillRect(px,py+r*4,P,1);const sx=(32-off+(x*P)%32)%32;if(sx<P){g.fillStyle=shade(c,0.55);g.fillRect(px+sx,py+r*4,1,4);}
          if(id>0.7){g.fillStyle=shade(c,0.82);g.fillRect(px+((id*97)|0)%12,py+r*4+1,3,1);}}
      } else {
        let c,big=L.pat==='large',edgeR=true,edgeB=true,edgeL=true,edgeT=true;
        if(L.pat==='checker'){c=sl[(x+y)%2?0:2].clone().multiplyScalar((x+y)%2?0.85:1.18);}
        else if(big){const id=h2(x>>1,y>>1);c=sl[id<0.45?0:(id<0.8?1:2)].clone().multiplyScalar(0.94+id*0.1);edgeR=x%2===1;edgeB=y%2===1;edgeL=x%2===0;edgeT=y%2===0;}
        else c=sl[n<0.5?0:(n<0.85?1:2)].clone().multiplyScalar(0.95+n*0.08);
        g.fillStyle=hx(c);g.fillRect(px,py,P,P);
        for(let i=0;i<7;i++){const v=rnd();g.fillStyle=v<0.5?'rgba(255,255,255,.05)':'rgba(0,0,0,.09)';g.fillRect(px+((rnd()*P)|0),py+((rnd()*P)|0),1+((v*3)|0),1);}
        if(L.pat==='checker'&&rnd()<0.5){g.strokeStyle='rgba(255,255,255,.07)';g.lineWidth=1;g.beginPath();g.moveTo(px+rnd()*P,py);g.lineTo(px+rnd()*P,py+P);g.stroke();}
        g.fillStyle='rgba(255,255,255,.07)';if(edgeT)g.fillRect(px,py,P,1);if(edgeL)g.fillRect(px,py,1,P);
        g.fillStyle='rgba(0,0,0,.22)';if(edgeB)g.fillRect(px,py+P-2,P,1);if(edgeR)g.fillRect(px+P-2,py,1,P);
        g.fillStyle=F.grout;if(edgeB)g.fillRect(px,py+P-1,P,1);if(edgeR)g.fillRect(px+P-1,py,1,P);
        if(L.pat==='checker'&&edgeB&&edgeR){g.fillStyle=F.trim;g.globalAlpha=0.35;g.fillRect(px+P-2,py+P-2,3,3);g.globalAlpha=1;}
        if(L.pat==='cracked'||n<0.07){g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=1;g.beginPath();let cx=px+2+rnd()*12,cy=py+2+rnd()*12;g.moveTo(cx,cy);for(let k=0;k<3;k++){cx+=rnd()*8-4;cy+=rnd()*8-4;g.lineTo(cx,cy);}g.stroke();
          if(glowCol&&L.fdeco==='ember'&&rnd()<0.35){eUsed=true;e.strokeStyle=glowCol;e.globalAlpha=0.55+rnd()*0.4;e.lineWidth=1;e.beginPath();let ex=px+2+rnd()*12,ey=py+2+rnd()*12;e.moveTo(ex,ey);for(let k=0;k<4;k++){ex+=rnd()*8-4;ey+=rnd()*8-4;e.lineTo(ex,ey);}e.stroke();e.globalAlpha=1;}}
      }
      /* ambient occlusion where the floor meets the walls */
      const ao=(x0,y0,w,h,ax,ay,bx2,by2)=>{const gr=g.createLinearGradient(ax,ay,bx2,by2);gr.addColorStop(0,'rgba(0,0,0,.55)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x0,y0,w,h);};
      if(wall(x,y-1))ao(px,py,P,7,px,py,px,py+7);if(wall(x,y+1))ao(px,py+P-7,P,7,px,py+P,px,py+P-7);if(wall(x-1,y))ao(px,py,7,P,px,py,px+7,py);if(wall(x+1,y))ao(px+P-7,py,7,P,px+P,py,px+P-7,py);
      if(wall(x-1,y-1)&&!wall(x,y-1)&&!wall(x-1,y)){g.fillStyle='rgba(0,0,0,.3)';g.fillRect(px,py,3,3);}if(wall(x+1,y-1)&&!wall(x,y-1)&&!wall(x+1,y)){g.fillStyle='rgba(0,0,0,.3)';g.fillRect(px+P-3,py,3,3);}
      if(kind==='race'){g.fillStyle=hexA(HERO_COLORS[quadOf(x,y)],0.06);g.fillRect(px,py,P,P);
        const nw=nearWall(x,y),fd=L.fdeco;
        if(fd==='moss'&&rnd()<(nw?0.22:0.04)){g.fillStyle='rgba(70,140,60,.5)';const mx=px+rnd()*10,my=py+rnd()*10;g.fillRect(mx,my,5,3);g.fillRect(mx+1,my-1,3,5);g.fillStyle='rgba(120,190,90,.4)';g.fillRect(mx+1,my,2,1);}
        if(fd==='puddle'&&rnd()<0.035){g.fillStyle='rgba(40,120,120,.45)';g.beginPath();g.ellipse(px+8,py+8,9,5,rnd(),0,7);g.fill();g.fillStyle='rgba(190,255,240,.35)';g.fillRect(px+5,py+6,3,1);eUsed=true;e.fillStyle='rgba(60,160,150,.35)';e.fillRect(px+5,py+6,3,1);}
        if(fd==='ember'&&rnd()<0.05){g.fillStyle='rgba(30,16,12,.5)';g.fillRect(px+rnd()*10,py+rnd()*10,6,4);eUsed=true;e.fillStyle=glowCol;e.globalAlpha=0.9;e.fillRect(px+4+rnd()*8,py+4+rnd()*8,2,1);e.globalAlpha=1;}
        if(fd==='bones'&&rnd()<0.06){g.fillStyle='rgba(225,218,200,.7)';const bxp=px+2+rnd()*9,byp=py+3+rnd()*9;g.fillRect(bxp,byp,6,1);g.fillRect(bxp-1,byp-1,2,3);g.fillRect(bxp+5,byp-1,2,3);}
        if(fd==='frost'&&rnd()<(nw?0.5:0.12)){g.fillStyle='rgba(220,240,255,.22)';g.fillRect(px+rnd()*12,py+rnd()*12,4,2);g.fillStyle='rgba(255,255,255,.5)';g.fillRect(px+rnd()*15,py+rnd()*15,1,1);if(rnd()<0.3){eUsed=true;e.fillStyle='rgba(127,216,255,.5)';e.fillRect(px+rnd()*15,py+rnd()*15,1,1);}}
        if(fd==='ash'&&rnd()<0.08){g.fillStyle='rgba(20,14,10,.3)';g.beginPath();g.ellipse(px+8,py+8,6,4,rnd()*3,0,7);g.fill();if(rnd()<0.4){g.fillStyle='rgba(235,225,200,.55)';g.fillRect(px+rnd()*11,py+rnd()*11,4,3);}}
        if(fd==='gold'&&rnd()<0.05){g.fillStyle='rgba(255,209,102,.7)';g.fillRect(px+rnd()*14,py+rnd()*14,2,1);}}
      else if(kind==='arena'){g.fillStyle='rgba(255,200,90,.05)';g.fillRect(px,py,P,P);if(rnd()<0.05){g.fillStyle='rgba(30,20,10,.25)';g.beginPath();g.ellipse(px+8,py+8,7,4,rnd()*3,0,7);g.fill();}}
    }
    if(kind==='race'&&G.layout){
      for(let k=0;k<4;k++){
        const pts=G.layout.centers.map(c=>rotPt(c.x,c.y,k).map(v=>v*S*P)),path=()=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));};
        g.lineCap='square';g.lineJoin='miter';
        path();g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=2.6*P;g.stroke();
        g.strokeStyle=F.trim;g.lineWidth=2.4*P;g.stroke();
        g.strokeStyle=F.carpet;g.lineWidth=2.05*P;g.stroke();
        g.strokeStyle=hexA(F.trim,0.55);g.lineWidth=2;g.setLineDash([]);g.lineWidth=1.7*P;g.stroke();g.strokeStyle=F.carpet;g.lineWidth=1.7*P-4;g.stroke();
        g.strokeStyle=hexA(F.trim,0.4);g.lineWidth=3;g.setLineDash([4,12]);g.stroke();g.setLineDash([]);
      }
      for(const h of G.heroes){
        if(h.boss){const r=h.boss.room,gx=r%6,gy=(r/6)|0,x0=(gx*CELL+1)*P,y0=(gy*CELL+1)*P,cx=x0+3.5*P,cy=y0+3.5*P;
          g.fillStyle=hexA(F.bossCol,0.14);g.fillRect(x0,y0,7*P,7*P);
          for(const c2 of [g,e]){c2.strokeStyle=c2===g?hexA(F.trim,0.6):hexA(F.bossCol,0.22);c2.lineWidth=2;
            for(const rr of [2.8,2.2])  {c2.beginPath();c2.arc(cx,cy,rr*P,0,Math.PI*2);c2.stroke();}
            for(let i=0;i<8;i++){const a=i*Math.PI/4;c2.beginPath();c2.moveTo(cx+Math.cos(a)*2.2*P,cy+Math.sin(a)*2.2*P);c2.lineTo(cx+Math.cos(a)*2.8*P,cy+Math.sin(a)*2.8*P);c2.stroke();}
            c2.beginPath();for(let i=0;i<=5;i++){const a=-Math.PI/2+i*Math.PI*4/5;const fx2=cx+Math.cos(a)*2.05*P,fy2=cy+Math.sin(a)*2.05*P;i?c2.lineTo(fx2,fy2):c2.moveTo(fx2,fy2);}c2.stroke();}
          eUsed=true;}
        const sx=h.sx*S*P,sy=h.sy*S*P;g.strokeStyle=hexA(h.color,0.8);g.lineWidth=2;g.beginPath();g.arc(sx,sy,1.6*P,0,Math.PI*2);g.stroke();
        e.strokeStyle=hexA(h.color,0.3);e.lineWidth=2;e.beginPath();e.arc(sx,sy,1.6*P,0,Math.PI*2);e.stroke();
        const gr=g.createRadialGradient(sx,sy,2,sx,sy,3.4*P);gr.addColorStop(0,hexA(h.color,0.4));gr.addColorStop(1,hexA(h.color,0));g.fillStyle=gr;g.fillRect(sx-4*P,sy-4*P,8*P,8*P);
      }
    } else if(kind==='arena'){
      for(const c2 of [g,e]){c2.strokeStyle=c2===g?'rgba(255,209,102,.5)':'rgba(255,190,90,.35)';c2.lineWidth=3;c2.beginPath();c2.arc(N*P/2,N*P/2,5*P,0,Math.PI*2);c2.stroke();c2.beginPath();c2.arc(N*P/2,N*P/2,9*P,0,Math.PI*2);c2.stroke();
        c2.beginPath();c2.moveTo(N*P/2,12*P);c2.lineTo(N*P/2,42*P);c2.stroke();}eUsed=true;
    }
  });
  tex.generateMipmaps=true;tex.minFilter=THREE.NearestMipmapLinearFilter;
  if(eUsed){eTex=new THREE.CanvasTexture(ec);eTex.colorSpace=THREE.SRGBColorSpace;eTex.magFilter=THREE.NearestFilter;eTex.minFilter=THREE.NearestMipmapLinearFilter;}
  return [tex,eTex];
}
function nearWall(x,y){return solidT(x-1,y)||solidT(x+1,y)||solidT(x,y-1)||solidT(x,y+1);}
/* wall atlas: top half = bricks for the wall sides (neutral grey, tinted by vertex colour), bottom half = the dark capstones */
function wallTex(style){
  const t=pixTex(128,64,g=>{const r=mulberry32(style==='rough'?11:(style==='block'?7:3)),gr=v=>{const c=Math.round(Math.max(0,Math.min(1,v))*255);return `rgb(${c},${c},${c})`;};
    g.fillStyle=gr(0.5);g.fillRect(0,0,128,32);
    const rows=style==='block'?[[0,3],[3,15],[18,14]]:(style==='rough'?[[0,3],[3,10],[13,10],[23,9]]:[[0,3],[3,8],[11,7],[18,7],[25,7]]);
    rows.forEach(([y,h],ri)=>{
      if(ri===0){g.fillStyle=gr(0.98);g.fillRect(0,0,128,2);g.fillStyle=gr(0.66);g.fillRect(0,2,128,1);return;}
      let x=Math.floor(r()*16);const x0=x;
      while(x<x0+128){const w=style==='block'?26+Math.floor(r()*14):(style==='rough'?12+Math.floor(r()*14):16+Math.floor(r()*10)),v=0.8+r()*0.16;
        for(let i=0;i<w-1;i++){const xx=(x+i)%128;g.fillStyle=gr(v);g.fillRect(xx,y,1,h-1);g.fillStyle=gr(v+0.1);g.fillRect(xx,y,1,1);g.fillStyle=gr(v-0.08);g.fillRect(xx,y+h-2,1,1);}
        for(let k=0;k<4;k++){g.fillStyle=gr(v+(r()<0.5?0.06:-0.07));g.fillRect((x+1+Math.floor(r()*(w-3)))%128,y+1+Math.floor(r()*(h-3)),1+Math.floor(r()*3),1);}
        if(r()<0.15){g.fillStyle=gr(v-0.22);const cx=x+3+Math.floor(r()*(w-6));g.fillRect(cx%128,y+1,1,2);g.fillRect((cx+1)%128,y+3,1,2);}
        x+=w;}
    });
    for(let i=0;i<24;i++){g.fillStyle='rgba(0,0,0,.12)';g.fillRect(Math.floor(r()*128),24+Math.floor(r()*8),2+Math.floor(r()*5),1);}
    g.fillStyle=gr(0.8);g.fillRect(0,32,128,32);
    for(let x=0;x<128;x+=32){const v=0.78+r()*0.1;g.fillStyle=gr(v);g.fillRect(x+1,33,30,29);g.fillStyle=gr(v+0.07);g.fillRect(x+1,33,30,1);g.fillStyle=gr(0.66);g.fillRect(x,62,32,2);g.fillRect(x,32,1,32);}
    for(let i=0;i<90;i++){g.fillStyle=r()<0.5?'rgba(255,255,255,.07)':'rgba(0,0,0,.08)';g.fillRect(Math.floor(r()*128),33+Math.floor(r()*29),1+Math.floor(r()*2),1);}
  });
  t.generateMipmaps=true;t.minFilter=THREE.NearestMipmapLinearFilter;t.wrapS=THREE.RepeatWrapping;return t;
}
/* all visible wall faces merged into one mesh: world-space uvs (bricks run on across tiles), baked AO in vertex colours, cap ledge + plinth */
function buildWallGeo(list,kind,F,skip){
  const pos=[],nor=[],uv=[],col=[],base=new THREE.Color(),c=new THREE.Color(),rnd=mulberry32(9),isWall=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&grid[y*N+x]===1;
  const quad=(o,U,V,n,uvf,cf)=>{const P4=[[0,0],[1,0],[1,1],[0,1]],vs=P4.map(([a,b])=>[o[0]+U[0]*a+V[0]*b,o[1]+U[1]*a+V[1]*b,o[2]+U[2]*a+V[2]*b]);
    for(const i of [0,1,2,0,2,3]){const p=vs[i];pos.push(p[0],p[1],p[2]);nor.push(n[0],n[1],n[2]);const t=uvf(p,P4[i]);uv.push(t[0],t[1]);const k=cf(p);col.push(c.r*k,c.g*k,c.b*k);}};
  const along=(p,n)=>n[0]!==0?(n[0]>0?-p[2]:p[2]):(n[2]>0?p[0]:-p[0]);
  const sideUV=(n)=>(p)=>[along(p,n)/4,0.5+0.49*Math.min(1,p[1]/WALL_H)+0.003];
  const capUV=(p,ab)=>[p[0]/4,0.04+0.42*ab[1]];
  const stripUV=(n)=>(p)=>[along(p,n)/4,0.25];
  /* box faces (no bottom); U chosen so U x V points out of the face */
  const box=(x0,y0,z0,x1,y1,z1,uvf,cf,skipN)=>{
    for(const n of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){if(skipN&&skipN[0]===-n[0]&&skipN[2]===-n[2])continue;
      const U=[n[2]*(x1-x0),0,-n[0]*(z1-z0)],ox=n[0]>0?x1:(n[0]<0?x0:(n[2]>0?x0:x1)),oz=n[2]>0?z1:(n[2]<0?z0:(n[0]>0?z1:z0));
      quad([ox,y0,oz],U,[0,y1-y0,0],n,uvf(n),cf);}
    quad([x0,y1,z1],[x1-x0,0,0],[0,0,-(z1-z0)],[0,1,0],(p,ab)=>[p[0]/4,0.25],cf);};
  const ao=p=>p[1]<0.33?0.42+0.5*(p[1]/0.33):0.92+0.14*((p[1]-0.33)/(WALL_H-0.33));
  for(const [x,y] of list){if(skip&&skip.has(y*N+x))continue;
    base.set(F.wall);if(kind==='race')base.lerp(heroCols[quadOf(x,y)],0.1);base.multiplyScalar(1.02+rnd()*0.14);
    c.copy(base).multiplyScalar(0.82);quad([x,WALL_H,y+1],[1,0,0],[0,0,-1],[0,1,0],capUV,()=>1);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||isWall(nx,ny))continue;
      const n=[dx,0,dy],U=[n[2],0,-n[0]],ox=x+0.5+dx*0.5-U[0]*0.5,oz=y+0.5+dy*0.5-U[2]*0.5;
      c.copy(base);quad([ox,0,oz],U,[0,0.33,0],n,sideUV(n),ao);quad([ox,0.33,oz],U,[0,WALL_H-0.33,0],n,sideUV(n),ao);
      /* ledge under the cap and a low plinth, slightly wider than the face so corners close */
      const fx=x+0.5+dx*0.5,fz=y+0.5+dy*0.5,o1=0.07,o2=0.045,ux=Math.abs(U[0]),uz=Math.abs(U[2]);
      /* stretch past the tile only at outer corners (and only for x-facing faces) so ledges never overlap in the same plane */
      const conv=(sx,sz)=>dx!==0&&!isWall(x+sx,y+sz)&&!isWall(x+sx+dx,y+sz+dy),eN=conv(-ux,-uz),eP=conv(ux,uz);
      const strip=(o,y0,y1)=>box(Math.min(fx,fx+dx*o)-ux*(0.5+(eN?o:0)),y0,Math.min(fz,fz+dy*o)-uz*(0.5+(eN?o:0)),Math.max(fx,fx+dx*o)+ux*(0.5+(eP?o:0)),y1,Math.max(fz,fz+dy*o)+uz*(0.5+(eP?o:0)),stripUV,()=>1,n);
      c.copy(base).multiplyScalar(0.62);strip(o1,WALL_H-0.1,WALL_H+(dx?0.03:0.024));
      c.copy(base).multiplyScalar(0.42);strip(o2,0,dx?0.105:0.1);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeBoundingSphere();return g;
}
let glowTexC=null;
function glowTex(){if(!glowTexC){const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),gr=g.createRadialGradient(16,16,0,16,16,16);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.35,'rgba(255,255,255,.45)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,32,32);glowTexC=new THREE.CanvasTexture(c);glowTexC.colorSpace=THREE.SRGBColorSpace;}return glowTexC;}
const tallT=new Uint8Array(N*N);let poolMesh=null,motes=null,curLook=LOOK[0];const torchPools=[];
function clearEntityRefs(){for(const h of G.heroes){h.mesh=h.tomb=h.coin=null;}pickMeshes.clear();for(const m of fxMeshes.values())disposeFx(m);fxMeshes.clear();parts=[];sparks.length=0;rings.length=0;flashes.length=0;}
function disposeFx(m){m.traverse(o=>{if(o.geometry&&o.geometry!==GEO.key)o.geometry.dispose();if(o.material&&o.material!==MAT.key&&o.material.dispose)o.material.dispose();});}
/* static level pieces are split per quadrant (quadOf); during the race each view only draws its own quadrant's group */
const qGroups=[];
function instAt(geo,mat,items,tint){const by=[[],[],[],[]];for(const p of items)by[quadOf(Math.floor(p.x),Math.floor(p.z))].push(p);by.forEach((l,q)=>{if(l.length)instAt1(geo,mat,l,tint,qGroups[q]);});}
function instAt1(geo,mat,items,tint,grp){const m=new THREE.InstancedMesh(geo,mat,Math.max(1,items.length));
  items.forEach((p,i)=>{dummy.position.set(p.x,p.y||0,p.z);dummy.rotation.set(0,p.rot||0,0);if(p.s)dummy.scale.set(p.s[0],p.s[1],p.s[2]);else dummy.scale.setScalar(p.k||1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(tint)m.setColorAt(i,p.c||tint);});
  m.count=items.length;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;grp.add(m);return m;}
function build3D(kind){
  if(!renderer)return;
  levelGroup.traverse(o=>{if(o.userData.own){if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();if(o.material.emissiveMap)o.material.emissiveMap.dispose();o.material.dispose();}}if(o.userData.ownMat&&o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}if(o.userData.ownGeo&&o.geometry)o.geometry.dispose();if(o.isInstancedMesh&&o.dispose)o.dispose();});
  levelGroup.clear();qGroups.length=0;for(let q=0;q<4;q++){const g=new THREE.Group();qGroups.push(g);levelGroup.add(g);}entGroup.clear();clearEntityRefs();torchList.length=0;torchPools.length=0;flameMesh=glowMesh=poolMesh=null;motes=null;tallT.fill(0);
  const arenaF={slab:['#3a3428','#3e382b','#443d2f'],grout:'#1f1b14',wall:'#8a7a5a',torch:'#ffb347',bg:0x0d0a06,deco:'',trim:'#ffd166',carpet:'#6b1d2a',bossCol:'#ffd166'};
  const fi=clamp(G.floor-1,0,FLOORS.length-1),F=kind==='arena'?arenaF:FLOORS[fi],L=kind==='arena'?LOOK_ARENA:LOOK[fi%LOOK.length];curLook=L;
  scene.background.setHex(F.bg);scene.fog.color.setHex(F.bg);
  hemi.color.setHex(L.hemi[0]);hemi.groundColor.setHex(L.hemi[1]);hemi.intensity=L.hemi[2]*LF;sun.color.setHex(L.sun[0]);sun.intensity=L.sun[1]*LF;
  const [ftex,etex]=floorTexture(kind,F,L);
  const fmat=new THREE.MeshPhongMaterial({map:ftex,shininess:L.fdeco==='puddle'||L.fdeco==='frost'||L.pat==='checker'?22:8,specular:L.fdeco==='puddle'||L.fdeco==='frost'||L.pat==='checker'?0x2a2a2a:0x111111});
  if(etex){fmat.emissiveMap=etex;fmat.emissive=new THREE.Color(0xffffff);fmat.emissiveIntensity=1;}
  const fm=new THREE.Mesh(new THREE.PlaneGeometry(N,N),fmat);
  fm.rotation.x=-Math.PI/2;fm.position.set(N/2,0,N/2);fm.userData.own=true;levelGroup.add(fm);
  const list=[];for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y*N+x]===1&&nearFloor(x,y))list.push([x,y]);
  const isW=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&grid[y*N+x]===1,doorSet=new Set(G.doorTiles.map(d=>d.t)),isD=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&doorSet.has(y*N+x);
  /* lone wall tiles inside rooms become carved pillars */
  const pillars=[],skip=new Set();
  if(assetsReady&&ASSET.prop.column)for(const [x,y] of list)if(!isW(x-1,y)&&!isW(x+1,y)&&!isW(x,y-1)&&!isW(x,y+1)&&x>0&&y>0&&x<N-1&&y<N-1){skip.add(y*N+x);pillars.push({x:x+0.5,z:y+0.5});tallT[y*N+x]=1;}
  const wmat=new THREE.MeshLambertMaterial({map:wallTex(L.wall),vertexColors:true});
  for(let q=0;q<4;q++){const wm=new THREE.Mesh(buildWallGeo(list.filter(([x,y])=>quadOf(x,y)===q),kind,F,skip),wmat);wm.userData.own=q===0;wm.userData.ownGeo=true;qGroups[q].add(wm);}
  const stoneTint=new THREE.Color(F.wall).lerp(new THREE.Color(0xffffff),0.55);
  if(pillars.length){const b=baked('column',1);if(b)instAt(b.geo,b.mat,pillars.map(p=>({...p,s:[1.95,1.3,1.95]})),stoneTint);}
  /* columns in the room corners and on both sides of every doorway */
  const cols=[];
  if(assetsReady&&ASSET.prop.column)for(let vy=1;vy<N;vy++)for(let vx=1;vx<N;vx++){
    const T4=[[vx-1,vy-1],[vx,vy-1],[vx-1,vy],[vx,vy]];let w=0,d=0,wx=0,wz=0,fx=0,fz=0;
    for(const [tx,ty] of T4){if(isW(tx,ty)){w++;wx+=tx+0.5-vx;wz+=ty+0.5-vy;}else{if(isD(tx,ty))d++;fx+=tx+0.5-vx;fz+=ty+0.5-vy;}}
    if(w===3&&d===0)cols.push({x:vx-Math.sign(fx)*0.1,z:vy-Math.sign(fz)*0.1});
    else if(w===1&&d>=1)cols.push({x:vx+Math.sign(wx)*0.18,z:vy+Math.sign(wz)*0.18});
  }
  if(cols.length){const b=baked('column',1.22);if(b)instAt(b.geo,b.mat,cols,stoneTint);}
  const torches=[];
  if(kind==='race'&&G.layout){for(let k=0;k<4;k++)for(const t of G.layout.torches){const [x,y]=rotPt(t.x,t.y,k),[dx,dy]=rotDir(t.dx,t.dy,k);torches.push({x:x*S,z:y*S,dx,dy});}
    /* layout props, swapped per floor for that floor's own set */
    const props={},rp=mulberry32(G.seed%9973+3);
    for(let k=0;k<4;k++)for(const p of G.layout.props){const [x,y]=rotPt(p.x,p.y,k),opts=L.props[p.kind]||[['#'+p.kind]],o=opts[Math.floor(rp()*opts.length)];
      let key=o[0];if(key[0]!=='#'&&!(assetsReady&&ASSET.prop[key]))key='#'+(p.kind==='deco'?F.deco:p.kind);
      (props[key]=props[key]||{size:o[1],list:[]}).list.push({x:x*S,z:y*S,rot:p.rot+k});}
    for(const [key,v] of Object.entries(props)){
      if(key[0]==='#'){const g=GEO.props[key.slice(1)];if(g)instAt(g,key==='#ice'?MAT.ice:MAT.model,v.list);}
      else{const b=baked(key,v.size);if(b)instAt(b.geo,b.mat,v.list);}}
    /* banners, shields and shelves on the room walls */
    if(assetsReady){const deco={},rw=mulberry32(G.seed%7919+11),boss=new Set(G.heroes.filter(h=>h.boss).map(h=>h.boss.room));
      const tq=torches.map(t=>[t.x,t.z]),free=(x,z)=>tq.every(([a,b])=>(a-x)**2+(b-z)**2>0.8);
      const add=(name,wx,wy,dx,dy)=>{if(!isW(wx,wy)||isW(wx+dx,wy+dy)||isD(wx+dx,wy+dy)||!ASSET.prop[name])return;const x=wx+0.5+dx*0.5,z=wy+0.5+dy*0.5;if(!free(x,z))return;(deco[name]=deco[name]||[]).push({x:x+dx*0.01,z:z+dy*0.01,rot:Math.atan2(dx,dy)});};
      for(let gy=0;gy<6;gy++)for(let gx=0;gx<6;gx++){const x0=gx*CELL,y0=gy*CELL,bn=L.banners[(gx+gy)%L.banners.length],isB=boss.has(gx+gy*6);
        const sides=[[0,(o)=>[x0+o,y0],0,1],[1,(o)=>[x0+o,y0+8],0,-1],[2,(o)=>[x0,y0+o],1,0],[3,(o)=>[x0+8,y0+o],-1,0]];
        for(const [si,at,dx,dy] of sides){const [cx,cy]=at(4);if(bn)add(bn,cx,cy,dx,dy);
          for(const o of [2,6]){const [wx,wy]=at(o);if(isB&&bn)add(bn,wx,wy,dx,dy);else if(L.wallProps.length&&rw()<0.25)add(L.wallProps[Math.floor(rw()*L.wallProps.length)],wx,wy,dx,dy);}}}
      for(const [name,items] of Object.entries(deco)){const b=baked(name,0,true);if(b)instAt(b.geo,b.mat,items);}}
  } else if(kind==='arena'){for(const [x,y] of [[13,13],[41,13],[41,41],[13,41],[27,13],[27,41],[13,27],[41,27]]){const cx=x+0.5,cz=y+0.5;torches.push({x:cx,z:cz,dx:0,dy:0,stand:true});}}
  if(torches.length){
    const kkS=assetsReady&&baked('torch_mounted',0.42),sconce=kkS?kkS.geo:merge([bx(0.12,0.3,0.12,'#2b2f38',0,-0.12,0),bx(0.2,0.06,0.2,'#3b404c',0,0.04,0)]),stand=merge([bx(0.12,0.9,0.12,'#2b2f38',0,0.45,0),bx(0.36,0.12,0.36,'#3b404c',0,0.92,0)]);
    const smL=[],stL=[];
    flameMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.14,0.2,0.14),new THREE.MeshBasicMaterial({color:new THREE.Color(F.torch).multiplyScalar(1.6)}),torches.length);
    glowMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.34,0.4,0.34),new THREE.MeshBasicMaterial({color:new THREE.Color(F.torch),transparent:true,opacity:0.28,blending:THREE.AdditiveBlending,depthWrite:false}),torches.length);
    flameMesh.userData.own=true;glowMesh.userData.own=true;
    /* fake light: additive pools on the wall and floor around each torch (two quads per torch, one draw call) */
    poolMesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}),torches.length*2);poolMesh.userData.ownGeo=true;poolMesh.userData.ownMat=true;poolMesh.frustumCulled=false;
    let np=0;
    for(const t of torches){t.y=t.stand?1.08:0.82;t.fx=t.x+t.dx*0.12;t.fz=t.z+t.dy*0.12;t.ph=R()*6;
      dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);
      if(t.stand)stL.push({x:t.x,z:t.z});else if(kkS)smL.push({x:t.x+t.dx*0.02,y:0.5,z:t.z+t.dy*0.02,rot:Math.atan2(t.dx,t.dy)});else smL.push({x:t.fx,y:0.72,z:t.fz});
      if(t.stand){dummy.position.set(t.x,0.02,t.z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(4.2,4.2,1);dummy.updateMatrix();torchPools.push({i:np,t,k:1});poolMesh.setMatrixAt(np++,dummy.matrix);}
      else{dummy.position.set(t.x+t.dx*0.02,0.78,t.z+t.dy*0.02);dummy.rotation.set(0,Math.atan2(t.dx,t.dy),0);dummy.scale.set(2.2,1.7,1);dummy.updateMatrix();torchPools.push({i:np,t,k:0.8});poolMesh.setMatrixAt(np++,dummy.matrix);
        dummy.position.set(t.x+t.dx*0.9,0.015,t.z+t.dy*0.9);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(2.6,2.6,1);dummy.updateMatrix();torchPools.push({i:np,t,k:0.55});poolMesh.setMatrixAt(np++,dummy.matrix);}
      torchList.push(t);}
    poolMesh.count=np;for(let i=0;i<np;i++)poolMesh.setColorAt(i,tmpC.set(F.torch));poolMesh.instanceMatrix.needsUpdate=true;poolMesh.instanceColor.needsUpdate=true;
    if(smL.length)instAt(sconce,kkS?kkS.mat:MAT.model,smL);if(stL.length)instAt(stand,MAT.model,stL);
    levelGroup.add(flameMesh,glowMesh,poolMesh);
  }
  buildMotes(L);
  for(let i=0;i<4;i++){const l=bossLights[i];l.color.set(F.bossCol);l.visible=false;}
  if(kind==='race')G.heroes.forEach((h,i)=>{if(h.boss&&i<4){const l=bossLights[i];l.visible=true;l.position.set(h.boss.hx*S,2.3,h.boss.hy*S);}});
  else for(let i=0;i<4;i++){const l=bossLights[i],c=[[16,16],[38,16],[38,38],[16,38]][i];l.visible=true;l.color.set('#ffb347');l.position.set(c[0],2.2,c[1]);}
  for(const d of G.doorTiles)d.a=grid[d.t]===2?1:0;
}
/* ambient particles: dust, drips, embers, ash or snow drifting over the whole floor (one Points draw call) */
const MOTES=700;
function buildMotes(L){
  const pos=new Float32Array(MOTES*3),seed=new Float32Array(MOTES);let n=0;
  for(let i=0;i<MOTES*4&&n<MOTES;i++){const x=R()*N,z=R()*N;if(grid[Math.floor(z)*N+Math.floor(x)]===1)continue;pos[n*3]=x;pos[n*3+1]=R()*2.6;pos[n*3+2]=z;seed[n]=R()*100;n++;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setDrawRange(0,n);
  const m=new THREE.Points(g,new THREE.PointsMaterial({color:L.moteCol,size:L.motes==='snow'?0.06:0.045,transparent:true,opacity:L.motes==='dust'?0.3:(L.motes==='drip'?0.45:0.75),blending:THREE.AdditiveBlending,depthWrite:false}));
  m.material.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <fog_vertex>','gl_PointSize=min(gl_PointSize,2.5);\n#include <fog_vertex>');};
  m.frustumCulled=false;m.userData.own=true;m.userData.seed=seed;m.userData.base=Float32Array.from(pos);m.userData.n=n;levelGroup.add(m);motes=m;
}
function stepMotes(now){
  if(!motes)return;motes.visible=!!SET.fx;if(!motes.visible)return;
  const a=motes.geometry.attributes.position.array,b=motes.userData.base,s=motes.userData.seed,n=motes.userData.n,k=curLook.motes;
  for(let i=0;i<n;i++){const t=now+s[i],j=i*3;let y;
    if(k==='snow'){y=2.6-((t*0.35+b[j+1])%2.6);a[j]=b[j]+Math.sin(t*0.9)*0.25;a[j+2]=b[j+2]+Math.cos(t*0.7)*0.25;}
    else if(k==='ember'){y=(t*0.4+b[j+1])%2.6;a[j]=b[j]+Math.sin(t*1.7)*0.15;a[j+2]=b[j+2]+Math.cos(t*1.3)*0.15;}
    else if(k==='drip'){y=2.6-((t*1.6+b[j+1])%2.6);a[j]=b[j];a[j+2]=b[j+2];}
    else if(k==='ash'){y=2.6-((t*0.18+b[j+1])%2.6);a[j]=b[j]+Math.sin(t*0.5)*0.4;a[j+2]=b[j+2]+Math.sin(t*0.37)*0.4;}
    else{y=b[j+1]+Math.sin(t*0.3)*0.25;a[j]=b[j]+Math.sin(t*0.21)*0.35;a[j+2]=b[j+2]+Math.cos(t*0.17)*0.35;}
    a[j+1]=y;}
  motes.geometry.attributes.position.needsUpdate=true;
}
/* ---------- transient effects: sparks (additive streaks), shock rings, flashes ---------- */
const sparks=[],rings=[],flashes=[],MAXSP=600,MAXRG=64,MAXFL=48;let sparkMesh=null,ringFxMesh=null,flashMesh=null;const _q=new THREE.Quaternion(),_z=new THREE.Vector3(0,0,1),_d=new THREE.Vector3();
function initFxPools(){
  const add=()=>new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
  const mk=(geo,mat,n)=>{const m=new THREE.InstancedMesh(geo,mat,n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);for(let i=0;i<n;i++)m.setColorAt(i,tmpC.set(0xffffff));m.count=0;m.frustumCulled=false;scene.add(m);return m;};
  sparkMesh=mk(new THREE.BoxGeometry(0.035,0.035,0.2),add(),MAXSP);
  const rm=add();rm.side=THREE.DoubleSide;ringFxMesh=mk(new THREE.RingGeometry(0.8,1,28).rotateX(-Math.PI/2),rm,MAXRG);
  flashMesh=mk(new THREE.IcosahedronGeometry(1,1),add(),MAXFL);
}
function sparkFx(x,z,y,col,n,sp,o={}){const c=new THREE.Color(col);if(!SET.fx)n=Math.ceil(n/2);
  for(let i=0;i<n&&sparks.length<MAXSP;i++){const a=R()*Math.PI*2,s=sp*(0.5+R()*1.0),up=o.up!=null?o.up:1.5;sparks.push({x:x+(o.jit?(R()-0.5)*o.jit:0),y:y+(o.jit?(R()-0.5)*o.jit*0.5:0),z:z+(o.jit?(R()-0.5)*o.jit:0),vx:Math.cos(a)*s,vy:up*(0.3+R())*sp,vz:Math.sin(a)*s,life:(o.life||0.35)*(0.6+R()*0.6),max:0,c,g:o.g!=null?o.g:6,len:o.len||1});sparks[sparks.length-1].max=sparks[sparks.length-1].life;}}
function ringFx(x,z,y,col,r,dur,r0){if(rings.length<MAXRG)rings.push({x,z,y,c:new THREE.Color(col),r,r0:r0||0.15,t:0,dur});}
function flashFx(x,z,y,col,r,dur){if(flashes.length<MAXFL)flashes.push({x,z,y,c:new THREE.Color(col),r,t:0,dur});}
function stepFx(dt){
  let k=0;for(let i=0;i<sparks.length;i++){const q=sparks[i];q.life-=dt;if(q.life<=0)continue;q.vy-=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;if(q.y<0.03){q.y=0.03;q.vy*=-0.25;q.vx*=0.6;q.vz*=0.6;}sparks[k++]=q;
    const f=q.life/q.max,sp=Math.hypot(q.vx,q.vy,q.vz);_d.set(q.vx,q.vy,q.vz);if(sp>0.01)_d.multiplyScalar(1/sp);else _d.set(0,1,0);_q.setFromUnitVectors(_z,_d);
    dummy.position.set(q.x,q.y,q.z);dummy.quaternion.copy(_q);dummy.scale.set(1,1,Math.max(0.3,Math.min(2.2,sp*0.35))*q.len);dummy.updateMatrix();sparkMesh.setMatrixAt(k-1,dummy.matrix);sparkMesh.setColorAt(k-1,tmpC.copy(q.c).multiplyScalar(0.4+f*1.2));}
  sparks.length=k;sparkMesh.count=k;sparkMesh.instanceMatrix.needsUpdate=true;sparkMesh.instanceColor.needsUpdate=true;
  k=0;for(let i=0;i<rings.length;i++){const q=rings[i];q.t+=dt;if(q.t>=q.dur)continue;rings[k++]=q;const f=q.t/q.dur,r=q.r0+(q.r-q.r0)*(1-(1-f)*(1-f));
    dummy.position.set(q.x,q.y,q.z);dummy.rotation.set(0,0,0);dummy.quaternion.identity();dummy.scale.set(r,1,r);dummy.updateMatrix();ringFxMesh.setMatrixAt(k-1,dummy.matrix);ringFxMesh.setColorAt(k-1,tmpC.copy(q.c).multiplyScalar(1.3*(1-f)));}
  rings.length=k;ringFxMesh.count=k;ringFxMesh.instanceMatrix.needsUpdate=true;ringFxMesh.instanceColor.needsUpdate=true;
  k=0;for(let i=0;i<flashes.length;i++){const q=flashes[i];q.t+=dt;if(q.t>=q.dur)continue;flashes[k++]=q;const f=q.t/q.dur,r=q.r*(0.6+0.6*f);
    dummy.position.set(q.x,q.y,q.z);dummy.rotation.set(0,0,0);dummy.quaternion.identity();dummy.scale.setScalar(r);dummy.updateMatrix();flashMesh.setMatrixAt(k-1,dummy.matrix);flashMesh.setColorAt(k-1,tmpC.copy(q.c).multiplyScalar(0.9*(1-f)*(1-f)));}
  flashes.length=k;flashMesh.count=k;flashMesh.instanceMatrix.needsUpdate=true;flashMesh.instanceColor.needsUpdate=true;
}
/* keep the chase camera out of the walls: walk from the hero towards the camera and stop before the first wall that would block the view */
function camFrac(hx,hz,ty,cx,cy,cz){
  const dx=cx-hx,dz=cz-hz,D=Math.hypot(dx,dz);if(D<0.2)return 1;const n=Math.ceil(D/0.08);
  for(let i=1;i<=n;i++){const f=i/n,x=hx+dx*f,z=hz+dz*f,tx=Math.floor(x),tz=Math.floor(z);
    if(tx<0||tz<0||tx>=N||tz>=N)return Math.max(0.12,f-0.3/D);
    const gv=grid[tz*N+tx];if(gv===0)continue;const top=(tallT[tz*N+tx]?1.45:WALL_H)+0.12,y=ty+(cy-ty)*f;
    if(y<top)return Math.max(0.12,f-0.28/D);}
  return 1;
}
function deathFx(e){const b=e.type==='boss',x=e.x*S,z=e.y*S;flashFx(x,z,0.6,e.col,b?1.6:0.55,b?0.4:0.2);ringFx(x,z,0.06,e.col,b?4:1.3,b?0.8:0.45);if(b){ringFx(x,z,0.06,'#ffffff',2.6,0.55);flashFx(x,z,1.2,'#ffffff',1.1,0.25);}
  sparkFx(x,z,0.6,e.col,b?60:16,b?3.5:2.2,{life:b?0.8:0.45});sparkFx(x,z,0.4,'#e8e2d0',b?20:6,1.3,{g:8,life:0.6,len:0.5});}
function burst(x,y,col,n,sp,hgt){const c=new THREE.Color(col);if(sparkMesh)sparkFx(x*S,y*S,hgt||0.5,tmpC.set(col).lerp(_white,0.35),Math.min(24,2+n*1.5),1.6*sp,{life:0.3});for(let i=0;i<n&&parts.length<MAXP;i++){const a=R()*Math.PI*2,s=sp*(0.4+R()*0.9);parts.push({x:x*S,y:hgt||0.5,z:y*S,vx:Math.cos(a)*s,vy:1+R()*2.2*sp,vz:Math.sin(a)*s,life:0.45+R()*0.5,c});}}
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
    if(inPlay&&h.dead&&!h._wasDead){flashFx(h.x*S,h.y*S,0.6,h.color,0.7,0.25);ringFx(h.x*S,h.y*S,0.06,h.color,1.6,0.5);sparkFx(h.x*S,h.y*S,0.6,h.color,26,2.2,{life:0.5});}
    h._wasDead=h.dead;
    if(vis&&(h.dashT>0||h.shadowT>0)&&G.phase!=='menu'){const hc=heroCols[h.id];sparkFx(h.x*S,h.y*S,0.45,hc,3,0.25,{g:-0.5,life:0.32,jit:0.35,up:0.5,len:0.7});if(h.dashT>0&&!h._dashFx){h._dashFx=true;ringFx(h.x*S,h.y*S,0.05,hc,0.8,0.25,0.3);}}
    if(h.dashT<=0)h._dashFx=false;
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
  const fl=clamp(G.floor-1,0,FLOORS.length-1);
  for(const e of G.enemies){
    if(!e.mesh){if(e.dead)continue;e.s0=e.minionOf?0.75:1;e.yaw=R()*Math.PI*2;
      if(assetsReady){e.actor=makeActor(e.type==='boss'?'boss'+fl:e.type,e.type==='boss'&&fl>2?FLOORS[fl].bossCol:null);e.mesh=e.actor.grp;e.mesh.scale.setScalar(e.s0);}
      else e.mesh=new THREE.Mesh(e.type==='boss'?GEO.boss[Math.min(fl,2)]:GEO[e.type],MAT.model);
      e.lx=e.x;e.ly=e.y;entGroup.add(e.mesh);}
    const a=e.actor;
    if(e.dead){
      if(a){if(!a.dying){a.dying=1.3;burst(e.x,e.y,e.col,e.type==='boss'?40:8,e.type==='boss'?2.4:1);deathFx(e);play(a,a.rig==='skel'?'Death_C_Skeletons':'Death_A',{once:true,clamp:true,fade:0.05,speed:1.4});a.mat.emissiveIntensity=0;}
        if(a.dying>0){a.dying-=dt;const vis=a.dying>0;e.mesh.visible=vis;if(vis){a.mat.opacity=Math.min(1,a.dying*2.5);stepActor(a,dt,true);}}}
      else if(e.mesh.visible){e.mesh.visible=false;burst(e.x,e.y,e.col,e.type==='boss'?50:12,e.type==='boss'?2.6:1.2);deathFx(e);}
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
    if(e.teleObj&&e.tele>0){const k=1-e.tele/(e.teleDur||0.6),aimed=e.type==='boss'&&e.nextPat===1,boss=e.type==='boss';
      /* telegraph: faint full-size danger zone + a bright fill that grows until the attack lands */
      const m=fxMesh(e.teleObj,()=>{const col=boss&&e.nextPat===2?'#c77dff':'#ff3b3b',grp=new THREE.Group(),mk=(g,o)=>{const mat=MAT.fxAdd();mat.color.set(col);mat.opacity=o;const mm=new THREE.Mesh(g,mat);mm.rotation.x=-Math.PI/2;grp.add(mm);return mm;};
        if(aimed){const a0=-e.teleA-0.4;grp.userData.zone=mk(new THREE.RingGeometry(0.6,5.5,16,1,a0,0.8),0.12);grp.userData.fill=mk(new THREE.CircleGeometry(1,16,a0,0.8),0.3);
          grp.userData.edge=mk(new THREE.RingGeometry(5.3,5.5,16,1,a0,0.8),0.8);}
        else{const R2=e.r*S+(boss?3.2:2.2);grp.userData.zone=mk(new THREE.CircleGeometry(R2,32),0.1);grp.userData.edge=mk(new THREE.RingGeometry(R2-0.08,R2,40),0.8);grp.userData.fill=mk(new THREE.RingGeometry(0.88,1,32),0.7);grp.userData.R=R2;}
        return grp;});
      m.position.set(e.x*S,0.04,e.y*S);const U=m.userData,pul=blink?1:0.7;
      if(aimed){const r=0.6+k*4.9;U.fill.scale.set(r,r,1);U.fill.material.opacity=(0.18+0.3*k)*pul;U.edge.material.opacity=(0.4+0.5*k)*pul;U.zone.material.opacity=0.1+0.08*k;}
      else{const r=e.r*S+k*(U.R-e.r*S);U.fill.scale.set(r,r,1);U.fill.material.opacity=(0.35+0.5*k)*pul;U.edge.material.opacity=(0.35+0.55*k)*pul;U.zone.material.opacity=0.06+0.14*k;}}
    sh(e.x,e.y,e.type==='boss'?0.9:(e.type==='elite'?0.5:0.32));
  }
  /* necromancer skeletons */
  if(assetsReady){const live=new Set();
    for(const m of G.minions){live.add(m.id);let a=MIN_ACT.get(m.id);
      if(!a){a=makeActor('minion','#7bd389');a.mat.emissiveIntensity=0.35;MIN_ACT.set(m.id,a);entGroup.add(a.grp);play(a,'Spawn_Ground_Skeletons',{once:true,speed:2,hold:0.6,fade:0});
        ringFx(m.x*S,m.y*S,0.05,'#7bd389',1.1,0.55,0.2);ringFx(m.x*S,m.y*S,0.05,'#2fbf71',0.6,0.4,0.1);flashFx(m.x*S,m.y*S,0.15,'#7bd389',0.45,0.3);sparkFx(m.x*S,m.y*S,0.1,'#9effc0',18,0.5,{g:-2.5,up:2.2,life:0.7,jit:0.5});}
      const mv=Math.hypot(m.x-m.lx,m.y-m.ly)>0.05;m.lx=m.x;m.ly=m.y;
      a.grp.position.set(m.x*S,0,m.y*S);a.grp.rotation.y=Math.PI/2-m.yaw;a.mat.opacity=Math.min(1,m.t*1.5);
      if(m.swing>0.2&&a.cur!=='1H_Melee_Attack_Chop')play(a,'1H_Melee_Attack_Chop',{once:true,restart:true,speed:1.8,hold:0.7});
      else if(a.lockT<=0)play(a,mv?'Running_C':'Idle_Combat');
      stepActor(a,dt,true);sh(m.x,m.y,0.25);}
    for(const [id,a] of MIN_ACT)if(!live.has(id)){entGroup.remove(a.grp);MIN_ACT.delete(id);}}
  for(const c of G.chests){
    if(!c.mesh){if(assetsReady&&ASSET.prop.chest){c.mesh=ASSET.prop[c.tier?'chest_gold':'chest'].clone(true);c.mesh.traverse(n=>{if(n.isMesh)n.material=ASSET.propMat||(ASSET.propMat=lambertFrom(n.material));});const b=new THREE.Box3().setFromObject(c.mesh),k=0.62/Math.max(0.01,b.max.x-b.min.x,b.max.z-b.min.z);c.mesh.scale.setScalar(k);c.lid=c.mesh.getObjectByName(c.tier?'chest_gold_lid':'chest_lid');}
      else c.mesh=new THREE.Mesh(GEO.chestC[c.tier],MAT.model);c.mesh.position.set(c.x*S,0,c.y*S);const o=G.heroes[c.q];c.mesh.rotation.y=Math.PI/2-Math.atan2(o.sy-c.y,o.sx-c.x);c.lockM=new THREE.Mesh(GEO.lock,MAT.model);entGroup.add(c.mesh,c.lockM);c.shown=false;}
    if(c.lid&&c.shown)c.lid.rotation.x=Math.max(c.lid.rotation.x-dt*6,-1.9);
    if(c.opened&&!c.shown){c.shown=true;if(!c.lid)c.mesh.geometry=GEO.chestO[c.tier];burst(c.x,c.y,c.tier?'#4ea8ff':'#ffd166',20,1.4,0.4);ringFx(c.x*S,c.y*S,0.05,c.tier?'#4ea8ff':'#ffd166',1.3,0.5);flashFx(c.x*S,c.y*S,0.45,c.tier?'#9fd0ff':'#ffe9a8',0.5,0.25);}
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
  for(const s of G.swings){if(!s._fx){s._fx=1;if(s.col==='#ffd166'){const hx=(s.x+Math.cos(s.a)*s.reach*0.55)*S,hz=(s.y+Math.sin(s.a)*s.reach*0.55)*S;ringFx(hx,hz,0.06,'#ffd166',s.reach*S*1.4,0.35,0.2);ringFx(hx,hz,0.06,'#ff9e3d',s.reach*S*0.9,0.28,0.1);flashFx(hx,hz,0.4,'#ffcf6a',0.35,0.15);sparkFx(hx,hz,0.3,'#ffd166',14,2,{life:0.32,len:0.7});sparkFx(hx,hz,0.05,'#b9a48a',10,1.2,{g:3,up:0.8,life:0.5});}}
    const m=fxMesh(s,()=>{const g=new THREE.RingGeometry(0.12,s.reach*S+0.15,14,1,-s.a-s.arc/2,s.arc);const mat=MAT.fxAdd();mat.color.set(s.col);const mm=new THREE.Mesh(g,mat);mm.rotation.x=-Math.PI/2;mm.position.set(s.x*S,0.45,s.y*S);return mm;});m.material.opacity=0.75*(1-s.t/0.22);}
  for(const b of G.booms){const m=fxMesh(b,()=>{const mat=MAT.fxAdd();mat.color.set(b.col);const mm=new THREE.Mesh(new THREE.RingGeometry(0.75,1,20),mat);mm.rotation.x=-Math.PI/2;mm.position.set(b.x*S,0.3,b.y*S);return mm;});const k=b.t/0.35,r=b.r*S*(0.35+0.65*k);m.scale.set(r,r,1);m.material.opacity=0.8*(1-k);}
  for(const kf of G.keyFx){const m=fxMesh(kf,()=>new THREE.Mesh(GEO.key,MAT.key));const h=G.heroes[kf.h],t=kf.t;const ex=h.x*S,ez=h.y*S,sx0=kf.x*S,sz0=kf.y*S;const k=ease(clamp((t-0.35)/0.6,0,1));m.position.set(sx0+(ex-sx0)*k,0.5+Math.min(t,0.35)*3-k*0.6,sz0+(ez-sz0)*k);m.rotation.y=now*6;}
  for(const [k2,m] of fxMeshes)if(!m.userData.seen){entGroup.remove(m);disposeFx(m);fxMeshes.delete(k2);}
  const cnt={arrow:0,dagger:0,orb:0,enemy:0,bolt:0};let gN=0;const boltC=new THREE.Color('#7bd389');
  for(const p of G.projs){
    const kind=p.kind==='melee'?'orb':p.kind,M=PM[kind],n=cnt[kind];if(n>=MAXB)continue;
    dummy.position.set(p.x*S,p.team==='h'?0.55:0.5,p.y*S);dummy.scale.set(1,1,1);
    if(kind==='arrow'||kind==='bolt')dummy.rotation.set(0,-Math.atan2(p.vy,p.vx),0);
    else if(kind==='dagger')dummy.rotation.set(0,-Math.atan2(p.vy,p.vx)+now*25,0);
    else if(kind==='orb'){dummy.rotation.set(now*5,now*4,0);const s=(p.s&&p.multishot>1)?0.9:1.1;dummy.scale.set(s,s,s);}
    else{dummy.rotation.set(now*9+n,now*7,0);dummy.scale.setScalar(1.2);}
    dummy.updateMatrix();M.setMatrixAt(n,dummy.matrix);
    const col=p.team==='h'?heroCols[p.owner]:enemyCol;
    if(kind==='orb'){M.setColorAt(n,col);if(gN<MAXB){PM.glow.setMatrixAt(gN,dummy.matrix);PM.glow.setColorAt(gN++,col);}}
    else if(kind==='enemy'){M.setColorAt(n,col);if(gN<MAXB){dummy.scale.setScalar(0.8);dummy.updateMatrix();PM.glow.setMatrixAt(gN,dummy.matrix);PM.glow.setColorAt(gN++,col);}}
    if(kind==='bolt'){if(gN<MAXB){dummy.scale.setScalar(0.75);dummy.updateMatrix();PM.glow.setMatrixAt(gN,dummy.matrix);PM.glow.setColorAt(gN++,boltC);}if(R()<0.6)sparkFx(p.x*S,p.y*S,0.55,boltC,1,0.15,{g:-0.6,life:0.35,up:0.4,len:0.6});}
    else M.setColorAt(n,tmpC.copy(col).lerp(new THREE.Color(0xffffff),0.6));
    cnt[kind]++;
  }
  for(const k of ['arrow','dagger','orb','enemy','bolt']){const M=PM[k];M.count=cnt[k];M.instanceMatrix.needsUpdate=true;M.instanceColor.needsUpdate=true;}
  PM.glow.count=gN;PM.glow.instanceMatrix.needsUpdate=true;PM.glow.instanceColor.needsUpdate=true;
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
  if(poolMesh){const fc=flameMesh.material.color;for(const p of torchPools){const t=p.t,f=0.78+Math.sin(now*11+t.ph)*0.1+Math.sin(now*23+t.ph*2)*0.06+Math.sin(now*3.1+t.ph)*0.06;poolMesh.setColorAt(p.i,tmpC.copy(fc).multiplyScalar(f*p.k*0.42));}poolMesh.instanceColor.needsUpdate=true;}
  stepMotes(now);stepFx(dt);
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
/* camera collision: pull in fast when a wall would hide the hero, ease back out slowly; a pulled-in camera also rises a little */
function camFrac3(hx,hz,cx,cy,cz){const dx=cx-hx,dz=cz-hz,d=Math.hypot(dx,dz)||1,px=-dz/d*0.22,pz=dx/d*0.22;
  return Math.min(camFrac(hx,hz,0.75,cx,cy,cz),camFrac(hx+px,hz+pz,0.55,cx+px,cy,cz+pz),camFrac(hx-px,hz-pz,0.55,cx-px,cy,cz-pz));}
function camAvoid(h,p,dt,key){
  const hx=h.x*S,hz=h.y*S,want=camFrac3(hx,hz,p[0],p[1],p[2]);let st=vstate.get(key);if(!st){st={f:want};vstate.set(key,st);}
  st.f=want<st.f?Math.max(want,st.f+(want-st.f)*(1-Math.exp(-28*dt))):st.f+(want-st.f)*(1-Math.exp(-3.5*dt));
  if(camFrac3(hx,hz,hx+(p[0]-hx)*st.f,p[1],hz+(p[2]-hz)*st.f)<0.999)st.f=Math.min(st.f,want);
  const f=st.f;p[0]=hx+(p[0]-hx)*f;p[2]=hz+(p[2]-hz)*f;p[1]=p[1]+(1-f)*1.0;return p;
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
    const a=now*0.5,hx=h.x*S,hz=h.y*S;p=camAvoid(h,[hx+Math.cos(a)*3.2,1.9,hz+Math.sin(a)*3.2,hx,0.75,hz],dt,'u'+h.id);
  } else if((h.cine&&h.cine.kind==='boss')||h.netCine){
    const b=h.boss,t=h.cine?h.cine.t/h.cine.dur:0.5,ba=Math.atan2(h.y-b.y,h.x-b.x),d=3.6-1.2*t,bx2=b.x*S,bz=b.y*S;
    p=[bx2+Math.cos(ba+0.35)*d,1.7-0.3*t,bz+Math.sin(ba+0.35)*d,bx2,0.85,bz];
  } else if(G.phase==='race'&&h.finished&&!h.dead){
    const a=now*0.4,hx=h.x*S,hz=h.y*S;p=camAvoid(h,[hx+Math.cos(a)*3.2,2,hz+Math.sin(a)*3.2,hx,0.6,hz],dt,'o'+h.id);
  } else p=camAvoid(h,p,dt,'c'+h.id);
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
