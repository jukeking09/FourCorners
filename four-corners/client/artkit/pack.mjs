// squeeze the generated models: reorder for the GPU cache and meshopt-compress every buffer (loaded with three's MeshoptDecoder)
import fs from 'fs';import {MeshoptEncoder as E,MeshoptSimplifier as Z} from 'meshoptimizer';await E.ready;await Z.ready;
const CT={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4},NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
let tot=0,LT=0,FT=0;for(const f of process.argv.slice(4).length?process.argv.slice(4):fs.readdirSync(process.argv[2]).filter(f=>f.endsWith('.glb'))){
  const b=fs.readFileSync(process.argv[2]+'/'+f),n=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n);
  const read=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],es=CT[a.componentType]*NC[a.type],st=v.byteStride||es,o=(v.byteOffset||0)+(a.byteOffset||0),out=new Uint8Array(a.count*Math.max(st,es));for(let k=0;k<a.count;k++)out.set(bin.subarray(o+k*st,o+k*st+es),k*st);return {a,es,st,d:out};};
  const views=[],chunks=[];let off=0,uoff=0;
  const push=(raw,count,stride,mode,filter,target,keep)=>{let enc=raw,ext=null;if(mode){let d=raw;if(filter==='EXPONENTIAL')d=E.encodeFilterExp(new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)),count,stride,14,'SharedVector');
      enc=E.encodeGltfBuffer(d,count,stride,mode);ext={buffer:0,byteOffset:off,byteLength:enc.length,byteStride:stride,mode,count};if(filter)ext.filter=filter;}
    const v={buffer:ext?1:0,byteOffset:ext?uoff:off,byteLength:raw.length};if(target)v.target=target;if(keep)v.byteStride=stride;if(ext)v.extensions={EXT_meshopt_compression:ext};
    chunks.push(Buffer.from(enc));off+=enc.length;const p=(4-off%4)%4;if(p){chunks.push(Buffer.alloc(p));off+=p;}if(ext)uoff+=raw.length+(4-raw.length%4)%4;views.push(v);return views.length-1;};
  const done=new Set(),set=(i,view,extra)=>{const a=j.accessors[i];a.bufferView=view;delete a.byteOffset;Object.assign(a,extra||{});done.add(i);};
  for(const m of j.meshes||[])for(const p of m.primitives){const ia=read(p.indices),nv=j.accessors[p.attributes.POSITION].count;let idx=new Uint32Array(ia.a.count);const src=ia.a.componentType===5125?new Uint32Array(ia.d.buffer):new Uint16Array(ia.d.buffer);idx.set(src);
    const [remap,unique]=E.reorderMesh(idx,true,false);let LP=null;
    for(const [k,i] of Object.entries(p.attributes)){const r=read(i),st=Math.ceil(r.es/4)*4,o=new Uint8Array(unique*st);for(let v=0;v<nv;v++)if(remap[v]!==0xffffffff)o.set(r.d.subarray(v*r.st,v*r.st+r.es),remap[v]*st);if(k==='POSITION')LP=new Float32Array(o.buffer.slice(0,unique*12));set(i,push(o,unique,st,'ATTRIBUTES',k==='POSITION'?'EXPONENTIAL':null,34962,st!==r.es||true),{count:unique});}
    // a lighter index list for distant characters and small devices (same vertices)
    let lod=null;if(idx.length>600){const P=LP;const tg=Math.floor(idx.length*(p.attributes.JOINTS_0!=null?.36:.42)/3)*3;let [li,er]=Z.simplify(idx,P,3,tg,.12,[]);if(li.length>tg*1.8)[li,er]=Z.simplifySloppy(idx,P,3,null,Math.floor(tg*1.1/3)*3,.08);if(li.length>90)lod=E.reorderMesh?li:li;}
    const raw=unique<65536?new Uint8Array(new Uint16Array(idx).buffer):new Uint8Array(idx.buffer);set(p.indices,push(raw,idx.length,unique<65536?2:4,'TRIANGLES',null,34963),{componentType:unique<65536?5123:5125});
    if(lod){const r2=unique<65536?new Uint8Array(new Uint16Array(lod).buffer):new Uint8Array(new Uint32Array(lod).buffer);j.accessors.push({componentType:unique<65536?5123:5125,count:lod.length,type:'SCALAR',bufferView:push(r2,lod.length,unique<65536?2:4,'TRIANGLES',null,34963)});done.add(j.accessors.length-1);p.extras={lod:j.accessors.length-1};LT+=lod.length/3;}FT+=idx.length/3;}
  const cache=new Map();j.accessors.forEach((a,i)=>{if(done.has(i)||a.bufferView==null)return;const r=read(i),st=r.es,raw=r.d;const ok=st%4===0&&a.count>4&&a.type!=='MAT4';set(i,push(raw,a.count,st,ok?'ATTRIBUTES':null,null,null));});
  j.bufferViews=views;j.buffers=[{byteLength:off},{byteLength:uoff,extensions:{EXT_meshopt_compression:{fallback:true}}}];if(!uoff)j.buffers.pop();j.extensionsUsed=['EXT_meshopt_compression'];j.extensionsRequired=['EXT_meshopt_compression'];
  let js=Buffer.from(JSON.stringify(j));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)]);const h=Buffer.alloc(20);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+js.length+off,8);h.writeUInt32LE(js.length,12);h.write('JSON',16);const h2=Buffer.alloc(8);h2.writeUInt32LE(off,0);h2.write('BIN\0',4);
  const o=Buffer.concat([h,js,h2,...chunks]);fs.writeFileSync(process.argv[3]+'/'+f,o);tot+=o.length;console.log(f,(b.length/1024|0)+' -> '+(o.length/1024|0)+' KB');}
console.log('lod',LT|0,'of',FT|0);console.log('total',tot/1048576);
