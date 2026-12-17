import sys,json,numpy as np
np.seterr(all='ignore')
from kin_geo import load
def pickcup(cs):
    cand=[c for c in cs if c['P'][:,2].mean()>20] or cs
    return max(cand,key=lambda c:np.ptp(c['P'][:,1]))
def cupframe(cup):
    P=cup['P']; X=P[:,[0,2]]
    m=X.mean(0)
    best=None
    for a in np.radians(np.arange(-90,90.01,0.25)):
        n=np.array([np.sin(a),np.cos(a)])
        s=X@n
        h=np.round(s/0.02).astype(int)
        vals,cnt=np.unique(h,return_counts=True)
        k=cnt.argmax()
        if best is None or cnt[k]>best[0]: best=(cnt[k],a,vals[k]*0.02)
    _,a,face=best
    n=np.array([np.sin(a),np.cos(a)])
    if n@(m)<face*0 and False: pass
    s=X@n
    # orient n so that most of the cup lies on +n side of face (cup body sinks into the door)
    if (abs(n[1])>0.3 and n[1]<0) or (abs(n[1])<=0.3 and (s>face+1).sum()<(s<face-1).sum()): n=-n; s=-s; face=-face
    if (s<face-0.05).sum()>(s>face+0.05).sum() and abs(n[1])>0.3:
        # a leggyakoribb sík nem a perem: a perem a csésze-test felőli legkisebb oldal
        pass
    e=np.array([n[1],-n[0]])
    deep=P[(s>face+3)]
    U=deep[:,[0,2]]@e; Y=deep[:,1]
    Q=np.c_[U,Y]
    rng=np.random.default_rng(1); bestc=None
    for it in range(6000):
        a_,b_,c_=Q[rng.choice(len(Q),3,replace=False)]
        D=2*(a_[0]*(b_[1]-c_[1])+b_[0]*(c_[1]-a_[1])+c_[0]*(a_[1]-b_[1]))
        if abs(D)<1e-6: continue
        ux=((a_@a_)*(b_[1]-c_[1])+(b_@b_)*(c_[1]-a_[1])+(c_@c_)*(a_[1]-b_[1]))/D
        uy=((a_@a_)*(c_[0]-b_[0])+(b_@b_)*(a_[0]-c_[0])+(c_@c_)*(b_[0]-a_[0]))/D
        r=np.hypot(a_[0]-ux,a_[1]-uy)
        if not(12.5<r<17.8) or abs(uy)>1: continue
        cnt=(np.abs(np.hypot(Q[:,0]-ux,Q[:,1]-uy)-r)<0.03).sum()
        if bestc is None or (cnt,r)>(bestc[0],bestc[3]): bestc=(cnt,ux,uy,r)
    c=bestc[1]*e+face*n if bestc else None
    return dict(n=n,e=e,face=face,bottom=s.max(),circ=bestc,c=c,ang=np.degrees(a))
if __name__=='__main__':
    import os; D=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","..","_regi_buildek","cad_valogatas")+"/"
    for code in sys.argv[1:]:
        cs=load(D+code+'.dae')
        cup=pickcup(cs)
        f=cupframe(cup)
        print(code,cup['id'],'n=(%.3f,%.3f) face=%.2f depth=%.2f'%(f['n'][0],f['n'][1],f['face'],f['bottom']-f['face']),'circ',None if not f['circ'] else 'cnt=%d u=%.2f y=%.2f r=%.2f'%f['circ'],'c=',np.round(f['c'],2) if f['c'] is not None else None)
