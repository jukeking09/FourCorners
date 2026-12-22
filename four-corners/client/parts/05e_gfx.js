/* ---------- graphics quality tiers + the advanced map-generation graphics pass ----------
   Everything here is visual only: it reads the level (grid, layout, seed) and never writes gameplay state.
   Decoration is generated from G.seed with its own random streams, so every client builds the same picture.
   Techniques: fBm / turbulence textures, procedural stone/wood/metal/moss, splat-blended ground, edge wear, alpha-mask decals,
   parallax occlusion mapping, displaced rubble and arena floors, baked AO + bounce light (GI), Poisson-disc PCF, planar
   reflection, flow-mapped water / lava / sludge, raymarched light shafts, wrap / translucency SSS, GPU particles,
   Poisson-disc scattering and L-system style fractal trees and roots. */
const GFX={group:null,tex:{},texJobs:null,texReady:false,giTex:null,splatTex:null,regTex:null,kind:null,waters:[],pools:[],court:null,courtKey:'',
  shafts:null,refl:null,reflSpots:[],aoFx:null,aoPass:null,parts:null,emit:[],emitT:0,noteEl:null,slowN:0,lockAuto:false,buildMs:0,texMs:0};
const GFXU={uGi:{value:null},uGiN:{value:54},uGiK:{value:1.7},uSplat:{value:null},uL1:{value:null},uL2:{value:null},uL3:{value:null},uTurb:{value:null},uFlow:{value:null},uTime:{value:0},
  uKeyDir:{value:new THREE.Vector3(-0.55,1,-0.38).normalize()},uKeyCol:{value:new THREE.Color(0.6,0.6,0.7)},uTorchP:{value:new THREE.Vector3(0,-50,0)},uTorchC:{value:new THREE.Color(0,0,0)}};
const gfxTierName=()=>GFX_TIERS[gfxI()];
/* ---------- seeded noise (periodic, so every generated texture tiles) ---------- */
function gfxHash(x,y,s){let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(s|0,1442695041);h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return (h>>>0)/4294967296;}
function gfxNoise(x,y,P,s){const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);
  const x0=((xi%P)+P)%P,y0=((yi%P)+P)%P,x1=(x0+1)%P,y1=(y0+1)%P,a=gfxHash(x0,y0,s),b=gfxHash(x1,y0,s),c=gfxHash(x0,y1,s),d=gfxHash(x1,y1,s);
  return a+(b-a)*ux+(c-a)*uy+(a-b-c+d)*ux*uy;}
function gfxFbm(x,y,P,s,oct){let v=0,a=0.5,f=1,n=0;for(let i=0;i<oct;i++){v+=a*gfxNoise(x*f,y*f,P*f,s+i*31);n+=a;a*=0.5;f*=2;}return v/n;}
function gfxTurb(x,y,P,s,oct){let v=0,a=0.5,f=1,n=0;for(let i=0;i<oct;i++){v+=a*Math.abs(gfxNoise(x*f,y*f,P*f,s+i*57)*2-1);n+=a;a*=0.5;f*=2;}return v/n;}
/* periodic Worley: [F1, F2] distances to the nearest feature points */
function gfxWorley(x,y,P,s){const xi=Math.floor(x),yi=Math.floor(y);let f1=9,f2=9,id=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const cx=xi+i,cy=yi+j,px=((cx%P)+P)%P,py=((cy%P)+P)%P,fx=cx+gfxHash(px,py,s),fy=cy+gfxHash(px,py,s+9),d=Math.hypot(fx-x,fy-y);
    if(d<f1){f2=f1;f1=d;id=gfxHash(px,py,s+3);}else if(d<f2)f2=d;}return [f1,f2,id];}
/* Poisson-disc sampling (Bridson): natural spacing, never two points closer than r; valid(x,y) filters gameplay-critical spots */
function gfxPoisson(W,H,r,rng,valid,k=18){
  const cs=r/Math.SQRT2,gw=Math.ceil(W/cs),gh=Math.ceil(H/cs),cell=new Int32Array(gw*gh).fill(-1),pts=[],act=[];
  const fits=(x,y)=>{if(x<0||y<0||x>=W||y>=H)return false;const gx=(x/cs)|0,gy=(y/cs)|0;for(let j=Math.max(0,gy-2);j<=Math.min(gh-1,gy+2);j++)for(let i=Math.max(0,gx-2);i<=Math.min(gw-1,gx+2);i++){const q=cell[j*gw+i];if(q>=0){const p=pts[q];if((p[0]-x)**2+(p[1]-y)**2<r*r)return false;}}return true;};
  const add=(x,y)=>{pts.push([x,y]);act.push(pts.length-1);cell[((y/cs)|0)*gw+((x/cs)|0)]=pts.length-1;};
  for(let t=0;t<Math.ceil(W*H/(r*r*6))+8;t++){const x=rng()*W,y=rng()*H;if(fits(x,y))add(x,y);}
  while(act.length){const ai=(rng()*act.length)|0,p=pts[act[ai]];let ok=false;
    for(let i=0;i<k;i++){const a=rng()*Math.PI*2,d=r*(1+rng());const x=p[0]+Math.cos(a)*d,y=p[1]+Math.sin(a)*d;if(fits(x,y)){add(x,y);ok=true;break;}}
    if(!ok){act[ai]=act[act.length-1];act.pop();}}
  return valid?pts.filter(p=>valid(p[0],p[1])):pts;
}
/* a fixed Poisson disc of n points in the unit disc (shadow taps, AO kernel) */
function gfxDiscKernel(n,seed){const r=mulberry32(seed),out=[];let rad=0.62;
  for(let tries=0;out.length<n&&tries<20000;tries++){if(tries%2000===1999)rad*=0.9;const a=r()*Math.PI*2,d=Math.sqrt(r()),x=Math.cos(a)*d,y=Math.sin(a)*d;if(out.every(p=>(p[0]-x)**2+(p[1]-y)**2>rad*rad))out.push([x,y]);}
  while(out.length<n)out.push([0,0]);return out;}
/* Poisson-disc soft shadows (Ultra): the PCF shadow lookup gains a 16-tap Poisson branch, chosen per light by its radius (> 4.5) */
(function patchShadowPoisson(){const C=THREE.ShaderChunk,pd=gfxDiscKernel(16,4242).map(p=>`vec2(${p[0].toFixed(4)},${p[1].toFixed(4)})`).join(',');
  const head='float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {';
  let s=C.shadowmap_pars_fragment;const i=s.indexOf(head);if(i<0)return;
  s=s.slice(0,i)+`const vec2 FC_PD[16]=vec2[16](${pd});\n`+s.slice(i);
  const re=/shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \) \* radius[\s\S]*?\) \* 0\.2;/;
  if(!re.test(s))return;
  s=s.replace(re,m=>`if(shadowRadius>4.5){vec2 rad2=(shadowRadius-4.0)*texelSize;float cs=cos(phi),sn=sin(phi);mat2 RT=mat2(cs,-sn,sn,cs);float acc=0.0;
      for(int k=0;k<16;k++)acc+=texture(shadowMap,vec3(shadowCoord.xy+RT*FC_PD[k]*rad2,shadowCoord.z));shadow=acc/16.0;}else{${m}}`);
  C.shadowmap_pars_fragment=s;})();

/* ---------- procedural textures: generated once, a slice per frame at boot, cached for every later level ---------- */
function gfxData(Z,W2,fill,o={}){const H2=W2||Z,d=new Uint8Array(Z*H2*4);fill(d,Z,H2);const t=new THREE.DataTexture(d,Z,H2,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(4,ANISO||4);if(o.srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;}
const gfxMix=(a,b,t)=>a+(b-a)*t,gfxSat=v=>v<0?0:v>1?1:v,gfxSm=(a,b,v)=>{const t=gfxSat((v-a)/(b-a));return t*t*(3-2*t);};
const GFX_TEXGEN={
  /* R turbulence, G fBm, B fine fBm, A Worley crack edges */
  turb:()=>gfxData(256,0,(d,Z)=>{for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/Z,i=(y*Z+x)*4,w=gfxWorley(u*8,v*8,8,71);
    d[i]=gfxTurb(u*6,v*6,6,11,5)*255;d[i+1]=gfxFbm(u*5,v*5,5,23,5)*255;d[i+2]=gfxFbm(u*16,v*16,16,37,4)*255;d[i+3]=gfxSat((w[1]-w[0])*3)*255;}}),
  /* flow map: curl of an fBm stream function, so the water swirls without sinks; B = slow noise for foam */
  flow:()=>gfxData(128,0,(d,Z)=>{const e=1/Z,P=(u,v)=>gfxFbm(u*3,v*3,3,91,4);for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/Z,i=(y*Z+x)*4;
    let vx=(P(u,v+e)-P(u,v-e))/(2*e),vy=-(P(u+e,v)-P(u-e,v))/(2*e);const l=Math.hypot(vx,vy)||1,m=Math.min(1,l/3);vx=vx/l*m;vy=vy/l*m;
    d[i]=(0.5+0.5*vx)*255;d[i+1]=(0.5+0.5*vy)*255;d[i+2]=gfxFbm(u*4,v*4,4,5,3)*255;d[i+3]=255;}}),
  /* moss / grass carpet */
  moss:()=>gfxData(256,0,(d,Z)=>{for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/Z,i=(y*Z+x)*4,n=gfxFbm(u*8,v*8,8,5,5),f=gfxNoise(u*64,v*64,64,7),t=gfxTurb(u*4,v*4,4,9,3);
    const k=0.55+0.6*n+0.25*f;d[i]=gfxSat((0.15+0.1*t)*k)*255;d[i+1]=gfxSat((0.24+0.1*n)*k)*255;d[i+2]=gfxSat((0.11+0.03*t)*k)*255;d[i+3]=255;}},{srgb:true}),
  /* dirt, ash and grit with small pebbles (Worley) */
  dirt:()=>gfxData(256,0,(d,Z)=>{for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/Z,i=(y*Z+x)*4,n=gfxFbm(u*6,v*6,6,13,5),w=gfxWorley(u*24,v*24,24,17),g=gfxNoise(u*128,v*128,128,3);
    const peb=gfxSm(0.32,0.18,w[0])*(0.6+0.4*w[2]),k=0.55+0.5*n+0.2*g+peb*0.5;d[i]=gfxSat(0.30*k)*255;d[i+1]=gfxSat(0.25*k)*255;d[i+2]=gfxSat(0.20*k)*255;d[i+3]=255;}},{srgb:true}),
  /* rime frost: pale blue with crystalline streaks */
  frost:()=>gfxData(256,0,(d,Z)=>{for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/Z,i=(y*Z+x)*4,n=gfxFbm(u*7,v*7,7,41,5),t=gfxTurb(u*12+v*3,v*12,12,43,4);
    const k=0.7+0.3*n+0.25*(1-t);d[i]=gfxSat(0.40*k)*255;d[i+1]=gfxSat(0.46*k)*255;d[i+2]=gfxSat(0.54*k)*255;d[i+3]=255;}},{srgb:true}),
  /* bark: stretched fBm grain with dark cracks (procedural wood) */
  bark:()=>gfxData(128,256,(d,Z,H)=>{for(let y=0;y<H;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/H,i=(y*Z+x)*4,n=gfxFbm(u*12,v*3,12,61,5),c=gfxTurb(u*6,v*1.5,6,63,4),cr=gfxSm(0.12,0.02,c);
    const k=(0.6+0.55*n)*(1-cr*0.75);d[i]=gfxSat(0.30*k)*255;d[i+1]=gfxSat(0.25*k)*255;d[i+2]=gfxSat(0.21*k)*255;d[i+3]=255;}},{srgb:true}),
  /* cracked flagstones for the displaced arena floors: R height (Worley stones, sunken cracks), albedo in a second texture */
  flagH:()=>gfxData(256,0,(d,Z)=>{for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/Z,i=(y*Z+x)*4,w=gfxWorley(u*6,v*6,6,83),e=gfxSm(0.0,0.16,w[1]-w[0]),n=gfxFbm(u*20,v*20,20,85,4);
    const h=e*(0.75+0.25*w[2])*(0.85+0.15*n);d[i]=d[i+1]=d[i+2]=h*255;d[i+3]=255;}}),
  flagC:()=>gfxData(256,0,(d,Z)=>{for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){const u=x/Z,v=y/Z,i=(y*Z+x)*4,w=gfxWorley(u*6,v*6,6,83),e=gfxSm(0.0,0.12,w[1]-w[0]),n=gfxFbm(u*10,v*10,10,87,5),g=gfxNoise(u*96,v*96,96,4);
    const k=(0.35+0.65*e)*(0.62+0.35*n+0.12*g)*(0.8+0.3*w[2]),edge=gfxSm(0.03,0.07,w[1]-w[0])*(1-gfxSm(0.07,0.12,w[1]-w[0]));d[i]=gfxSat(0.42*k+edge*0.12)*255;d[i+1]=gfxSat(0.39*k+edge*0.1)*255;d[i+2]=gfxSat(0.35*k+edge*0.08)*255;d[i+3]=255;}},{srgb:true}),
  decals:()=>gfxDecalAtlas(),
  foliage:()=>gfxFoliageAtlas(),
};
/* decal atlas 4x2 cells: crack, moss patch, grime, puddle, cobweb, iron grate, scorch, leaf litter (all alpha masks over procedural colour) */
function gfxDecalAtlas(){
  const C=256,c=document.createElement('canvas');c.width=C*4;c.height=C*2;const g=c.getContext('2d'),img=g.createImageData(C*4,C*2),d=img.data;
  const put=(cx,cy,fn)=>{for(let y=0;y<C;y++)for(let x=0;x<C;x++){const u=x/C,v=y/C,o=fn(u,v);if(!o)continue;const i=((cy*C+y)*C*4+cx*C+x)*4;d[i]=o[0]*255;d[i+1]=o[1]*255;d[i+2]=o[2]*255;d[i+3]=gfxSat(o[3])*255;}};
  const rad=(u,v)=>Math.hypot(u-0.5,v-0.5)*2;
  put(1,0,(u,v)=>{const n=gfxFbm(u*5,v*5,5,201,5),r=rad(u,v),m=gfxSm(0.55,0.42,r+(0.5-n)*0.7),f=gfxNoise(u*48,v*48,48,203);return [0.16+0.08*f,0.27+0.1*n,0.08,m*(0.75+0.25*f)];});
  put(2,0,(u,v)=>{const n=gfxFbm(u*4,v*4,4,211,5),t=gfxTurb(u*9,v*9,9,213,4),r=rad(u,v),m=gfxSm(1,0.15,r+(0.5-n)*0.8)*(0.45+0.55*t);return [0.07,0.06,0.05,m*0.8];});
  put(3,0,(u,v)=>{const n=gfxFbm(u*3,v*3,3,221,5),r=rad(u,v),m=gfxSm(0.62,0.5,r+(0.5-n)*0.6);return [0.03,0.05,0.06,m*0.78];});
  put(2,1,(u,v)=>{const t=gfxTurb(u*7,v*7,7,231,5),r=rad(u,v),m=gfxSm(1,0.1,r+(0.5-t)*0.7);return [0.02,0.015,0.01,m*0.85];});
  put(3,1,(u,v)=>{const w=gfxWorley(u*9,v*9,9,241),n=gfxFbm(u*4,v*4,4,243,4),r=rad(u,v),leaf=gfxSm(0.34,0.22,w[0])*gfxSm(0.95,0.5,r+(0.5-n)*0.6);
    return [0.3+0.25*w[2],0.17+0.1*w[2],0.06,leaf*(w[2]>0.25?1:0)];});
  g.putImageData(img,0,0);
  /* crack: branching random walks */
  const rnd=mulberry32(91);g.save();g.translate(0,0);g.lineCap='round';
  for(let i=0;i<9;i++){let x=C/2,y=C/2,a=i/9*Math.PI*2+rnd()*0.5;g.beginPath();g.moveTo(x,y);for(let s=0;s<11;s++){a+=(rnd()-0.5)*0.9;const l=6+rnd()*9;x+=Math.cos(a)*l;y+=Math.sin(a)*l;g.lineTo(x,y);}
    g.strokeStyle='rgba(8,7,6,.9)';g.lineWidth=2.4-i*0.1;g.stroke();}
  g.restore();
  /* cobweb: radial threads and sagging spiral, in the corner of its cell */
  g.save();g.translate(0,C);g.strokeStyle='rgba(225,225,230,.55)';g.lineWidth=1.1;for(let k=0;k<7;k++){const a=k/6*Math.PI/2;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a)*C,Math.sin(a)*C);g.stroke();}
  for(let r0=18;r0<C;r0+=17+rnd()*8){g.beginPath();for(let k=0;k<=24;k++){const a=k/24*Math.PI/2,sag=Math.sin(k/24*Math.PI*6)*3;g.lineTo(Math.cos(a)*(r0-sag),Math.sin(a)*(r0-sag));}g.strokeStyle=`rgba(225,225,230,${0.25+rnd()*0.3})`;g.stroke();}
  g.restore();
  /* iron grate: procedural pitted metal with rust, holes cut out of the alpha */
  {const gi=g.getImageData(C,C,C,C),q=gi.data;for(let y=0;y<C;y++)for(let x=0;x<C;x++){const i=(y*C+x)*4,u=x/C,v=y/C,bar=(Math.abs(((x%32)-16))<5)||(Math.abs(((y%64)-32))<4),frame=x<14||y<14||x>C-15||y>C-15;
    const n=gfxFbm(u*10,v*10,10,251,4),rust=gfxSm(0.5,0.75,gfxFbm(u*5,v*5,5,253,4)),pit=gfxNoise(u*80,v*80,80,255);const k=0.25+0.35*n+0.1*pit;
    q[i]=(k*0.6+rust*0.32)*255;q[i+1]=(k*0.6+rust*0.13)*255;q[i+2]=(k*0.65)*255;q[i+3]=(bar||frame)?250:(u>0.06&&v>0.06&&u<0.94&&v<0.94?40:250);}g.putImageData(gi,C,C);}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,ANISO||4);return t;
}
/* foliage atlas 4 cells (128 x 256): grass tuft, fern, hanging ivy, hanging moss strands */
function gfxFoliageAtlas(){
  const W=128,H=256,c=document.createElement('canvas');c.width=W*4;c.height=H;const g=c.getContext('2d'),r=mulberry32(303);g.lineCap='round';
  const blade=(x0,y0,x1,y1,w,col)=>{g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo((x0+x1)/2+(r()-0.5)*20,(y0+y1)/2,x1,y1);g.stroke();};
  const greens=()=>`rgb(${50+r()*40|0},${80+r()*60|0},${30+r()*25|0})`;
  for(let i=0;i<34;i++){const x=W*0.5+(r()-0.5)*W*0.7;blade(x,H,x+(r()-0.5)*70,H*(0.15+r()*0.5),2+r()*3,greens());}
  g.save();g.translate(W,0);for(let k=0;k<7;k++){const a=-Math.PI/2+(k-3)*0.32,L=H*(0.55+r()*0.35),ex=W/2+Math.cos(a)*L*0.45,ey=H+Math.sin(a)*L;g.strokeStyle='rgb(46,74,30)';g.lineWidth=2.5;g.beginPath();g.moveTo(W/2,H);g.lineTo(ex,ey);g.stroke();
    for(let s=1;s<14;s++){const f=s/14,px=W/2+(ex-W/2)*f,py=H+(ey-H)*f,l=(1-f)*22+5;for(const sd of [-1,1]){g.strokeStyle=greens();g.lineWidth=3;g.beginPath();g.moveTo(px,py);g.lineTo(px+sd*l*Math.cos(a+1.4),py+sd*l*Math.sin(a+1.4)-l*0.4);g.stroke();}}}g.restore();
  g.save();g.translate(W*2,0);for(let k=0;k<5;k++){let x=15+k*24+r()*8,y=0;g.strokeStyle='rgb(40,60,28)';g.lineWidth=2;g.beginPath();g.moveTo(x,y);const L=H*(0.5+r()*0.5);while(y<L){y+=8;x+=(r()-0.5)*6;g.lineTo(x,y);}g.stroke();
    for(let y2=10;y2<L;y2+=12+r()*8){const lx=x+(r()-0.5)*8;g.fillStyle=greens();g.beginPath();g.ellipse(lx+(r()<0.5?-6:6),y2,6,4,r()*3,0,7);g.fill();}}g.restore();
  g.save();g.translate(W*3,0);for(let k=0;k<26;k++){let x=r()*W,y=0;const L=H*(0.3+r()*0.65);g.strokeStyle=`rgba(${70+r()*30|0},${85+r()*30|0},${55+r()*20|0},.9)`;g.lineWidth=1+r()*2;g.beginPath();g.moveTo(x,y);while(y<L){y+=10;x+=(r()-0.5)*5;g.lineTo(x,y);}g.stroke();}g.restore();
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,ANISO||4);return t;
}
function gfxTex(name){if(!GFX.tex[name]){const t0=performance.now();GFX.tex[name]=GFX_TEXGEN[name]();GFX.texMs+=performance.now()-t0;}return GFX.tex[name];}
/* boot: one texture per frame so the page never stalls; a level built earlier simply waits for them and is re-dressed when they land */
function gfxPumpTextures(){
  if(GFX.texReady)return;if(!GFX.texJobs)GFX.texJobs=Object.keys(GFX_TEXGEN).filter(k=>!GFX.tex[k]);
  const k=GFX.texJobs.shift();if(k)gfxTex(k);
  if(GFX.texJobs.length){setTimeout(gfxPumpTextures,16);return;}
  GFX.texReady=true;gfxBindTex();if(GFX.kind&&renderer)gfxBuildLevel(GFX.kind);gfxMarkMaterials();
}
function gfxBindTex(){GFXU.uTurb.value=GFX.tex.turb||null;GFXU.uFlow.value=GFX.tex.flow||null;GFXU.uL1.value=GFX.tex.moss||null;GFXU.uL2.value=GFX.tex.dirt||null;GFXU.uL3.value=GFX.tex.frost||null;}

/* ---------- material patches: one function, features switched by #defines picked from the tier at compile time ---------- */
const GFX_VS_PARS=`varying vec3 vGW;
#ifdef FC_WEAR
attribute vec2 fcWear;varying vec2 vWear;
#endif
#ifdef FC_SSSA
attribute vec2 fcSss;varying vec2 vSss;
#endif
#ifdef FC_SWAY
uniform float uTime;attribute float fcSway;
#endif
`;
const GFX_VS_MAIN=`{vec4 gw=vec4(transformed,1.0);
#ifdef USE_INSTANCING
gw=instanceMatrix*gw;
#endif
gw=modelMatrix*gw;vGW=gw.xyz;
#ifdef FC_WEAR
vWear=fcWear;
#endif
#ifdef FC_SSSA
vSss=fcSss;
#endif
}`;
const GFX_FS_PARS=`varying vec3 vGW;uniform sampler2D uGi;uniform float uGiN;uniform float uGiK;uniform sampler2D uTurb;uniform sampler2D uSplat;uniform sampler2D uL1;uniform sampler2D uL2;uniform sampler2D uL3;
uniform vec3 uKeyDir;uniform vec3 uKeyCol;uniform vec3 uTorchP;uniform vec3 uTorchC;uniform float uPom;uniform float uPomMap;uniform vec3 uSssTint;
vec2 gUvB;vec2 gUvM;float fcWet=0.0;
#ifdef FC_WEAR
varying vec2 vWear;
#endif
#ifdef FC_SSSA
varying vec2 vSss;
#endif
float fcSkin(vec3 c){float s=step(0.04,c.r)*smoothstep(0.02,0.1,c.r-c.b)*(1.0-smoothstep(0.12,0.3,abs(c.g/max(c.r,1e-3)-0.72)));return s;}
`;
const GFX_POM=`
#if defined(FC_POM)&&defined(USE_BUMPMAP)
{vec3 vp=-vViewPosition;vec3 nn=normalize(vNormal);vec2 uvB=vBumpMapUv;vec2 dux=dFdx(uvB),duy=dFdy(uvB);vec3 dpx=dFdx(vp),dpy=dFdy(vp);
 vec3 d2=cross(dpy,nn),d1=cross(nn,dpx);vec3 T=d2*dux.x+d1*duy.x,B=d2*dux.y+d1*duy.y;float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-14));T*=im;B*=im;
 vec3 V=normalize(vViewPosition);vec3 vt=vec3(dot(V,T),dot(V,B),dot(V,nn));float fade=1.0-smoothstep(5.0,11.0,length(vp));
 if(fade>0.01&&vt.z>0.06){float ls=1.0/float(FC_POM_N);vec2 dUV=vt.xy/max(vt.z,0.3)*uPom*fade*ls;
  vec2 cuv=uvB,puv=uvB;float cl=0.0,pl=0.0;float hv=1.0-textureGrad(bumpMap,cuv,dux,duy).FC_H,ph=hv;
  for(int i=0;i<FC_POM_N;i++){if(cl>=hv)break;puv=cuv;ph=hv;pl=cl;cuv-=dUV;cl+=ls;hv=1.0-textureGrad(bumpMap,cuv,dux,duy).FC_H;}
  float a=hv-cl,b=ph-pl;float w=a/(a-b+1e-5);cuv=mix(cuv,puv,clamp(w,0.0,1.0));gUvB=cuv;
  #ifdef USE_MAP
  gUvM=vMapUv+(cuv-uvB)*uPomMap;
  #endif
 }}
#endif
`;
const GFX_FLOOR=`
#ifdef FC_FLOOR
{vec4 dt4=texture2D(bumpMap,gUvB);vec3 dts=dt4.rgb;vec3 dt=dts*FC_DK;float rugK=smoothstep(0.5,1.0,diffuseColor.a);vec3 base=diffuseColor.rgb*mix(vec3(1.0),dt,rugK);
#ifdef FC_SPLAT
 vec4 sp=texture2D(uSplat,vGW.xz/uGiN)*rugK;float h=clamp(FC_HV,0.0,1.0);vec2 lu=vGW.xz*0.45;float n=texture2D(uTurb,vGW.xz*0.11).g;
 float wM=clamp((sp.r-h*0.55+0.22+(n-0.5)*0.25)*2.4,0.0,1.0)*step(0.02,sp.r);base=mix(base,texture2D(uL1,lu).rgb*mix(0.65,1.15,h)*1.25,wM);
 float wD=clamp((sp.g-h*0.35+0.12)*2.2,0.0,1.0)*step(0.02,sp.g);base=mix(base,texture2D(uL2,lu*1.3).rgb*(0.8+0.45*h),wD);
 float wF=clamp((sp.a-h*0.3+0.1)*1.8,0.0,0.85)*step(0.02,sp.a);base=mix(base,texture2D(uL3,lu*0.8).rgb,wF);
 fcWet=clamp((sp.b-h*0.6+0.3)*2.2,0.0,1.0)*step(0.02,sp.b);base*=1.0-0.45*fcWet;
#endif
 diffuseColor.rgb=base;diffuseColor.a=1.0;}
#endif
`;
const GFX_WEAR=`
#ifdef FC_WEAR
{float cb=max(smoothstep(0.9,0.985,vWear.x),smoothstep(0.9,0.985,vWear.y));float top=smoothstep(1.74,1.92,vGW.y);float pl=smoothstep(0.05,0.1,vGW.y)*(1.0-smoothstep(0.11,0.16,vGW.y));
 float n=texture2D(uTurb,vec2(vGW.x+vGW.z,vGW.y)*0.55).r,n2=texture2D(uTurb,(vGW.xz+vGW.y)*1.9).b;float w=max(max(cb,top),pl*0.7);
 float chip=smoothstep(0.42,0.7,w*(0.5+0.9*n)+n2*0.22-0.08);vec3 pale=vec3(dot(diffuseColor.rgb,vec3(0.3,0.59,0.11)))*1.65+vec3(0.05,0.045,0.04);
 diffuseColor.rgb=mix(diffuseColor.rgb,pale,chip*0.8);diffuseColor.rgb*=1.0-0.25*w*(1.0-chip)*(1.0-n);}
#endif
`;
const GFX_GI=`
#ifdef FC_GI
{vec4 gi=texture2D(uGi,vGW.xz/uGiN);float hy=clamp(vGW.y/1.9,0.0,1.0);float ao=mix(gi.a,1.0,hy*0.7);
 reflectedLight.indirectDiffuse*=ao;reflectedLight.directDiffuse*=mix(ao,1.0,0.55);reflectedLight.indirectDiffuse+=gi.rgb*gi.rgb*uGiK*FC_GIK*diffuseColor.rgb*(0.6+0.4*ao);}
#endif
`;
const GFX_SSS=`
#ifdef FC_SSS
{vec3 wN=normalize((vec4(normal,0.0)*viewMatrix).xyz);vec3 wV=normalize(cameraPosition-vGW);vec3 L=normalize(uKeyDir);float ndl=dot(wN,L);
 float wrap=max(0.0,(ndl+0.6)/1.6)-max(0.0,ndl);float tr=pow(clamp(dot(wV,-L)+0.15,0.0,1.0),3.0);
 vec3 Lt=uTorchP-vGW;float dT=length(Lt);Lt/=max(dT,1e-3);float ft=1.0/(1.0+dT*dT*0.45);float ndt=dot(wN,Lt);float wrapT=max(0.0,(ndt+0.6)/1.6)-max(0.0,ndt);float trT=pow(clamp(dot(wV,-Lt)+0.25,0.0,1.0),2.0);
 float m=FC_SSS_MASK;vec3 sc=uSssTint*diffuseColor.rgb;
 reflectedLight.directDiffuse+=m*sc*(uKeyCol*(wrap*0.7+tr*0.9)+uTorchC*ft*(wrapT*0.9+trT*1.4));
 #ifdef FC_SSSA
 totalEmissiveRadiance+=diffuseColor.rgb*vSss.y;
 #endif
}
#endif
`;
/* features: gi, floor, splat, pom, wear, sss ('skin' | 'attr'), sway */
function gfxDefs(f){const i=gfxI(),D=[];
  if(f.gi&&GFX.giTex)D.push('FC_GI','FC_GIK '+(f.gi===2?'0.35':'1.0'));if(f.floor)D.push('FC_FLOOR');if(f.floor&&f.splat!==false&&GFX.splatTex&&GFX.texReady)D.push('FC_SPLAT');
  if(f.pom&&i>=2)D.push('FC_POM','FC_POM_N '+(i>=3?24:12));if(f.wear&&i>=1&&GFX.texReady)D.push('FC_WEAR');
  if(f.sss&&i>=1){D.push('FC_SSS');if(f.sss==='attr')D.push('FC_SSSA','FC_SSS_MASK vSss.x');else if(f.sss==='kit')D.push('FC_SSS_MASK (kL==4.||kL==11.?1.:(kL==5.?.35:0.))');else D.push('FC_SSS_MASK fcSkin(diffuseColor.rgb)');}
  if(f.sway)D.push('FC_SWAY');if(f.base&&!D.length)D.push('FC_BASE');return D;}
function gfxKey(f){return gfxDefs(f).join(',');}
function gfxPatch(sh,f,mat){
  const D=gfxDefs(f);if(!D.length)return;const hA=!!(mat&&mat.normalMap&&mat.bumpMap);D.push(hA?'FC_H a':'FC_H r',hA?'FC_HV (dt4.a*0.95+0.05)':'FC_HV dot(dts,vec3(0.4))',hA?'FC_DK 2.9':'FC_DK 1.65');const def=D.map(d=>'#define '+d).join('\n')+'\n';
  Object.assign(sh.uniforms,GFXU);sh.uniforms.uPom=mat&&mat.userData.uPom||{value:0.02};sh.uniforms.uPomMap=mat&&mat.userData.uPomMap||{value:1};sh.uniforms.uSssTint=mat&&mat.userData.uSssTint||{value:new THREE.Color(1,0.45,0.32)};
  let v=sh.vertexShader,fr=sh.fragmentShader;
  v=def+v.replace('#include <common>','#include <common>\n'+GFX_VS_PARS).replace('#include <project_vertex>','#include <project_vertex>\n'+GFX_VS_MAIN);
  if(f.sway)v=v.replace('#include <begin_vertex>','#include <begin_vertex>\n{float sw=fcSway;vec4 ip=vec4(0.0,0.0,0.0,1.0);\n#ifdef USE_INSTANCING\nip=instanceMatrix*ip;\n#endif\nvec3 wp=(modelMatrix*vec4(position,1.0)).xyz;transformed.x+=sin(uTime*1.7+wp.x*1.3+wp.z*0.7)*0.06*sw;transformed.z+=cos(uTime*1.3+wp.z*1.1)*0.05*sw;}');
  fr=def+fr.replace('#include <common>','#include <common>\n'+GFX_FS_PARS)
    .replace('#include <bumpmap_pars_fragment>',THREE.ShaderChunk.bumpmap_pars_fragment.replace(/texture2D\( bumpMap, vBumpMapUv/g,'texture2D( bumpMap, gUvB'))
    .replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replace(/vNormalMapUv/g,'gUvB'))
    .replace(/void main\(\) \{/,'void main() {\n#ifdef USE_BUMPMAP\ngUvB=vBumpMapUv;\n#endif\n#ifdef USE_MAP\ngUvM=vMapUv;\n#endif\n'+GFX_POM)
    .replace('#include <map_fragment>',THREE.ShaderChunk.map_fragment.replace(/vMapUv/g,'gUvM')+GFX_FLOOR)
    .replace('#include <color_fragment>','#include <color_fragment>\n'+GFX_WEAR)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n#ifdef FC_SPLAT\nroughnessFactor=mix(roughnessFactor,0.16,fcWet);\n#endif\n')
    .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+GFX_GI)
    .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+GFX_SSS);
  sh.vertexShader=v;sh.fragmentShader=fr;
}
/* attach the patch to any built-in lit material; the program cache key follows the tier so a tier change recompiles */
const GFX_HOOKED=new WeakSet();
function gfxHookMat(m,f){if(!m||m.isShaderMaterial)return m;if(GFX_HOOKED.has(m)){Object.assign(m.userData.gfxF,f);return m;}GFX_HOOKED.add(m);m.userData.gfxF=Object.assign({},f);
  const prev=m.onBeforeCompile,pk=m.customProgramCacheKey();
  m.onBeforeCompile=function(sh,r){prev.call(this,sh,r);gfxPatch(sh,this.userData.gfxF,this);};
  m.customProgramCacheKey=function(){return pk+'|fc:'+gfxKey(this.userData.gfxF);};return m;}
/* floors and walls own their whole hook (replaces the old detail hook) */
function gfxFloorMat(m){m.userData.gfxF={gi:1,floor:1,pom:1};m.userData.uPom={value:0.018};m.userData.uPomMap={value:2/N};
  m.onBeforeCompile=function(sh){gfxPatch(sh,this.userData.gfxF,this);};m.customProgramCacheKey=function(){return 'floor|'+gfxKey(this.userData.gfxF);};return m;}
function gfxWallMat(m){m.userData.gfxF={gi:1,pom:1,wear:1};m.userData.uPom={value:0.012};m.userData.uPomMap={value:1};
  m.onBeforeCompile=function(sh){gfxPatch(sh,this.userData.gfxF,this);};m.customProgramCacheKey=function(){return 'wall|'+gfxKey(this.userData.gfxF);};return m;}
function gfxMarkMaterials(){if(!scene)return;const seen=new Set();scene.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];for(const m of ms){if(seen.has(m))continue;seen.add(m);if(m.userData&&(m.userData.gfxF||m.userData.kitGame||m.onBeforeCompile===rimHook))m.needsUpdate=true;}});
  for(const m of [MAT.model,MAT.propVC,ASSET.propMat])if(m)m.needsUpdate=true;}

/* ---------- per-level context: what every tile is (solid, look, unit, door / path critical, distance to walls) ---------- */
function gfxCourtyards(){const L=G.layout;if(!L||!L.units||!L.lab)return new Set();const key=(L.seed>>>0)+'|'+L.units.length+'|'+N;if(GFX.courtKey===key)return GFX.court;
  const r=mulberry32(((L.seed>>>0)^0x2c1b3c6d)>>>0),c=L.units.filter(u=>(u.kind==='combat'&&u.cells.length===4)||u.kind==='plaza');
  for(let i=c.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[c[i],c[j]]=[c[j],c[i]];}
  GFX.court=new Set(c.slice(0,Math.min(2,c.length)).map(u=>u.id));GFX.courtKey=key;return GFX.court;}
function gfxUnitAt(x,y){const L=G.layout;if(!L||!L.cellmap)return null;const gx=Math.min(L.GW-1,Math.max(0,(x/CELL)|0)),gy=Math.min(L.GW-1,Math.max(0,(y/CELL)|0)),u=L.cellmap[gy*L.GW+gx];return u>=0?L.units[u]:null;}
function gfxCourtTile(x,y){const u=gfxUnitAt(x,y);return !!u&&gfxCourtyards().has(u.id);}
function gfxCtx(kind){
  const n=N,L=G.layout,adv=kind==='adv'&&L&&L.units,solid=new Uint8Array(n*n),look=new Int8Array(n*n),theme=new Array(n*n).fill(''),court=new Uint8Array(n*n),crit=new Uint8Array(n*n),wd=new Uint8Array(n*n).fill(9);
  for(let i=0;i<n*n;i++)solid[i]=grid[i]===1?1:0;
  const fi=clamp((G.floor||1)-1,0,FLOORS.length-1),raceLook=kind==='arena'?-1:fi%LOOK.length,cs=adv?gfxCourtyards():null;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;
    if(adv){const gx=Math.min(L.GW-1,(x/CELL)|0),gy=Math.min(L.GW-1,(y/CELL)|0),c=gy*L.GW+gx,u=L.cellmap[c];look[i]=L.looks[L.regC[c]];if(u>=0){const U=L.units[u];theme[i]=(U.kind==='boss'?'boss':U.kind==='mini'?'mini':'')||String(U.theme||'');if(cs.has(U.id))court[i]=1;}}
    else{look[i]=raceLook;}}
  if(kind==='race'&&G.layout)for(const rm of roomList()){const th=rm.theme?String(rm.theme).toLowerCase():THEME_DEFAULT[fi%7][rm.c%4];for(let y=rm.gy*CELL;y<rm.gy*CELL+CELL;y++)for(let x=rm.gx*CELL;x<rm.gx*CELL+CELL;x++)if(x<n&&y<n)theme[y*n+x]=THEME_ALIAS[th]||th;}
  /* critical: doors and their approaches, stairs, spawn camps, chests, racks, fountains, arena centres, exits */
  const mark=(cx,cy,r)=>{for(let y=Math.floor(cy-r);y<=Math.ceil(cy+r);y++)for(let x=Math.floor(cx-r);x<=Math.ceil(cx+r);x++)if(x>=0&&y>=0&&x<n&&y<n&&(x+0.5-cx)**2+(y+0.5-cy)**2<=r*r)crit[y*n+x]=1;};
  for(const d of G.doorTiles||[])mark(d.t%n+0.5,((d.t/n)|0)+0.5,2.3);
  if(adv){for(const e of L.edges||[])for(const [x,y] of e.tiles)mark(x+0.5,y+0.5,1.6);
    for(const k of ['chests','racks','fountains'])for(const p of L[k]||[])mark(p.x/T,p.y/T,2);
    for(const u of L.units){if(u.kind==='camp')mark(u.x/T,u.y/T,3.2);if(u.kind==='boss'||u.kind==='mini')mark(u.x/T,u.y/T,3);if(u.kind==='stairs')mark(u.x/T,u.y/T,4.5);}
    if(L.stairs){const st=stairTiles(L.stairs);for(const t of st.set)mark(t%n+0.5,((t/n)|0)+0.5,1.5);}}
  for(const h of G.heroes||[])if(h.sx!=null)mark(h.sx/T,h.sy/T,2);
  if(kind==='race'&&G.layout&&G.layout.centers)for(let k=0;k<4;k++)for(const c of G.layout.centers){const [x,y]=rotPt(c.x,c.y,k);mark(x/T,y/T,1.2);}
  /* wall distance (chebyshev), for wall-hugging clutter */
  const q=[];for(let i=0;i<n*n;i++)if(solid[i]){wd[i]=0;q.push(i);}
  for(let h=0;h<q.length;h++){const i=q[h],x=i%n,y=(i/n)|0,d=wd[i]+1;if(d>6)continue;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=n||Y>=n)continue;const j=Y*n+X;if(wd[j]>d){wd[j]=d;q.push(j);}}}
  const props=new Uint8Array(n*n);if(L&&L.props)for(const p of L.props){const x=Math.floor(p.x/T),y=Math.floor(p.y/T);if(x>=0&&y>=0&&x<n&&y<n)props[y*n+x]=1;}
  for(const t of torchList){const x=Math.floor(t.x),y=Math.floor(t.z);if(x>=0&&y>=0&&x<n&&y<n)props[y*n+x]=1;}
  const F=kind==='arena'?null:FLOORS[fi];
  return {kind,n,solid,look,theme,court,crit,wd,props,torchCol:new THREE.Color(F?F.torch:'#ffb347'),fdeco:i=>look[i]>=0?LOOK[look[i]].fdeco:'',wallCol:i=>new THREE.Color(adv?RF_wall(look[i]):(F?F.wall:'#8a7a5a'))};
}
function RF_wall(lk){return (FLOORS[lk]||FLOORS[0]).wall;}
/* ---------- texture splatting weights: R moss / grass, G dirt / ash / scorch, B wetness, A frost (2 texels per tile, from fBm + region data) ---------- */
function gfxSplat(C){
  const n=C.n,R=2,W=n*R,d=new Uint8Array(W*W*4),s=(G.seed>>>0)%9973;
  for(let zz=0;zz<W;zz++)for(let xx=0;xx<W;xx++){const x=(xx+0.5)/R,z=(zz+0.5)/R,tx=Math.min(n-1,x|0),tz=Math.min(n-1,z|0),i=tz*n+tx,o=(zz*W+xx)*4;
    if(C.solid[i])continue;
    const n1=gfxFbm(x*0.16,z*0.16,4096,s+1,4),n2=gfxFbm(x*0.27+9,z*0.27,4096,s+2,3),n3=gfxFbm(x*0.21,z*0.21+5,4096,s+3,4),fd=C.fdeco(i),th=C.theme[i],w=C.wd[i];
    let m=0,g=0.1*gfxSm(0.45,0.75,n2),b=0,a=0;const near=w<=1?1:(w===2?0.45:0);
    if(fd==='moss'){m=gfxSm(0.42,0.7,n1)*0.85+near*0.45;}
    else if(fd==='puddle'){b=gfxSm(0.56,0.7,n3)*0.95;m=gfxSm(0.6,0.8,n1)*0.5+near*0.35;}
    else if(fd==='ember'){g=Math.max(g,gfxSm(0.45,0.7,n2)*0.75);}
    else if(fd==='bones'){g=Math.max(g,gfxSm(0.5,0.75,n2)*0.5);}
    else if(fd==='frost'){a=gfxSm(0.45,0.72,n1)*0.85+near*0.5;b=gfxSm(0.66,0.8,n3)*0.5;}
    else if(fd==='ash'){g=Math.max(g,0.35+gfxSm(0.35,0.7,n2)*0.55);}
    else if(fd==='gold'){g=Math.max(g,gfxSm(0.6,0.8,n2)*0.3);}
    if(th==='flooded'||th==='sewer'||th==='cistern')b=Math.max(b,gfxSm(0.4,0.6,n3)*0.9+near*0.3);
    if(th==='forge'||th==='smithy')g=Math.max(g,0.3+gfxSm(0.4,0.7,n2)*0.5);
    if(th==='boss'||th==='mini')g=Math.max(g,gfxSm(0.5,0.8,n2)*0.55*(w<=3?1:0.4));
    if(C.court[i]){m=Math.max(m,0.55+gfxSm(0.3,0.7,n1)*0.5);g=Math.max(g,gfxSm(0.55,0.75,n2)*0.6);}
    d[o]=gfxSat(m)*255;d[o+1]=gfxSat(g)*255;d[o+2]=gfxSat(b)*255;d[o+3]=gfxSat(a)*255;}
  gfxBlur(d,W,1);return gfxLevelTex(d,W);
}
function gfxBlur(d,W,passes){const t=new Float32Array(d.length);for(let p=0;p<passes;p++){for(let y=0;y<W;y++)for(let x=0;x<W;x++)for(let c=0;c<4;c++){let s=0,k=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const X=x+i,Y=y+j;if(X<0||Y<0||X>=W||Y>=W)continue;const wgt=(i||j)?1:2;s+=d[(Y*W+X)*4+c]*wgt;k+=wgt;}t[(y*W+x)*4+c]=s/k;}for(let i=0;i<d.length;i++)d[i]=t[i];}}
function gfxLevelTex(d,W){const t=new THREE.DataTexture(d,W,W,THREE.RGBAFormat);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearFilter;t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.needsUpdate=true;return t;}
/* ---------- baked global illumination: per-texel openness AO (12 rays) + one bounce of every torch, brazier and glowing pool (with line of sight) ---------- */
function gfxGI(C,extra){
  const n=C.n,R=2,W=n*R,ao=new Float32Array(W*W),acc=new Float32Array(W*W*3),S=C.solid,sol=(x,z)=>{const X=Math.floor(x),Z=Math.floor(z);return X<0||Z<0||X>=n||Z>=n||S[Z*n+X]===1;};
  const dirs=[];for(let k=0;k<12;k++){const a=k/12*Math.PI*2;dirs.push([Math.cos(a),Math.sin(a)]);}
  for(let zz=0;zz<W;zz++)for(let xx=0;xx<W;xx++){const x=(xx+0.5)/R,z=(zz+0.5)/R;if(sol(x,z)){ao[zz*W+xx]=-1;continue;}let occ=0;
    for(const [dx,dz] of dirs){for(let s=1;s<=6;s++){const d=s*0.42;if(sol(x+dx*d,z+dz*d)){occ+=1-(d-0.42)/2.52;break;}}}
    ao[zz*W+xx]=1-0.62*Math.min(1,occ/12*1.6);}
  const lights=[];for(const t of torchList){const lx=(t.stand?t.x:t.fx)+t.dx*0.55,lz=(t.stand?t.z:t.fz)+t.dy*0.55;lights.push([lx,lz,t.col||C.torchCol,t.big||t.brazier?1.35:1]);}
  for(const e of extra||[])lights.push(e);
  const col=new THREE.Color();
  for(const [lx,lz,c,I] of lights){col.set(c);const r=6.5,x0=Math.max(0,Math.floor((lx-r)*R)),x1=Math.min(W-1,Math.ceil((lx+r)*R)),z0=Math.max(0,Math.floor((lz-r)*R)),z1=Math.min(W-1,Math.ceil((lz+r)*R)),own=Math.floor(lz)*n+Math.floor(lx);
    for(let zz=z0;zz<=z1;zz++)for(let xx=x0;xx<=x1;xx++){const o=zz*W+xx;if(ao[o]<0)continue;const x=(xx+0.5)/R,z=(zz+0.5)/R,d=Math.hypot(x-lx,z-lz);if(d>r)continue;
      let vis=1;const st=Math.ceil(d/0.35);for(let s=1;s<st;s++){const f=s/st,px=lx+(x-lx)*f,pz=lz+(z-lz)*f,X=Math.floor(px),Z=Math.floor(pz);if(X<0||Z<0||X>=n||Z>=n)continue;const ti=Z*n+X;if(S[ti]===1&&ti!==own){vis=0;break;}}
      if(!vis)continue;const k=I/(1+0.28*d*d)*(1-gfxSm(r-2,r,d));acc[o*3]+=col.r*k;acc[o*3+1]+=col.g*k;acc[o*3+2]+=col.b*k;}}
  /* walls take the light and openness of the floor in front of them */
  const d=new Uint8Array(W*W*4);
  for(let o=0;o<W*W;o++){let a=ao[o],r=acc[o*3],g=acc[o*3+1],b=acc[o*3+2];
    if(a<0){const xx=o%W,zz=(o/W)|0;let k=0;a=0;r=g=b=0;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const X=xx+i,Z=zz+j;if(X<0||Z<0||X>=W||Z>=W)continue;const p=Z*W+X;if(ao[p]<0)continue;a+=ao[p];r+=acc[p*3];g+=acc[p*3+1];b+=acc[p*3+2];k++;}
      if(k){a/=k;r/=k;g/=k;b/=k;}else{a=0.6;}}
    d[o*4]=Math.sqrt(gfxSat(r*0.42))*255;d[o*4+1]=Math.sqrt(gfxSat(g*0.42))*255;d[o*4+2]=Math.sqrt(gfxSat(b*0.42))*255;d[o*4+3]=gfxSat(a)*255;}
  gfxBlur(d,W,1);return gfxLevelTex(d,W);
}
/* region texture for the particles: look index per cell (7 = an open courtyard: falling leaves) */
function gfxRegionTex(C){const L=G.layout;let W=1,d;
  if(C.kind==='adv'&&L&&L.regC){W=L.GW;d=new Uint8Array(W*W*4);const cs=gfxCourtyards();for(let c=0;c<W*W;c++){const u=L.cellmap[c];d[c*4]=(u>=0&&cs.has(u))?7:L.looks[L.regC[c]];d[c*4+3]=255;}}
  else{d=new Uint8Array(4);d[0]=C.look[0]<0?8:C.look[0];d[3]=255;}
  const t=new THREE.DataTexture(d,W,W,THREE.RGBAFormat);t.magFilter=t.minFilter=THREE.NearestFilter;t.needsUpdate=true;return t;}

/* ---------- decoration plan (tier independent, deterministic from the seed); each item carries a rank so tiers keep a stable subset ---------- */
function gfxPlan(C){
  const n=C.n,rng=mulberry32(((G.seed>>>0)^0x9e3779b9)>>>0),P={decals:[],webs:[],clutter:[],foliage:[],ivy:[],trees:[],roots:[],pools:[],lava:[],arenas:[],moon:[]};
  const S=C.solid,isS=(x,y)=>x<0||y<0||x>=n||y>=n||S[y*n+x]===1,idx=(x,y)=>Math.floor(y)*n+Math.floor(x),flo=(x,y)=>!isS(Math.floor(x),Math.floor(y));
  const stairS=G.layout&&G.layout.stairs&&C.kind==='adv'?stairTiles(G.layout.stairs).set:null,onStair=(x,y)=>stairS&&stairS.has(idx(x,y));
  const hash=(x,y,k)=>gfxHash(x,y,((G.seed>>>0)%100003)+k);
  /* 1. floor decals: Poisson spacing 1.9 tiles, never on doorways or the stairs */
  for(const [x,y] of gfxPoisson(n,n,1.9,rng,(x,y)=>flo(x,y)&&!onStair(x,y)&&!(C.crit[idx(x,y)]&&C.wd[idx(x,y)]>1))){
    const i=idx(x,y),fd=C.fdeco(i),th=C.theme[i],r=rng(),cr=C.crit[i];let t;
    if(C.court[i])t=r<0.5?7:(r<0.8?1:2);
    else if(fd==='moss')t=r<0.45?1:(r<0.7?0:2);
    else if(fd==='puddle'||th==='flooded')t=r<0.42?3:(r<0.65?2:(r<0.75&&!cr?5:0));
    else if(fd==='ember'||th==='forge')t=r<0.5?6:(r<0.85?0:2);
    else if(fd==='ash')t=r<0.3?6:(r<0.7?2:0);
    else t=r<0.42?0:(r<0.85?2:(r<0.93?3:(cr?2:5)));
    const s=t===5?0.95:t===0?1.2+rng()*1.1:t===3?1.0+rng()*1.2:1.4+rng()*1.4;
    P.decals.push({x,y,t,s,rot:t===5?Math.floor(rng()*4)*Math.PI/2:rng()*6.283,a:0.55+rng()*0.45,rank:rng()});}
  /* 2. cobwebs in the upper inside corners */
  for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){if(isS(x,y))continue;const i=y*n+x;if(C.crit[i])continue;
    for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){if(isS(x+dx,y)&&isS(x,y+dy)&&hash(x*2+(dx>0),y*2+(dy>0),5)<0.34)P.webs.push({x:x+0.5+dx*0.5,y:y+0.5+dy*0.5,dx,dy,s:0.7+hash(x,y,6)*0.6,rank:hash(x,y,7)});}}
  /* 3. wall-hugging clutter (displaced rubble, mushrooms, crystals, wax candles), never on critical tiles or existing props */
  for(const [x,y] of gfxPoisson(n,n,1.35,rng,(x,y)=>{const i=idx(x,y);return flo(x,y)&&C.wd[i]===1&&!C.crit[i]&&!C.props[i]&&!onStair(x,y);})){
    const i=idx(x,y),fd=C.fdeco(i),th=C.theme[i],r=rng();let t=null;
    if(C.court[i]||fd==='moss')t=r<0.55?'shroom':(r<0.75?'rubble':null);
    else if(fd==='puddle'||th==='flooded')t=r<0.45?'shroom':(r<0.65?'rubble':null);
    else if(fd==='frost')t=r<0.5?'crystal':(r<0.7?'rubble':null);
    else if(fd==='gold')t=r<0.35?'crystal':(r<0.55?'candle':null);
    else if(fd==='ember'||fd==='ash'||th==='forge')t=r<0.6?'rubble':null;
    else if(fd==='bones'||th==='crypt'||th==='shrine'||th==='ossuary')t=r<0.35?'candle':(r<0.6?'rubble':null);
    else t=r<0.4?'rubble':(r<0.5?'shroom':null);
    if(th==='boss'||th==='mini')t=r<0.7?'rubble':null;
    if(!t)continue;
    /* push it against the wall it hugs */
    let wx=0,wy=0;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(isS(Math.floor(x)+dx,Math.floor(y)+dy)){wx+=dx;wy+=dy;}
    const px=Math.floor(x)+0.5+wx*0.28+(rng()-0.5)*0.3,py=Math.floor(y)+0.5+wy*0.28+(rng()-0.5)*0.3;
    P.clutter.push({x:px,y:py,t,s:0.6+rng()*0.6,rot:rng()*6.283,lk:C.look[i],rank:rng()});}
  /* 4. foliage: grass and ferns at the wall feet of courtyards and mossy halls; ivy and roots hanging down the wall faces */
  for(const [x,y] of gfxPoisson(n,n,0.75,rng,(x,y)=>{const i=idx(x,y);return flo(x,y)&&!C.crit[i]&&!onStair(x,y)&&((C.court[i]&&C.wd[i]<=2)||(C.fdeco(i)==='moss'&&C.wd[i]===1&&hash(Math.floor(x),Math.floor(y),9)<0.5));}))
    P.foliage.push({x,y,t:rng()<0.6?0:1,s:0.5+rng()*0.45,rot:rng()*3.14,rank:rng()});
  for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){if(!isS(x,y))continue;
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const fx=x+dx,fy=y+dy;if(isS(fx,fy))continue;const i=fy*n+fx,green=C.court[i]||C.fdeco(i)==='moss'||(C.fdeco(i)==='puddle'&&hash(x,y,13)<0.4);if(!green)continue;
      const h=hash(x*4+dx+1,y*4+dy+1,11);if(h<(C.court[i]?0.4:0.13))P.ivy.push({x:x+0.5+dx*0.5,y:y+0.5+dy*0.5,dx,dy,s:0.8+hash(x,y,12)*0.6,rank:hash(x,y,14)});
      else if(h>(C.court[i]?0.8:0.93)&&!C.crit[i])P.roots.push({x:x+0.5+dx*0.5,y:y+0.5+dy*0.5,dx,dy,seed:(h*1e6)|0,rank:hash(x,y,15)});}}
  /* 5. fractal trees: growing out of the courtyard pillars, and out of the walls around courtyards (branches overhang, nothing blocks) */
  if(C.kind==='adv'){const cs=gfxCourtyards();for(const u of G.layout.units){if(!cs.has(u.id))continue;
    for(let y=u.by0;y<=u.by1;y++)for(let x=u.bx0;x<=u.bx1;x++)if(isS(x,y)&&!isS(x-1,y)&&!isS(x+1,y)&&!isS(x,y-1)&&!isS(x,y+1))P.trees.push({x:x+0.5,y:y+0.5,s:1.05+rng()*0.3,v:Math.floor(rng()*3),rot:rng()*6.28,rank:0});
    const ring=[];for(let y=u.by0-1;y<=u.by1+1;y++)for(let x=u.bx0-1;x<=u.bx1+1;x++){if(!isS(x,y))continue;let f=0;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(!isS(x+dx,y+dy)&&!C.crit[(y+dy)*n+x+dx])f++;if(f===1)ring.push([x,y]);}
    for(let i=ring.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[ring[i],ring[j]]=[ring[j],ring[i]];}
    const pick=[];for(const [x,y] of ring){if(pick.length>=4)break;if(pick.every(([a,b])=>Math.hypot(a-x,b-y)>5))pick.push([x,y]);}
    for(const [x,y] of pick)P.trees.push({x:x+0.5,y:y+0.5,s:1.25+rng()*0.35,v:Math.floor(rng()*3),rot:rng()*6.28,rank:rng()*0.5});
    P.moon.push({x:u.x/T,z:u.y/T,w:3.2,h:11,c:'#9fb8e8',k:0.75});}}
  /* 6. pools: sludge in drowned corners, lava seeping into forge / ember corners (glow feeds the baked GI) */
  for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){if(isS(x,y))continue;const i=y*n+x;if(C.crit[i]||C.props[i])continue;const fd=C.fdeco(i),th=C.theme[i];
    let corner=null;for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]])if(isS(x+dx,y)&&isS(x,y+dy)){corner=[dx,dy];break;}if(!corner)continue;const h=hash(x,y,21);
    if((fd==='puddle'||th==='flooded')&&h<0.3)P.pools.push({x:x+0.5+corner[0]*0.2,y:y+0.5+corner[1]*0.2,r:0.7+hash(x,y,22)*0.5,c:'#3d5a2c',round:1,sludge:1});
    else if((fd==='ember'||th==='forge')&&h<0.32)P.lava.push({x:x+0.5+corner[0]*0.22,y:y+0.5+corner[1]*0.22,r:0.6+hash(x,y,23)*0.45});}
  /* 7. arenas with a displaced flagstone ring */
  if(C.kind==='adv')for(const u of G.layout.units){if(u.kind==='boss')P.arenas.push({x:u.x/T,y:u.y/T,r0:7.4,r1:11.6});else if(u.kind==='mini')P.arenas.push({x:u.x/T,y:u.y/T,r0:4.6,r1:7.0});}
  else if(C.kind==='arena')P.arenas.push({x:N/2,y:N/2,r0:5.4,r1:8.6});
  /* 8. flooded water (from the room dressing) */
  P.waters=GFX.waters.slice();
  return P;
}
/* ---------- fractal trees and roots: recursive branching (an L-system without the strings), tapered 6-sided tubes, merged ---------- */
const GFX_TREES=[];
function gfxTube(gb,a,b,r0,r1,col,v0,v1,sides){const ax=new THREE.Vector3().subVectors(b,a),L=ax.length();ax.normalize();
  const up=Math.abs(ax.y)<0.95?new THREE.Vector3(0,1,0):new THREE.Vector3(1,0,0),u=new THREE.Vector3().crossVectors(ax,up).normalize(),w=new THREE.Vector3().crossVectors(ax,u);
  const base=gb.count();for(let k=0;k<=sides;k++){const t=k/sides*Math.PI*2,c=Math.cos(t),s=Math.sin(t);
    for(const [p,r,v] of [[a,r0,v0],[b,r1,v1]]){const nx=u.x*c+w.x*s,ny=u.y*c+w.y*s,nz=u.z*c+w.z*s;gb.v(p.x+nx*r,p.y+ny*r,p.z+nz*r,nx,ny,nz,k/sides,v,col[0],col[1],col[2],1);}}
  for(let k=0;k<sides;k++){const i=base+k*2;gb.tri(i,i+2,i+1);gb.tri(i+1,i+2,i+3);}return L;}
class GfxGB{constructor(){this.p=[];this.n=[];this.u=[];this.c=[];this.i=[];this.x={};}
  count(){return this.p.length/3;}
  v(px,py,pz,nx,ny,nz,u,v,r,g,b,a,ex){this.p.push(px,py,pz);this.n.push(nx,ny,nz);this.u.push(u,v);this.c.push(r,g,b,a==null?1:a);if(ex)for(const k in ex)(this.x[k]=this.x[k]||[]).push(...ex[k]);return this.count()-1;}
  tri(a,b,c){this.i.push(a,b,c);}
  quad(P,N2,UV,col,ex){const b=this.count();for(let k=0;k<4;k++)this.v(P[k][0],P[k][1],P[k][2],N2[0],N2[1],N2[2],UV[k][0],UV[k][1],col[0],col[1],col[2],col[3],ex);this.tri(b,b+1,b+2);this.tri(b,b+2,b+3);}
  add(o,m4,col,ex){const P=o.p,N0=o.n,v=new THREE.Vector3(),nm=new THREE.Matrix3().getNormalMatrix(m4),b=this.count();
    for(let k=0;k<P.length/3;k++){v.set(P[k*3],P[k*3+1],P[k*3+2]).applyMatrix4(m4);const px=v.x,py=v.y,pz=v.z;v.set(N0[k*3],N0[k*3+1],N0[k*3+2]).applyMatrix3(nm).normalize();
      this.v(px,py,pz,v.x,v.y,v.z,o.u[k*2],o.u[k*2+1],o.c[k*4]*col[0],o.c[k*4+1]*col[1],o.c[k*4+2]*col[2],o.c[k*4+3],ex);}
    for(const i of o.i)this.i.push(b+i);}
  build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,4));
    for(const k in this.x)g.setAttribute(k,new THREE.Float32BufferAttribute(this.x[k],this.x[k].length/this.count()));g.setIndex(this.i);g.computeBoundingSphere();return g;}}
function gfxTreeParts(seed,kind){
  const r=mulberry32(seed),gb=new GfxGB(),V3=THREE.Vector3,maxD=kind==='root'?3:5,tips=[];
  const grow=(p,dir,len,rad,depth,v)=>{const segs=depth<2?3:2;let cur=p.clone(),d=dir.clone();
    for(let i=0;i<segs;i++){const nd=d.clone().add(new V3((r()-0.5)*0.55,(r()-0.5)*0.3,(r()-0.5)*0.55));if(kind==='root'){nd.z=Math.max(-0.05,Math.min(0.08,nd.z));nd.y=Math.min(nd.y,-0.25);}nd.normalize();
      const np=cur.clone().addScaledVector(nd,len/segs),ra=rad*(1-i/segs*0.3),rb=rad*(1-(i+1)/segs*0.3),shade=0.55+0.45*Math.min(1,depth/maxD)+(r()-0.5)*0.1;
      const vv=gfxTube(gb,cur,np,ra,rb,[shade,shade*0.96,shade*0.92],v,v+len/segs*0.6,depth<2?7:5);v+=len/segs*0.6;cur=np;d=nd;}
    if(depth>=maxD||rad<0.016){tips.push(cur.clone());return;}
    const kids=depth===0?3:(r()<0.55?2:3),base=r()*6.28;
    for(let k=0;k<kids;k++){const ang=base+k/kids*6.28+(r()-0.5)*0.8,tilt=kind==='root'?0.6+r()*0.5:0.45+r()*0.55+depth*0.08;
      let kd=new V3(Math.cos(ang)*Math.sin(tilt),Math.cos(tilt),Math.sin(ang)*Math.sin(tilt));if(kind==='root')kd=new V3(Math.cos(ang)*0.9,-0.7-r()*0.4,0.03);
      kd.lerp(d,kind==='root'?0.4:0.3).normalize();if(kind!=='root'&&depth>=2)kd.y-=0.12*(depth-1);kd.normalize();
      grow(cur,kd,len*(0.64+r()*0.16),rad*(0.56+r()*0.1),depth+1,v);}};
  if(kind==='root'){for(let k=0;k<3;k++)grow(new V3((k-1)*0.35+(r()-0.5)*0.2,0,0),new V3((r()-0.5)*0.6,-1,0).normalize(),0.75+r()*0.35,0.055,1,0);}
  else{/* root flare at the base, then the trunk */for(let k=0;k<5;k++){const a=k/5*6.28+r()*0.5;gfxTube(gb,new V3(Math.cos(a)*0.55,-0.08,Math.sin(a)*0.55),new V3(Math.cos(a)*0.08,0.45,Math.sin(a)*0.08),0.07,0.12,[0.5,0.48,0.45],0,0.4,5);}
    grow(new V3(0,0,0),new V3((r()-0.5)*0.25,1,(r()-0.5)*0.25).normalize(),1.25,0.2,0,0);}
  return {p:gb.p,n:gb.n,u:gb.u,c:gb.c,i:gb.i,tips};
}
function gfxTreeVariant(v,kind){const k=kind+v;if(!GFX_TREES[k])GFX_TREES[k]=gfxTreeParts(1000+v*77+(kind==='root'?5000:0),kind);return GFX_TREES[k];}

/* ---------- builders ---------- */
const GFX_DENS={decals:[0.5,0.8,1,1],webs:[0.45,0.8,1,1],clutter:[0.45,0.75,1,1],foliage:[0.4,0.7,1,1],ivy:[0.5,0.8,1,1],roots:[0.6,1,1,1],trees:[1,1,1,1]};
const gfxDen=(k)=>GFX_DENS[k][gfxI()];
function gfxPartsFromGeo(geo,col){const g=geo.index?geo:geo,P=g.attributes.position,Nn=g.attributes.normal,U=g.attributes.uv,o={p:Array.from(P.array),n:Array.from(Nn.array),u:U?Array.from(U.array):new Array(P.count*2).fill(0),c:[],i:g.index?Array.from(g.index.array):[...Array(P.count).keys()]};
  for(let k=0;k<P.count;k++)o.c.push(col[0],col[1],col[2],1);return o;}
function gfxMat(opts,f){const m=litMat(opts);return gfxHookMat(m,f||{gi:1});}
function gfxAdd(mesh,order){mesh.frustumCulled=false;mesh.userData.gfx=1;if(order!=null)mesh.renderOrder=order;GFX.group.add(mesh);return mesh;}
/* decals + cobwebs: one merged mesh, one draw call */
function gfxDecals(P){
  const gb=new GfxGB(),cell=t=>{const cx=t%4,cy=(t/4)|0,e=1.5/1024,ev=1.5/512;return [cx/4+e,1-(cy+1)/2+ev,(cx+1)/4-e,1-cy/2-ev];},dD=gfxDen('decals'),dW=gfxDen('webs');let k=0;
  for(const d of P.decals){if(d.rank>dD)continue;const [u0,v0,u1,v1]=cell(d.t),c=Math.cos(d.rot),s=Math.sin(d.rot),h=d.s/2,y=0.009+(k++%9)*0.0009;
    const Q=[[-h,-h],[-h,h],[h,h],[h,-h]].map(([a,b])=>[d.x+a*c-b*s,y,d.y+a*s+b*c]);gb.quad(Q,[0,1,0],[[u0,v1],[u0,v0],[u1,v0],[u1,v1]],[1,1,1,d.a]);}
  for(const w of P.webs){if(w.rank>dW)continue;const H0=WALL_H-0.03,s=w.s,O=[w.x,H0,w.y],A=[w.x,H0,w.y-w.dy*s],B=[w.x-w.dx*s,H0,w.y],D=[w.x-w.dx*s*0.55,H0-s*0.75,w.y-w.dy*s*0.55];
    const [u0,v0,u1,v1]=cell(4),nn=new THREE.Vector3(-w.dx,-0.5,-w.dy).normalize();gb.quad([O,A,D,B],[nn.x,nn.y,nn.z],[[u0,v1],[u1,v1],[u1,v0],[u0,v0]],[0.8,0.8,0.82,0.9]);}
  if(!gb.count())return;
  const m=gfxMat({map:gfxTex('decals'),transparent:true,depthWrite:false,vertexColors:true,side:THREE.DoubleSide,roughness:0.62,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  gfxAdd(new THREE.Mesh(gb.build(),m),1);
}
/* flow-mapped water and sludge (all tiers): two-phase flow of the turbulence texture, normals from its gradient, ragged alpha edges */
const GFX_WATER_V=`attribute vec3 fcLocal;varying vec3 vLoc;`,GFX_WATER_F=`uniform sampler2D uFlow;uniform float uTime;varying vec3 vLoc;vec3 fcWN=vec3(0.0,1.0,0.0);`;
function gfxWaterHook(sh){
  sh.uniforms.uFlow=GFXU.uFlow;sh.uniforms.uTime=GFXU.uTime;sh.uniforms.uTurb=GFXU.uTurb;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+GFX_WATER_V).replace('#include <project_vertex>','#include <project_vertex>\nvLoc=fcLocal;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+GFX_WATER_F)
    .replace('#include <color_fragment>',`#include <color_fragment>
{vec2 p=vGW.xz;vec2 fl=(texture2D(uFlow,p*0.07).rg*2.0-1.0)*0.7;float ph=uTime*0.2,f0=fract(ph),f1=fract(ph+0.5),wg=abs(f0-0.5)*2.0;
 vec2 q0=p*0.5-fl*f0,q1=p*0.5-fl*f1+vec2(0.37,0.21);float e=0.02;
 float a0=texture2D(uTurb,q0).g,a1=texture2D(uTurb,q1).g,h=mix(a1,a0,wg);
 float gx=mix(texture2D(uTurb,q1+vec2(e,0.0)).g-a1,texture2D(uTurb,q0+vec2(e,0.0)).g-a0,wg)/e,gz=mix(texture2D(uTurb,q1+vec2(0.0,e)).g-a1,texture2D(uTurb,q0+vec2(0.0,e)).g-a0,wg)/e;
 fcWN=normalize(vec3(-gx*0.05,1.0,-gz*0.05));
 float n=texture2D(uTurb,p*0.23).b,m;
 if(vLoc.z>0.5){float r=length(vLoc.xy-0.5)*2.0;m=smoothstep(1.0,0.78,r+(n-0.5)*0.4);}else{float d=min(min(vLoc.x,1.0-vLoc.x),min(vLoc.y,1.0-vLoc.y));m=smoothstep(0.0,0.06,d+(n-0.5)*0.05);}
 float foam=(1.0-smoothstep(0.0,0.5,m))*smoothstep(0.45,0.65,h)+smoothstep(0.72,0.9,h)*0.25;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.45,0.52,0.5),foam*0.55);diffuseColor.a*=m*(0.82+0.18*foam);}`)
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(fcWN,0.0)).xyz);');
}
function gfxWaterMat(){const m=MOBILE?new THREE.MeshPhongMaterial({vertexColors:true,transparent:true,depthWrite:false,shininess:90,specular:0x8899aa}):new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,roughness:0.07,metalness:0.15});
  m.polygonOffset=true;m.polygonOffsetFactor=-3;m.polygonOffsetUnits=-6;m.userData.gfxF={base:1,gi:1};
  m.onBeforeCompile=function(sh){gfxPatch(sh,this.userData.gfxF,this);gfxWaterHook(sh);};m.customProgramCacheKey=function(){return 'water|'+gfxKey(this.userData.gfxF);};return m;}
function gfxWater(P){
  const gb=new GfxGB(),rect=(cx,cz,w,h,y,col,round)=>{const Q=[[cx-w/2,y,cz-h/2],[cx-w/2,y,cz+h/2],[cx+w/2,y,cz+h/2],[cx+w/2,y,cz-h/2]],L=[[0,0],[0,1],[1,1],[1,0]];
    const b=gb.count();Q.forEach((q,k)=>gb.v(q[0],q[1],q[2],0,1,0,L[k][0],L[k][1],col.r,col.g,col.b,1,{fcLocal:[L[k][0],L[k][1],round]}));gb.tri(b,b+1,b+2);gb.tri(b,b+2,b+3);};
  const c=new THREE.Color();
  for(const w of P.waters){c.set(w.c||'#1d4a50');rect(w.x,w.z,w.w||7,w.h||7,0.035,c,0);}
  for(const p of P.pools){c.set(p.c);rect(p.x,p.y,p.r*2,p.r*2,0.03,c,1);}
  if(!gb.count())return;gfxAdd(new THREE.Mesh(gb.build(),gfxWaterMat()),2);
}
/* lava: emissive flow-mapped crust (unlit, fogged); its glow is also baked into the floor GI */
const GFX_LAVA_V=`#include <common>
#include <fog_pars_vertex>
attribute vec3 fcLocal;varying vec3 vLoc;varying vec3 vW;
void main(){vLoc=fcLocal;vec3 transformed=position;vec4 mvPosition=modelViewMatrix*vec4(transformed,1.0);vW=(modelMatrix*vec4(transformed,1.0)).xyz;gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
const GFX_LAVA_F=`#include <common>
#include <fog_pars_fragment>
uniform sampler2D uFlow;uniform sampler2D uTurb;uniform float uTime;varying vec3 vLoc;varying vec3 vW;
void main(){vec2 p=vW.xz;vec2 fl=(texture2D(uFlow,p*0.09).rg*2.0-1.0)*0.5;float ph=uTime*0.08,f0=fract(ph),f1=fract(ph+0.5),wg=abs(f0-0.5)*2.0;
 float h=mix(texture2D(uTurb,p*0.7-fl*f1+0.31).r,texture2D(uTurb,p*0.7-fl*f0).r,wg);float r=length(vLoc.xy-0.5)*2.0,n=texture2D(uTurb,p*0.3).b;
 float m=smoothstep(1.0,0.75,r+(n-0.5)*0.45);float crust=smoothstep(0.28,0.5,h)*(0.35+0.65*smoothstep(0.35,0.9,r));
 vec3 hot=mix(vec3(1.0,0.32,0.05),vec3(1.0,0.82,0.35),pow(1.0-h,4.0));float pulse=0.85+0.15*sin(uTime*1.7+p.x*2.0);
 vec3 col=mix(hot*2.4*pulse,vec3(0.05,0.025,0.02),crust);gl_FragColor=vec4(col,m);
#include <fog_fragment>
}`;
function gfxLava(P){if(!P.lava.length)return;const gb=new GfxGB();
  for(const p of P.lava){const b=gb.count(),Q=[[p.x-p.r,0.025,p.y-p.r],[p.x-p.r,0.025,p.y+p.r],[p.x+p.r,0.025,p.y+p.r],[p.x+p.r,0.025,p.y-p.r]],L=[[0,0],[0,1],[1,1],[1,0]];Q.forEach((q,k)=>gb.v(q[0],q[1],q[2],0,1,0,L[k][0],L[k][1],1,1,1,1,{fcLocal:[L[k][0],L[k][1],1]}));gb.tri(b,b+1,b+2);gb.tri(b,b+2,b+3);}
  const m=new THREE.ShaderMaterial({uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),uTime:GFXU.uTime,uFlow:GFXU.uFlow,uTurb:GFXU.uTurb},vertexShader:GFX_LAVA_V,fragmentShader:GFX_LAVA_F,fog:true,transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6});
  gfxAdd(new THREE.Mesh(gb.build(),m),2);}
/* trees (on courtyard pillars and out of the surrounding walls) and roots hanging down wall faces: one merged bark mesh */
function gfxTrees(P){const gb=new GfxGB(),m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),dR=gfxDen('roots');let tips=[];
  for(const t of P.trees){const o=gfxTreeVariant(t.v,'tree');q.setFromEuler(e.set(0,t.rot,0));m4.compose(new THREE.Vector3(t.x,0,t.y),q,new THREE.Vector3(t.s,t.s*1.15,t.s));gb.add(o,m4,[0.92,0.86,0.8]);
    for(const tp of o.tips)if(tp.y>1.6)tips.push(tp.clone().applyMatrix4(m4));}
  for(const r of P.roots){if(r.rank>dR)continue;const o=gfxTreeVariant(r.seed%3,'root');q.setFromEuler(e.set(0,Math.atan2(r.dx,r.dy),0));m4.compose(new THREE.Vector3(r.x+r.dx*0.03,WALL_H+0.02,r.y+r.dy*0.03),q,new THREE.Vector3(1,1.05,1));gb.add(o,m4,[0.85,0.8,0.74]);}
  if(!gb.count())return [];
  const m=gfxMat({map:gfxTex('bark'),vertexColors:true,roughness:0.93});gfxAdd(new THREE.Mesh(gb.build(),m));
  return tips;}
/* foliage cards (grass, ferns, ivy, hanging moss): alpha-masked, translucent (SSS), swaying; one draw */
function gfxFoliage(P,tips){const gb=new GfxGB(),dF=gfxDen('foliage'),dI=gfxDen('ivy'),cellU=t=>[t/4+0.004,(t+1)/4-0.004];
  const card=(x,y,z,ax,az,w,h,t,col,sway0,sway1,hang)=>{const [u0,u1]=cellU(t),nx=-az,nz=ax,b=gb.count();
    const Ps=hang?[[x-ax*w/2,y,z-az*w/2],[x+ax*w/2,y,z+az*w/2],[x+ax*w/2,y-h,z+az*w/2],[x-ax*w/2,y-h,z-az*w/2]]:[[x-ax*w/2,y,z-az*w/2],[x+ax*w/2,y,z+az*w/2],[x+ax*w/2,y+h,z+az*w/2],[x-ax*w/2,y+h,z-az*w/2]];
    const V=hang?[1,1,0,0]:[0,0,1,1],SW=hang?[sway0,sway0,sway1,sway1]:[sway0,sway0,sway1,sway1];
    Ps.forEach((p,k)=>gb.v(p[0],p[1],p[2],nx,0.35,nz,k===0||k===3?u0:u1,V[k],col[0],col[1],col[2],1,{fcSss:[0.9,0],fcSway:[SW[k]]}));gb.tri(b,b+1,b+2);gb.tri(b,b+2,b+3);};
  for(const f of P.foliage){if(f.rank>dF)continue;const g=0.75+0.25*Math.sin(f.x*3.1+f.y),col=[0.8*g,0.95*g,0.7*g];
    for(let k=0;k<2;k++){const a=f.rot+k*Math.PI/2;card(f.x,0,f.y,Math.cos(a),Math.sin(a),f.s*0.62,f.s*(f.t?0.52:0.56),f.t,col,0,1,false);}}
  for(const v of P.ivy){if(v.rank>dI)continue;const ax=Math.abs(v.dy),az=Math.abs(v.dx),t=v.rank<0.6?2:3;card(v.x+v.dx*0.025,WALL_H-0.02,v.y+v.dy*0.025,ax,az,0.75,v.s*1.3,t,[0.75,0.85,0.7],0,0.6,true);}
  for(let i=0;i<tips.length;i+=3){const p=tips[i];card(p.x,p.y,p.z,1,0,0.45,0.9,3,[0.7,0.75,0.62],0.1,1,true);}
  if(!gb.count())return;const m=gfxMat({map:gfxTex('foliage'),alphaTest:0.42,side:THREE.DoubleSide,vertexColors:true,roughness:0.78},{gi:1,sss:'attr',sway:1});m.userData.uSssTint={value:new THREE.Color(0.7,1.0,0.45)};
  gfxAdd(new THREE.Mesh(gb.build(),m));}
/* subsurface props: mushrooms (glowing caps), crystals, wax candles: wrap lighting + back-light translucency, one draw */
function gfxSssProps(P){const gb=new GfxGB(),m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),dC=gfxDen('clutter'),low=gfxI()<1;
  const parts={stem:gfxPartsFromGeo(new THREE.CylinderGeometry(0.035,0.05,0.22,6).translate(0,0.11,0),[0.85,0.82,0.74]),cap:gfxPartsFromGeo(new THREE.SphereGeometry(0.11,8,4,0,Math.PI*2,0,Math.PI/2).scale(1,0.6,1).translate(0,0.2,0),[1,1,1]),
    crys:gfxPartsFromGeo(new THREE.OctahedronGeometry(0.1,0).scale(0.7,2.6,0.7).translate(0,0.18,0),[1,1,1]),wax:gfxPartsFromGeo(new THREE.CylinderGeometry(0.04,0.045,1,7).translate(0,0.5,0),[0.92,0.86,0.72]),flame:gfxPartsFromGeo(new THREE.ConeGeometry(0.022,0.07,5).translate(0,0.035,0),[1,0.7,0.3])};
  const put=(o,x,y,z,ry,sx,sy,sz,col,sss,glow,rx=0,rz=0)=>{q.setFromEuler(e.set(rx,ry,rz));m4.compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(sx,sy,sz));gb.add(o,m4,col,{fcSss:[sss,glow]});};
  const r=mulberry32(((G.seed>>>0)^0x51ed27)>>>0),glows=[];
  for(const c of P.clutter){if(c.rank>dC)continue;const lk=c.lk;
    if(c.t==='shroom'){const cyan=lk===1||lk===4,hue=cyan?[0.16,0.5,0.55]:[0.42,0.26,0.55];for(let k=0;k<3+Math.floor(r()*3);k++){const a=r()*6.28,d=r()*0.22,s=c.s*(0.6+r()*0.7),x=c.x+Math.cos(a)*d,z=c.y+Math.sin(a)*d,tl=(r()-0.5)*0.4;
      put(parts.stem,x,0,z,a,s,s*(0.8+r()*0.6),s,[0.5,0.45,0.4],0.2,0,tl,0);put(parts.cap,x,(s-1)*0.02,z,a,s,s,s,hue,0.25,low?0:0.05,tl,0);}glows.push([c.x,c.y,cyan?'#30a0b0':'#7050a0',0.35]);}
    else if(c.t==='crystal'){const gold=lk===6,hue=gold?[1,0.78,0.35]:[0.55,0.85,1];for(let k=0;k<4+Math.floor(r()*3);k++){const a=r()*6.28,s=c.s*(0.6+r()*0.8);put(parts.crys,c.x+Math.cos(a)*0.12,0,c.y+Math.sin(a)*0.12,a,s,s,s,hue,1,low?0.15:0.55,(r()-0.5)*0.8,(r()-0.5)*0.8);}glows.push([c.x,c.y,gold?'#c09030':'#4090c0',0.45]);}
    else if(c.t==='candle'&&!low){for(let k=0;k<3+Math.floor(r()*3);k++){const a=r()*6.28,d=r()*0.2,h=0.08+r()*0.22,x=c.x+Math.cos(a)*d,z=c.y+Math.sin(a)*d;put(parts.wax,x,0,z,0,1,h,1,[1,1,1],0.9,0.06);put(parts.flame,x,h,z,0,1,1,1,[1,1,1],0,3.2);}glows.push([c.x,c.y,'#ffb060',0.55]);}}
  if(gb.count()){const m=gfxMat({vertexColors:true,roughness:0.45},{gi:1,sss:'attr'});m.userData.uSssTint={value:new THREE.Color(1,0.7,0.5)};gfxAdd(new THREE.Mesh(gb.build(),m));}
  return glows;}
/* displaced rubble mounds (GPU displacement mapping, instanced) and displaced flagstone arena rings (tessellated, planar uv) */
function gfxRubble(P,C){const list=P.clutter.filter(c=>c.t==='rubble'&&c.rank<=gfxDen('clutter'));if(!list.length)return;const i=gfxI(),geo=new THREE.IcosahedronGeometry(1,[2,3,4,5][i]);
  const pos=geo.attributes.position,uv=geo.attributes.uv;for(let k=0;k<pos.count;k++)uv.setXY(k,pos.getX(k)*0.32+0.5,pos.getZ(k)*0.32+0.5);
  const m=gfxMat({map:gfxTex('dirt'),bumpMap:gfxTex('turb'),bumpScale:3,displacementMap:gfxTex('turb'),displacementScale:0.55,displacementBias:-0.3,roughness:0.95});
  const im=new THREE.InstancedMesh(geo,m,list.length);list.forEach((c,k)=>{const s=c.s*0.5;dummy.position.set(c.x,-0.06,c.y);dummy.rotation.set(0,c.rot,0);dummy.scale.set(s,s*0.5,s*0.8);dummy.updateMatrix();im.setMatrixAt(k,dummy.matrix);
    im.setColorAt(k,tmpC.set(RF_wall(Math.max(0,c.lk))).lerp(_white,0.35));});im.instanceMatrix.needsUpdate=true;im.instanceColor.needsUpdate=true;im.castShadow=im.receiveShadow=true;gfxAdd(im);}
function gfxArenas(P){if(!P.arenas.length)return;const seg=[48,72,96,128][gfxI()],rs=[4,6,8,10][gfxI()],geos=[];
  for(const a of P.arenas){const g=new THREE.RingGeometry(a.r0,a.r1,seg,rs).rotateX(-Math.PI/2).translate(a.x,0.012,a.y),p=g.attributes.position,uv=g.attributes.uv;for(let k=0;k<p.count;k++)uv.setXY(k,p.getX(k)*0.2,p.getZ(k)*0.2);geos.push(g);}
  const g=mergeGeometries(geos,false);const m=gfxMat({map:gfxTex('flagC'),bumpMap:gfxTex('flagH'),bumpScale:4,displacementMap:gfxTex('flagH'),displacementScale:0.07,displacementBias:-0.02,roughness:0.88});
  m.color.set(0xb8aca0);const mesh=gfxAdd(new THREE.Mesh(g,m));mesh.receiveShadow=true;}

/* ---------- GPU particles: one instanced quad buffer; motion, wrapping around each camera, region type and fading all in the vertex shader.
   Ambient particles take their kind from the region under them (dust, drips, embers, snow, ash, spores, leaves); the rest are pooled
   on the 32 emitters nearest the cameras (embers over braziers, magic at stairs and arenas, mist over water, sparks over lava). ---------- */
const GFX_PART_V=`attribute vec4 aSeed;attribute float aMode;uniform float uTime;uniform sampler2D uReg;uniform float uRegN;uniform vec4 uLook[9];uniform vec4 uEm[32];
varying vec3 vCol;varying float vA;varying vec2 vUv;varying float vSoft;
float h1(float n){return fract(sin(n)*43758.5453);}
void main(){vUv=uv;vec3 wp;vec3 col;float size;float a=1.0;vSoft=0.0;float t=uTime;
 if(aMode<0.5){float B=18.0;vec3 base=aSeed.xyz*B;vec2 c=cameraPosition.xz;
  vec2 xz=base.xz+vec2(sin(t*0.13+aSeed.w*6.28),cos(t*0.11+aSeed.x*9.0))*1.5;xz=c+mod(xz-c+B*0.5,B)-B*0.5;
  float li=floor(texture2D(uReg,xz/(uRegN*CELLF)).r*255.0+0.5);vec4 L=uLook[int(clamp(li,0.0,8.0))];float k=L.w;col=L.rgb;
  float H=3.0,y;float sp=0.0;size=0.035;
  if(k<0.5){y=mod(base.y*0.2+t*0.05*(0.5+aSeed.w),H);xz+=vec2(sin(t*0.4+aSeed.w*20.0),cos(t*0.33+aSeed.y*20.0))*0.25;a=0.5;size=0.03;}
  else if(k<1.5){y=H-mod(base.y*0.2+t*(2.5+aSeed.w*2.0),H);size=0.022;a=0.7;vSoft=1.0;}
  else if(k<2.5){y=mod(base.y*0.2+t*(0.35+aSeed.w*0.5),H);xz+=vec2(sin(t*1.3+aSeed.w*30.0),cos(t*1.1+aSeed.x*30.0))*0.18;size=0.03;a=0.9*(1.0-y/H);}
  else if(k<3.5){y=H-mod(base.y*0.2+t*(0.4+aSeed.w*0.3),H);xz+=vec2(sin(t*0.9+aSeed.w*12.0),cos(t*0.7+aSeed.x*12.0))*0.35;size=0.035;a=0.8;}
  else if(k<4.5){y=H-mod(base.y*0.2+t*(0.18+aSeed.w*0.15),H);xz+=vec2(sin(t*0.5+aSeed.w*9.0),cos(t*0.45+aSeed.y*9.0))*0.4;size=0.04;a=0.55;vSoft=1.0;}
  else if(k<5.5){y=mod(base.y*0.2+t*0.08,H);xz+=vec2(sin(t*0.6+aSeed.w*14.0),cos(t*0.5+aSeed.x*14.0))*0.3;size=0.028;a=0.8;}
  else{y=H+0.6-mod(base.y*0.25+t*(0.35+aSeed.w*0.2),H+0.6);xz+=vec2(sin(t*0.8+aSeed.w*7.0),cos(t*0.6+aSeed.x*7.0))*0.6;size=0.045;a=step(aSeed.w,0.4);vSoft=1.0;}
  a*=smoothstep(0.0,0.4,y)*smoothstep(H,H-0.5,y);wp=vec3(xz.x,y,xz.y);
 }else{vec4 E=uEm[int(aSeed.w*31.99)];float k=E.w;if(k<0.0){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
  float life=k<0.5?1.6:(k<1.5?2.4:(k<2.5?4.0:1.2));float f=fract(t/life+aSeed.x);
  if(k<0.5){wp=E.xyz+vec3((aSeed.y-0.5)*0.25+sin(t*3.0+aSeed.z*20.0)*0.06*f,f*1.6,(aSeed.z-0.5)*0.25);col=mix(vec3(1.0,0.75,0.35),vec3(1.0,0.3,0.05),f)*2.2;size=0.025*(1.0-f*0.5);a=1.0-f;}
  else if(k<1.5){float an=aSeed.y*6.28+t*(0.6+aSeed.z);float r=0.4+aSeed.z*1.1;wp=E.xyz+vec3(cos(an)*r,f*2.2,sin(an)*r);col=vec3(0.45,0.7,1.6);size=0.03;a=sin(f*3.1416);}
  else if(k<2.5){wp=E.xyz+vec3((aSeed.y-0.5)*5.0,0.05+f*0.35,(aSeed.z-0.5)*5.0);col=vec3(0.16,0.2,0.22);size=0.3+f*0.4;a=0.1*sin(f*3.1416)*step(aSeed.z*7.0-floor(aSeed.z*7.0),0.4);vSoft=1.0;}
  else{wp=E.xyz+vec3((aSeed.y-0.5)*0.6,f*0.9,(aSeed.z-0.5)*0.6);col=vec3(1.0,0.5,0.1)*2.5;size=0.02;a=1.0-f;}
 }
 vec4 mv=viewMatrix*vec4(wp,1.0);float dist=-mv.z;mv.xy+=position.xy*size*(1.0+dist*0.02);a*=smoothstep(0.25,0.9,dist)*(1.0-smoothstep(11.0,15.0,dist));vCol=col;vA=a;gl_Position=projectionMatrix*mv;}`;
const GFX_PART_F=`varying vec3 vCol;varying float vA;varying vec2 vUv;varying float vSoft;
void main(){float d=length(vUv-0.5)*2.0;float m=1.0-smoothstep(0.2,1.0,d);m*=m;if(m*vA<0.004)discard;
 gl_FragColor=vec4(vCol*m*vA,m*vA*vSoft*0.85);}`;
function gfxParticles(C,P){
  const cnt=[300,800,1400,2000][gfxI()],ne=Math.round(cnt*0.3),base=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();
  g.index=base.index;g.setAttribute('position',base.attributes.position);g.setAttribute('uv',base.attributes.uv);
  const r=mulberry32(4711),seed=new Float32Array(cnt*4),mode=new Float32Array(cnt);for(let i=0;i<cnt;i++){seed.set([r(),r(),r(),r()],i*4);mode[i]=i<ne?1:0;}
  g.setAttribute('aSeed',new THREE.InstancedBufferAttribute(seed,4));g.setAttribute('aMode',new THREE.InstancedBufferAttribute(mode,1));g.instanceCount=cnt;
  const looks=[];for(let i=0;i<7;i++){const Lk=LOOK[i],k={dust:0,drip:1,ember:2,snow:3,ash:4}[Lk.motes];const c=new THREE.Color(Lk.moteCol).multiplyScalar(Lk.motes==='dust'?0.55:(Lk.motes==='drip'?0.7:1.1));looks.push(new THREE.Vector4(c.r,c.g,c.b,k!=null?k:0));}
  looks[0].w=5;looks[0].set(0.55,0.8,0.45,5);/* mossy regions drift with pale spores */
  looks.push(new THREE.Vector4(0.2,0.13,0.05,6));const ac=new THREE.Color(0x806a48).multiplyScalar(0.6);looks.push(new THREE.Vector4(ac.r,ac.g,ac.b,0));
  const em=[];for(let i=0;i<32;i++)em.push(new THREE.Vector4(0,-99,0,-1));
  const regN=C.kind==='adv'&&G.layout&&G.layout.GW?G.layout.GW:1;
  const m=new THREE.ShaderMaterial({uniforms:{uTime:GFXU.uTime,uReg:{value:GFX.regTex},uRegN:{value:regN},uLook:{value:looks},uEm:{value:em}},
    vertexShader:GFX_PART_V.replace('CELLF',(C.kind==='adv'?CELL.toFixed(1):(N).toFixed(1))),fragmentShader:GFX_PART_F,
    transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,toneMapped:false});
  const mesh=gfxAdd(new THREE.Mesh(g,m),4);GFX.parts=mesh;
  /* emitter candidates */
  const E=[];for(const t of torchList)if(t.stand||t.brazier)E.push([t.x,(t.y||1.1)+0.25,t.z,0]);
  for(const p of P.lava)E.push([p.x,0.05,p.y,3]);for(const w of P.waters)E.push([w.x,0.05,w.z,2]);
  if(ART.stairsAt)E.push([ART.stairsAt.x,-0.6,ART.stairsAt.z,1]);for(const a of P.arenas)E.push([a.x,0.1,a.y,1]);
  GFX.emit=E;GFX.emitT=0;
}
function gfxEmitters(){const m=GFX.parts;if(!m)return;const em=m.material.uniforms.uEm.value,refs=camUse.length?camUse:[];
  const sc=GFX.emit.map(e=>{let d=1e9;for(const p of refs)d=Math.min(d,(p.x-e[0])**2+(p.z-e[2])**2);return [d,e];}).filter(a=>a[0]<20*20).sort((a,b)=>a[0]-b[0]);
  for(let i=0;i<32;i++){const e=i<sc.length?sc[i][1]:null;if(e)em[i].set(e[0],e[1],e[2],e[3]);else em[i].set(0,-99,0,-1);}}
/* ---------- raymarched light shafts (High+): a box per shaft, the ray is intersected with a tilted cylinder and marched through noise ---------- */
const GFX_VOL_V=`varying vec3 vLP;varying vec3 vLC;varying vec3 vC;varying float vD;
void main(){mat4 M=modelMatrix*instanceMatrix;vLP=position;vLC=(inverse(M)*vec4(cameraPosition,1.0)).xyz;vC=vec3(1.0);
#ifdef USE_INSTANCING_COLOR
vC=instanceColor;
#endif
vec4 w=M*vec4(position,1.0);vD=distance(cameraPosition,w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`;
const GFX_VOL_F=`uniform float uT;uniform sampler2D uTurb;varying vec3 vLP;varying vec3 vLC;varying vec3 vC;varying float vD;
void main(){vec3 ro=vLC,rd=normalize(vLP-vLC);bool inside=abs(ro.x)<1.0&&abs(ro.z)<1.0&&ro.y>0.0&&ro.y<1.0;if(!inside&&!gl_FrontFacing)discard;if(inside&&gl_FrontFacing)discard;
 float a=dot(rd.xz,rd.xz),b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-1.0,disc=b*b-a*c;if(disc<=0.0||a<1e-6)discard;float sq=sqrt(disc),t0=(-b-sq)/a,t1=(-b+sq)/a;
 float y0=(0.0-ro.y)/rd.y,y1=(1.0-ro.y)/rd.y;if(y0>y1){float tt=y0;y0=y1;y1=tt;}t0=max(max(t0,y0),0.0);t1=min(t1,y1);if(t1<=t0)discard;
 float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453),dt=(t1-t0)/float(FC_VS),acc=0.0;
 for(int i=0;i<FC_VS;i++){vec3 p=ro+rd*(t0+(float(i)+j)*dt);float r2=dot(p.xz,p.xz),d=1.0-r2;d*=d;float hf=smoothstep(0.0,0.1,p.y)*pow(1.0-p.y,2.2);
  float n=texture2D(uTurb,vec2(p.x*0.3+p.y*0.5,p.z*0.3+p.y*0.8)+vec2(uT*0.012,-uT*0.02)).g;float mot=texture2D(uTurb,vec2(p.x*0.9,p.z*0.9+p.y*2.0-uT*0.05)).b;acc+=d*hf*(0.35+0.9*n)*(0.7+0.6*mot);}
 acc=acc/float(FC_VS)*min(t1-t0,2.0);float f=smoothstep(1.0,4.0,vD);gl_FragColor=vec4(vC*acc*f*1.05,1.0);}`;
function gfxShafts(list){if(!list||!list.length)return;const n=list.length,steps=gfxI()>=3?16:10;
  const m=new THREE.ShaderMaterial({uniforms:{uT:GFXU.uTime,uTurb:GFXU.uTurb},vertexShader:GFX_VOL_V,fragmentShader:GFX_VOL_F.replace(/FC_VS/g,String(steps)),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
  const im=new THREE.InstancedMesh(new THREE.BoxGeometry(2,1,2).translate(0,0.5,0),m,n),M=new THREE.Matrix4(),dir=new THREE.Vector3(0.28,1,0.16);
  list.forEach((s,i)=>{const w=(s.w||1.6)*0.55,h=s.h||8;M.set(w,dir.x*h,0,s.x,0,h,0,0,0,dir.z*h,w,s.z,0,0,0,1);im.setMatrixAt(i,M);im.setColorAt(i,tmpC.set(s.c||'#7f95c0').multiplyScalar(s.k||1));});
  im.instanceMatrix.needsUpdate=true;im.instanceColor.needsUpdate=true;GFX.shafts=gfxAdd(im,3);}
/* ---------- planar reflection (Ultra): one reduced-resolution mirror over the flooded pool nearest the camera, flow-distorted ---------- */
const GFX_REFL={name:'FcReflector',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},uTime:GFXU.uTime,uFlow:GFXU.uFlow,uTurb:GFXU.uTurb,uOp:{value:0.55}},
  vertexShader:`uniform mat4 textureMatrix;varying vec4 vUvR;varying vec3 vW;void main(){vUvR=textureMatrix*vec4(position,1.0);vW=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`uniform vec3 color;uniform sampler2D tDiffuse;uniform sampler2D uFlow;uniform sampler2D uTurb;uniform float uTime;uniform float uOp;varying vec4 vUvR;varying vec3 vW;
void main(){vec2 p=vW.xz;vec2 fl=(texture2D(uFlow,p*0.07).rg*2.0-1.0)*0.7;float ph=uTime*0.2,f0=fract(ph),f1=fract(ph+0.5),wg=abs(f0-0.5)*2.0;
 vec2 d=mix(texture2D(uTurb,p*0.5-fl*f1+0.3).rb,texture2D(uTurb,p*0.5-fl*f0).rb,wg)-0.5;vec4 uv=vUvR;uv.xy+=d*0.045*uv.w;
 vec3 base=texture2DProj(tDiffuse,uv).rgb;float fr=0.35+0.65*pow(1.0-abs(normalize(cameraPosition-vW).y),3.0);
 float edge=1.0-smoothstep(2.6,3.5,max(abs(vW.x-color.r),abs(vW.z-color.g)));float fade=1.0-smoothstep(9.0,14.0,distance(cameraPosition,vW));
 gl_FragColor=vec4(base*0.85,uOp*fr*edge*fade);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`};
function gfxReflector(){if(GFX.refl)return GFX.refl;const r=new Reflector(new THREE.PlaneGeometry(7,7),{textureWidth:384,textureHeight:384,clipBias:0.003,shader:GFX_REFL,color:0x000000});
  r.rotation.x=-Math.PI/2;r.material.transparent=true;r.material.depthWrite=false;r.renderOrder=2;r.visible=false;r.userData.gfx=1;GFX.refl=r;scene.add(r);return r;}
/* ---------- screen-space AO (High / Ultra, single view): depth only, normals from depth derivatives, a rotated Poisson-disc kernel ---------- */
const GFX_AO_F=`uniform mat4 uProjInv;uniform vec2 uK[12];uniform float uRad;uniform float uInt;uniform float uPS;
vec3 fcVP(vec2 uv,float d){vec4 p=uProjInv*vec4(uv*2.0-1.0,d*2.0-1.0,1.0);return p.xyz/p.w;}
void mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){
 if(depth>=0.99999){outputColor=inputColor;return;}vec3 P=fcVP(uv,depth);vec3 Nn=normalize(cross(dFdx(P),dFdy(P)));
 float rot=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*6.2832;float cs=cos(rot),sn=sin(rot);mat2 RT=mat2(cs,-sn,sn,cs);
 float rpx=uRad*uPS/max(-P.z,0.3);float occ=0.0;
 for(int i=0;i<12;i++){vec2 o=RT*uK[i]*rpx;vec2 su=uv+o*vec2(1.0/aspect,1.0);float sd=readDepth(su);vec3 S=fcVP(su,sd);vec3 v=S-P;float dl=length(v);
  occ+=max(0.0,dot(Nn,v/max(dl,1e-4))-0.12)*(1.0-smoothstep(uRad*0.6,uRad*1.6,dl));}
 float ao=1.0-occ/12.0*uInt;ao=mix(1.0,clamp(ao,0.0,1.0),1.0-smoothstep(14.0,24.0,-P.z));outputColor=vec4(inputColor.rgb*ao,inputColor.a);}`;
class GfxAOEffect extends Effect{constructor(){const k=gfxDiscKernel(12,777).map(p=>new THREE.Vector2(p[0],p[1]));
  super('GfxAO',GFX_AO_F,{attributes:EffectAttribute.DEPTH,uniforms:new Map([['uProjInv',new THREE.Uniform(new THREE.Matrix4())],['uK',new THREE.Uniform(k)],['uRad',new THREE.Uniform(0.55)],['uInt',new THREE.Uniform(1.1)],['uPS',new THREE.Uniform(1)]])});}}

/* ---------- orchestration ---------- */
function gfxCourtShafts(){const out=[];if(!G.layout||!G.layout.lab)return out;const cs=gfxCourtyards();for(const u of G.layout.units)if(cs.has(u.id))out.push({x:u.x/T,z:u.y/T,w:3.4,h:11,c:'#9fb8e8',k:0.85,moon:1});return out;}
function gfxClear(){if(!GFX.group){GFX.group=new THREE.Group();GFX.group.name='gfx';scene.add(GFX.group);}
  for(const o of [...GFX.group.children]){GFX.group.remove(o);if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();}GFX.shafts=null;GFX.parts=null;}
function gfxBuildLevel(kind){
  if(!renderer||!scene)return;const t0=performance.now();GFX.kind=kind;gfxClear();
  const key=[(G.seed>>>0),kind,G.floor,N,G.layout&&G.layout.seed,torchList.length].join('|');
  if(GFX.levelKey!==key){const tm=performance.now(),C=gfxCtx(kind),t1=performance.now(),P=gfxPlan(C),t2=performance.now();GFX.ctx=C;GFX.plan=P;GFX.tm={ctx:t1-tm,plan:t2-t1};
    const extra=P.lava.map(p=>[p.x,p.y,'#ff5a14',1.5]);if(ART.stairsAt)extra.push([ART.stairsAt.x,ART.stairsAt.z,'#5f8fd0',1.3]);
    for(const c of P.clutter){if(c.t==='crystal')extra.push([c.x,c.y,c.lk===6?'#c09030':'#4a90c8',0.5]);else if(c.t==='shroom')extra.push([c.x,c.y,c.lk===1||c.lk===4?'#2a9aa8':'#7a4aa8',0.35]);else if(c.t==='candle')extra.push([c.x,c.y,'#ffa050',0.45]);}
    for(const k of ['giTex','splatTex','regTex'])if(GFX[k])GFX[k].dispose();
    let t3=performance.now();GFX.giTex=gfxGI(C,extra);GFX.tm.gi=performance.now()-t3;t3=performance.now();GFX.splatTex=gfxSplat(C);GFX.tm.splat=performance.now()-t3;GFX.regTex=gfxRegionTex(C);GFX.levelKey=key;GFX.planMs=performance.now()-t0;}
  const C=GFX.ctx,P=GFX.plan;GFXU.uGi.value=GFX.giTex;GFXU.uGiN.value=N;GFXU.uSplat.value=GFX.splatTex;
  for(const m of [MAT.model,MAT.propVC,ASSET.propMat])if(m&&!m.userData.kitGame)gfxHookMat(m,{gi:1});
  if(motes){motes.visible=false;motes=null;}
  if(GFX.texReady){gfxBindTex();gfxDecals(P);gfxWater(P);gfxLava(P);const tips=gfxTrees(P);gfxFoliage(P,tips);gfxSssProps(P);gfxRubble(P,C);gfxArenas(P);if(gfxI()>=2)gfxShafts(ART.shaftList);}
  else if(!GFX.texJobs)setTimeout(gfxPumpTextures,0);
  gfxParticles(C,P);
  GFX.buildMs=performance.now()-t0;
}
function gfxApply(rebuild){gfxDerive();if(!renderer)return;const i=gfxI();
  SHADOWS=i>=2;renderer.shadowMap.enabled=SHADOWS;renderer.shadowMap.type=THREE.PCFShadowMap;
  if(!SHADOWS)sun.castShadow=false;sun.shadow.radius=i>=3?7:2.5;
  if(shadowMesh)shadowMesh.material.opacity=SHADOWS?0.32:0.55;
  resize();gfxMarkMaterials();if(rebuild!==false&&GFX.kind)gfxBuildLevel(GFX.kind);
}
function gfxInit(){
  GFX.group=new THREE.Group();GFX.group.name='gfx';scene.add(GFX.group);
  const sc=sun.shadow.camera;sc.left=sc.bottom=-9;sc.right=sc.top=9;sc.near=1;sc.far=40;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.025;
  if(composer){try{GFX.aoFx=new GfxAOEffect();GFX.aoPass=new EffectPass(orbitCam,GFX.aoFx);GFX.aoPass.enabled=false;composer.addPass(GFX.aoPass,1);}catch(e){console.warn('AO unavailable',e);GFX.aoPass=null;}}
  GFX.noteEl=document.createElement('div');GFX.noteEl.style.cssText='position:fixed;left:50%;top:12px;transform:translateX(-50%);padding:6px 12px;border-radius:8px;background:rgba(10,12,18,.78);color:#d8dee9;font:13px system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .4s;z-index:40';document.body.appendChild(GFX.noteEl);
  setTimeout(gfxPumpTextures,30);gfxApply(false);
}
function gfxNote(s){const el=GFX.noteEl;if(!el)return;el.textContent=s;el.style.opacity='1';clearTimeout(GFX.noteT);GFX.noteT=setTimeout(()=>{el.style.opacity='0';},4200);}
/* slow frames: after the resolution has already dropped, step the tier down once (for this session) and say so */
function gfxAutoStep(ms){if(GFX.lockAuto)return;const i=gfxI();if(ms>26&&DYN.scale<=0.62&&i>0){if(++GFX.slowN>=2){GFX_CAP=i-1;GFX.slowN=0;DYN.scale=0.85;gfxApply();gfxNote('Graphics lowered to '+GFX_TIERS[gfxI()][0].toUpperCase()+GFX_TIERS[gfxI()].slice(1)+' to keep the game smooth');}}else GFX.slowN=0;}
const _gv=new THREE.Vector3();let _gfxTorchT=0;
function gfxFrame(vs,dt){const now=performance.now()/1000,i=gfxI();GFXU.uTime.value=now%3600;
  const d=curLook.keyDir||[-0.55,1,-0.38];GFXU.uKeyDir.value.set(d[0],d[1],d[2]).normalize();GFXU.uKeyCol.value.copy(sun.color).multiplyScalar(sun.intensity/LF*0.55);
  const l=ART.tl.find(l=>l.visible&&l.intensity>0);
  if(l){GFXU.uTorchP.value.copy(l.position);GFXU.uTorchC.value.copy(l.color).multiplyScalar(l.intensity/LF*0.45);}
  else if(now-_gfxTorchT>0.3){_gfxTorchT=now;let best=null,bd=1e9;const c=camUse[0];if(c)for(const t of torchList){const dd=(t.x-c.x)**2+(t.z-c.z)**2;if(dd<bd){bd=dd;best=t;}}
    if(best&&bd<100){GFXU.uTorchP.value.set(best.x+best.dx*0.6,best.y||1.2,best.z+best.dy*0.6);GFXU.uTorchC.value.copy(best.col||GFX.ctx&&GFX.ctx.torchCol||tmpC.set(0xffa050)).multiplyScalar(0.9);}else GFXU.uTorchC.value.setRGB(0,0,0);}
  GFX.emitT-=dt;if(GFX.emitT<=0){GFX.emitT=0.4;gfxEmitters();}
  if(ART.shafts&&GFX.shafts){ART.shafts.visible=false;GFX.shafts.visible=!!SET.fx;}
  for(const m of ART.fog)m.visible=!!SET.fx;
  /* reflection: Ultra, one view, the flooded pool nearest the camera */
  const P=GFX.plan,single=vs.length===1&&!vs[0].orbit;
  if(i>=3&&single&&P&&P.waters.length&&typeof Reflector!=='undefined'){const r=gfxReflector(),c=vs[0].cam.position;let best=null,bd=13*13;for(const w of P.waters){const dd=(w.x-c.x)**2+(w.z-c.z)**2;if(dd<bd){bd=dd;best=w;}}
    r.visible=!!best;if(best){r.position.set(best.x,0.04,best.z);r.scale.set((best.w||7)/7,(best.h||7)/7,1);r.material.uniforms.color.value.setRGB(best.x,best.z,0);}}
  else if(GFX.refl)GFX.refl.visible=false;
  /* SSAO */
  if(GFX.aoPass){const on=i>=2&&single&&!!SET.fx&&!!composer;GFX.aoPass.enabled=on;
    if(on){const cam=vs[0].cam,u=GFX.aoFx.uniforms;GFX.aoPass.mainCamera=cam;u.get('uProjInv').value.copy(cam.projectionMatrixInverse);u.get('uPS').value=cam.projectionMatrix.elements[5]*0.5;u.get('uRad').value=i>=3?0.6:0.5;u.get('uInt').value=i>=3?1.25:1.0;}}
}
