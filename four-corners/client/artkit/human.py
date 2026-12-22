"""Realistic bodies from the MakeHuman CC0 base mesh, on the game's own bone names."""
import json, numpy as np, os, cv2
from glb import *
MH='/home/claude/newassets/dl/makehuman/makehuman/data/';SK='/home/claude/newassets/dl/n_ara3d-data/package/assets/textures/'
BONES=['root','hips','spine','chest','neck','head']+[b+s for s in ('.l','.r') for b in ('upperarm','lowerarm','hand','handslot','upperleg','lowerleg','foot','toes')]
PARENT={'root':None,'hips':'root','spine':'hips','chest':'spine','neck':'chest','head':'neck'}
for s in ('.l','.r'): PARENT.update({'upperarm'+s:'chest','lowerarm'+s:'upperarm'+s,'hand'+s:'lowerarm'+s,'handslot'+s:'hand'+s,'upperleg'+s:'hips','lowerleg'+s:'upperleg'+s,'foot'+s:'lowerleg'+s,'toes'+s:'foot'+s})
BI={b:i for i,b in enumerate(BONES)}
_base=None
def base():
    global _base
    if _base is None:
        V=[];T=[];F=[];g=''
        for l in open(MH+'3dobjs/base.obj'):
            p=l.split()
            if not p: continue
            if p[0]=='v': V.append([float(x) for x in p[1:4]])
            elif p[0]=='vt': T.append([float(x) for x in p[1:3]])
            elif p[0]=='g': g=p[1]
            elif p[0]=='f': F.append((g,[tuple(int(x or 0)-1 for x in (q+'/').split('/')[:2]) for q in p[1:]]))
        w=json.load(open(MH+'rigs/default_weights.mhw'))['weights'];sk=json.load(open(MH+'rigs/default.mhskel'))
        _base=(np.array(V),np.array(T),F,w,sk)
    return _base
def target(name):
    d=np.zeros_like(base()[0])
    for l in open(MH+'targets/'+name+'.target'):
        p=l.split()
        if len(p)==4 and p[0]!='#': d[int(p[0])]=[float(x) for x in p[1:]]
    return d
def mapw(b):
    """MakeHuman bone -> weights on the game's bones"""
    s='.l' if b.endswith('.L') else '.r' if b.endswith('.R') else '';n=b.split('.')[0]
    if n in('root','pelvis','spine05'): return {'hips':1}
    if n in('spine04','spine03'): return {'spine':1}
    if n in('spine02','spine01','breast','clavicle'): return {'chest':1}
    if n=='shoulder01': return {'chest':.55,'upperarm'+s:.45}
    if n.startswith('neck'): return {'neck':1}
    if n.startswith('upperarm'): return {'upperarm'+s:1}
    if n=='lowerarm01': return {'lowerarm'+s:1}
    if n=='lowerarm02': return {'lowerarm'+s:.7,'hand'+s:.3}
    if n=='wrist' or n.startswith('metacarpal') or n.startswith('finger'): return {'hand'+s:1}
    if n.startswith('upperleg'): return {'upperleg'+s:1}
    if n.startswith('lowerleg'): return {'lowerleg'+s:1}
    if n=='foot': return {'foot'+s:1}
    if n.startswith('toe'): return {'toes'+s:1}
    return {'head':1}
class Human:
    def __init__(s,targets,height=2.4,curl=1.0,scale=None):
        V0,s.T,F,w,sk=base();V=V0.copy()
        for n,k in targets: V+=target(n)*k
        s.F=F;ids=sorted({v for g,f in F if g=='body' for v,_ in f});lo=V[ids,1].min();hi=V[ids,1].max();k=height/(hi-lo) if scale is None else scale
        V[:,1]-=lo;V*=k;V[:,2]-=(V[sk['joints'][sk['bones']['upperleg01.L']['head']]].mean(0)[2]+.02);s.V=V;s.k=k
        J=lambda b,e='head':V[sk['joints'][sk['bones'][b][e]]].mean(0)
        s.J={};j=s.J;j['root']=np.zeros(3);j['hips']=(J('upperleg01.L')+J('upperleg01.R'))/2;j['hips'][1]+=.02;j['spine']=J('spine04');j['chest']=J('spine02');j['neck']=J('neck01');j['head']=J('head');s.headtop=J('head','tail')
        for S,q in(('.L','.l'),('.R','.r')):
            j['upperarm'+q]=J('upperarm01'+S);j['lowerarm'+q]=J('lowerarm01'+S);j['hand'+q]=J('wrist'+S);j['upperleg'+q]=J('upperleg01'+S);j['lowerleg'+q]=J('lowerleg01'+S);j['foot'+q]=J('foot'+S);j['toes'+q]=J('toe1-1'+S)
        W=np.zeros((len(V),len(BONES)))
        for b,l in w.items():
            m=mapw(b);i=np.array([x[0] for x in l],int);a=np.array([x[1] for x in l])
            for t,f in m.items(): np.add.at(W,(i,BI[t]),a*f)
        # helper geometry without weights follows the nearest weighted vertex
        sm=W.sum(1);bad=np.where(sm<1e-4)[0]
        if len(bad):
            from scipy.spatial import cKDTree
            good=np.where(sm>=1e-4)[0];W[bad]=W[good[cKDTree(V[good]).query(V[bad])[1]]]
        s.W=W/W.sum(1,keepdims=True);s.palm={};s._fist(w,J,curl)
    def _fist(s,w,J,curl):
        """curl the fingers around a grip (baked into the mesh: the fingers need no bones)"""
        for S,q in(('.L','.l'),('.R','.r')):
            wr=J('wrist'+S);ib=J('finger2-1'+S);pb=J('finger5-1'+S);mb=J('finger3-1'+S);n=np.cross(ib-wr,pb-wr);n/=np.linalg.norm(n)
            if S=='.R': n=-n
            # the palm looks towards the body / down
            if n@np.array([-1 if S=='.L' else 1,-1,0])<0: n=-n
            M={}
            fing={}
            for f in range(1,6): fing[f]=[J(f'finger{f}-{k}'+S) for k in(1,2,3)]
            pos=s.V.copy()
            for f,js in fing.items():
                d=js[1]-js[0];ax=np.cross(d,n);ang=[a*curl for a in((.95,1.35,.9) if f>1 else (.35,.55,.6))]
                if f==1: ax=np.cross(d,n+.8*(pb-ib)/np.linalg.norm(pb-ib))
                A=np.eye(4)
                for k in range(3):
                    R=np.eye(4);R[:3,:3]=axrot(ax,ang[k]);R[:3,3]=js[k]-R[:3,:3]@js[k];A=A@R;M[f'finger{f}-{k+1}'+S]=A.copy()
            acc=np.zeros_like(s.V);tot=np.zeros(len(s.V))
            for b,A in M.items():
                l=w.get(b,[]);i=np.array([x[0] for x in l],int);a=np.array([x[1] for x in l]);acc[i]+=a[:,None]*((A[:3,:3]@s.V[i].T).T+A[:3,3]-s.V[i]);tot[i]+=a
            s.V=s.V+acc
            grip=(ib+pb)/2+n*.075+(mb-wr)/np.linalg.norm(mb-wr)*.035
            s.J['handslot'+q]=grip;s.palm[q]=(n,(mb-wr)/np.linalg.norm(mb-wr),(ib-pb)/np.linalg.norm(ib-pb))
    def faces(s,groups=('body',)):
        q=[f for g,f in s.F if g in groups];return q
def skin_tex(name):
    im=cv2.imread(SK+name)[:,:,::-1];return im
if __name__=='__main__':
    h=Human([('macrodetails/universal-male-young-maxmuscle-averageweight',1),('macrodetails/caucasian-male-young',1)])
    for k,v in h.J.items(): print(k,np.round(v,2))
    print(h.palm)
