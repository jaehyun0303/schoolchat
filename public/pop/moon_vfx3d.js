// 푸른 달의 호흡 11가지 (three.js 0.170, 외부 파일 없음). 전에 만든 모양과 타이밍 그대로, 게임에서 부를 수 있게만 바꿨다
// 사용: import { MOON, moonPreload } from './moon_vfx3d.js';
//   const fx = MOON.crescent(THREE, { scale: 0.5 }); scene.add(fx.object); fx.object.position.set(x, 0, z); fx.object.rotation.y = 방향;
//   매 프레임 if (!fx.update(t, dt)) fx.dispose();   (t = 시작한 뒤 흐른 초)
// 앞 = +Z, 원점 = 쓰는 자의 발밑. scale 1 = 키 5칸짜리 캐릭터 기준 (키 1.9칸 캐릭터면 0.38, 큰 보스면 0.5~0.7). 아래 거리에는 scale을 곱한다
// 옵션: scale, low(디벗용 가볍게), raw(게임에 블룸 + ACES 톤매핑이 있으면 true)
// 함께 주는 값: fx.life(초), fx.shake(t) 0~1.3 화면 흔들림, fx.dim(t) 0~0.5쯤 화면을 어둡게 할 정도, fx.hits [{t, power}] 터지는 순간
//
//   crescent     초승 가르기 — 가로로 크게 한 번 베기
//   halo_guard   달무리 막기 — 세 겹 검기로 공격 받아치기
//   twin_chain   쌍월 사슬 — 참격 두 개가 날아가 잘게 쪼개짐
//   moon_tide    달물결 회오리 — 발밑에서 솟아 넓어지는 소용돌이
//   full_flurry  만월 난도 — 앞 공간을 순식간에 난도질
//   shadow_rift  달그림자 지열 — 땅을 가르며 달리는 다섯 줄기
//   silver_tail  은빛 큰꼬리 — 화면을 채우는 휘어진 참격 한 번
//   moon_rain    달비 연참 — 뒤쪽 위에서 휘어 쏟아지는 연속 참격
//   triple_saw   세 달 톱바퀴 — 톱니 칼날 셋이 땅을 갈며 구름
//   eclipse      월식 소용돌이 — 어두워진 하늘 아래 모든 것을 삼킴
//   six_fall     여섯 달 낙하 — 거대한 참격 여섯 개가 하늘에서 떨어짐
const NAMES = ['crescent', 'halo_guard', 'twin_chain', 'moon_tide', 'full_flurry', 'shadow_rift', 'silver_tail', 'moon_rain', 'triple_saw', 'eclipse', 'six_fall'];
const TONE = `
vec3 tn_(vec3 c){c=max(c,0.)*.62;float m=max(c.r,max(c.g,c.b))+1e-4;vec3 a=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);float k=m*(2.51*m+.03)/(m*(2.43*m+.59)+.14);return pow(clamp(mix(a,c/m*k,.45),0.,1.),vec3(.66));}
void main(){main_();gl_FragColor.rgb=tn_(gl_FragColor.rgb);}`;
let LIB = null;
function lib(T) {
if (LIB) return LIB;
const PI=Math.PI;let LOW=false,RAW=false,XF={},MS=[],DS=[];const keep=m=>{MS.push(m);return m};
let sd=7;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};const rr=(a,b)=>a+(b-a)*rnd();
const N=256,nd=new Uint8Array(N*N*4);
for(let ch=0;ch<4;ch++){const acc=new Float32Array(N*N);let amp=1,tot=0;
 for(let o=0,f=[4,8,6,16][ch];o<4;o++,f*=2,amp*=.55){const g=Array.from({length:f*f},rnd);tot+=amp;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N*f,v=y/N*f,i=u|0,j=v|0;let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b);const i1=(i+1)%f,j1=(j+1)%f;
   acc[y*N+x]+=amp*((g[j*f+i]*(1-a)+g[j*f+i1]*a)*(1-b)+(g[j1*f+i]*(1-a)+g[j1*f+i1]*a)*b);}}
 let mn=9,mx=-9;for(const v of acc){mn=Math.min(mn,v);mx=Math.max(mx,v)}
 for(let i=0;i<N*N;i++)nd[i*4+ch]=255*(acc[i]-mn)/(mx-mn);}
const noise=new T.DataTexture(nd,N,N);noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true;
const PAL={moon:[[.02,.07,.42],[.12,.45,1.7],[1.5,2.0,2.5]],night:[[.05,.03,.34],[.28,.3,1.55],[1.4,1.65,2.5]],gold:[[.35,.12,.02],[1.8,.85,.2],[2.6,2.1,1.2]],ice:[[.01,.16,.3],[.1,.85,1.35],[1.6,2.3,2.4]]};
const PW='float P_(float a,float b){return pow(max(a,1e-5),b);}\n';
const V3=a=>new T.Vector3(...a);
const palU=p=>({c0:{value:V3(PAL[p][0])},c1:{value:V3(PAL[p][1])},c2:{value:V3(PAL[p][2])}});
const mat=(vs,fs,u,o={})=>keep(new T.ShaderMaterial({toneMapped:false,vertexShader:PW+vs,fragmentShader:PW+(RAW?fs:fs.replace('void main()','void main_()')+TONE),uniforms:{tN:{value:noise},...XF,age:{value:0},seed:{value:rnd()*10},...u},transparent:true,depthWrite:false,side:T.DoubleSide,
 blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,...o}));
const HEAD=`precision highp float;uniform sampler2D tN;uniform float age,seed;uniform vec3 c0,c1,c2;`;
const ARC=`uniform float Rad,Wid,Span,Bend,Pit,Thk;
 float tap(float u){return P_(max(sin(PI_*P_(u,.8)),0.),.75);}
 vec3 arc(float u,float v,float s){float a=(u-.5)*Span,th=Wid*tap(u),r=Rad-v*th;
  float y=s*Thk*th*sin(PI_*P_(v,.7))+Pit*(u-.5)+Bend*sin((u-.5)*5.)-v*v*th*.16;return vec3(sin(a)*r,y,-cos(a)*r);}`;
const PIS='#define PI_ 3.14159265\n';
// 검기 본체: 위아래 두 장이 렌즈처럼 부푼 칼날
const bladeV=PIS+ARC+`varying vec2 q;varying float sd,fr;void main(){q=uv;sd=position.z;vec3 p=arc(uv.x,uv.y,position.z);
 vec3 dx=arc(uv.x+.01,uv.y,position.z)-p,dy=arc(uv.x,uv.y+.02,position.z)-p;vec4 mv=modelViewMatrix*vec4(p,1.);
 vec3 n=normalize(normalMatrix*cross(dx,dy)+1e-5);fr=1.-abs(dot(n,normalize(mv.xyz)));gl_Position=projectionMatrix*mv;}`;
const bladeF=HEAD+`uniform float rev,fade,gain,Rad,Span,flip;varying vec2 q;varying float sd,fr;
 void main(){float u=mix(q.x,1.-q.x,flip),v=q.y,L=Rad*Span;
 float hd=rev*1.12,ap=smoothstep(hd,hd-.05,u);if(ap<=0.)discard;
 float n1=texture2D(tN,vec2(u*L*.022-age*.9,v*.95+seed+sd*.13)).a,n2=texture2D(tN,vec2(u*L*.03-age*.5,v*.4+seed*1.7)).r,n3=texture2D(tN,vec2(u*L*.012-age*1.6,v*2.1+n2*.12+seed)).g;
 float st=smoothstep(.42,.82,n1*.6+n3*.5),fine=P_(n3,3.);
 float edge=exp(-v*30.),body=P_(1.-v,1.35);
 float lag=max(hd-u,0.);float er=mix(-.35,1.25,fade)+lag*.12;float d=n2*.62+(1.-v)*.42+n1*.12;float al=smoothstep(er,er+.16,d),rim=smoothstep(er+.24,er+.06,d)*al*step(.01,fade);
 float wisp=smoothstep(1.,.45,v+(n1-.5)*.9);
 float head=exp(-(u-hd+.05)*(u-hd+.05)*256.)*step(rev,.999);
 vec3 c=c0*(body*1.6+.3)*wisp+c1*(st*body*.95+fine*.5*(1.-v))+c2*(edge*1.35+st*st*exp(-v*8.)*.5+P_(fine,1.5)*.8*body)+c1*rim*1.5+c2*rim*.35+c2*head*.7;
 c*=.72+fr*.75;float ends=smoothstep(0.,.05,q.x)*smoothstep(1.,.95,q.x);
 float a=ap*al*ends;gl_FragColor=vec4(c*a*gain,clamp(body*wisp*1.05+edge,0.,.86)*a*min(gain,1.));}`;
// 카메라를 바라보는 날 끝 빛줄기
const edgeV=PIS+ARC+`uniform float ew,uSc;varying vec2 q;void main(){q=vec2(uv.x,uv.y*2.-1.);vec4 a=modelViewMatrix*vec4(arc(uv.x,0.,0.),1.),b=modelViewMatrix*vec4(arc(uv.x+.006,0.,0.),1.);
 vec3 t=normalize(b.xyz-a.xyz),s=normalize(cross(t,normalize(a.xyz)));a.xyz+=s*q.y*ew*uSc*(.25+.75*tap(uv.x));gl_Position=projectionMatrix*a;}`;
const edgeF=HEAD+`uniform float rev,fade,gain,flip,Rad,Span;varying vec2 q;void main(){float u=mix(q.x,1.-q.x,flip),hd=rev*1.12;
 float ap=smoothstep(hd,hd-.04,u)*smoothstep(0.,.08,q.x)*smoothstep(1.,.92,q.x);float n=texture2D(tN,vec2(u*Rad*Span*.03-age*2.,seed)).g;
 float y=abs(q.y),c=exp(-y*y*90.),g=exp(-y*y*7.)*(1.-y);float k=ap*P_(1.-fade,1.6)*(.55+.75*n);
 gl_FragColor=vec4((c2*c*1.7+c1*g*.42)*k*gain,0.);}`;
const mkGrid=(nx,ny,sides)=>{const p=[],uv=[],ix=[];for(const s of sides){const o=uv.length/2;for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){p.push(i/nx,j/ny,s);uv.push(i/nx,j/ny)}
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=o+j*(nx+1)+i;ix.push(a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);return g};
const bladeG=mkGrid(72,8,[1,-1]),edgeG=mkGrid(72,1,[0]),quad=new T.PlaneGeometry(2,2);
// 입자
const MAXI=320,seeds=new Float32Array(MAXI*4).map(()=>rnd()),seedB=new Float32Array(MAXI*4).map(()=>rnd());
const sA=new T.InstancedBufferAttribute(seeds,4),sB=new T.InstancedBufferAttribute(seedB,4);
const IG={},inst=n=>{n=LOW?Math.ceil(n*.45):n;n=Math.min(n,MAXI);if(IG[n])return IG[n];const g=IG[n]=new T.InstancedBufferGeometry();g.index=quad.index;g.setAttribute('position',quad.attributes.position);g.setAttribute('s',sA);g.setAttribute('w',sB);g.instanceCount=Math.min(n,MAXI);return g};
const EMIT=PIS+`uniform float uSc;uniform mat3 uRt;attribute vec4 s,w;uniform float age,Rad,Span,Sweep,arcM,spd,grav,life,size,drag,up,spread;uniform vec3 bias;varying vec2 q;varying float k,rn;varying vec4 sv;
 float a_,lf;vec3 wp,wv;void sim(){sv=s;rn=w.x;float dl=mix(w.w*spread,s.x*Sweep,arcM);a_=age-dl;lf=life*(.35+.65*s.w);k=a_/lf;
 float an=(s.x-.5)*Span,z=s.y*2.-1.,ph=s.z*6.2832;vec3 sp=vec3(sqrt(1.-z*z)*cos(ph),z,sqrt(1.-z*z)*sin(ph));
 vec3 o=arcM*vec3(sin(an)*Rad,0.,-cos(an)*Rad);vec3 v=mix(sp*(.25+.75*w.y),vec3(sin(an),0.,-cos(an))*(.3+w.y)*.7+vec3(cos(an),0.,sin(an))*.55*w.z+sp*.35,arcM)*spd;
 v=mat3(modelMatrix)*v;v.y+=up*uSc*w.z;v+=uRt*bias*(.5+.5*w.y);float t=max(a_,0.),e=exp(-drag*t);wp=(modelMatrix*vec4(o,1.)).xyz+v*(1.-e)/drag;wp.y-=grav*uSc*t*t*.5;wv=v*e;wv.y-=grav*uSc*t;}`;
const sparkV=EMIT+`void main(){sim();if(k<0.||k>1.){gl_Position=vec4(9.);return;}if(wp.y<.05)wp.y=.05;
 vec4 c=viewMatrix*vec4(wp,1.);vec3 vv=mat3(viewMatrix)*wv;float l=length(vv.xy)+1e-4;vec2 d=vv.xy/l;float sz=uSc*size*(.4+w.x)*(1.-k*.7);
 q=position.xy;c.xy+=d*q.x*sz*(1.+l*.075/uSc)+vec2(-d.y,d.x)*q.y*sz*.5;gl_Position=projectionMatrix*c;}`;
const sparkF=HEAD+`varying vec2 q;varying float k,rn;varying vec4 sv;void main(){float x=abs(q.x),g=exp(-q.y*q.y*9.)*(1.-x*x)*(1.-abs(q.y));float c=exp(-q.y*q.y*45.)*(1.-x);
 float f=(1.-k)*(.6+.4*sin(age*40.+rn*60.));gl_FragColor=vec4((c1*g*.8+c2*c*1.7)*f,0.);}`;
const moonV=EMIT+`mat3 rot(vec3 a,float t){float c=cos(t),s_=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s_,o*a.x*a.z-a.y*s_,o*a.x*a.y-a.z*s_,o*a.y*a.y+c,o*a.y*a.z+a.x*s_,o*a.x*a.z+a.y*s_,o*a.y*a.z-a.x*s_,o*a.z*a.z+c);}
 void main(){sim();if(k<0.||k>1.){gl_Position=vec4(9.);return;}q=position.xy*1.25;float sz=uSc*size*(.5+w.x)*smoothstep(0.,.12,k);
 vec3 ax=normalize(s.xyz-.5+1e-3);vec4 c=viewMatrix*vec4(wp,1.);vec3 off=rot(ax,s.w*6.28+a_*(7.+w.y*9.))*vec3(q*sz,0.);c.xyz+=mix(off,vec3(q*sz,0.),.25);gl_Position=projectionMatrix*c;}`;
const moonF=HEAD+`varying vec2 q;varying float k,rn;varying vec4 sv;void main(){float a=length(q)-.8,b=.72-length(q-vec2(.4,.0)),d=max(a,b);
 float n=texture2D(tN,q*.25+rn).a;float body=smoothstep(.02,-.05,d),rim=exp(-abs(a)*16.)*smoothstep(.1,-.1,b),gl=exp(-max(d,0.)*9.);
 float er=smoothstep(k*1.5-.75,k*1.5-.5,n);float ed=smoothstep(1.25,.95,max(abs(q.x),abs(q.y)));
 gl_FragColor=vec4((c0*body*1.5+c1*body*(.5+n)+c2*rim*.9+c1*gl*.18*(1.-k))*er*ed,body*er*.6);}`;
const smokeV=EMIT+`void main(){sim();if(k<0.||k>1.){gl_Position=vec4(9.);return;}q=position.xy;float sz=uSc*size*(.6+.8*w.x)*(.35+1.1*sqrt(k));wp.y=max(wp.y,sz*.3);
 vec4 c=viewMatrix*vec4(wp,1.);float an=s.z*6.28+a_*(w.y-.5);c.xy+=mat2(cos(an),sin(an),-sin(an),cos(an))*q*sz;gl_Position=projectionMatrix*c;}`;
const smokeF=HEAD+`uniform float gain;varying vec2 q;varying float k,rn;varying vec4 sv;void main(){float r=length(q);if(r>1.)discard;float n=texture2D(tN,q*.28+vec2(rn*3.,sv.x*5.+age*.05)).r,m=texture2D(tN,q*.5+vec2(sv.y*4.,rn)).a;
 float d=smoothstep(1.,.15,r+(n-.5)*.9)*smoothstep(k*.9,k*.9+.45,n*.75+m*.35);float a=d*(1.-k)*smoothstep(0.,.12,k)*.5*gain;
 float li=.35+.9*smoothstep(-.6,.8,q.y+(m-.5)*1.4);vec3 c=mix(vec3(.10,.13,.2),c1*.33+.06,(1.-k)*(1.-k)*.7)*li;gl_FragColor=vec4(c*a,a);}`;
const flashV=`uniform float sz,ro,uSc;varying vec2 q;void main(){q=position.xy;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=mat2(cos(ro),sin(ro),-sin(ro),cos(ro))*q*sz*uSc;c.z+=1.5*uSc;gl_Position=projectionMatrix*c;}`;
const flashF=HEAD+`uniform float kk;varying vec2 q;void main(){float r=length(q),e=max(1.-r,0.);float an=atan(q.y,q.x);float ry=texture2D(tN,vec2(an*.4775,seed)).a;
 float star=exp(-abs(q.y)*70.)*P_(max(1.-abs(q.x),0.),2.)+exp(-abs(q.x)*90.)*P_(max(1.-abs(q.y)*1.5,0.),2.);
 float rays=P_(ry,4.)*e*e*1.3*smoothstep(.0,.2,r);float f=P_(1.-kk,2.);
 gl_FragColor=vec4((c2*(exp(-r*r*70.)*1.5+star*.9)+c1*(exp(-r*r*12.)*.55*e+rays))*f,0.);}`;
const flatV=`varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const ringF=HEAD+`uniform float kk,gain;varying vec2 q;void main(){float r=length(q),an=atan(q.y,q.x)/6.28318,f=1.-P_(1.-kk,3.);f*=.92;
 float n=texture2D(tN,vec2(an*3.,r*.6-kk*.7+seed)).a,n2=texture2D(tN,vec2(an*8.,seed-kk)).g;float d=r-f-(n-.5)*.09;
 float ln=exp(-abs(d)*60.),tr=smoothstep(-.5*(1.-kk*.5),0.,d)*step(d,0.)*P_(n2,2.);float o=P_(1.-kk,1.5)*smoothstep(1.,.93,r);
 gl_FragColor=vec4((c2*ln*.55+c1*(ln*.6+tr*.8+exp(-abs(d)*14.)*.3))*o*gain,0.);}`;
const crackF=HEAD+`uniform float kk,rv;varying vec2 q;float h(float x){return fract(sin(x*91.7+seed)*4375.5);}
 float ln(vec2 p,float N_,float o){float r=length(p),a=(atan(p.y,p.x)/6.28318+.5)*N_,id=floor(a);float L=.35+.6*h(id+o);float wb=(texture2D(tN,vec2(r*1.1,h(id+o+3.)*7.)).a-.5)*1.5*smoothstep(0.,.25,r);
  float d=abs(fract(a)-.5-wb*.6-(h(id+o+7.)-.5)*.4)*r*6.28/N_;float w=.018*max(1.-r/L,0.);return smoothstep(L*rv,L*rv-.08,r)*step(.0001,w)*smoothstep(w,w*.3,d)+.25*exp(-d*34.)*max(1.-r/L,0.)*smoothstep(L*rv,L*rv-.08,r);}
 void main(){float r=length(q);float l=max(ln(q,9.,0.),ln(q,17.,20.)*.7);float sc=smoothstep(.75,.0,r+(texture2D(tN,q*.6+seed).r-.5)*.5)*rv;float g=P_(1.-kk,1.4),v=smoothstep(1.,.75,kk);
 gl_FragColor=vec4((c1*l*1.5*g+c2*l*l*.6*g*g)*v,(sc*.62+l*.6)*v);}`;
const fissF=HEAD+`uniform float kk,rv,len;varying vec2 q;void main(){float z=q.y*.5+.5;float zz=z*len*.06;float o=(texture2D(tN,vec2(zz,seed)).a-.5)*1.1+(texture2D(tN,vec2(zz*3.,seed+.4)).a-.5)*.35;
 float d=abs(q.x-o*.8),w=(.13+.12*texture2D(tN,vec2(zz*2.,seed+.7)).g)*smoothstep(1.,.75,z)*smoothstep(0.,.06,z);float ap=smoothstep(rv,rv-.03,z);
 float hole=smoothstep(w,w*.6,d),lip=exp(-abs(d-w)*26.),gl=exp(-d*5.)*(1.-abs(q.x));float g=P_(1.-kk,1.3),v=smoothstep(1.,.75,kk),hot=exp(-max(rv-z,0.)*7.);
 gl_FragColor=vec4((c1*(lip*1.0+gl*.35)+c2*lip*(.25+hot)+c1*hole*.45*texture2D(tN,vec2(q.x,zz*4.-age)).r)*g*ap*v,hole*.93*ap*v);}`;
const discF=HEAD+`uniform float kk;varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x)/6.28318;float tw=a+r*.35;float t=fract(tw*12.);float R1=.80+.17*P_(t,1.7);
 float n=texture2D(tN,vec2(tw*3.,r*.9+seed)).a,n2=texture2D(tN,vec2(a*2.+r*.8,r*2.)).g;float in_=smoothstep(.28,.62,r+(n-.5)*.3),ed=smoothstep(R1,R1-.02,r);
 float rim=exp(-abs(r-R1)*38.)*smoothstep(1.,.97,r),st=smoothstep(.45,.8,n*.6+n2*.5);float o=smoothstep(0.,.1,kk)*smoothstep(1.,.85,kk);
 gl_FragColor=vec4((c0*in_*ed*1.6+c1*st*in_*ed*1.2+c2*(rim*.95+P_(st,3.)*in_*ed*.4)+c1*exp(-abs(r-.33)*18.)*.5)*o,in_*ed*.75*o);}`;
const coneV=`uniform float r0,r1,hh,tw;varying vec2 q;varying float fr;void main(){q=uv;float a=uv.x*6.28318+uv.y*tw;float r=mix(r0,r1,P_(uv.y,1.4));vec4 m=modelViewMatrix*vec4(cos(a)*r,uv.y*hh,sin(a)*r,1.);vec3 n=normalize(normalMatrix*vec3(cos(a),-.4,sin(a)));fr=1.-abs(dot(n,normalize(m.xyz)));gl_Position=projectionMatrix*m;}`;
const coneF=HEAD+`uniform float kk,gain;varying vec2 q;varying float fr;void main(){float n=texture2D(tN,vec2(q.x*2.-age*1.3,q.y*1.1-age*.5+seed)).a,m=texture2D(tN,vec2(q.x*3.-age*2.2,q.y*2.6+seed)).g;
 float s=smoothstep(.45,.85,n*.6+m*.5);float v=smoothstep(0.,.12,q.y)*smoothstep(1.,.45,q.y+(n-.5)*.5);float o=smoothstep(0.,.18,kk)*smoothstep(1.,.6,kk)*smoothstep(kk*1.2-.5,kk*1.2-.2,n);
 gl_FragColor=vec4((c0*.7+c1*s*.75+c2*P_(s,3.)*.4)*v*o*gain*(.35+.8*fr),.28*v*o*s*gain);}`;
const orbF=HEAD+`uniform float kk,ecl;varying vec2 q;void main(){float r=length(q)*2.6;float z=sqrt(max(1.-r*r,0.));vec2 p=q*2.6/(1.+z)*.6;float n=texture2D(tN,p*.5+.2).r,m=texture2D(tN,p*1.1).a;
 float d=smoothstep(1.,.975,r);vec3 su=mix(vec3(.32,.42,.62),vec3(.95,1.05,1.15),smoothstep(.3,.7,n*.7+m*.35))*(.45+.55*z);
 float an=atan(q.y,q.x)/6.28318;float co=texture2D(tN,vec2(an*3.,r*.25-age*.12)).a;float hal=exp(-max(r-1.,0.)*2.6)*smoothstep(2.6,1.4,r);
 vec3 c=mix(su*1.05,vec3(.004,.006,.015),ecl)*d+(1.-d)*(c1*hal*(.22+.55*ecl*co)+c2*exp(-max(r-1.,0.)*24.)*(.35+.9*ecl));
 gl_FragColor=vec4(c*kk,d*kk);}`;
const beamF=HEAD+`uniform float kk;varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*.5+seed,q.y*.5+age*2.5)).a;float x=abs(q.x);float g=exp(-x*x*14.)*(.35+n)*(1.-x),c=exp(-x*x*260.);float y=smoothstep(1.,.2,q.y)*smoothstep(-1.,-.97,q.y);
 gl_FragColor=vec4((c1*g*.7+c2*c*1.1)*y*P_(1.-kk,1.8),0.);}`;

const bbV=`varying vec2 q;void main(){q=position.xy;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=q*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*c;}`;
const colV=`varying vec2 q;void main(){q=position.xy;vec3 C=(modelMatrix*vec4(0.,0.,0.,1.)).xyz,d=cameraPosition-C;vec3 r=normalize(vec3(d.z,0.,-d.x)+1e-5);gl_Position=projectionMatrix*viewMatrix*vec4(C+r*q.x*length(modelMatrix[0].xyz)+vec3(0.,q.y*length(modelMatrix[1].xyz),0.),1.);}`;

let S=null;
const start=()=>{S={items:[],lights:[],shake:[],warp:[],dim:[],group:new T.Group(),len:2}};
const E=(rx=0,ry=0,rz=0)=>new T.Quaternion().setFromEuler(new T.Euler(rx*PI/180,ry*PI/180,rz*PI/180,'YXZ'));
function put(t,d,obj,fn){obj.visible=false;obj.frustumCulled=false;S.group.add(obj);S.items.push({t,d,obj,fn});return obj}
const light=(t,d,p,i,c=0x5f9bff)=>S.lights.push({t,d,p,i,c});
const shake=(t,a,d=.35)=>S.shake.push({t,a,d});
const place=(o,p,q)=>{o.position.set(...p);if(q)o.quaternion.copy(q)};
function emit(kind,t,o){const f={sp:[sparkV,sparkF],mo:[moonV,moonF],sm:[smokeV,smokeF]}[kind];
 const u={...palU(o.pal||'moon'),Rad:{value:o.r||1},Span:{value:o.span||1},Sweep:{value:o.sweep||0},arcM:{value:o.r?1:0},spd:{value:o.spd??20},grav:{value:o.grav??0},life:{value:o.life??.7},size:{value:o.size??.2},drag:{value:o.drag??3},up:{value:o.up??0},spread:{value:o.spread??.04},bias:{value:V3(o.bias||[0,0,0])},gain:{value:o.gain??1}};
 const m=new T.Mesh(inst(o.n),mat(f[0],f[1],u));m.renderOrder=kind==='sm'?1:kind==='sp'?5:4;place(m,o.p,o.q);
 put(t,(o.life??.7)+Math.max(o.sweep||0,o.spread??.04)+.02,m,(a)=>{m.material.uniforms.age.value=a});return m}
const sparks=(t,o)=>emit('sp',t,o),moons=(t,o)=>emit('mo',t,{size:.7,spd:12,life:.9,drag:2.5,...o}),smoke=(t,o)=>emit('sm',t,{size:3,spd:9,life:1.3,drag:2.2,...o});
function flash(t,p,sz,o={}){const m=new T.Mesh(quad,mat(flashV,flashF,{...palU(o.pal||'moon'),sz:{value:sz},ro:{value:o.ro||0},kk:{value:0}},{depthTest:false}));m.renderOrder=8;place(m,p);const d=o.d||.32;
 put(t,d,m,(a,k)=>{const u=m.material.uniforms;u.kk.value=k;u.sz.value=sz*(.55+.45*Math.min(1,k*5))});light(t,d*1.5,p,o.li??sz*22,o.pal==='gold'?0xffb050:0x6fa5ff)}
function plane(t,d,fs,p,q,sx,sy,o={}){const m=new T.Mesh(quad,mat(fs===orbF?bbV:fs===beamF?colV:flatV,fs,{...palU(o.pal||'moon'),kk:{value:0},rv:{value:0},gain:{value:o.gain??1},len:{value:sy*2},ecl:{value:o.ecl||0}}));place(m,p,q);m.scale.set(sx,sy,1);m.renderOrder=o.ro??0;
 put(t,d,m,(a,k)=>{const u=m.material.uniforms;u.age.value=a;u.kk.value=k;u.rv.value=Math.min(1,a/(o.grow||.12));o.fn&&o.fn(m,a,k)});return m}
const FLAT=E(-90);
const ring=(t,p,r,o={})=>plane(t,o.d||.6,ringF,[p[0],p[1]+.06,p[2]],o.q||FLAT,r,r,{ro:2,...o});
const crack=(t,p,r,o={})=>plane(t,o.d||1.8,crackF,[p[0],.03+rnd()*.02,p[2]],E(-90,rnd()*360),r,r,{grow:.1,...o});
function fissure(t,x,z,yaw,len,w,o={}){const q=E(0,yaw).multiply(FLAT),d=new T.Vector3(0,0,-1).applyQuaternion(E(0,yaw));return plane(t,o.d||2,fissF,[x+d.x*len/2,.04+rnd()*.02,z+d.z*len/2],q,w,len/2,{grow:o.grow||.4,pal:o.pal})}
const rockG=new T.DodecahedronGeometry(.6,0),rockM=new T.MeshLambertMaterial({color:0x59637a,flatShading:true});
function rocks(t,p,n,o={}){if(LOW)n=Math.ceil(n*.4);const m=new T.InstancedMesh(rockG,rockM,n),d=o.d||1.3,L=Array.from({length:n},()=>{const a=rnd()*2*PI,s=rr(.3,1)*(o.spd||10);return{v:[Math.cos(a)*s+(o.bias?.[0]||0),rr(.45,1)*(o.up||17),Math.sin(a)*s+(o.bias?.[2]||0)],s:rr(.25,1)*(o.size||.8),a:V3([rnd()-.5,rnd()-.5,rnd()-.5]).normalize(),w:rr(4,14),o:rr(0,o.rad||1),an:a}});
 const M=new T.Matrix4(),Q=new T.Quaternion(),P=new T.Vector3(),C=new T.Vector3();put(t,d,m,(a,k)=>{L.forEach((r,i)=>{let y=p[1]+r.v[1]*a-(o.grav??38)*a*a/2;P.set(p[0]+Math.cos(r.an)*r.o+r.v[0]*a,Math.max(y,.1),p[2]+Math.sin(r.an)*r.o+r.v[2]*a);Q.setFromAxisAngle(r.a,r.w*Math.min(a,.9));C.setScalar(r.s*Math.min(1,(1-k)*4));C.y*=.75;M.compose(P,Q,C);m.setMatrixAt(i,M)});m.instanceMatrix.needsUpdate=true})}
// 참격 하나: 본체 + 잔상 + 날끝 빛 + 불꽃 + 달조각
const ez=x=>1-Math.pow(1-x,3);
function slash(t,p,q,r,w,span,o={}){const sp=span*PI/180,sw=o.sweep??.13,hold=o.hold??.5,tr=o.travel??3,fwd=new T.Vector3(0,0,-1).applyQuaternion(o.dirQ||q),pal=o.pal||'moon';
 const arcU=(rr_,ww)=>({Rad:{value:rr_},Wid:{value:ww},Span:{value:sp},Bend:{value:o.bend||0},Pit:{value:o.pitch||0},Thk:{value:o.thk??.13},rev:{value:0},fade:{value:0},flip:{value:o.flip?1:0},gain:{value:1},...palU(pal)});
 const move=(m,a,delay)=>{const x=Math.max(a-delay,0),u=m.material.uniforms;u.age.value=a;u.rev.value=Math.min(1,x/sw);const f=Math.min(1,Math.max(0,(x-sw*.8-(o.stay||0))/hold));u.fade.value=f;
  if(o.path)o.path(m,a,a/(sw+hold));else{const s=tr*ez(Math.min(1,a/(sw+hold)));m.position.set(p[0]+fwd.x*s,p[1]+fwd.y*s,p[2]+fwd.z*s);m.quaternion.copy(q);if(o.spin)m.quaternion.multiply(E(0,o.spin*a))}
  if(o.grow)m.scale.setScalar(1+o.grow*ez(Math.min(1,a/(sw+hold))));};
 const tot=sw+hold+(o.stay||0)+.08;
 const lay=(rm,wm,dl,g,ro)=>{if(LOW&&ro===2)return;const m=new T.Mesh(bladeG,mat(bladeV,bladeF,arcU(r*rm,w*wm)));m.renderOrder=ro;m.material.uniforms.gain.value=g*(o.gain??1);put(t,tot,m,a=>move(m,a,dl));return m};
 if(!o.lite)lay(.95,1.45,.045,.42,2);lay(1,1,0,1,3);
 const e=new T.Mesh(edgeG,mat(edgeV,edgeF,{...arcU(r,w),ew:{value:o.ew??Math.min(1.5,.35+w*.16)}}));e.material.uniforms.gain.value=o.gain??1;e.renderOrder=4;put(t,tot,e,a=>move(e,a,0));
 if(o.sp!==0)sparks(t,{p,q,r,span:sp*(o.flip?-1:1),sweep:sw,n:o.sp??70,spd:o.spd??15,life:.65,size:.15,grav:7,pal,bias:fwd.clone().multiplyScalar(tr*1.6).toArray()});
 if(o.mo)moons(t,{p,q,r,span:sp*(o.flip?-1:1),sweep:sw,n:o.mo,size:o.ms??.6,spd:9,life:.85,pal,bias:fwd.clone().multiplyScalar(tr*1.3).toArray()});
 if(o.li!==0){const c=new T.Vector3(0,0,-r*.75).applyQuaternion(q);light(t,sw+hold*.8,[p[0]+c.x+fwd.x*tr*.5,Math.max(1.2,p[1]+c.y),p[2]+c.z+fwd.z*tr*.5],o.li??w*70)}}

/* ---------- 11가지 기술 ---------- */
const skills=[
['초승 가르기','가로로 크게 한 번 베기',{yaw:28,pit:24,d:30,t:[0,3,-9]},()=>{S.len=1.9;const h=[-1.4,2.6,-1.2];
 flash(.05,h,3.2,{d:.3});sparks(.05,{p:h,n:30,spd:14,life:.35,size:.1});
 slash(.36,[0,3,-1],E(4,0,-9),13,5.4,205,{sweep:.12,hold:.62,travel:8,mo:22,sp:150,spd:20});
 slash(.42,[0,3.5,-.5],E(-5,0,5),10.5,1.5,185,{sweep:.12,hold:.45,travel:11,lite:1,pal:'ice',sp:40,li:0});
 ring(.42,[0,0,-6],17,{d:.7,gain:.7});smoke(.42,{p:[0,.3,-9],n:26,size:2.7,spd:15,life:1.2,up:1});flash(.47,[9,3.6,-7],5);shake(.4,.5)}],
['달무리 막기','세 겹 검기로 공격 받아치기',{yaw:35,pit:20,d:24,t:[0,3.4,-4]},()=>{S.len=2.1;
 [[-34,8,.15],[38,8,.38],[88,0,.61]].forEach(([rz,rx,t],i)=>{slash(t,[0,3.3,-.4],E(rx,0,rz),7+i*.5,2.9,235,{sweep:.11,hold:.62,travel:.8,mo:7,sp:50,flip:i%2,ms:.42,pal:i===1?'ice':'moon'});
  const c=[[2.5,4.6,-7.2],[-2.8,4.4,-7.2],[.3,2.6,-7.8]][i];flash(t+.09,c,4.6,{pal:'gold',ro:.5+i});sparks(t+.09,{p:c,n:80,spd:26,life:.6,size:.16,grav:16,pal:'gold',drag:2.4});shake(t+.09,.35,.2)});
 ring(.68,[0,0,-3],11,{gain:.8});smoke(.68,{p:[0,.2,-3],n:16,size:2,spd:10})}],
['쌍월 사슬','참격 두 개가 날아가 잘게 쪼개짐',{yaw:44,pit:20,d:35,t:[0,4,-19]},()=>{S.len=2.3;
 [1,-1].forEach((g,i)=>{const t=.12+i*.14;slash(t,[0,4,-3],E(0,0,38*g),8,3.7,195,{sweep:.1,hold:.62,travel:26,mo:10,sp:90,spd:12,flip:i,pal:i?'night':'moon'});
  for(let j=0;j<11;j++){const tt=t+.42+j*.045,s=(j/10-.5)*2,z=-24-j*1.5-i;slash(tt,[s*8*g*(i?-1:1),4+Math.sin(j*1.25+i*2)*2.6,z],E(rr(-25,25),rr(-40,40),j%2?55:-55),2.7,1.35,215,{sweep:.05,hold:.4,travel:3,lite:1,sp:16,spd:11,li:j%4?0:160,flip:j%2,pal:i?'night':'moon'})}});
 flash(.6,[0,4.2,-28],8);sparks(.6,{p:[0,4.2,-28],n:130,spd:30,life:.8,size:.18,grav:10});moons(.62,{p:[0,4.2,-28],n:24,spd:24});smoke(.62,{p:[0,.5,-29],n:26,size:3.4,spd:16});ring(.6,[0,0,-28],15);shake(.6,.55)}],
['달물결 회오리','발밑에서 솟아 넓어지는 소용돌이',{yaw:30,pit:22,d:38,t:[0,6.5,0]},()=>{S.len=2.7;
 [[1.8,9.5,15,1,1],[2.6,11.5,13,-1,.6]].forEach(([a,b,h,s,g])=>{const m=new T.Mesh(coneG,mat(coneV,coneF,{...palU(s>0?'moon':'night'),r0:{value:a},r1:{value:b},hh:{value:h},tw:{value:1.6*s},kk:{value:0},gain:{value:g}}));m.renderOrder=1;
  put(.15,2,m,(t,k)=>{const u=m.material.uniforms;u.age.value=t;u.kk.value=k;m.scale.set(.6+.4*ez(Math.min(1,t*2)),.15+.85*ez(Math.min(1,t*1.8)),.6+.4*ez(Math.min(1,t*2)))})});
 for(let i=0;i<13;i++){const l=i/12,t=.12+i*.075;slash(t,[0,.8+l*11,0],E(rr(-9,9),i*137,rr(-9,9)),3.4+l*l*8,1.7+l*1.8,200,{sweep:.17,hold:.75,travel:0,spin:420,pitch:2.2,grow:.18,lite:i%2,sp:26,mo:i%3?0:6,li:i%3?0:260,pal:['moon','night','ice'][i%3]})}
 ring(.15,[0,0,0],13);ring(.6,[0,0,0],16,{gain:.7});crack(.15,[0,0,0],8);smoke(.15,{p:[0,.3,0],n:34,size:3,spd:17,life:1.6,spread:.7});rocks(.2,[0,0,0],26,{up:24,spd:7,rad:3,d:1.6,grav:26});sparks(.2,{p:[0,1,0],n:200,spd:16,up:26,life:1.3,spread:.9,size:.15});shake(.2,.4,1.2)}],
['만월 난도','앞 공간을 순식간에 난도질',{yaw:26,pit:16,d:38,t:[0,6,-15]},()=>{S.len=2.4;const c=[0,6,-19];
 for(let i=0;i<19;i++){const t=.12+i*.032,a=i*67+rr(-12,12);slash(t,[rr(-5,5),6+rr(-2.5,2.5),-10+rr(-5,3)],E(rr(-14,14),rr(-24,24),a),rr(12,16),rr(1.1,2.1),rr(78,112),{sweep:.05,stay:.62-i*.026,hold:.42,travel:1.2,lite:1,sp:22,flip:i%2,li:i%5?0:220,ew:.6,pal:['moon','moon','ice','night'][i%4]});if(i%4===0)shake(t,.35,.15)}
 flash(.86,c,15,{d:.45});sparks(.86,{p:c,n:260,spd:48,life:.95,size:.22,grav:9});moons(.86,{p:c,n:44,spd:36,size:.85});ring(.86,[0,0,-19],22);ring(.86,c,13,{q:E(0),gain:.8});smoke(.88,{p:[0,1,-19],n:36,size:4,spd:24});shake(.86,1.1,.5);S.warp.push({t:.86,p:c})}],
['달그림자 지열','땅을 가르며 달리는 다섯 줄기',{yaw:42,pit:32,d:42,t:[0,2,-14]},()=>{S.len=2.9;
 slash(.1,[0,4.5,1],E(0,0,90),10,4.6,185,{sweep:.12,hold:.5,travel:3,mo:8,sp:90});flash(.25,[0,.8,-7],9);crack(.24,[0,0,-6],9);ring(.24,[0,0,-6],16);shake(.24,1,.6);
 for(let i=-2;i<=2;i++){const y=-i*17,d=new T.Vector3(0,0,-1).applyQuaternion(E(0,y)),x0=d.x*4,z0=d.z*4;fissure(.26,x0,z0,y,33,2.1,{grow:.5,d:2.4});
  slash(.26,[x0,1.6,z0],E(0,y,90),3.7,2.3,190,{dirQ:E(0,y),sweep:.05,hold:.6,travel:31,lite:1,sp:34,mo:3,li:0,pal:i%2?'ice':'moon'});
  for(let j=1;j<=6;j++){const s=5+j*5,t=.26+j*.075,p=[d.x*s,0,d.z*s];rocks(t,p,7,{up:17,spd:5,size:.75,bias:[d.x*7,0,d.z*7]});smoke(t,{p:[p[0],.3,p[2]],n:5,size:2.3,spd:6,up:4,life:1.2});sparks(t,{p,n:18,spd:9,up:20,life:.7,grav:22,size:.14});if(j%3===0&&i%2===0)light(t,.5,[p[0],2,p[2]],230)}}}],
['은빛 큰꼬리','화면을 채우는 휘어진 참격 한 번',{yaw:22,pit:27,d:50,t:[0,4,-10]},()=>{S.len=2.7;
 flash(.08,[2,5,-1],5,{d:.4});moons(.05,{p:[0,3,0],n:16,spd:9,size:.45,life:.5});
 [[24,9.5,0,'moon',0],[20,5,.05,'night',2.2],[27,2.3,.09,'ice',-1.4]].forEach(([r,w,dl,pal,y],i)=>slash(.42+dl,[0,4+y,3],E(3,0,-7+i*5),r,w,245,{sweep:.3,hold:.85,travel:4,bend:3.6,pitch:5,flip:1,mo:i?12:34,ms:.95,sp:i?70:220,spd:24,pal,lite:i,li:i?0:700,thk:.16}));
 const e=[-20,3.5,-4];flash(.78,e,14,{d:.5});sparks(.78,{p:e,n:220,spd:42,life:1,size:.22,grav:12});moons(.78,{p:e,n:52,spd:32,size:1.05,life:1.2});ring(.78,[e[0],0,e[2]],18);crack(.78,e,9);smoke(.78,{p:[e[0],1,e[2]],n:30,size:3.8,spd:20});rocks(.78,[e[0],0,e[2]],16);
 smoke(.5,{p:[4,.4,-14],n:30,size:3.4,spd:24});shake(.55,.9,.6);S.warp.push({t:.78,p:e})}],
['달비 연참','뒤쪽 위에서 휘어 쏟아지는 연속 참격',{yaw:52,pit:20,d:37,t:[0,6,-12]},()=>{S.len=2.9;
 for(let i=0;i<17;i++){const t=.1+i*.08,x=((i*5)%7-3)*2.5+rr(-.8,.8),tz=-11-(i%6)*3.4,A=[x*.6,14,9],B=[x*1.1,19,-6+tz*.2],C=[x,1.2,tz],roll=rr(-32,32);
  const at=k=>A.map((a,j)=>(1-k)*(1-k)*a+2*k*(1-k)*B[j]+k*k*C[j]);
  slash(t,A,E(),6,2.9,185,{sweep:.1,hold:.42,lite:1,sp:0,li:0,flip:i%2,pal:['moon','ice','night'][i%3],path:(m,a)=>{const k=Math.min(1,a/.4),kk=k*k*.6+k*.4,p=at(kk);m.position.set(...p);m.quaternion.copy(E(38-100*kk,0,roll))}});
  const h=t+.36,p=[x,.4,tz-3];flash(h,p,4.4,{d:.25,li:i%2?0:150});sparks(h,{p,n:34,spd:18,up:10,life:.6,grav:20,size:.15});crack(h,p,3.4,{d:1.3});if(i%2===0){smoke(h,{p,n:7,size:2.3,spd:8});rocks(h,[p[0],0,p[2]],5,{up:13,spd:6,size:.6});ring(h,[p[0],0,p[2]],5.5,{d:.4})}if(i%3===0){moons(h,{p,n:6,spd:14});shake(h,.4,.2)}}}],
['세 달 톱바퀴','톱니 칼날 셋이 땅을 갈며 구름',{yaw:48,pit:22,d:38,t:[0,3,-14]},()=>{S.len=2.7;const D=1.25,L=36,z0=-4;
 [-1,0,1].forEach((l,i)=>{const x=l*6.5,t=.12+i*.07,r=3.7;const at=a=>z0-L*Math.pow(a/D,1.25);
  for(const [off,g] of [[-.16,0],[.16,1]])plane(t,D,discF,[x,r,z0],E(0,90),r,r,{ro:3,pal:i===1?'ice':'moon',fn:(m,a)=>{m.position.set(x+off,r*.97,at(a));m.quaternion.copy(E(0,90)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a*24))}});
  slash(t,[x,r,z0],E(),r*1.02,1.5,300,{sweep:.08,hold:D-.1,lite:1,sp:0,li:0,ew:.9,path:(m,a)=>{m.position.set(x,r*.97,at(a));m.quaternion.setFromAxisAngle(new T.Vector3(1,0,0),-a*24).multiply(E(0,0,90))}});
  fissure(t+.02,x,z0,0,L,1.2,{grow:D*.95,d:2.4});
  for(let j=0;j<14;j++){const a=j/14*D,p=[x,.25,at(a)];sparks(t+a,{p,n:22,spd:9,up:11,life:.5,grav:24,size:.16,pal:'gold',bias:[0,3,20],spread:.09});if(j%3===0){smoke(t+a,{p,n:4,size:1.9,spd:5,up:3,life:1});rocks(t+a,[x,0,p[2]],4,{up:12,spd:4,size:.5,bias:[0,0,8]})}if(j%4===0&&l===0)light(t+a,.4,[x,2,p[2]],240,j%8?0xffb060:0x6fa5ff)}
  const e=[x,3,z0-L];flash(t+D-.03,e,8);sparks(t+D-.03,{p:e,n:70,spd:28,life:.7,size:.18});moons(t+D-.03,{p:e,n:12,spd:20});shake(t+D,.45,.25)});shake(.15,.18,1.3)}],
['월식 소용돌이','어두워진 하늘 아래 모든 것을 삼킴',{yaw:32,pit:30,d:62,t:[0,7,0]},()=>{S.len=3.4;S.dim.push({t:.05,a:.35,h:2.3,b:.5});
 const o=plane(.05,3.1,orbF,[0,27,-26],E(),17,17,{ecl:1,ro:0,fn:(m,a,k)=>{m.material.uniforms.kk.value=Math.min(1,a*3)*Math.min(1,(1-k)*6)}});
 for(let i=0;i<22;i++){const l=i/21,t=.4+i*.062;slash(t,[0,1.3+(i%5)*1.6,0],E(rr(-8,8),i*103,rr(-8,8)),6+l*19,2.5+l*3.7,rr(130,175),{sweep:.2,hold:.72,travel:0,spin:210,grow:.22,lite:i%2,pitch:1.8,sp:36,li:i%4?0:480,pal:['moon','night','night','ice'][i%4]})}
 [[3,23,8,1],[2,17,14,-1]].forEach(([a,b,h,s])=>{const m=new T.Mesh(coneG,mat(coneV,coneF,{...palU('night'),r0:{value:a},r1:{value:b},hh:{value:h},tw:{value:2.2*s},kk:{value:0},gain:{value:.75}}));m.renderOrder=1;put(.35,2.4,m,(t,k)=>{const u=m.material.uniforms;u.age.value=t;u.kk.value=k})});
 crack(.4,[0,0,0],17,{d:2.6});ring(.4,[0,0,0],26);ring(.95,[0,0,0],30,{d:.8});ring(1.5,[0,0,0],34,{d:.9});smoke(.5,{p:[0,.5,0],n:60,size:4.6,spd:42,life:1.8,spread:1.1});rocks(.45,[0,0,0],44,{up:20,spd:13,rad:12,d:2.2,grav:15,size:1.1});sparks(.45,{p:[0,2,0],n:300,spd:44,up:14,life:1.5,spread:1.2,size:.2,pal:'night'});flash(.4,[0,3,0],14,{d:.5});shake(.45,.75,1.7)}],
['여섯 달 낙하','거대한 참격 여섯 개가 하늘에서 떨어짐',{yaw:26,pit:20,d:62,t:[0,10,-20]},()=>{S.len=3.7;S.dim.push({t:.05,a:.4,h:2.4,b:.6});
 plane(.05,3.3,orbF,[0,38,-62],E(),30,30,{ro:0,fn:(m,a,k)=>{m.material.uniforms.kk.value=Math.min(1,a*2.2)*Math.min(1,(1-k)*5)}});light(.1,3.2,[0,24,-30],900,0x9dbcff);
 [[-13,-12],[12,-15],[0,-24],[-18,-30],[17,-34],[0,-42]].forEach(([x,z],i)=>{const t=.6+i*.25,f=.24,ro=i%2?14:-14;
  slash(t,[x,40,z],E(),12,5.2,195,{sweep:.08,hold:.5,li:0,sp:0,thk:.18,pal:i%3===2?'ice':'moon',path:(m,a)=>{const k=Math.min(1,a/f);m.position.set(x,42*(1-k*k)+11.4-1.5*Math.min(1,Math.max(0,a-f)*8),z);m.quaternion.copy(E(0,i%2?24:-24,ro)).multiply(E(-90))}});
  plane(t+f-.05,.55,beamF,[x,22,z],E(),3.4,22,{ro:3});
  const h=t+f,p=[x,1.2,z];flash(h,p,12,{d:.4,li:520});crack(h,p,11,{d:2});ring(h,[x,0,z],17,{d:.65});sparks(h,{p,n:130,spd:30,up:22,life:1,grav:24,size:.2});moons(h,{p,n:16,spd:26,size:.95});smoke(h,{p:[x,.5,z],n:18,size:4,spd:22,life:1.5});rocks(h,[x,0,z],16,{up:23,spd:13,rad:2.5,size:1.1});shake(h,.95,.3);if(i===2||i===5)S.warp.push({t:h,p})})}]
];
const coneG=mkGrid(64,12,[0]);
const make=(i,o={})=>{LOW=!!o.low;RAW=!!o.raw;const sc=o.scale||.5;XF={uSc:{value:sc},uRt:{value:new T.Matrix3()}};MS=[];sd=1000+i*77;start();skills[i][3]();const Q=S,mine=MS,xf=XF,root=new T.Group(),W=new T.Vector3();Q.group.rotation.y=PI;Q.group.scale.setScalar(sc);root.add(Q.group);let dead=false;
 const fx={object:root,life:Q.len,hits:Q.shake.map(s=>({t:s.t,power:Math.min(1,s.a)})),
  shake(t){let h=0;for(const s of Q.shake){const a=(t-s.t)/s.d;if(a>=0&&a<1)h+=s.a*(1-a)*(1-a)}return Math.min(h,1.3)},
  dim(t){let m=0;for(const d of Q.dim){const a=t-d.t;if(a>0)m=Math.max(m,d.a*0+Math.min(1,a/d.a)*Math.min(1,Math.max(0,1-(a-d.a-d.h)/d.b)))}return m*.5},
  update(t){root.updateWorldMatrix(true,true);xf.uRt.value.setFromMatrix4(Q.group.matrixWorld);xf.uSc.value=W.setFromMatrixColumn(Q.group.matrixWorld,0).length();for(const it of Q.items){const a=t-it.t,on=a>=0&&a<it.d;it.obj.visible=on;if(on)it.fn(a,a/it.d)}return t<Q.len},
  dispose(){if(dead)return;dead=true;mine.forEach(m=>m.dispose());for(const it of Q.items)if(it.obj.isInstancedMesh)it.obj.dispose();Q.group.clear();root.clear();root.removeFromParent()}};fx.update(0);return fx};
const free=()=>{noise.dispose();[bladeG,edgeG,quad,rockG,coneG,...Object.values(IG)].forEach(g=>g.dispose());rockM.dispose()};
return LIB={make,free};
}
export const MOON = Object.fromEntries(NAMES.map((n, i) => [n, (THREE, opt) => lib(THREE).make(i, opt)]));
// 전투가 끝나 더는 안 쓸 때 공용 재료까지 지우기
export const moonFree = () => { if (LIB) { LIB.free(); LIB = null; } };
// 로딩 화면에서 한 번. 처음 쓸 때 멈칫하는 것을 막는다
export function moonPreload(THREE, renderer, scene, camera, opt) { const l = NAMES.map((n) => MOON[n](THREE, opt)); for (const f of l) { f.object.traverse((o) => { o.visible = true; }); scene.add(f.object); } renderer.compile(scene, camera); for (const f of l) f.dispose(); }
