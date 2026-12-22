"""Every character of the game, sculpted around real bodies."""
import sys,time
from gear import *
from human import *
import anim
D=lambda v:A(v,float)
STEEL='#8b909a';DARK='#565a63';GOLD='#c4953f';BRONZE='#9a6a3a'
def sst(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def grime(p,bot,h):
    n=.5+.5*np.sin(p.V[:,0]*23+np.sin(p.V[:,2]*31)*2);p.tint(lambda V:.34+.66*sst(bot,bot+h,V[:,1]+.12*n))
def noise1(n,seed,k=3):
    r=np.random.default_rng(seed).random(n);
    for _ in range(k): r=(np.roll(r,1)+2*r+np.roll(r,-1))/4
    return (r-r.min())/(r.max()-r.min())
class Char:
    REF=None
    def __init__(s,name,targets,skin=None,height=2.4,hipfit=True):
        s.name=name;h=Human(targets,height)
        if hipfit and Char.REF: h=Human(targets,scale=h.k*Char.REF/h.J['hips'][1])
        s.h=h;s.b=Body(h);s.J=h.J;s.parts=[];s.skin=skin;s.hide=[];s.cape=None;s.d0=s.b.dist(0);s.d1=s.b.dist(.02);s.d2=s.b.dist(.045)
        s.body=s.b.only(['chest','spine','hips','neck']);s.head=s.J['head']
    # weights: vectors over bones, or 'skin' to follow the body
    def add(s,p,w='skin',mir=False,smooth=.04):
        if isinstance(w,str): p.W=np.hstack([s.b.skin(p.V,smooth=smooth),np.zeros((len(p.V),3))]) if w=='skin' else None
        if isinstance(w,str) and w!='skin': p.W=np.tile(bone(w),(len(p.V),1))
        elif callable(w): p.W=w(p.V)
        elif not isinstance(w,str): p.W=np.tile(w,(len(p.V),1))
        s.parts.append(p)
        if mir:
            q=Part(p.V*A([-1,1,1]),p.F[:,::-1],p.N*A([-1,1,1]),p.layer,p.C,p.metal,p.rough,p.emis,p.rep,p.name);W=p.W.copy();B=BN()
            for i,n in enumerate(B):
                if n.endswith('.l'): j=B.index(n[:-2]+'.r');W[:,[i,j]]=p.W[:,[j,i]]
            q.W=W;s.parts.append(q)
        return p
    def bbox(s,*js,m=.25): P=A([s.J[j] if isinstance(j,str) else j for j in js]);return P.min(0)-m,P.max(0)+m
    # a plate wrapped around a stretch of limb or trunk
    def wrap(s,a,b,t0,t1,off,only,tris,layer,col,metal=0,rough=.5,d=None,extra=None,res=.013,m=.24,w='skin',mir=False,add=None,**k):
        d=d or s.d1;Ja,Jb=[s.J[x] if isinstance(x,str) else D(x) for x in(a,b)];f=[OFF(d,off) if not callable(off) else (lambda p:d(p)-off(p)),s.b.limb(Ja,Jb,t0,t1),s.b.only(only)]
        if extra: f.append(extra)
        g=I(*f)
        if add: g=add(g)
        A0,B0=Ja+(Jb-Ja)*t0,Ja+(Jb-Ja)*t1;lo,hi=np.minimum(A0,B0)-m,np.maximum(A0,B0)+m
        return s.add(part(g,lo,hi,res,tris,layer,col,metal,rough,**k),w,mir)
    def band(s,a,b,t,wd,off,only,tris,layer,col,metal=0,rough=.5,**k):
        Ja,Jb=[s.J[x] if isinstance(x,str) else D(x) for x in(a,b)];L=np.linalg.norm(Jb-Ja);return s.wrap(a,b,t-wd/L/2,t+wd/L/2,off,only,tris,layer,col,metal,rough,**k)
    # bare body where it shows
    def flesh(s,show,tris,tint='#ffffff',layer='skin',rough=.55,smooth=True,keep=None):
        h=s.h;V=h.V;T=s.b.T;ok=show(V)[T].all(1);T=T[ok];C=np.tile(lin(tint),(len(V),1))
        if s.skin is not None:
            im=skin_tex(s.skin).astype(float)/255;H,W=im.shape[:2];uvi=np.zeros((len(V),2))
            for f in h.faces():
                for v,t in f: uvi[v]=h.T[t]
            C=C*lin(im[((1-uvi[:,1])*(H-1)).astype(int).clip(0,H-1),(uvi[:,0]*(W-1)).astype(int).clip(0,W-1)])
        u,inv=np.unique(T,return_inverse=True);v,f=fast_simplification.simplify(V[u].astype(np.float32),inv.reshape(-1,3).astype(np.int32),target_count=min(tris,len(T)-1),agg=3)
        i=cKDTree(V[u]).query(v)[1];p=Part(v,f,s.b.VN[u][i],layer,C[u][i],0,rough);s.add(p,'skin');return p
    def eyes(s,col='#d8d0c4',iris='#3a2a1c',glow=0,r=.021):
        for g in('helper-l-eye','helper-r-eye'):
            ids=sorted({v for f in s.h.faces((g,)) for v,_ in f});c=s.h.V[ids].mean(0);R=np.ptp(s.h.V[ids],0).max()/2
            p=part(ell(c,[R]*3),c-.05,c+.05,.008,90,'flat',col,0,.15,glow);q=p.V[:,2]>c[2]+R*.72;p.C[q]=lin(iris);s.add(p,'head')
    def sheet(s,P,col,layer='cloth',w=None,rough=.9,metal=0,**k):
        p=grid_part(P,layer,col,metal,rough,**k);s.add(p,w);return p
    def capew(s,ys,anchor='chest'):
        """weights down the three cape bones; ys = heights where each bone takes over"""
        def f(V):
            W=np.zeros((len(V),len(BN())));y=V[:,1];a=sst(ys[0]+.02,ys[0]-.12,y);b=sst(ys[1]+.15,ys[1]-.15,y);c=sst(ys[2]+.15,ys[2]-.15,y);W[:,BIX(anchor)]=1-a;W[:,BIX('cape1')]=a*(1-b);W[:,BIX('cape2')]=a*b*(1-c);W[:,BIX('cape3')]=a*b*c;return W
        return f
    def make_cape(s,col,top=1.99,bot=.32,w0=.25,w1=.50,cols=17,rows=15,z0=-.17,z1=-.36,seed=3,torn=.22,layer='cloth',folds=5,curve=.12,**k):
        r=np.random.default_rng(seed);P=np.zeros((rows,cols,3));tn=noise1(cols,seed,1);J=s.J
        for i in range(rows):
            v=i/(rows-1)
            for j in range(cols):
                u=j/(cols-1)*2-1;wd=w0+(w1-w0)*v**.8;am=.012+.05*v;fold=np.sin(u*np.pi*folds*.5+seed+v*.9)*am+np.sin(u*np.pi*folds*1.07+seed*2)*am*.45
                y=top+(bot-top)*v;
                if i>=rows-3: y+=torn*(tn[j]**2)*((i-rows+4)/3)
                z=z0+(z1-z0)*sst(0,1,v)-.075*np.sin(np.pi*min(1,v*1.5))**2+curve*u*u*(1-.35*v)+fold-.05*np.sin(np.pi*min(1,v*3))
                P[i,j]=[u*wd,y-(.03*u*u if i==0 else 0),z]
        ys=(top-.05,top-(top-bot)*.38,top-(top-bot)*.70);s.cape=[(ys[0],z0),(ys[1],z0+(z1-z0)*.4),(ys[2],z0+(z1-z0)*.8)]
        p=s.sheet(P,col,layer,s.capew(ys),flip=True,**k);grime(p,bot,.75);return p
    def skirtw(s,top=1.28,low=.65,leg=.85):
        def f(V):
            W=np.zeros((len(V),len(BN())));y=V[:,1];v=sst(top,top-.42,y)*leg;l=sst(-.13,.13,V[:,0]);k=sst(low+.12,low-.35,y)*.55;W[:,BIX('hips')]=1-v
            for q,a in(('.l',l),('.r',1-l)): W[:,BIX('upperleg'+q)]=v*a*(1-k);W[:,BIX('lowerleg'+q)]=v*a*k
            return W
        return f
    def make_skirt(s,col,top=1.30,bot=.2,r0=(.20,.15),r1=(.38,.36),cols=34,rows=12,folds=11,seed=2,torn=.1,arc_=(0,1),layer='cloth',amp=.03,zc=-.01,slit=None,w=None,**k):
        full=arc_==(0,1);P=np.zeros((rows,cols,3));tn=noise1(cols,seed,1);r=np.random.default_rng(seed);ph=r.random(3)*6
        for i in range(rows):
            v=i/(rows-1)
            for j in range(cols):
                t=arc_[0]+(arc_[1]-arc_[0])*j/(cols if full else cols-1);a=2*np.pi*t;q=v**.75;fo=(np.sin(a*folds+ph[0]+v*.6)+.5*np.sin(a*(folds*.5//1+3)+ph[1]))*amp*v**.8;rx=r0[0]+(r1[0]-r0[0])*q+fo;rz=r0[1]+(r1[1]-r0[1])*q+fo
                y=top+(bot-top)*v
                if i>=rows-3: y+=torn*tn[j]**2*((i-rows+4)/3)
                P[i,j]=[np.sin(a)*rx,y,np.cos(a)*rz+zc]
        p=s.sheet(P,col,layer,w or s.skirtw(top),closed=full,**k);grime(p,bot,.45);return p
    def save(s,path,ao=48):
        bake_ao(s.parts,ao);a=attrs(s.parts);w=Writer();w.j['materials'].append({'name':'kit'});rig=len(w.j['nodes']);w.j['nodes'].append({'name':'Rig'});b0=anim.add_skeleton(w,s.h);ch=[b0]
        cape=s.cape or [(1.95,-.15),(1.4,-.25),(.8,-.3)];par=b0+BI['chest'];pj=s.J['chest']
        for i,(y,z) in enumerate(cape):
            n=len(w.j['nodes']);p=A([0,y,z],float);w.j['nodes'].append({'name':EXTRA[i],'translation':[float(v) for v in p-pj]});w.j['nodes'][par].setdefault('children',[]).append(n);par=n;pj=p
        P=[s.J[b] for b in BONES]+[A([0,y,z],float) for y,z in cape];ib=np.tile(np.eye(4),(len(P),1,1));ib[:,:3,3]=-A(P);jn=[b0+i for i in range(len(BONES))]+[b0+len(BONES)+i for i in range(3)]
        w.j['skins']=[{'joints':jn,'skeleton':b0,'inverseBindMatrices':w.acc(ib.transpose(0,2,1).reshape(-1,16).astype(np.float32),'MAT4')}];w.j['meshes'].append({'name':s.name,'primitives':[prim(w,a)]});m=len(w.j['nodes']);w.j['nodes'].append({'name':s.name+'_Body','mesh':0,'skin':0});w.j['nodes'][rig]['children']=[b0,m];w.j['scenes'][0]['nodes']=[rig];w.save(path)
        import os;print(s.name,'tris',tris(s.parts),'verts',len(a['V']),os.path.getsize(path)//1024,'KB')
MALE=[('macrodetails/universal-male-young-averagemuscle-averageweight',.5),('macrodetails/universal-male-young-maxmuscle-averageweight',.5),('macrodetails/caucasian-male-young',1)]
BRUTE=[('macrodetails/universal-male-young-maxmuscle-averageweight',.75),('macrodetails/universal-male-young-maxmuscle-maxweight',.25),('macrodetails/caucasian-male-young',1)]
OLD=[('macrodetails/universal-male-old-averagemuscle-averageweight',1),('macrodetails/caucasian-male-young',1)]
FEM=[('macrodetails/universal-female-young-averagemuscle-averageweight',.6),('macrodetails/universal-female-young-maxmuscle-averageweight',.4),('macrodetails/caucasian-female-young',1)]
THIN=[('macrodetails/universal-male-old-minmuscle-minweight',1),('macrodetails/caucasian-male-young',1)]
ARM=lambda q:['upperarm'+q,'lowerarm'+q,'hand'+q]
LEG=lambda q:['upperleg'+q,'lowerleg'+q,'foot'+q,'toes'+q]
TR=['chest','spine','hips','neck']
def boots(c,col,top=.72,off=.03,layer='leather',rough=.55,tris_=520,metal=0):
    J=c.J;c.wrap('lowerleg.l','foot.l',top and .22,1.02,off,LEG('.l'),tris_//2,layer,col,metal,rough,mir=True)
    f=J['foot.l'];sole=SU(.03,ell([f[0]-.01,.055,.03],[.075,.075,.11]),ell([f[0]-.02,.05,.17],[.072,.055,.15]));c.add(part(lambda p:np.maximum(sole(p),-p[:,1]+.004),[f[0]-.15,0,-.16],[f[0]+.14,.2,.4],.012,tris_//2,layer,col,metal,rough),lambda V:foot_w(V,'.l'),True)
def foot_w(V,q):
    W=np.zeros((len(V),len(BN())));t=sst(.12,.2,V[:,2]);W[:,BIX('foot'+q)]=1-t;W[:,BIX('toes'+q)]=t;return W
def hood(c,col,off=.035,open_y=(2.13,2.40),open_w=.092,point=.10,layer='cloth',tris_=1100,rough=.9):
    """deep cowl with a draped collar"""
    H=c.head;cx=D([0,H[1]+.075,H[2]+.01]);sh=SU(.12,ell(cx,[.148,.178,.172]),ell(cx+[0,.0-point*.3,-.10-point*.35],[.085,.11,.10+point*.35]));
    neck=SU(.10,sh,ell([0,H[1]-.13,-.02],[.18,.17,.17]));hole=ell(cx+[0,-.028,.19],[open_w,.135,.22]);cav=ell(cx+[0,-.012,.03],[.112,.142,.145])
    lip=lambda p:.004*np.sin(p[:,1]*30+np.abs(p[:,0])*26-p[:,2]*20)
    f=lambda p:np.maximum(neck(p)+lip(p),-np.minimum(hole(p),cav(p)));low=H[1]-.20
    c.add(part(lambda p:np.maximum(f(p),low-p[:,1]),[-.26,low-.02,-.42],[.26,2.62,.3],.0125,tris_,layer,col,0,rough),lambda V:hood_w(V,H[1]))
def hood_w(V,hy):
    W=np.zeros((len(V),len(BN())));t=sst(hy-.17,hy-.02,V[:,1]);W[:,BIX('head')]=t;W[:,BIX('chest')]=(1-t)*.6;W[:,BIX('neck')]=(1-t)*.4;return W
def mantle(c,col,layer='cloth',drop=.30,spread=.46,cols=36,rows=7,seed=5,torn=.08,top=2.04,rough=.9,amp=.02,**k):
    """short shoulder cape all the way round"""
    P=np.zeros((rows,cols,3));tn=noise1(cols,seed,1)
    for i in range(rows):
        v=i/(rows-1)
        for j in range(cols):
            a=2*np.pi*j/cols;sx,cz=np.sin(a),np.cos(a);rx=.13+(spread-.13)*v**.62;rz=.13+(.27-.13)*v**.7;fo=np.sin(a*9+seed)*amp*v;y=top-(drop*v**1.5)-.10*v*abs(sx)**2*0+.0
            if i>=rows-2: y+=torn*tn[j]**2*(i-rows+3)/2
            P[i,j]=[sx*(rx+fo),y,cz*(rz+fo)-.02]
    def w(V):
        W=np.zeros((len(V),len(BN())));o=sst(.2,.46,np.abs(V[:,0]))*.6;W[:,BIX('chest')]=1-o;W[:,BIX('upperarm.l')]=o*(V[:,0]>0);W[:,BIX('upperarm.r')]=o*(V[:,0]<=0);return W
    return c.sheet(P,col,layer,w,rough=rough,closed=True,**k)
def belt(c,y=1.27,col='#3a2618',off=.05,wd=.07,buckle=GOLD,tris_=260):
    c.wrap([0,y-1,0],[0,y+1,0],.5-wd/4,.5+wd/4,off,['hips','spine','chest','upperleg.l','upperleg.r'],tris_,'leather',col,0,.5,d=c.d1,m=.34,res=.014)
    z=.0
    P=np.stack([np.zeros(60),np.full(60,y),np.linspace(0,.5,60)],1);z=P[np.argmin(np.abs(c.d1(P)-off)),2]
    if buckle: c.add(part(SUB(box([0,y,z],[.052,.046,.016],r=.01),box([0,y,z+.02],[.03,.026,.03])),[-.1,y-.1,z-.05],[.1,y+.1,z+.05],.0075,140,'gild',buckle,1,.35),'hips')
    return z
def gauntlet(c,q,col,off=.016,layer='plate',metal=1,rough=.4,tris_=420):
    J=c.J;d=c.d0;c.add(part(I(OFF(d,off),c.b.only(['hand'+q,'handslot'+q])),*c.bbox('hand'+q,'handslot'+q,m=.16),.0105,tris_,layer,col,metal,rough),'hand'+q,True)
def lathe(c,ax,prof,n,layer,col,metal=0,rough=.5,emis=0,**k):
    """ring profile [(along, radius)...] around an axis"""
    ax=D(ax)/np.linalg.norm(ax);t=np.cross(ax,[1,0,0] if abs(ax[0])<.8 else [0,0,1]);t/=np.linalg.norm(t);b=np.cross(ax,t);P=A([[D(c)+ax*y+(t*np.cos(a)+b*np.sin(a))*r for a in np.linspace(0,2*np.pi,n,endpoint=False)] for y,r in prof]);return grid_part(P,layer,col,metal,rough,emis,closed=True,double=False,**k)

def strap(c,n,o,wd,off,col,tris_=220,only=('chest','spine','hips'),layer='leather',metal=0,rough=.5,mir=False,w='skin'):
    n=D(n)/np.linalg.norm(n);o=D(o);c.add(part(lambda p:np.maximum(np.maximum(c.d1(p)-off,np.abs((p-o)@n)-wd/2),c.b.only(list(only))(p)),[-.5,1.0,-.45],[.5,2.15,.45],.0125,tris_,layer,col,metal,rough),w,mir)
def sleeve(c,col,t0=.0,t1=1.05,r0=.085,r1=.17,drop=.22,cols=16,rows=7,layer='cloth',torn=.05,seed=4,a='lowerarm.l',b='hand.l',**k):
    A0,B0=c.J[a],c.J[b];L=np.linalg.norm(B0-A0);ax=(B0-A0)/L;dn=D([0,-1,0]);dn=dn-ax*(dn@ax);dn/=np.linalg.norm(dn);sd=np.cross(ax,dn);P=np.zeros((rows,cols,3));tn=noise1(cols,seed,1)
    for i in range(rows):
        v=i/(rows-1);t=t0+(t1-t0)*v
        for j in range(cols):
            q=2*np.pi*j/cols;r=r0+(r1-r0)*v**1.4+.012*v*np.sin(q*5+seed);cd=np.cos(q);P[i,j]=A0+ax*(t*L-(torn*tn[j]**2 if i==rows-1 else 0))+dn*(cd*r+drop*v**2*(cd*.5+.5))+sd*np.sin(q)*r
    n=len(c.parts);p=c.sheet(P,col,layer,'lowerarm.l',closed=True,flip=False,**k);c.parts.pop();c.add(p,'lowerarm.l',True);return p
def tunic(c,col,off=.03,layer='cloth',rough=.9,tris_=800,arms=True,t1=1.02,low=-.35,d=None):
    c.wrap('hips','neck',low,t1,off,TR+['upperarm.l','upperarm.r','upperleg.l','upperleg.r'],tris_,layer,col,0,rough,m=.4,d=d or c.d1)
    if arms: c.wrap('upperarm.l','lowerarm.l',.05,1.12,off,ARM('.l'),240,layer,col,0,rough,mir=True);c.wrap('lowerarm.l','hand.l',-.1,.98,off-.008,ARM('.l'),220,layer,col,0,rough,mir=True)
def trousers(c,col,off=.024,layer='cloth',rough=.9,t1=.5):
    wr=lambda p:off+.006*np.sin(p[:,1]*60+p[:,0]*20);c.wrap('hips',[0,.9,0],-.15,1.3,off,['hips','upperleg.l','upperleg.r'],420,layer,col,0,rough,m=.36);c.wrap('upperleg.l','lowerleg.l',.2,1.08,wr,LEG('.l'),330,layer,col,0,rough,mir=True)
    if t1: c.wrap('lowerleg.l','foot.l',-.05,t1,wr,LEG('.l'),220,layer,col,0,rough,mir=True)
def bracer(c,col,gold=None,t=(.25,.92),off=.03,layer='leather',metal=0,rough=.5):
    c.wrap('lowerarm.l','hand.l',t[0],t[1],off,ARM('.l'),220,layer,col,metal,rough,w='lowerarm.l',mir=True)
    if gold:
        for x in t: c.band('lowerarm.l','hand.l',x,.018,off+.012,ARM('.l'),90,'gild',gold,1,.36,w='lowerarm.l',mir=True)
def horn(c,pts,r,col,layer='bone',n=9,rows=12,mir=True,w='head',tw=0,metal=0,rough=.5,**k):
    """tapered curved horn through control points"""
    P=A(pts,float);t=np.linspace(0,1,rows);m=len(P)-1;from math import comb;C=sum(comb(m,i)*((1-t)**(m-i)*t**i)[:,None]*P[i] for i in range(m+1));T=np.gradient(C,axis=0);T/=np.linalg.norm(T,axis=1,keepdims=True);u=np.cross(T,[.2,.1,1.]);u/=np.linalg.norm(u,axis=1,keepdims=True);v=np.cross(T,u);R_=r*(1-t)**.75+.002;R_=R_*(1+.10*(np.arange(rows)%2)*(1-t));G=A([[C[i]+(u[i]*np.cos(a)+v[i]*np.sin(a))*R_[i] for a in np.linspace(0,2*np.pi,n,endpoint=False)] for i in range(rows)])
    p=grid_part(G,layer,col,metal,rough,closed=True,double=False,flip=False,**k)
    if ((p.V-np.repeat(C,n,0))*p.N).sum()<0: p.F=p.F[:,::-1];p.N=-p.N
    p.tint(lambda V:np.repeat(1-.55*t[::1],n)[:len(V)]);c.add(p,w,mir)
def hair(c,col,length=.0,hair_y=.10,back=True,tris_=700,off=.022):
    H=c.head;d=c.d0;st=lambda p:.006*np.sin(p[:,0]*140+p[:,2]*90+p[:,1]*25);cz=H[2]
    cut=lambda p:np.maximum((H[1]+.02)-p[:,1]+(p[:,2]-cz)*1.35-.02,-(p[:,1]-(H[1]-.02)))   # hairline rises to the front
    f=lambda p:np.maximum(d(p)-off-st(p),cut(p))
    if length:
        L=lambda p:np.maximum(SU(.05,ell([0,H[1]-.02,cz-.09],[.125,.17,.075]),ell([0,H[1]-.10-length*.4,cz-.13],[.115,.10+length*.7,.05]))(p)-st(p)*1.6,-d(p)+.002);g=f;f=lambda p:np.minimum(g(p),L(p))
    c.add(part(f,[-.24,H[1]-.25-length*1.3,cz-.36],[.24,H[1]+.34,cz+.3],.011,tris_,'fur',col,0,.75),lambda V:hood_w(V,H[1]-.02))
def beard(c,col,length=.12,tris_=420):
    H=c.head;d=c.d0;cz=H[2]+.10;st=lambda p:.006*np.sin(p[:,0]*150+p[:,1]*20);
    f=lambda p:np.maximum(np.maximum(d(p)-.020-st(p),p[:,1]-(H[1]-.045+np.clip(np.abs(p[:,0])-.030,0,.07)*1.5)),-(p[:,2]-(H[2]+.035)));mo=MIR(ell([.028,H[1]-.012,cz+.092],[.034,.011,.02]));g=lambda p:np.minimum(ell([0,H[1]-.085-length*.55,cz+.03],[.055+length*.12,.045+length*.62,.040])(p)-st(p),mo(p)-st(p)*.5)
    c.add(part(SU(.03,f,g),[-.2,H[1]-.2-length*1.3,H[2]-.05],[.2,H[1]+.12,H[2]+.3],.0105,tris_,'fur',col,0,.8),'head')
def beads(c,pts,r,col,layer='wood',metal=0,rough=.4,w='skin',mir=False,tr=36):
    for q in pts: c.add(part(ell(q,[r]*3),D(q)-r*1.4,D(q)+r*1.4,r*.5,tr,layer,col,metal,rough),w,mir)
def furmantle(c,col,tris_=1100,off=.075):
    d=c.d2;sp=lambda p:.022*np.sin(p[:,0]*33+p[:,2]*21)*np.sin(p[:,1]*29+p[:,2]*17)+.012*np.sin(p[:,0]*70+p[:,1]*50);cut=lambda p:np.maximum((1.80+.05*np.sin(p[:,0]*26)-.9*np.clip(np.abs(p[:,0])-.26,0,1)-.10*(p[:,2]<0))-p[:,1],np.maximum(np.abs(p[:,0])-.44,p[:,1]-2.10+.35*np.abs(p[:,0])))
    c.add(part(lambda p:np.maximum(np.maximum(d(p)-off-sp(p),cut(p)),-ell([0,2.14,.06],[.105,.12,.15])(p)),[-.5,1.45,-.45],[.5,2.25,.45],.0145,tris_,'fur',col,0,.95),lambda V:mw(V))
def mw(V):
    W=np.zeros((len(V),len(BN())));o=sst(.18,.42,np.abs(V[:,0]))*.7;W[:,BIX('chest')]=1-o;W[:,BIX('upperarm.l')]=o*(V[:,0]>0);W[:,BIX('upperarm.r')]=o*(V[:,0]<=0);return W
