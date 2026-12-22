from chars import *
import heroes
G_=Glb('/home/claude/newassets/anat.glb');_c={}
def abone(nm):
    if nm in _c: return _c[nm]
    N=G_.j['nodes'];par={c:i for i,n in enumerate(N) for c in n.get('children',[])}
    def M(i):
        n=N[i];m=np.eye(4)
        if 'matrix' in n: m=A(n['matrix']).reshape(4,4).T
        else: m[:3,:3]=q2m(n.get('rotation',[0,0,0,1]))*A(n.get('scale',[1,1,1]));m[:3,3]=n.get('translation',[0,0,0])
        return M(par[i])@m if i in par else m
    for i,n in enumerate(N):
        if n.get('name')==nm and 'mesh' in n:
            V=[];F=[];o=0;m=M(i)
            for p in G_.j['meshes'][n['mesh']]['primitives']: v=G_.acc(p['attributes']['POSITION']);V.append(v@m[:3,:3].T+m[:3,3]);F.append(G_.acc(p['indices']).astype(int).reshape(-1,3)+o);o+=len(v)
            _c[nm]=(np.concatenate(V),np.concatenate(F));return _c[nm]
def simp(V,F,n,weld=1e-4):
    q=np.round(V/weld).astype(np.int64);_,i,inv=np.unique(q,axis=0,return_index=True,return_inverse=True);V=V[i];F=inv.reshape(-1)[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]
    if len(F)>n: V,F=fast_simplification.simplify(V.astype(np.float32),F.astype(np.int32),target_count=n,agg=5)
    N=np.zeros((len(V),3));T=V[F];nn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
    for k in range(3): np.add.at(N,F[:,k],nn)
    return V,F,N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def skeleton(c,col='#b8a888',k=1.0,armless=False,head=True,ribs=560,chest=True,skullk=1.12):
    J=c.J;S=1.4;hipy=(J['upperleg.l'][1]);z0=J['hips'][2]+.02
    ty=lambda y:np.interp(y,[.0,.885,1.395,1.52,1.72],[0,hipy,J['upperarm.l'][1]-.0,J['head'][1]-.06,J['head'][1]-.06+.2*S*1.02])
    r=np.random.default_rng(5)
    def put(nm,n,w,f,tint=1):
        V,F=abone(nm);V,F,N=simp(V,F,int(n*k),2e-4);V=f(V);T=V[F];nn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);N=np.zeros((len(V),3))
        for q in range(3): np.add.at(N,F[:,q],nn)
        N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12);cc=lin(col)*tint;d=.75+.25*np.sin(V[:,1]*31+V[:,0]*47)*np.sin(V[:,2]*39);p=Part(V,F,N,'bone',np.clip(cc*d[:,None],0,1),0,.62);c.add(p,w);return p
    def trunk(V): return np.stack([V[:,0]*S*1.06,ty(V[:,1]),V[:,2]*S*1.08+z0+.035],1)
    hc=J['head'];sk=lambda V:trunk(V)*1.0
    def head_(V):
        W=trunk(V);o=D([0,hc[1]-.02,hc[2]-.04]);return (W-o)*skullk+o
    put('pelvis',420,'hips',trunk);put('spine_lumbar',300,lambda V:tw(V,J),trunk)
    if chest:
        for s in('_l','_r'): put('ribs'+s,ribs,'chest',trunk);put('scapula'+s,130,'chest',trunk);put('clavicle'+s,70,'chest',trunk)
        put('sternum',110,'chest',trunk);put('spine_thoracic',360,'chest',trunk)
    put('spine_cervical',220,'neck',trunk)
    if head: put('skull',1150,'head',head_);put('mandible',240,'head',head_,.9);put('teeth',340,'head',head_,1.12)
    def limb(a,b,Ja,Jb,wid=1.25):
        a,b=D(a),D(b);R_=arc(b-a,Jb-Ja);k_=np.linalg.norm(Jb-Ja)/np.linalg.norm(b-a);ax=(Jb-Ja)/np.linalg.norm(Jb-Ja)
        def f(V):
            q=(V-a)@R_.T*S*wid;t=(q@ax);return Ja+q+ax*(t*(k_/(S*wid)-1))[:,None]
        return f
    for q,s,sx in(('.l','_l',1),('.r','_r',-1)):
        m=D([sx,1,1])
        put('humerus'+s,230,'upperarm'+q,limb(D([.165,1.395,-.025])*m,D([.222,1.115,-.03])*m,J['upperarm'+q],J['lowerarm'+q]));put('forearm'+s,230,'lowerarm'+q,limb(D([.222,1.115,-.03])*m,D([.262,.885,.015])*m,J['lowerarm'+q],J['hand'+q]))
        put('femur'+s,240,'upperleg'+q,limb(D([.085,.885,-.02])*m,D([.085,.455,-.018])*m,J['upperleg'+q],J['lowerleg'+q]));put('lower_leg'+s,240,'lowerleg'+q,limb(D([.085,.455,-.018])*m,D([.1,.06,-.035])*m,J['lowerleg'+q],J['foot'+q]));put('patella'+s,60,'lowerleg'+q,limb(D([.085,.455,-.018])*m,D([.1,.06,-.035])*m,J['lowerleg'+q],J['foot'+q]))
        fo=J['foot'+q];put('foot'+s,330,lambda V,q=q:foot_w(V,q),lambda V:np.stack([(V[:,0]-.1*sx)*S*1.15+fo[0],np.maximum(V[:,1]*S*1.05,.004),(V[:,2]+.035)*S*1.12+fo[2]],1))
        # bony fists
        p=c.flesh(lambda V,q=q:np.array(c.h.W[:,BI['hand'+q]]>.6),420,col,'bone',.62);
def tw(V,J):
    W=np.zeros((len(V),len(BN())));t=sst(J['hips'][1]+.05,J['chest'][1]+.03,V[:,1]);W[:,BIX('hips')]=1-t;W[:,BIX('chest')]=t*.6;W[:,BIX('spine')]=t*.4;s=W.sum(1,keepdims=True);return W/s
def eyeglow(c,col,k=1.,r=.017,skullk=1.12):
    H=c.head
    for sx in(1,-1):
        q=D([.046*sx,H[1]+.062,H[2]+(.095 if skullk>1 else .075)]);c.add(part(ell(q,[r]*3),q-.05,q+.05,.0075,50,'flat',col,0,.4,k),'head')
def undead(name): 
    s=c0=Char(name,THIN+[]);s.skin=None;return s
RAG='#4a4238'
def rags(c,col=RAG,seed=1,bot=.62,front=True):
    c.make_skirt(col,top=1.31,bot=bot,r0=(.175,.135),r1=(.27,.26),cols=30,rows=9,folds=8,torn=.42,seed=seed,amp=.026)
def sk_minion(out='out/sk_minion.glb'):
    c=undead('SkMinion');skeleton(c);eyeglow(c,'#ff7a2a',.7);rags(c,seed=3);belt(c,1.31,'#2a1c12',-.012,.05,None,160)
    c.sheet(ragstrip(c,(-.17,2.02,-.05),(.13,1.45,.20),.16,7),'#463c30','cloth','chest')
    J=c.J;c.add(part(lambda p:np.maximum(ell(J['upperarm.r']+[-.03,.02,0],[.125,.12,.14])(p),(p[:,0]+.17)),[-.5,1.7,-.25],[-.1,2.15,.25],.013,150,'rust','#7a6458',1,.6),bone('upperarm.r','chest',.6));c.wrap('lowerarm.r','hand.r',.2,.85,.012,ARM('.r'),130,'wrap','#5a4e40',0,.9);c.save(out,32)
def ragstrip(c,a,b,wd,seed,rows=9,cols=6):
    a,b=D(a),D(b);P=np.zeros((rows,cols,3));tn=noise1(cols*2,seed,0);z=np.linspace(-.4,.5,220);dd=c.b.dist(.035)
    side=np.cross(b-a,[0,0,1.]);side/=np.linalg.norm(side)
    for i in range(rows):
        v=i/(rows-1)
        for j in range(cols):
            q=a+(b-a)*v+side*(j/(cols-1)-.5)*wd;d=dd(np.stack([np.full(220,q[0]),np.full(220,q[1]),z],1));k=np.where(d<.018)[0];q[2]=(z[k[-1]] if len(k) else .1)+.004;
            if i==rows-1: q[1]-=.10*tn[j]
            P[i,j]=q
    return P
def sk_rogue(out='out/sk_rogue.glb'):
    c=undead('SkRogue');skeleton(c,'#a89a7c',ribs=420);eyeglow(c,'#9dff5a',.7);rags(c,'#33382c',5,.55);belt(c,1.31,'#2a1c12',-.008,.06,DARK,160);hood(c,'#2f3428',open_w=.1,point=.08,tris_=800);mantle(c,'#2f3428',drop=.34,spread=.42,seed=11,torn=.30,cols=30,rows=6);c.make_cape('#2f3428',top=1.92,bot=.6,z0=-.24,z1=-.36,seed=8,torn=.55,w1=.36,cols=13,rows=11);heroes.quiver(c,'#2c1c12');bracer(c,'#33241a',None,off=.02);c.save(out,32)
def sk_warrior(out='out/sk_warrior.glb'):
    c=undead('SkWarrior');J=c.J;H=c.head;X='#75706c';skeleton(c,'#b0a184',ribs=200,k=.85,skullk=1.0);eyeglow(c,'#ff5a1f',.9)
    d=c.b.dist(.045,skip=ARM('.l')+ARM('.r'));keel=lambda p:.062+.02*np.exp(-(p[:,0]/.04)**2)*(p[:,2]>0)+.012*np.cos(p[:,1]*52)*(p[:,1]<1.58)
    c.wrap('spine','neck',-.05,.92,keel,TR,900,'rust',X,1,.55,d=d,extra=lambda p:-np.minimum(MIR(ell([.31,1.88,0],[.11,.19,.26]))(p),ell([0,2.08,.03],[.15,.14,.2])(p)),w='chest',m=.4)
    c.wrap('spine','neck',.0,.93,lambda p:keel(p)+.014,TR,300,'gild','#7d5a30',1,.5,d=d,extra=lambda p:np.maximum(np.abs(np.minimum(MIR(ell([.31,1.88,0],[.11,.19,.26]))(p),ell([0,2.08,.03],[.15,.14,.2])(p)))-.014,-.05),w='chest',m=.4)
    a0,a1=J['upperarm.l'],J['lowerarm.l'];ax=(a1-a0)/np.linalg.norm(a1-a0)
    for i,(t0,rr) in enumerate(((.0,.19),(.26,.155))):
        cc=a0+ax*(t0*.34)+D([.03,.04,0]);e=ell(cc,[rr,rr,rr*1.12]);c.add(part(lambda p:np.maximum(np.maximum(e(p),(p-cc)@ax-.08),-(p[:,0]-.13)),cc-.25,cc+.25,.013,220,'rust',X,1,.5),bone('upperarm.l','chest',(.5,.8)[i]),True)
    for h_ in((.02,.17,0),(.09,.12,.07),(.09,.12,-.07)): horn(c,[a0+D(h_)*.8,a0+D(h_)*1.3+[.02,.02,0],a0+D(h_)*1.9+[.04,.09,0]],.032,'#8a8178',n=6,rows=6,w=bone('upperarm.l','chest',.5))
    c.wrap('lowerarm.l','hand.l',.1,.95,.035,ARM('.l'),200,'rust',X,1,.5,w='lowerarm.l',mir=True);c.wrap('lowerleg.l','foot.l',-.05,.95,.034,LEG('.l'),260,'rust',X,1,.5,w='lowerleg.l',mir=True)
    k=J['lowerleg.l'];c.add(part(SU(.03,ell(k+[0,.01,.02],[.09,.10,.10]),ell(k+[0,.03,.12],[.02,.03,.05])),k-.2,k+.2,.013,160,'rust',X,1,.5),'lowerleg.l',True)
    c.make_skirt('#5c5a5a',top=1.34,bot=.72,r0=(.20,.17),r1=(.30,.28),cols=30,rows=8,folds=9,torn=.2,seed=14,amp=.02,layer='mail',metal=.9,rough=.55);belt(c,1.33,'#241812',.02,.09,'#7d5a30',240);c.make_skirt('#4a1a16',top=1.32,bot=.45,r0=(.215,.185),r1=(.32,.34),cols=9,rows=9,folds=8,arc_=(-.09,.09),torn=.34,seed=15)
    hc=D([0,H[1]+.085,H[2]+.0]);g=SU(.03,ell(hc+[0,0,-.02],[.158,.195,.215]),ell(hc+[0,.10,-.01],[.02,.12,.17]));face=box(hc+[0,-.13,.2],[.075,.16,.16],r=.03);c.add(part(I(SUB(SUB(g,OFF(g,-.018)),face),lambda p:H[1]-.12-p[:,1]),hc-.36,hc+.36,.0125,700,'rust',X,1,.5),'head');c.add(part(box(hc+[0,-.03,.17],[.014,.10,.02],r=.006),hc-.2,hc+.25,.01,60,'rust',X,1,.5),'head');c.add(part(I(OFF(g,.012),lambda p:np.abs(p[:,1]-hc[1]-.045)-.014),hc-.3,hc+.3,.012,170,'gild','#7d5a30',1,.5),'head')
    horn(c,[hc+[.13,.06,0],hc+[.27,.05,.0],hc+[.33,.22,.05],hc+[.22,.34,.12]],.046,'#4a4038',w='head');c.make_cape('#3d1512',top=1.99,bot=.35,seed=21,torn=.55,cols=15,rows=13);c.save(out,32)
def crown(c,hc,col,layer,metal,n=7,h=.17,r=.15,mir=False,**k):
    c.add(part(I(torus(hc,[0,1,0],r,.018)),hc-.22,hc+.22,.0095,240,layer,col,metal,.45),'head')
    for i in range(n):
        a=2*np.pi*i/n;o=D([np.sin(a),0,np.cos(a)]);q=hc+o*r;hh=h*(1.25 if i==0 else .8+.3*(i%2));horn(c,[q-[0,.01,0],q+o*.03+[0,hh*.5,0],q+o*.035+[0,hh,0]],.02,col,layer,6,6,mir=False,metal=metal)
def sk_mage(out='out/sk_mage.glb'):
    c=undead('SkMage');R_='#241b33';skeleton(c,'#c2b594',ribs=460);eyeglow(c,'#b06bff',1.)
    c.make_skirt(R_,top=1.40,bot=.04,r0=(.18,.145),r1=(.42,.42),cols=34,rows=13,folds=9,torn=.42,seed=6,amp=.045);c.make_skirt('#3a2a52',top=1.38,bot=.2,r0=(.20,.17),r1=(.40,.44),cols=7,rows=10,folds=4,arc_=(-.06,.06),torn=.3,seed=8,amp=.006)
    sleeve(c,R_,-.3,1.0,.08,.19,.34,torn=.22,seed=6);belt(c,1.38,'#6b5430',.0,.06,GOLD,180);mantle(c,'#2c2140',drop=.42,spread=.45,seed=12,torn=.34,cols=32,rows=7);c.make_cape(R_,top=1.95,bot=.05,z0=-.25,z1=-.55,seed=17,torn=.4,w1=.58)
    H=c.head
    # tall ribbed collar
    P=np.zeros((5,15,3))
    for i in range(5):
        for j in range(15):
            a=np.pi*(.26+1.48*j/14);v=i/4;r=.15+.11*v;P[i,j]=[np.sin(a)*r*1.15,2.0+.36*v*(1-.55*abs(j/14*2-1)**2)+(.035 if j%2 else 0)*v,np.cos(a)*r-.01]
    c.sheet(P[::-1],'#3a2a52','cloth','chest');crown(c,D([0,H[1]+.175,H[2]-.005]),'#a88a4a','gild',1);c.add(part(ell([0,1.70,.20],[.035,.05,.02]),[-.08,1.6,.1],[.08,1.8,.3],.008,90,'flat','#a050ff',0,.2,1.),'chest');c.save(out,32)
def necro(out='out/necro.glb'):
    c=Char('Necro',THIN,'skin_old_caucasian_male.jpg');J=c.J;H=c.head;K='#17191a';T_='#1f3a32';BC='#c9bb9a'
    c.flesh(lambda V:np.abs(V[:,0])>J['hand.l'][0]-.07,1100,'#9aa79a');n0=len(c.parts);skeleton(c,BC,chest=False,skullk=.90);keep=c.parts[n0:];c.parts=c.parts[:n0]+[p for p in keep if p.V[:,1].min()>2.0 or p.V[:,1].max()<.35];eyeglow(c,'#5dffb0',1.,skullk=.9)
    tunic(c,K,.03,d=c.d2,tris_=600);sleeve(c,K,-.35,1.0,.09,.18,.30,torn=.12);sleeve(c,T_,.1,.97,.065,.15,.24,cols=14,rows=5)
    c.make_skirt(K,top=1.32,bot=.04,r0=(.20,.17),r1=(.40,.40),cols=34,rows=12,folds=10,torn=.16,seed=7,amp=.038);c.make_skirt(T_,top=1.30,bot=.18,r0=(.216,.19),r1=(.40,.43),cols=7,rows=10,folds=3,arc_=(-.05,.05),torn=.18,seed=8,amp=.004)
    belt(c,1.30,'#2a1d14',.06,.08,BC);hood(c,K,open_w=.105,point=.09);mantle(c,T_,drop=.30,spread=.44,seed=22,torn=.16);c.make_cape(K,top=1.92,bot=.12,z0=-.27,z1=-.46,seed=23,torn=.3,w1=.5)
    # bone pauldrons: skulls with raven feathers, ribs clasped over the chest, vials at the belt
    V,F=abone('skull');V,F,N=simp(V,F,420);o=V.mean(0);V=(V-o)*1.25@axrot([0,1,0],-.9).T+J['upperarm.l']+[.06,.11,.03];c.add(Part(V,F,N@axrot([0,1,0],-.9).T,'bone',BC,0,.6),bone('upperarm.l','chest',.55),True)
    for i in range(3):
        y=1.86-.10*i;horn(c,[[.02,y+.02,.215],[.13,y+.035,.215],[.20,y-.02,.12]],.017,BC,n=6,rows=7,w='chest')
    r=np.random.default_rng(4)
    for i in range(9):
        a=-.5+i*.17;q=J['upperarm.l']+[.02,.05,-.07];dr=D([np.sin(a)*.7+.15,.35-abs(a)*.2,-.6]);dr/=np.linalg.norm(dr);sd=np.cross(dr,[0,1,0]);sd/=np.linalg.norm(sd);L=r.uniform(.17,.26);c.add(grid_part(A([[q-sd*.004,q+sd*.004],[q+dr*L*.5-sd*.022,q+dr*L*.5+sd*.022],[q+dr*L-sd*.004-[0,.03,0],q+dr*L+sd*.004-[0,.03,0]]]),'fur','#15171b',0,.7),bone('upperarm.l','chest',.55),True)
    for i,(x,z) in enumerate(((.20,.13),(.245,.06),(-.22,.11))): c.add(part(SU(.01,ell([x,1.17,z],[.026,.034,.026]),cyl([x,1.19,z],[x,1.235,z],.010)),[x-.05,1.1,z-.05],[x+.05,1.26,z+.05],.008,90,'flat',('#3bff9c','#3bff9c','#c23bff')[i],0,.15,.55),'hips')
    c.save(out)
def ghoul(out='out/ghoul.glb'):
    c=Char('Ghoul',[(THIN[0][0],1),THIN[1]],'skin_old_caucasian_male.jpg');H=c.head
    p=c.flesh(lambda V:V[:,1]>-1,5200,'#6f7560','flesh',.55);n=np.sin(p.V[:,0]*13+np.sin(p.V[:,1]*9)*2)*np.sin(p.V[:,1]*11+p.V[:,2]*14);p.C=np.clip(np.where((n>.35)[:,None],lin('#4a201a'),p.C*.8),0,1);d=c.b.dist(0)
    eyeglow(c,'#ffd23a',.8,.02);rags(c,'#3b3128',9,.7);
    # torn mouth, bone spurs along the spine, long claws
    c.add(part(ell([0,H[1]-.018,H[2]+.155],[.04,.032,.03]),[-.1,H[1]-.1,H[2]],[.1,H[1]+.05,H[2]+.25],.008,100,'flesh','#2a0806',0,.3),'head')
    for i in range(7): y=1.45+.09*i;z=np.linspace(0,-.5,200);dd=d(np.stack([np.zeros(200),np.full(200,y),z],1));zz=z[np.argmin(np.abs(dd))];horn(c,[[0,y,zz+.02],[0,y+.03,zz-.05],[0,y+.09,zz-.10-.02*(i%2)]],.022,'#b0a284',n=5,rows=5,mir=False,w='chest' if y>1.5 else 'spine')
    g=c.J['handslot.l'];n_,f_,u_=c.h.palm['.l']
    for i in range(4): q=c.J['hand.l']+f_*.125+u_*(.05-.034*i)+n_*.02;horn(c,[q,q+f_*.07+n_*.01,q+f_*.13+n_*.06],.011,'#2a241c',n=5,rows=5,w='hand.l')
    c.save(out,32)
def demon(out='out/demon.glb'):
    c=Char('Demon',[(BRUTE[0][0],1.25),BRUTE[2]],None);H=c.head;J=c.J;d=c.d0
    p=c.flesh(lambda V:V[:,1]>-1,6200,'#43150f','flesh',.62);hot=np.clip(np.sin(p.V[:,0]*17+np.sin(p.V[:,1]*13)*1.7)*np.sin(p.V[:,1]*15+p.V[:,2]*19)-.55,0,1)*2;p.C=np.clip(p.C*(1-.5*sst(1.0,.1,p.V[:,1]))[:,None],0,1)
    eyeglow(c,'#ffb020',1.,.021);horn(c,[[.09,H[1]+.15,H[2]+.05],[.24,H[1]+.22,H[2]+.02],[.40,H[1]+.10,H[2]+.02],[.36,H[1]-.02,H[2]+.24],[.24,H[1]+.05,H[2]+.34]],.060,'#2a2420',n=10,rows=18);horn(c,[[.05,H[1]+.17,H[2]+.08],[.08,H[1]+.30,H[2]+.02],[.07,H[1]+.40,H[2]-.12]],.03,'#2a2420',n=8,rows=8)
    c.add(part(ell([0,H[1]-.02,H[2]+.142],[.036,.012,.03]),[-.1,H[1]-.1,H[2]],[.1,H[1]+.05,H[2]+.25],.006,80,'flesh','#1a0503',0,.4,0),'head')
    for i in range(8): y=1.42+.088*i;z=np.linspace(0,-.6,200);dd=d(np.stack([np.zeros(200),np.full(200,y),z],1));zz=z[np.argmin(np.abs(dd))];horn(c,[[0,y,zz+.03],[0,y+.04,zz-.09],[0,y+.14,zz-.17-.03*(i%2)]],.036,'#2a2420',n=6,rows=6,mir=False,w='chest' if y>1.5 else 'spine')
    a0=J['upperarm.l']
    for h_ in((.05,.14,.02),(.11,.10,-.05),(.11,.09,.07)): horn(c,[a0+D(h_)*.7,a0+D(h_)*1.3,a0+D(h_)*1.8+[.02,.07,0]],.034,'#2a2420',n=6,rows=6,w=bone('upperarm.l','chest',.6))
    e=J['lowerarm.l'];horn(c,[e+[.02,.0,-.04],e+[.05,.03,-.13],e+[.06,.11,-.22]],.03,'#2a2420',n=6,rows=6,w='lowerarm.l');c.wrap('lowerarm.l','hand.l',.25,.95,.026,ARM('.l'),240,'rust','#4a4442',1,.5,w='lowerarm.l',mir=True)
    strap(c,(.6,.8,0),(0,1.7,0),.055,.03,'#4a4442',260,layer='mail',metal=1);strap(c,(-.6,.8,0),(0,1.7,0),.055,.03,'#4a4442',260,layer='mail',metal=1);c.add(part(ell([0,1.70,.265],[.055,.055,.03]),[-.1,1.6,.15],[.1,1.8,.34],.009,110,'gild','#8a5a28',1,.4),'chest')
    belt(c,1.27,'#1c1210',.05,.12,'#8a5a28',300);c.make_skirt('#2a1210',top=1.25,bot=.42,r0=(.235,.205),r1=(.34,.34),cols=34,rows=9,folds=10,torn=.5,seed=33,amp=.034,layer='leather',rough=.7)
    c.wrap('lowerleg.l','foot.l',.1,.9,.03,LEG('.l'),260,'rust','#4a4442',1,.5,w='lowerleg.l',mir=True);c.save(out)
if __name__=='__main__':
    Char.REF=Human(MALE).J['hips'][1]
    for n in sys.argv[1:]: t=time.time();globals()[n]();print(round(time.time()-t),'s')
