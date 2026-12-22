"""Shared detail materials: every layer is a seamless 512 tile -> albedo detail (grey, x2), roughness detail, cavity; and a normal map."""
import numpy as np, cv2
S=512;rng=np.random.default_rng(7);DL='/home/claude/newassets/dl/'
y,x=np.mgrid[0:S,0:S]/S
def fbm(f0=4,oct=5,seed=0,gain=.5,stretch=(1,1)):
    r=np.random.default_rng(seed);o=np.zeros((S,S));a=1;t=0
    for k in range(oct):
        fx=int(f0*2**k*stretch[0]);fy=int(f0*2**k*stretch[1]);fx=max(1,min(S,fx));fy=max(1,min(S,fy));g=r.random((fy,fx))
        X=x*fx;Y=y*fy;xi=X.astype(int);yi=Y.astype(int);u=X-xi;v=Y-yi;u=u*u*(3-2*u);v=v*v*(3-2*v)
        q=lambda i,j:g[j%fy,i%fx]
        o+=a*((q(xi,yi)*(1-u)+q(xi+1,yi)*u)*(1-v)+(q(xi,yi+1)*(1-u)+q(xi+1,yi+1)*u)*v);t+=a;a*=gain
    return o/t
def worley(n,seed=0,k=2):
    from scipy.spatial import cKDTree
    r=np.random.default_rng(seed);c=(np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+r.random((n*n,2))*.95)/n
    P=np.concatenate([c+[i,j] for i in(-1,0,1) for j in(-1,0,1)]);d,_=cKDTree(P).query(np.stack([x,y],-1).reshape(-1,2),k=k);return [d[:,i].reshape(S,S)*n for i in range(k)]
def blur(a,s): 
    p=int(s*3)+1;b=np.pad(a,p,'wrap').astype(np.float32);return cv2.GaussianBlur(b,(0,0),s)[p:-p,p:-p]
def nrm(a): return (a-a.min())/(a.max()-a.min()+1e-9)
def normal(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k;n=np.stack([-dx,dy,np.ones_like(h)],-1);return n/np.linalg.norm(n,axis=-1,keepdims=True)
def scratches(n,seed,l=(20,120),amp=1,horiz=.0):
    r=np.random.default_rng(seed);im=np.zeros((S*3,S*3),np.float32)
    for _ in range(n):
        p=r.random(2)*S+S;a=r.normal(0,.5) if r.random()<horiz else r.random()*np.pi;L=r.uniform(*l);q=p+L*np.array([np.cos(a),np.sin(a)])
        for i in(-1,0,1):
            for j in(-1,0,1): cv2.line(im,tuple(int(v) for v in p+[i*S,j*S]),tuple(int(v) for v in q+[i*S,j*S]),float(r.uniform(.3,1)*amp),1,cv2.LINE_AA)
    return im[S:2*S,S:2*S]
def photo(path,size=1.0,gray=True):
    im=cv2.imread(DL+path);h,w=im.shape[:2];c=int(min(h,w)*size);im=cv2.resize(im[:c,:c],(S,S),interpolation=cv2.INTER_AREA).astype(float)/255;return im.mean(-1) if gray else im[:,:,::-1]
def flat(a,s=60):  # remove the low frequencies of a photo so it tiles calmly
    return a-blur(a,s)+a.mean()
L={}
def add(name,alb,rough,h,k): L[name]=(np.clip(alb,0,1),np.clip(rough,0,1),normal(h,k))
# steel plate: hammered, scratched, darker patina in patches
ham=blur(worley(9,3)[0],5);sc=scratches(420,1)+scratches(60,2,(80,260),1.4);pat=fbm(3,6,11);grit=fbm(64,3,12)
add('plate',.44+.2*(pat-.5)+.22*blur(sc,.6)+.10*(grit-.5)-.25*np.clip(.42-pat,0,1)*2,.45+.5*(pat-.5)-.2*blur(sc,.6)+.2*(grit-.5),ham*.6+.05*grit-.10*blur(sc,.7)+.5*blur(pat,3),7)
# chainmail: rows of interlocked rings
def mail(n=16):
    h=np.zeros((S,S))
    for row in range(2):
        X=(x*n+(.5 if row else 0))%1-.5;Y=(y*n+(.5 if row else 0))%1-.5;r=np.hypot(X,Y*1.05);ring=np.clip(1-((r-.40)/.115)**2,0,1)**.5;til=.5+.55*(Y if row else -Y)+.35*(X if row else -X);h=np.maximum(h,ring*(.55+.6*til))
    return h
mh=mail();add('mail',.10+.62*mh+.10*(fbm(8,4,21)-.5),.62-.25*mh,mh,11)
# leather: pebbled grain with creases
w=worley(46,5);cr=.35*np.clip(1-np.abs(fbm(4,5,31)-.5)*30,0,1);gr=nrm(w[1]-w[0]);gb=blur(gr,1.0)
add('leather',.44+.16*(gb-.5)+.30*(fbm(4,5,33)-.5)-.18*cr+.12*blur(scratches(140,8),.8),.62-.2*gb+.25*cr,gb*.55-.8*blur(cr,1.2)+.5*fbm(5,4,34),5)
# wool / linen weave with soft wear
n=64;wa=np.abs(np.sin(np.pi*x*n))**.6;we=np.abs(np.sin(np.pi*y*n))**.6;ch=((np.floor(x*n)+np.floor(y*n))%2);wv=np.where(ch>0,wa*(.75+.25*we),we*(.75+.25*wa));fo=fbm(3,5,41)
add('cloth',.40+.16*(wv-.5)+.34*(fo-.5)+.10*(fbm(48,3,42)-.5),.9+0*wv,wv*.55+1.6*blur(fo,4),4)
# skin pores
w=worley(80,9);po=blur(np.clip(w[0],0,1),.8);ve=fbm(4,5,51)
add('skin',.5+.05*(po-.5)+.12*(ve-.5),.62-.12*(po-.5)+.2*(ve-.5),po*.5+.3*ve,1.1)
# old bone: pitted, stained cracks
cr=np.clip(1-np.abs(fbm(3,6,61,stretch=(1,3))-.5)*26,0,1);pit=np.clip(.32-worley(38,14)[0],0,1)*3
add('bone',.52+.30*(fbm(4,6,62)-.5)-.34*blur(cr,.8)-.22*pit,.7+.2*cr,-1.0*blur(cr,.9)-.6*blur(pit,1)+.5*fbm(10,5,63),6)
# fur: layered strands
fu=np.zeros((S,S))
for k in range(3): fu=np.maximum(fu,fbm(46+10*k,2,70+k,stretch=(1,.10))*(.8+.2*k))
fl=fbm(6,4,75,stretch=(1,.5));add('fur',.22+.62*nrm(fu)*(.6+.8*fl)-.1,.95+0*fu,fu*2+fl,6)
# wood planks and stone from photo scans (ambientCG, CC0)
wd=flat(photo('market-assets/files/materials/wood-floor-43/WoodFloor043_1K_Color.jpg',.5));wh=photo('market-assets/files/materials/wood-floor-43/WoodFloor043_1K_Displacement.jpg',.5)
def seam(a,b=40):   # make a cropped photo wrap
    m=np.clip(np.minimum(np.arange(S),np.arange(S)[::-1])/b,0,1);m=m*m*(3-2*m);a=a*m[None]+np.roll(a,S//2,1)*(1-m[None]);return a*m[:,None]+np.roll(a,S//2,0)*(1-m[:,None])
wd=seam(wd);wh=seam(wh);gw=fbm(40,3,81,stretch=(.06,1));add('wood',.46+1.5*(wd-wd.mean())+.22*(gw-.5),.8-.3*(wd-wd.mean()),wh*1.4+.5*gw,6)
st=flat(photo('market-assets/files/materials/rock/Rock020_1K_Color.jpg'));sh=photo('market-assets/files/materials/rock/Rock020_1K_Displacement.jpg');ao=photo('market-assets/files/materials/rock/Rock020_1K_AmbientOcclusion.jpg')
add('stone',(.50+1.3*(st-st.mean()))*(.55+.45*ao)+.02,.85-.2*(st-st.mean()),sh*2.2+.10*fbm(60,3,82),9)
# engraved gilding: scrollwork by domain-warped rosettes
def rose(X,Y,n):
    r=np.hypot(X,Y);t=np.arctan2(Y,X);return np.cos(t*n+9*r)*np.exp(-r*3.2)
g=np.zeros((S,S))
for ox,oy,s in((0,0,1),(.5,.5,-1)):
    X=(x*3+ox)%1-.5;Y=(y*3+oy)%1-.5;g+=s*rose(X*2.4,Y*2.4*s,5)
e=np.tanh(g*7);ed=np.clip(1-np.abs(g)*9,0,1)
add('gild',.5+.14*e-.34*ed+.14*(pat-.5)+.15*blur(sc,.7),.42-.12*e+.4*ed+.25*(pat-.5),blur(e*.5-.6*ed,1.0),6)
# rusted, pitted iron
rp=np.clip(fbm(4,6,91)-.44,0,1)*3.2;pit=np.clip(.36-worley(19,15)[0]*(1.25-.6*fbm(3,3,94)),0,1)*2*np.clip(rp*2,0,1)
add('rust',.42-.16*rp-.22*pit+.22*(fbm(30,4,92)-.5)+.14*blur(sc,.6)*(rp<.3),.5+.4*np.clip(rp,0,1)-.1*blur(sc,.6),ham*.5-.35*blur(rp,1.5)-.7*blur(pit,1)+.22*fbm(40,3,93)*np.clip(rp,0,1)-.08*blur(sc,.7),6)
# raw muscle: fibre strands and veins
fb=fbm(34,3,101,stretch=(1,.10));vn=np.clip(1-np.abs(fbm(3,6,102)-.5)*30,0,1)
add('flesh',.42+.30*(nrm(fb)-.5)+.07*vn+.2*(fbm(5,4,103)-.5),.42+.25*(nrm(fb)-.5),nrm(fb)*.9+.45*blur(vn,1.6),5)
# bandage wraps: overlapping slanted strips
u=(y*7+x*1.0)%1;ed=np.clip(1-u*14,0,1);add('wrap',.44+.16*(wv-.5)+.20*(u-.5)-.32*ed+.25*(fbm(5,5,111)-.5),.92+0*u,u*1.6+wv*.25,5)
add('flat',.5+0*x,.5+0*x,0*x,1)
# tarnished scales / lamellar rows
X=x*12;Y=y*12;row=np.floor(Y);X=X+(row%2)*.5;fx_=X%1-.5;fy_=Y%1;sc_=np.clip(1-(np.hypot(fx_*1.9,np.clip(fy_-.35,0,1)*1.45))**4,0,1);add('scale',.16+.42*sc_+.18*(1-fy_)*sc_+.15*(pat-.5),.6-.2*sc_,sc_*1.2+(1-fy_)*sc_*1.2,8)
NAMES=list(L);LI={n:i for i,n in enumerate(NAMES)}
if __name__=='__main__':
    A=np.zeros((S*len(NAMES),S,3));N=np.zeros_like(A)
    for i,n in enumerate(NAMES):
        a,r,nn=L[n];A[i*S:i*S+S]=np.stack([a,r,np.clip(.5+0*a,0,1)],-1);N[i*S:i*S+S]=nn*.5+.5
    from PIL import Image
    Image.fromarray((A*255).astype(np.uint8)).save('out/detail_a.webp',quality=80,method=6);Image.fromarray((N*255).astype(np.uint8)).save('out/detail_n.webp',quality=78,method=6)
    sh=[]
    for n in NAMES:
        a,r,nn=L[n];l=np.clip(nn@np.array([.5,.55,.67]),0,1);c=a*2*l*.6+np.clip(l,0,1)**24*(1-r)*.5;sh.append(np.clip(c*255,0,255).astype(np.uint8))
    while len(sh)%5: sh.append(np.zeros((S,S),np.uint8))
    cv2.imwrite('/tmp/mats.png',cv2.resize(np.vstack([np.hstack(sh[i:i+5]) for i in range(0,len(sh),5)]),None,fx=.55,fy=.55,interpolation=cv2.INTER_AREA));print(NAMES)
