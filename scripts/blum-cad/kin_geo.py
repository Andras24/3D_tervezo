import re,sys
import numpy as np
def attr(tag,name):
    m=re.search(name+r'="([^"]*)"',tag); return m.group(1) if m else None
def load(path):
    t=open(path,encoding='utf-8',errors='ignore').read()
    geos={}
    for gm in re.finditer(r'<geometry id="([^"]*)"[^>]*>(.*?)</geometry>',t,re.S):
        gid,body=gm.group(1),gm.group(2)
        arrs={}
        for sm in re.finditer(r'<source id="([^"]*)"[^>]*>\s*<float_array[^>]*>([^<]*)<',body):
            arrs[sm.group(1)]=np.array(list(map(float,sm.group(2).split())))
        vm=re.search(r'<vertices id="([^"]*)"[^>]*>(.*?)</vertices>',body,re.S)
        src=[attr(x,'source') for x in re.findall(r'<input[^>]*>',vm.group(2)) if attr(x,'semantic')=='POSITION'][0][1:]
        pos=arrs[src].reshape(-1,3)
        tris=[]
        for pm in re.finditer(r'<(triangles|polylist)([^>]*)>(.*?)</\1>',body,re.S):
            inner=pm.group(3)
            inputs=[(attr(x,'semantic'),int(attr(x,'offset'))) for x in re.findall(r'<input[^>]*>',inner)]
            stride=max(o for s,o in inputs)+1
            voff=[o for s,o in inputs if s=='VERTEX'][0]
            p=np.array(list(map(int,re.search(r'<p>([^<]*)</p>',inner).group(1).split())))
            idx=p.reshape(-1,stride)[:,voff]
            tris.append((attr(pm.group(2),'material'),idx.reshape(-1,3)))
        geos[gid]=(pos,tris)
    comps=[]
    for nm in re.finditer(r'<node id="([^"]*)"[^>]*>\s*<matrix[^>]*>([^<]*)</matrix>\s*<instance_geometry url="#([^"]*)"',t):
        M=np.array(list(map(float,nm.group(2).split()))).reshape(4,4)
        pos,tris=geos[nm.group(3)]
        P=(np.c_[pos,np.ones(len(pos))]@M.T)[:,:3]
        T=np.concatenate([b for a,b in tris]) if tris else np.zeros((0,3),int)
        mats=[a for a,b in tris]
        comps.append(dict(id=nm.group(1),P=P,T=T,mats=mats,M=M))
    return comps
if __name__=='__main__':
    for c in load(sys.argv[1]):
        P=c['P']
        print(c['id'],len(P),len(c['T']),c['mats'],np.round(P.min(0),1),np.round(P.max(0),1))
