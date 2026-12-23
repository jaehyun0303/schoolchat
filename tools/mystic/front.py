# 앞에서 본 얼굴 그림을 뽑아요: front.py 폴더 이름 x0 x1 y0 y1
import sys;sys.path.insert(0,sys.argv[1]+'/py')
import numpy as np, json, struct, io, cv2
n=sys.argv[2]; x0,x1,y0,y1=map(float,sys.argv[3:7]); b=open('/home/user/schoolchat/public/pop/%s.glb'%n,'rb').read();k=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+k]);o=28+k
CT={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1',5120:'i1',5122:'<i2'};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def acc(i):
    a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];c=NC[a['type']];dt=np.dtype(CT[a['componentType']]);st=v.get('byteStride',dt.itemsize*c);off=o+v.get('byteOffset',0)+a.get('byteOffset',0)
    r=np.stack([np.frombuffer(b,dt,c,off+j*st) for j in range(a['count'])]) if st!=dt.itemsize*c else np.frombuffer(b,dt,a['count']*c,off).reshape(-1,c)
    r=r.astype(float); return r/np.iinfo(dt).max if a.get('normalized') else r
P=[];U=[];F=[];q=0
for m in g['meshes']:
    for p in m['primitives']:
        a=p['attributes'];P.append(acc(a['POSITION']));U.append(acc(a['TEXCOORD_0']));F.append(acc(p['indices']).astype(int).reshape(-1,3)+q);q+=len(P[-1])
P=np.vstack(P);U=np.vstack(U);F=np.vstack(F);print(n,'범위',P.min(0).round(3),P.max(0).round(3),[ (x.get('name'),x.get('scale'),x.get('rotation'),x.get('translation')) for x in g['nodes'] if 'mesh' in x])
im=g['images'][0];v=g['bufferViews'][im['bufferView']];T=cv2.imdecode(np.frombuffer(b[o+v.get('byteOffset',0):][:v['byteLength']],np.uint8),1);H=T.shape[0]
S=900;W=int(S*(x1-x0)/(y1-y0));Z=np.full((S,W),-1e9);UV=np.zeros((S,W,2),np.float32)
for f in F:
    p=P[f];u=np.c_[(p[:,0]-x0)/(x1-x0)*W,(y1-p[:,1])/(y1-y0)*S]
    lo=np.floor(u.min(0)).astype(int).clip(0);hi=np.ceil(u.max(0)).astype(int); hi=np.minimum(hi,[W-1,S-1])
    if (hi<lo).any(): continue
    X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1)+.5,np.arange(lo[1],hi[1]+1)+.5);e=u[1]-u[0];h=u[2]-u[0];d=e[0]*h[1]-e[1]*h[0]
    if abs(d)<1e-9: continue
    s=((X-u[0,0])*h[1]-(Y-u[0,1])*h[0])/d;t=((Y-u[0,1])*e[0]-(X-u[0,0])*e[1])/d;z=p[0,2]+s*(p[1,2]-p[0,2])+t*(p[2,2]-p[0,2]);sl=np.s_[lo[1]:hi[1]+1,lo[0]:hi[0]+1];ok=(s>=0)&(t>=0)&(s+t<=1)&(z>Z[sl]);Z[sl][ok]=z[ok];w=U[f];UV[sl][ok]=(w[0]+s[...,None]*(w[1]-w[0])+t[...,None]*(w[2]-w[0]))[ok]
C=cv2.remap(T,UV[...,0]*H-.5,UV[...,1]*H-.5,cv2.INTER_LINEAR);C[Z<-1e8]=100;cv2.imwrite('fr_%s.png'%n,C);np.savez('fr_%s.npz'%n,Z=Z,UV=UV,T=T,box=[x0,x1,y0,y1]);print(C.shape)
