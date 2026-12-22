"""Sculpting tools: armour, cloth and hard props as distance fields -> light meshes with smooth normals, baked shade and a material tag per vertex."""
import numpy as np, trimesh, fast_simplification
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage.measure import marching_cubes
from glb import *
import human as HM
LAY={n:i for i,n in enumerate(['plate','mail','leather','cloth','skin','bone','fur','wood','stone','gild','rust','flesh','wrap','flat','scale'])}
# texture repeats per world unit (characters are 2.4 units tall)
REP={'plate':1.6,'mail':3.4,'leather':4.6,'cloth':6.5,'skin':3.5,'bone':1.8,'fur':1.7,'wood':.8,'stone':1.0,'gild':3.0,'rust':1.6,'flesh':1.8,'wrap':1.5,'flat':1,'scale':2.2}
A=np.array
# ---- distance primitives (p: N,3) ----
def ell(c,r,R=None):
    c,r=A(c,float),A(r,float)
    def f(p):
        q=p-c
        if R is not None: q=q@R
        k0=np.linalg.norm(q/r,axis=1);k1=np.linalg.norm(q/(r*r),axis=1);return k0*(k0-1)/np.maximum(k1,1e-6)
    return f
def cap(a,b,ra,rb=None):
    a,b=A(a,float),A(b,float);rb=ra if rb is None else rb
    def f(p):
        d=b-a;t=np.clip((p-a)@d/(d@d),0,1);return np.linalg.norm(p-a-t[:,None]*d,axis=1)-(ra+(rb-ra)*t)
    return f
def box(c,h,R=None,r=0):
    c,h=A(c,float),A(h,float)-r
    def f(p):
        q=p-c
        if R is not None: q=q@R
        q=np.abs(q)-h;return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r
    return f
def cyl(a,b,ra,rb=None,r=0):
    a,b=A(a,float),A(b,float);rb=ra if rb is None else rb
    def f(p):
        d=b-a;L=np.linalg.norm(d);d=d/L;t=(p-a)@d;q=np.linalg.norm(p-a-t[:,None]*d,axis=1);k=ra+(rb-ra)*np.clip(t/L,0,1);x=q-k+r;y=np.abs(t-L/2)-L/2+r
        return np.minimum(np.maximum(x,y),0)+np.hypot(np.maximum(x,0),np.maximum(y,0))-r
    return f
def torus(c,ax,R,r):
    c,ax=A(c,float),A(ax,float)/np.linalg.norm(ax)
    def f(p):
        q=p-c;t=q@ax;return np.hypot(np.linalg.norm(q-t[:,None]*ax,axis=1)-R,t)-r
    return f
def plane(c,n):
    c,n=A(c,float),A(n,float)/np.linalg.norm(n);return lambda p:(p-c)@n       # keeps the side opposite to n
U=lambda*f:lambda p:np.min([g(p) for g in f],0)
I=lambda*f:lambda p:np.max([g(p) for g in f],0)
def SU(k,*f):
    def g(p):
        d=f[0](p)
        for h in f[1:]: e=h(p);t=np.clip(.5+.5*(e-d)/k,0,1);d=e*(1-t)+d*t-k*t*(1-t)
        return d
    return g
SUB=lambda f,g:lambda p:np.maximum(f(p),-g(p))
OFF=lambda f,o:lambda p:f(p)-o
MIR=lambda f:lambda p:f(np.stack([np.abs(p[:,0]),p[:,1],p[:,2]],1))
SHELL=lambda f,t:lambda p:np.maximum(f(p),-f(p)-t)
def poly2(pts,axis=2,th=.02,bev=.0):
    """extruded 2D outline (blades, guards); pts in the xy plane, bev thins it towards the edge"""
    P=A(pts,float)
    def f(p):
        x=p[:,[0,1]];n=len(P);d=np.full(len(x),1e9);s=np.ones(len(x))
        for i in range(n):
            a,b=P[i],P[i-1];e=b-a;w=x-a;q=w-e*np.clip(w@e/(e@e),0,1)[:,None];d=np.minimum(d,(q*q).sum(1));c=np.stack([x[:,1]>=a[1],x[:,1]<b[1],e[0]*w[:,1]>e[1]*w[:,0]]);s=np.where(c.all(0)|(~c).all(0),-s,s)
        d=s*np.sqrt(d);t=th if not bev else np.minimum(th,np.maximum(-d,0)*bev+.002)
        return np.maximum(d,np.abs(p[:,2])-t)
    return f
# ---- meshes ----
class Part:
    def __init__(s,V,F,N,layer,color,metal=0,rough=.5,emis=0,rep=None,name=''):
        s.V,s.F,s.N=A(V,np.float32),A(F,int),A(N,np.float32);s.layer=layer;s.C=np.tile(lin(color),(len(s.V),1)) if not (isinstance(color,np.ndarray) and color.ndim==2) else color.copy();s.metal,s.rough,s.emis=metal,rough,emis;s.rep=rep or REP[layer];s.name=name;s.W=None;s.uvmode='box';s.uv=None;s.ao=None
    def tint(s,f): s.C=np.clip(s.C*f(s.V)[:,None],0,1);return s
    def xf(s,M=None,t=(0,0,0),k=1):
        if M is not None: s.V=(s.V@A(M).T);s.N=s.N@A(M).T
        s.V=(s.V*k+A(t,float)).astype(np.float32);return s
def lin(c):
    if isinstance(c,str):
        c=c.lstrip('#');c=''.join(x*2 for x in c) if len(c)==3 else c;c=[int(c.lstrip('#')[i:i+2],16)/255 for i in(0,2,4)]
    c=A(c,float);return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def sdf_mesh(f,lo,hi,res,tris=None,keep_big=0,crease=35):
    lo,hi=A(lo,float)-res*2,A(hi,float)+res*2;n=np.ceil((hi-lo)/res).astype(int)+1
    ax=[lo[i]+np.arange(n[i])*res for i in range(3)];G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3);D=np.empty(len(G))
    for i in range(0,len(G),400000): D[i:i+400000]=f(G[i:i+400000])
    D=D.reshape(n)
    if D.min()>=0 or D.max()<=0: return None
    V,F,_,_=marching_cubes(D,0,spacing=(res,)*3);V=V+lo;F=F[:,::-1]
    if keep_big:
        m=trimesh.Trimesh(V,F,process=False);cc=trimesh.graph.connected_components(m.face_adjacency,nodes=np.arange(len(F)));ok=np.concatenate([c for c in cc if len(c)>keep_big]);F=F[ok];u,inv=np.unique(F,return_inverse=True);V=V[u];F=inv.reshape(-1,3)
    if tris and len(F)>tris: V,F=fast_simplification.simplify(V.astype(np.float32),F.astype(np.int32),target_count=int(tris),agg=4)
    g=np.stack(np.gradient(gaussian_filter(D,.6),res),-1)
    # corner normals: sampled a little inside each triangle, so creases stay crisp and curves stay smooth
    T=V[F];c=T.mean(1,keepdims=True);Q=T*.72+c*.28;q=((Q.reshape(-1,3)-lo)/res).T
    N=np.stack([map_coordinates(g[...,k],q,order=1,mode='nearest') for k in range(3)],1);N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-12);fr=np.repeat(fn,3,0)
    if (fr*N).sum(1).mean()<0: F=F[:,::-1];return remesh(V,F,-0+N.reshape(-1,3,3)[:,::-1].reshape(-1,3),crease)
    return remesh(V,F,N,crease)
def remesh(V,F,CN,crease):
    """weld corners whose normals agree"""
    fl=F.reshape(-1);o=np.argsort(fl,kind='stable');co=np.cos(np.radians(crease));newV=[];newN=[];idx=np.zeros(len(fl),int);i=0
    while i<len(o):
        j=i
        while j<len(o) and fl[o[j]]==fl[o[i]]: j+=1
        cl=[]
        for c in o[i:j]:
            for k in cl:
                m=k[0]/np.linalg.norm(k[0])
                if m@CN[c]>co: k[0]=k[0]+CN[c];k[1].append(c);break
            else: cl.append([CN[c].copy(),[c]])
        for s_,cs in cl:
            for c in cs: idx[c]=len(newV)
            newV.append(V[fl[o[i]]]);newN.append(s_/np.linalg.norm(s_))
        i=j
    return A(newV),idx.reshape(-1,3),A(newN)
def part(f,lo,hi,res,tris,layer,color,metal=0,rough=.5,emis=0,**k):
    r=sdf_mesh(f,lo,hi,res,tris,k.pop('keep_big',0),k.pop('crease',35))
    if r is None: raise ValueError('empty shape')
    return Part(*r,layer,color,metal,rough,emis,**k)
def grid_part(P,layer,color,metal=0,rough=.5,emis=0,closed=False,double=True,flip=False,**k):
    """parametric sheet P[rows,cols,3]"""
    h,w=P.shape[:2];f=[]
    for i in range(h-1):
        for j in range(w-1 if not closed else w):
            a,b=i*w+j,i*w+(j+1)%w;c,d=a+w,b+w
            if ((i+j)&1): f+=[(a,c,b),(b,c,d)]
            else: f+=[(a,c,d),(a,d,b)]
    V=P.reshape(-1,3);F=A(f)
    if flip: F=F[:,::-1]
    # drop collapsed triangles (torn hems)
    T=V[F];ar=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1);F=F[ar>1e-7]
    N=np.zeros_like(V);T=V[F];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
    for q in range(3): np.add.at(N,F[:,q],n)
    N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    if double: F=np.concatenate([F,F[:,::-1]+len(V)]);V=np.concatenate([V,V-N*.012]);N=np.concatenate([N,-N])
    p=Part(V,F,N,layer,color,metal,rough,emis,**k);p.grid=(h,w,double);return p
# ---- the body as a distance field ----
class Body:
    def __init__(s,h):
        s.h=h;F=h.faces();q=A([[v for v,_ in f]+([f[0][0]] if len(f)==3 else []) for f in F]);T=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]);s.T=T;V=h.V
        n=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]);l=np.linalg.norm(n,axis=1);n/=np.maximum(l,1e-12)[:,None]
        N=np.zeros_like(V)
        for k in range(3): np.add.at(N,T[:,k],n)
        N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9);s.VN=N
        b=[(1,0,0),(0,1,0),(0,0,1),(.5,.5,0),(0,.5,.5),(.5,0,.5),(1/3,1/3,1/3)];P=[];M=[];W=[]
        for x in b: P.append(sum(k*V[T[:,i]] for i,k in enumerate(x)));M.append(sum(k*N[T[:,i]] for i,k in enumerate(x)));W.append(sum(k*h.W[T[:,i]] for i,k in enumerate(x)))
        s.P=np.concatenate(P);s.N=np.concatenate(M);s.W=np.concatenate(W);s.tree=cKDTree(s.P);s._c={}
    def raw(s,p):
        d,i=s.tree.query(p,k=3,distance_upper_bound=.26,workers=2);far=~np.isfinite(d[:,2]);i=np.where(i>=len(s.P),0,i);d=np.where(np.isfinite(d),d,1);v=((p[:,None]-s.P[i])*s.N[i]).sum(-1);w=1/(d+1e-3);sd=(v*w).sum(1)/w.sum(1);near=d[:,0]
        r=np.where(np.abs(sd)<near*.5,np.sign(sd+1e-9)*near,sd);r[far]=.3;return r
    def dist(s,blur=0,skip=()):
        """smooth, cached distance to the body (optionally without some bones, e.g. the arms)"""
        key=(blur,tuple(skip))
        if key not in s._c:
            import hashlib,os
            fn='/tmp/bodycache/'+hashlib.md5(s.P.tobytes()+repr(key).encode()).hexdigest()+'.npz';os.makedirs('/tmp/bodycache',exist_ok=True)
            if os.path.exists(fn): z=np.load(fn);s._c[key]=(z['D'],z['lo'],float(z['r']))
        if key not in s._c:
            r=.02;lo,hi=s.P.min(0)-.4,s.P.max(0)+.4;lo[1]=max(lo[1],-.2);n=np.ceil((hi-lo)/r).astype(int)+1;G=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*r for i in range(3)],indexing='ij'),-1).reshape(-1,3)
            if skip:
                sv=s.tree,s.P,s.N;ok=s.W[:,[HM.BI[b] for b in skip]].sum(1)<.5;s.P,s.N=s.P[ok],s.N[ok];s.tree=cKDTree(s.P);D=s.raw(G);s.tree,s.P,s.N=sv
            else: D=s.raw(G)
            D=D.reshape(n)
            if blur: D=gaussian_filter(D,blur/r)
            s._c[key]=(D,lo,r);np.savez(fn,D=D.astype(np.float32),lo=lo,r=r)
        D,lo,r=s._c[key];return lambda p:map_coordinates(D,((p-lo)/r).T,order=1,mode='nearest')
    def w(s,p,bones):
        i=s.tree.query(p)[1];return s.W[i][:,[HM.BI[b] for b in bones]].sum(1)
    def only(s,bones,k=.25):  # region that belongs to these bones
        return lambda p:(.5-s.w(p,bones))*k
    def limb(s,a,b,t0,t1):   # slab along a limb
        a,b=A(a,float),A(b,float);L=np.linalg.norm(b-a);d=(b-a)/L;return lambda p:np.maximum(t0*L-(p-a)@d,(p-a)@d-t1*L)
    def skin(s,p,k=6,smooth=.04):
        d,i=s.tree.query(p,k=24);w=1/(d+smooth)**2;return (s.W[i]*(w/w.sum(1,keepdims=True))[...,None]).sum(1)
def rigid(**k): 
    r=np.zeros(len(HM.BONES))
    for b,v in k.items(): r[HM.BI[b]]=v
    return r
def bone(b,o=None,f=1):
    r=np.zeros(len(BN()));r[BIX(b)]=f
    if o: r[BIX(o)]=1-f
    return r
EXTRA=['cape1','cape2','cape3']
def BN(): return HM.BONES+EXTRA
def BIX(b): return BN().index(b)
# ---- finishing: ambient shade, box-mapped uvs, export ----
def bake_ao(parts,rays=48,dist=.55,ground=False,seed=1):
    V=np.concatenate([p.V for p in parts]);off=np.cumsum([0]+[len(p.V) for p in parts]);F=np.concatenate([p.F+o for p,o in zip(parts,off)]);N=np.concatenate([p.N for p in parts])
    m=trimesh.Trimesh(V,F,process=False);I_=trimesh.ray.ray_pyembree.RayMeshIntersector(m) if hasattr(trimesh.ray,'ray_pyembree') else m.ray
    r=np.random.default_rng(seed);acc=np.zeros(len(V))
    for k in range(rays):
        u=(k+.5)/rays;ph=k*2.399963;ct=np.sqrt(1-u);st=np.sqrt(u);t=np.where(np.abs(N[:,:1])<.8,[[1,0,0]],[[0,1,0]]);t=np.cross(N,t);t/=np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1e-9);b=np.cross(N,t);d=t*(st*np.cos(ph))+b*(st*np.sin(ph))+N*ct
        o=V+N*.012+d*.004;loc,ir,_=I_.intersects_location(o,d,multiple_hits=False);h=np.zeros(len(V));
        if len(ir): x=np.linalg.norm(loc-o[ir],axis=1);h[ir]=np.clip(1-x/dist,0,1)**.5
        # light comes mostly from above
        acc+=1-h*(.85+.15*np.clip(d[:,1],0,1))
    ao=np.clip(acc/rays,0,1)
    for p,o in zip(parts,off): p.ao=ao[o:o+len(p.V)]
def boxuv(p):
    """box-mapped uvs from the rest pose; corners are split where the axis changes"""
    if p.uv is not None: return
    T=p.V[p.F];n=np.abs(p.N[p.F].sum(1));ax=(n*A([1,.95,1.02])).argmax(1);key=p.F+ax[:,None]*len(p.V);u,inv=np.unique(key,return_inverse=True);vi=u%len(p.V);a=u//len(p.V);V=p.V[vi]
    uv=np.where(a[:,None]==0,V[:,[2,1]],np.where(a[:,None]==1,V[:,[0,2]],V[:,[0,1]]))*p.rep
    for k in('V','N','C','ao','W'):
        x=getattr(p,k)
        if x is not None: setattr(p,k,x[vi])
    p.F=inv.reshape(-1,3);p.uv=uv
def attrs(parts):
    for p in parts: boxuv(p)
    off=np.cumsum([0]+[len(p.V) for p in parts]);c=np.concatenate([p.C*(1 if p.ao is None else (.12+.88*p.ao[:,None]**1.25)) for p in parts]);
    M=np.concatenate([np.tile([LAY[p.layer]*16+8,int(p.metal*255),int(np.clip(p.rough,0,1)*255),int(p.emis*255)],(len(p.V),1)) for p in parts]).astype(np.uint8)
    C=np.concatenate([np.clip(c,0,1)**(1/2.2),np.concatenate([(np.ones(len(p.V)) if p.ao is None else p.ao) for p in parts])[:,None]],1)
    return dict(V=np.concatenate([p.V for p in parts]).astype(np.float32),N=np.concatenate([p.N for p in parts]),uv=np.concatenate([p.uv for p in parts]).astype(np.float32),C=np.round(C*255).astype(np.uint8),M=M,F=np.concatenate([p.F+o for p,o in zip(parts,off)]),W=np.concatenate([p.W for p in parts]) if parts[0].W is not None else None)
def prim(w,a):
    P={'POSITION':w.acc(a['V'],'VEC3',target=34962,minmax=True),'NORMAL':w.acc(np.round(a['N']*127).astype(np.int8),'VEC3',True,34962),'TEXCOORD_0':w.acc(np.round(a['uv']*1024).clip(-32767,32767).astype(np.int16),'VEC2',False,34962),'COLOR_0':w.acc(a['C'],'VEC4',True,34962),'_MAT':w.acc(a['M'],'VEC4',True,34962)}
    if a['W'] is not None:
        W=a['W'];i=np.argsort(-W,1)[:,:4];v=np.take_along_axis(W,i,1);v/=v.sum(1,keepdims=True);q=np.round(v*255).astype(int);q[:,0]+=255-q.sum(1);i=np.where(q>0,i,0);P['JOINTS_0']=w.acc(i.astype(np.uint8),'VEC4',False,34962);P['WEIGHTS_0']=w.acc(q.astype(np.uint8),'VEC4',True,34962)
    F=a['F'].reshape(-1,1);F=F.astype(np.uint16 if len(a['V'])<65536 else np.uint32)
    return {'attributes':P,'indices':w.acc(F,'SCALAR',target=34963),'material':0}
def tris(ps): return sum(len(p.F) for p in ps)
