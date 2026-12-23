import sys;sys.path.insert(0,sys.argv[1]+'/py')
import numpy as np, trimesh, cv2
from scipy.spatial import cKDTree
SZ=2048; lo=np.load('low.npz'); v=lo['v'];mp=lo['mp'];ix=lo['ix'];uv=lo['uv']; at=np.load('attr.npz'); lb=np.load('lab.npz'); names=list(lb['names']); L=lb['L']; z=np.load('mid.npz'); C=z['V'][z['F']].mean(1)
id={n:i for i,n in enumerate(names)}; x,y,w=C.T
def mv(a,b,m): L[(L==id[a])&m]=id[b]
mv('ribbon','hair',(abs(x)<27)&(y>66)); mv('ribbon','veil',(abs(x)<28)&(w<4)&(y>44)); mv('foot','dress',y>2.4); mv('hair','ribbon',(w>3)&(y<58)&(abs(x)>22.5)); mv('hair','ribbon',(w>7.3)&(y<53)); mv('tassel','veil',(w<-15.2)&(y<27.5)); mv('tassel','veil',(w<-14.6)&(y>27.5))
mv('hair','ribbon',(w>5)&(y<np.interp(abs(x),[12,13.5,17.1,21.7,30],[46,46.8,48.6,51.4,59])+2.2)&(abs(x)>12)); mv('belt','hand',(x>-1)&(x<12)&(y>31)&(y<39)&(w>10.6))
top=np.interp(abs(x),[12,14.5,17.5,20.5,23.5,30],[47.5,50,51.5,53.2,56,60]); mv('hair','ribbon',(w>3.4)&(abs(x)>12.5)&(y<top)); mv('veil','ribbon',(w>5)&(abs(x)>10)&(abs(x)<22)&(y>40)&(y<top)); mv('veil','ribbon',(w>9)&(abs(x)>=22)&(y<64)&(y>45))
np.save('L.npy',L)
# 텍셀마다 모델 위의 자리
P=v[mp][ix]; U=uv[ix]*SZ; pos=np.zeros((SZ,SZ,3),np.float32); hit=np.zeros((SZ,SZ),bool)
for p,u in zip(P,U):
    a,b=np.floor(u.min(0)-1).astype(int).clip(0),np.ceil(u.max(0)+1).astype(int).clip(0,SZ-1)
    X,Y=np.meshgrid(np.arange(a[0],b[0]+1)+.5,np.arange(a[1],b[1]+1)+.5); e=u[1]-u[0];g=u[2]-u[0];d=e[0]*g[1]-e[1]*g[0]
    if abs(d)<1e-9: continue
    s=((X-u[0,0])*g[1]-(Y-u[0,1])*g[0])/d; t=((Y-u[0,1])*e[0]-(X-u[0,0])*e[1])/d; k=(s>-.02)&(t>-.02)&(s+t<1.02); 
    q=p[0]+s[...,None]*(p[1]-p[0])+t[...,None]*(p[2]-p[0]); S=np.s_[a[1]:b[1]+1,a[0]:b[0]+1]; pos[S][k]=q[k]; hit[S]|=k
Q=pos[hit]; print('texels',len(Q))
l=L[cKDTree(C).query(Q,workers=-1)[1]]; di,ne=cKDTree(at['V']).query(Q,k=3,workers=-1); ww=1/(di+.02); ww/=ww.sum(1)[:,None]; gt=lambda a:(a[ne]*ww).sum(1)
ao=gt(at['ao']);c0=gt(at['c0']);c1=gt(at['c1']); N=(at['N'][ne]*ww[...,None]).sum(1); X,Y,Z=Q.T
h=lambda s:np.array([int(s[i:i+2],16)/255 for i in(0,2,4)]); st=lambda a,b,t:np.clip((t-a)/(b-a),0,1)**2*(3-2*np.clip((t-a)/(b-a),0,1)); mix=lambda a,b,t:a+(b-a)*np.asarray(t)[:,None]
B={'veil':'fbf5ea','hair':'fefdfb','face':'f6f0ee','lash':'fffaf0','frame':'b4904f','plate':'ecd6b2','gem':'fffdf6','collar':'e6cb8c','dress':'fdfbf8','belt':'dfc586','hand':'e3dcde','band':'a88a4e','tip':'8f7643','ribbon':'d6cab6','tassel':'d0ad74','foot':'f1ebe2'}
c=np.stack([h(B[n]) for n in names])[l]; is_=lambda n:l==id[n]
r=np.hypot(X,Z+4)+1e-6; out=(N[:,0]*X+N[:,2]*(Z+4))/r
def put(m,t,col): c[m]=mix(c[m],h(col),(t if np.ndim(t) else np.full(len(c),t))[m])
V=is_('veil'); put(V,1-st(-.25,.1,out+N[:,1]*.4),'d2c4ab')  # 베일 안쪽은 짙은 베이지
f=V&(out+N[:,1]*.4>-.1)
put(f,st(103,111,Y)*.55,'dccfb8'); 
put(f,st(60,15,Y)*.28,'e6d8c0'); put(f&(X*0+Z>4)&(Y<48),.45,'dfcfb4')  # 앞쪽 접힌 자락
D_=is_('dress'); put(D_,(1-st(0,13,Y))*.45,'dcd5dc'); put(D_&(out<-.2),.5,'d8d2d8')
H=is_('hair'); put(H,(1-st(48,80,Y))*.12,'e8dfd8')
F_=is_('face'); put(F_,st(60,76,Y)*.4,'e2d8d8'); bl=np.exp(-(((abs(X)-10.5)/3.6)**2+((Y-56)/2.0)**2)); put(F_,bl*.35,'ecc9bd')
mo=(((X-0)/1.35)**2+((Y-52.25)/.62)**2); put(F_&(Z>0),1-st(.7,1.3,mo),'8f7d84')
la=is_('lash'); put(la,(1-st(58.6,61.2,Y))*.55,'d9c7a6')
P_=is_('plate'); put(P_,st(-1,1,N[:,0]*np.sign(X)*1.6)*.35,'fff3da'); put(P_,st(.1,-.6,N[:,1])*.45,'c9a56c') if 0 else None
G_=is_('gem'); put(G_,st(-.1,.5,-N[:,1])*.45,'e9d9bd'); put(G_,st(.15,.5,abs(N[:,0]))*.15,'f3e6cf')
T_=is_('tip'); put(T_,np.where(((Y-17)%5.2)<1.5,.75,0),'c2a466'); put(is_('band'),st(-.03,.0,-c0)*.0+.25,'cdb072')
R_=is_('ribbon'); put(R_,(1-st(44,62,Y))*(Z>0)*(abs(X)<42)*.65,'a3896f'); put(R_&(Z<-5),.35,'b8a684'); put(R_,st(.0,.03,-c0)*.3,'ece3d3')
ta=is_('tassel'); put(ta,np.clip(-N[:,1],0,1)*.7,'8a6a3c'); put(ta,st(.004,.03,-c0)*.6,'f0d9a6')
be=is_('belt'); put(be,st(.0,.03,-c0)*.4,'f4e4b6')
# 선: 움푹한 금은 짙게, 천 끝은 금빛으로
line={'veil':'b49a72','hair':'c9c0ba','face':'b8a9ab','lash':'a8936c','frame':'5f4722','plate':'8a6a38','gem':'a98c5a','collar':'9b7c42','dress':'c2ab90','belt':'97773c','hand':'9c8f95','band':'5d4a26','tip':'5a4722','ribbon':'8c7a60','tassel':'7a5c30','foot':'b8aa98'}
K=np.stack([h(line[n]) for n in names])[l]; val=st(.02,.055,c0)*.85+st(.10,.32,c1)*.25; c=mix(c,K,np.clip(val,0,.9))
rim=st(.022,.05,-c0); 
for n,a in(('veil',.75),('dress',.7),('frame',.5),('plate',.45),('collar',.4)): m=is_(n); t='fbe9bd' if n in('frame','plate','collar') else 'c9a970'; c[m]=mix(c[m],h(t),(rim*a)[m])
s=.70+.30*st(.0,.5,ao); s=np.where(is_('face')|is_('lash'),np.maximum(s,.95),s); tint=np.stack([s**.8,s,s**1.12],1); c=c*tint
im=np.zeros((SZ,SZ,3),np.float32); im[hit]=np.clip(c**.97,0,1); ho=hit.astype(np.uint8)
kern=np.ones((3,3),np.float32)
for _ in range(10): # 가장자리를 넓혀 이음새를 막아요
    a=cv2.filter2D(im*ho[...,None],-1,kern,borderType=cv2.BORDER_CONSTANT); b=cv2.filter2D(ho.astype(np.float32),-1,kern,borderType=cv2.BORDER_CONSTANT); m=(ho==0)&(b>0); im[m]=a[m]/b[m][:,None]; ho[m]=1
im[ho==0]=h('efe6d8'); o=cv2.resize(im,(1024,1024),interpolation=cv2.INTER_AREA); cv2.imwrite('tex.jpg',(o[...,::-1]*255).round().astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,90]); cv2.imwrite('tex.png',(o[...,::-1]*255).round().astype(np.uint8))
from PIL import Image
ln=trimesh.Trimesh(v,lo['f'],process=False).vertex_normals; _,nn=cKDTree(at['V']).query(v,k=12,workers=-1); hn=at['N'][nn]; k=(hn*ln[:,None]).sum(2)>.3; hn=(hn*k[...,None]).sum(1)+ln*.3; q=np.nan_to_num(np.linalg.norm(hn,axis=1)); bad=~(q>1e-6); print('빈 노멀',bad.sum()); hn[bad]=np.nan_to_num(at['N'][nn[bad,0]]); hn[bad&(np.linalg.norm(hn,axis=1)<1e-6)]=[0,1,0]; hn/=np.linalg.norm(hn,axis=1)[:,None]; vl=L[cKDTree(C).query(v)[1]]; fm=(vl==id['face'])&(v[:,2]>4); fn_=(v-[0,63,2])*[1,1.25,1]; fn_/=np.linalg.norm(fn_,axis=1)[:,None]; hn[fm]=hn[fm]*.15+fn_[fm]*.85; hn/=np.linalg.norm(hn,axis=1)[:,None]; assert np.isfinite(hn).all(); np.save('vn.npy',hn); m=trimesh.Trimesh(v[mp],ix,process=False,vertex_normals=hn[mp]); m.visual=trimesh.visual.TextureVisuals(uv=np.c_[uv[:,0],1-uv[:,1]],material=trimesh.visual.material.PBRMaterial(baseColorTexture=Image.open('tex.png'),roughnessFactor=.8,metallicFactor=0)); m.export('tex.glb')
