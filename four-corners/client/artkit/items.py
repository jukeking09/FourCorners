"""Weapons, props and dungeon furniture (kept on the old names and sizes so the game code does not change)."""
from chars import *
import heroes,undead,os
IRON='#5b5d62';WOOD='#5a3d26';WOOD2='#3f2a1a';OLDW='#6a5038';STONE='#7d7a75';STONE2='#5f5d5b';WAX='#cdbd97';LEA='#3a2417'
rg=np.random.default_rng(11)
def mk(V,F,N,layer,col,metal=0,rough=.5,emis=0,uv=None): p=Part(V,F,N,layer,col,metal,rough,emis);p.uv=None if uv is None else A(uv,float);return p
def quads(Q,layer,col,metal=0,rough=.5,emis=0,uv=None):
    Q=A(Q,float);n=np.cross(Q[:,1]-Q[:,0],Q[:,3]-Q[:,0])+np.cross(Q[:,3]-Q[:,2],Q[:,1]-Q[:,2]);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9);k=np.arange(len(Q))[:,None]*4;F=np.concatenate([k+[0,1,2],k+[0,2,3]]);return mk(Q.reshape(-1,3),F,np.repeat(n,4,0),layer,col,metal,rough,emis,uv)
def cbox(c,h,bev=.015,R=None,layer='wood',col=WOOD,metal=0,rough=.8,jit=.0,long=None):
    """box with chamfered edges; wood grain runs along the longest side"""
    c,h=D(c),D(h);b=min(bev,h.min()*.9);pts={};Q=[];S=[(x,y,z) for x in(-1,1) for y in(-1,1) for z in(-1,1)];j={s:rg.normal(0,jit,3) if jit else 0 for s in S}
    def P(s,ax): q=D(s)*h-D(s)*b;q[ax]=s[ax]*h[ax];return q+j[s]
    for ax in range(3):
        a1,a2=(ax+1)%3,(ax+2)%3
        for sg in(-1,1):
            f=[]
            for u,v in((-1,-1),(1,-1),(1,1),(-1,1)): s=[0,0,0];s[ax]=sg;s[a1]=u;s[a2]=v;f.append(P(tuple(s),ax))
            Q.append(f if sg>0 else f[::-1])
            # edge chamfers between axis ax and a1
        for sg in(-1,1) if bev else ():
            for tg in(-1,1):
                s0=[0,0,0];s0[ax]=sg;s0[a1]=tg;s1=list(s0);s0[a2]=-1;s1[a2]=1;s0,s1=tuple(s0),tuple(s1);f=[P(s0,ax),P(s0,a1),P(s1,a1),P(s1,ax)];Q.append(f if sg*tg>0 else f[::-1])
    Q=A(Q);uv=None
    if layer=='wood':
        l=int(np.argmax(h)) if long is None else long;o=[a for a in range(3) if a!=l];w=max(h[o[0]],h[o[1]]);V=Q.reshape(-1,3);u0=rg.random()*3;k=rg.integers(0,4);t=(V[:,o[0]]+V[:,o[1]])*.5/w;uv=np.stack([V[:,l]*.55+u0,(k+.5+t*.36)/4],1)
    p=quads(Q,layer,col,metal,rough,uv=uv);p.C*=rg.uniform(.82,1.12)
    if R is not None: p.V=p.V@A(R).T;p.N=p.N@A(R).T
    p.V=(p.V+c).astype(np.float32);return p
def loft(sec,shape,layer,col,metal=1,rough=.3,sharp=True,caps=True):
    """sections (y, half width, half thickness, x offset, z offset) of a 2D outline"""
    sh=A(shape,float);n=len(sh);S=A([list(s)+[0]*(5-len(s)) for s in sec],float);R_=np.stack([np.stack([sh[:,0]*s[1]+s[3],np.full(n,s[0]),sh[:,1]*s[2]+s[4]],1) for s in S]);V=[];F=[];N=[]
    for j in range(n):
        k=(j+1)%n;a=R_[:,j];b=R_[:,k];o=len(V)
        t=np.gradient(a+b,axis=0);nn=np.cross(t,b-a);w=np.linalg.norm(nn,axis=1,keepdims=True)
        for i in range(len(S)):
            nn[i]=nn[i]/w[i] if w[i]>1e-9 else (nn[i-1] if i else nn[min(i+1,len(S)-1)])
        for i in range(len(S)): V+=[a[i],b[i]];N+=[nn[i],nn[i]]
        for i in range(len(S)-1): q=o+i*2;F+=[(q,q+2,q+3),(q,q+3,q+1)]
    V,F,N=A(V),A(F),A(N);cen=R_.mean(1)
    # outward check
    T=V[F];c=T.mean(1);y=np.interp(c[:,1],S[:,0],np.arange(len(S)));ce=A([cen[int(round(q))] for q in y]);fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
    if (fn*(c-ce)*[1,0,1]).sum()<0: F=F[:,::-1]
    if (N*(V-np.repeat(np.tile(cen,(n,1)),2,0))*[1,0,1]).sum()<0: N=-N
    P=[mk(V,F,N,layer,col,metal,rough)]
    if caps:
        for e,s_ in((0,-1),(-1,1)):
            if S[e,1]<.004: continue
            v=np.concatenate([R_[e],cen[e][None]]);f=[(n,j,(j+1)%n) for j in range(n)];f=A(f);T=v[f];q=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])[:,1].sum()
            if q*s_<0: f=f[:,::-1]
            P.append(mk(v,f,np.tile([0,s_,0.],(n+1,1)),layer,col,metal,rough))
    return P
DIA=[(1,0),(.30,.62),(0,.42),(-.30,.62),(-1,0),(-.30,-.62),(0,-.42),(.30,-.62)]   # bladed section with a fuller
EDGE=[(1,0),(.55,.75),(-.8,1),(-1,.6),(-1,-.6),(-.8,-1),(.55,-.75)]
RND=lambda n:[(np.cos(a),np.sin(a)) for a in np.linspace(0,2*np.pi,n,endpoint=False)]
def rod(a,b,r0,r1=None,n=8,layer='wood',col=WOOD,metal=0,rough=.7,rings=1,bulge=0):
    r1=r0 if r1 is None else r1;a,b=D(a),D(b);L=np.linalg.norm(b-a);P=loft([(L*i/rings,(r0+(r1-r0)*i/rings)*(1+bulge*np.sin(np.pi*i/rings)),)*1+((r0+(r1-r0)*i/rings)*(1+bulge*np.sin(np.pi*i/rings)),) for i in range(rings+1)],RND(n),layer,col,metal,rough)
    # smooth the round sides
    p=P[0];p.N=p.V*[1,0,1.];p.N=(p.N/np.maximum(np.linalg.norm(p.N,axis=1,keepdims=True),1e-9)).astype(np.float32)
    if layer in('wood','wrap'): an=np.arctan2(p.V[:,2],p.V[:,0]);p.uv=np.stack([p.V[:,1]*.55*(1 if layer=='wood' else 5),.125+an*.03*(1 if layer=='wood' else 4)],1)
    M=arc(D([0,1,0]),(b-a)/L) if (b-a)[1]/L>-.999 else np.diag([1.,-1,-1])
    for q in P: q.xf(M,a)
    return P
def turned(prof,n=12,layer='wood',col=WOOD,metal=0,rough=.6,c=(0,0,0),uvk=None,emis=0):
    p=lathe(D(c),[0,1,0],prof,n,layer,col,metal,rough,emis);
    if (p.N*(p.V-D(c))*[1,0,1]).sum()<0: p.F=p.F[:,::-1];p.N=-p.N
    a=np.arctan2(p.V[:,2]-c[2],p.V[:,0]-c[0])
    return p
def grip(y0,y1,r=.028,col=LEA): return rod([0,y0,0],[0,y1,0],r,r*.92,8,'wrap',col,0,.6,3,.12)
def ball(c,r,layer,col,metal=0,rough=.4,emis=0,tr=90): r=[r]*3 if np.isscalar(r) else r;return part(ell(c,r),D(c)-A(r)-.02,D(c)+A(r)+.02,max(min(r)/3.2,.006),tr,layer,col,metal,rough,emis)
def gem(c,r,col): 
    c=D(c);v=A([[r,0,0],[0,0,r],[-r,0,0],[0,0,-r],[0,r*1.6,0],[0,-r*1.6,0]])+c;Q=[]
    for i in range(4): j=(i+1)%4;Q+=[[v[i],v[4],v[4],v[j]][:4],[v[j],v[5],v[5],v[i]]]
    F=[];V=[];N=[]
    for i in range(4):
        j=(i+1)%4
        for t in((v[i],v[4],v[j]),(v[j],v[5],v[i])):
            n=np.cross(t[1]-t[0],t[2]-t[0]);n/=np.linalg.norm(n);n=n if n@(sum(t)/3-c)>0 else -n;o=len(V);f=(o,o+1,o+2) if np.cross(t[1]-t[0],t[2]-t[0])@n>0 else (o,o+2,o+1);V+=t;N+=[n]*3;F.append(f)
    return mk(V,F,N,'flat',col,.0,.1,.55)
# ---------- weapons ----------
def sword(L=1.41,w=.072,y0=.09,guard=.24,col='#c2c7d0',g=GOLD,gemc='#c22a2a',pom=-.35,style=0,layer='plate',gl='gild',rough=.24):
    P=loft([(y0,w,.017),(y0+(L-y0)*.25,w*.92,.016),(y0+(L-y0)*.8,w*.74,.012),(L-w*1.9,w*.62,.010),(L,.001,.001)],DIA,'flat' if layer=='plate' else layer,col,.82,.36 if layer=='plate' else rough);P+=grip(pom+.05,y0-.02,.026 if L<1.6 else .03)
    if style==0:
        for s in(1,-1): P+=[part(SU(.012,cap([0,y0,0],[s*guard*.75,y0+.015,0],.022,.017),cap([s*guard*.75,y0+.015,0],[s*guard,y0+.075,0],.017,.022)),[min(0,s*guard)-.05,y0-.06,-.05],[max(0,s*guard)+.05,y0+.13,.05],.0095,150,gl,g,1,.34)]
        P+=[ball([0,pom,0],[.05,.045,.034],gl,g,1,.34,tr=110),gem([0,y0+.005,.024],.020,gemc),gem([0,y0+.005,-.024],.020,gemc)]
    else:
        for s in(1,-1): P+=loft([(0,.022,.022),(guard*.5,.030,.018),(guard,.002,.004)],RND(4),gl,g,1,.4)[:1];q=P[-1];q.xf(axrot([0,0,1],-s*np.pi/2*1.12),[0,y0+.005,0])
        P+=[ball([0,pom,0],[.036,.05,.036],gl,g,1,.4,tr=80)]
    return P
def axehead(x0,x1,y,hh,th=.02,beard=.6,col='#8f939b',layer='plate',back=True,rough=.35):
    """crescent blade growing from the haft towards +x (or -x)"""
    s=1 if x1>x0 else -1;L=abs(x1-x0);pts=[];ts=np.linspace(-1,1,11)
    edge=[(x0+s*(L-(.18*L)*(t*t)),y+t*hh*(1.12 if t>0 else 1.0+beard*.35)-(.0 if t>0 else beard*.05)) for t in ts];inn=[(x0+s*L*.32,y+hh*.34),(x0,y+hh*.22),(x0,y-hh*.22),(x0+s*L*.32,y-hh*.42)]
    P_=edge+inn;f=poly2(P_[::s],th=th,bev=.17);return [part(f,[min(x0,x1)-.05,y-hh*1.6,-.05],[max(x0,x1)+.05,y+hh*1.5,.05],.0105,420,layer,col,1,rough,crease=22)]
def W_axe1(): return rod([0,-.27,0],[0,.97,0],.026,.022,8,'wood',WOOD,rings=2)+grip(-.22,.12,.031)+axehead(-.02,-.42,.74,.20)+axehead(.02,.13,.76,.05,.018,0)+[ball([0,.98,0],[.03,.045,.03],'gild',BRONZE,1,.4,tr=60)]
def W_axe2(): 
    P=rod([0,-.43,0],[0,1.25,0],.032,.026,8,'wood',WOOD2,rings=2)+grip(-.38,-.05,.038)+grip(.30,.52,.036)+axehead(-.02,-.56,.95,.30,.026)+axehead(.02,.56,.95,.30,.026);P+=loft([(1.16,.03,.03),(1.34,.002,.002)],RND(4),'plate',IRON,1,.35);return P+[part(cyl([0,.80,0],[0,1.10,0],.046,.046,.012),[-.08,.76,-.08],[.08,1.14,.08],.0125,130,'gild',BRONZE,1,.4)]
def W_xbow(w=.46,L=.94,col=WOOD2,met=IRON,bone_=False):
    P=[cbox([0,.02,L*.35],[.035,.045,L*.62],.014,None,'wood',col),cbox([0,-.07,-.12],[.026,.06,.10],.012,axrot([1,0,0],.5),'wood',col),cbox([0,.075,L*.45],[.012,.012,L*.48],.004,None,'plate',met,1,.4)]
    z=L*.86;pts=[[0,.05,z],[w*.45,.06,z+.04],[w*.85,.06,z-.06],[w,.06,z-.20]]
    for s in(1,-1):
        for a,b,r0,r1 in zip(pts,pts[1:],(.03,.026,.02),(.026,.02,.010)): P+=rod(D(a)*[s,1,1],D(b)*[s,1,1],r0,r1,6,'bone' if bone_ else 'plate','#8a7c62' if bone_ else met,0 if bone_ else 1,.45)
        P+=rod(D(pts[-1])*[s,1,1],[0,.07,L*.30],.0045,.0045,3,'flat','#c9bfa6',0,.8)
    P+=rod([0,.09,L*.30],[0,.09,L*1.0],.010,.010,5,'wood','#7a6040')+loft([(0,.02,.02),(.07,.001,.001)],RND(4),'plate','#b0b4ba',1,.3);
    for q in P[-2:]: q.xf(axrot([1,0,0],np.pi/2),[0,.09,L*1.0])
    P+=[part(torus([0,.05,L*1.02],[0,1,0],.06,.012),[-.09,.02,L*.9],[.09,.08,L*1.12],.0095,110,'plate',met,1,.45)]
    return P
def W_dagger(): return sword(.98 if False else .80,.048,.085,.12,'#b9bec8',BRONZE,'#2f9e57',-.20,1)
def shield(kind,col,met=IRON,trim=GOLD):
    # faces +z, dished; the grip is on the back
    dome=lambda R,b:(lambda p:np.maximum(np.abs(p[:,2]-.05+(p[:,0]**2+p[:,1]**2)*b)-.020,-.05))
    out={'round':lambda p:np.hypot(p[:,0],p[:,1])-.43,'square':lambda p:np.maximum(np.abs(p[:,0])-.36+.0*p[:,1],np.abs(p[:,1])-.58),
         'badge':lambda p:np.maximum(np.abs(p[:,0])-.41*np.clip(1-np.clip(-p[:,1]-.02,0,1)**1.7*3.9,0,1),np.maximum(p[:,1]-.46+.05*np.cos(p[:,0]*7.6),-p[:,1]-.53)),
         'spikes':lambda p:np.maximum(np.abs(p[:,0])-.46*np.clip(1-np.clip(-p[:,1]+.05,0,1)**1.6*2.6,0,1)-.03*np.cos(p[:,1]*20),np.maximum(p[:,1]-.44+.12*np.abs(np.cos(p[:,0]*5)),-p[:,1]-.55))}[kind]
    b=.45;d=dome(1,b);lo,hi=[-.55,-.65,-.14],[.55,.65,.14];lay,mt,ro=('wood',0,.7) if kind=='round' else ('plate',1,.42)
    P=[part(lambda p:np.maximum(d(p),out(p)),lo,hi,.0165,420,lay,col,mt,ro),part(lambda p:np.maximum(np.abs(p[:,2]-.05+(p[:,0]**2+p[:,1]**2)*b)-.032,np.abs(out(p)+.022)-.026),lo,hi,.0155,620,'gild' if trim else 'plate',trim or met,1,.4)]
    P+=[ball([0,0,.06],[.10,.10,.075],'plate',met,1,.35,tr=150),cbox([0,0,-.075],[.022,.12,.016],.008,None,'leather',LEA)]
    if kind=='round':
        for a in range(4): t=a*np.pi/2+.785;P.append(ball([.29*np.cos(t),.29*np.sin(t),.035],.026,'plate',met,1,.35,tr=36))
        P.append(cbox([0,0,.035],[.40,.03,.012],.006,None,'plate',met,1,.45))
    if kind=='badge': P+=[part(lambda p:np.maximum(np.abs(p[:,2]-.066+(p[:,0]**2+p[:,1]**2)*b)-.02,np.minimum(np.maximum(np.abs(p[:,0])-.026,np.abs(p[:,1]+.02)-.36),np.maximum(np.abs(p[:,1]-.13)-.026,np.abs(p[:,0])-.27))),lo,hi,.0125,260,'gild',trim or GOLD,1,.36)]
    if kind=='square':
        for y in(-.36,.36): P.append(part(lambda p,y=y:np.maximum(np.abs(p[:,2]-.066+(p[:,0]**2+p[:,1]**2)*b)-.014,np.maximum(np.abs(p[:,1]-y)-.022,np.abs(p[:,0])-.33)),lo,hi,.0125,110,'gild',trim or GOLD,1,.4))
    if kind=='spikes':
        for x,y in((0,0),(.25,.2),(-.25,.2),(.2,-.18),(-.2,-.18)): z=.05-(x*x+y*y)*b;q=loft([(0,.045,.045),(.09,.025,.025),(.20 if x==0 else .15,.001,.001)],RND(5),'plate',IRON,1,.35);[k.xf(axrot([1,0,0],np.pi/2),[x,y,z+(.05 if x==0 else 0)]) for k in q];P+=q
    return P
def book(open_=False,col='#4a1d1d'):
    if not open_: return [cbox([0,0,0],[.055,.25,.19],.012,None,'flat','#c4b48c',0,.9),cbox([.064,0,0],[.014,.27,.205],.008,None,'leather',col),cbox([-.064,0,0],[.014,.27,.205],.008,None,'leather',col),cbox([0,0,-.195],[.07,.27,.016],.008,None,'leather',col)]+[cbox([s*.075,y,z],[.010,.045,.04],.006,None,'gild',GOLD,1,.4) for s in(1,-1) for y in(-.225,.225) for z in(.165,-.165)]+[gem([.085,0,0],.045,'#b04bff')]
    P=[]
    for s in(1,-1):
        R=axrot([0,1,0],-s*.22);P+=[cbox([s*.20,0,.02],[.19,.27,.012],.008,R,'leather',col),cbox([s*.19,0,.055],[.175,.25,.026],.010,R,'flat','#cdbd94',0,.95)]
        for i in range(6): P.append(cbox(D([s*.19,0,.086])+R@D([0,.17-.065*i,0]),[.12-.03*((i*7)%3)*.5,.008,.0025],.001,R,'flat','#3a2030',0,.9))
        P.append(cbox([s*.36,.23,.0],[.03,.04,.022],.006,R,'gild',GOLD,1,.4))
    return P+[ball([0,0,.10],.03,'flat','#c07bff',0,.2,.5,60)]
def W_staff(col=WOOD2,orb='#58b6ff',met=GOLD,b=.0,lay='wood'):
    pts=[[0,-.9,0],[.01,-.4,.005],[-.01,.1,0],[.012,.55,0],[0,.88,0]];P=[]
    for i,(a,c) in enumerate(zip(pts,pts[1:])): P+=rod(a,c,.026+.004*i,.030+.004*i,8,lay,col,rings=1)
    P+=[turned([(-.92,.001),(-.9,.03),(-.8,.036),(-.78,.026)],8,'gild',met,1,.4)];P+=grip(-.12,.2,.036)
    for i in range(4):
        a=i*np.pi/2;o=D([np.cos(a),0,np.sin(a)]);c=Dummy();horn(c,[D([0,.82,0])+o*.03,D([0,.92,0])+o*.18,D([0,1.12,0])+o*.17,D([0,1.25,0])+o*.05],.026,met,'gild',6,9,mir=False,metal=1,rough=.38);P+=c.parts
    return P+[ball([0,1.05,0],.088,'flat',orb,0,.12,.75,170),turned([(.80,.034),(.83,.058),(.87,.05),(.90,.03)],10,'gild',met,1,.4)]
class Dummy:
    def __init__(s): s.parts=[]
    def add(s,p,*a): s.parts.append(p)
def W_wand(): return rod([0,-.10,0],[0,.52,0],.022,.012,7,'wood','#2c1c14',rings=2)+grip(-.22,-.02,.026)+[ball([0,-.24,0],.032,'gild',GOLD,1,.35,tr=60),gem([0,.60,0],.045,'#66d0ff'),turned([(.47,.012),(.50,.034),(.53,.018)],8,'gild',GOLD,1,.35)]
def W_skblade():
    P=loft([(.07,.075,.016,.0),(.3,.085,.015,.02),(.55,.075,.014,.045),(.8,.095,.013,.04),(1.0,.06,.010,.07),(1.17,.002,.002,.15)],EDGE,'rust','#87807a',1,.42);P+=grip(-.28,.05,.028,'#2b1d14');c=Dummy()
    for s in(1,-1): horn(c,[[0,.06,0],[s*.13,.05,0],[s*.20,.12,0],[s*.24,.2,0]],.028,'#8d7f63',n=6,rows=6,mir=False)
    return P+c.parts+[ball([0,-.30,0],[.04,.045,.04],'bone','#a89a7c',tr=70)]
def W_skaxe(): 
    P=rod([0,-.25,0],[0,1.0,0],.028,.024,7,'bone','#a39575',rings=2)+grip(-.2,.1,.034,'#2b1d14')+axehead(-.02,-.47,.74,.25,.022,.6,'#7b746f','rust',rough=.5);c=Dummy();horn(c,[[0,.78,0],[.18,.80,0],[.32,.74,0],[.46,.60,0]],.05,'#4a4038',n=7,rows=8,mir=False);return P+c.parts
def sk_skull(k=.8,n=420):
    V,F=undead.abone('skull');V,F,N=undead.simp(V,F,n);o=V.mean(0);p=mk((V-o)*1.4*k,F,N,'bone','#b8aa88',0,.62);return p
def W_skstaff():
    P=[];pts=[[0,-.85,0],[.012,-.3,.01],[-.012,.2,0],[0,.86,0]]
    for a,c in zip(pts,pts[1:]): P+=rod(a,c,.026,.026,7,'wood','#33261d')
    P+=grip(-.12,.2,.034,'#3a2a1c');s=sk_skull(.85);s.xf(None,[0,1.0,0]);c=Dummy()
    for sx in(1,-1): horn(c,[[sx*.05,1.08,0],[sx*.22,1.12,0],[sx*.27,1.28,.02],[sx*.12,1.40,.05]],.036,'#3a322b',n=7,rows=9,mir=False)
    return P+[s]+c.parts+[ball([sx*.045,1.0,.115],.018,'flat','#b45bff',0,.2,1.,40) for sx in(1,-1)]
WEAPONS={'axe_1handed':W_axe1,'axe_2handed':W_axe2,'crossbow_1handed':lambda:W_xbow(),'crossbow_2handed':lambda:W_xbow(.60,1.14,'#4a2c18',BRONZE),'dagger':W_dagger,
 'shield_badge':lambda:shield('badge','#4a5160'),'shield_badge_color':lambda:shield('badge','#5a1a1c'),'shield_round':lambda:shield('round',WOOD,IRON,None),'shield_round_barbarian':lambda:shield('round',WOOD2,BRONZE,BRONZE),'shield_round_color':lambda:shield('round','#4a2220',IRON,GOLD),
 'shield_spikes':lambda:shield('spikes','#4b4d53',IRON,None),'shield_spikes_color':lambda:shield('spikes','#3a1c1e',IRON,BRONZE),'shield_square':lambda:shield('square','#5f646e'),'shield_square_color':lambda:shield('square','#1f3350'),
 'spellbook_closed':lambda:book(),'spellbook_open':lambda:book(True),'staff':W_staff,'sword_1handed':sword,'sword_2handed':lambda:sword(1.96,.085,.13,.40,'#b4bac6',DARK,'#2f7fd0',-.40),'sword_2handed_color':lambda:sword(1.96,.092,.13,.42,'#a9afbb',GOLD,'#e0641e',-.40),'wand':W_wand,
 'skeleton_blade':W_skblade,'skeleton_axe':W_skaxe,'skeleton_staff':W_skstaff,'skeleton_crossbow':lambda:W_xbow(.56,1.12,'#33261d','#5d5652',True),'skeleton_shield_large_a':lambda:shield('spikes','#5c5550','#5a534f',None),'skeleton_shield_small_a':lambda:shield('round','#4a382a','#5a534f',None)}

# ---------- props ----------
def uvstave(p,n,rep=.8): a=np.arctan2(p.V[:,0],p.V[:,2])/(2*np.pi)+.5;p.uv=np.stack([p.V[:,1]*rep,a*n/4],1);return p
def barrel(r=.48,h=1.02,n=16,c=(0,0,0),lying=False,col=OLDW,top=True):
    pr=[(h*t,r*(.80+.20*np.sin(np.pi*(.12+.76*t)))) for t in np.linspace(0,1,7)];P=[uvstave(turned(pr,n,'wood',col,0,.8),n)]
    P+=[turned([(h*.94,r*.80),(h*.94,0.001)],n,'wood',col,0,.85)] if top else [turned([(h*.55,r*.9),(h*.55,.001)],n,'flat','#0a0706',0,1)]
    P[-1].N[:]=[0,1,0];T=P[-1].V[P[-1].F];w=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])[:,1]<0;P[-1].F[w]=P[-1].F[w][:,::-1]
    R=lambda y:float(np.interp(y,[q[0] for q in pr],[q[1] for q in pr]))
    for t in(.07,.27,.73,.93): y=h*t;P.append(turned([(y-.028*h,R(y)+.004),(y-.024*h,R(y)+.02),(y+.024*h,R(y)+.02),(y+.028*h,R(y)+.004)],n,'rust','#6a6058',1,.5))
    if lying:
        for p in P: p.xf(axrot([1,0,0],np.pi/2),[0,r,-h/2])
    for p in P: p.xf(None,c)
    return P
def crate(s=.5,c=(0,0,0),ry=0,col=OLDW,lite=0):
    B=0 if lite else .012
    P=[];h=s;R=axrot([0,1,0],ry);t=.045*s*2;P.append(cbox([0,h,0],[s*.93]*3,.004,None,'wood','#2a1c12'))
    for k in range(4):
        y=h*(.25+.5*k)
        for sx in(1,-1): P.append(cbox([sx*s*.94,y,0],[t*.5,h*.235,s*.9],B,None,'wood',col));P.append(cbox([0,y,sx*s*.94],[s*.9,h*.235,t*.5],B,None,'wood',col))
    for k in range(4): P.append(cbox([-s*.75+k*s*.5,2*h-t*.4,0],[s*.235,t*.5,s*.97],B,None,'wood',col))
    for sx in(1,-1):
        for sz in(1,-1): P.append(cbox([sx*s*.95,h,sz*s*.95],[t*.95,h*1.0,t*.95],.015,None,'wood',WOOD2));lite or P.append(cbox([sx*s*.98,.08*s*2,sz*s*.98],[t*.85,.07*s*2,t*.85],.01,None,'rust','#6a6058',1,.5));P.append(cbox([sx*s*.98,2*h-.08*s*2,sz*s*.98],[t*.85,.07*s*2,t*.85],.01,None,'rust','#6a6058',1,.5))
    for p in P: p.xf(R,c)
    return P
def chest(gold=False):
    W_,Dp=.80,.60;P=[];met=('gild',GOLD) if gold else ('rust','#6d625a');wc='#3a1f14' if gold else '#4b3422'
    P.append(cbox([0,.36,0],[W_*.95,.34,Dp*.95],.01,None,'wood','#1c120c'))
    for k in range(3):
        y=.14+.22*k
        for sz in(1,-1): P.append(cbox([0,y,sz*Dp*.97],[W_*.97,.105,.035],.014,None,'wood',wc))
        for sx in(1,-1): P.append(cbox([sx*W_*.98,y,0],[.035,.105,Dp*.97],.014,None,'wood',wc))
    for sx in(1,-1):
        for sz in(1,-1): P.append(cbox([sx*W_,.36,sz*Dp],[.055,.36,.055],.016,None,*met,1,.42));P.append(ball([sx*W_,.03,sz*Dp],.06,*met,1,.42,tr=40))
    for sx in(-.38,.38): P.append(cbox([sx,.36,Dp+.012],[.05,.36,.03],.012,None,*met,1,.42))
    P+=[cbox([0,.66,0],[W_+.02,.03,Dp+.02],.012,None,*met,1,.42),cbox([0,.56,Dp+.03],[.13,.13,.03],.016,None,*met,1,.4),part(U(cyl([0,.58,Dp+.05],[0,.58,Dp+.09],.026),box([0,.53,Dp+.06],[.012,.04,.03])),[-.06,.46,Dp],[.06,.64,Dp+.12],.01,60,'flat','#050404',0,1)]
    if gold: P+=[gem([sx,.36,Dp+.06],.045,c) for sx,c in((-.38,'#d0302a'),(.38,'#d0302a'))]+[ball([sx*.62,.36,Dp+.02],[.09,.13,.02],'gild',GOLD,1,.36,tr=60) for sx in(1,-1)]
    # the lid turns about its back edge
    L=[];n=9;rz,ry_=Dp+.02,.50;an=np.linspace(0,np.pi,n)
    for k in range(n-1):
        a=(an[k]+an[k+1])/2;L.append(cbox([0,np.sin(a)*ry_*.95,np.cos(a)*rz*.95],[W_*.98,.03,.125],.012,axrot([1,0,0],np.arctan2(np.cos(a)*ry_,np.sin(a)*rz)),'wood',wc,long=0))
    def rib(x,w,k=1.03): 
        G=A([[[x+w*s,np.sin(a)*ry_*q,np.cos(a)*rz*q] for a in an] for s,q in((-1,k-.05),(-1,k+.03),(1,k+.03),(1,k-.05))]);p=grid_part(G,met[0],met[1],1,.42,double=False);
        if (p.N*(p.V-[x,0,0])*[0,1,1]).sum()<0: p.F=p.F[:,::-1];p.N=-p.N
        return p
    L+=[rib(x,w) for x,w in((-W_,.055),(-.38,.05),(.38,.05),(W_,.055))]
    for sx in(1,-1): v=[[sx*W_*.97,0,0]]+[[sx*W_*.97,np.sin(a)*ry_*.97,np.cos(a)*rz*.97] for a in an];f=A([(0,i,i+1) for i in range(1,n)]);v=A(v);f=f if np.cross(v[2]-v[1],v[0]-v[1])[0]*sx>0 else f[:,::-1];f=f if np.cross(v[f[0][1]]-v[f[0][0]],v[f[0][2]]-v[f[0][0]])[0]*sx>0 else f[:,::-1];L.append(mk(v,f,np.tile([sx,0,0.],(len(v),1)),'wood',wc,0,.8))
    L+=[cbox([0,.02,0],[W_+.02,.025,Dp+.03],.01,None,*met,1,.42),cbox([0,.02,Dp+.05],[.09,.10,.03],.014,None,*met,1,.4)]
    if gold: L.append(gem([0,ry_+.09,0],.07,'#d0302a'))
    # hinge at the back
    hz=-Dp
    for p in L: p.xf(None,[0,0,-hz])
    return P,[('chest_gold_lid' if gold else 'chest_lid',L,(0,.70,hz))]
def flame(c,k=1.): return part(lambda p:SU(.03*k,ell(c,[.022*k,.035*k,.022*k]),ell(D(c)+[0,.04*k,0],[.010*k,.045*k,.010*k]))(p),D(c)-.07*k,D(c)+.12*k,.011*k,50,'flat','#ffb040',0,.5,.9)
def candle(x,z,h,r,drip=True,lit=True,n=9):
    rr=lambda t:r*(1.25 if t<.05 else 1.0+.05*np.sin(t*21));P=[turned([(0,r*1.7),(.02,r*1.5)]+[(h*t,rr(t)) for t in(.1,.45,.8,.97)]+[(h,r*.75),(h-.012,.001)],n,'flat',WAX,0,.55,c=(x,0,z))]
    if drip:
        for i in range(3): a=rg.random()*6.28;L=h*rg.uniform(.25,.6);P+=[part(cap([x+np.cos(a)*r,h-.01,z+np.sin(a)*r],[x+np.cos(a)*r*1.05,h-L,z+np.sin(a)*r*1.05],.010,.016),[x-r*1.6-.02,h-L-.04,z-r*1.6-.02],[x+r*1.6+.02,h+.03,z+r*1.6+.02],.014,36,'flat',WAX,0,.5)]
    if lit: P+=[flame([x,h+.055,z],1.)]
    return P
def coins(R,h,n,seed=1):
    r=np.random.default_rng(seed);bump=lambda p:.02*np.sin(p[:,0]*31)*np.sin(p[:,2]*27);P=[part(lambda p:np.maximum(ell([0,0,0],[R,h*.9,R])(p)-bump(p),-p[:,1]),[-R,0,-R],[R,h,R],R*.075,160,'scale',GOLD,1,.35)]
    for i in range(n):
        a=r.random()*6.28;q=r.random()**.6*R;y=h*.9*np.sqrt(max(0,1-(q/R)**2));M=axrot([r.normal(),.0,r.normal()+.01],r.uniform(.1,1.1));k=turned([(-.012,.055),(.012,.055)],8,'gild',GOLD,1,.33);t=turned([(.012,.055),(.012,.001)],8,'gild',GOLD,1,.3);t.N[:]=[0,1,0];T=t.V[t.F];w=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])[:,1]<0;t.F[w]=t.F[w][:,::-1]
        for z in(k,t): z.xf(M,[np.cos(a)*q,y+.015,np.sin(a)*q]);P.append(z)
    if n>14: P+=[gem([R*.3,h*.86,R*.35],.05,'#c22a2a'),gem([-R*.4,h*.7,R*.3],.045,'#3a6ad0'),*cup([-R*.15,h*.8,.0],.10)]
    return P
def cup(c,k): return [turned([(0,k*.55),(k*.1,k*.5),(k*.2,k*.14),(k*.8,k*.12),(k*1.0,k*.45),(k*1.8,k*.62),(k*1.78,k*.55),(k*1.1,k*.35)],10,'gild',GOLD,1,.32,c=c)]
def rock(c,s,seed,tr=70,col=STONE2):
    r=np.random.default_rng(seed);R=axrot(r.normal(size=3),r.random()*3);h=D(s);N=[r.normal(size=3) for _ in range(5)]
    f=I(box([0,0,0],h,r=min(h)*.18),*[plane(n/np.linalg.norm(n)*min(h)*r.uniform(.75,1.0),n) for n in N]);p=part(f,-h*1.05,h*1.05,max(h)/7,tr,'stone',col,0,.9,crease=28);p.C*=r.uniform(.75,1.15);return p.xf(R,c)
def rubble(w,h,d,n,seed,x0=0):
    P=[];r=np.random.default_rng(seed)
    for i in range(n): x=x0+r.random()*w;t=r.random();z=(r.random()-.5)*d*(1-t*.6);k=r.uniform(.18,.50)*(1-.45*t);P.append(rock([x,h*.55*t**1.6*(1-abs((x-x0)/w-.5))+k*.45,z],[k,k*r.uniform(.5,.9),k*r.uniform(.6,1)],seed*100+i,64,STONE2 if i%3 else STONE))
    return P
def banner(col,w,emb='#b98a3e',top=3.60,bot=.62,z=.46,seed=1,kind=0,trim=GOLD,pole=True):
    cols=9;rows=12;P=np.zeros((rows,cols,3));tn=noise1(cols*2+3,seed,0)
    for i in range(rows):
        v=i/(rows-1)
        for j in range(cols):
            u=j/(cols-1)*2-1;y=top+(bot-top)*v;y+=(.28*abs(u) if kind==0 else .10)*v**6
            if i>=rows-3: y+=.42*tn[j]**2*(i-rows+4)/3
            P[i,j]=[u*w*.94,y,z+.05*np.sin(u*5+seed+v*2)*(.3+v)]
    p=grid_part(P,'cloth',col,0,.92,flip=False)
    if p.N[:cols*rows,2].mean()<0: p.F=p.F[:,::-1];p.N=-p.N
    grime(p,bot,1.3);O=[p]
    for s in(1,-1):
        Q=np.stack([P[:,0 if s<0 else -1]*[.99,1,1]+[0,0,.014],P[:,0 if s<0 else -1]*[.99,1,1]-[s*.055,0,-.018]],1);q=grid_part(Q,'gild',trim,1,.5,double=False)
        if q.N[:,2].mean()<0: q.F=q.F[:,::-1];q.N=-q.N
        O.append(q)
    sy=(top+bot)/2+.45;sh=[[(0,.55),(.10,.12),(.40,.12),(.13,-.06),(.0,-.70),(-.13,-.06),(-.40,.12),(-.10,.12)],[(.0,.5),(.30,.36),(.30,-.1),(0,-.5),(-.30,-.1),(-.30,.36)],[(0,.5),(.14,.16),(.46,.05),(.16,-.1),(.22,-.5),(0,-.26),(-.22,-.5),(-.16,-.1),(-.46,.05),(-.14,.16)]][kind%3]
    v=A([[x*w*1.15,sy+y,0] for x,y in sh]);zz=lambda x:z+.05*np.sin(x/w/.94*5+seed+1)*.75+.035;c0=[0,sy,zz(0)];v[:,2]=[zz(a) for a in v[:,0]];n=len(v);V=np.concatenate([v,[c0]]);F=A([(n,i,(i+1)%n) for i in range(n)]);T=V[F];g=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])[:,2]<0;F[g]=F[g][:,::-1];O.append(mk(V,F,np.tile([0,0,1.],(n+1,1)),'cloth',emb,0,.7))
    if pole: O+=rod([-w-.10,top+.04,z],[w+.10,top+.04,z],.035,None,8,'wood',WOOD2);O+=[ball([s*(w+.12),top+.04,z],.065,'gild',trim,1,.4,tr=50) for s in(1,-1)];O+=[cbox([s*w*.6,top+.04,z-.05],[.03,.05,.09],.01,None,'rust','#4e4844',1,.5) for s in(1,-1)]
    return O
def shieldprop(P,k=1,t=(0,0,0),M=None):
    for p in P: p.xf(M,t,k)
    return P
def torch(mounted):
    P=[];z=.30 if mounted else 0
    if mounted: P+=[cbox([0,-.02,.03],[.09,.30,.03],.014,None,'rust','#4e4844',1,.5),cbox([0,-.12,.16],[.028,.028,.14],.008,None,'rust','#4e4844',1,.5),cbox([0,.12,.16],[.024,.024,.14],.008,None,'rust','#4e4844',1,.5)]
    P+=[turned([(-.38 if mounted else -.40,.001),(-.34,.045),(-.30,.03),(.0,.032),(.06,.06),(.12,.10)],9,'rust','#4e4844',1,.5,c=(0,0,z))]
    for i in range(6): a=i*np.pi/3;P+=rod([np.cos(a)*.09,.10,z+np.sin(a)*.09],[np.cos(a)*.15,.38,z+np.sin(a)*.15],.013,.009,5,'rust','#4e4844',1,.5)
    P+=[part(torus([0,.25,z],[0,1,0],.125,.014),[-.17,.21,z-.17],[.17,.29,z+.17],.0125,150,'rust','#4e4844',1,.5),ball([0,.17,z],[.10,.09,.10],'stone','#ff6a18',0,.8,.42,90)]
    return P
def pillar(k=.75,h=4.,deco=True):
    """clustered gothic pier: plinth, shafts, carved capital"""
    s=k;P=[cbox([0,.20,0],[s,.20,s],.05,None,'stone',STONE2),cbox([0,.47,0],[s*.88,.09,s*.88],.04,None,'stone',STONE),cbox([0,h-.16,0],[s,.16,s],.05,None,'stone',STONE2),cbox([0,h-.40,0],[s*.88,.08,s*.88],.04,None,'stone',STONE)]
    core=turned([(.55,s*.60),(h-.5,s*.60)],8,'stone',STONE,0,.88);P.append(core)
    for i in range(8 if deco else 4):
        a=i*np.pi/4+(0 if deco else np.pi/4);x,z=np.cos(a)*s*.62,np.sin(a)*s*.62;r=s*(.20 if i%2==0 or not deco else .13);P.append(turned([(.54,r*1.5),(.62,r*1.5),(.70,r),(h*.52-.06,r),(h*.52,r*1.35),(h*.52+.06,r),(h-.80,r),(h-.74,r*1.3),(h-.70,r*1.05),(h-.46,r*1.7)],8,'stone',STONE,0,.88,c=(x,0,z)))
    return P
def tabletop(w,d,h,leg=.09,col=OLDW):
    P=[];n=max(3,int(round(d/.32)) if d>w else int(round(w/.32)));lx=d>w
    for i in range(n):
        t=-1+(2*i+1)/n
        P.append(cbox([t*w,h,0],[w/n*.96,.05,d],.014,None,'wood',col) if not lx else cbox([0,h,t*d],[w,.05,d/n*.96],.014,None,'wood',col))
    for sx in(1,-1):
        for sz in(1,-1): P+=[cbox([sx*(w-leg*1.4),h*.5-.03,sz*(d-leg*1.4)],[leg,h*.5-.02,leg],.02,None,'wood',WOOD2)]
    P+=[cbox([0,h-.12,sz*(d-leg*1.4)],[w-leg*2,.06,.03],.01,None,'wood',WOOD2) for sz in(1,-1)]+[cbox([sx*(w-leg*1.4),h-.12,0],[.03,.06,d-leg*2],.01,None,'wood',WOOD2) for sx in(1,-1)]
    return P
def at(P,t,k=1,ry=0):
    for p in P: p.xf(axrot([0,1,0],ry),t,k)
    return P
def bottle(c,h,r,col,glow=.02): return [turned([(0,r*.8),(.02,r),(h*.5,r*1.02),(h*.62,r*.45),(h*.9,r*.36),(h*.92,r*.5),(h*.96,r*.45),(h,.001)],10,'flat',col,0,.12,c=c,emis=glow),*rod([c[0],c[1]+h*.94,c[2]],[c[0],c[1]+h*1.06,c[2]],r*.32,None,6,'wood','#8a6a48')]
def books(x0,x1,y,z,seed=1,hh=.30,d=.16):
    r=np.random.default_rng(seed);P=[];x=x0
    while x<x1-.05:
        w=r.uniform(.022,.05);h=r.uniform(.7,1)*hh
        if r.random()<.12: x+=.09;continue
        P.append(cbox([x+w,y+h/2,z],[w*.94,h/2,d*r.uniform(.8,1)],.008,axrot([0,0,1],r.normal(0,.03)),'leather',['#4a1d1d','#1f2f42','#2c3a24','#4a3a20','#33203a','#5a4630'][r.integers(0,6)],0,.6));x+=2*w+.004
    return P
def shelfboard(w,y,z,d): return [cbox([0,y,z],[w,.04,d],.012,None,'wood',OLDW)]
def skullp(c,k=1,ry=0,rx=0,n=300): s=sk_skull(k,n);s.xf(axrot([0,1,0],ry)@axrot([1,0,0],rx),c);return [s]
def boneP(c,L,a,tilt=0,r=.02): d=D([np.cos(a),tilt,np.sin(a)])*L/2;c=D(c);return rod(c-d,c+d,r,None,6,'bone','#a59777',0,.65)+[ball(c+s*d,[r*1.7]*3,'bone','#a59777',tr=24) for s in(1,-1)]
def bonepile(R=.6,n=16,sk=4,seed=2):
    r=np.random.default_rng(seed);P=[]
    for i in range(n): a=r.random()*6.28;q=r.random()**.6*R;P+=boneP([np.cos(a)*q,.05+.30*(1-q/R)*r.random()+.02,np.sin(a)*q],r.uniform(.30,.55),r.random()*6.28,r.normal(0,.2),r.uniform(.018,.028))
    for i in range(sk): a=i*6.28/sk+r.random();q=R*.5*r.random()+.05;P+=skullp([np.cos(a)*q,.20+.22*(1-q/R),np.sin(a)*q],.9,r.random()*6.28,r.normal(0,.3),220)
    return P
def key(k=1.):
    P=rod([.02,0,0],[.66,0,0],.030,None,7,'gild',GOLD,1,.35);P+=[part(torus([-.05,0,0],[0,0,1],.13,.034),[-.25,-.2,-.06],[.13,.2,.06],.016,200,'gild',GOLD,1,.35),cbox([.60,-.10,0],[.035,.085,.022],.01,None,'gild',GOLD,1,.35),cbox([.48,-.08,0],[.03,.06,.022],.01,None,'gild',GOLD,1,.35),gem([-.05,0,0],.055,'#d0302a')];return P
_st={}
def statue(which,n,pose='Idle',f=0,cape=True,anim_='anim_hero'):
    """a stone copy of a character, caught mid-pose"""
    import anim
    k=(which,)
    if k not in _st:
        g=Glb(f'out/{which}.glb');pr=g.j['meshes'][0]['primitives'][0];a=pr['attributes'];sk=g.j['skins'][0];ib=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1);_st[k]=(g.acc(a['POSITION']),g.acc(pr['indices']).astype(int).reshape(-1,3),g.acc(a['JOINTS_0'],True).astype(int),g.acc(a['WEIGHTS_0']),-ib[:,:3,3])
    V,F,J_,W,P0=_st[k];h=Human(MALE);s=anim.Src(f'src_kaykit/{anim_}.glb','src_kaykit/knight.glb');K=anim.build(h,s,'/tmp/st.glb',[pose])[pose];L,hp,Wb=K[int(f*(len(K)-1))]
    names=BN();M={};Pp={}
    for b in BONES: Pp[b]=(np.zeros(3) if b=='root' else hp if b=='hips' else Pp[PARENT[b]]+Wb[PARENT[b]]@(P0[BI[b]]-P0[BI[PARENT[b]]]));M[b]=Wb[b]
    cz=Wb['chest'];p=Pp['chest'];pj=P0[BI['chest']]
    for e in EXTRA: i=names.index(e);Pp[e]=p+cz@(P0[i]-pj);M[e]=np.eye(3) if e!='cape1' else cz;p,pj,cz=Pp[e],P0[i],M[e]
    X=sum(W[:,q:q+1]*(np.einsum('nij,nj->ni',A([M[names[b]] for b in J_[:,q]]),V-P0[J_[:,q]])+A([Pp[names[b]] for b in J_[:,q]])) for q in range(4))
    X[:,1]-=X[:,1].min();v,f_,N=undead.simp(X,F,n,2e-3);T=v[f_];return mk(v,f_,N,'stone',STONE,0,.9)
def tomb(k=0):
    r=[lambda p:np.maximum(np.maximum(np.abs(p[:,0])-.36,p[:,1]-1.05),np.hypot(p[:,0],np.maximum(p[:,1]-.72,0))-.36),lambda p:np.maximum(np.abs(p[:,0])-.33,p[:,1]-1.0+np.abs(p[:,0])*.7),None][k%3]
    if r is None: P=[cbox([0,.15,0],[.32,.15,.2],.04,None,'stone',STONE2),cbox([0,.75,0],[.09,.62,.08],.03,None,'stone',STONE),cbox([0,1.0,0],[.33,.09,.075],.03,None,'stone',STONE)]
    else: P=[part(lambda p:np.maximum(np.maximum(r(p),np.abs(p[:,2])-.09),-p[:,1]),[-.4,0,-.12],[.4,1.1,.12],.028,220,'stone',STONE,0,.9),cbox([0,.06,0],[.46,.08,.20],.03,None,'stone',STONE2),cbox([0,.62,.09],[.16,.02,.012],.004,None,'stone',STONE2),cbox([0,.55,.09],[.02,.14,.012],.004,None,'stone',STONE2)]
    return P
def sarcophagus():
    P=[cbox([0,.10,0],[.62,.10,1.20],.04,None,'stone',STONE2),cbox([0,.45,0],[.52,.27,1.08],.03,None,'stone',STONE),cbox([0,.78,0],[.60,.09,1.17],.05,None,'stone',STONE2)]
    for sx in(1,-1):
        for i in range(5): P.append(cbox([sx*.53,.45,-.86+.43*i],[.03,.24,.05],.015,None,'stone',STONE2))
    s=statue('knight',900,'Idle',0);s.xf(axrot([1,0,0],-np.pi/2),[0,.95,.98],.80);P.append(s);return P
def brazier():
    P=[turned([(.62,.10),(.70,.30),(.86,.42),(.95,.45),(.96,.41),(.84,.33)],12,'rust','#4e4844',1,.5),part(lambda p:np.maximum(ell([0,.80,0],[.38,.17,.38])(p)-.03*np.sin(p[:,0]*26)*np.sin(p[:,2]*23),.78-p[:,1]),[-.45,.7,-.45],[.45,1.05,.45],.04,150,'stone','#ff5a12',0,.8,.45)]
    for i in range(3): a=i*2.094+.5;d=D([np.cos(a),0,np.sin(a)]);P+=rod(d*.34+[0,0,0],d*.12+[0,.45,0],.03,.026,6,'rust','#4e4844',1,.5)+rod(d*.12+[0,.45,0],d*.30+[0,.75,0],.026,.022,6,'rust','#4e4844',1,.5);c=Dummy();horn(c,[d*.42+[0,.92,0],d*.52+[0,1.05,0],d*.46+[0,1.22,0]],.028,'#4e4844','rust',5,5,mir=False,metal=1);P+=c.parts
    return P+[part(torus([0,.45,0],[0,1,0],.13,.022),[-.18,.4,-.18],[.18,.5,.18],.02,110,'rust','#4e4844',1,.5)]
def chain(L,n=None):
    P=[];n=n or int(L/.11)
    for i in range(n): p=part(lambda q:np.hypot(np.hypot(q[:,0],np.maximum(np.abs(q[:,1])-.03,0))-.035,q[:,2])-.012,[-.06,-.09,-.02],[.06,.09,.02],.0125,40,'rust','#4e4844',1,.5);P.append(p.xf(axrot([0,1,0],(i%2)*1.57),[0,-.06-i*.105,0]))
    return P
def cage():
    P=chain(.9)[:8];y=-.95;P+=[part(torus([0,y,0],[0,1,0],.20,.022),[-.26,y-.05,-.26],[.26,y+.05,.26],.021,120,'rust','#4e4844',1,.5),part(torus([0,y-1.3,0],[0,1,0],.34,.024),[-.4,y-1.36,-.4],[.4,y-1.24,.4],.024,130,'rust','#4e4844',1,.5),turned([(y-1.33,.33),(y-1.30,.001)],10,'rust','#4e4844',1,.5)]
    for i in range(8): a=i*np.pi/4;d=D([np.cos(a),0,np.sin(a)]);P+=rod(d*.20+[0,y,0],d*.37+[0,y-.6,0],.014,None,5,'rust','#4e4844',1,.5)+rod(d*.37+[0,y-.6,0],d*.34+[0,y-1.3,0],.014,None,5,'rust','#4e4844',1,.5)
    P+=at(bonepile(.22,6,1,5),[0,y-1.28,0],1);return P
def tree(seed=1,h=4.2,n=560):
    r=np.random.default_rng(seed);C_=[]
    def grow(p,d,L,rad,dep):
        k=3;q=p
        for i in range(k): d=d+r.normal(0,.16,3)+[0,.02,0];d/=np.linalg.norm(d);e=q+d*L/k;C_.append((q,e,rad*(1-.28*i/k),rad*(1-.28*(i+1)/k)));q=e
        if dep>0:
            for j in range(r.integers(2,4)): t=d+r.normal(0,.62,3)+[0,.12,0];t/=np.linalg.norm(t);grow(q,t,L*r.uniform(.55,.78),rad*.62,dep-1)
    grow(D([0,-.1,0]),D([0.08,1,0]),h*.36,.20,3)
    for i in range(5): a=i*1.257+r.random();C_.append((D([0,.22,0]),D([np.cos(a)*.55,-.05,np.sin(a)*.55]),.13,.03))
    P=[]
    for a,b,x,y in C_: P+=rod(a,b,x,y,6 if x>.06 else 4,'wood','#2f2722',0,.95)[:1]
    return P
def arch(w=3.0,h=4.6,d=.42):
    """pointed gothic arch with voussoirs"""
    P=[];n=7;sp=h-w*.86
    for s in(1,-1):
        P+=[cbox([s*(w/2+.2),.25,0],[.32,.25,d+.10],.05,None,'stone',STONE2)]
        y=.5
        while y<sp-.05: k=min(.42,sp-y);P.append(cbox([s*(w/2+.2),y+k/2,0],[.24,k/2*.985,d],.025,None,'stone',STONE));y+=k
        P.append(cbox([s*(w/2+.2),sp+.08,0],[.32,.10,d+.08],.04,None,'stone',STONE2));P.append(turned([(.5,.10),(sp,.10)],8,'stone',STONE,0,.9,c=(s*(w/2-.02),0,d*.6)))
        R=w*1.0;cx=-s*(w/2)
        a1=np.arccos((w/2)/R)
        for i in range(n): a=(i+.5)/n*a1;q=D([cx+s*np.cos(a)*(R+.20),sp+.16+np.sin(a)*(R+.20),0]);P.append(cbox(q,[.23,R*a1/n*.56,d],.03,axrot([0,0,1],s*a),'stone',STONE if i%2 else STONE2))
    P.append(cbox([0,sp+.16+np.sin(a1)*(w)+.34,0],[.24,.34,d+.08],.05,None,'stone',STONE2));return P
def web(): 
    P=[];o=D([0,0,0]);A_=np.linspace(0,np.pi/2,6)
    for a in A_: d=D([np.cos(a),-np.sin(a),0]);P+=rod(o,d*(1.0+.12*np.sin(a*7)),.0035,None,3,'flat','#6f7278',0,1)[:1]
    for r_ in(.25,.45,.65,.85):
        for a,b in zip(A_,A_[1:]): P+=rod(D([np.cos(a),-np.sin(a),0])*r_,D([np.cos(b),-np.sin(b),0])*r_,.003,None,3,'flat','#6f7278',0,1)[:1]
    return P
def PROPS():
    I_=[];a=lambda n,p,k=():I_.append((n,p,list(k)))
    for g_,n in((False,'chest'),(True,'chest_gold')): p,k=chest(g_);a(n,p,k)
    a('torch_mounted',torch(True));a('torch_stand',torch(False));a('barrel',barrel());a('crate',crate())
    a('crates',crate(.5,(-.48,0,-.5),.08,lite=1)+crate(.48,(.5,0,-.45),-.1,WOOD,lite=1)+crate(.46,(-.35,0,.55),.3,lite=1)+crate(.45,(-.2,1.0,-.45),.5,WOOD,lite=1));a('keg',barrel(.86,1.7,18,(0,.28,0),True,WOOD)+[cbox([0,.14,s*.55],[.62,.14,.10],.03,None,'wood',WOOD2) for s in(1,-1)]+[cbox([s2*.52,.34,s*.55],[.12,.16,.10],.03,axrot([0,0,1],s2*.5),'wood',WOOD2) for s in(1,-1) for s2 in(1,-1)]+rod([0,.62,.85],[0,.62,1.0],.035,None,7,'gild',BRONZE,1,.4))
    for n,c,k,e in(('red','#5a1416',0,'#b98a3e'),('blue','#1a2b4e',1,'#a9acb4'),('green','#22381f',2,'#b98a3e'),('yellow','#6b4a14',1,'#1f1712'),('white','#8a8070',2,'#5a1416')): a('banner_'+n,banner(c,.72,e,kind=k,seed=len(n)))
    p=banner('#5a1416',.72,kind=0,seed=2,pole=False)
    for s in(1,-1): p+=at(banner('#2a1838',.50,'#a9acb4',bot=1.2,kind=2,seed=4+s,pole=False),[s*1.27,0,-.02])
    a('banner_purple_red',p+rod([-1.85,3.64,.46],[1.85,3.64,.46],.04,None,8,'wood',WOOD2));
    for n,c,sk in(('banner_shield','#1a2b4e','#1f3350'),('banner_shield_y','#5a3a12','#5a1a1c')): a(n,banner(c,.75,c,seed=3,kind=1)+shieldprop(shield('badge',sk),1.35,[0,2.35,.62]))
    a('banner_thin_white',banner('#7d7466',.45,'#3a1214',kind=0,seed=9))
    a('candles',candle(0,0,.50,.065)+candle(.20,.08,.72,.06)+candle(.05,.19,.30,.06));a('candle_lit',candle(0,0,.86,.075));a('candle_melted',candle(0,0,.45,.10));a('candle_thin',candle(0,0,.90,.045,False))
    a('rubble',rubble(3.8,3.0,2.4,26,3,.1));a('rubble_large',rubble(7.8,3.2,2.6,46,4,-3.9));a('coins',coins(.45,.30,8));a('coins_med',coins(.52,.44,14,2));a('coins_large',coins(.72,.80,26,3))
    a('pillar',pillar(.75,4,True));a('column',at(pillar(.35,1.4,False),[0,0,0]));a('pillar_plain',pillar(.75,4,False))
    X=lambda br=False:at(sword(1.9,.09),[0,0,0]);c_=[]
    for s in(1,-1):
        q=sword(1.85 if s>0 else 1.85,.085);[p.xf(None,[0,-.7,0]) for p in q];[p.xf(axrot([0,0,1],s*.93),[0,0,.03]) for p in q];c_.append(q)
    gold=lambda t:shieldprop(shield('badge',t),1.0,[0,.02,.12])
    import copy;cc=lambda x:copy.deepcopy(x)
    a('sword_shield',cc(c_[0])+cc(c_[1])+gold('#4a5160'));a('sword_shield_gold',cc(c_[0])+cc(c_[1])+gold('#5a1a1c'));a('sword_shield_broken',cc(c_[0])+shieldprop(shield('round',WOOD2,'#5a534f',None),1.2,[0,0,.1],axrot([0,0,1],.3)))
    a('shelves',sum([shelfboard(1.0,y,.5,.24)+books(-.92,.92,y+.04,.5,int(y*10),.36,.17) for y in(.80,1.42,2.04)],[])+shelfboard(1.0,2.66,.5,.24)+[cbox([s*.97,1.72,.5],[.035,.97,.25],.012,None,'wood',WOOD2) for s in(1,-1)]+at(skullp([.4,.15,0],.8),[0,2.68,.5])+at(candle(0,0,.22,.05),[-.5,2.70,.5]))
    a('shelf_candles',shelfboard(.5,0,.25,.24)+[cbox([s*.36,-.14,.18],[.03,.13,.17],.01,None,'wood',WOOD2) for s in(1,-1)]+at(candle(-.25,0,.42,.06)+candle(.02,.05,.28,.06)+candle(.27,-.03,.5,.05),[0,.04,.25]))
    a('table_deco',tabletop(.5,.5,.86)+at(candle(0,0,.40,.06),[.18,.91,-.2])+at(book(False),[-.14,.98,.1],.6,.4)+at(skullp([0,0,0],.8,.5),[.2,1.03,.2]));a('table_med',tabletop(1.,1.,.95)+at(candle(0,0,.5,.07)+candle(.2,.05,.32,.06),[-.4,1.0,-.5])+at(book(True),[.25,1.06,.25],1,.3)+bottle([.6,1.0,-.5],.42,.09,'#1f5a35')+at(cup([0,0,0],.12),[-.3,1.0,.45]))
    for p in I_[-1][1]: pass
    a('table_long',tabletop(1.0,2.0,.95)+at(candle(0,0,.5,.07)+candle(.18,.08,.34,.06),[0,1.0,-1.2])+at(candle(0,0,.42,.07),[.1,1.0,1.0])+at(skullp([0,0,0],.9,.4),[-.4,1.14,.3])+bottle([.55,1.0,.2],.42,.09,'#1f5a35')+bottle([.5,1.0,-.3],.36,.08,'#5a3a18')+at(cup([0,0,0],.12),[-.5,1.0,-.6])+at(coins(.3,.14,5,8),[.35,1.0,1.3]))
    a('chair',[cbox([0,.50,0],[.34,.04,.34],.014,None,'wood',OLDW),cbox([0,.98,-.32],[.33,.20,.03],.014,None,'wood',OLDW)]+[cbox([sx*.30,.25 if z>0 else .61,z*.31],[.04,.25 if z>0 else .61,.04],.012,None,'wood',WOOD2) for sx in(1,-1) for z in(1,-1)]);a('stool',turned([(.42,.001),(.42,.33),(.49,.35),(.50,.33),(.50,.001)],10,'wood',OLDW).__class__ and [turned([(.42,.30),(.44,.35),(.49,.35),(.50,.33),(.501,.001)],10,'wood',OLDW)]+sum([rod([np.cos(t)*.16,.44,np.sin(t)*.16],[np.cos(t)*.29,0,np.sin(t)*.29],.035,None,6,'wood',WOOD2) for t in(.5,2.6,4.7)],[]))
    a('barrel_large',barrel(.88,2.0,20));a('barrel_deco',barrel(.88,1.9,20)+at(candle(0,0,.45,.07)+candle(.22,.1,.3,.06),[.2,1.80,.1])+at(skullp([0,0,0],.95,-.4),[-.3,1.96,.2]));a('barrel_stack',barrel(.45,.9,14,(-.46,0,0))+barrel(.45,.9,14,(.46,0,.02),col=WOOD)+at(barrel(.42,.85,14,(0,0,0),True),[0,.90,0]))
    def trunk(k): return [cbox([0,.24*k,0],[.32*k,.22*k,.26*k],.02,None,'leather','#3a2618',0,.6),cbox([0,.40*k,0],[.335*k,.075*k,.275*k],.03,None,'leather','#4a3020',0,.6)]+[cbox([s*.2*k,.25*k,0],[.028*k,.245*k,.285*k],.01,None,'rust','#6a6058',1,.5) for s in(1,-1)]+[cbox([0,.34*k,.28*k],[.05*k,.06*k,.02*k],.008,None,'gild',BRONZE,1,.4)]
    a('trunk',trunk(1.));a('trunk_large',trunk(2.15));a('bottles',bottle([0,0,0],.84,.17,'#1c5a34'));a('bottle_b',bottle([0,0,0],.84,.26,'#5a3414'))
    kr=[part(torus([0,-.18,.05],[0,0,1],.16,.022),[-.22,-.4,0],[.22,.04,.1],.0185,150,'rust','#6a6058',1,.5)]
    for t in(-.35,.0,.35): q=at(key(),[0,0,0],1.0);[p.xf(axrot([0,0,1],-np.pi/2+t),[t*.35,-.42,.05+t*.1]) for p in q];kr+=q
    a('keyring',kr);a('key',key())
    a('bookcase',[cbox([0,-.02,.25],[1.0,.05,.25],.014,None,'wood',OLDW)]+[cbox([s*.8,-.2,.18],[.035,.14,.17],.012,None,'wood',WOOD2) for s in(1,-1)]);a('bed',[cbox([0,.18,0],[.72,.05,1.45],.02,None,'wood',OLDW),cbox([0,.32,.05],[.66,.12,1.36],.05,None,'cloth','#5a4a3a',0,.95),cbox([0,.36,.35],[.70,.11,1.05],.05,None,'fur','#4a3a2c',0,.95),cbox([0,.48,-1.1],[.45,.08,.24],.05,None,'cloth','#8a7c68',0,.95)]+[cbox([s*.68,.28,z*1.42],[.06,.28,.06],.02,None,'wood',WOOD2) for s in(1,-1) for z in(1,-1)])
    a('box_stacked',crate(.8,(-.85,0,-.8),.06,lite=1)+crate(.75,(.85,0,-.75),-.08,WOOD,lite=1)+crate(.72,(-.7,0,.9),.2,WOOD,lite=1)+crate(.5,(.7,0,.8),.5,lite=1)+crate(.65,(-.55,1.6,-.6),.35,lite=1)+crate(.45,(.8,1.5,-.7),.1,lite=1))
    gr=[cbox([0,-.02,s*1.86],[2.0,.06,.14],.03,None,'stone',STONE2) for s in(1,-1)]+[cbox([s*1.86,-.02,0],[.14,.06,1.72],.03,None,'stone',STONE2) for s in(1,-1)]
    for i in range(9): t=-1.52+.38*i;gr+=[cbox([t,-.02,0],[.045,.035,1.74],.01,None,'rust','#4e4844',1,.55)]
    for i in range(3): gr+=[cbox([0,-.05,-1+i],[1.74,.03,.045],.01,None,'rust','#4e4844',1,.55)]
    a('grate',gr+[quads([[[-1.74,-.95,1.74],[1.74,-.95,1.74],[1.74,-.95,-1.74],[-1.74,-.95,-1.74]]],'flat','#040405',0,1)]);a('plate_food',[turned([(0,.30),(.03,.46),(.05,.48),(.045,.40),(.03,.001)],14,'plate','#8a8e96',1,.4),ball([0,.14,0],[.22,.14,.16],'leather','#6a3a1c',0,.45,0,120)]+cup([.3,.05,-.25],.13)+bottle([-.33,.03,-.2],.6,.10,'#1c5a34'))
    a('barrier',[cbox([1.0,.14,0],[1.0,.14,.25],.04,None,'stone',STONE2),cbox([1.0,.98,0],[1.0,.11,.25],.04,None,'stone',STONE2)]+[turned([(.28,.12),(.34,.13),(.42,.08),(.58,.13),(.72,.07),(.82,.12),(.88,.12)],8,'stone',STONE,0,.9,c=(.2+.4*i,0,0)) for i in range(5)])
    for n,f in(('w_blade',W_skblade),('w_crossbow',lambda:W_xbow(.56,1.12,'#33261d','#5d5652',True)),('w_axe',W_skaxe),('w_staff',W_skstaff)): a(n,f())
    # new furniture for the redesign
    a('statue_knight',[cbox([0,.22,0],[.62,.22,.62],.05,None,'stone',STONE2),cbox([0,.50,0],[.52,.07,.52],.03,None,'stone',STONE),statue('knight',2300,'Idle',0).xf(None,[0,.56,0],1.25)]+at(sword(1.6,.075,layer='stone',gl='stone',col=STONE,g=STONE2,gemc='#5a5855'),[.62,.62,.35]));
    a('statue_monk',[cbox([0,.22,0],[.62,.22,.62],.05,None,'stone',STONE2),cbox([0,.50,0],[.56,.07,.56],.03,None,'stone',STONE),statue('necro',1900,'Spellcast_Raise',.55).xf(None,[0,.56,0],1.25)])
    a('sarcophagus',sarcophagus());a('brazier',brazier());a('bonepile',bonepile());a('skulls',skullp([0,.15,0],1,.4)+skullp([.26,.14,.1],.95,-.5)+skullp([.1,.36,.04],.9,.1)+boneP([-.2,.03,.2],.5,.4));a('chain',chain(1.6));a('cage',cage());a('tree_dead',tree(3));a('tree_dead2',tree(8,3.4));a('arch',arch());a('tomb_a',tomb(0));a('tomb_b',tomb(1));a('tomb_c',tomb(2));a('web',web())
    # pieces the game used to draw with plain boxes
    WH=2.05
    pc=[cbox([-.40+.16*i,0,0],[.026,WH/2,.026],.006,None,'rust','#57504b',1,.5) for i in range(6)]+[cbox([0,-WH/2+.22+.36*i,0],[.5,.030,.018],.006,None,'rust','#4e4844',1,.5) for i in range(5)]
    for i in range(6): q=loft([(0,.034,.034),(.16,.001,.001)],RND(4),'rust','#57504b',1,.45)[:1];[p.xf(np.diag([1.,-1,-1]),[-.40+.16*i,-WH/2+.14,0]) for p in q];pc+=q
    a('portcullis',pc)
    a('fountain',[turned([(0,.62),(.06,.62),(.10,.56),(.30,.54),(.36,.60),(.42,.60),(.42,.52),(.30,.48),(.28,.001)],10,'stone',STONE,0,.85),turned([(.28,.13),(.50,.09),(.80,.10),(.86,.16),(.90,.30),(.96,.31),(.94,.26),(.88,.001)],10,'stone',STONE2,0,.85)]+at(statue('necro',700,'Idle',0).__class__ and [statue('necro',800,'Idle',0)],[0,.92,0],.30))
    a('lock',[part(SUB(torus([0,.10,0],[0,0,1],.10,.026),box([0,-.02,0],[.2,.1,.1])),[-.15,.0,-.05],[.15,.25,.05],.016,110,'plate','#9a9ea6',1,.35),cbox([0,.0,0],[.13,.12,.05],.03,None,'gild',GOLD,1,.4),ball([0,.01,.05],.022,'flat','#050404',0,1,0,30),cbox([0,-.035,.05],[.009,.03,.008],0,None,'flat','#050404')])
    a('rack',[cbox([s*.55,.55,0],[.04,.55,.05],.012,None,'wood',WOOD2) for s in(1,-1)]+[cbox([0,y,0],[.62,.035,.045],.01,None,'wood',OLDW) for y in(.45,.95)]+[cbox([0,.05,0],[.66,.05,.24],.015,None,'wood',WOOD2)])
    def pile(n,seed):
        r=np.random.default_rng(seed);P=[];y=0
        for i in range(n): P+=at([cbox([0,0,0],[.15,.028,.11],.008,None,'leather',['#4a1d1d','#1f2f42','#2c3a24','#4a3a20','#33203a'][i%5],0,.6),cbox([.006,0,.006],[.147,.018,.109],0,None,'flat','#b8a47c',0,.9)],[r.normal(0,.02),y+.028,r.normal(0,.02)],1,r.normal(0,.4));y+=.056
        return P
    a('books_pile',pile(5,1)+at(pile(3,2),[.36,0,.1])+at(pile(2,4),[-.1,0,.33]));
    def crystals(seed,col):
        r=np.random.default_rng(seed);P=[]
        for i in range(7):
            h=r.uniform(.35,1.0)*(1 if i else 1.2);d=D([r.normal(0,.35),1,r.normal(0,.35)]) if i else D([.05,1,.02]);d/=np.linalg.norm(d);o=D([r.normal(0,.13),-.05,r.normal(0,.13)]) if i else D([0,-.05,0]);q=loft([(0,.07*h+.02,.07*h+.02),(h*.72,.085*h+.02,.085*h+.02),(h,.004,.004)],RND(6),'flat',col,.1,.12)[:1];q[0].emis=.10;[p.xf(arc(D([0,1,0]),d),o) for p in q];P+=q
        return P+[rock([.05,.02,.05],[.24,.12,.22],seed,60)]
    a('crystals',crystals(3,'#7fc4e8'))
    a('coals',[part(lambda p:np.maximum(ell([0,0,0],[.34,.20,.34])(p)-.04*np.sin(p[:,0]*31)*np.sin(p[:,2]*27)-.02*np.sin(p[:,1]*40),-p[:,1]),[-.4,0,-.4],[.4,.3,.4],.034,240,'stone','#ff5410',0,.8,.30)]+rubble(.7,.2,.6,9,5,-.35))
    a('mossrock',[rock([0,.10,0],[.26,.20,.22],4,110),rock([.28,.05,.1],[.14,.12,.13],6,60),part(lambda p:np.maximum(ell([0,.10,0],[.29,.225,.25])(p)-.02*np.sin(p[:,0]*40)*np.sin(p[:,2]*36),.17-p[:,1]+.05*np.sin(p[:,0]*17)),[-.32,.1,-.3],[.32,.36,.3],.026,170,'fur','#3c4a22',0,.95)])
    def shroom(x,z,h,r,col): return [turned([(0,.028),(h*.6,.02),(h,.018)],7,'skin','#b8ab90',0,.6,c=(x,0,z)),part(lambda p:np.maximum(ell([x,h,z],[r,r*.75,r])(p),h-.012-p[:,1]),[x-r,h-.05,z-r],[x+r,h+r,z+r],r/4.5,80,'skin',col,0,.45,.10)]
    a('mushrooms',shroom(0,0,.26,.13,'#3a9aa0')+shroom(.16,.06,.17,.09,'#3a9aa0')+shroom(-.13,.09,.13,.07,'#2f8288')+shroom(.04,-.15,.10,.06,'#2f8288')+[rock([0,-.02,0],[.2,.07,.18],9,50)])
    # wall relief: blind gothic arch with a skull shelf, buttress, gargoyle spout, hanging chains (1 unit wide walls, back at z=0)
    def niche(kind=0):
        P=[];w=.40;sp=1.12;n=5;th=.075
        for s in(1,-1):
            P+=[cbox([s*w,.10,.05],[.085,.10,.09],.02,None,'stone',STONE2),turned([(.18,.075),(.22,.055),(sp-.08,.052),(sp-.05,.075),(sp,.085)],7,'stone',STONE,0,.88,c=(s*w,0,.06)),cbox([s*w,sp+.03,.05],[.10,.04,.09],.02,None,'stone',STONE2)]
            R=w*2.0;a1=np.arccos(.5)
            for i in range(n): t=(i+.5)/n*a1;P.append(cbox([-s*w+s*np.cos(t)*R,sp+.07+np.sin(t)*R,.045],[th,R*a1/n*.56,.075],.016,axrot([0,0,1],s*t),'stone',STONE if i%2 else STONE2))
        P.append(cbox([0,sp+.07+np.sin(a1)*R+.04,.055],[.07,.11,.095],.02,None,'stone',STONE2))
        ys=np.linspace(.2,sp+.07,3);pts=[(-w,.2),(w,.2)]+[(-w+np.cos(t)*2*w,sp+.07+np.sin(t)*2*w) for t in np.linspace(0,a1,4)]+[(w-np.cos(t)*2*w,sp+.07+np.sin(t)*2*w) for t in np.linspace(a1,0,4)[1:]];v=A([[x,y,.012] for x,y in pts]+[[0,1.0,.012]]);m=len(pts);f=A([(m,i,(i+1)%m) for i in range(m)]);g=mk(v,f,np.tile([0,0,1.],(m+1,1)),'stone','#1b1a1a',0,.95);P.append(g)
        P.append(cbox([0,.22,.06],[w-.06,.035,.10],.012,None,'stone',STONE2))
        if kind==0: P+=skullp([-.16,.33,.08],.50,.2,0,200)+skullp([.12,.33,.09],.50,-.3,0,200)+at(candle(0,0,.20,.028,False),[.27,.255,.09])+at(candle(0,0,.12,.03,False),[-.02,.255,.11])
        elif kind==1: P.append(statue('necro',620,'Idle',0).xf(None,[0,.255,.10],.50))
        else: P+=[cbox([-.24+.16*i,.72,.06],[.014,.52,.014],0,None,'rust','#4e4844',1,.5) for i in range(4)]+[cbox([0,y,.06],[w-.05,.014,.012],0,None,'rust','#4e4844',1,.5) for y in(.45,.95)]
        return P
    for i,n in enumerate(('niche_skulls','niche_saint','niche_bars')): a(n,niche(i))
    a('buttress',[cbox([0,.16,.09],[.21,.16,.13],.03,None,'stone',STONE2),cbox([0,.80,.075],[.15,.50,.10],.025,None,'stone',STONE),cbox([0,1.36,.095],[.18,.06,.12],.03,None,'stone',STONE2),cbox([0,1.64,.05],[.12,.24,.07],.025,None,'stone',STONE),cbox([0,1.95,.085],[.19,.08,.12],.03,None,'stone',STONE2)]+[turned([(.32,.045),(1.30,.045)],7,'stone',STONE2,0,.88,c=(s*.155,0,.15)) for s in(1,-1)])
    gh=statue('ghoul',900,'Dodge_Forward',.35,anim_='anim_hero');a('gargoyle',[cbox([0,.06,.12],[.16,.06,.16],.02,None,'stone',STONE2),gh.xf(None,[0,.12,.08],.26)])
    for wn in (1,2,3):
        hw=wn/2;sp,ap=1.22,1.92;ri=ap-sp;d_=.46
        # pointed arch cut out of the lintel block
        a1=np.radians(68);an=np.linspace(0,a1,9);cx=(hw-.07)*(np.cos(an)-np.cos(a1))/(1-np.cos(a1));cy=sp+ri*np.sin(an)/np.sin(a1);pts=[(-x,y) for x,y in zip(cx,cy)]+[(x,y) for x,y in zip(cx[::-1][1:],cy[::-1][1:])]+[(hw-.07,.2),(-hw+.07,.2)];q2=poly2(pts,th=9);op=lambda p,q2=q2:q2(p)
        blk=box([0,1.60,0],[hw+.02,.44,d_],r=.0);P=[part(lambda p,blk=blk,op=op:np.maximum(blk(p),-op(p)),[-hw-.05,1.1,-.5],[hw+.05,2.1,.5],.05,260,'stone',STONE2,0,.9,crease=25)]
        trim=lambda p,op=op,d_=d_:np.maximum(np.abs(op(p)-.055)-.055,np.maximum(np.abs(p[:,2])-d_-.05,sp-.02-p[:,1]));P.append(part(trim,[-hw-.05,1.15,-.6],[hw+.05,2.1,.6],.034,520,'stone',STONE,0,.88,crease=25))
        for s_ in(1,-1):
            for z in(1,-1): P+=[turned([(.0,.12),(.16,.12),(.20,.085),(sp-.10,.08),(sp-.06,.115),(sp+.03,.125)],8,'stone',STONE,0,.88,c=(s_*(hw-.06),0,z*(d_-.02)))]
        P+=[cbox([0,ap+.04,z*(d_+.05)],[.09,.12,.05],.02,None,'stone',STONE2) for z in(1,-1)]
        a('doorarch%d'%wn,P)
    a('chains',at(chain(1.2),[-.18,0,.06])+at(chain(.8),[.16,0,.06])+[cbox([s,.0,.03],[.04,.04,.03],.01,None,'rust','#4e4844',1,.5) for s in(-.18,.16)]+[part(torus([.16,-.92,.06],[0,0,1],.07,.018),[.05,-1.03,.02],[.27,-.8,.1],.014,90,'rust','#4e4844',1,.5)])
    return I_
def pack(items,path,ao=40,aod=.5,ground=False):
    w=Writer();w.j['materials'].append({'name':'kit'});tot=0
    for name,parts,kids in items:
        def node(nm,ps,tr=None):
            nonlocal tot
            n={'name':nm};bake_ao(ps,ao,aod) if ps else None
            if ps: w.j['meshes'].append({'name':nm,'primitives':[prim(w,attrs(ps))]});n['mesh']=len(w.j['meshes'])-1;tot+=tris(ps)
            if tr: n['translation']=[float(x) for x in tr]
            w.j['nodes'].append(n);return len(w.j['nodes'])-1
        ks=[node(*k) for k in kids];m=node(name+'_m',parts);w.j['nodes'][m].update({'children':ks} if ks else {});w.j['nodes'].append({'name':name,'children':[m]});w.j['scenes'][0]['nodes'].append(len(w.j['nodes'])-1);print(name,tris(parts),end='  ')
    w.save(path);print('\n',path,tot,'tris',os.path.getsize(path)//1024,'KB')
if __name__=='__main__':
    Char.REF=Human(MALE).J['hips'][1]
    if 'weapons' in sys.argv: pack([(k,f(),[]) for k,f in WEAPONS.items()],'out/weapons.glb',32,.3)
    if 'props' in sys.argv: pack(PROPS(),'out/props.glb',32,.7)
