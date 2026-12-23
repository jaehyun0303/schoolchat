import sys;sys.path.insert(0,sys.argv[1]+'/py')
import numpy as np, trimesh, json
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra
z=np.load('mid.npz'); m=trimesh.Trimesh(z['V'],z['F'],process=False); T=m.triangles; C=m.triangles_center; N=m.face_normals; n=len(T)
def cast(o,d): # 광선이 처음 닿는 면
    a,b,c=T[:,0],T[:,1],T[:,2]; e1=b-a;e2=c-a;h=np.cross(d,e2);k=(e1*h).sum(1);k=np.where(abs(k)<1e-12,1e-12,k);s=o-a;u=(s*h).sum(1)/k;q=np.cross(s,e1);v=(q@d)/k;t=(q*e2).sum(1)/k
    ok=(u>=0)&(v>=0)&(u+v<=1)&(t>0); return int(np.where(ok,t,1e9).argmin()) if ok.any() else -1
# 부위: F 앞, B 뒤, L 왼쪽(-x), R 오른쪽, T 위, U 아래에서 쏜 자리
S=json.load(open('seeds.json')); names=[];src=[];lab=[]
for nm,L in S.items():
    names.append(nm)
    for s in L:
        k,p,q=s[0],float(s[1]),float(s[2]); o,d={'F':((p,q,300),(0,0,-1)),'B':((p,q,-300),(0,0,1)),'L':((-300,q,p),(1,0,0)),'R':((300,q,p),(-1,0,0)),'T':((p,300,q),(0,-1,0)),'U':((p,-300,q),(0,1,0))}[k]
        i=cast(np.array(o,float),np.array(d,float)); 
        if i<0: print('빗나감',nm,s); continue
        src.append(i);lab.append(len(names)-1)
A=m.face_adjacency; an=m.face_adjacency_angles; cv=m.face_adjacency_convex; le=np.linalg.norm(C[A[:,0]]-C[A[:,1]],axis=1)
w=le*0.12+np.where(cv,np.maximum(an-.5,0)*.6,np.maximum(an-.06,0)*14)+1e-4
G=coo_matrix((np.r_[w,w],(np.r_[A[:,0],A[:,1]],np.r_[A[:,1],A[:,0]])),shape=(n,n)).tocsr()
d,_,so=dijkstra(G,indices=src,min_only=True,return_predecessors=True)
mp=dict(zip(src,lab)); L=np.array([mp.get(int(s),0) for s in so])
# 작은 얼룩은 이웃에 맞춰요
for _ in range(6):
    V=np.zeros((n,len(names)),np.float32); np.add.at(V,(A[:,0],L[A[:,1]]),1); np.add.at(V,(A[:,1],L[A[:,0]]),1); V[np.arange(n),L]+=1.1; L=V.argmax(1)
np.savez('lab.npz',L=L,names=names); print({k:int((L==i).sum()) for i,k in enumerate(names)})
rng=np.random.default_rng(8); import colorsys
P=np.array([[int(255*c) for c in colorsys.hsv_to_rgb((i*.381)%1,.55+.4*(i%2),.95-.3*(i%3==2))] for i in range(len(names))],np.uint8)
q=trimesh.Trimesh(T.reshape(-1,3),np.arange(n*3).reshape(-1,3),process=False); q.visual.vertex_colors=np.c_[np.repeat(P[L],3,0),np.full(n*3,255)]; q.export('lab.glb')
