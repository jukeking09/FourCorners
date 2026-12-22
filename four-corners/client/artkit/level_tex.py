"""Dungeon walls and floors: masonry laid out stone by stone, every stone cut from photo-scanned rock (ambientCG, CC0). colour + (normal xy, height)."""
import numpy as np, cv2
from scipy.ndimage import distance_transform_edt as edt
D='/home/claude/newassets/dl/market-assets/files/materials/'
def L(p,g=False): im=cv2.imread(D+p).astype(np.float32)/255;return im.mean(-1) if g else im[:,:,::-1]
RC,RH,RA=L('rock/Rock020_1K_Color.jpg'),L('rock/Rock020_1K_Displacement.jpg',1),L('rock/Rock020_1K_AmbientOcclusion.jpg',1)
WC,WH_=L("wood-floor-43/WoodFloor043_1K_Color.jpg"),L("wood-floor-43/WoodFloor043_1K_Displacement.jpg",1)
def blur(a,s): p=int(s*3)+1;b=cv2.copyMakeBorder(a.astype(np.float32),p,p,p,p,cv2.BORDER_WRAP);return cv2.GaussianBlur(b,(0,0),s)[p:-p,p:-p]
def fbm(S,f,oct,seed):
    o=np.zeros((S,S),np.float32);a=1;t=0
    for k in range(oct):
        n=f*2**k;g=np.random.default_rng(seed+k).random((n,n)).astype(np.float32);g=np.pad(g,2,'wrap');st=S/n;b=cv2.resize(g,None,fx=st,fy=st,interpolation=cv2.INTER_CUBIC);p=int(round(2*st));o+=a*b[p:p+S,p:p+S];t+=a;a*=.5
    return o/t
def lay(W,H,rows,widths,seed,gap,jit,rnd_,hvar=.35,wrapy=False,off0=1,tone=.13):
    """rows: list of heights; returns colour, height"""
    r=np.random.default_rng(seed);idm=np.zeros((H,W),np.int32);y=0;k=1;info={}
    X,Y=np.meshgrid(np.arange(W),np.arange(H));wx=(fbm(W,8,4,seed+5)[:H]-.5)*jit*2;wy=(fbm(W,8,4,seed+9)[:H]-.5)*jit*2
    for ri,h in enumerate(rows):
        x=int(r.uniform(-.5,0)*widths[1]*off0);xs=[x]
        while x<W+xs[0]-widths[0]*.6: x+=int(r.uniform(*widths));xs.append(x)
        xs[-1]=W+xs[0]
        for a,b in zip(xs,xs[1:]): info[k]=(a,y,b-a,h);m=(((X+wx-a)%W)<(b-a))&(Y+wy>=y)&(Y+wy<y+h) if not wrapy else (((X+wx-a)%W)<(b-a))&(((Y+wy-y)%H)<h);idm[m]=k;k+=1
        y+=h
    # borders between stones
    e=np.zeros((H,W),bool)
    for ax in(0,1):
        d=np.roll(idm,1,ax)!=idm
        if ax==0 and not wrapy: d[0]=True;d[-1]=True
        e|=d
    pad=40;e2=np.pad(e,pad,'wrap') if wrapy else np.pad(np.pad(e,((0,0),(pad,pad)),'wrap'),((pad,pad),(0,0)),'edge');dist=edt(~e2)[pad:-pad,pad:-pad]
    face=np.clip((dist-gap)/rnd_,0,1);face=1-(1-face)**2
    C=np.zeros((H,W,3),np.float32);HH=np.zeros((H,W),np.float32);AO=np.ones((H,W),np.float32)
    for i,(a,b,w,h) in info.items():
        m=idm==i
        if not m.any(): continue
        ox,oy=r.integers(0,1024,2);f=r.random()<.5;u,v=(X[m]+ox)%1024,(Y[m]+oy)%1024
        if f: u,v=v,u
        if r.random()<.5: u=1023-u
        c=RC[v,u];t=1+r.normal(0,tone);C[m]=c*np.clip(t,.55,1.5)*(1+r.normal(0,.014,3));tilt=(X[m]-a-w/2)/w*r.normal(0,.10)+(Y[m]-b-h/2)/h*r.normal(0,.10);HH[m]=RH[v,u]*.42+r.uniform(0,1)*hvar*.4+tilt;AO[m]=RA[v,u]
    crack=np.zeros((H,W),np.float32)
    for i in list(info)[::3]:
        a,b,w,h=info[i]
        if r.random()<.5: continue
        p=np.array([a+w*r.uniform(.2,.8),b+h*r.uniform(0,.2)]);d=r.normal(1.5,.5)
        for s in range(int(r.integers(5,14))):
            d+=r.normal(0,.5);q=p+np.array([np.cos(d),np.sin(d)])*r.uniform(6,14)
            for sx in(-W,0,W): cv2.line(crack,(int(p[0]+sx),int(p[1])),(int(q[0]+sx),int(q[1])),1.,int(r.integers(1,3)),cv2.LINE_AA)
            p=q
    crack=np.minimum(cv2.GaussianBlur(crack,(0,0),.8),1)
    n=fbm(max(W,H),32,3,seed+20)[:H,:W];mort=np.stack([.16+.10*n]*3,-1)*[1.,.95,.88];hh=face*(.62+HH*.38)-crack*.25*face+(1-face)*(.10*n)
    cc=C*face[...,None]+mort*(1-face[...,None]);cc*=(1-.6*crack[...,None]*face[...,None])
    s=max(W,H)/1024;cav=np.clip(1-(cv2.GaussianBlur(hh,(0,0),7*s)-hh)*2.6,.25,1.25);cc*=(cav*(.55+.45*AO))[...,None];return cc,hh,face,idm
def nrm(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k;l=np.sqrt(1+dx*dx+dy*dy);return -dx/l,dy/l
def save(name,c,h,k,grey=.0,mean=None,q=(74,76)):
    if mean: c=c*(mean/c.mean())
    l=c.mean(-1,keepdims=True);c=l+(c-l)*(1-grey);nx,ny=nrm(h,k);h=(h-h.min())/(h.max()-h.min());im=np.stack([h,ny*.5+.5,nx*.5+.5],-1)
    from PIL import Image
    Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8)).save(f'out/{name}_c.webp',quality=q[0],method=6);Image.fromarray((np.clip(im[:,:,::-1],0,1)*255).astype(np.uint8)).save(f'out/{name}_n.webp',quality=q[1],method=6)
def wall(style):
    W=1024;H=768;r=np.random.default_rng(5)
    if style=='brick': c,h,f,_=lay(W,H,[64]*12,(110,190),3,2.6,5,11,.45)
    elif style=='block': c,h,f,_=lay(W,H,[128,150,122,140,120,108],(230,400),7,3.5,6,20,.5)
    else: c,h,f,_=lay(W,H,[86,122,96,130,108,94,132],(110,260),11,5,26,30,.8)
    y=np.linspace(0,1,H)[:,None];n=fbm(1024,6,5,40)[:H];
    drip=fbm(1024,48,2,50)[:1];streak=np.clip((np.repeat(drip,H,0)-.52)*5,0,1)*np.clip(1-y*1.6+n*.4,0,1);damp=np.clip((y-.72+.25*(n-.5))*3.2,0,1);c=c*(1-.42*streak[...,None]*[.9,1,1.05])*(1-.55*damp[...,None]*[1.05,.95,1.]);
    moss=np.clip((n-.60)*6,0,1)*np.clip((y-.45)*2,0,1)*np.clip(1.3-h*1.2,0,1);c=c*(1-moss[...,None]*.75)+moss[...,None]*.75*np.array([.10,.13,.05])
    c2,h2,_,_=lay(W,256,[256],(250,340),21,4,5,18,.4);C=np.concatenate([c,c2*1.05]);HH=np.concatenate([h,h2]);nx,ny=None,None;save('wall_'+style,C,HH,5.5,.25,.36)
def floor(pat):
    S=1024
    if pat=='slab': c,h,_,_=lay(S,S,[256]*4,(210,330),31,3.5,9,16,.35,True)
    elif pat=='large': c,h,_,_=lay(S,S,[512]*2,(470,560),32,3.5,5,16,.25,True)
    elif pat=='cracked': c,h,_,_=lay(S,S,[150,190,168,176,172,168],(130,260),33,6,34,24,.6,True)
    elif pat=='plank':
        t2=lambda a:np.concatenate([a,a]) if a.shape[0]<S else a;c=t2(WC).copy();h=t2(WH_).copy();c=c*(.75+.5*fbm(S,8,4,3)[...,None]);h=h*.8+.1*fbm(S,64,2,9)
    else:
        c,h,_,idm=lay(S,S,[512]*2,(512,513),34,2.5,0,9,.05,True,off0=0,tone=.04);g=fbm(S,6,6,60);ve=np.clip(1-np.abs(g-.5)*26,0,1);l=c.mean(-1,keepdims=True);c=(.36+.12*(fbm(S,5,5,61)[...,None]-.5))*np.ones(3)*(.8+.4*l/l.mean()*.5);c=c+ve[...,None]*.16;edge=h<.35;c[edge]*=.35;h=h*.5
    dirt=fbm(S,5,5,71)[...,None];c=c*(.72+.55*dirt);save('floor_'+pat,c,h,5.0,.45,.40)
if __name__=='__main__':
    for s in('brick','block','rough'): wall(s)
    for p in('slab','large','cracked','plank','checker'): floor(p)
    ims=[]
    for n in('wall_brick','wall_block','wall_rough','floor_slab','floor_large','floor_cracked','floor_plank','floor_checker'):
        c=cv2.imread(f'out/{n}_c.webp').astype(np.float32)/255;m=cv2.imread(f'out/{n}_n.webp').astype(np.float32)/255;nx=m[:,:,2]*2-1;ny=m[:,:,1]*2-1  # b,g,r
        nz=np.sqrt(np.clip(1-nx**2-ny**2,0,1));l=np.clip(nx*-.45+ny*.55+nz*.7,0,1.2);ims.append(cv2.resize(np.clip(c*l[...,None]*1.7,0,1),(480,480),interpolation=cv2.INTER_AREA))
    cv2.imwrite('/tmp/lv.jpg',(np.vstack([np.hstack(ims[:4]),np.hstack(ims[4:])])*255).astype(np.uint8))
