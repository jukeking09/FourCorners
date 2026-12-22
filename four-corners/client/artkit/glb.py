"""Minimal GLB reader / writer (numpy)."""
import json, struct, numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
INV={np.dtype(v):k for k,v in CT.items()}
class Glb:
    def __init__(s,path):
        b=open(path,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.j=json.loads(b[20:20+n]);s.bin=b[20+n+8:]
    def acc(s,i,raw=False):
        a=s.j['accessors'][i];dt=np.dtype(CT[a['componentType']]);nc=NC[a['type']]
        if 'bufferView' not in a: return np.zeros((a['count'],nc),np.float32)
        v=s.j['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride') or dt.itemsize*nc
        r=np.frombuffer(s.bin,np.uint8,count=st*(a['count']-1)+dt.itemsize*nc,offset=o)
        r=np.lib.stride_tricks.as_strided(r,(a['count'],dt.itemsize*nc),(st,1)).copy().view(dt).reshape(a['count'],nc)
        if raw: return r
        if a.get('normalized'): return np.maximum(r.astype(np.float32)/np.iinfo(dt).max,-1)
        return r.astype(np.float32) if dt!=np.uint32 else r
class Writer:
    def __init__(s):
        s.j={'asset':{'version':'2.0','generator':'four-corners artkit'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'accessors':[],'bufferViews':[],'buffers':[{}]};s.b=bytearray()
    def view(s,data,target=None,stride=None):
        while len(s.b)%4: s.b.append(0)
        v={'buffer':0,'byteOffset':len(s.b),'byteLength':len(data)}
        if target: v['target']=target
        if stride: v['byteStride']=stride
        s.b+=data;s.j['bufferViews'].append(v);return len(s.j['bufferViews'])-1
    def acc(s,arr,typ,norm=False,target=None,minmax=False):
        arr=np.ascontiguousarray(arr);a={'componentType':INV[arr.dtype],'count':len(arr),'type':typ}
        if norm: a['normalized']=True
        if minmax: f=arr.reshape(len(arr),-1);a['min']=f.min(0).tolist();a['max']=f.max(0).tolist()
        raw=arr.reshape(len(arr),-1);st=None
        if target==34962 and raw.dtype.itemsize*raw.shape[1]%4:   # vertex attributes need 4-byte alignment
            pad=(4-raw.dtype.itemsize*raw.shape[1]%4)//raw.dtype.itemsize;st=raw.dtype.itemsize*(raw.shape[1]+pad);raw=np.hstack([raw,np.zeros((len(raw),pad),raw.dtype)])
        a['bufferView']=s.view(raw.tobytes(),target,st);s.j['accessors'].append(a);return len(s.j['accessors'])-1
    def save(s,path):
        for k in ['materials','meshes']:
            if not s.j[k]: del s.j[k]
        while len(s.b)%4: s.b.append(0)
        s.j['buffers'][0]['byteLength']=len(s.b);js=json.dumps(s.j,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
        open(path,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(s.b))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(s.b),b'BIN\0')+bytes(s.b))
def q2m(q):
    q=np.asarray(q,float);x,y,z,w=np.moveaxis(q,-1,0)
    return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def m2q(m):
    from scipy.spatial.transform import Rotation as R
    return R.from_matrix(m).as_quat()
def arc(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def axrot(ax,ang):
    from scipy.spatial.transform import Rotation as R
    return R.from_rotvec(np.asarray(ax,float)/np.linalg.norm(ax)*ang).as_matrix()
