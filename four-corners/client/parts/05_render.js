/* ---------- minimap texture ---------- */
const mapCv=document.createElement('canvas');mapCv.width=N*4;mapCv.height=N*4;const mctx=mapCv.getContext('2d');
function nearFloor(x,y){for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<N&&ny<N&&grid[ny*N+nx]!==1)return true;}return false;}
function renderMap(kind){
  G.mapKind=kind;
  if(mapCv.width!==N*4)mapCv.width=mapCv.height=N*4;
  if(kind==='adv'){advRenderMap();return;}
  const m=mctx,s=4;m.fillStyle='#05070a';m.fillRect(0,0,N*s,N*s);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    if(grid[y*N+x]!==1){m.fillStyle=kind==='arena'?'#3a3524':'#262d3d';m.fillRect(x*s,y*s,s,s);if(kind==='race'){m.fillStyle=hexA(HERO_COLORS[quadOf(x,y)],0.3);m.fillRect(x*s,y*s,s,s);}}
    else if(nearFloor(x,y)){m.fillStyle='#6a7592';m.fillRect(x*s,y*s,s,s);}
  }
  if(kind==='race')for(const h of G.heroes)if(h.boss){const r=h.boss.room,gx=r%6,gy=(r/6)|0;m.fillStyle='rgba(255,77,109,.28)';m.fillRect((gx*CELL+1)*s,(gy*CELL+1)*s,7*s,7*s);}
}

/* ---------- 3D scene ---------- */
const LF=Math.PI,S=1/T,WALL_H=2.05,MAXB=700,MAXP=700,MAXS=400,MAXD=600;
const MOBILE=!!((window.matchMedia&&matchMedia('(pointer:coarse)').matches)||/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
const GEO={},MAT={},vstate=new Map(),pickMeshes=new Map(),fxMeshes=new Map(),dummy=new THREE.Object3D(),tmpC=new THREE.Color(),_v=new THREE.Vector3();
const MIN_ACT=new Map(),_white=new THREE.Color(0xffffff),clearCol=new THREE.Color(0x07090d);let teamRing=null,renderer=null,scene,levelGroup,entGroup,partMesh,shadowMesh,ringMesh,doorMesh,orbitCam,cams=[],parts=[],heroCols=[],enemyCol,hemi,sun,SHADOWS=false,ANISO=4;
const PM={},heroLights=[],bossLights=[],torchList=[];let flameMesh=null,glowMesh=null;
/* lit material: physically based on desktop, Lambert on phones (same look, cheaper); both get painted textures */
function litMat(o){const p={...o};const r=p.roughness,m=p.metalness;delete p.roughness;delete p.metalness;
  if(MOBILE)return new THREE.MeshLambertMaterial(p);return new THREE.MeshStandardMaterial({...p,roughness:r!=null?r:0.85,metalness:m||0});}
/* painted canvas texture: smooth filtering, mipmaps and anisotropy (no more pixel look) */
function paintTex(w,h,draw,o={}){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);if(!o.linear)t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=ANISO;if(o.wrap){t.wrapS=t.wrapT=THREE.RepeatWrapping;}return t;}
const pixTex=(w,h,draw)=>paintTex(w,h,draw);
/* height fog: thick low mist that thins out with height, only when the camera is down among the rooms */
(function patchFog(){const C=THREE.ShaderChunk;
  /* half-float safety: a hot specular on wet stone must never reach Inf/NaN (bloom would spread it over the whole frame) */
  C.opaque_fragment=C.opaque_fragment.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );','outgoingLight=clamp(outgoingLight,vec3(0.0),vec3(400.0));if(any(isnan(outgoingLight)))outgoingLight=vec3(0.0);\ngl_FragColor = vec4( outgoingLight, diffuseColor.a );');
  C.fog_pars_vertex='#ifdef USE_FOG\nvarying float vFogDepth;varying float vFogY;\n#endif';
  C.fog_vertex='#ifdef USE_FOG\nvFogDepth=-mvPosition.z;{vec4 fw=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\nfw=instanceMatrix*fw;\n#endif\nvFogY=(modelMatrix*fw).y;}\n#endif';
  C.fog_pars_fragment='#ifdef USE_FOG\nuniform vec3 fogColor;varying float vFogDepth;varying float vFogY;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear;uniform float fogFar;\n#endif\n#endif';
  C.fog_fragment='#ifdef USE_FOG\n#ifdef FOG_EXP2\nfloat fogFactor=1.0-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);\n#else\nfloat fogFactor=smoothstep(fogNear,fogFar,vFogDepth);\n#endif\nfloat hf=exp(-max(vFogY,0.0)*1.5)*(1.0-exp(-vFogDepth*0.11))*0.5*smoothstep(9.0,3.0,cameraPosition.y);fogFactor=1.0-(1.0-fogFactor)*(1.0-hf);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);\n#endif';
})();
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
    sarc:merge([bx(0.62,0.34,1.05,'#7d7a86',0,0.17,0),bx(0.68,0.08,1.11,'#5d5a66',0,0.38,0),bx(0.5,0.06,0.9,'#8d8a96',0,0.45,0),bx(0.16,0.04,0.5,'#a8a4b4',0,0.49,0.05),bx(0.36,0.04,0.08,'#a8a4b4',0,0.49,0.18),bx(0.7,0.05,1.13,'#4a4752',0,0.02,0)]),
    ember:merge([bx(0.12,0.36,0.12,'#ff9e5e',0,0.18,0,0.2,0,0.15),bx(0.1,0.26,0.1,'#ffd166',0.12,0.13,0.05,-0.2,0,-0.2),bx(0.08,0.2,0.08,'#ff6b3d',-0.1,0.1,-0.06,0.25,0,0.1),bx(0.3,0.05,0.3,'#3a2a28',0,0.02,0)])};
  MAT.model=litMat({vertexColors:true,roughness:0.8});
  MAT.ice=litMat({vertexColors:true,emissive:new THREE.Color('#3a8fc0'),emissiveIntensity:0.6,transparent:true,opacity:0.9,roughness:0.2});
  MAT.flash=litMat({vertexColors:true,emissive:new THREE.Color(0xffffff),emissiveIntensity:0.75});
  MAT.hero=HERO_COLORS.map(()=>litMat({vertexColors:true,transparent:true}));
  MAT.water=new THREE.MeshBasicMaterial({color:0x5ee6a0});
  MAT.orb=new THREE.MeshBasicMaterial({color:0x80ed99});
  MAT.rune=new THREE.MeshBasicMaterial({color:0xe056fd,toneMapped:false});
  MAT.star=new THREE.MeshBasicMaterial({color:0xf3c4fb});
  MAT.key=new THREE.MeshBasicMaterial({vertexColors:true});
  MAT.coin=MEDALS.map(m=>litMat({color:m.c,emissive:new THREE.Color(m.c).multiplyScalar(0.35),metalness:0.7,roughness:0.35}));
  MAT.fxAdd=()=>new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});
  buildPickupModels();
  heroCols=HERO_COLORS.map(c=>new THREE.Color(c));enemyCol=new THREE.Color('#ff7b54');
}
function init3D(){
  renderer=new THREE.WebGLRenderer({canvas:gl,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(1);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  ANISO=Math.min(MOBILE?4:8,renderer.capabilities.getMaxAnisotropy());
  /* one soft shadow-casting key light on desktop; phones keep the blob shadows */
  SHADOWS=!MOBILE;if(SHADOWS){renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;}
  scene=new THREE.Scene();scene.background=clearCol;scene.fog=new THREE.Fog(0x07090d,9,24);
  hemi=new THREE.HemisphereLight(0xa8b6e8,0x241420,0.6*LF);scene.add(hemi);
  sun=new THREE.DirectionalLight(0xffe3b8,0.9*LF);sun.position.set(-6,12,-4);scene.add(sun,sun.target);
  if(SHADOWS){sun.castShadow=true;const sc=sun.shadow.camera;sc.left=sc.bottom=-9;sc.right=sc.top=9;sc.near=1;sc.far=40;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.025;sun.shadow.radius=3;}
  for(let i=0;i<4;i++){const l=new THREE.PointLight(0xffffff,1.25*LF,7.5,1.4);heroLights.push(l);scene.add(l);}
  for(let i=0;i<4;i++){const l=new THREE.PointLight(0xff4d6d,1.5*LF,9,1.4);bossLights.push(l);scene.add(l);}
  levelGroup=new THREE.Group();entGroup=new THREE.Group();scene.add(levelGroup,entGroup);
  buildModels();
  const inst=(geo,mat,n)=>{const m=new THREE.InstancedMesh(geo,mat,n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);for(let i=0;i<n;i++)m.setColorAt(i,tmpC.set(0xffffff));m.count=0;m.frustumCulled=false;scene.add(m);return m;};
  PM.arrow=inst(GEO.arrow,new THREE.MeshBasicMaterial({vertexColors:true}),MAXB);
  PM.dagger=inst(GEO.dagger,new THREE.MeshBasicMaterial({vertexColors:true}),MAXB);
  GEO.bolt=merge([bx(0.3,0.05,0.05,'#e8fff0',0,0,0),bx(0.09,0.09,0.09,'#7bd389',0.14,0,0),bx(0.06,0.02,0.12,'#d8ffe4',-0.1,0,0)]);PM.bolt=inst(GEO.bolt,new THREE.MeshBasicMaterial({vertexColors:true}),MAXB);
  PM.orb=inst(new THREE.IcosahedronGeometry(0.13,1),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),MAXB);
  PM.glow=inst(new THREE.IcosahedronGeometry(0.3,2),softGlowMat(0.7),MAXB);
  PM.enemy=inst(new THREE.IcosahedronGeometry(0.12,1),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),MAXB);
  partMesh=inst(new THREE.TetrahedronGeometry(0.045),litMat({color:0xffffff,roughness:0.6}),MAXP);
  doorMesh=inst(GEO.bars,litMat({vertexColors:true,metalness:0.6,roughness:0.45}),MAXD);doorMesh.castShadow=true;
  shadowMesh=new THREE.InstancedMesh(new THREE.CircleGeometry(1,16),new THREE.MeshBasicMaterial({map:blobTex(),color:0x000000,transparent:true,opacity:SHADOWS?0.32:0.55,depthWrite:false,fog:false}),MAXS);
  shadowMesh.count=0;shadowMesh.frustumCulled=false;scene.add(shadowMesh);
  ringMesh=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1.4,48,1,true),new THREE.MeshBasicMaterial({color:0xe63946,transparent:true,opacity:0.28,side:THREE.DoubleSide,depthWrite:false,fog:false}));
  ringMesh.visible=false;scene.add(ringMesh);
  orbitCam=new THREE.PerspectiveCamera(50,1,0.1,200);
  for(let i=0;i<4;i++)cams.push(new THREE.PerspectiveCamera(60,1,0.05,60));
  teamRing=new THREE.InstancedMesh(new THREE.RingGeometry(0.7,0.86,32),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.22,depthWrite:false,fog:false,blending:THREE.AdditiveBlending}),8);teamRing.count=0;teamRing.frustumCulled=false;scene.add(teamRing);
  initFxPools();initFX();artInit();gfxInit();window.__fcR=renderer;window.__fcD={get sun(){return sun},get hemi(){return hemi},heroLights,RIM,get grade(){return gradeFx},get bloom(){return bloomFx},get paint(){return paintPass},OTS,get scene(){return scene},MOOD,get comp(){return composer},cams};
}
/* soft additive glow ball: bright in the middle, fading to nothing at the silhouette (no hard-edged discs) */
const GLOW_VS=`varying vec3 vN;varying vec3 vV;varying vec3 vC;void main(){vec4 p=vec4(position,1.0);vec3 n=normal;
#ifdef USE_INSTANCING
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
#endif
vC=vec3(1.0);
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#endif
vec4 mv=modelViewMatrix*p;vN=normalize(normalMatrix*n);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
const GLOW_FS=`uniform vec3 color;uniform float opacity;varying vec3 vN;varying vec3 vV;varying vec3 vC;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.0);f=f*f*f;gl_FragColor=vec4(color*vC*f*opacity,1.0);
#include <colorspace_fragment>
}`;
function softGlowMat(op,col){return new THREE.ShaderMaterial({uniforms:{color:{value:new THREE.Color(col||0xffffff)},opacity:{value:op!=null?op:1}},vertexShader:GLOW_VS,fragmentShader:GLOW_FS,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});}
/* backdrop: the void above the walls is a dark painted gradient (near black at the top, the floor's haze at the horizon) */
let backTex=null;
function setBackdrop(M){if(backTex)backTex.dispose();const hz=new THREE.Color(M.haze),top=hz.clone().multiplyScalar(0.06),mid=hz.clone().multiplyScalar(0.4);
  backTex=paintTex(16,256,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#'+top.getHexString());gr.addColorStop(0.55,'#'+mid.getHexString());gr.addColorStop(0.8,'#'+hz.getHexString());gr.addColorStop(1,'#'+hz.clone().multiplyScalar(0.8).getHexString());g.fillStyle=gr;g.fillRect(0,0,w,h);});
  scene.background=backTex;}
let blobTexC=null;
function blobTex(){if(!blobTexC){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.5,'rgba(255,255,255,.6)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);blobTexC=new THREE.CanvasTexture(c);}return blobTexC;}
/* the key light follows the hero of the view being drawn, so its shadow map always covers the room in front of the camera */
function keyLightFor(v){
  if(!SHADOWS)return;const wide=!v.h||(G.intro&&(G.intro.kind==='floor'||G.intro.kind==='adv'))||!SET.fx||!SET.shadows||DYN.low;
  if(sun.castShadow===wide)sun.castShadow=!wide;if(wide)return;
  const h=v.h,c=v.cam,fx=h.x*S+Math.cos(h.camYaw||0)*3.5,fz=h.y*S+Math.sin(h.camYaw||0)*3.5,k=18/2048;
  const tx=Math.round(fx/k)*k,tz=Math.round(fz/k)*k,d=curLook.keyDir||[-0.55,1,-0.38];
  sun.target.position.set(tx,0,tz);sun.position.set(tx+d[0]*14,d[1]*14,tz+d[2]*14);sun.target.updateMatrixWorld();sun.updateMatrixWorld();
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
/* per-floor mood: haze colour, rim light, key light, hemisphere and the colour grade (warm/cool split toning) */
const MOOD=[
  {haze:'#0e1318',rim:'#6f8fb8',rimI:0.41,key:'#8fa2c0',keyI:0.81,sky:'#4c5a70',gnd:'#100c0a',hemiI:0.43,gShadow:'#3e5878',gHigh:'#c48a52',gSplit:0.55,gSat:0.78},
  {haze:'#0c1616',rim:'#6fd0b8',rimI:0.37,key:'#88b0b0',keyI:0.75,sky:'#3e5c5c',gnd:'#080e0c',hemiI:0.46,gShadow:'#2e6470',gHigh:'#b49a6a',gSplit:0.55,gSat:0.76},
  {haze:'#180d0a',rim:'#ff8a4a',rimI:0.48,key:'#b08a78',keyI:0.78,sky:'#5a4038',gnd:'#140806',hemiI:0.43,gShadow:'#3c3450',gHigh:'#c88048',gSplit:0.58,gSat:0.8},
  {haze:'#130f18',rim:'#b8a8e8',rimI:0.41,key:'#a49ac0',keyI:0.75,sky:'#504866',gnd:'#0e0a10',hemiI:0.43,gShadow:'#4a4478',gHigh:'#b89a74',gSplit:0.55,gSat:0.74},
  {haze:'#111a24',rim:'#a8d8ff',rimI:0.48,key:'#a8c0d8',keyI:0.88,sky:'#5a7490',gnd:'#0a1018',hemiI:0.52,gShadow:'#3e5e8e',gHigh:'#a8b0b0',gSplit:0.5,gSat:0.72},
  {haze:'#17120c',rim:'#ffbf7a',rimI:0.44,key:'#b89a74',keyI:0.78,sky:'#5e4a34',gnd:'#100a06',hemiI:0.43,gShadow:'#3c4458',gHigh:'#cc9050',gSplit:0.6,gSat:0.8},
  {haze:'#150c16',rim:'#ffb85a',rimI:0.51,key:'#b89aa8',keyI:0.81,sky:'#584060',gnd:'#100610',hemiI:0.43,gShadow:'#4c3470',gHigh:'#d09a48',gSplit:0.62,gSat:0.84},
];
const MOOD_ARENA={haze:'#16100a',rim:'#ffc88a',rimI:0.48,key:'#c0a080',keyI:0.91,sky:'#6a5640',gnd:'#120c06',hemiI:0.49,gShadow:'#3c4a6a',gHigh:'#cc8a4c',gSplit:0.6,gSat:0.82};
const HEMI_K=6.2,SUN_K=3.3;
/* which way a run of door tiles goes: true = side by side along x */
function doorAlongX(t,has){if(has(t-1)||has(t+1))return true;if(has(t-N)||has(t+N))return false;return grid[t-1]===1&&grid[t+1]===1;}
const MOUNT={banner_red:[0.4,0.3],banner_blue:[0.4,0.3],banner_green:[0.4,0.3],banner_yellow:[0.4,0.3],banner_white:[0.4,0.3],banner_thin_white:[0.4,0.3],banner_purple_red:[0.37,0.3],banner_shield:[0.4,0.3],banner_shield_y:[0.4,0.3],
  sword_shield:[0.32,0.95],sword_shield_gold:[0.32,0.95],sword_shield_broken:[0.32,0.95],shelves:[0.42,0],shelf_candles:[0.4,0.85],keyring:[0.36,1.3]};
const BAKED=new Map();
function baked(name,size,mount){const key=name+'|'+size+'|'+(mount||0)+(KIT.on&&kitLow()?'|lo':'');if(mount==='raw'){if(!BAKED.has(key))BAKED.set(key,bakeProp(name,1,true));return BAKED.get(key);}if(!BAKED.has(key))BAKED.set(key,mount?bakeMount(name,MOUNT[name][0],MOUNT[name][1]):bakeProp(name,size));return BAKED.get(key);}
/* ---------- painted textures: brush strokes on canvas (tileable), grey so the floor palette and vertex colours tint them ---------- */
function brushes(g,rnd,x0,y0,w,h,n,o,W,H){
  g.lineCap='round';
  for(let i=0;i<n;i++){const x=x0+rnd()*w,y=y0+rnd()*h,a=o.ang+(rnd()-0.5)*o.angJ,l=o.len*(0.5+rnd()),v=o.l[0]+rnd()*(o.l[1]-o.l[0]),dx=Math.cos(a)*l/2,dy=Math.sin(a)*l/2,bend=(rnd()-0.5)*l*0.35;
    g.strokeStyle=o.rgb?`rgba(${o.rgb[0]*v|0},${o.rgb[1]*v|0},${o.rgb[2]*v|0},${o.a})`:`rgba(${v|0},${v|0},${v|0},${o.a})`;g.lineWidth=o.wid*(0.6+rnd()*0.8);
    const oxs=W?(x<l?[0,W]:(x>W-l?[0,-W]:[0])):[0],oys=H?(y<l?[0,H]:(y>H-l?[0,-H]:[0])):[0];
    for(const ox of oxs)for(const oy of oys){g.beginPath();g.moveTo(x-dx+ox,y-dy+oy);g.quadraticCurveTo(x-Math.sin(a)*bend+ox,y+Math.cos(a)*bend+oy,x+dx+ox,y+dy+oy);g.stroke();}}
}
/* an irregular stone: jittered rounded polygon, filled with strokes, lit from the top left */
function stone(g,rnd,x,y,w,h,v,jit,o={}){
  const pts=[],n=10;for(let i=0;i<n;i++){const a=i/n*Math.PI*2,c=Math.cos(a),s=Math.sin(a),k=Math.pow(Math.abs(c),0.35)*Math.sign(c),q=Math.pow(Math.abs(s),0.35)*Math.sign(s);pts.push([x+w/2+k*(w/2-jit*rnd()),y+h/2+q*(h/2-jit*rnd())]);}
  const path=()=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();};
  g.save();path();g.fillStyle=`rgb(${v|0},${v|0},${v|0})`;g.fill();g.clip();
  const gr=g.createLinearGradient(x,y,x+w,y+h);gr.addColorStop(0,'rgba(255,255,255,.05)');gr.addColorStop(0.6,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.28)');g.fillStyle=gr;g.fillRect(x,y,w,h);
  brushes(g,rnd,x,y,w,h,o.n||Math.ceil(w*h/90),{l:[v-28,v+24],a:0.22,len:o.len||Math.min(w,h)*0.35,wid:o.wid||Math.max(3,Math.min(w,h)*0.07),ang:o.ang||0,angJ:o.angJ!=null?o.angJ:1.4});
  if(o.crack&&rnd()<o.crack){g.strokeStyle='rgba(20,20,20,.55)';g.lineWidth=1.6;g.beginPath();let cx=x+w*(0.2+rnd()*0.6),cy=y+h*(0.2+rnd()*0.6);g.moveTo(cx,cy);for(let k=0;k<5;k++){cx+=(rnd()-0.5)*w*0.3;cy+=(rnd()-0.5)*h*0.3;g.lineTo(cx,cy);}g.stroke();}
  g.restore();
  path();g.lineWidth=Math.max(2,Math.min(w,h)*0.06);g.strokeStyle='rgba(0,0,0,.62)';g.stroke();
  g.save();g.translate(-1.5,-1.5);g.beginPath();for(let i=5;i<=8;i++){const p=pts[i%n];i===5?g.moveTo(p[0],p[1]):g.lineTo(p[0],p[1]);}g.strokeStyle='rgba(255,255,255,.07)';g.lineWidth=2;g.stroke();g.restore();
}
/* grit: specks, chips and soft grime blotches over a whole texture (tile-safe enough at these sizes) */
function grit(g,rnd,w,h,n){for(let i=0;i<n;i++){const v=rnd()<0.6?0:255,a=0.05+rnd()*0.12;g.fillStyle=`rgba(${v},${v},${v},${a})`;const s=1+rnd()*2.2;g.fillRect(rnd()*w,rnd()*h,s,s);}
  for(let i=0;i<n/90;i++){const x=rnd()*w,y=rnd()*h,r=20+rnd()*60,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,`rgba(12,10,8,${0.12+rnd()*0.16})`);gr.addColorStop(1,'rgba(12,10,8,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2);}}
const DETAIL=new Map(),ROUGH=new Map();
/* roughness for wet floors: the stone detail squeezed into 0.35..0.9, linear (no mirror-black specks) */
function roughTex(pat){const d=detailTex(pat);if(ROUGH.has(pat)){const r0=ROUGH.get(pat);r0.repeat.copy(d.repeat);return r0;}const img=d.image,c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d');g.drawImage(img,0,0);g.fillStyle='rgba(235,235,235,.42)';g.fillRect(0,0,c.width,c.height);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.copy(d.repeat);t.anisotropy=ANISO;ROUGH.set(pat,t);return t;}
/* floor detail: 512px covers 2x2 tiles; mean grey ~0.6 (the shader multiplies by 1/0.6) */
function detailTex(pat){
  if(DETAIL.has(pat)){const t0=DETAIL.get(pat);t0.repeat.set(N/2,N/2);return t0;}
  const Z=512,t=paintTex(Z,Z,(g)=>{const rnd=mulberry32(pat.length*977+13);
    g.fillStyle='rgb(70,70,70)';g.fillRect(0,0,Z,Z);brushes(g,rnd,0,0,Z,Z,500,{l:[55,90],a:0.5,len:30,wid:6,ang:0,angJ:3},Z,Z);
    const wrapStone=(x,y,w,h,v,j,o)=>{for(const ox of [0,-Z])for(const oy of [0,-Z]){if(ox&&x+w<=Z)continue;if(oy&&y+h<=Z)continue;stone(g,mulberry32((x*31+y*17)|0),x+ox,y+oy,w,h,v,j,o);}};
    if(pat==='slab'){for(let r=0;r<4;r++){const off=r%2?64:0;for(let c=0;c<4;c++){const v=150+rnd()*40;wrapStone(c*128+off+3,r*128+3,122,122,v,9,{crack:0.25});}}}
    else if(pat==='large'){for(let r=0;r<2;r++)for(let c=0;c<2;c++){const v=152+rnd()*34;stone(g,rnd,c*256+4,r*256+4,248,248,v,6,{crack:0.5,len:60,wid:10});}}
    else if(pat==='cracked'){const n=6,cs=Z/n;for(let r=0;r<n;r++)for(let c=0;c<n;c++){const v=140+rnd()*50,jx=(rnd()-0.5)*14,jy=(rnd()-0.5)*14;wrapStone(c*cs+4+jx+(r%2?cs/2:0),r*cs+4+jy,cs-8,cs-8,v,16,{crack:0.5,n:40});}}
    else if(pat==='plank'){g.fillStyle='rgb(50,40,34)';g.fillRect(0,0,Z,Z);for(let r=0;r<8;r++){let x=-rnd()*200;while(x<Z){const w=160+rnd()*220,v=140+rnd()*50,y=r*64+2;
        for(const ox of (x<0?[0,Z]:(x+w>Z?[0,-Z]:[0]))){g.save();g.beginPath();g.rect(x+ox+2,y,w-4,60);g.fillStyle=`rgb(${v|0},${v|0},${v|0})`;g.fill();g.clip();brushes(g,rnd,x+ox,y,w,60,90,{l:[v-35,v+20],a:0.35,len:90,wid:3,ang:0,angJ:0.08});
          if(rnd()<0.4){g.strokeStyle='rgba(40,30,25,.5)';g.lineWidth=2;g.beginPath();g.ellipse(x+ox+w*rnd(),y+30,9,5,0,0,7);g.stroke();}
          g.fillStyle='rgba(255,255,255,.12)';g.fillRect(x+ox+2,y,w-4,3);g.fillStyle='rgba(0,0,0,.35)';g.fillRect(x+ox+2,y+56,w-4,4);g.fillStyle='rgba(30,25,20,.8)';g.fillRect(x+ox+8,y+26,4,4);g.fillRect(x+ox+w-14,y+26,4,4);g.restore();}
        x+=w;}}}
    else if(pat==='checker'){for(let r=0;r<2;r++)for(let c=0;c<2;c++){const x=c*256+3,y=r*256+3,v=175+rnd()*20;g.fillStyle=`rgb(${v|0},${v|0},${v|0})`;g.fillRect(x,y,250,250);
        g.save();g.beginPath();g.rect(x,y,250,250);g.clip();brushes(g,rnd,x,y,250,250,60,{l:[v-25,v+20],a:0.18,len:120,wid:16,ang:0.6,angJ:0.8});
        for(let k=0;k<4;k++){g.strokeStyle=`rgba(90,90,90,${0.25+rnd()*0.25})`;g.lineWidth=1+rnd()*1.5;g.beginPath();let vx=x+rnd()*250,vy=y;g.moveTo(vx,vy);for(let s=0;s<10;s++){vx+=(rnd()-0.4)*40;vy+=28;g.lineTo(vx,vy);}g.stroke();}
        g.fillStyle='rgba(255,255,255,.18)';g.fillRect(x,y,250,3);g.fillRect(x,y,3,250);g.fillStyle='rgba(0,0,0,.22)';g.fillRect(x,y+246,250,4);g.fillRect(x+246,y,4,250);g.restore();}}
    grit(g,rnd,Z,Z,6000);
  },{wrap:true});
  t.repeat.set(N/2,N/2);DETAIL.set(pat,t);return t;
}
/* floor colour map: one soft painted texel block per tile (palette, ambient occlusion, rugs, rune circles); alpha < 1 marks rugs (no stone detail) */
function floorTexture(kind,F,L){
  const P=16,glowCol=L.glow;let eTex=null;const ec=document.createElement('canvas');ec.width=ec.height=N*P;const e=ec.getContext('2d');e.fillStyle='#000';e.fillRect(0,0,N*P,N*P);let eUsed=false;
  const tex=paintTex(N*P,N*P,g=>{
    const rnd=mulberry32(kind==='arena'?5:G.seed%100000+7),sl=F.slab.map(c=>liftCol(c,1.12,0.14)),hx=c=>'#'+c.getHexString(),wall=(x,y)=>x<0||y<0||x>=N||y>=N||grid[y*N+x]===1;
    const h2=(x,y)=>{let t=Math.imul(x*374761393+y*668265263,1274126177);t^=t>>>13;return ((t>>>0)%1000)/1000;};
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const px=x*P,py=y*P;
      if(grid[y*N+x]===1){g.fillStyle='#07090d';g.fillRect(px,py,P,P);continue;}
      const n=rnd();let c;
      if(L.pat==='checker')c=sl[(x+y)%2?0:2].clone().multiplyScalar((x+y)%2?0.8:1.22);
      else if(L.pat==='large'){const id=h2(x>>1,y>>1);c=sl[id<0.45?0:(id<0.8?1:2)].clone().multiplyScalar(0.92+id*0.14);}
      else c=sl[n<0.5?0:(n<0.85?1:2)].clone().multiplyScalar(0.92+n*0.14);
      g.fillStyle=hx(c);g.fillRect(px,py,P,P);
      for(let i=0;i<2;i++){const bx2=px+rnd()*P,by2=py+rnd()*P,r=4+rnd()*8,gr=g.createRadialGradient(bx2,by2,0,bx2,by2,r);gr.addColorStop(0,rnd()<0.5?'rgba(255,240,220,.07)':'rgba(0,0,10,.1)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(px-P/2,py-P/2,P*2,P*2);}
      /* ambient occlusion where the floor meets the walls */
      const ao=(x0,y0,w,h,ax,ay,bx2,by2)=>{const gr=g.createLinearGradient(ax,ay,bx2,by2);gr.addColorStop(0,'rgba(0,0,0,.6)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x0,y0,w,h);};
      if(wall(x,y-1))ao(px,py,P,11,px,py,px,py+11);if(wall(x,y+1))ao(px,py+P-11,P,11,px,py+P,px,py+P-11);if(wall(x-1,y))ao(px,py,11,P,px,py,px+11,py);if(wall(x+1,y))ao(px+P-11,py,11,P,px+P,py,px+P-11,py);
      if(kind==='race'){g.fillStyle=hexA(HERO_COLORS[quadOf(x,y)],0.04);g.fillRect(px,py,P,P);
        const nw=nearWall(x,y),fd=L.fdeco,blob=(col,r)=>{const cx=px+P/2+(rnd()-0.5)*P,cy=py+P/2+(rnd()-0.5)*P,gr=g.createRadialGradient(cx,cy,0,cx,cy,r);gr.addColorStop(0,col);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(cx-r,cy-r,r*2,r*2);};
        if(fd==='moss'&&rnd()<(nw?0.3:0.05))blob('rgba(70,130,55,.55)',7+rnd()*5);
        if(fd==='puddle'&&rnd()<0.05){blob('rgba(20,70,80,.6)',9);eUsed=true;e.fillStyle='rgba(60,160,150,.25)';e.beginPath();e.ellipse(px+8,py+8,6,3,0,0,7);e.fill();}
        if(fd==='ember'&&rnd()<0.06){blob('rgba(25,12,8,.6)',8);eUsed=true;e.fillStyle=glowCol;e.globalAlpha=0.8;e.beginPath();e.arc(px+4+rnd()*8,py+4+rnd()*8,1.4,0,7);e.fill();e.globalAlpha=1;}
        if(fd==='bones'&&rnd()<0.06)blob('rgba(225,218,200,.35)',5);
        if(fd==='frost'&&rnd()<(nw?0.6:0.15)){blob('rgba(225,240,255,.35)',8);if(rnd()<0.3){eUsed=true;e.fillStyle='rgba(127,216,255,.35)';e.fillRect(px+rnd()*15,py+rnd()*15,1,1);}}
        if(fd==='ash'&&rnd()<0.1)blob(rnd()<0.5?'rgba(20,14,10,.4)':'rgba(235,225,200,.25)',7);
        if(fd==='gold'&&rnd()<0.05)blob('rgba(255,209,102,.5)',3);}
      else if(kind==='arena'&&rnd()<0.06){const cx=px+8,cy=py+8,gr=g.createRadialGradient(cx,cy,0,cx,cy,9);gr.addColorStop(0,'rgba(30,20,10,.3)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(px-2,py-2,P+4,P+4);}
    }
    /* rugs: drawn opaque, then their alpha is cut to 0.45 so the stone detail does not show through them */
    const Fc=grimHex(F.carpet,0.5,0.7),Ft=grimHex(F.trim,0.55,0.8);const rug=(path,wid)=>{g.lineCap='butt';g.lineJoin='round';path();g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=wid+0.3*P;g.stroke();path();g.strokeStyle=Ft;g.lineWidth=wid;g.stroke();path();g.strokeStyle=Fc;g.lineWidth=wid-0.3*P;g.stroke();
      path();g.strokeStyle=hexA(Ft,0.5);g.lineWidth=wid-0.7*P;g.stroke();path();g.strokeStyle=Fc;g.lineWidth=wid-0.8*P;g.stroke();
      path();g.strokeStyle='rgba(255,230,200,.06)';g.lineWidth=wid*0.4;g.stroke();
      g.save();g.globalCompositeOperation='destination-out';path();g.strokeStyle='rgba(0,0,0,.55)';g.lineWidth=wid;g.stroke();g.restore();};
    if(kind==='race'&&G.layout){
      for(let k=0;k<4;k++){const pts=G.layout.centers.map(c=>rotPt(c.x,c.y,k).map(v=>v*S*P));rug(()=>{g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));},2.3*P);}
      for(const h of G.heroes){
        if(h.boss){const r=h.boss.room,gx=r%6,gy=(r/6)|0,x0=(gx*CELL+1)*P,y0=(gy*CELL+1)*P,cx=x0+3.5*P,cy=y0+3.5*P;
          const gr=g.createRadialGradient(cx,cy,0,cx,cy,3.5*P);gr.addColorStop(0,hexA(F.bossCol,0.2));gr.addColorStop(1,hexA(F.bossCol,0));g.fillStyle=gr;g.fillRect(x0,y0,7*P,7*P);
          for(const c2 of [g,e]){c2.strokeStyle=c2===g?hexA(F.trim,0.6):hexA(F.bossCol,0.3);c2.lineWidth=2;
            for(const rr of [2.8,2.2]){c2.beginPath();c2.arc(cx,cy,rr*P,0,Math.PI*2);c2.stroke();}
            for(let i=0;i<8;i++){const a=i*Math.PI/4;c2.beginPath();c2.moveTo(cx+Math.cos(a)*2.2*P,cy+Math.sin(a)*2.2*P);c2.lineTo(cx+Math.cos(a)*2.8*P,cy+Math.sin(a)*2.8*P);c2.stroke();}
            c2.beginPath();for(let i=0;i<=5;i++){const a=-Math.PI/2+i*Math.PI*4/5;const fx2=cx+Math.cos(a)*2.05*P,fy2=cy+Math.sin(a)*2.05*P;i?c2.lineTo(fx2,fy2):c2.moveTo(fx2,fy2);}c2.stroke();}
          eUsed=true;}
        const sx=h.sx*S*P,sy=h.sy*S*P;g.strokeStyle=hexA(h.color,0.8);g.lineWidth=2;g.beginPath();g.arc(sx,sy,1.6*P,0,Math.PI*2);g.stroke();
        e.strokeStyle=hexA(h.color,0.3);e.lineWidth=2;e.beginPath();e.arc(sx,sy,1.6*P,0,Math.PI*2);e.stroke();
      }
    } else if(kind==='arena'){
      for(const c2 of [g,e]){c2.strokeStyle=c2===g?'rgba(255,209,102,.5)':'rgba(255,190,90,.3)';c2.lineWidth=3;c2.beginPath();c2.arc(N*P/2,N*P/2,5*P,0,Math.PI*2);c2.stroke();c2.beginPath();c2.arc(N*P/2,N*P/2,9*P,0,Math.PI*2);c2.stroke();
        c2.beginPath();c2.moveTo(N*P/2,12*P);c2.lineTo(N*P/2,42*P);c2.stroke();}eUsed=true;
    }
  });
  if(eUsed){eTex=new THREE.CanvasTexture(ec);eTex.colorSpace=THREE.SRGBColorSpace;eTex.anisotropy=ANISO;}
  return [tex,eTex];
}
/* the floor palettes were tuned for flat shading: lift them and warm them a little for the lit, tone-mapped look */
const _warm=new THREE.Color('#c8a27a'),_grimC=new THREE.Color('#6a6258');function liftCol(c,k,w){return new THREE.Color(c).multiplyScalar(k*0.92).lerp(_warm,w*0.5).lerp(_grimC,0.38);}
function nearWall(x,y){return solidT(x-1,y)||solidT(x+1,y)||solidT(x,y-1)||solidT(x,y+1);}
/* wall atlas 512x512: rows 0-383 = the wall face (2 world units wide, WALL_H tall), rows 384-511 = capstones. Grey, tinted by vertex colour */
const WALLTEX=new Map();
function wallTex(style){
  if(WALLTEX.has(style))return WALLTEX.get(style);
  const Z=512,t=paintTex(Z,Z,g=>{const rnd=mulberry32(style==='rough'?11:(style==='block'?7:3));
    g.fillStyle='rgb(34,33,32)';g.fillRect(0,0,Z,384);brushes(g,rnd,0,0,Z,384,300,{l:[25,55],a:0.5,len:30,wid:6,ang:0,angJ:3},Z,0);
    const rows=style==='block'?[64,70,62,68,58,62]:(style==='rough'?[44,58,50,62,48,56,66]:[34,36,32,38,34,36,32,36,34,36,36]);
    let y=384;rows.forEach((rh,ri)=>{y-=rh;if(y<0)return;let x=-rnd()*80;const x0=x;
      while(x<x0+Z){const w=style==='block'?120+rnd()*90:(style==='rough'?60+rnd()*80:80+rnd()*44),v=105+rnd()*55-(ri===0?18:0);
        for(const ox of [0,Z,-Z]){if(x+ox+w<0||x+ox>Z)continue;stone(g,mulberry32((x*13+y*7+ri)|0),x+ox+2,y+2,w-4,rh-4,v,style==='rough'?7:3,{crack:0.18,ang:0,angJ:0.5,len:rh*0.8,wid:Math.max(3,rh*0.1)});}
        x+=w;}});
    /* grime running down from the cap and damp near the floor */
    grit(g,rnd,Z,384,5000);for(let i=0;i<150;i++){const x=rnd()*Z,l=40+rnd()*220;const gr=g.createLinearGradient(0,0,0,l);gr.addColorStop(0,'rgba(16,14,12,.34)');gr.addColorStop(1,'rgba(20,18,16,0)');g.fillStyle=gr;g.fillRect(x,0,2+rnd()*5,l);}
    const dm=g.createLinearGradient(0,300,0,384);dm.addColorStop(0,'rgba(0,0,0,0)');dm.addColorStop(1,'rgba(8,10,8,.6)');g.fillStyle=dm;g.fillRect(0,300,Z,84);
    g.fillStyle='rgb(60,60,60)';g.fillRect(0,384,Z,128);
    for(let c=0;c<4;c++)stone(g,rnd,c*128+3,387,122,122,165+rnd()*25,4,{crack:0.3});
  });
  t.wrapS=THREE.RepeatWrapping;WALLTEX.set(style,t);return t;
}
/* all visible wall faces merged into one mesh: world-space uvs (bricks run on across tiles), baked AO in vertex colours, cap ledge + plinth */
/* the walls go on above the cornice into the dark: a second storey that fades to black, seen only from the room side (no shadow, no collision) */
const UPPER_H=2.5;
function buildUpperGeo(list,F,doors){
  const pos=[],nor=[],uv=[],col=[],idx=[],isWall=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&grid[y*N+x]===1,base=new THREE.Color(),rnd=mulberry32(5);
  const face=(x,y,dx,dy,y0)=>{const ux=dy,uz=-dx,ox=x+0.5+dx*0.5-ux*0.5,oz=y+0.5+dy*0.5-uz*0.5,al=(px,pz)=>dx!==0?(dx>0?-pz:pz):(dy>0?px:-px);let b=pos.length/3;
    const rows=[[y0,1],[WALL_H+0.7,0.62],[WALL_H+1.6,0.22],[WALL_H+UPPER_H,0]];
    for(const [h,k] of rows)for(const t of [0,1]){const px=ox+ux*t,pz=oz+uz*t;pos.push(px,h,pz);nor.push(dx,0,dy);uv.push(al(px,pz)/2,0.30+0.66*((h-1.9)/(UPPER_H+0.2)));col.push(base.r*k,base.g*k,base.b*k);}
    for(let r=0;r<3;r++){const i=b+r*2;idx.push(i,i+1,i+3,i,i+3,i+2);}};
  for(const [x,y] of list){base.copy(liftCol(F.wall,1.4,0.18)).multiplyScalar(0.9+rnd()*0.12);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||isWall(nx,ny))continue;face(x,y,dx,dy,WALL_H);}}
  const ds=new Set(G.doorTiles.map(d=>d.t));for(const d of doors||[]){const x=d.t%N,y=(d.t/N)|0,ax=doorAlongX(d.t,t=>ds.has(t));base.copy(liftCol(F.wall,1.4,0.18));for(const s of [1,-1])ax?face(x,y,0,s,1.96):face(x,y,s,0,1.96);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('fcWear',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));g.setIndex(idx);g.computeBoundingSphere();return g;}
let upperMs=[],kitMs=[];
function addUpper(list,F,mat,grp,doors){if(!list.length)return;const m=new THREE.Mesh(buildUpperGeo(list,F,doors),mat);m.userData.ownGeo=true;m.receiveShadow=false;grp.add(m);upperMs.push(m);}
/* gothic dressing on plain stretches of wall: blind arches, buttresses, chains, gargoyles; arches in the doorways */
function kitDress(isW,isD,tintAt,doors){
  if(!KIT.on||!MERGE_SINK)return;const rr=mulberry32((G.seed||1)%9173+41),busy=[];for(const it of MERGE_SINK)for(const p of it.items)busy.push(p.x,p.z);for(const t of torchList)busy.push(t.x,t.z);
  const grid2=new Map();for(let i=0;i<busy.length;i+=2){const k=(busy[i]|0)+','+(busy[i+1]|0);if(!grid2.has(k))grid2.set(k,[]);grid2.get(k).push(busy[i],busy[i+1]);}
  const free=(x,z,r)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=grid2.get(((x|0)+a)+','+((z|0)+b));if(l)for(let i=0;i<l.length;i+=2)if((l[i]-x)**2+(l[i+1]-z)**2<r*r)return false;}return true;};
  const bag={},den=gfxI()<1?0.6:1,open=(x,y)=>!isW(x,y)&&!isD(x,y);
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){if(!isW(x,y))continue;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){if(!open(x+dx,y+dy))continue;const ux=dy,uy=dx;
      if(!isW(x+ux,y+uy)||!isW(x-ux,y-uy)||!open(x+dx+ux,y+dy+uy)||!open(x+dx-ux,y+dy-uy))continue;
      const fx=x+0.5+dx*0.5,fz=y+0.5+dy*0.5,r=rr();let n=null,h=0;if(r>0.40*den)continue;if(!free(fx,fz,0.78))continue;
      if(r<0.13*den)n=['niche_skulls','niche_saint','niche_bars'][Math.floor(rr()*3)];else if(r<0.30*den)n='buttress';else if(r<0.35*den){n='chains';h=WALL_H-0.12;}else{n='gargoyle';h=1.46;}
      (bag[n]=bag[n]||[]).push({x:fx+dx*0.004,y:h,z:fz+dy*0.004,rot:Math.atan2(dx,dy),k:1,c:tintAt(x,y)});}}
  for(const [n,l] of Object.entries(bag)){const b=baked(n,1,'raw');if(b)instAt(b.geo,b.mat,l);}
  /* doorway arches: one per run of door tiles */
  const seen=new Set(),arch={},byT=new Map((doors||[]).map(d=>[d.t,d]));
  for(const d of doors||[]){if(seen.has(d.t))continue;const st=doorAlongX(d.t,t=>byT.has(t))?1:N;let a=d.t;while(byT.has(a-st))a-=st;let n=0;while(byT.has(a+st*n)){seen.add(a+st*n);n++;}
    const w=Math.min(3,n),cx=(a%N)+0.5,cz=((a/N)|0)+0.5,o=(n-1)/2;(arch['doorarch'+w]=arch['doorarch'+w]||[]).push({x:cx+(st===1?o:0),z:cz+(st===1?0:o),rot:st===1?0:Math.PI/2,s:[n/w,1,1],c:tintAt((a%N),(a/N)|0)});}
  for(const [n,l] of Object.entries(arch)){const b=baked(n,1,'raw');if(b)instAt(b.geo,b.mat,l);}
}
function wallMatFor(style){const t=levelTex('wall_'+style);if(t)return gfxWallMat(litMat({map:t.map,bumpMap:t.map,normalMap:t.nrm,normalScale:new THREE.Vector2(1.5,1.5),vertexColors:true,roughness:0.86}));
  const wt=wallTex(style);return gfxWallMat(litMat({map:wt,bumpMap:wt,bumpScale:2.2,vertexColors:true,roughness:0.92}));}
function floorMatFor(ftex,pat,wet){const t=levelTex('floor_'+pat);let m;
  if(t){for(const x of [t.map,t.nrm])x.repeat.set(N/2,N/2);m=litMat({map:ftex,bumpMap:t.map,normalMap:t.nrm,normalScale:new THREE.Vector2(1.4,1.4),roughness:wet?0.5:0.82,metalness:0});}
  else{m=litMat({map:ftex,bumpMap:detailTex(pat),bumpScale:2.2,roughness:wet?0.95:0.84,metalness:0});if(!MOBILE&&wet)m.roughnessMap=roughTex(pat);}
  return gfxFloorMat(m);}
function buildWallGeo(list,kind,F,skip){
  const pos=[],nor=[],uv=[],col=[],wear=[],base=new THREE.Color(),c=new THREE.Color(),rnd=mulberry32(9),isWall=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&grid[y*N+x]===1;let wL=0,wR=0;
  /* wear: per-vertex distance-to-convex-edge channels (left / right end of a face), used by the edge-wear shader */
  const quad=(o,U,V,n,uvf,cf)=>{const P4=[[0,0],[1,0],[1,1],[0,1]],vs=P4.map(([a,b])=>[o[0]+U[0]*a+V[0]*b,o[1]+U[1]*a+V[1]*b,o[2]+U[2]*a+V[2]*b]);
    for(const i of [0,1,2,0,2,3]){const p=vs[i];pos.push(p[0],p[1],p[2]);nor.push(n[0],n[1],n[2]);const t=uvf(p,P4[i]);uv.push(t[0],t[1]);const k=cf(p);col.push(c.r*k,c.g*k,c.b*k);wear.push(wL*(1-P4[i][0]),wR*P4[i][0]);}};
  const along=(p,n)=>n[0]!==0?(n[0]>0?-p[2]:p[2]):(n[2]>0?p[0]:-p[0]);
  const sideUV=(n)=>(p)=>[along(p,n)/2,0.252+0.745*Math.min(1,p[1]/WALL_H)];
  const capUV=(p,ab)=>[p[0]/2,0.01+0.23*ab[1]];
  const stripUV=(n)=>(p)=>[along(p,n)/2,0.05+(p[1]>1?p[1]-1.95:p[1])*0.5];
  /* box faces (no bottom); U chosen so U x V points out of the face */
  const box=(x0,y0,z0,x1,y1,z1,uvf,cf,skipN)=>{
    for(const n of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){if(skipN&&skipN[0]===-n[0]&&skipN[2]===-n[2])continue;
      const U=[n[2]*(x1-x0),0,-n[0]*(z1-z0)],ox=n[0]>0?x1:(n[0]<0?x0:(n[2]>0?x0:x1)),oz=n[2]>0?z1:(n[2]<0?z0:(n[0]>0?z1:z0));
      quad([ox,y0,oz],U,[0,y1-y0,0],n,uvf(n),cf);}
    quad([x0,y1,z1],[x1-x0,0,0],[0,0,-(z1-z0)],[0,1,0],(p,ab)=>[p[0]/2,0.02+(((p[2]+0.5)%1+1)%1)*0.2],cf);};
  const ao=p=>p[1]<0.33?0.45+0.47*(p[1]/0.33):0.92+0.12*((p[1]-0.33)/(WALL_H-0.33));
  for(const [x,y] of list){if(skip&&skip.has(y*N+x))continue;
    base.copy(liftCol(F.wall,1.55,0.18));if(kind==='race')base.lerp(heroCols[quadOf(x,y)],0.06);base.multiplyScalar(1.02+rnd()*0.14);
    c.copy(base).multiplyScalar(0.82);quad([x,WALL_H,y+1],[1,0,0],[0,0,-1],[0,1,0],capUV,()=>1);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=N||ny>=N||isWall(nx,ny))continue;
      const n=[dx,0,dy],U=[n[2],0,-n[0]],ox=x+0.5+dx*0.5-U[0]*0.5,oz=y+0.5+dy*0.5-U[2]*0.5;
      wL=isWall(x-U[0],y-U[2])?0:1;wR=isWall(x+U[0],y+U[2])?0:1;
      c.copy(base);quad([ox,0,oz],U,[0,0.33,0],n,sideUV(n),ao);quad([ox,0.33,oz],U,[0,WALL_H-0.33,0],n,sideUV(n),ao);wL=wR=0;
      /* ledge under the cap and a low plinth, slightly wider than the face so corners close */
      const fx=x+0.5+dx*0.5,fz=y+0.5+dy*0.5,o1=0.07,o2=0.045,ux=Math.abs(U[0]),uz=Math.abs(U[2]);
      /* stretch past the tile only at outer corners (and only for x-facing faces) so ledges never overlap in the same plane */
      const conv=(sx,sz)=>dx!==0&&!isWall(x+sx,y+sz)&&!isWall(x+sx+dx,y+sz+dy),eN=conv(-ux,-uz),eP=conv(ux,uz);
      const strip=(o,y0,y1)=>box(Math.min(fx,fx+dx*o)-ux*(0.5+(eN?o:0)),y0,Math.min(fz,fz+dy*o)-uz*(0.5+(eN?o:0)),Math.max(fx,fx+dx*o)+ux*(0.5+(eP?o:0)),y1,Math.max(fz,fz+dy*o)+uz*(0.5+(eP?o:0)),stripUV,()=>1,n);
      c.copy(base).multiplyScalar(0.62);strip(o1,WALL_H-0.1,WALL_H+(dx?0.03:0.024));
      c.copy(base).multiplyScalar(0.42);strip(o2,0,dx?0.105:0.1);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setAttribute('fcWear',new THREE.Float32BufferAttribute(wear,2));g.computeBoundingSphere();return g;
}
let glowTexC=null;
function glowTex(){if(!glowTexC){const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),gr=g.createRadialGradient(16,16,0,16,16,16);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.35,'rgba(255,255,255,.45)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,32,32);glowTexC=new THREE.CanvasTexture(c);glowTexC.colorSpace=THREE.SRGBColorSpace;}return glowTexC;}
let tallT=new Uint8Array(N*N);function onMapResize(){tallT=new Uint8Array(N*N);mapCv.width=mapCv.height=N*4;}let poolMesh=null,motes=null,curLook=LOOK[0],curMood=null;
/* floor shader: the tileable painted stone (bump map slot) also tints the colour, except under rugs (map alpha) */
function detailHook(sh){sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n{vec3 dt=texture2D(bumpMap,vBumpMapUv).rgb*1.65;diffuseColor.rgb*=mix(vec3(1.0),dt,smoothstep(0.5,1.0,diffuseColor.a));diffuseColor.a=1.0;}');}const torchPools=[];
function clearEntityRefs(){for(const h of G.heroes){h.mesh=h.tomb=h.coin=null;}pickMeshes.clear();for(const m of fxMeshes.values())disposeFx(m);fxMeshes.clear();parts=[];sparks.length=0;rings.length=0;flashes.length=0;}
function disposeFx(m){m.traverse(o=>{if(o.geometry&&o.geometry!==GEO.key)o.geometry.dispose();if(o.material&&o.material!==MAT.key&&o.material.dispose)o.material.dispose();});}
/* static level pieces are split per quadrant (quadOf); during the race each view only draws its own quadrant's group */
const qGroups=[];let CHUNK=0,NCH=1;
function chunkOf(x,z){return CHUNK?Math.min(NCH-1,Math.max(0,Math.floor(x/CHUNK)))+Math.min(NCH-1,Math.max(0,Math.floor(z/CHUNK)))*NCH:quadOf(Math.floor(x),Math.floor(z));}
let MERGE_SINK=null;
function instAt(geo,mat,items,tint){if(MERGE_SINK&&(mat===MAT.model||mat===ASSET.propMat)){MERGE_SINK.push({geo,mat,items,tint});return;}const by=new Map();for(const p of items){const k=chunkOf(p.x,p.z);if(!by.has(k))by.set(k,[]);by.get(k).push(p);}for(const [q,l] of by)instAt1(geo,mat,l,tint,qGroups[q]);}
function instAt1(geo,mat,items,tint,grp){const m=new THREE.InstancedMesh(geo,mat,Math.max(1,items.length));
  items.forEach((p,i)=>{dummy.position.set(p.x,p.y||0,p.z);dummy.rotation.set(0,p.rot||0,0);if(p.s)dummy.scale.set(p.s[0],p.s[1],p.s[2]);else dummy.scale.setScalar(p.k||1);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(tint)m.setColorAt(i,p.c||tint);});
  m.count=items.length;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.castShadow=m.receiveShadow=true;grp.add(m);return m;}
function build3D(kind){const _t0=performance.now();
  /* race and arena props are merged per quadrant like the labyrinth's chunks (one draw per quadrant and material instead of one per prop kind) */
  if(kind!=='adv'&&renderer)MERGE_SINK=[];
  try{build3DInner(kind);}finally{if(kind!=='adv'&&MERGE_SINK){const s=MERGE_SINK;MERGE_SINK=null;if(renderer)advFlushMerge(s);}GFX.build3DMs=performance.now()-_t0;}}
function build3DInner(kind){
  if(!renderer)return;GFX.waters=[];
  levelGroup.traverse(o=>{if(o.userData.own){if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();if(o.material.emissiveMap)o.material.emissiveMap.dispose();o.material.dispose();}}if(o.userData.ownMat&&o.material){if(o.material.map)o.material.map.dispose();o.material.dispose();}if(o.userData.ownGeo&&o.geometry)o.geometry.dispose();if(o.isInstancedMesh&&o.dispose)o.dispose();});
  if(levelGroup.userData.wmat){levelGroup.userData.wmat.dispose();levelGroup.userData.wmat=null;}
  for(const k of ['fmats','wmats','ftex'])if(levelGroup.userData[k]){for(const m of levelGroup.userData[k])m.dispose();levelGroup.userData[k]=null;}
  levelGroup.clear();upperMs=[];kitMs=[];qGroups.length=0;CHUNK=kind==='adv'?18:0;NCH=CHUNK?Math.ceil(N/CHUNK):2;for(let q=0;q<NCH*NCH;q++){const g=new THREE.Group();if(CHUNK){const cx=q%NCH,cz=(q/NCH)|0;g.userData.c=[(cx+0.5)*CHUNK,(cz+0.5)*CHUNK];}qGroups.push(g);levelGroup.add(g);}entGroup.clear();clearEntityRefs();torchList.length=0;torchPools.length=0;flameMesh=glowMesh=poolMesh=null;motes=null;tallT.fill(0);
  if(kind==='adv'){build3DAdv();artBuildLevel('adv');return;}
  const arenaF={slab:['#3a3428','#3e382b','#443d2f'],grout:'#1f1b14',wall:'#8a7a5a',torch:'#ffb347',bg:0x0d0a06,deco:'',trim:'#ffd166',carpet:'#6b1d2a',bossCol:'#ffd166'};
  const fi=clamp(G.floor-1,0,FLOORS.length-1),F=kind==='arena'?arenaF:FLOORS[fi],L=kind==='arena'?LOOK_ARENA:LOOK[fi%LOOK.length];curLook=L;
  const M=kind==='arena'?MOOD_ARENA:MOOD[fi%MOOD.length];curMood=M;
  scene.fog.color.set(M.haze);clearCol.set(M.haze).multiplyScalar(0.55);setBackdrop(M);
  hemi.color.set(M.sky);hemi.groundColor.set(M.gnd);hemi.intensity=M.hemiI*HEMI_K*LF;sun.color.set(M.key);sun.intensity=M.keyI*SUN_K*LF;
  RIM.value.set(M.rim).multiplyScalar(M.rimI);setGrade(M);
  const [ftex,etex]=floorTexture(kind,F,L);
  const wet=L.fdeco==='puddle'||L.fdeco==='frost'||L.pat==='checker';
  const fmat=floorMatFor(ftex,L.pat,wet);
  if(etex){fmat.emissiveMap=etex;fmat.emissive=new THREE.Color(0xffffff);fmat.emissiveIntensity=1.4;}
  const fm=new THREE.Mesh(new THREE.PlaneGeometry(N,N),fmat);fm.receiveShadow=true;
  fm.rotation.x=-Math.PI/2;fm.position.set(N/2,0,N/2);fm.userData.own=true;levelGroup.add(fm);
  const list=[];for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(grid[y*N+x]===1&&nearFloor(x,y))list.push([x,y]);
  const isW=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&grid[y*N+x]===1,doorSet=new Set(G.doorTiles.map(d=>d.t)),isD=(x,y)=>x>=0&&y>=0&&x<N&&y<N&&doorSet.has(y*N+x);
  /* lone wall tiles inside rooms become carved pillars */
  const pillars=[],skip=new Set();
  if(assetsReady&&ASSET.prop.column)for(const [x,y] of list)if(!isW(x-1,y)&&!isW(x+1,y)&&!isW(x,y-1)&&!isW(x,y+1)&&x>0&&y>0&&x<N-1&&y<N-1){skip.add(y*N+x);pillars.push({x:x+0.5,z:y+0.5});tallT[y*N+x]=1;}
  const wmat=wallMatFor(L.wall);wmat.userData.keepMap=true;
  for(let q=0;q<4;q++){const wm=new THREE.Mesh(buildWallGeo(list.filter(([x,y])=>quadOf(x,y)===q),kind,F,skip),wmat);wm.userData.ownGeo=true;wm.castShadow=wm.receiveShadow=true;qGroups[q].add(wm);addUpper(list.filter(([x,y])=>quadOf(x,y)===q&&!skip.has(y*N+x)),F,wmat,qGroups[q],G.doorTiles.filter(d=>quadOf(d.t%N,(d.t/N)|0)===q));}
  levelGroup.userData.wmat=wmat;
  const stoneTint=new THREE.Color(F.wall).lerp(new THREE.Color(0xffffff),0.55);
  if(pillars.length){const b=baked(ASSET.prop.pillar?'pillar':'column',1);if(b){b.geo.computeBoundingBox();const bb=b.geo.boundingBox,wx=0.98/Math.max(0.05,bb.max.x-bb.min.x),wz=0.98/Math.max(0.05,bb.max.z-bb.min.z),hy=WALL_H/Math.max(0.05,bb.max.y-bb.min.y);instAt(b.geo,b.mat,pillars.map(p=>({...p,s:[wx,hy,wz]})),stoneTint);if(KIT.on)instAt(b.geo,b.mat,pillars.map(p=>({...p,y:WALL_H-0.02,s:[wx*0.86,hy*1.1,wz*0.86]})),stoneTint.clone().multiplyScalar(0.22));}}
  /* columns in the room corners and on both sides of every doorway */
  const cols=[];
  if(assetsReady&&ASSET.prop.column)for(let vy=1;vy<N;vy++)for(let vx=1;vx<N;vx++){
    const T4=[[vx-1,vy-1],[vx,vy-1],[vx-1,vy],[vx,vy]];let w=0,d=0,wx=0,wz=0,fx=0,fz=0;
    for(const [tx,ty] of T4){if(isW(tx,ty)){w++;wx+=tx+0.5-vx;wz+=ty+0.5-vy;}else{if(isD(tx,ty))d++;fx+=tx+0.5-vx;fz+=ty+0.5-vy;}}
    if(w===3&&d===0)cols.push({x:vx-Math.sign(fx)*0.06,z:vy-Math.sign(fz)*0.06});
    else if(w===1&&d>=1)cols.push({x:vx+Math.sign(wx)*0.22,z:vy+Math.sign(wz)*0.22});
  }
  if(cols.length){const b=baked('column',1);if(b)instAt(b.geo,b.mat,cols.map(p=>({...p,s:[0.78,WALL_H+0.08,0.78]})),stoneTint);}
  const torches=[];
  if(kind==='race'&&G.layout){for(let k=0;k<4;k++)for(const t of G.layout.torches){const [x,y]=rotPt(t.x,t.y,k),[dx,dy]=rotDir(t.dx,t.dy,k);torches.push({x:x*S,z:y*S,dx,dy});}
    /* layout props, swapped per floor for that floor's own set */
    const props={},rp=mulberry32(G.seed%9973+3);
    for(let k=0;k<4;k++)for(const p of G.layout.props){const [x,y]=rotPt(p.x,p.y,k),opts=L.props[p.kind]||[['#'+p.kind]],o=opts[Math.floor(rp()*opts.length)];
      let key=o[0];if(key[0]!=='#'&&!(assetsReady&&ASSET.prop[key]))key='#'+(p.kind==='deco'?F.deco:p.kind);
      (props[key]=props[key]||{size:o[1],list:[]}).list.push({x:x*S,z:y*S,rot:p.rot+k});}
    for(const [key,v] of Object.entries(props)){
      if(key[0]==='#'){const g=hashProp(key.slice(1));if(g)instAt(g[0],g[1],v.list);}
      else{const b=baked(key,v.size);if(b)instAt(b.geo,b.mat,v.list);}}
    /* banners, shields and shelves on the room walls */
    if(assetsReady){const deco={},rw=mulberry32(G.seed%7919+11),boss=new Set(G.heroes.filter(h=>h.boss).map(h=>h.boss.room));
      const tq=torches.map(t=>[t.x,t.z]),free=(x,z)=>tq.every(([a,b])=>(a-x)**2+(b-z)**2>0.8);
      const add=(name,wx,wy,dx,dy)=>{if(!isW(wx,wy)||isW(wx+dx,wy+dy)||isD(wx+dx,wy+dy)||!ASSET.prop[name])return;const x=wx+0.5+dx*0.5,z=wy+0.5+dy*0.5;if(!free(x,z))return;(deco[name]=deco[name]||[]).push({x:x+dx*0.01,z:z+dy*0.01,rot:Math.atan2(dx,dy)});};
      for(let gy=0;gy<6;gy++)for(let gx=0;gx<6;gx++){const x0=gx*CELL,y0=gy*CELL,bn=L.banners[(gx+gy)%L.banners.length],isB=boss.has(gx+gy*6);
        const sides=[[0,(o)=>[x0+o,y0],0,1],[1,(o)=>[x0+o,y0+8],0,-1],[2,(o)=>[x0,y0+o],1,0],[3,(o)=>[x0+8,y0+o],-1,0]];
        for(const [si,at,dx,dy] of sides){const [cx,cy]=at(4);if(bn)add(bn,cx,cy,dx,dy);
          for(const o of [2,6]){const [wx,wy]=at(o);if(isB&&bn)add(bn,wx,wy,dx,dy);else if(L.wallProps.length&&rw()<0.25)add(L.wallProps[Math.floor(rw()*L.wallProps.length)],wx,wy,dx,dy);}}}
      for(const [name,items] of Object.entries(deco)){const b=baked(name,0,true);if(b)instAt(b.geo,b.mat,items);}
      decorateRooms(F,L,isW,isD,free,fi);}
    for(const h of G.heroes)if(h.boss){const r=h.boss.room,x0=(r%6)*CELL+1,y0=((r/6)|0)*CELL+1;for(const [ox,oy] of [[1,1],[6,1],[1,6],[6,6]])if(grid[(y0+oy)*N+x0+ox]!==1)torches.push({x:x0+ox+0.5,z:y0+oy+0.5,dx:0,dy:0,stand:true,brazier:true});}
  } else if(kind==='arena'){for(const [x,y] of [[13,13],[41,13],[41,41],[13,41],[27,13],[27,41],[13,27],[41,27]]){const cx=x+0.5,cz=y+0.5;torches.push({x:cx,z:cz,dx:0,dy:0,stand:true});}}
  if(torches.length){
    const kkS=assetsReady&&baked('torch_mounted',0.42),sconce=kkS?kkS.geo:merge([bx(0.12,0.3,0.12,'#2b2f38',0,-0.12,0),bx(0.2,0.06,0.2,'#3b404c',0,0.04,0)]),stand=merge([bx(0.12,0.9,0.12,'#2b2f38',0,0.45,0),bx(0.36,0.12,0.36,'#3b404c',0,0.92,0)]);
    const smL=[],stL=[];
    flameMesh=flameMake(torches.length,new THREE.Color(F.torch).multiplyScalar(1.7));
    glowMesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.26,2),softGlowMat(0.9,F.torch),torches.length);
    flameMesh.userData.own=true;glowMesh.userData.own=true;
    /* fake light: additive pools on the wall and floor around each torch (two quads per torch, one draw call) */
    poolMesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),torches.length*2);poolMesh.userData.ownGeo=true;poolMesh.userData.ownMat=true;poolMesh.frustumCulled=false;
    let np=0;
    for(const t of torches){t.y=t.stand?1.08:1.22;t.fx=t.x+t.dx*0.12;t.fz=t.z+t.dy*0.12;t.ph=R()*6;
      dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);
      if(t.stand)stL.push({x:t.x,z:t.z});else if(kkS)smL.push({x:t.x+t.dx*0.02,y:0.9,z:t.z+t.dy*0.02,rot:Math.atan2(t.dx,t.dy)});else smL.push({x:t.fx,y:1.12,z:t.fz});
      if(t.stand){dummy.position.set(t.x,0.02,t.z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(4.2,4.2,1);dummy.updateMatrix();torchPools.push({i:np,t,k:1});poolMesh.setMatrixAt(np++,dummy.matrix);}
      else{dummy.position.set(t.x+t.dx*0.02,1.2,t.z+t.dy*0.02);dummy.rotation.set(0,Math.atan2(t.dx,t.dy),0);dummy.scale.set(2.6,2.4,1);dummy.updateMatrix();torchPools.push({i:np,t,k:0.8});poolMesh.setMatrixAt(np++,dummy.matrix);
        dummy.position.set(t.x+t.dx*1.0,0.015,t.z+t.dy*1.0);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(3,3,1);dummy.updateMatrix();torchPools.push({i:np,t,k:0.55});poolMesh.setMatrixAt(np++,dummy.matrix);}
      torchList.push(t);}
    poolMesh.count=np;for(let i=0;i<np;i++)poolMesh.setColorAt(i,tmpC.set(F.torch));poolMesh.instanceMatrix.needsUpdate=true;poolMesh.instanceColor.needsUpdate=true;
    if(smL.length)instAt(sconce,kkS?kkS.mat:MAT.model,smL);if(stL.length){const kb=assetsReady&&baked('brazier',1.15);if(kb)instAt(kb.geo,kb.mat,stL);else instAt(stand,MAT.model,stL);}
    levelGroup.add(flameMesh,glowMesh,poolMesh);
  }
  if(kind!=='arena')kitDress(isW,isD,()=>stoneTint,G.doorTiles);
  buildMotes(L);
  for(let i=0;i<4;i++){const l=bossLights[i];l.color.set(F.bossCol);l.visible=false;}
  if(kind==='race')G.heroes.forEach((h,i)=>{if(h.boss&&i<4){const l=bossLights[i];l.visible=true;l.position.set(h.boss.hx*S,2.3,h.boss.hy*S);}});
  else for(let i=0;i<4;i++){const l=bossLights[i],c=[[16,16],[38,16],[38,38],[16,38]][i];l.visible=true;l.color.set('#ffb347');l.position.set(c[0],2.2,c[1]);}
  for(const d of G.doorTiles)d.a=grid[d.t]===2?1:0;
  artBuildLevel(kind);
}
/* ---------- room themes: props, rugs, candles and water picked by room.theme (or a default per floor) ---------- */
const THEME_DEFAULT=[['armory','crypt','barracks','crypt'],['flooded','flooded','crypt','barracks'],['forge','armory','forge','treasury'],['crypt','shrine','crypt','library'],['crypt','flooded','armory','crypt'],['library','library','shrine','library'],['treasury','shrine','armory','feast']];
const THEMES={
  library:{wall:[['bookcase',1.55,0.3],['bookcase',1.55,0.3],['candle_thin',0.42,0.32]],floor:[['#books',1,0.5],['table_med',0.95,0.7]],rug:true,candles:2},
  armory:{mount:['sword_shield','sword_shield_broken'],wall:[['rack',0.85,0.3],['barrel_deco',0.62,0.32],['box_stacked',0.8,0.4],['statue_knight',1.7,0.42]],floor:[['crates',0.8,0.5]],candles:0},
  crypt:{wall:[['#sarc',1,0.45],['tomb_c',0.72,0.32],['candles',0.32,0.3],['statue_monk',1.7,0.42]],floor:[['#bones',1,0.5],['tomb_a',0.62,0.6]],candles:2,glow:'#b48cff'},
  flooded:{wall:[['tree_dead',1.9,0.42],['#moss',1,0.3],['rubble',0.7,0.4]],floor:[['#puddle',1,0.6]],water:true,candles:0},
  barracks:{wall:[['bed',1.2,0.5],['bed',1.2,0.5],['trunk',0.42,0.3],['stool',0.36,0.35]],floor:[['chair',0.62,0.6]],candles:1},
  treasury:{mount:['sword_shield_gold'],wall:[['coins_large',0.5,0.35],['statue_knight',1.7,0.42],['trunk_large',0.75,0.4],['coins_med',0.42,0.35]],floor:[['coins',0.34,0.6]],rug:true,candles:2},
  feast:{wall:[['table_long',1.6,0.55],['keg',0.5,0.35],['stool',0.36,0.4]],floor:[['plate_food',0.32,0.6]],candles:2},
  shrine:{wall:[['statue_monk',1.7,0.42],['statue_knight',1.7,0.42],['candles',0.32,0.3]],floor:[],rug:true,candles:4,glow:'#ffd27a'},
  forge:{mount:['sword_shield_broken'],wall:[['brazier',0.85,0.4],['#ember',1,0.4],['crates',0.8,0.4]],floor:[['#ember',1,0.6]],candles:0,glow:'#ff7a39'},
  prison:{mount:['keyring'],wall:[['#bones',1,0.4],['stool',0.36,0.35],['barrel',0.42,0.3]],floor:[['#skull',1,0.5]],candles:1},
};
const THEME_ALIAS={vault:'treasury',hall:'feast',kitchen:'feast',dining:'feast',chapel:'shrine',altar:'shrine',temple:'shrine',cells:'prison',dungeon:'prison',jail:'prison',tomb:'crypt',ossuary:'crypt',catacomb:'crypt',sewer:'flooded',cistern:'flooded',smithy:'forge',study:'library',archive:'library',barracks:'barracks',storage:'armory',storeroom:'armory',pit:'prison',sanctum:'shrine',arena:'prison'};
let rugTexC=null;
function rugTex(){if(rugTexC)return rugTexC;rugTexC=paintTex(256,384,(g,w,h)=>{const r=mulberry32(77);
  g.fillStyle='#b8b0a8';g.fillRect(0,0,w,h);brushes(g,r,0,0,w,h,260,{l:[150,200],a:0.25,len:20,wid:5,ang:1.57,angJ:0.3});
  g.strokeStyle='#e8d8b0';g.lineWidth=10;g.strokeRect(16,16,w-32,h-32);g.strokeStyle='rgba(40,30,20,.5)';g.lineWidth=3;g.strokeRect(30,30,w-60,h-60);
  g.fillStyle='rgba(232,216,176,.8)';for(let i=0;i<6;i++){const y=60+i*(h-120)/5;g.beginPath();g.moveTo(w/2,y-18);g.lineTo(w/2+16,y);g.lineTo(w/2,y+18);g.lineTo(w/2-16,y);g.closePath();g.fill();}
  g.strokeStyle='rgba(232,216,176,.5)';g.lineWidth=2;g.beginPath();g.ellipse(w/2,h/2,70,120,0,0,7);g.stroke();
  for(let x=4;x<w;x+=10){g.fillStyle='#d8c8a0';g.fillRect(x,0,3,8);g.fillRect(x,h-8,3,8);}});return rugTexC;}
function roomList(){
  const out=[];if(!G.layout)return out;
  for(let k=0;k<4;k++)G.layout.rooms.forEach((rm,i)=>{const q=G.QS&&G.QS[k]&&G.QS[k].rooms&&G.QS[k].rooms[i];const cx=((rm.c%3)*CELL+4.5)*T,cy=(((rm.c/3)|0)*CELL+4.5)*T,[x,y]=rotPt(cx,cy,k);
    out.push({k,c:rm.c,kind:rm.kind,theme:(q&&q.theme)||rm.theme,gx:Math.floor(x/T/CELL),gy:Math.floor(y/T/CELL)});});
  return out;
}
function decorateRooms(F,L,isW,isD,free,fi){
  const rr=mulberry32(G.seed%6151+5),bag={},rugs=[],waters=[],glows=[];
  const put=(key,size,x,z,rot,k)=>{(bag[key+'|'+size]=bag[key+'|'+size]||[]).push({x,z,rot,k});};
  const boss=new Set(G.heroes.filter(h=>h.boss).map(h=>h.boss.room));
  for(const rm of roomList()){
    if(rm.kind==='spawn'||rm.kind==='boss'||boss.has(rm.gx+rm.gy*6))continue;
    let th=rm.theme?String(rm.theme).toLowerCase():THEME_DEFAULT[fi%7][rm.c%4];th=THEMES[th]?th:(THEME_ALIAS[th]||THEME_DEFAULT[fi%7][rm.c%4]);const D=THEMES[th];
    const x0=rm.gx*CELL+1,y0=rm.gy*CELL+1;
    /* slots along the four walls (inside the room, back to the wall), skipping doorways and torches */
    const slots=[];
    for(const o of [1.5,5.5])for(const [wx,wy,dx,dy] of [[x0+o,y0,0,1],[x0+o,y0+7,0,-1],[x0,y0+o,1,0],[x0+7,y0+o,-1,0]]){
      const fx=dx===0?Math.floor(wx):(dx>0?x0:x0+6),fy=dy===0?Math.floor(wy):(dy>0?y0:y0+6);
      if(isW(fx,fy))continue;const bx=fx-dx,by=fy-dy;if(!isW(bx,by)||isD(bx,by))continue;
      if(!free(fx+0.5,fy+0.5))continue;slots.push({x:fx+0.5,z:fy+0.5,dx,dy});}
    for(let i=slots.length-1;i>0;i--){const j=Math.floor(rr()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]];}
    const nWall=Math.min(slots.length,D.wall.length+(rr()<0.5?1:0));
    for(let i=0;i<nWall;i++){const sl=slots[i],[key,size,off]=D.wall[i%D.wall.length];put(key,size,sl.x-sl.dx*(0.5-off),sl.z-sl.dy*(0.5-off),Math.atan2(sl.dx,sl.dy),1);}
    if(D.mount)for(let i=nWall;i<slots.length&&i<nWall+2;i++){const sl=slots[i],name=D.mount[i%D.mount.length];if(ASSET.prop[name])put('@'+name,0,sl.x-sl.dx*0.49,sl.z-sl.dy*0.49,Math.atan2(sl.dx,sl.dy),1);}
    for(const [key,size,off] of D.floor){const a=rr()*6.28,cx=x0+3.5+Math.cos(a)*2.2,cz=y0+3.5+Math.sin(a)*2.2;if(grid[Math.floor(cz)*N+Math.floor(cx)]!==1)put(key,size,cx,cz,rr()*6.28,1);}
    if(D.rug)rugs.push({x:x0+3.5,z:y0+3.5,rot:(rm.k%2)*Math.PI/2+(rr()<0.5?0:Math.PI)});
    if(D.water)waters.push({x:x0+3.5,z:y0+3.5});
    if(D.glow||D.candles)for(let i=0;i<Math.min(slots.length,D.candles||1);i++){const sl=slots[(i+nWall)%slots.length];glows.push({x:sl.x-sl.dx*0.15,z:sl.z-sl.dy*0.15,c:D.glow||F.torch});}
  }
  for(const [k,items] of Object.entries(bag)){const [key,size]=k.split('|');
    if(key[0]==='@'){const b=baked(key.slice(1),0,true);if(b)instAt(b.geo,b.mat,items);}
    else if(key[0]==='#'){const g=hashProp(key.slice(1));if(g)instAt(g[0],g[1],items);}
    else{const b=baked(key,+size);if(b)instAt(b.geo,b.mat,items);}}
  if(rugs.length){const m=litMat({map:rugTex(),color:new THREE.Color(grimHex(F.carpet,0.5,0.7)).lerp(_white,0.15),roughness:0.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    instAt(new THREE.PlaneGeometry(3.4,4.6).rotateX(-Math.PI/2).translate(0,0.006,0),m,rugs);}
  if(waters.length){const c='#'+new THREE.Color(F.slab[1]).lerp(new THREE.Color('#1d5a60'),0.7).getHexString();for(const w of waters)GFX.waters.push({x:w.x,z:w.z,w:7,h:7,c});}
  if(glows.length){const m=new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
    instAt(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0.02,0),m,glows.map(g=>({...g,k:2.2,c:tmpC.set(g.c).multiplyScalar(0.32).clone()})),new THREE.Color(1,1,1));}
}
/* ---------- pickup models: health potion, coin stack, glowing item orb ---------- */
function buildPickupModels(){
  const flask=new THREE.LatheGeometry([[0,0],[0.09,0.005],[0.13,0.06],[0.135,0.12],[0.11,0.19],[0.045,0.23],[0.04,0.3],[0.055,0.31],[0.05,0.33],[0,0.33]].map(p=>new THREE.Vector2(p[0],p[1])),12);
  GEO.potion=flask;GEO.liquid=new THREE.SphereGeometry(0.115,14,10).translate(0,0.105,0);GEO.cork=new THREE.CylinderGeometry(0.035,0.03,0.05,8).translate(0,0.345,0);
  MAT.glass=new THREE.MeshStandardMaterial({color:0xd8f0ff,roughness:0.05,metalness:0.1,transparent:true,opacity:0.35,depthWrite:false});
  MAT.liquid=new THREE.MeshBasicMaterial({color:new THREE.Color('#ff3b5c').multiplyScalar(1.6),toneMapped:false});
  MAT.cork=litMat({color:0x8a5a2b});
  const coins=[];for(let i=0;i<5;i++)coins.push(new THREE.CylinderGeometry(0.1,0.1,0.028,14).translate((i%2)*0.012,0.014+i*0.03,(i%3)*0.008));
  for(let i=0;i<3;i++)coins.push(new THREE.CylinderGeometry(0.1,0.1,0.028,14).translate(0.17+(i%2)*0.01,0.014+i*0.03,0.05));
  coins.push(new THREE.CylinderGeometry(0.1,0.1,0.028,14).rotateZ(1.2).translate(-0.12,0.09,0.08));
  GEO.coins=mergeGeos(coins);MAT.gold=litMat({color:0xffc94a,emissive:new THREE.Color(0x6a4200),emissiveIntensity:0.6,metalness:0.85,roughness:0.3});
  GEO.itemOrb=new THREE.IcosahedronGeometry(0.13,3);GEO.itemRing=new THREE.TorusGeometry(0.22,0.012,6,40);GEO.halo=new THREE.PlaneGeometry(1,1);
}
function mergeGeos(list){let n=0;for(const g of list)n+=(g.index?g.toNonIndexed():g).attributes.position.count;const pos=new Float32Array(n*3),nor=new Float32Array(n*3);let o=0;
  for(const g0 of list){const g=g0.index?g0.toNonIndexed():g0;pos.set(g.attributes.position.array,o);nor.set(g.attributes.normal.array,o);o+=g.attributes.position.count*3;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));return g;}
function pickupMesh(p){
  const kind=p.kind||(p.gold?'gold':(p.item?'item':'heal')),grp=new THREE.Group();grp.userData.kind=kind;
  const halo=new THREE.Mesh(GEO.halo,new THREE.MeshBasicMaterial({map:glowTex(),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));halo.rotation.x=-Math.PI/2;halo.position.y=0.02;grp.add(halo);grp.userData.halo=halo;
  const body=new THREE.Group();grp.add(body);grp.userData.body=body;
  if(kind==='gold'){const m=new THREE.Mesh(GEO.coins,MAT.gold);m.castShadow=true;body.add(m);halo.material.color.set('#ffb347').multiplyScalar(0.5);halo.scale.setScalar(0.9);}
  else if(kind==='item'){const it=p.item!=null&&typeof ITEM_BY_ID!=='undefined'?ITEM_BY_ID[p.item]:null,rar=it?it.rarity:p.rarity,col=new THREE.Color(p.col||(rar!=null&&typeof RARITY!=='undefined'&&RARITY[rar]?RARITY[rar].c:'#c77dff'));
    const core=new THREE.Mesh(GEO.itemOrb,new THREE.MeshBasicMaterial({color:col.clone().multiplyScalar(2.2),toneMapped:false}));core.position.y=0.42;body.add(core);
    const r1=new THREE.Mesh(GEO.itemRing,new THREE.MeshBasicMaterial({color:col.clone().multiplyScalar(1.6),toneMapped:false}));r1.position.y=0.42;body.add(r1);const r2=r1.clone();r2.rotation.x=Math.PI/2;body.add(r2);grp.userData.rings=[r1,r2];
    const glow=new THREE.Mesh(new THREE.IcosahedronGeometry(0.26,2),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.25,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));glow.position.y=0.42;body.add(glow);
    halo.material.color.copy(col).multiplyScalar(0.7);halo.scale.setScalar(1.4);}
  else if(kind==='weapon'&&artWeaponBody(body,p)){halo.material.color.set(rarCol(p.rarity!=null?p.rarity:(p.w&&p.w.rarity)|0)).multiplyScalar(0.6);halo.scale.setScalar(1.3);}
  else{const f=new THREE.Mesh(GEO.potion,MAT.glass),l=new THREE.Mesh(GEO.liquid,kind==='mana'?MAT.liquidB:MAT.liquid),c=new THREE.Mesh(GEO.cork,MAT.cork);body.add(l,f,c);body.position.y=0.12;body.scale.setScalar(p.heal>25?1.3:1.1);
    halo.material.color.set(kind==='mana'?'#3a86ff':'#ff3b5c').multiplyScalar(0.55);halo.scale.setScalar(1.1);}
  artLoot(grp,p);
  return grp;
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
  const a=motes.geometry.attributes.position.array,b=motes.userData.base,s=motes.userData.seed,n=motes.userData.n,K=motes.userData.kinds;let k=curLook.motes;
  for(let i=0;i<n;i++){const t=now+s[i],j=i*3;let y;if(K)k=K[i];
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
  const add=()=>new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false});
  const mk=(geo,mat,n)=>{const m=new THREE.InstancedMesh(geo,mat,n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);for(let i=0;i<n;i++)m.setColorAt(i,tmpC.set(0xffffff));m.count=0;m.frustumCulled=false;scene.add(m);return m;};
  sparkMesh=mk(new THREE.BoxGeometry(0.018,0.018,0.13),add(),MAXSP);
  const rm=add();rm.side=THREE.DoubleSide;ringFxMesh=mk(new THREE.RingGeometry(0.8,1,28).rotateX(-Math.PI/2),rm,MAXRG);
  flashMesh=mk(new THREE.IcosahedronGeometry(1,2),softGlowMat(),MAXFL);
}
function sparkFx(x,z,y,col,n,sp,o={}){const c=new THREE.Color(col);if(!SET.fx)n=Math.ceil(n/2);
  for(let i=0;i<n&&sparks.length<MAXSP;i++){const a=R()*Math.PI*2,s=sp*(0.5+R()*1.0),up=o.up!=null?o.up:1.5;sparks.push({x:x+(o.jit?(R()-0.5)*o.jit:0),y:y+(o.jit?(R()-0.5)*o.jit*0.5:0),z:z+(o.jit?(R()-0.5)*o.jit:0),vx:Math.cos(a)*s,vy:up*(0.3+R())*sp,vz:Math.sin(a)*s,life:(o.life||0.35)*(0.6+R()*0.6),max:0,c,g:o.g!=null?o.g:6,len:o.len||1});sparks[sparks.length-1].max=sparks[sparks.length-1].life;}}
function ringFx(x,z,y,col,r,dur,r0){if(rings.length<MAXRG)rings.push({x,z,y,c:new THREE.Color(col),r,r0:r0||0.15,t:0,dur});}
function flashFx(x,z,y,col,r,dur){if(flashes.length<MAXFL)flashes.push({x,z,y,c:new THREE.Color(col),r,t:0,dur});}
function stepFx(dt){
  let k=0;for(let i=0;i<sparks.length;i++){const q=sparks[i];q.life-=dt;if(q.life<=0)continue;q.vy-=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;if(q.y<0.03){q.y=0.03;q.vy*=-0.25;q.vx*=0.6;q.vz*=0.6;}sparks[k++]=q;
    const f=q.life/q.max,sp=Math.hypot(q.vx,q.vy,q.vz);_d.set(q.vx,q.vy,q.vz);if(sp>0.01)_d.multiplyScalar(1/sp);else _d.set(0,1,0);_q.setFromUnitVectors(_z,_d);
    dummy.position.set(q.x,q.y,q.z);dummy.quaternion.copy(_q);dummy.scale.set(1,1,Math.max(0.3,Math.min(1.4,sp*0.3))*q.len);dummy.updateMatrix();sparkMesh.setMatrixAt(k-1,dummy.matrix);sparkMesh.setColorAt(k-1,tmpC.copy(q.c).multiplyScalar(0.4+f*1.2));}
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
    const gv=grid[tz*N+tx];if(gv===0)continue;const top=WALL_H+0.12,y=ty+(cy-ty)*f;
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
/* line (charge), cone (shield bash) and fan (archer volley) wind-ups: a faint full-size shape plus a bright part that fills toward the strike */
const TELE_KEY=new WeakMap();
function teleShape(e,blink,fan){
  let key=TELE_KEY.get(e);if(!key||key.kind!==e.teleKind){key={kind:e.teleKind};TELE_KEY.set(e,key);}
  const k=fan?0.6:clamp(1-e.tele/(e.teleDur||0.6),0,1),R2=(e.teleR||(fan?160:90))*S,pul=blink?1:0.75;
  const m=fxMesh(key,()=>{const grp=new THREE.Group(),mk=(g,o)=>{const mat=MAT.fxAdd();mat.color.set(e.mini?(e.tint||'#ff5d8f'):'#ff3b3b');mat.opacity=o;const mm=new THREE.Mesh(g,mat);grp.add(mm);return mm;};
    if(e.teleKind==='line'){const w=Math.max(0.5,(e.teleW||e.r*2)*S);grp.userData.zone=mk(new THREE.PlaneGeometry(1,w).rotateX(-Math.PI/2).translate(0.5,0,0),0.1);grp.userData.fill=mk(new THREE.PlaneGeometry(1,w*0.8).rotateX(-Math.PI/2).translate(0.5,0,0),0.4);
      grp.userData.edge=mk(new THREE.PlaneGeometry(0.12,w).rotateX(-Math.PI/2),0.9);}
    else if(e.teleKind==='cone'){const h=(e.teleArc||1.2)/2;grp.userData.zone=mk(new THREE.CircleGeometry(1,24,-h,2*h).rotateX(-Math.PI/2),0.1);grp.userData.fill=mk(new THREE.CircleGeometry(1,24,-h,2*h).rotateX(-Math.PI/2),0.35);grp.userData.edge=mk(new THREE.RingGeometry(0.95,1,24,1,-h,2*h).rotateX(-Math.PI/2),0.8);}
    else{for(const d of [-0.21,0,0.21]){const l=mk(new THREE.PlaneGeometry(1,0.07).rotateX(-Math.PI/2).translate(0.5,0,0),0.5);l.rotation.y=-d;}}
    return grp;});
  m.position.set(e.x*S,0.045,e.y*S);m.rotation.y=-(e.teleA||0);const U=m.userData;
  if(e.teleKind==='line'){U.zone.scale.x=R2;U.fill.scale.x=Math.max(0.01,R2*k);U.edge.position.x=R2*k;U.fill.material.opacity=(0.25+0.35*k)*pul;U.edge.material.opacity=(0.5+0.4*k)*pul;}
  else if(e.teleKind==='cone'){U.zone.scale.set(R2,1,R2);U.edge.scale.set(R2,1,R2);U.fill.scale.set(Math.max(0.01,R2*k),1,Math.max(0.01,R2*k));U.fill.material.opacity=(0.25+0.35*k)*pul;U.edge.material.opacity=(0.45+0.45*k)*pul;}
  else{m.scale.set(R2,1,1);m.children.forEach(c=>c.material.opacity=0.35*pul);}
}
/* ground hazards (G.zones): faint full circle, a fill that grows to the edge as t/dur runs, a hot flash when it goes off */
function drawZone(z,now){
  const m=fxMesh(z,()=>{const grp=new THREE.Group(),col=z.col||'#ff3b3b',mk=(g,o)=>{const mat=MAT.fxAdd();mat.color.set(col);mat.opacity=o;const mm=new THREE.Mesh(g,mat);mm.rotation.x=-Math.PI/2;grp.add(mm);return mm;};
    const gm=new THREE.MeshBasicMaterial({map:glowTex(),color:new THREE.Color(col).multiplyScalar(0.6),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});const glow=new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.4).rotateX(-Math.PI/2),gm);grp.add(glow);
    grp.userData={zone:mk(new THREE.CircleGeometry(1,40),0.08),edge:mk(new THREE.RingGeometry(0.93,1,48),0.7),fill:mk(new THREE.CircleGeometry(1,40),0.3),glow,fired:false};return grp;});
  const U=m.userData,R0=(z.r||24)*S,k=clamp(z.t/(z.dur||1),0,1),pul=0.8+0.2*Math.sin(now*14+z.x);
  m.position.set(z.x*S,0.05+(z.kind==='rain'?0.003:0),z.y*S);U.zone.scale.set(R0,R0,1);U.edge.scale.set(R0,R0,1);U.glow.scale.set(R0,1,R0);
  if(!z.done){const r=Math.max(0.02,R0*k);U.fill.scale.set(r,r,1);U.fill.material.opacity=(0.18+0.42*k*k)*pul;U.edge.material.opacity=(0.4+0.5*k)*pul;U.zone.material.opacity=0.06+0.1*k;U.glow.material.opacity=0.3+0.5*k;}
  else{if(!U.fired){U.fired=true;U.ft=0;if(z.t>=(z.dur||1)*0.98){flashFx(z.x*S,z.y*S,0.25,z.col||'#ff3b3b',R0*0.6,0.18);sparkFx(z.x*S,z.y*S,0.1,z.col||'#ff3b3b',Math.min(14,4+R0*6),1.6,{life:0.35,up:2,len:0.6});}}
    U.ft+=1/60;const f=Math.max(0,1-U.ft/0.3);U.fill.scale.set(R0,R0,1);U.fill.material.opacity=0.55*f;U.edge.material.opacity=0.8*f;U.zone.material.opacity=0.1*f;U.glow.material.opacity=f;}
}
function sync(dt,now){
  const inArena=G.mapKind==='arena';let sN=0,ringN=0;
  const sh=(x,y,r)=>{if(sN>=MAXS)return;dummy.position.set(x*S,0.015,y*S);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(r,r,1);dummy.updateMatrix();shadowMesh.setMatrixAt(sN++,dummy.matrix);};
  for(const m of fxMeshes.values())m.userData.seen=false;
  const playing=h=>!inArena||!!(G.duel&&(h===G.duel.a||h===G.duel.b));
  /* new melee swings: no range arcs any more, the swing drives the hero's attack clip and a weapon trail */
  for(const s of G.swings){if(s._fx)continue;s._fx=1;
    const heavy=s.heavy!=null?!!s.heavy:s.col==='#ffd166';let best=null,bd=1e9;
    if(s.owner!=null&&G.heroes[s.owner]){best=G.heroes[s.owner];bd=0;}
    else for(const h of G.heroes){if(h.dead)continue;const d=(h.x-s.x)**2+(h.y-s.y)**2;if(d<bd){bd=d;best=h;}}
    if(best&&bd<60*60&&best.actor){const a=best.actor;a.lastSwing={heavy,dur:s.dur};
      a.trail={t:0,dur:s.dur?s.dur*1.15:0.7,col:tmpC.set(heavy?'#ffc864':best.color).lerp(_white,0.2).getHex(),w:heavy?1.6:1.05,delay:0};}
    if(heavy){const hx=(s.x+Math.cos(s.a)*s.reach*0.55)*S,hz=(s.y+Math.sin(s.a)*s.reach*0.55)*S;ringFx(hx,hz,0.05,'#ffb347',s.reach*S*1.1,0.4,0.2);flashFx(hx,hz,0.4,'#ffcf6a',0.3,0.14);sparkFx(hx,hz,0.06,'#b9a48a',12,1.2,{g:3,up:0.8,life:0.5,len:0.6});}}
  G.heroes.forEach((h,i)=>{
    const inPlay=playing(h)&&G.phase!=='menu';
    if(h.mesh&&assetsReady&&!h.actor){entGroup.remove(h.mesh);h.mesh=null;}
    if(!h.mesh){if(assetsReady){h.actor=makeActor(h.cls,null);h.actor.flashC.setRGB(1,0.45,0.4);h.actor.hurtSeen=h.hurtEvt;h.mesh=h.actor.grp;}else h.mesh=new THREE.Mesh(heroGeo(h),MAT.hero[h.id]);{const kt=kitBox('tomb_b',0.62,GEO.tomb);h.tomb=new THREE.Mesh(kt[0],kt[1]);};h.coin=new THREE.Mesh(GEO.coin,MAT.coin[0]);entGroup.add(h.mesh,h.tomb,h.coin);h.lx=h.x;h.ly=h.y;h._face=h.camYaw;}
    h.camYaw=h.human?h.heading:angLerp(h.camYaw,wantYaw(h),1-Math.exp(-6*dt));
    const downPose=G.phase==='adv'&&h.dead&&h.downed&&!!h.actor,vis=inPlay&&(!h.dead||downPose);h.mesh.visible=vis;
    if(h.actor&&h.reviveEvt!==undefined){const a=h.actor;if(a.revSeen!==undefined&&a.revSeen!==h.reviveEvt)reviveFx(h);a.revSeen=h.reviveEvt;}
    if(inPlay&&h.dead&&!h._wasDead){flashFx(h.x*S,h.y*S,0.6,h.color,0.7,0.25);ringFx(h.x*S,h.y*S,0.06,h.color,1.6,0.5);sparkFx(h.x*S,h.y*S,0.6,h.color,26,2.2,{life:0.5});}
    h._wasDead=h.dead;
    if(vis&&(h.dashT>0||h.shadowT>0)&&G.phase!=='menu'){const hc=heroCols[h.id];sparkFx(h.x*S,h.y*S,0.45,hc,3,0.25,{g:-0.5,life:0.32,jit:0.35,up:0.5,len:0.7});if(h.dashT>0&&!h._dashFx){h._dashFx=true;ringFx(h.x*S,h.y*S,0.05,hc,0.8,0.25,0.3);}}
    if(h.dashT<=0)h._dashFx=false;
    const l=heroLights[i];l.visible=vis&&(!!(h.human&&h.local)||!G.heroes.some(o=>o.human&&o.local));
    if(vis){const mv=Math.hypot(h.x-h.lx,h.y-h.ly);if(mv>0.05)h.walk+=dt*13;
      const blink=h.invuln>0&&!h.finished&&h.dashT<=0&&Math.floor(now*16)%2===0,op=h.shadowT>0?0.25:(h.dashT>0?0.6:(blink?0.6:1));
      /* face the way you run; turn to the target while attacking */
      const atkRecent=h.swingT>0||(h.actor&&h.actor.atkClip&&h.actor.lockT>0),want=atkRecent?(h.swingT>0?h.aim:h.camYaw):(mv>0.25?Math.atan2(h.y-h.ly,h.x-h.lx):(h.human?h._face:h.camYaw));
      h._face=angLerp(h._face!=null?h._face:want,want,atkRecent?1:1-Math.exp(-14*dt));
      if(h.actor){const a=h.actor;h.mesh.position.set(h.x*S,0,h.y*S);h.mesh.rotation.set(0,Math.PI/2-h._face,0);a.mat.opacity=op;
        /* getting hit: new event counter if the simulation has it, else the red flash starting */
        let hurt=false;if(h.hurtEvt!==undefined){if(a.hurtSeen!==undefined&&a.hurtSeen!==h.hurtEvt)hurt=true;a.hurtSeen=h.hurtEvt;}else{hurt=h.flash>0&&!a.flashSeen;}a.flashSeen=h.flash>0;
        if(hurt){let src=null,bd=1e9;for(const e of G.enemies){if(e.dead||(e.q!==h.q&&G.phase!=='adv'))continue;const d=(e.x-h.x)**2+(e.y-h.y)**2;if(d<bd){bd=d;src=e;}}
          if(inArena&&G.duel){src=h===G.duel.a?G.duel.b:G.duel.a;}
          const sx=src?src.x*S:h.x*S+Math.cos(h._face),sz=src?src.y*S:h.y*S+Math.sin(h._face);hitReact(a,sx,sz,1,(a.atkClip&&a.lockT>0)?null:(R()<0.5?'Hit_A':'Hit_B'));
          sparkFx(h.x*S,h.y*S,0.55,'#ff5d6d',10,2,{life:0.3,len:0.8});flashFx(h.x*S,h.y*S,0.55,'#ff6070',0.32,0.12);}
        if(h.lvlEvt!==undefined){if(a.lvlSeen!==undefined&&a.lvlSeen!==h.lvlEvt){ringFx(h.x*S,h.y*S,0.05,'#ffd166',1.4,0.6,0.2);ringFx(h.x*S,h.y*S,0.9,'#fff2c0',0.9,0.45,0.1);sparkFx(h.x*S,h.y*S,0.2,'#ffd166',24,0.8,{g:-3,up:2.6,life:0.9,jit:0.5,len:0.6});flashFx(h.x*S,h.y*S,0.6,'#ffe9a8',0.5,0.3);}a.lvlSeen=h.lvlEvt;}
        if(h.potEvt!==undefined){if(a.potSeen!==undefined&&a.potSeen!==h.potEvt){sparkFx(h.x*S,h.y*S,0.3,'#ff5d7a',16,0.6,{g:-2.5,up:2,life:0.8,jit:0.45,len:0.5});ringFx(h.x*S,h.y*S,0.05,'#ff5d7a',1.0,0.5,0.2);}a.potSeen=h.potEvt;}
        const hx=artHero(h,a,now,dt);
        if(downPose){if(a.cur!=='Death_A')play(a,'Death_A',{once:true,clamp:true,fade:0.08,speed:1.2});}else{if(a.cur==='Death_A')play(a,'Idle',{fade:0.15});heroAnim(h,a,dt,mv>0.05);}stepActor(a,dt,true);applyFlash(a,0,hx);if(a.trail||(a.samples&&a.samples.length))stepTrail(a,dt);
        if(ringN<8){dummy.position.set(h.x*S,0.025,h.y*S);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(0.42,0.42,1);dummy.updateMatrix();teamRing.setMatrixAt(ringN,dummy.matrix);teamRing.setColorAt(ringN,heroCols[h.id]);ringN++;}}
      else{h.mesh.position.set(h.x*S,mv>0.05?Math.abs(Math.sin(h.walk))*0.07:0,h.y*S);h.mesh.rotation.set(0,Math.PI/2-h._face,0);MAT.hero[h.id].opacity=op;}
      l.color.set(HERO_COLORS[h.id]).lerp(tmpC.set(0xffc890),0.85);l.position.set(h.x*S+Math.cos(h.camYaw)*0.5,2.3,h.y*S+Math.sin(h.camYaw)*0.5);l.intensity=(1.6+Math.sin(now*9+i)*0.05)*LF;l.distance=7;sh(h.x,h.y,0.4);}
    h.lx=h.x;h.ly=h.y;
    h.tomb.visible=inPlay&&h.dead&&!downPose;if(h.dead)h.tomb.position.set(h.x*S,0,h.y*S);
    const coin=!inArena&&h.finished&&h.place>=0;h.coin.visible=coin;
    if(coin){h.coin.material=MAT.coin[h.place];h.coin.position.set(h.x*S,1.65+Math.sin(now*3)*0.06,h.y*S);h.coin.rotation.y=now*3;}
  });
  for(let i=G.heroes.length;i<4;i++)heroLights[i].visible=false;
  teamRing.count=ringN;teamRing.instanceMatrix.needsUpdate=true;if(teamRing.instanceColor)teamRing.instanceColor.needsUpdate=true;
  const camPos=camUse,near=(x,z,r)=>{for(const p of camPos)if((p.x-x)**2+(p.z-z)**2<r*r)return true;return !!(G.intro&&G.intro.kind==='floor');};
  const fl=clamp(G.floor-1,0,FLOORS.length-1);let trails=0;
  for(const e of G.enemies){
    if(!e.mesh){if(e.dead)continue;if(G.mapKind==='adv'&&!near(e.x*S,e.y*S,26))continue;e.s0=e.minionOf?0.75:1;e.yaw=R()*Math.PI*2;
      if(assetsReady){const tint=e.tint!=null?(typeof e.tint==='number'?'#'+e.tint.toString(16).padStart(6,'0'):e.tint):(e.type==='boss'&&fl>2?FLOORS[fl].bossCol:null);
        e.actor=makeActor(enemyDef(e,fl),tint);e.mesh=e.actor.grp;e.mesh.scale.setScalar(e.s0);e.actor.hurtSeen=e.hurtEvt;
        const rimC=e.actor.mat.userData.rim.value;rimC.copy(RIM.value);if(e.mini)rimC.set(tint||'#ff5d8f').multiplyScalar(0.7);else if(e.type==='boss')rimC.multiplyScalar(1.15);}
      else e.mesh=new THREE.Mesh(e.type==='boss'?GEO.boss[Math.min(fl,2)]:(GEO[e.type]||GEO.grunt),MAT.model);
      e.lx=e.x;e.ly=e.y;entGroup.add(e.mesh);}
    const a=e.actor,big=e.type==='boss'||e.mini,hgt=(a?0.72*(e.scale||1):0.7)*(e.type==='boss'&&!e.scale?2.4:1);
    if(e.dead){
      if(a){if(!a.dying){a.dying=1.3;burst(e.x,e.y,e.col,big?40:8,big?2.4:1);deathFx(e);play(a,a.rig==='skel'?'Death_C_Skeletons':'Death_A',{once:true,clamp:true,fade:0.05,speed:1.4});a.trail=null;}
        if(a.dying>0){a.dying-=dt;const vis=a.dying>0;e.mesh.visible=vis;if(vis){a.mat.opacity=Math.min(1,a.dying*2.5);stepActor(a,dt,true);applyFlash(a,0);if(a.samples&&a.samples.length)stepTrail(a,dt);}else if(a.trailM)a.trailM.visible=false;}}
      else if(e.mesh.visible){e.mesh.visible=false;burst(e.x,e.y,e.col,big?50:12,big?2.6:1.2);deathFx(e);}
      continue;}
    const h=G.heroes[e.q]||e.tgtH||G.heroes[0];
    if(e.active||h.cine)e.yaw=angLerp(e.yaw,e.face!=null&&!h.cine?e.face:Math.atan2(h.y-e.y,h.x-e.x),1-Math.exp(-(e.face!=null?14:8)*dt));
    const moving=Math.hypot(e.x-e.lx,e.y-e.ly)>0.03;e.lx=e.x;e.ly=e.y;
    const blink=Math.floor(now*14)%2===0,tele=(e.tele>0||(e.warn&&e.active));
    /* taking damage: event counter when present, else the hit flash starting */
    let hurt=false;if(a){if(e.hurtEvt!==undefined){if(a.hurtSeen!==undefined&&a.hurtSeen!==e.hurtEvt)hurt=true;a.hurtSeen=e.hurtEvt;}else{hurt=e.hitFlash>0&&!a.hitSeen;}a.hitSeen=e.hitFlash>0;}
    if(a){/* monsters are drawn out to just inside the fog (Low: a little closer) */const lowT=gfxI()===0,vis=near(e.x*S,e.y*S,G.mapKind==="arena"?30:(G.mapKind==='adv'?(lowT?18:25):(lowT?16:22)));e.mesh.visible=vis;
      if(vis&&a.acc.length){let md=1e9;for(const q of camPos){const dd=(q.x-e.x*S)**2+(q.z-e.y*S)**2;if(dd<md)md=dd;}const far=md>(e.type==='boss'||e.mini?400:(lowT?42:160));if(a.accFar!==far){a.accFar=far;for(const m of a.acc)m.visible=!far;}}if(vis&&SHADOWS){let cs=false;for(const q of camPos)if((q.x-e.x*S)**2+(q.z-e.y*S)**2<110)cs=true;setCast(a,cs);}e.mesh.position.set(e.x*S,(e.air>0?e.air:0)*(0.9+0.25*(e.scale||1)),e.y*S);
      if(e.spin>0){a.spinY=(a.spinY||0)+dt*16;}else a.spinY=0;e.mesh.rotation.y=Math.PI/2-e.yaw+a.spinY;
      if(e.blockEvt!==undefined){if(a.blockSeen!==undefined&&a.blockSeen!==e.blockEvt){const fx2=e.x*S+Math.cos(e.yaw)*0.35*(e.scale||1),fz2=e.y*S+Math.sin(e.yaw)*0.35*(e.scale||1);sparkFx(fx2,fz2,0.5*(e.scale||1),'#cfe6ff',12,2.4,{life:0.25,len:0.8});flashFx(fx2,fz2,0.5*(e.scale||1),'#bfe0ff',0.3,0.12);hurt=false;a.hitT=0;a.hitS=0.25;}a.blockSeen=e.blockEvt;}
      if(e.daze>0&&R()<dt*8)sparkFx(e.x*S,e.y*S,0.72*(e.scale||1)+0.15,'#ffe08a',1,0.4,{g:-0.5,up:0.4,life:0.4,len:0.4});
      if(e.fuse>0&&R()<dt*30)sparkFx(e.x*S,e.y*S,0.55*(e.scale||1),'#ffb347',1,1.2,{life:0.25,len:0.5});
      if(hurt){const ex=e.x*S,ez=e.y*S,hy=Math.max(0.35,hgt*0.55);
        hitReact(a,h.x*S,h.y*S,e.type==='boss'?0.35:(e.mini?0.6:1),e.type==='boss'?null:(e.mini?(R()<0.35?'Hit_B':null):(R()<0.5?'Hit_A':'Hit_B')));
        const dx=h.x*S-ex,dz=h.y*S-ez,dl=Math.hypot(dx,dz)||1,px=ex+dx/dl*0.25*(e.scale||1),pz=ez+dz/dl*0.25*(e.scale||1);
        sparkFx(px,pz,hy,'#fff1c8',big?14:9,2.6,{life:0.22,len:0.9,up:0.8});sparkFx(px,pz,hy,h.color,5,1.6,{life:0.3,len:0.6});flashFx(px,pz,hy,'#fff4d8',big?0.4:0.26,0.1);}
      if(vis){enemyAnim(e,a,dt,moving);stepActor(a,dt,true);const ex=artEnemy(e,a,now,dt);
        a.flashMax=e.type==='boss'?0.5:(e.mini?0.8:1.6);applyFlash(a,0,tele?{c:tmpC.set(0xff3b3b),i:blink?0.55:0.2}:ex?ex:(e.mini?{c:tmpC.set(e.tint||'#ff5d8f'),i:0.12+0.06*Math.sin(now*4)}:null));
        if((a.trail||(a.samples&&a.samples.length))&&trails<12){stepTrail(a,dt);trails++;}else if(a.trailM)a.trailM.visible=false;}}
    else{let y=0,sx=e.s0,sy=e.s0;const flash=e.hitFlash>0||(tele&&blink);
      if(e.type==='grunt'&&e.active){const q=Math.sin(now*14+e.hx);sy=e.s0*(1+q*0.12);sx=e.s0*(1-q*0.06);}
      if(e.type==='shooter')y=Math.sin(now*3+e.hx)*0.08;
      if(e.type==='boss'){const q=Math.sin(now*(e.hp<e.maxHp*0.5?10:4));sy=1+q*0.04;sx=1-q*0.02;if(h.cine)sy*=1+Math.sin(now*20)*0.03;}
      e.mesh.position.set(e.x*S,y,e.y*S);e.mesh.scale.set(sx,sy,sx);e.mesh.rotation.y=Math.PI/2-e.yaw;
      e.mesh.material=flash?MAT.flash:MAT.model;}
    /* mini-boss aura: a slow pulsing ground glow and ring in its tint */
    if(e.mini&&e.mesh.visible){const col=e.tint||'#ff5d8f',R0=0.55*(e.scale||1.6);
      const m=fxMesh(e,()=>{const grp=new THREE.Group(),gm=new THREE.MeshBasicMaterial({map:glowTex(),color:new THREE.Color(col).multiplyScalar(0.7),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false});
        const disc=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),gm);grp.add(disc);const rm=MAT.fxAdd();rm.color.set(col);const ring=new THREE.Mesh(new THREE.RingGeometry(0.9,1,48).rotateX(-Math.PI/2),rm);grp.add(ring);
        const pm=MAT.fxAdd();pm.color.set(col).multiplyScalar(0.35);const pil=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,24,1,true).translate(0,0.5,0),pm);grp.add(pil);grp.userData={disc,ring,pil};return grp;});
      const U=m.userData,p=0.5+0.5*Math.sin(now*3.2);m.position.set(e.x*S,0.03,e.y*S);U.disc.scale.set(R0*4.5,1,R0*4.5);U.ring.scale.set(R0*(1.5+p*0.25),1,R0*(1.5+p*0.25));U.ring.material.opacity=0.35+0.3*p;
      U.pil.scale.set(R0*1.1,hgt*1.1,R0*1.1);U.pil.material.opacity=0.04+0.04*p;}
    if(e.tele>0&&(e.teleKind==='ring'||e.teleKind==='cross'))artTele(e,blink);
    else if(e.teleObj&&e.tele>0){const k=1-e.tele/(e.teleDur||0.6),aimed=e.type==='boss'&&e.nextPat===1,boss=e.type==='boss';
      /* telegraph: faint full-size danger zone + a bright fill that grows until the attack lands */
      const m=fxMesh(e.teleObj,()=>{const col=boss&&e.nextPat===2?'#c77dff':'#ff3b3b',grp=new THREE.Group(),mk=(g,o)=>{const mat=MAT.fxAdd();mat.color.set(col);mat.opacity=o;const mm=new THREE.Mesh(g,mat);mm.rotation.x=-Math.PI/2;grp.add(mm);return mm;};
        if(aimed){const a0=-e.teleA-0.4;grp.userData.zone=mk(new THREE.RingGeometry(0.6,5.5,24,1,a0,0.8),0.12);grp.userData.fill=mk(new THREE.CircleGeometry(1,24,a0,0.8),0.3);
          grp.userData.edge=mk(new THREE.RingGeometry(5.3,5.5,24,1,a0,0.8),0.8);}
        else{const R2=e.teleR?e.teleR*S:e.r*S+(boss?3.2:2.2);grp.userData.zone=mk(new THREE.CircleGeometry(R2,48),0.1);grp.userData.edge=mk(new THREE.RingGeometry(R2-0.08,R2,64),0.8);grp.userData.fill=mk(new THREE.RingGeometry(0.88,1,48),0.7);grp.userData.R=R2;}
        return grp;});
      m.position.set((e.teleX!=null&&e.teleKind==='circle'?e.teleX:e.x)*S,0.04,(e.teleY!=null&&e.teleKind==='circle'?e.teleY:e.y)*S);const U=m.userData,pul=blink?1:0.7;
      if(aimed){const r=0.6+k*4.9;U.fill.scale.set(r,r,1);U.fill.material.opacity=(0.18+0.3*k)*pul;U.edge.material.opacity=(0.4+0.5*k)*pul;U.zone.material.opacity=0.1+0.08*k;}
      else{const r0=e.teleX!=null&&e.teleKind==='circle'?0.1:e.r*S,r=r0+k*(U.R-r0);U.fill.scale.set(r,r,1);U.fill.material.opacity=(0.35+0.5*k)*pul;U.edge.material.opacity=(0.35+0.55*k)*pul;U.zone.material.opacity=0.06+0.14*k;}}
    if(!e.teleObj&&e.tele>0&&(e.teleKind==='line'||e.teleKind==='cone'))teleShape(e,blink);
    if(e.warn&&e.teleKind==='fan')teleShape(e,blink,true);
    sh(e.x,e.y,e.type==='boss'?0.9*(e.scale?e.scale/2.4:1):(e.scale?0.36*e.scale:(e.type==='elite'?0.5:0.34)));
  }
  /* necromancer skeletons */
  if(assetsReady){const live=new Set();
    for(const m of G.minions){live.add(m.id);let a=MIN_ACT.get(m.id);
      if(!a){a=makeActor('minion','#7bd389');MIN_ACT.set(m.id,a);entGroup.add(a.grp);play(a,'Spawn_Ground_Skeletons',{once:true,speed:2,hold:0.6,fade:0});
        ringFx(m.x*S,m.y*S,0.05,'#7bd389',1.1,0.55,0.2);ringFx(m.x*S,m.y*S,0.05,'#2fbf71',0.6,0.4,0.1);flashFx(m.x*S,m.y*S,0.15,'#7bd389',0.45,0.3);sparkFx(m.x*S,m.y*S,0.1,'#9effc0',18,0.5,{g:-2.5,up:2.2,life:0.7,jit:0.5});}
      const mv=Math.hypot(m.x-m.lx,m.y-m.ly)>0.05;m.lx=m.x;m.ly=m.y;
      a.grp.position.set(m.x*S,0,m.y*S);a.grp.rotation.y=Math.PI/2-m.yaw;a.mat.opacity=Math.min(1,m.t*1.5);
      if(m.swing>0.2&&a.cur!=='1H_Melee_Attack_Chop'){play(a,'1H_Melee_Attack_Chop',{once:true,restart:true,speed:1.8,hold:0.7,atk:true});a.trail={t:0,dur:0.5,col:0x9effc0,w:0.8};}
      else if(a.lockT<=0)play(a,mv?'Running_C':'Idle_Combat');
      stepActor(a,dt,true);applyFlash(a,0,{c:tmpC.set('#2fbf71'),i:0.3});if(a.trail||(a.samples&&a.samples.length))stepTrail(a,dt);sh(m.x,m.y,0.25);}
    for(const [id,a] of MIN_ACT)if(!live.has(id)){entGroup.remove(a.grp);if(a.trailM)entGroup.remove(a.trailM);MIN_ACT.delete(id);}}
  for(const c of G.chests){
    if(!c.mesh){if(assetsReady&&ASSET.prop.chest){c.mesh=ASSET.prop[c.tier?'chest_gold':'chest'].clone(true);c.mesh.traverse(n=>{if(n.isMesh){n.material=ASSET.propMat||(ASSET.propMat=lambertFrom(n.material));n.castShadow=true;}});const b=new THREE.Box3().setFromObject(c.mesh),k=0.62/Math.max(0.01,b.max.x-b.min.x,b.max.z-b.min.z);c.mesh.scale.setScalar(k);c.lid=c.mesh.getObjectByName(c.tier?'chest_gold_lid':'chest_lid');}
      else c.mesh=new THREE.Mesh(GEO.chestC[c.tier],MAT.model);c.mesh.position.set(c.x*S,0,c.y*S);const o=G.heroes[c.q];c.mesh.rotation.y=c.rot!=null?c.rot:Math.PI/2-Math.atan2(o.sy-c.y,o.sx-c.x);{const kl=kitBox('lock',0.34,GEO.lock);c.lockM=new THREE.Mesh(kl[0],kl[1]);}entGroup.add(c.mesh,c.lockM);c.shown=false;}
    if(c.lid&&c.shown)c.lid.rotation.x=Math.max(c.lid.rotation.x-dt*6,-1.9);
    if(c.opened&&!c.shown){c.shown=true;if(!c.lid)c.mesh.geometry=GEO.chestO[c.tier];burst(c.x,c.y,c.tier?'#4ea8ff':'#ffd166',20,1.4,0.4);ringFx(c.x*S,c.y*S,0.05,c.tier?'#4ea8ff':'#ffd166',1.3,0.5);flashFx(c.x*S,c.y*S,0.45,c.tier?'#9fd0ff':'#ffe9a8',0.5,0.25);}
    const locked=!c.opened&&!roomClear(c);c.lockM.visible=locked;
    if(locked){c.lockM.position.set(c.x*S,0.85+Math.sin(now*3)*0.05,c.y*S);c.lockM.rotation.y=now*1.5;}
  }
  const seen=new Set();
  for(const p of G.pickups){seen.add(p);let m=pickMeshes.get(p);
    if(!m){if(p.big){m=new THREE.Group();const kf=kitBox('fountain',1.15,GEO.fountain),f=new THREE.Mesh(kf[0],kf[1]);f.castShadow=true;m.add(f);const w=new THREE.Mesh(GEO.water,MAT.water);w.position.y=0.3;m.add(w);m.userData.w=w;}else m=pickupMesh(p);
      m.position.set(p.x*S,0,p.y*S);m.userData.ph=R()*6;entGroup.add(m);pickMeshes.set(p,m);}
    if(!p.big){const U=m.userData,t=now+U.ph;U.body.position.y=(U.kind==='item'?0:0.12)+0.06+Math.sin(t*3)*0.05;U.body.rotation.y=t*(U.kind==='gold'?1.6:(U.kind==='weapon'?0.7:1.1));artLootStep(m,p,now);
      U.halo.material.opacity=0.55+0.3*Math.sin(t*4);if(U.rings){U.rings[0].rotation.y=t*2;U.rings[1].rotation.z=t*1.5;}
      if(U.kind==='gold'&&R()<dt*3)sparkFx(p.x*S+(R()-0.5)*0.3,p.y*S+(R()-0.5)*0.3,0.3,'#ffe08a',1,0.3,{g:-0.6,up:1,life:0.5,len:0.4});
      if(U.kind==='item'&&R()<dt*6)sparkFx(p.x*S,p.y*S,0.42,U.body.children[0].material.color,1,0.6,{g:-1,up:1.2,life:0.6,len:0.5});}
  }
  for(const [p,m] of pickMeshes)if(!seen.has(p)){if(p.big)m.userData.w.visible=false;else{entGroup.remove(m);m.traverse(o=>{if(o.material&&!o.material.userData.shared&&o.material!==MAT.glass&&o.material!==MAT.liquid&&o.material!==MAT.liquidB&&o.material!==MAT.cork&&o.material!==MAT.gold)o.material.dispose();});pickMeshes.delete(p);}}
  for(const r of G.runes){
    if(!r.mesh){r.mesh=new THREE.Group();const ring=new THREE.Mesh(GEO.ring,MAT.rune);ring.position.y=0.05;const k=new THREE.Mesh(GEO.key,MAT.key);r.mesh.add(ring,k);r.mesh.userData.k=k;r.mesh.position.set(r.x*S,0,r.y*S);entGroup.add(r.mesh);}
    r.mesh.visible=!r.used;const k=r.mesh.userData.k;k.rotation.y=now*2;k.position.y=0.6+Math.sin(now*3)*0.08;const s=1+r.hold;r.mesh.scale.set(s,1,s);
  }
  for(const f of G.fx)burst(f.x,f.y,f.c,f.n,f.sp,0.55);G.fx.length=0;
  for(const b of G.booms){const m=fxMesh(b,()=>{const mat=MAT.fxAdd();mat.color.set(b.col);const mm=new THREE.Mesh(new THREE.RingGeometry(0.75,1,32),mat);mm.rotation.x=-Math.PI/2;mm.position.set(b.x*S,0.3,b.y*S);return mm;});const k=b.t/0.35,r=b.r*S*(0.35+0.65*k);m.scale.set(r,r,1);m.material.opacity=0.8*(1-k);}
  if(G.zones)for(const z of G.zones){if((z.shape&&z.shape!=='circle')||z.linger>0||z.kind==='beam')artZone(z,now);else drawZone(z,now);}
  for(const kf of G.keyFx){const m=fxMesh(kf,()=>new THREE.Mesh(GEO.key,MAT.key));const h=G.heroes[kf.h],t=kf.t;const ex=h.x*S,ez=h.y*S,sx0=kf.x*S,sz0=kf.y*S;const k=ease(clamp((t-0.35)/0.6,0,1));m.position.set(sx0+(ex-sx0)*k,0.5+Math.min(t,0.35)*3-k*0.6,sz0+(ez-sz0)*k);m.rotation.y=now*6;}
  const cnt={arrow:0,dagger:0,orb:0,enemy:0,bolt:0,fireball:0,bonespear:0,eorb:0,shard:0};let gN=0;const boltC=new THREE.Color('#7bd389');
  for(const p of G.projs){
    const kind=p.kind==='melee'?'orb':(PM[p.kind]?p.kind:'enemy'),M=PM[kind],n=cnt[kind];if(n>=MAXB)continue;
    dummy.position.set(p.x*S,p.team==='h'?0.55:0.5,p.y*S);dummy.scale.set(1,1,1);
    if(kind==='arrow'||kind==='bolt'||kind==='bonespear'||kind==='shard')dummy.rotation.set(0,-Math.atan2(p.vy,p.vx),0);
    else if(kind==='fireball'||kind==='eorb'){dummy.rotation.set(now*3,now*2,0);dummy.scale.setScalar(Math.max(0.6,(p.r||7)/7));}
    else if(kind==='dagger')dummy.rotation.set(0,-Math.atan2(p.vy,p.vx)+now*25,0);
    else if(kind==='orb'){dummy.rotation.set(now*5,now*4,0);const s=(p.s&&p.multishot>1)?0.9:1.1;dummy.scale.set(s,s,s);}
    else{dummy.rotation.set(now*9+n,now*7,0);dummy.scale.setScalar(1.2);}
    dummy.updateMatrix();M.setMatrixAt(n,dummy.matrix);
    const col=p.team==='h'?heroCols[p.owner]||heroCols[0]:enemyCol;
    if(kind==='orb'){M.setColorAt(n,tmpC.copy(col).multiplyScalar(1.8));if(gN<MAXB){PM.glow.setMatrixAt(gN,dummy.matrix);PM.glow.setColorAt(gN++,col);}}
    else if(kind==='enemy'){M.setColorAt(n,tmpC.copy(col).multiplyScalar(2));if(gN<MAXB){dummy.scale.setScalar(0.9);dummy.updateMatrix();PM.glow.setMatrixAt(gN,dummy.matrix);PM.glow.setColorAt(gN++,col);}if(R()<0.3)sparkFx(p.x*S,p.y*S,0.5,col,1,0.12,{g:-0.4,life:0.3,up:0.3,len:0.5});}
    if(kind==='fireball'||kind==='eorb'){const fc=tmpC.set(kind==='fireball'?'#ff7a2a':'#b45cff');M.setColorAt(n,fc.clone().multiplyScalar(2.2));if(gN<MAXB){dummy.scale.multiplyScalar(kind==='fireball'?1.5:1.6);dummy.updateMatrix();PM.glow.setMatrixAt(gN,dummy.matrix);PM.glow.setColorAt(gN++,fc);}if(R()<0.7)sparkFx(p.x*S,p.y*S,0.5,kind==='fireball'?'#ffb060':'#d08aff',1,0.3,{g:-1,life:0.4,up:0.5,len:0.5});}
    else if(kind==='bonespear'||kind==='shard'){M.setColorAt(n,tmpC.set(kind==='shard'?'#cfefff':'#ffffff'));if(kind==='bonespear'&&R()<0.5)sparkFx(p.x*S,p.y*S,0.55,'#9effc0',1,0.15,{g:-0.5,life:0.35,up:0.3,len:0.5});}
    if(kind==='bolt'){if(gN<MAXB){dummy.scale.setScalar(0.75);dummy.updateMatrix();PM.glow.setMatrixAt(gN,dummy.matrix);PM.glow.setColorAt(gN++,boltC);}if(R()<0.6)sparkFx(p.x*S,p.y*S,0.55,boltC,1,0.15,{g:-0.6,life:0.35,up:0.4,len:0.6});}
    else if(kind==='arrow'||kind==='dagger')M.setColorAt(n,tmpC.copy(col).lerp(_white,0.6));
    cnt[kind]++;
  }
  for(const k of ['arrow','dagger','orb','enemy','bolt','fireball','bonespear','eorb','shard']){const M=PM[k];if(!M)continue;M.count=cnt[k];M.instanceMatrix.needsUpdate=true;M.instanceColor.needsUpdate=true;}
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
  if(flameMesh){torchList.forEach((t,i)=>{const f=0.85+Math.sin(now*11+t.ph)*0.12+Math.sin(now*23+t.ph*2)*0.06;dummy.rotation.set(Math.sin(now*7+t.ph)*0.12,now*2+t.ph,Math.cos(now*6+t.ph)*0.12);
    dummy.position.set(t.stand?t.x:t.fx,t.y+f*0.05,t.stand?t.z:t.fz);dummy.scale.setScalar((0.93+0.07*Math.sin(now*9+t.ph))*(t.brazier?1.7:t.stand?1.25:1)*(t.sc||1));dummy.updateMatrix();flameMesh.setMatrixAt(i,dummy.matrix);dummy.scale.set(f*1.1,f*1.1,f*1.1);dummy.updateMatrix();glowMesh.setMatrixAt(i,dummy.matrix);});
    flameMesh.instanceMatrix.needsUpdate=true;glowMesh.instanceMatrix.needsUpdate=true;}
  if(poolMesh){const fc=glowMesh.material.uniforms.color.value;for(const p of torchPools){const t=p.t,f=0.78+Math.sin(now*11+t.ph)*0.1+Math.sin(now*23+t.ph*2)*0.06+Math.sin(now*3.1+t.ph)*0.06;poolMesh.setColorAt(p.i,tmpC.copy(t.col||fc).multiplyScalar(f*p.k*0.55));}poolMesh.instanceColor.needsUpdate=true;}
  if(G.phase==='adv'&&G.adv)advSyncExtra(dt,now);
  artSync(dt,now);artStepCracks(dt);
  for(const [k2,m] of fxMeshes)if(!m.userData.seen){entGroup.remove(m);disposeFx(m);fxMeshes.delete(k2);}
  stepMotes(now);stepFx(dt);
  for(const l of bossLights)if(l.visible)l.intensity=(0.85+Math.sin(now*7+l.position.x)*0.1)*LF;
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
/* over-the-shoulder camera: low and close behind the hero, offset to the right shoulder, looking ahead into the room */
const OTS={d:2.85,h:1.5,side:0.6,look:7,lookH:0.55};
function chasePose(h,dt){
  let st=vstate.get(h.id);if(!st){st={yaw:h.camYaw,pt:h.pitch||0};vstate.set(h.id,st);}
  st.yaw=angLerp(st.yaw,h.camYaw,Math.abs(angDiff(st.yaw,h.camYaw))>1.5?1:1-Math.exp(-22*dt));st.pt+=((h.pitch||0)-st.pt)*(1-Math.exp(-18*dt));
  st.ar=(st.ar||0)+((artArenaNear(h)?1:0)-(st.ar||0))*(1-Math.exp(-2.2*dt));
  const yaw=st.yaw,pt=st.pt,cd=(SET.camDist||1)*(1+0.32*st.ar),c=Math.cos(yaw),s=Math.sin(yaw),rx=-s,rz=c;
  const dist=OTS.d*Math.pow(cd,0.8)*(1+Math.max(0,pt)*0.35),ht=OTS.h*(0.85+0.15*cd)+pt*1.05,side=OTS.side*(0.8+0.2*cd),hx=h.x*S,hz=h.y*S;
  return [hx-c*dist+rx*side,ht,hz-s*dist+rz*side,hx+c*OTS.look+rx*side*0.55,OTS.lookH-pt*2.6,hz+s*OTS.look+rz*side*0.55];
}
/* camera collision: pull in fast when a wall would come between camera and hero, ease back out slowly */
function camFrac3(hx,hz,cx,cy,cz){const dx=cx-hx,dz=cz-hz,d=Math.hypot(dx,dz)||1,px=-dz/d*0.2,pz=dx/d*0.2;
  return Math.min(camFrac(hx,hz,0.9,cx,cy,cz),camFrac(hx+px,hz+pz,0.9,cx+px,cy,cz+pz),camFrac(hx-px,hz-pz,0.9,cx-px,cy,cz-pz));}
function camAvoid(h,p,dt,key){
  const hx=h.x*S,hz=h.y*S,want=camFrac3(hx,hz,p[0],p[1],p[2]);let st=vstate.get(key);if(!st){st={f:want};vstate.set(key,st);}
  st.f=want<st.f?Math.max(want,st.f+(want-st.f)*(1-Math.exp(-30*dt))):st.f+(want-st.f)*(1-Math.exp(-4*dt));
  if(camFrac3(hx,hz,hx+(p[0]-hx)*st.f,p[1],hz+(p[2]-hz)*st.f)<0.999)st.f=Math.min(st.f,want);
  const f=st.f;p[0]=hx+(p[0]-hx)*f;p[2]=hz+(p[2]-hz)*f;p[1]=Math.min(WALL_H-0.15,p[1]+(1-f)*0.75);return p;
}
/* blocked shoulder: slide the camera toward the centre line (then the other shoulder) before pulling it in */
function shoulderAvoid(h,p,dt){
  const hx=h.x*S,hz=h.y*S,st=vstate.get('s'+h.id)||{k:1};vstate.set('s'+h.id,st);
  const yaw=(vstate.get(h.id)||{yaw:h.camYaw}).yaw,rx=-Math.sin(yaw),rz=Math.cos(yaw),side=OTS.side*(0.8+0.2*(SET.camDist||1));
  let best=1,bf=-1;for(const k of [1,0.55,0,-0.5]){const f=camFrac3(hx,hz,p[0]-rx*side*(1-k),p[1],p[2]-rz*side*(1-k));if(f>=0.98){best=k;bf=f;break;}if(f>bf+0.05){bf=f;best=k;}}
  st.k+=(best-st.k)*(1-Math.exp(-(best<st.k?14:4)*dt));const off=side*(1-st.k);
  return camAvoid(h,[p[0]-rx*off,p[1],p[2]-rz*off,p[3]-rx*off*0.5,p[4],p[5]-rz*off*0.5],dt,'c'+h.id);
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
    p=camAvoid(h,p,dt,'c'+h.id);const s=[qx+ox+Math.cos(a)*4,24,qz+oz+Math.sin(a)*4,qx,0,qz];p=s.map((v2,i)=>v2+(p[i]-v2)*t);
  } else if(G.intro&&G.intro.kind==='adv'){
    const t=ease(G.intro.t/(G.intro.dur-0.3)),hx=h.x*S,hz=h.y*S,a=now*0.2+h.id*1.57;
    p=camAvoid(h,p,dt,'c'+h.id);const s=[hx+Math.cos(a)*8,15,hz+Math.sin(a)*8,hx,0,hz];p=s.map((v2,i)=>v2+(p[i]-v2)*t);
  } else if(G.intro&&G.intro.kind==='duel'&&G.duel){
    const D=G.duel,mx=(D.a.x+D.b.x)/2*S,mz=(D.a.y+D.b.y)/2*S,a=now*0.45+(h===D.b?Math.PI:0),t=ease((G.intro.t-(G.intro.dur-0.8))/0.8);
    p=camAvoid(h,p,dt,'c'+h.id);const s=[mx+Math.cos(a)*6,2.4,mz+Math.sin(a)*6,mx,0.7,mz];p=s.map((v2,i)=>v2+(p[i]-v2)*t);
  } else if(G.outro){
    const a=now*0.5,hx=h.x*S,hz=h.y*S;p=camAvoid(h,[hx+Math.cos(a)*2.6,1.5,hz+Math.sin(a)*2.6,hx,0.75,hz],dt,'u'+h.id);
  } else if((h.cine&&h.cine.kind==='boss')||h.netCine){
    const b=h.boss,t=h.cine?h.cine.t/h.cine.dur:0.5,ba=Math.atan2(h.y-b.y,h.x-b.x),d=3.8-1.2*t,bx2=b.x*S,bz=b.y*S;
    p=[bx2+Math.cos(ba+0.35)*d,1.2-0.25*t,bz+Math.sin(ba+0.35)*d,bx2,1.15,bz];
  } else if(G.phase==='race'&&h.finished&&!h.dead){
    const a=now*0.4,hx=h.x*S,hz=h.y*S;p=camAvoid(h,[hx+Math.cos(a)*2.6,1.5,hz+Math.sin(a)*2.6,hx,0.7,hz],dt,'o'+h.id);
  } else p=shoulderAvoid(h,p,dt);
  let sx=0,sy=0,sz=0;if(SET.shake&&h.local&&h.shake>0){sx=(R()-0.5)*h.shake*0.35;sy=(R()-0.5)*h.shake*0.25;sz=(R()-0.5)*h.shake*0.35;}
  cam.position.set(p[0]+sx,p[1]+sy,p[2]+sz);cam.lookAt(p[3],p[4],p[5]);
}
let camUse=[];
/* only actors close to a camera cast real shadows (each KayKit actor is ~9 skinned parts) */
function setCast(a,on){if(a.cast===on)return;a.cast=on;a.obj.traverse(n=>{if(n.isMesh)n.castShadow=on;});}
function render3D(dt){
  const now=performance.now()/1000,vs=views();
  sync(dt,now);
  vs.forEach((v,i)=>{
    const w=Math.max(1,Math.round(v.r[2]*lowW)),hh=Math.max(1,Math.round(v.r[3]*lowH));
    const cam=v.cam=v.orbit?orbitCam:cams[i];
    if(v.orbit){const t=now*0.06;cam.position.set(N/2+Math.cos(t)*36,25,N/2+Math.sin(t)*36);cam.lookAt(N/2,0,N/2);v.fog=[40,110];}
    else{placeCam(cam,v,dt,now);const ar=G.mapKind==='arena',wide=G.intro&&(G.intro.kind==='floor'||G.intro.kind==='adv'),ad=G.mapKind==='adv';v.fog=[wide?30:(ar?10:(ad?6:5)),wide?70:(ar?40:(ad?27:24))];
      const fov=w/hh<1?72:(w/hh<1.4?66:60);if(cam.fov!==fov)cam.fov=fov;}
    cam.aspect=w/hh;cam.updateProjectionMatrix();
  });
  camUse=vs.filter(v=>!v.orbit).map(v=>v.cam.position);
  if(G.mapKind==='adv')advMoodStep(vs,dt);
  gfxFrame(vs,dt);
  renderer.toneMappingExposure=1.6;
  if(SET.fx&&composer){vigFx.blendMode.opacity.value=vs.length>1?0.35:1;viewsPass.vs=vs;composer.render(dt);}
  else drawViews(null,vs);
  return vs;
}
