import sys,numpy as np
np.seterr(all='ignore')
from kin_geo import load
def circles(P,rmin=0.6,rmax=7,tol=0.02,minpts=10,seed=0):
    Q=np.unique(np.round(P[:,[0,2]],3),axis=0)
    rng=np.random.default_rng(seed)
    found=[]
    n=len(Q)
    if n<3: return []
    from collections import defaultdict
    for it in range(30000):
        i=rng.integers(n); d=np.hypot(*(Q-Q[i]).T); near=np.where((d>0.05)&(d<2*rmax))[0]
        if len(near)<2: continue
        j,k=rng.choice(near,2,replace=False)
        a,b,c=Q[i],Q[j],Q[k]
        D=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]))
        if abs(D)<1e-6: continue
        ux=((a@a)*(b[1]-c[1])+(b@b)*(c[1]-a[1])+(c@c)*(a[1]-b[1]))/D
        uy=((a@a)*(c[0]-b[0])+(b@b)*(a[0]-c[0])+(c@c)*(b[0]-a[0]))/D
        r=np.hypot(a[0]-ux,a[1]-uy)
        if not(rmin<r<rmax): continue
        dd=np.hypot(Q[:,0]-ux,Q[:,1]-uy)
        inl=np.abs(dd-r)<tol
        if inl.sum()>=minpts:
            ang=np.arctan2(Q[inl,1]-uy,Q[inl,0]-ux)
            span=len(np.unique(np.round(ang*8/np.pi)))  # 16 sectors
            found.append((round(ux,2),round(uy,2),round(r,2),int(inl.sum()),span))
    # dedupe
    out=[]
    for f in sorted(found,key=lambda f:(-f[4],-f[3])):
        if any(abs(f[0]-o[0])<0.15 and abs(f[1]-o[1])<0.15 and abs(f[2]-o[2])<0.15 for o in out): continue
        out.append(f)
    return out
if __name__=='__main__':
    for c in load(sys.argv[1]):
        cs=[f for f in circles(c['P']) if f[4]>=6]
        print(c['id'],np.round(c['P'].min(0),1),np.round(c['P'].max(0),1))
        for f in cs[:14]: print('   x=%.2f z=%.2f r=%.2f n=%d sect=%d'%f)
