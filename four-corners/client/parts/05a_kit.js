/* ---------- the art kit: one lit material for every character, weapon and prop. Vertex colour carries the tint and baked shade,
   _mat carries (surface layer, metalness, roughness, glow) and a shared texture array supplies the surface detail ---------- */
const KIT={uA:{value:null},uN:{value:null},env:null,layers:15,on:false,uEnv:{value:1}};
async function kitImg(u){if(typeof u!=='string')return createImageBitmap(new Blob([u],{type:'image/webp'}));return new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u;});}
async function kitLoad(urls,size){
  const S=size||(MOBILE?256:512),n=KIT.layers;
  const arr=async(u,isN)=>{const im=await kitImg(u);
    const src=im.width,c=document.createElement('canvas');c.width=S;c.height=S;const x=c.getContext('2d',{willReadFrequently:true}),d=new Uint8Array(S*S*4*n);
    for(let k=0;k<n;k++){x.clearRect(0,0,S,S);x.drawImage(im,0,k*src,src,src,0,0,S,S);const p=x.getImageData(0,0,S,S).data;
      /* row 0 of the data is v=0: flip */
      for(let y=0;y<S;y++)d.set(p.subarray((S-1-y)*S*4,(S-y)*S*4),(k*S*S+y*S)*4);}
    const t=new THREE.DataArrayTexture(d,S,S,n);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=MOBILE?1:4;t.colorSpace=THREE.NoColorSpace;t.needsUpdate=true;return t;};
  [KIT.uA.value,KIT.uN.value]=await Promise.all([arr(urls.a),arr(urls.n,true)]);KIT.on=true;
}
/* a small hall of soft lights for metals to reflect: cold skylight, warm fires, black floor */
function kitEnv(rend){
  if(KIT.env)return KIT.env;const s=new THREE.Scene(),add=(c,k,x,y,z,w,h)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m);};
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20,16,12),new THREE.ShaderMaterial({side:THREE.BackSide,vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;void main(){float h=p.y;vec3 c=mix(vec3(.055,.05,.05),vec3(.16,.19,.25),smoothstep(-.1,.9,h));c+=vec3(.10,.07,.045)*exp(-abs(h)*5.);gl_FragColor=vec4(c,1.);}'})));
  add('#cfe0ff',5,0,14,-3,7,5);add('#ffb070',7,12,3,5,2.2,4);add('#ff9a58',6,-11,2,-7,2.5,4);add('#9fb8e8',3,-9,6,9,4,6);add('#ffc890',4,3,3,-13,2,5);
  const g=new THREE.PMREMGenerator(rend);KIT.env=g.fromScene(s,0.02).texture;g.dispose();return KIT.env;
}
const KIT_V0=`attribute vec4 _mat;attribute vec4 color;varying vec4 vKM;varying vec4 vKC;varying vec2 vKU;varying vec3 vKP;\n`;
const KIT_F0=`uniform mediump sampler2DArray kitA;uniform mediump sampler2DArray kitN;varying vec4 vKM;varying vec4 vKC;varying vec2 vKU;varying vec3 vKP;vec3 kD;float kL;float kEm;\n`;
function kitPatch(sh,lit,uvk){
  sh.uniforms.kitA=KIT.uA;sh.uniforms.kitN=KIT.uN;
  sh.vertexShader=KIT_V0+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nvKM=_mat;vKC=vec4(pow(color.rgb,vec3(2.2)),color.a);vKU=uv*${(uvk||1/1024).toFixed(8)};vKP=position;`);
  sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>','');
  let f=KIT_F0+sh.fragmentShader;
  f=f.replace('#include <map_fragment>',`kL=floor(vKM.x*255./16.+.01);kD=texture(kitA,vec3(vKU,kL)).rgb;kEm=vKM.w;diffuseColor.rgb*=vKC.rgb*mix(1.,kD.r*2.,1.-min(1.,kEm*1.5));`);
  f=f.replace('#include <normal_fragment_maps>',`{vec3 kn=texture(kitN,vec3(vKU,kL)).xyz*2.-1.;vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vKU),s1=dFdy(vKU);vec3 q1p=cross(q1,normal),q0p=cross(normal,q0);vec3 kT=q1p*s0.x+q0p*s1.x,kB=q1p*s0.y+q0p*s1.y;float kd=max(dot(kT,kT),dot(kB,kB));float ks=kd==0.?0.:inversesqrt(kd);normal=normalize(kT*(kn.x*ks*faceDirection)+kB*(kn.y*ks*faceDirection)+normal*max(kn.z,.2));}`);
  if(lit!=='lambert'){
    f=f.replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(vKM.z+(kD.g-.5)*1.1,.12,1.);');
    f=f.replace('#include <metalnessmap_fragment>','float metalnessFactor=vKM.y;');
  }
  f=f.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vKC.rgb*kEm*5.;');
  f=f.replace('#include <aomap_fragment>','#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=vKC.a;reflectedLight.indirectSpecular*=vKC.a*vKC.a;');
  sh.fragmentShader=f;
}
function kitMat(o={}){
  const lam=MOBILE&&!o.full,m=lam?new THREE.MeshLambertMaterial({color:0xffffff}):new THREE.MeshStandardMaterial({color:0xffffff,envMap:KIT.env,envMapIntensity:o.env!=null?o.env:1});
  m.defines={...(m.defines||{}),USE_UV:''};m.onBeforeCompile=function(sh){kitPatch(sh,lam?'lambert':'std');if(o.after)o.after.call(this,sh);};m.customProgramCacheKey=()=>'kit1|'+(lam?'l':'s')+(o.key?o.key():'');m.userData.kit=1;return m;
}

/* the material of characters (o.char), props and weapons in the game: kit surface + rim light + the shared effects patch */
function kitGameMat(o={}){
  const char=!!o.char,F=char?{gi:2,sss:'kit'}:{gi:1};
  const m=kitMat({env:o.env!=null?o.env:(char?0.85:0.6),key:()=>(char?'c|':'p|')+gfxKey(F),after:function(sh){
    if(char){sh.uniforms.uRim=(this.userData&&this.userData.rim)||RIM;sh.fragmentShader='uniform vec3 uRim;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>','{float ef=1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0);totalEmissiveRadiance*=0.10+0.12*kD.r+1.5*ef*ef*ef;}\n#include <emissivemap_fragment>').replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n{float rf=1.0-clamp(dot(normalize(normal),normalize(vViewPosition)),0.0,1.0);totalEmissiveRadiance+=uRim*(rf*rf*rf)*1.1*(0.35+0.65*vKC.a);}');}
    gfxPatch(sh,F,this);}});
  m.userData.kitGame=char?'c':'p';if(char&&o.rim)m.userData.rim={value:RIM.value.clone()};return m;
}
function kitClone(src,o){const m=kitGameMat({char:src.userData.kitGame==='c',...(o||{})});m.color.copy(src.color);m.emissive.copy(src.emissive);m.emissiveIntensity=src.emissiveIntensity;return m;}
/* photo-scanned masonry: colour with the height in alpha (parallax, splatting) and a normal map */
const LTEX=new Map();
async function kitLevelImgs(data){for(const k of Object.keys(data))if(/^tex_(wall|floor)_\w+_c$/.test(k)){const n=k.slice(4,-2);LTEX.set(n,{ci:await kitImg(b64(data[k])),ni:await kitImg(b64(data['tex_'+n+'_n']))});}}
function b64(s){const t=atob(s),b=new Uint8Array(t.length);for(let i=0;i<t.length;i++)b[i]=t.charCodeAt(i);return b;}
function levelTex(name){const e=LTEX.get(name);if(!e)return null;if(e.map)return e;
  const S=MOBILE?512:1024,rd=im=>{const c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,S,S);return x.getImageData(0,0,S,S).data;};
  const C=rd(e.ci),M=rd(e.ni),c=new Uint8Array(S*S*4),n=new Uint8Array(S*S*4);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const s=(y*S+x)*4,d=((S-1-y)*S+x)*4;c[d]=C[s];c[d+1]=C[s+1];c[d+2]=C[s+2];c[d+3]=M[s+2];const a=M[s]/127.5-1,b=M[s+1]/127.5-1;n[d]=M[s];n[d+1]=M[s+1];n[d+2]=127.5+127.5*Math.sqrt(Math.max(0.05,1-a*a-b*b));n[d+3]=255;}
  const mk=(d,srgb)=>{const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=ANISO;if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;};
  e.map=mk(c,true);e.nrm=mk(n,false);if(e.ci.close){e.ci.close();e.ni.close();}e.ci=e.ni=null;return e;}
/* lighter index lists stored next to each mesh (extras.lod) */
async function kitLods(gl){const js=gl.parser.json,jobs=[];gl.scene.traverse(o=>{if(!o.isMesh)return;const as=gl.parser.associations.get(o);if(!as||as.meshes==null)return;const p=js.meshes[as.meshes].primitives[as.primitives||0],i=p.extras&&p.extras.lod;if(i==null)return;
    jobs.push(gl.parser.getDependency('accessor',i).then(ix=>{const g=o.geometry,l=new THREE.BufferGeometry();for(const k in g.attributes)l.setAttribute(k,g.attributes[k]);l.setIndex(ix);g.computeBoundingSphere();l.boundingSphere=g.boundingSphere;g.userData.lodG=l;}));});await Promise.all(jobs);}
const kitLow=()=>MOBILE||gfxI()<1;
/* geometry of a kit prop: every mesh of the node merged, kit attributes kept, still indexed */
function kitGeo(root){
  const low=kitLow(),ix=g=>low&&g.userData.lodG?g.userData.lodG.index:g.index;root.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(root.matrixWorld).invert(),L=[];let n=0,ni=0;
  root.traverse(o=>{if(o.isMesh){L.push([o.geometry,new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld)]);n+=o.geometry.attributes.position.count;ni+=ix(o.geometry).count;}});
  const P=new Float32Array(n*3),Nn=new Float32Array(n*3),U=new Int16Array(n*2),C=new Uint8Array(n*4),M=new Uint8Array(n*4),I=new Uint32Array(ni),v=new THREE.Vector3(),n3=new THREE.Matrix3();let o=0,q=0;
  for(const [g,m] of L){const A=g.attributes;n3.getNormalMatrix(m);for(let i=0;i<A.position.count;i++){const k=o+i;v.fromBufferAttribute(A.position,i).applyMatrix4(m);P[k*3]=v.x;P[k*3+1]=v.y;P[k*3+2]=v.z;v.fromBufferAttribute(A.normal,i).applyMatrix3(n3).normalize();Nn[k*3]=v.x;Nn[k*3+1]=v.y;Nn[k*3+2]=v.z;
      U[k*2]=A.uv.getX(i);U[k*2+1]=A.uv.getY(i);for(let c=0;c<4;c++){C[k*4+c]=Math.round(A.color.getComponent(i,c)*255);M[k*4+c]=Math.round(A._mat.getComponent(i,c)*255);}}
    const J=ix(g);for(let i=0;i<J.count;i++)I[q+i]=J.getX(i)+o;o+=A.position.count;q+=J.count;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(Nn,3));g.setAttribute('uv',new THREE.BufferAttribute(U,2));g.setAttribute('color',new THREE.BufferAttribute(C,4,true));g.setAttribute('_mat',new THREE.BufferAttribute(M,4,true));g.setIndex(new THREE.BufferAttribute(I,1));g.userData.kit=1;return g;
}
/* many placed kit props -> one mesh; tint goes into the vertex colours */
function kitMergePlaced(list){
  let n=0,ni=0;for(const [g] of list){n+=g.attributes.position.count;ni+=g.index.count;}
  const P=new Float32Array(n*3),Nn=new Int8Array(n*4),U=new Int16Array(n*2),C=new Uint8Array(n*4),M=new Uint8Array(n*4),I=new Uint32Array(ni),n3=new THREE.Matrix3();let o=0,q=0;
  for(const [g,p,tint] of list){dummy.position.set(p.x,p.y||0,p.z);dummy.rotation.set(0,p.rot||0,0);if(p.s)dummy.scale.set(p.s[0],p.s[1],p.s[2]);else dummy.scale.setScalar(p.k||1);dummy.updateMatrix();const e=dummy.matrix.elements,m=n3.getNormalMatrix(dummy.matrix).elements,A=g.attributes,a=A.position.array,b=A.normal.array,c=A.color.array,cnt=A.position.count,t=p.c||tint,tr=t?Math.pow(t.r,1/2.2):1,tg=t?Math.pow(t.g,1/2.2):1,tb=t?Math.pow(t.b,1/2.2):1;
    for(let i=0;i<cnt;i++){const x=a[i*3],y=a[i*3+1],z=a[i*3+2],k=o+i;P[k*3]=e[0]*x+e[4]*y+e[8]*z+e[12];P[k*3+1]=e[1]*x+e[5]*y+e[9]*z+e[13];P[k*3+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
      const nx=b[i*3],ny=b[i*3+1],nz=b[i*3+2],X=m[0]*nx+m[3]*ny+m[6]*nz,Y=m[1]*nx+m[4]*ny+m[7]*nz,Z=m[2]*nx+m[5]*ny+m[8]*nz,l=127/Math.sqrt(X*X+Y*Y+Z*Z||1);Nn[k*4]=X*l;Nn[k*4+1]=Y*l;Nn[k*4+2]=Z*l;
      C[k*4]=Math.min(255,c[i*4]*tr);C[k*4+1]=Math.min(255,c[i*4+1]*tg);C[k*4+2]=Math.min(255,c[i*4+2]*tb);C[k*4+3]=c[i*4+3];}
    U.set(A.uv.array,o*2);M.set(A._mat.array,o*4);const J=g.index.array;for(let i=0;i<J.length;i++)I[q+i]=J[i]+o;o+=cnt;q+=J.length;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(Nn,4),3,0,true));g.setAttribute('uv',new THREE.BufferAttribute(U,2));g.setAttribute('color',new THREE.BufferAttribute(C,4,true));g.setAttribute('_mat',new THREE.BufferAttribute(M,4,true));g.setIndex(new THREE.BufferAttribute(I,1));g.computeBoundingSphere();return g;
}
/* the props that used to be drawn with coloured boxes, by their old name */
const HASH_PROP={skull:['skulls',0.36],bones:['bonepile',0.62],sarc:['sarcophagus',1.25],books:['books_pile',0.42],ice:['crystals',0.62],ember:['coals',0.5],moss:['mossrock',0.42],puddle:['mushrooms',0.36]};
function hashProp(name){const h=HASH_PROP[name];if(h&&assetsReady&&ASSET.prop[h[0]]){const b=baked(h[0],h[1]);if(b)return [b.geo,b.mat];}const g=GEO.props[name];return g?[g,name==='ice'?MAT.ice:MAT.model]:null;}
function kitBox(name,size,fallback){if(assetsReady&&ASSET.prop[name]){const b=baked(name,size);if(b)return [b.geo,b.mat];}return [fallback,MAT.model];}
/* swap the remaining box-built pieces once the new models are in */
function kitSwap(){
  const g=(n,s)=>{const b=baked(n,s);return b&&b.geo;};MAT.key=ASSET.propMat;
  const kg=ASSET.prop.key&&kitGeo(ASSET.prop.key);if(kg){kg.rotateZ(Math.PI/2);kg.scale(.55,.55,.55);kg.computeBoundingBox();const b=kg.boundingBox;kg.translate(-(b.min.x+b.max.x)/2,-(b.min.y+b.max.y)/2,0);GEO.key=kg;}
  if(doorMesh&&ASSET.prop.portcullis){const d=kitGeo(ASSET.prop.portcullis);d.computeBoundingSphere();doorMesh.geometry=d;doorMesh.material=ASSET.propMat;}
}
/* cloaks: three bones that hang down, trail behind the movement and stir a little */
const _cq=new THREE.Quaternion(),_cp=new THREE.Quaternion(),_cd=new THREE.Vector3(),_cu=new THREE.Vector3(0,-1,0),_cw=new THREE.Vector3();
function stepCape(a,dt){
  const C=a.cape;if(!C||dt<=0)return;const g=a.grp.position;if(!C.p){C.p=g.clone();C.v=new THREE.Vector3();C.t=Math.random()*9;C.s=[0,1,2].map(()=>new THREE.Vector3(0,-1,0));}
  C.t+=dt;_cw.copy(g).sub(C.p);C.p.copy(g);if(_cw.lengthSq()>4)_cw.set(0,0,0);_cw.multiplyScalar(1/dt);C.v.lerp(_cw,1-Math.exp(-dt*7));
  a.obj.getWorldQuaternion(_cp).invert();_cd.copy(C.v).applyQuaternion(_cp);const sp=Math.min(3,Math.hypot(_cd.x,_cd.z)),T=C.t;
  C.b[0].parent.getWorldQuaternion(_cq);a.obj.getWorldQuaternion(_cp).invert();_cq.premultiply(_cp);/* chest in model space */
  C.b.forEach((b,i)=>{const s=C.s[i],back=.16+(i===0?.05:0)+sp*(.20+.05*i)+Math.max(0,_cd.z)*.08,sw=Math.sin(T*(1.3+sp*1.6)-i*.9)*(.03+.035*sp*(i+1)*.5);
    _cw.set(-_cd.x*.16*(1+i*.3)+sw*.5,-1,-back+sw).normalize();s.lerp(_cw,1-Math.exp(-dt*(11-i*3))).normalize();
    /* rotation that turns the rest direction (straight down, slightly back) to s, expressed in the parent's frame */
    _cu.set(0,-1,-.17).normalize();_cp.setFromUnitVectors(_cu,s);b.quaternion.copy(_cq).invert().multiply(_cp);_cq.copy(_cp);});
}

/* living flames: camera-facing cards with a rising noise pattern, one draw for every torch */
const FLAME_V=`uniform float uTime;varying vec2 vU;varying vec3 vC;varying float vP;
void main(){vU=uv;vC=vec3(1.0);
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#endif
vec3 c=(instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;float s=length(instanceMatrix[1].xyz);vP=c.x*3.7+c.z*5.1;vec3 t=cameraPosition-c;t.y=0.0;vec3 r=normalize(vec3(t.z,0.0,-t.x)+vec3(1e-5));
vec3 w=c+r*position.x*s*0.30+vec3(0.0,(position.y+0.36)*s*0.42,0.0)+normalize(t+vec3(1e-5))*0.05;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);}`;
const FLAME_F=`uniform float uTime;uniform vec3 uCol;varying vec2 vU;varying vec3 vC;varying float vP;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float y=vU.y;vec2 p=vec2(vU.x-0.5,y);float t=uTime*1.0+vP;float q=n(vec2(p.x*5.0,y*3.2-t*2.6))*0.6+n(vec2(p.x*11.0+3.0,y*6.5-t*4.4))*0.4;p.x+=(q-0.5)*0.34*y;
float w=0.30*sqrt(max(0.0,y*1.25))*pow(max(0.0,1.0-y),0.75)*1.9;float d=abs(p.x)/max(w,1e-3);float a=smoothstep(1.0,0.25,d)*smoothstep(0.0,0.10,y);a*=smoothstep(1.12,0.55,y+q*0.35);
float core=smoothstep(0.75,0.0,d)*smoothstep(0.85,0.05,y);vec3 b=vC*uCol;vec3 c=mix(b*vec3(1.0,0.45,0.22),b*vec3(1.15,0.85,0.5),smoothstep(0.0,0.7,core));c=mix(c,vec3(1.0,0.93,0.72)*max(b.r,b.b),core*core*0.8);gl_FragColor=vec4(c*a*1.5,a);}`;
let flameU=null;
function flameMake(n,col){const m=new THREE.ShaderMaterial({uniforms:{uTime:GFXU.uTime,uCol:{value:new THREE.Color(col||0xffffff)}},vertexShader:FLAME_V,fragmentShader:FLAME_F,transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,toneMapped:false,side:THREE.DoubleSide});const i=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),m,n);i.frustumCulled=false;i.renderOrder=4;return i;}
