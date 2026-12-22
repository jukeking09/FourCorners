from chars import *
def knight(out='out/knight.glb'):
    c=Char('Knight',MALE,'skin_young_caucasian_male.jpg');J=c.J;H=c.head;S,R=STEEL,.42
    # mail under everything
    c.wrap('hips','neck',-.32,1.0,.022,TR+['upperarm.l','upperarm.r'],900,'mail','#6d7078',.9,.5,m=.36,d=c.d1)
    c.wrap('upperarm.l','lowerarm.l',.1,1.1,.024,ARM('.l'),260,'mail','#6d7078',.9,.5,mir=True)
    c.wrap('hips',[0,.8,0],-.1,1.0,.030,['hips','upperleg.l','upperleg.r'],520,'mail','#6d7078',.9,.5,m=.34)
    # breastplate: smooth, keeled, with a flared waist
    keel=lambda p:.052+.030*np.exp(-(p[:,0]/.05)**2)*(p[:,2]>0)*sst(1.38,1.62,p[:,1])+.022*np.exp(-((p[:,1]-1.36)/.05)**2)
    arm=MIR(ell([.325,1.86,0],[.115,.175,.26]));neck=ell([0,2.09,.03],[.16,.13,.2])
    c.wrap('spine','neck',-.10,.94,keel,TR,1100,'plate',S,1,R,d=c.b.dist(.035,skip=ARM('.l')+ARM('.r')),extra=lambda p:-np.minimum(arm(p),neck(p)),w='chest',m=.4,res=.0125)
    rim=lambda p:np.maximum(np.abs(np.minimum(arm(p),neck(p)))-.016,-.05)
    c.wrap('spine','neck',-.02,.95,lambda p:keel(p)+.014,TR,520,'gild',GOLD,1,.36,d=c.b.dist(.035,skip=ARM('.l')+ARM('.r')),extra=rim,w='chest',m=.4,res=.0125)
    # raised emblem on the chest
    c.add(part(lambda p:np.maximum(poly2([(0,.13),(.022,.035),(.095,.022),(.022,.0),(0,-.17),(-.022,0),(-.095,.022),(-.022,.035)],th=.5)(p-[0,1.80,.2]),np.abs(c.b.dist(.035)(p)-keel(p)-.004)-.016),[-.15,1.55,.05],[.15,2.0,.45],.0095,200,'gild',GOLD,1,.34),'chest')
    # fauld and tassets
    for i in range(3):
        y=1.33-.075*i;c.wrap([0,y-1,0],[0,y+1,0],.5-.028,.5+.022,.062+.016*i,['hips','spine','upperleg.l','upperleg.r'],240,'plate',S,1,R,d=c.d2,m=.36,res=.015)
    tl=D([.17,1.12,.10]);t=lambda p:np.maximum(np.maximum(c.d2(p)-(.075+.012*np.cos((p[:,1]-1.1)*70)),-(c.d2(p)-.045)),ell([.19,.99,.13],[.13,.24,.22])(p));c.add(part(t,[.02,.7,-.15],[.42,1.28,.45],.013,300,'plate',S,1,R),bone('upperleg.l','hips',.7),True)
    # pauldrons: three overlapping lames with gilded lips
    a0,a1=J['upperarm.l'],J['lowerarm.l'];ax=(a1-a0)/np.linalg.norm(a1-a0)
    for i,(t0,rr) in enumerate(((.00,.178),(.24,.150),(.44,.128))):
        cc=a0+ax*(t0*.34)+D([.018,.03-.012*i,0]);e=ell(cc,[rr*1.02,rr*.98,rr*1.10]);cut=lambda p,cc=cc:np.maximum(-(p-cc)@ax-(.10 if i==0 else .03),(p-cc)@ax-.085);c.add(part(lambda p:np.maximum(np.maximum(e(p),cut(p)),-(p[:,0]-.13)),cc-.24,cc+.24,.0125,300 if i==0 else 200,'plate',S,1,R),bone('upperarm.l','chest',(.45,.75,.95)[i]),True)
        e2=ell(cc,[rr*1.09,rr*1.05,rr*1.17]);b2=lambda p,cc=cc:np.abs((p-cc)@ax-.078)-.011;c.add(part(lambda p:np.maximum(np.maximum(e2(p),b2(p)),-(p[:,0]-.13)),cc-.26,cc+.26,.0115,170,'gild',GOLD,1,.36),bone('upperarm.l','chest',(.45,.75,.95)[i]),True)
    # arm plates
    c.wrap('upperarm.l','lowerarm.l',.55,.86,.045,ARM('.l'),180,'plate',S,1,R,w='upperarm.l',mir=True)
    el=a1;c.add(part(SU(.03,ell(el,[.092,.092,.092]),ell(el+[.045,.0,-.055],[.03,.075,.06])),el-.17,el+.17,.012,220,'plate',S,1,R),'lowerarm.l',True)
    c.wrap('lowerarm.l','hand.l',.22,.98,lambda p:.034+.018*c.b.limb(a1,J['hand.l'],0,1)(p)*0+.02*np.clip(1-np.linalg.norm(p-J['hand.l'],axis=1)/.1,0,1),ARM('.l'),240,'plate',S,1,R,w='lowerarm.l',mir=True)
    c.band('lowerarm.l','hand.l',.94,.022,.066,ARM('.l'),110,'gild',GOLD,1,.36,w='lowerarm.l',mir=True);gauntlet(c,'.l',S)
    # legs
    c.wrap('upperleg.l','lowerleg.l',.38,.94,.042,LEG('.l'),300,'plate',S,1,R,d=c.d2,w='upperleg.l',mir=True)
    k=J['lowerleg.l'];c.add(part(SU(.03,ell(k+[0,.01,.02],[.102,.105,.115]),ell(k+[.09,.01,-.01],[.022,.075,.07]),ell(k+[0,.0,.115],[.02,.08,.03])),k-.2,k+.22,.012,300,'plate',S,1,R),bone('lowerleg.l','upperleg.l',.6),True)
    c.wrap('lowerleg.l','foot.l',.14,.96,lambda p:.036+.016*np.exp(-((p[:,0]-J['lowerleg.l'][0]-.02)/.02)**2)*(p[:,2]>0),LEG('.l'),360,'plate',S,1,R,w='lowerleg.l',mir=True)
    f=J['foot.l'];so=SU(.03,ell([f[0]-.01,.08,.0],[.085,.095,.115]),ell([f[0]-.02,.055,.17],[.078,.06,.17]));c.add(part(lambda p:np.maximum(so(p)-.004*np.cos(p[:,2]*110),-p[:,1]+.003),[f[0]-.16,0,-.18],[f[0]+.14,.24,.42],.012,300,'plate',S,1,R),lambda V:foot_w(V,'.l'),True)
    # helm
    hc=D([0,H[1]+.075,H[2]+.02]);g=SU(.05,ell(hc,[.142,.185,.170]),ell(hc+[0,-.055,.085],[.092,.125,.125]));ridge=ell(hc+[0,.05,-.01],[.014,.175,.195]);cut=lambda p:(H[1]-.10)-p[:,1]
    slit=MIR(box(hc+[.052,.012,.2],[.042,.0085,.12]));holes=[ell(hc+[x,-.06-.028*j,.2],[.0065,.0065,.1]) for x in(.035,.055,.075) for j in(0,1,2)]
    helm=I(SUB(SU(.012,g,ridge),U(slit,*holes)),cut);inner=OFF(g,-.02);c.add(part(SUB(helm,inner),hc-.32,hc+.32,.0095,1500,'plate',S,1,.36,keep_big=40),'head');c.add(part(OFF(g,-.026),hc-.25,hc+.25,.02,120,'flat','#050506',0,1),'head')
    c.add(part(lambda p:np.maximum(np.maximum(g(p)-.010,-g(p)-.01),np.minimum(np.abs(p[:,1]-hc[1]-.034)-.0085,np.maximum(np.abs(p[:,0])-.0085,np.maximum(p[:,1]-hc[1]-.03,-p[:,2])))),hc-.28,hc+.28,.0095,420,'gild',GOLD,1,.34),'head')
    for i in range(2): c.add(part(lathe_f([0,2.02+.055*i,.015+.012*i],[0,1,.16],.150-.012*i,.036),[-.25,1.9,-.25],[.25,2.25,.3],.0125,230,'plate',S,1,R),bone('neck','chest',.4+.3*i))
    # surcoat panels, belt, cape
    belt(c,1.275,'#33211a',.082,.075)
    for z,a in((1,(-.095,.095)),(-1,(.405,.595))): c.make_skirt('#5c1417',top=1.27,bot=.50,r0=(.215,.185),r1=(.30,.33),cols=9,rows=9,folds=8,arc_=a,torn=.10,seed=3+z,amp=.022)
    c.make_cape('#4f0f13',top=1.99,bot=.26);
    for q in(1,-1): c.add(part(ell([.17*q,1.985,.12],[.042,.042,.02]),[.17*q-.07,1.9,.06],[.17*q+.07,2.06,.18],.009,90,'gild',GOLD,1,.3),'chest')
    c.save(out);return c
def lathe_f(cn,ax,R_,h):
    cn=D(cn);ax=D(ax)/np.linalg.norm(ax)
    def f(p):
        q=p-cn;t=q@ax;r=np.linalg.norm((q-t[:,None]*ax)*[1,1,1.05],axis=1);return np.maximum(np.maximum(r-R_-.03*np.clip(-t/h,-1,1),np.abs(t)-h),-(r-R_+.03+.03*np.clip(t/h,-1,1)))
    return f

def quiver(c,col='#3a2415'):
    a,b=D([.10,1.32,-.23]),D([-.16,2.0,-.27]);ax=(b-a)/np.linalg.norm(b-a);c.add(part(SHELL(cyl(a,b,.062,.075,.01),.012),a-.16,b+.16,.012,320,'leather',col,0,.5),'chest')
    for t in(.08,.55,.97): c.add(part(I(cyl(a,b,.075,.088),lambda p,t=t:np.abs((p-a)@ax-t*np.linalg.norm(b-a))-.014),a-.2,b+.2,.0115,90,'gild',BRONZE,1,.4),'chest')
    u=np.cross(ax,[0,0,1]);u/=np.linalg.norm(u);v=np.cross(ax,u);r=np.random.default_rng(3)
    for i in range(6):
        o=u*r.uniform(-.045,.045)+v*r.uniform(-.045,.045);p0=a+o+ax*.3;p1=b+o*1.2+ax*r.uniform(.10,.17);c.add(lathe(p0,p1-p0,[(0,.005),(np.linalg.norm(p1-p0),.005)],4,'wood','#6b5236',0,.8),'chest')
        for k in range(3):
            an=k*2.1+i;n=u*np.cos(an)+v*np.sin(an);G=A([[p1-ax*.10,p1-ax*.01],[p1-ax*.085+n*.022,p1+ax*.012+n*.022]]);c.sheet(G,('#a33b2b','#b9b0a0')[i%2],'fur','chest',.9)
def ranger(out='out/ranger.glb'):
    c=Char('Ranger',MALE[:1]+[('macrodetails/universal-male-young-averagemuscle-averageweight',.5),MALE[2]],'skin_young_caucasian_male.jpg');J=c.J;G='#36402c';L='#4a2f1c'
    c.flesh(lambda V:V[:,1]>J['neck'][1]-.06,1500);c.eyes(iris='#3f5a3a');beard(c,'#3b2a1b',.03,300)
    tunic(c,'#4b4a38',.028);trousers(c,'#3a3128',t1=0);boots(c,'#33210f');c.wrap('lowerleg.l','foot.l',.14,.24,.05,LEG('.l'),140,'fur','#5b4a36',0,.9,mir=True)
    c.wrap('spine','neck',-.25,.80,lambda p:.05+.006*np.cos(p[:,0]*60)*(p[:,1]<1.6),TR,700,'leather',L,0,.5,d=c.b.dist(.035,skip=ARM('.l')+ARM('.r')),extra=lambda p:-MIR(ell([.33,1.88,0],[.12,.2,.3]))(p),m=.4)
    strap(c,(.55,.83,0),(0,1.72,0),.05,.068,'#2a1a10');quiver(c);bracer(c,'#3b2414',BRONZE);gauntlet(c,'.l','#3a2718',.010,'leather',0,.6,300)
    c.add(part(lambda p:np.maximum(ell(J['upperarm.l']+[.035,.0,0],[.128,.15,.15])(p)-.007*np.cos((p[:,1]*.7-p[:,0]*.7)*95),-(p[:,0]-.21)),[.1,1.7,-.25],[.55,2.15,.25],.0125,200,'leather',L,0,.5),bone('upperarm.l','chest',.6),True)
    belt(c,1.27,'#2a1a10',.066,.075,BRONZE)
    for x,z in((.19,.13),(-.21,.10),(-.13,-.17)): c.add(part(box([x,1.19,z],[.045,.055,.035],r=.016),[x-.08,1.1,z-.08],[x+.08,1.28,z+.08],.0115,90,'leather','#4d331f',0,.55),'hips')
    c.make_skirt('#4b4a38',top=1.27,bot=.80,r0=(.205,.165),r1=(.29,.25),cols=26,rows=7,folds=9,torn=.08,seed=6,amp=.018);hood(c,G,point=.06);mantle(c,G,drop=.26,spread=.42,seed=8);c.make_cape(G,top=1.92,bot=.40,z0=-.27,z1=-.40,seed=9,torn=.3,w1=.44);c.add(part(ell([0,1.985,.165],[.035,.04,.016]),[-.06,1.92,.12],[.06,2.05,.2],.008,90,'gild',BRONZE,1,.35),'chest')
    c.save(out)
def mage(out='out/mage.glb'):
    c=Char('Mage',OLD,'skin_old_caucasian_male.jpg');J=c.J;B='#1d2a4d';B2='#2b3c68'
    c.flesh(lambda V:(V[:,1]>J['neck'][1]-.06)|(np.abs(V[:,0])>J['hand.l'][0]-.09),2000);c.eyes(iris='#4a78a8');beard(c,'#b9b4a8',.24,600);hair(c,'#b9b4a8',.22)
    tunic(c,B,.034,d=c.d2);sleeve(c,B,-.35,1.0,.095,.17,.26);sleeve(c,'#11182e',.1,.985,.07,.15,.22,cols=14,rows=5)
    c.make_skirt(B,top=1.32,bot=.05,r0=(.215,.18),r1=(.40,.40),cols=36,rows=12,folds=10,torn=.03,seed=4,amp=.034)
    for a in((-.045,.045),): c.make_skirt(B2,top=1.30,bot=.16,r0=(.232,.200),r1=(.40,.44),cols=7,rows=10,folds=3,arc_=a,torn=0,seed=4,amp=.004);
    for sx in(-1,1): c.make_skirt(GOLD,top=1.30,bot=.13,r0=(.236,.206),r1=(.412,.452),cols=3,rows=10,folds=3,arc_=(sx*.052-.007,sx*.052+.007),torn=0,seed=4,amp=.004,layer='gild',metal=1,rough=.4)
    boots(c,'#2a1c14');belt(c,1.29,'#3a2618',.075,.085);mantle(c,B2,drop=.30,spread=.45,seed=2,torn=0,amp=.012);
    m=mantle(c,GOLD,'gild',drop=.33,spread=.462,seed=2,torn=0,amp=.012,metal=1);g=len(m.V)//2;q=(np.arange(len(m.V))%g)//36>=6;q2=(np.arange(len(m.V))%g)//36>=5;m.F=m.F[q2[m.F].all(1)];m.rough=.4
    c.add(part(lathe_f([0,2.06,.0],[0,1,.10],.155,.055),[-.25,1.95,-.25],[.25,2.2,.25],.0125,260,'gild',GOLD,1,.4),bone('neck','chest',.5))
    # chain of office, spellbook and scroll case
    c.add(part(ell([0,1.655,.245],[.04,.05,.02]),[-.06,1.58,.2],[.06,1.73,.29],.008,90,'flat','#59b8ff',0,.2,.9),'chest')
    c.add(part(box([-.24,1.10,.08],[.03,.10,.075],r=.012),[-.3,.97,-.02],[-.18,1.23,.18],.0115,120,'leather','#4c1f1a',0,.5),bone('hips'));c.make_cape(B,top=1.93,bot=.12,z0=-.27,z1=-.44,seed=5,torn=.05,w1=.50)
    c.save(out)
def rogue(out='out/rogue.glb'):
    c=Char('Rogue',FEM,'skin_young_caucasian_female.jpg');J=c.J;H=c.head;K='#1e1c22';L='#33272a'
    c.flesh(lambda V:(V[:,1]>J['neck'][1]-.06),1500);c.eyes(iris='#6a8f5a',r=.02)
    c.add(part(lambda p:np.maximum(np.maximum(c.d0(p)-.014-.004*np.sin(p[:,1]*90),p[:,1]-(H[1]+.045)),(H[1]-.17)-p[:,1]),[-.2,H[1]-.2,-.2],[.2,H[1]+.08,.3],.0105,420,'cloth','#5a1a1e',0,.9),lambda V:hood_w(V,H[1]+.02))
    tunic(c,K,.018,'leather',.55);trousers(c,'#17161a',.014,'leather',.6,0);boots(c,'#241a16')
    c.wrap('lowerleg.l','foot.l',-.12,.30,.034,LEG('.l'),200,'leather','#241a16',0,.5,mir=True)
    c.wrap('spine','neck',-.35,.62,.036,TR,560,'leather',L,0,.45,d=c.b.dist(.02,skip=ARM('.l')+ARM('.r')),extra=lambda p:-MIR(ell([.30,1.86,0],[.12,.2,.3]))(p),m=.4)
    for y in(1.42,1.50,1.58): c.add(part(box([0,y,float(np.linspace(0,.5,120)[np.argmin(np.abs(c.d1(np.stack([np.zeros(120),np.full(120,y),np.linspace(0,.5,120)],1))-.04))])],[.05,.008,.012],r=.004),[-.08,y-.03,0],[.08,y+.03,.35],.008,60,'gild',BRONZE,1,.4),'skin')
    strap(c,(.6,.8,0),(0,1.72,0),.045,.055,'#4a3423');strap(c,(-.6,.8,0),(0,1.72,0),.045,.055,'#4a3423')
    for i in range(5):  # throwing knives on the bandolier
        x=-.13+.065*i;y=1.72-.75*x;z=float(np.linspace(0,.5,120)[np.argmin(np.abs(c.d1(np.stack([np.full(120,x),np.full(120,y),np.linspace(0,.5,120)],1))-.062))]);c.add(part(box([x,y,z],[.008,.05,.006]),[x-.02,y-.07,z-.02],[x+.02,y+.07,z+.02],.006,30,'plate','#a4a8b0',1,.3),'skin')
    bracer(c,'#2a2024',STEEL,off=.026);gauntlet(c,'.l','#201a1c',.009,'leather',0,.6,300);c.band('upperleg.l','lowerleg.l',.42,.045,.032,LEG('.l'),120,'leather','#4a3423',0,.5,mir=True);belt(c,1.27,'#4a3423',.045,.06,BRONZE)
    c.add(part(lambda p:np.maximum(ell(J['upperarm.l']+[.03,.0,0],[.105,.125,.125])(p)-.006*np.cos((p[:,1]*.7-p[:,0]*.7)*100),-(p[:,0]-.18)),[.1,1.7,-.25],[.5,2.15,.25],.0115,180,'plate',DARK,1,.45),bone('upperarm.l','chest',.6),True)
    c.make_skirt(K,top=1.27,bot=.72,r0=(.19,.16),r1=(.27,.26),cols=17,rows=7,folds=7,arc_=(.2,.8),torn=.2,seed=16,amp=.018);hood(c,K,point=.12);mantle(c,K,drop=.20,spread=.36,seed=18,torn=.12);c.make_cape(K,top=1.92,bot=.78,z0=-.25,z1=-.36,seed=12,torn=.4,w0=.2,w1=.34,cols=13,rows=11);c.save(out)
def barbarian(out='out/barbarian.glb'):
    c=Char('Barbarian',BRUTE,'skin_young_caucasian_male_bare.jpg' if __import__('os').path.exists(SK+'skin_young_caucasian_male_bare.jpg') else 'skin_young_caucasian_male.jpg');J=c.J;H=c.head
    c.flesh(lambda V:V[:,1]>1.18,3600,'#e0c0a8').tint(lambda V:1-.45*((np.abs(V[:,1]-H[1]-.075)<.022)&(V[:,2]>H[2])));c.eyes(iris='#7f97a8');beard(c,'#5a2f18',.16,520);hair(c,'#5a2f18',.16)
    furmantle(c,'#5a4a3a');trousers(c,'#3a2c20',.02,'leather',.7,0);boots(c,'#3a2716');c.wrap('lowerleg.l','foot.l',.02,.55,.06,LEG('.l'),300,'fur','#5a4a3a',0,.95,mir=True)
    strap(c,(.5,.86,0),(0,1.62,0),.07,.022,'#2a1a10',300);c.add(part(ell([0,1.62,.24],[.05,.05,.03]),[-.1,1.5,.1],[.1,1.7,.32],.009,110,'plate',DARK,1,.4),'chest')
    belt(c,1.27,'#2a1a10',.055,.11,BRONZE,320);c.make_skirt('#4c3826',top=1.24,bot=.66,r0=(.23,.20),r1=(.31,.30),cols=30,rows=7,folds=12,torn=.14,seed=26,amp=.026,layer='leather',rough=.7);c.make_skirt('#6b5a45',top=1.27,bot=.92,r0=(.245,.215),r1=(.33,.31),cols=30,rows=5,folds=9,torn=.12,seed=27,amp=.022,layer='fur')
    bracer(c,'#3a2414',BRONZE,(.2,.9),.026);c.wrap('upperarm.l','lowerarm.l',.55,.72,.018,ARM('.l'),140,'gild',BRONZE,1,.4,mir=True)
    hc=D([0,H[1]+.09,H[2]]);g=ell(hc,[.145,.17,.172]);c.add(part(SU(.01,I(SUB(g,OFF(g,-.02)),lambda p:hc[1]-.01-p[:,1]),I(torus(hc,[0,1,0],.0,.0),lambda p:p[:,1]*0+1),box(hc+[0,.02,.165],[.014,.075,.014],r=.004)),hc-.25,hc+.25,.0105,520,'rust','#6f6a66',1,.45),'head');c.add(part(I(OFF(g,.012),lambda p:np.abs(p[:,1]-hc[1]-.012)-.018),hc-.25,hc+.25,.0105,220,'gild',BRONZE,1,.4),'head')
    horn(c,[hc+[.12,.05,0],hc+[.30,.04,.02],hc+[.36,.22,.06],hc+[.30,.36,.10]],.042,'#b8a88a');c.save(out)
def monk(out='out/monk.glb'):
    c=Char('Monk',MALE,'skin_young_caucasian_male.jpg');J=c.J;H=c.head;R_='#7a2f12';O='#b5701f'
    c.flesh(lambda V:V[:,1]>1.18,3600,'#d9b08e');c.eyes(iris='#2e1d10');
    # one-shoulder robe
    d=c.d1;cut=lambda p:(p[:,1]-1.93)+(p[:,0]+.25)*-.95+.0;c.wrap('hips','neck',-.2,1.0,lambda p:.034+.008*np.sin((p[:,1]-p[:,0]*.9)*46),TR+['upperarm.l'],900,'cloth',R_,0,.9,extra=lambda p:(p[:,1]-1.70)-1.05*p[:,0],m=.4)
    strap(c,(-.72,.69,0),(0,1.72,0),.05,.046,O,260,layer='cloth',rough=.9)
    trousers(c,'#26221f',.045,t1=.45);c.wrap('lowerleg.l','foot.l',.35,.98,.022,LEG('.l'),260,'wrap','#9a8a70',0,.9,mir=True);c.flesh(lambda V:V[:,1]<.16,900,'#d9b08e')
    c.make_skirt(R_,top=1.27,bot=.34,r0=(.215,.185),r1=(.34,.36),cols=13,rows=10,folds=9,arc_=(-.13,.13),torn=.08,seed=31,amp=.026);c.make_skirt(R_,top=1.27,bot=.34,r0=(.215,.185),r1=(.34,.36),cols=15,rows=10,folds=9,arc_=(.35,.65),torn=.1,seed=32,amp=.026)
    c.wrap([0,.27,0],[0,2.27,0],.47,.53,lambda p:.055+.008*np.sin(p[:,1]*150),['hips','spine','chest','upperleg.l','upperleg.r'],420,'cloth',O,0,.9,m=.36);c.add(part(SU(.02,ell([.09,1.27,.235],[.04,.05,.03]),box([.10,1.10,.23],[.025,.15,.008],r=.006),box([.055,1.12,.235],[.02,.12,.008],r=.006)),[0,.9,.18],[.18,1.36,.3],.0105,200,'cloth',O,0,.9),'hips')
    c.wrap('lowerarm.l','hand.l',.15,1.0,.013,ARM('.l'),260,'wrap','#a8987c',0,.9,mir=True);gauntlet(c,'.l','#a8987c',.008,'wrap',0,.9,340)
    pts=[]
    for a in np.linspace(0,2*np.pi,30,endpoint=False):
        x=.165*np.sin(a);y=1.86+.17*np.cos(a)-.05;zz=np.linspace(-.35,.5,160);dd=c.d1(np.stack([np.full(160,x),np.full(160,y),zz],1));k=np.where(np.abs(dd-.038)<.02)[0]
        if len(k): pts.append([x,y,zz[k[-1]] if y<1.97 else zz[k[-1]]*.6])
    beads(c,pts,.026,'#2c1a10','wood',0,.35,'chest',tr=36);c.save(out)
if __name__=='__main__':
    Char.REF=Human(MALE).J['hips'][1]
    for n in sys.argv[1:]: t=time.time();globals()[n]();print(round(time.time()-t),'s')
