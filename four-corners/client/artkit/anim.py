"""Retarget the KayKit clips onto the realistic skeleton (world-space rotation deltas, feet kept on the ground)."""
import numpy as np
from glb import *
from human import *
from scipy.spatial.transform import Rotation as R, Slerp
FPS=30
class Src:
    def __init__(s,path,meshpath):
        g=s.g=Glb(path);s.n=g.j['nodes'];s.par={c:i for i,n in enumerate(s.n) for c in n.get('children',[])};s.idx={n.get('name'):i for i,n in enumerate(s.n)}
        s.rest=s.world({})
        m=Glb(meshpath);P=[];mi={n.get('name'):i for i,n in enumerate(m.j['nodes'])}
        for n in m.j['nodes']:
            if 'mesh' in n and 'skin' in n:
                sk=m.j['skins'][n['skin']];ibm=m.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
                for p in m.j['meshes'][n['mesh']]['primitives']:
                    a=p['attributes'];v=m.acc(a['POSITION'])[::7];jj=m.acc(a['JOINTS_0'],True)[::7,0];
                    ww=m.acc(a['WEIGHTS_0'])[::7];jj=np.take_along_axis(m.acc(a['JOINTS_0'],True)[::7],ww.argmax(1)[:,None],1)[:,0]
                    for vv,q in zip(v,jj): P.append((s.idx[m.j['nodes'][sk['joints'][q]]['name']],ibm[q]@np.append(vv,1)))
        s.pi=np.array([p[0] for p in P]);s.pv=np.array([p[1] for p in P])
    def world(s,over):
        W={}
        def go(i):
            if i in W: return W[i]
            n=s.n[i];o=over.get(i,{});t=o.get('translation',n.get('translation',[0,0,0]));q=o.get('rotation',n.get('rotation',[0,0,0,1]));k=o.get('scale',n.get('scale',[1,1,1]))
            M=np.eye(4);M[:3,:3]=q2m(q)*np.asarray(k);M[:3,3]=t
            if i in s.par: M=go(s.par[i])@M
            W[i]=M;return M
        for i in range(len(s.n)): go(i)
        return W
    def frames(s,a):
        ch=[];T=0
        for c in a['channels']:
            sm=a['samplers'][c['sampler']];t=s.g.acc(sm['input'])[:,0];v=s.g.acc(sm['output']);T=max(T,t[-1]);ch.append((c['target']['node'],c['target']['path'],t,v,sm.get('interpolation','LINEAR')))
        F=[];N=int(round(T*FPS))+1
        for f in range(N):
            x=min(f/FPS,T);o={}
            for n,p,t,v,ip in ch:
                i=np.clip(np.searchsorted(t,x)-1,0,max(0,len(t)-2));
                if len(t)<2: val=v[0]
                else:
                    k=np.clip((x-t[i])/(t[i+1]-t[i]),0,1) if ip!='STEP' else float(x>=t[i+1]);a0,b0=v[i],v[i+1]
                    if p=='rotation' and a0@b0<0: b0=-b0
                    val=a0+(b0-a0)*k
                    if p=='rotation': val=val/np.linalg.norm(val)
                o.setdefault(n,{})[p]=val
            F.append(s.world(o))
        return N,T,F
rot=lambda M:M[:3,:3]/np.linalg.norm(M[:3,:3],axis=0)
def aligns(h):
    """rotate the human A-pose limb by limb into the source T-pose"""
    A={b:np.eye(3) for b in BONES};J=h.J
    for q,sx in(('.l',1),('.r',-1)):
        T=np.array([sx,0,0.]);A['upperarm'+q]=arc(J['lowerarm'+q]-J['upperarm'+q],T)
        n,d,up=h.palm[q]   # palm normal, finger direction, thumb side
        B=np.stack([d,np.cross(n,d),n],1);B[:,1]/=np.linalg.norm(B[:,1]);B[:,2]=np.cross(B[:,0],B[:,1]);C0=np.stack([T,np.cross([0,-1,0],T),[0,-1.,0]],1);C0[:,2]=np.cross(C0[:,0],C0[:,1]);Rh=C0@B.T
        A['hand'+q]=Rh;L=arc(J['hand'+q]-J['lowerarm'+q],T)
        # share the wrist twist with the forearm
        r=R.from_matrix(np.stack([L,Rh]));A['lowerarm'+q]=Slerp([0,1],r)(.45).as_matrix();fix=arc(A['lowerarm'+q]@(J['hand'+q]-J['lowerarm'+q]),T);A['lowerarm'+q]=fix@A['lowerarm'+q]
        A['upperleg'+q]=arc(J['lowerleg'+q]-J['upperleg'+q],np.array([sx*.02,-1,.0]));A['lowerleg'+q]=arc(J['foot'+q]-J['lowerleg'+q],np.array([sx*.02,-1,-.03]))
        A['foot'+q]=axrot([0,1,0],-sx*.0);
    return A
SRCMAP={'neck':None,'root':'root','hips':'hips','spine':'spine','chest':'chest','head':'head'}
for q in('.l','.r'):
    for b in('upperarm','lowerarm','upperleg','lowerleg','foot','toes','handslot'): SRCMAP[b+q]=b+q
    SRCMAP['hand'+q]='hand'+q
def offsets(h):
    return {b:h.J[b]-(h.J[PARENT[b]] if PARENT[b] else 0) for b in BONES}
def fk(h,W,hp):
    off=offsets(h);P={'root':np.zeros(3),'hips':hp}
    for b in BONES[2:]: P[b]=P[PARENT[b]]+W[PARENT[b]]@off[b]
    return P
def retarget(h,src,clip,al,slot,sub):
    N,T,F=src.frames(clip);rest=src.rest;I=src.idx;out=[];hr=rest[I['hips']][:3,3];k=(h.J['upperleg.l'][1]-.06)/(rest[I['upperleg.l']][1,3]-.05)
    name=clip['name'];lean={'chest':.0}
    for M in F:
        D={b:(rot(M[I[s_]])@rot(rest[I[s_]]).T if s_ else None) for b,s_ in SRCMAP.items()}
        D['neck']=Slerp([0,1],R.from_matrix(np.stack([D['chest'],D['head']])))(.5).as_matrix()
        W={b:D[b]@al[b] for b in BONES}
        for q in('.l','.r'): W['handslot'+q]=D['handslot'+q]@slot[q]
        # the source bodies are wide: bring hanging arms in towards the narrower torso
        for q,sx in(('.l',1),('.r',-1)):
            u=W['upperarm'+q]@(h.J['lowerarm'+q]-h.J['upperarm'+q]);u/=np.linalg.norm(u);cb=W['chest'];dn=cb@np.array([sx*.12,-1,.05]);dn/=np.linalg.norm(dn);c=u@dn;k_=np.clip((c-.25)/.45,0,1)*.62
            if k_>0:
                ax=np.cross(u,dn);n_=np.linalg.norm(ax)
                if n_>1e-4:
                    a_=np.arccos(np.clip(c,-1,1));W['upperarm'+q]=axrot(ax,a_*k_)@W['upperarm'+q];W['lowerarm'+q]=axrot(ax,a_*k_*.35)@W['lowerarm'+q]
        # lying down: level the body out
        up=W['chest']@np.array([0,1.,0]);ly=np.clip((.55-abs(up[1]))/.35,0,1) if ('Death' in name or 'Spawn' in name) else 0
        if ly>0:
            P0=fk(h,W,h.J['hips']);b_=.21;v=(P0['chest'])-(P0['foot.l']+P0['foot.r'])/2;fl=np.array([v[0],0,v[2]]);
            # chest centre sits higher above the ground than the ankles
            tgt=fl/np.linalg.norm(fl)*np.linalg.norm(v);tgt[1]=.11;G=arc(v,tgt);G=Slerp([0,1],R.from_matrix(np.stack([np.eye(3),G])))(ly).as_matrix();W={b:G@m for b,m in W.items()}
        d=M[I['hips']][:3,3]-hr;hp=h.J['hips']+np.array([d[0]*1.7,d[1]*k,d[2]*1.7])
        P=fk(h,W,hp)
        lo_s=min((M[i]@v)[1] for i,v in zip(src.pi[::3],src.pv[::3]));lo_t=min((P[BONES[b]]+W[BONES[b]]@v)[1] for b,v in sub)
        want=max(0,lo_s)*1.35 if not ('Spawn' in name) else lo_s*(1.35 if lo_s>0 else 1.9);hp=hp+np.array([0,want-lo_t,0]);out.append((W,hp))
    # smooth the vertical correction a little
    y=np.array([o[1][1] for o in out]);loop=np.linalg.norm(F[0][I['hips']]-F[-1][I['hips']])<.02;ys=y.copy()
    for _ in range(2):
        p=np.pad(ys,1,'wrap' if loop else 'edge');ys=(p[:-2]+2*p[1:-1]+p[2:])/4
    res=[]
    for (W,hp),yy in zip(out,ys):
        hp=np.array([hp[0],yy,hp[2]]);L={b:(W[PARENT[b]].T@W[b] if PARENT[b] else W[b]) for b in BONES};res.append((L,hp,W))
    return T,res
def add_skeleton(w,h,slotrest=None):
    off=offsets(h);b0=len(w.j['nodes'])
    for i,b in enumerate(BONES):
        n={'name':b,'translation':[float(x) for x in off[b]]};c=[b0+j for j,x in enumerate(BONES) if PARENT[x]==b]
        if c: n['children']=c
        w.j['nodes'].append(n)
    return b0
def slots(h,src,al):
    """constant orientation of the grip inside the fist"""
    return {q:rot(src.rest[src.idx['handslot'+q]]) for q in('.l','.r')}
def build(h,src,path,only=None):
    al=aligns(h);slot=slots(h,src,al);dom=h.W.argmax(1);ids=np.array(sorted({v for f in h.faces() for v,_ in f}))[::23];sub=[(dom[i],h.V[i]-h.J[BONES[dom[i]]]) for i in ids]
    w=Writer();rig=len(w.j['nodes']);w.j['nodes'].append({'name':'Rig'});b0=add_skeleton(w,h);w.j['nodes'][rig]['children']=[b0];w.j['scenes'][0]['nodes']=[rig];w.j['animations']=[];keep={}
    for clip in src.g.j['animations']:
        if only and clip['name'] not in only: continue
        T,res=retarget(h,src,clip,al,slot,sub);keep[clip['name']]=res;t=np.minimum(np.arange(len(res))/FPS,T).astype(np.float32);ta=w.acc(t,'SCALAR',minmax=True);A={'name':clip['name'],'channels':[],'samplers':[]}
        for b in BONES:
            q=m2q(np.stack([r[0][b] for r in res]))
            for i in range(1,len(q)):
                if q[i]@q[i-1]<0: q[i]=-q[i]
            if np.abs(q-q[0]).max()<1e-3: qq=q[:1];tt=w.acc(t[:1],'SCALAR',minmax=True)
            else: qq=q;tt=ta
            A['samplers'].append({'input':tt,'output':w.acc(np.round(qq*32767).astype(np.int16),'VEC4',norm=True),'interpolation':'LINEAR'});A['channels'].append({'sampler':len(A['samplers'])-1,'target':{'node':b0+BI[b],'path':'rotation'}})
        A['samplers'].append({'input':ta,'output':w.acc(np.stack([r[1] for r in res]).astype(np.float32),'VEC3')});A['channels'].append({'sampler':len(A['samplers'])-1,'target':{'node':b0+BI['hips'],'path':'translation'}})
        w.j['animations'].append(A)
    w.save(path);return keep
