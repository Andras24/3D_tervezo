import sys,json,numpy as np
np.seterr(all='ignore')
from kin_geo import load
from kin_circ import circles
from kin_cupframe import pickcup,cupframe
import os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","..","_regi_buildek","cad_valogatas")+"/"
def R(a): c,s=np.cos(a),np.sin(a); return np.array([[c,-s],[s,c]])
def run(code,maxdeg):
    cs0=load(D+code+'.dae')
    cs=[]
    for c in cs0:
        if any(c['id']==u['id'] and np.allclose(c['P'].min(0),u['P'].min(0),atol=0.05) for u in cs): continue
        cs.append(c)
    for c in cs:
        c['circ']=[f for f in circles(c['P']) if f[4]>=12 and 0.7<f[2]<3.3]
        c['bb']=(c['P'].min(0),c['P'].max(0))
    cup=pickcup(cs); ci=cs.index(cup)
    fr=cupframe(cup)
    n_=len(cs)
    def hascirc(c,ctr):
        Q=np.unique(np.round(c['P'][:,[0,2]],3),axis=0)
        d=np.hypot(Q[:,0]-ctr[0],Q[:,1]-ctr[1])
        for r in np.arange(0.7,3.3,0.01):
            m=np.abs(d-r)<0.02
            if m.sum()>=10:
                ang=np.arctan2(Q[m,1]-ctr[1],Q[m,0]-ctr[0])
                if len(np.unique(np.round(ang*8/np.pi)))>=12: return True
        return False
    joints=[]
    for i in range(n_):
        for a in cs[i]['circ']:
            for j in range(n_):
                if j==i: continue
                if any(np.hypot(a[0]-b[0],a[1]-b[1])<0.25 for b in cs[j]['circ']) or hascirc(cs[j],a):
                    x,y=min(i,j),max(i,j)
                    p=np.array(a[:2])
                    if not any(J[0]==x and J[1]==y and np.linalg.norm(J[2]-p)<0.5 for J in joints):
                        joints.append((x,y,p))
    jointed=set([J[0] for J in joints]+[J[1] for J in joints])
    g=[i for i,c in enumerate(cs) if i!=ci and c['bb'][1][2]>25 and any(np.hypot(f[0]+10.45,f[1]+9.5)<1.2 for f in c['circ'])]
    if not g:
        g=[max([i for i,c in enumerate(cs) if i!=ci and c['bb'][0][2]<-15],key=lambda i:np.ptp(cs[i]['P'][:,2]))]
    gi=g[0]
    attach={}
    for i in range(n_):
        if i in(ci,gi) or i in jointed: continue
        attach[i]=ci if cs[i]['P'][:,2].mean()>33 else gi
    def body(i): return attach.get(i,i)
    J=[]
    for a,b,p in joints:
        a,b=body(a),body(b)
        if a==b: continue
        if any({a,b}=={x,y} and np.linalg.norm(p-q)<0.5 for x,y,q in J): continue
        J.append((a,b,p))
    mov=[i for i in range(n_) if i!=gi and i not in attach]
    dof=3*len(mov)-2*len(J)
    info=dict(code=code,cup=cs[ci]['id'],ground=cs[gi]['id'],attach={cs[k]['id']:cs[v]['id'] for k,v in attach.items()},
              joints=[(cs[a]['id'],cs[b]['id'],[round(float(x),2) for x in p]) for a,b,p in J],dof=dof,
              frame=dict(n=[round(float(x),4) for x in fr['n']],cupU=round(float(fr['circ'][1]),2) if fr['circ'] else None,cupR=round(float(fr['circ'][3]),2) if fr['circ'] else None,face=round(float(fr['face']),2),c=[round(float(x),2) for x in fr['c']] if fr['c'] is not None else None))
    links=[i for i in mov if i!=ci]
    info['links']=[cs[i]['id'] for i in links]
    info['parts']={'door':[cs[ci]['id']]+[cs[k]['id'] for k,v in attach.items() if v==ci],'carcass':[cs[gi]['id']]+[cs[k]['id'] for k,v in attach.items() if v==gi]}
    if dof!=1:
        info['error']='dof=%d'%dof; return info
    idx={b:k for k,b in enumerate(mov)}
    def pose(q,b):
        if b==gi: return np.zeros(2),0.0
        k=idx[b]; return q[3*k:3*k+2],q[3*k+2]
    def res(q,phi):
        r=[]
        for a,b,p in J:
            ta,fa=pose(q,a); tb,fb=pose(q,b)
            r+=list(R(fa)@p+ta-(R(fb)@p+tb))
        tc,fc=pose(q,ci); r.append(fc-phi)
        return np.array(r)
    def jac(q,phi,r):
        Jm=np.zeros((len(r),len(q))); h=1e-7
        for k in range(len(q)):
            dq=np.zeros(len(q)); dq[k]=h
            Jm[:,k]=(res(q+dq,phi)-r)/h
        return Jm
    q=np.zeros(3*len(mov)); out=[]; lim=None
    for deg in np.arange(0,maxdeg+30.001,0.5):
        phi=-np.radians(deg)
        for it in range(40):
            r=res(q,phi)
            if np.abs(r).max()<1e-11: break
            q=q+np.linalg.lstsq(jac(q,phi,r),-r,rcond=None)[0]
        r=res(q,phi); cond=np.linalg.cond(jac(q,phi,r))
        if np.abs(r).max()>1e-7 or cond>1e8: lim=float(deg); break
        out.append((float(deg),q.copy()))
    info['limit']=lim
    # samples: every 2 deg up to maxdeg (or limit)
    c=np.array(fr['c']); e=fr['e']; n=fr['n']
    S=[]
    for deg,q in out:
        if deg>maxdeg+1e-9: break
        if abs(deg/2-round(deg/2))>1e-9 and deg!=maxdeg: continue
        tc,fc=pose(q,ci)
        d=R(fc)@c+tc-c
        row=[deg,round(float(d@e),3),round(float(d@n),3)]
        for l in links:
            tl,fl=pose(q,l)
            rot=fl-fc
            tr=R(rot)@c+R(-fc)@(tl-tc)-c
            # in cup-centred CAD coords (x,z); three rotation.y = -rot
            row+= [round(float(-rot),5),round(float(tr[0]),3),round(float(tr[1]),3)]
        S.append(row)
    info['max']=S[-1][0] if S else 0
    info['samples']=S
    # door-edge gap diagnostics for standard frame: door hinge-edge inner corner (c + 22.5 e), outer (+19 n)
    return info
if __name__=='__main__':
    code=sys.argv[1]; mx=float(sys.argv[2])
    info=run(code,mx)
    json.dump(info,open('out/%s.json'%code,'w'))
    s=info.get('samples',[])
    print(code,'dof',info['dof'],'lim',info.get('limit'),'max',info.get('max'),'links',len(info.get('links',[])),'err',info.get('error'),'frame',info['frame'])
