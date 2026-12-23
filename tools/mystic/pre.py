# 원본에서 그늘(AO)과 주름(움푹/볼록)을 재서 저장해요
import sys;sys.path.insert(0,sys.argv[1]+'/py')
import numpy as np, fast_simplification as fs, trimesh
from scipy.sparse import coo_matrix, diags
z=np.load('full.npz'); V=z['V'].astype(np.float64); V=np.c_[V[:,0],V[:,2],-V[:,1]]; F=z['F']; n=len(V)
fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); N=np.zeros((n,3)); [np.add.at(N,F[:,i],fn) for i in range(3)]; N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
i=np.r_[F[:,0],F[:,1],F[:,2]];j=np.r_[F[:,1],F[:,2],F[:,0]]; A=coo_matrix((np.ones(len(i)),(i,j)),shape=(n,n)).tocsr(); A=diags(1/np.asarray(A.sum(1)).ravel())@A
S=V.copy(); cur=[]
for k in range(40):
    S=A@S
    if k in(7,39): cur.append(((S-V)*N).sum(1))
for _ in range(3): cur=[A@c for c in cur]
print('cur',[np.percentile(c,[1,5,50,95,99]).round(3) for c in cur])
K=150; g=(1+5**.5)/2; ao=np.zeros(n); wt=np.zeros(n); R=420
for k in range(K):
    y=1-2*(k+.5)/K; r=(1-y*y)**.5; a=2*np.pi*k/g; d=np.array([np.cos(a)*r,y,np.sin(a)*r]); 
    u=np.cross(d,[0,1,0] if abs(y)<.9 else [1,0,0]); u/=np.linalg.norm(u); w=np.cross(d,u); P=V+N*.35
    X=((P@u)*R/170+R/2).astype(int); Y=((P@w)*R/170+R/2-56*w[1]*R/170).astype(int); X=X.clip(0,R-1);Y=Y.clip(0,R-1); de=V@d; b=np.full(R*R,-1e9); np.maximum.at(b,Y*R+X,de)
    c=(N@d).clip(0); c*=(.75+.25*y); wt+=c; ao+=c*np.clip(1-(b[Y*R+X]-(P@d)-.9)/2.,0,1)
ao/=wt+1e-9
for _ in range(60): ao=A@ao
print('ao',np.percentile(ao,[1,10,50,90]).round(2)); np.savez('attr.npz',V=V.astype(np.float32),N=N.astype(np.float32),ao=ao.astype(np.float32),c0=cur[0].astype(np.float32),c1=cur[1].astype(np.float32))
