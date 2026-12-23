import sys;sys.path.insert(0,sys.argv[1]+'/py')
import numpy as np, cv2
OUT='/home/user/schoolchat/public/pop/'
def load(n): z=np.load('fr_%s.npz'%n); return cv2.imread('fr_%s.png'%n),z['UV'],z['T'],z['Z']
SS=4
def layer(sh): return np.zeros((sh[0]*SS,sh[1]*SS),np.uint8)
def down(m,b=0): 
    m=cv2.resize(m,None,fx=1/SS,fy=1/SS,interpolation=cv2.INTER_AREA).astype(np.float32)/255
    return cv2.GaussianBlur(m,(0,0),b) if b else m
def poly(sh,p,b=0): m=layer(sh); cv2.fillPoly(m,[(np.array(p)*SS).round().astype(np.int32)],255,cv2.LINE_AA); return down(m,b)
def bez(p,n=40): 
    p=[np.array(q,float) for q in p]; t=np.linspace(0,1,n)[:,None]
    return (1-t)**2*p[0]+2*t*(1-t)*p[1]+t*t*p[2] if len(p)==3 else (1-t)**3*p[0]+3*t*(1-t)**2*p[1]+3*t*t*(1-t)*p[2]+t**3*p[3]
def stroke(sh,c,w0,w1,wm): # 끝이 가는 선
    n=len(c);t=np.linspace(0,1,n);w=np.interp(t,[0,.5,1],[w0,wm,w1]);d=np.gradient(c,axis=0);d/=np.linalg.norm(d,axis=1)[:,None]+1e-9;nn=np.c_[-d[:,1],d[:,0]]
    return poly(sh,np.vstack([c+nn*w[:,None]/2,(c-nn*w[:,None]/2)[::-1]]))
def paint(I,m,c): m=m[...,None]; return I*(1-m)+np.array(c[::-1],np.float32)*m
def erase(I,p,Z,grow=0): # 살색으로 메워요
    m=(poly(I.shape,p)>.3).astype(np.uint8); return cv2.inpaint(I.clip(0,255).astype(np.uint8),m*255,9,cv2.INPAINT_TELEA).astype(np.float32),cv2.GaussianBlur(m.astype(np.float32),(0,0),1)
def back(I0,I,UV,T,Z,clipm,name):
    H=T.shape[0]; k=2; d=(I-I0.astype(np.float32))*clipm[...,None]; D=cv2.resize(d,None,fx=k,fy=k,interpolation=cv2.INTER_LINEAR); u=cv2.resize(UV,None,fx=k,fy=k,interpolation=cv2.INTER_NEAREST); z=cv2.resize(Z,None,fx=k,fy=k,interpolation=cv2.INTER_NEAREST)>-1e8
    ix=(u[...,0]*H).astype(int).clip(0,H-1);iy=(u[...,1]*H).astype(int).clip(0,H-1); S=np.zeros((H,H,3));W=np.zeros((H,H)); np.add.at(S,(iy[z],ix[z]),D[z]);np.add.at(W,(iy[z],ix[z]),1); R=T.astype(float)+S/np.maximum(W,1)[...,None]
    cv2.imwrite(OUT+name,R.clip(0,255).round().astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,82])
def tears(I,pools,streaks):
    for (cx,cy,rx,ry) in pools:
        a=np.linspace(0,np.pi,30); top=np.c_[cx+rx*np.cos(a),cy+ry*np.sin(a)]; wav=np.c_[np.linspace(cx-rx,cx+rx,30),cy-3+4*np.sin(np.linspace(0,9,30))]
        m=poly(I.shape,np.vstack([top,wav]),1); I=paint(I,m*.62,(214,240,255)); I=paint(I,stroke(I.shape,wav,1,1,4)*.95,(255,255,255))
        for q,r in((-.55,.2),(.45,.13)): I=paint(I,poly(I.shape,np.c_[cx+rx*q+rx*r*np.cos(a*2),cy+ry*.42+ry*r*1.4*np.sin(a*2)],.6),(255,255,255))
    for c,w in streaks: b=bez(c); I=paint(I,stroke(I.shape,b,w*.5,w*1.25,w)*.5,(196,230,252)); I=paint(I,stroke(I.shape,b+[-w*.22,0],1,1,w*.2)*.85,(255,255,255))
    return I
# 레제
I0,UV,T,Z=load('reze'); hair=((I0[...,0]>55)&(I0[...,2]<125)&(I0[...,0].astype(int)-I0[...,1]>35)).astype(np.uint8)
I=I0.astype(np.float32); clip=np.ones(I.shape[:2],np.float32)
brow=[(527,235),(560,195),(640,172),(732,172),(735,200),(650,258),(560,276),(527,270)]
for p in(brow,[(165,165),(238,178),(240,222),(215,222),(168,195)],[(300,650),(345,655),(440,705),(575,695),(575,728),(470,752),(380,735),(310,690)]): I,_=erase(I,p,Z)
b=bez([(536,150),(625,150),(742,232)]); I=paint(I,stroke(I.shape,b,20,3,36),(18,10,34)); I=paint(I,stroke(I.shape,b[2:-5]+[0,1],12,1,21),(74,36,128))
b=bez([(238,158),(190,170),(128,236)]); I=paint(I,stroke(I.shape,b,16,3,28),(18,10,34)); I=paint(I,stroke(I.shape,b[1:-6],9,1,15),(74,36,128))
m=np.vstack([bez([(372,742),(405,672),(452,668),(508,738)]),bez([(508,738),(478,722),(400,726),(372,742)])]); I=paint(I,poly(I.shape,m+np.array([0,0])),(92,24,40)); t=np.vstack([bez([(400,734),(440,712),(484,732)]),bez([(484,732),(440,724),(400,734)])]); I=paint(I,poly(I.shape,t),(232,120,130))
o=np.vstack([bez([(366,748),(400,666),(456,660),(514,744)])]); I=paint(I,stroke(I.shape,o,3,3,9),(48,14,24))
I=tears(I,[(205,520,105,42),(790,512,112,40)],[([(150,560),(146,640),(162,735)],15),([(838,556),(850,650),(832,770)],17)])
h=(hair&(np.arange(I.shape[1])[None]<960)).astype(np.float32); keep=np.ones_like(h)
# 앞머리 위에는 안 그려요: 앞머리는 얼굴보다 앞에 있어요
zf=cv2.GaussianBlur(Z.clip(-1,1).astype(np.float32),(0,0),1); fr=poly(I.shape,[(180,0),(545,0),(524,120),(527,250),(545,360),(645,600),(400,430),(290,300),(228,215)]); keep=1-cv2.GaussianBlur(fr,(0,0),1); fr2=poly(I.shape,[(545,0),(660,110),(770,190),(950,268),(975,480),(970,900),(1199,900),(1199,0)]); keep*=1-cv2.GaussianBlur(fr2,(0,0),1); keep*=1-poly(I.shape,[(0,0),(185,0),(20,300),(0,300)],1)
R=I0+(I-I0)*keep[...,None]; back(I0,I,UV,T,Z,keep,'reze_sad.jpg'); cv2.imwrite('p_reze.png',R.clip(0,255))
# 시부키: 우는 얼굴, 울면서 웃는 얼굴
I0,UV,T,Z=load('shibuki'); one=np.ones(I0.shape[:2],np.float32); base,_=erase(I0.astype(np.float32),[(522,608),(688,608),(690,650),(650,725),(570,725),(520,650)],Z)
P=[(330,540,105,34),(840,548,95,32)]; ST=[([(262,560),(292,630),(330,668)],10),([(905,565),(880,630),(850,680)],10)]
br=lambda I,k:[I:=paint(I,stroke(I.shape,bez(c),2,2,9)*.7,(120,82,150)) for c in k][-1]
out=[]
for nm,mouth in(('shibuki_sad',0),('shibuki_tear',1)):
    I=base.copy()
    if mouth: I=paint(I,stroke(I.shape,bez([(560,645),(604,690),(650,645)]),3,3,8),(130,56,76)); 
    else:
        m=np.vstack([bez([(566,690),(584,640),(626,638),(646,688)]),bez([(646,688),(620,676),(590,678),(566,690)])]); I=paint(I,poly(I.shape,m),(190,84,104)); I=paint(I,stroke(I.shape,bez([(562,694),(582,634),(628,632),(650,692)]),2,2,7),(120,46,66))
    I=br(I,[[(205,300),(290,250),(385,232)],[(735,232),(850,246),(945,300)]]); I=tears(I,P,ST); back(I0,I,UV,T,Z,one,nm+'.jpg'); out.append(I.clip(0,255))
cv2.imwrite('p_all.png',cv2.resize(np.hstack([R.clip(0,255)]+out),None,fx=.55,fy=.55,interpolation=cv2.INTER_AREA))
