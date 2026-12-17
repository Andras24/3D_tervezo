# Pánt GLB újraépítése a DAE-ből, a csuklókarok külön csomópontjaival (link0, link1, …).
import sys,json,re,struct,numpy as np
np.seterr(all='ignore')
import os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","..","_regi_buildek","cad_valogatas")+"/"
def attr(tag,name):
    m=re.search(name+r'="([^"]*)"',tag); return m.group(1) if m else None
def s2l(c): return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
def parse(path):
    t=open(path,encoding='utf-8',errors='ignore').read()
    eff={}
    for em in re.finditer(r'<effect id="([^"]*)"[^>]*>(.*?)</effect>',t,re.S):
        c=re.search(r'<diffuse>\s*<color[^>]*>([^<]*)<',em.group(2))
        eff[em.group(1)]=[float(x) for x in c.group(1).split()[:3]] if c else [0.7,0.7,0.7]
    mat={}
    for mm in re.finditer(r'<material id="([^"]*)"[^>]*>\s*<instance_effect url="#([^"]*)"',t):
        mat[mm.group(1)]=eff.get(mm.group(2),[0.7,0.7,0.7])
    geos={}
    for gm in re.finditer(r'<geometry id="([^"]*)"[^>]*>(.*?)</geometry>',t,re.S):
        gid,body=gm.group(1),gm.group(2)
        arrs={}
        for sm in re.finditer(r'<source id="([^"]*)"[^>]*>\s*<float_array[^>]*>([^<]*)<',body):
            arrs[sm.group(1)]=np.array(list(map(float,sm.group(2).split())))
        vm=re.search(r'<vertices id="([^"]*)"[^>]*>(.*?)</vertices>',body,re.S)
        vid=vm.group(1)
        src=[attr(x,'source') for x in re.findall(r'<input[^>]*>',vm.group(2)) if attr(x,'semantic')=='POSITION'][0][1:]
        pos=arrs[src].reshape(-1,3)
        prims=[]
        for pm in re.finditer(r'<(triangles)([^>]*)>(.*?)</\1>',body,re.S):
            inner=pm.group(3)
            ins=[(attr(x,'semantic'),int(attr(x,'offset')),attr(x,'source')[1:]) for x in re.findall(r'<input[^>]*>',inner)]
            stride=max(o for s,o,_ in ins)+1
            p=np.array(list(map(int,re.search(r'<p>([^<]*)</p>',inner).group(1).split()))).reshape(-1,stride)
            vi=p[:,[o for s,o,_ in ins if s=='VERTEX'][0]]
            nn=[(o,src) for s,o,src in ins if s=='NORMAL']
            nor=arrs[nn[0][1]].reshape(-1,3)[p[:,nn[0][0]]] if nn else None
            prims.append((attr(pm.group(2),'material'),vi,nor))
        geos[gid]=(pos,prims)
    comps=[]
    for nm in re.finditer(r'<node id="([^"]*)"[^>]*>\s*<matrix[^>]*>([^<]*)</matrix>\s*<instance_geometry url="#([^"]*)"',t):
        M=np.array(list(map(float,nm.group(2).split()))).reshape(4,4)
        pos,prims=geos[nm.group(3)]
        out=[]
        for m,vi,nor in prims:
            P=(np.c_[pos[vi],np.ones(len(vi))]@M.T)[:,:3]
            N=None
            if nor is not None:
                N=nor@M[:3,:3].T; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
            out.append((tuple(round(x,6) for x in mat.get(m,[0.7,0.7,0.7])),P,N))
        comps.append((nm.group(1),out))
    return comps
def glb(code,parts,path):
    # parts: list of (name, [children names...] or None, {color:(P,N)})
    bin_=bytearray(); bviews=[]; accs=[]; meshes=[]; mats=[]; matidx={}; nodes=[]
    def addbuf(arr,target):
        nonlocal bin_
        while len(bin_)%4: bin_.append(0)
        off=len(bin_); b=arr.astype('<f4').tobytes(); bin_+=b
        bviews.append(dict(buffer=0,byteOffset=off,byteLength=len(b),target=target)); return len(bviews)-1
    def material(col):
        if col in matidx: return matidx[col]
        lin=[s2l(c) for c in col]
        lum=lin[0]*0.3+lin[1]*0.59+lin[2]*0.11
        hexs=''.join('%02x'%round(c*255) for c in col)
        mats.append(dict(name=hexs,pbrMetallicRoughness=dict(baseColorFactor=lin+[1],metallicFactor=0.55 if lum>0.55 else 0.15,roughnessFactor=0.32 if lum>0.55 else 0.5)))
        matidx[col]=len(mats)-1; return matidx[col]
    root=dict(name=code,children=[])
    nodes.append(root)
    def addgroup(name,bycol,parent):
        g=dict(name=name,children=[]); nodes.append(g); gi=len(nodes)-1; parent['children'].append(gi)
        for col,(P,N) in bycol.items():
            P=P*0.001
            a=addbuf(P,34962); accs.append(dict(bufferView=a,componentType=5126,count=len(P),type='VEC3',min=P.min(0).tolist(),max=P.max(0).tolist()))
            pa=len(accs)-1
            at=dict(POSITION=pa)
            if N is not None:
                b=addbuf(N,34962); accs.append(dict(bufferView=b,componentType=5126,count=len(N),type='VEC3')); at['NORMAL']=len(accs)-1
            meshes.append(dict(primitives=[dict(attributes=at,material=material(col))]))
            nodes.append(dict(mesh=len(meshes)-1)); g['children'].append(len(nodes)-1)
        return g
    for name,sub in parts:
        if isinstance(sub,list):
            g=dict(name=name,children=[]); nodes.append(g); root['children'].append(len(nodes)-1)
            for n2,bc in sub: addgroup(n2,bc,g)
        else: addgroup(name,sub,root)
    for n in nodes:
        if 'children' in n and not n['children']: del n['children']
    while len(bin_)%4: bin_.append(0)
    J=dict(asset=dict(version='2.0',generator='4_kinematika / pant GLB'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,meshes=meshes,materials=mats,accessors=accs,bufferViews=bviews,buffers=[dict(byteLength=len(bin_))])
    js=json.dumps(J,separators=(',',':')).encode()
    while len(js)%4: js+=b' '
    out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bytes(bin_)
    open(path,'wb').write(out)
def merge(lst):
    by={}
    for cid,prims in lst:
        for col,P,N in prims:
            by.setdefault(col,[]).append((P,N))
    return {c:(np.concatenate([p for p,n in v]),np.concatenate([n for p,n in v]) if all(n is not None for p,n in v) else None) for c,v in by.items()}
if __name__=='__main__':
    code,info,outdir=sys.argv[1],sys.argv[2],sys.argv[3]
    I=json.load(open(info))
    comps=parse(D+code+'.dae')
    byid={}
    for cid,pr in comps:
        byid.setdefault(cid,[]).append((cid,pr))
    used=set(); parts=[]
    def take(ids):
        r=[]
        for i in ids:
            r+=byid.get(i,[]); used.add(i)
        return r
    door=take(I['parts']['door']); car=take(I['parts']['carcass'])
    links=[('link%d'%k,merge(take([l]))) for k,l in enumerate(I.get('links',[]))]
    rest=[c for c in comps if c[0] not in used]
    if rest: print('UNASSIGNED',code,[c[0] for c in rest]); car+=rest
    parts=[('carcass',merge(car)),('door',merge(door))]
    if links: parts.append(('link',links))
    glb(code,parts,outdir+'/'+code+'.glb')
    print('ok',code,len(links))
