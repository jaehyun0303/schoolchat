# 뼈대와 가중치를 붙여 게임용 GLB로 저장해요
import sys;sys.path.insert(0,sys.argv[1]+'/py')
import numpy as np, json, struct, trimesh
from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix, diags, identity
lo=np.load('low.npz'); v=lo['v'].astype(float);f=lo['f'];mp=lo['mp'];ix=lo['ix'];uv=lo['uv'].copy();vn=np.load('vn.npy'); z=np.load('mid.npz'); L=np.load('L.npy'); names=list(np.load('lab.npz')['names']); l=L[cKDTree(z['V'][z['F']].mean(1)).query(v)[1]]
BO=[('Hips',None,(0,28,-2)),('Spine','Hips',(0,34,-2)),('Chest','Spine',(0,43,-2)),('Head','Chest',(0,50,-1)),
('VeilB1','Head',(0,62,-20)),('VeilB2','VeilB1',(0,38,-26)),('VeilR','Head',(-22,60,-4)),('VeilR2','VeilR',(-28,38,-8)),('VeilL','Head',(22,60,-4)),('VeilL2','VeilL',(28,38,-8)),
('TasR','VeilR2',(-35.5,38,-11)),('TasL','VeilL2',(35.5,38,-11)),('HairR1','Head',(-18,50,1)),('HairR2','HairR1',(-20,33,-1)),('HairL1','Head',(18,50,1)),('HairL2','HairL1',(20,33,-1)),
('RightArm','Chest',(-9,43,0)),('RightForeArm','RightArm',(-12.5,35,5)),('RightHand','RightForeArm',(-10.5,39,10)),('SleeveR','RightForeArm',(-14,30,6)),
('LeftArm','Chest',(9,43,0)),('LeftForeArm','LeftArm',(13.5,36,8)),('LeftHand','LeftForeArm',(9,35.4,13)),('SleeveL','LeftForeArm',(15,30,6)),
('RibR1','RightHand',(-11,46,9)),('RibR2','RibR1',(-38,64,14)),('RibL1','LeftHand',(11,43,9)),('RibL2','RibL1',(38,64,14)),('RibB','Chest',(0,41,-34)),
('SkirtF','Hips',(0,27,5)),('SkirtB','Hips',(0,27,-6)),('FootR','Hips',(-5,4,2)),('FootL','Hips',(5,4,2))]
bi={b[0]:i for i,b in enumerate(BO)}; W=np.zeros((len(v),len(BO))); s_=lambda a,b,t:np.clip((t-a)/(b-a),0,1)
for i,((x,y,w),n) in enumerate(zip(v,[names[k] for k in l])):
    a=abs(x);S='R' if x<0 else 'L';A='Right' if x<0 else 'Left'; o={}
    def add(k,q): 
        if q>0:o[k]=o.get(k,0)+q
    if n in('face','lash','frame','plate','gem'): add('Head',1)
    elif n=='hair':
        t=s_(54,46,y); add('Head',1-t); q=s_(40,28,y)*t; add('Hair'+S+'1',t-q); add('Hair'+S+'2',q)
    elif n in('band','tip'): add('Hair'+S+'2',1)
    elif n=='veil':
        t=s_(72,46,y); add('Head',1-t); side=s_(13,24,a)*s_(-20,-8,w)
        if y<4.5 and w>-20: add('Hips',t)
        else:
            q=s_(48,26,y)*t; add('VeilB1',(t-q)*(1-side));add('VeilB2',q*(1-side));add('Veil'+S,(t-q)*side);add('Veil'+S+'2',q*side)
    elif n=='tassel': add('Tas'+S,1)
    elif n=='collar': add('Chest',1)
    elif n=='belt': add('Spine',s_(28,36,y)); add('Hips',1-s_(28,36,y))
    elif n=='hand': add(A+'Hand',1)
    elif n=='foot': add('Foot'+S,1)
    elif n=='ribbon':
        if w<-12: q=s_(48,24,a); add('RibB',q); add('Rib'+S+'2',1-q)
        else: q=s_(16,40,a); add('Rib'+S+'1',1-q); add('Rib'+S+'2',q)
    else:
        sl=s_(6.5,8.5,a-max(0,36-y)*.26) if w>-8 else 0
        q=s_(36,18,y); ar=s_(39,44,y); add('Sleeve'+S,sl*q); add(A+'Arm',sl*ar*(1-q)); add(A+'ForeArm',sl*(1-ar)*(1-q))
        b=1-sl; c=s_(36,43,y); h=s_(30,22,y); add('Chest',b*c); add('Spine',b*(1-c)*(1-h)); g=b*h; t=s_(26,6,y)*.9; add('Hips',g*(1-t)); add('SkirtF' if w>-1 else 'SkirtB',g*t)
    for k,q in o.items(): W[i,bi[k]]=q
E=np.r_[f[:,:2],f[:,1:],f[:,[2,0]]]; G=coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(v),)*2).tocsr(); G=((G+G.T)>0).astype(float); G=diags(1/np.asarray(G.sum(1)).ravel())@G
W0=W.copy(); hard=np.isin(l,[names.index(k) for k in('face','lash','frame','plate','gem')])
for _ in range(7): W=.5*W+.5*(G@W); W[hard]=W0[hard]
J=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,J,1); w4/=w4.sum(1)[:,None]
k=1/111.4; P=(v[mp]*k).astype('<f4'); Nn=vn[mp].astype('<f4'); U=uv.astype('<f4'); J4=J[mp].astype('u1'); W4=np.round(w4[mp]*255).astype(int); W4[:,0]+=255-W4.sum(1); W4=W4.astype('u1'); I=ix.astype('<u2').ravel()
N8=np.c_[np.round(Nn*127),np.zeros(len(Nn))].astype('i1'); U16=np.round(np.clip(U,0,1)*65535).astype('<u2'); lo3,hi3=P.min(0),P.max(0)
bn=b'';vw=[];ac=[]
def buf(b,t=None):
    global bn
    while len(bn)%4: bn+=b'\0'
    e={'buffer':0,'byteOffset':len(bn),'byteLength':len(b)}; 
    if t:e['target']=t
    vw.append(e); bn+=b; return len(vw)-1
def acc(a,ct,ty,t=34962,**k2): ac.append({'bufferView':buf(a.tobytes(),t),'componentType':ct,'count':len(a),'type':ty,**k2}); return len(ac)-1
IB=np.tile(np.eye(4),(len(BO),1,1)); pos={b[0]:np.array(b[2])*k for b in BO}
for i,b in enumerate(BO): IB[i,:3,3]=-pos[b[0]]
at={'POSITION':acc(P,5126,'VEC3',min=lo3.tolist(),max=hi3.tolist()),'NORMAL':None,'TEXCOORD_0':acc(U16,5123,'VEC2',normalized=True),'JOINTS_0':acc(J4,5121,'VEC4'),'WEIGHTS_0':acc(W4,5121,'VEC4',normalized=True)}
vw.append({'buffer':0,'byteOffset':len(bn)+(-len(bn)%4),'byteLength':N8.nbytes,'byteStride':4,'target':34962}); bn+=b'\0'*(-len(bn)%4)+N8.tobytes(); ac.append({'bufferView':len(vw)-1,'componentType':5120,'normalized':True,'count':len(N8),'type':'VEC3'}); at['NORMAL']=len(ac)-1
ii=acc(I,5123,'SCALAR',34963); ib=acc(np.transpose(IB,(0,2,1)).astype('<f4').reshape(-1,16),5126,'MAT4',None); im=buf(open('tex.jpg','rb').read())
nd=[{'name':b[0],'translation':(pos[b[0]]-(pos[b[1]] if b[1] else 0)).tolist()} for b in BO]
for i,b in enumerate(BO):
    if b[1]: nd[bi[b[1]]].setdefault('children',[]).append(i)
nd+=[{'name':'mystic','mesh':0,'skin':0},{'name':'root','children':[0,len(BO)]}]
js={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[len(nd)-1]}],'nodes':nd,'meshes':[{'primitives':[{'attributes':at,'indices':ii,'material':0}]}],'skins':[{'joints':list(range(len(BO))),'inverseBindMatrices':ib,'skeleton':0}],'materials':[{'name':'mystic','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.8}}],'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':[{'bufferView':im,'mimeType':'image/jpeg'}],'accessors':ac,'bufferViews':vw,'buffers':[{'byteLength':len(bn)+(-len(bn)%4)}]}

def clip(name,T,rot,mov,n=20):
    t=np.arange(n+1)/n*T; ph=t/T*2*np.pi; ti=acc(t.astype('<f4'),5126,'SCALAR',None,min=[0.0],max=[float(t[-1].astype('<f4'))]); ch=[];sm=[]
    def track(b,path,a): sm.append({'input':ti,'output':acc(a.astype('<f4'),5126,'VEC4' if path=='rotation' else 'VEC3',None),'interpolation':'LINEAR'}); ch.append({'sampler':len(sm)-1,'target':{'node':bi[b],'path':path}})
    for b,fn in rot.items():
        e=np.array([fn(p) for p in ph])/2; c,d=np.cos(e),np.sin(e); (cx,cy,cz),(sx,sy,sz)=c.T,d.T
        track(b,'rotation',np.stack([sx*cy*cz+cx*sy*sz,cx*sy*cz-sx*cy*sz,cx*cy*sz+sx*sy*cz,cx*cy*cz-sx*sy*sz],1))
    for b,fn in mov.items(): track(b,'translation',np.array([np.array(nd[bi[b]]['translation'])+fn(p) for p in ph]))
    js.setdefault('animations',[]).append({'name':name,'samplers':sm,'channels':ch})
S=np.sin
clip('idle',3.6,{'Spine':lambda t:(.015*S(t),0,.012*S(t)),'Chest':lambda t:(.02+.02*S(t-.3),0,0),'Head':lambda t:(.03+.025*S(t-.8),.03*S(t),.015*S(t-.5)),
 'VeilB1':lambda t:(.03+.03*S(t-1.2),0,.012*S(t)),'VeilB2':lambda t:(.03+.05*S(t-2),0,.02*S(t-.6)),'VeilR':lambda t:(0,0,-.015+.02*S(t-1.2)),'VeilL':lambda t:(0,0,.015-.02*S(t-1.2)),'VeilR2':lambda t:(.02*S(t-1.6),0,.03*S(t-2)),'VeilL2':lambda t:(.02*S(t-1.6),0,-.03*S(t-2)),
 'TasR':lambda t:(.07*S(t-2.2),0,.09*S(t-2.4)),'TasL':lambda t:(.07*S(t-2.2),0,-.09*S(t-2.4)),'HairR2':lambda t:(.03*S(t-1.7),0,.03*S(t-1.5)),'HairL2':lambda t:(.03*S(t-1.7),0,-.03*S(t-1.5)),
 'RightArm':lambda t:(.03*S(t-.4),0,-.02-.02*S(t)),'LeftArm':lambda t:(.03*S(t-.4),0,.02+.02*S(t)),'RightHand':lambda t:(.05*S(t-.9),0,.04*S(t-.6)),'LeftHand':lambda t:(.04*S(t-.7),.05*S(t-.9),0),'SleeveR':lambda t:(.04*S(t-1.3),0,-.03*S(t-1.4)),'SleeveL':lambda t:(.04*S(t-1.3),0,.03*S(t-1.4)),
 'RibR1':lambda t:(0,.02*S(t-1),.05*S(t-1.1)),'RibR2':lambda t:(.04*S(t-2.2),.05*S(t-2),.10*S(t-2)),'RibL1':lambda t:(0,-.02*S(t-1),-.05*S(t-1.1)),'RibL2':lambda t:(.04*S(t-2.2),-.05*S(t-2),-.10*S(t-2)),'SkirtB':lambda t:(.03+.02*S(t-1.5),0,0)},{'Hips':lambda t:(0,.008+.008*S(t),0)})
clip('run',.9,{'Hips':lambda t:(.10,.05*S(t),0),'Spine':lambda t:(.06,-.03*S(t),.02*S(t)),'Chest':lambda t:(.05,.05*S(t),0),'Head':lambda t:(-.12+.02*S(2*t),-.05*S(t),-.02*S(t)),
 'VeilB1':lambda t:(.16+.05*S(t-.8),0,.02*S(t)),'VeilB2':lambda t:(.22+.10*S(t-1.6),0,.03*S(t-.6)),'VeilR':lambda t:(.05,0,-.05+.03*S(t-.6)),'VeilL':lambda t:(.05,0,.05-.03*S(t-.6)),'VeilR2':lambda t:(.14+.07*S(t-1.4),0,-.04+.04*S(t-1.4)),'VeilL2':lambda t:(.14+.07*S(t-1.4),0,.04-.04*S(t-1.4)),
 'TasR':lambda t:(.30+.2*S(t-1.8),0,.12*S(t-1.6)),'TasL':lambda t:(.30+.2*S(t-1.5),0,-.12*S(t-1.6)),'HairR1':lambda t:(.08,0,0),'HairL1':lambda t:(.08,0,0),'HairR2':lambda t:(.16+.1*S(t-1.2),0,-.03),'HairL2':lambda t:(.16-.1*S(t-1.2),0,.03),
 'RightArm':lambda t:(.12+.08*S(t),0,-.05),'LeftArm':lambda t:(.12-.08*S(t),0,.05),'SleeveR':lambda t:(.22+.1*S(t-1),0,-.05),'SleeveL':lambda t:(.22-.1*S(t-1),0,.05),
 'RibR1':lambda t:(.05,-.05,.06*S(t-.8)),'RibR2':lambda t:(.12,.20+.06*S(t-1.6),.14*S(t-1.6)),'RibL1':lambda t:(.05,.05,-.06*S(t-.8)),'RibL2':lambda t:(.12,-.20-.06*S(t-1.6),-.14*S(t-1.6)),'RibB':lambda t:(.1+.05*S(t-1),0,0),
 'SkirtF':lambda t:(.10+.05*S(2*t),0,0),'SkirtB':lambda t:(.16+.06*S(2*t-1),0,0),'FootR':lambda t:(.35*S(t),0,0),'FootL':lambda t:(-.35*S(t),0,0)},
 {'Hips':lambda t:(0,.02+.015*S(2*t),0),'FootR':lambda t:(0,.02*max(0,S(t+1.5)),.05*S(t)),'FootL':lambda t:(0,.02*max(0,-S(t+1.5)),-.05*S(t))},16)
js['buffers'][0]['byteLength']=len(bn)+(-len(bn)%4)
j=json.dumps(js,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); bn+=b'\0'*(-len(bn)%4)
open('mystic.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(bn))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(bn),0x004E4942)+bn); print('glb',28+len(j)+len(bn),'정점',len(P),'면',len(ix))
