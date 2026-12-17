import sys,re,json,os,zipfile
T=json.loads(r'''{"71B3550":"hinge","173L6100":"plate","71B3590":"hinge","71B3580":"hinge","71B3650":"hinge","71B3690":"hinge","71B3680":"hinge","71B3750":"hinge","71B3790":"hinge","71B3780":"hinge","73B3550":"hinge","71T3550":"hinge","71T3650":"hinge","71T3750":"hinge","70T3550.TL":"hinge","71B7550":"hinge","71B7590":"hinge","71B7580":"hinge","71B7650":"hinge","71T6550":"hinge","71T6650":"hinge","71T6540B":"hinge","91M2550":"hinge","193L6100":"plate","91M2650":"hinge","91M2750":"hinge","91M2580":"hinge","71B9550":"hinge","71B9650":"hinge","71B9750":"hinge","79B9550":"hinge","79B9950":"hinge","79B9596":"hinge","79B9456":"hinge","79B9494":"hinge","79B9658":"hinge","79B3453":"hinge","79B3450":"hinge","79T8500":"hinge","71B4500C":"hinge","75T4100":"hinge","75T4200":"hinge","75T4300":"hinge","71B453T":"hinge","71T453T":"hinge","70T453T.TL":"hinge","173L6130":"plate","175H9160":"plate","174H7100E":"plate","174H7130E":"plate","174H7100I":"plate","173L8100":"plate","177H3100":"plate","578.4001M":"runner","378N4002SA":"side","578.4501M":"runner","378N4502SA":"side","578.5001M":"runner","378N5002SA":"side","578.5501M":"runner","378N5502SA":"side","578.2701M":"runner","378M2702SA":"side","578.3001M":"runner","378M3002SA":"side","578.3501M":"runner","378M3502SA":"side","378M4002SA":"side","378M4502SA":"side","378M5002SA":"side","378M5502SA":"side","578.6001M":"runner","378M6002SA":"side","576.6501M":"runner","378M6502SA":"side","378K2702SA":"side","378K3002SA":"side","378K3502SA":"side","378K4002SA":"side","378K4502SA":"side","378K5002SA":"side","378K5502SA":"side","378K6002SA":"side","378K6502SA":"side","750.4001S":"runner","770N4002S":"side","750.4501S":"runner","770N4502S":"side","750.5001S":"runner","770N5002S":"side","750.5501S":"runner","770N5502S":"side","750.2701S":"runner","770M2702S":"side","750.3001S":"runner","770M3002S":"side","750.3501S":"runner","770M3502S":"side","770M4002S":"side","770M4502S":"side","770M5002S":"side","770M5502S":"side","750.6001S":"runner","770M6002S":"side","753.6501S":"runner","770M6502S":"side","770K3002S":"side","770K3502S":"side","770K4002S":"side","770K4502S":"side","770K5002S":"side","770K5502S":"side","770K6002S":"side","780C3502S":"side","780C4002S":"side","780C4502S":"side","780C5002S":"side","780C5502S":"side","780C6002S":"side","780C6502S":"side","770C3502S":"side","770C4002S":"side","770C4502S":"side","770C5002S":"side","770C5502S":"side","770C6002S":"side","770C6502S":"side","770F4002S":"side","770F4502S":"side","770F5002S":"side","770F5502S":"side","770F6002S":"side","770F6502S":"side","450.2701B":"runner","470M2702S":"side","450.3001B":"runner","470M3002S":"side","450.3501B":"runner","470M3502S":"side","450.4001B":"runner","470M4002S":"side","450.4501B":"runner","470M4502S":"side","450.5001B":"runner","470M5002S":"side","450.5501B":"runner","470M5502S":"side","450.6001B":"runner","470M6002S":"side","470K3002S":"side","470K3502S":"side","470K4002S":"side","470K4502S":"side","470K5002S":"side","470K5502S":"side","470K6002S":"side","320N2700C":"side","320N3000C":"side","320N3500C":"side","320N4000C":"side","320N4500C":"side","320N5000C":"side","320N5500C":"side","320M2700C":"side","320M3000C":"side","320M3500C":"side","320M4000C":"side","320M4500C":"side","320M5000C":"side","320M5500C":"side","320K3000C":"side","320K3500C":"side","320K4000C":"side","320K4500C":"side","320K5000C":"side","320K5500C":"side","320H3500C":"side","320H4000C":"side","320H4500C":"side","320H5000C":"side","320H5500C":"side","760H2500S":"runner","760H2700S":"runner","760H3000S":"runner","760H3200S":"runner","760H3500S":"runner","760H3800S":"runner","760H4000S":"runner","760H4200S":"runner","760H4500S":"runner","760H4800S":"runner","760H5000S":"runner","760H5200S":"runner","760H5500S":"runner","760H6000S":"runner","766H4500S":"runner","766H5000S":"runner","766H5200S":"runner","766H5500S":"runner","766H5800S":"runner","766H6000S":"runner","766H6500S":"runner","766H7000S":"runner","766H7500S":"runner","560H2500B":"runner","560H2700B":"runner","560H3000B":"runner","560H3200B":"runner","560H3500B":"runner","560H3800B":"runner","560H4000B":"runner","560H4200B":"runner","560H4500B":"runner","560H4800B":"runner","560H5000B":"runner","560H5200B":"runner","560H5500B":"runner","560H6000B":"runner"}''')
# Kiegészítés (2026-12-17): felnyílók, nyitástámogatás, belső előlap-profil, fiókbetétek, kiegészítők.
#  lift = AVENTOS szerkezet (l), motion = TIP-ON / BLUMOTION / SERVO-DRIVE egység (t),
#  inner = fém belső előlap-profil (i), insert = AMBIA-LINE / ORGA-LINE betét (n), other = egyéb (o).
T2={}
for c in "22K2300 22K2500 22K2700 22K2900 20K2B00.06 20K2C00.06 20K2E00.06 20K1101 20K1301 20K1501".split(): T2[c]="lift"
# AVENTOS HF / HS / HL top és HKi (újra letöltött zip-ek, 2026-12-17)
for c in "22F2500 22F2800 22S2200 22S2500 22S2800 22L2200 22L2500 24K2300 24K2500 24K2700 24K2800".split(): T2[c]="lift"
for c in "22F3200 22F3500 22F3900 22S3500 22L3200 22L3500 22L3800 22L3900 22Q1076U 24K42E1 24K8000".split(): T2[c]="other"
for c in "956.1004 956A1006F 956.1201 973A0500.01 973A0600 973A0700 973A6000 T60L7140 Z10A3000.04 23.A000 23KA000".split(): T2[c]="motion"
for c in "Z31L1036A ZV4.1042M ZV7.1043C01".split(): T2[c]="inner"
for c in "175H3100 175H5B00".split(): T2[c]="plate"
for c in "22K8000 22.8000 20S4200 20K5101 20K4101 70T3553 T51.1700.04 T51.7601 ZIF.3030 ZIF.3050".split(): T2[c]="other"
for nl in (450,500,550):
    for k in ("BI1N","BI2N","BI3N","KI4N","FI2N"):
        T2["ZSI.%d%s"%(nl,k[:-1] if nl!=450 and k in("BI3N","KI4N") else k)]="insert"
for v in ("VEI4","VEI6","VEI7"):
    for w in (60,90): T2["ZSI.%d%s"%(w,v)]="insert"
for m in "SH":
    T2["ZC7S300R%sU"%m]="insert"
    for nl in range(450,651,50):
        for s in ("B%s3","R%s2","R%s1"): T2["ZC7S%d%s"%(nl,s%m)]="insert"
T.update(T2)
# Kézi felülbírálás: a 320M4000C-nél az automatikus választás rossz elemet (egy hosszabb, más
# keretű alkatrészt) talált; a jó a többi METABOX-kávával azonos keretű jobb oldali káva.
OVERRIDE={"320M4000C":"320M4000C_42039817.dae"}
# Használat: python3 1_valogatas.py [kimeneti_mappa] [kód,kód,...]
#  – a zip-eket a repo Blum/ mappájából olvassa, az indexet maga építi.
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
B=os.path.join(ROOT,'Blum')+'/'
idx={}
for zf in sorted(os.listdir(B)):
    if not zf.endswith('.zip'): continue
    try: zz=zipfile.ZipFile(B+zf)
    except Exception: continue
    for n in zz.namelist():
        m=re.match(r'(.+?)_\d+\.dae$',os.path.basename(n.strip()),re.I)
        if m: idx.setdefault(m.group(1),[]).append((zf,n,zz.getinfo(n).file_size))
def info(z,n):
    t=zipfile.ZipFile(B+z).read(n).decode('utf-8','ignore')
    xs=[];ys=[];zs=[]
    for i,a in re.findall(r'<float_array[^>]*id="([^"]*)"[^>]*>([^<]*)<',t):
        if 'pos' in i.lower():
            v=list(map(float,a.split())); xs+=v[0::3];ys+=v[1::3];zs+=v[2::3]
    col=re.findall(r'<diffuse>\s*<color[^>]*>([^<]*)<',t)
    c0=float(col[0].split()[0]) if col else 0.5
    root=(re.findall(r'<node[^>]*name="([^"]*)"',t) or ['?'])[0]
    return dict(n=n,z=z,bb=[min(xs),max(xs),min(ys),max(ys),min(zs),max(zs)] if xs else [0]*6,c=c0,root=root,size=len(t))
def files(code):
    return [(z,n) for z,n,s in idx.get(code,[]) if n.strip().startswith(code+'_')]
import shutil
OUT=(sys.argv[1] if len(sys.argv)>1 else os.path.join(ROOT,'_regi_buildek','cad_valogatas'))+'/'
os.makedirs(OUT,exist_ok=True)
man={}
def pick2(code,mode):
    fs=files(code)
    if code in OVERRIDE:
        fs=[f for f in fs if f[1].strip()==OVERRIDE[code]][:1]
    if not fs: return None
    I=[]; seen=set()
    for z,n in fs:
        if n in seen: continue
        seen.add(n); I.append(info(z,n))
    for i in I:
        b=i['bb']; i['cx']=(b[0]+b[1])/2; i['zx']=b[5]-b[4]; i['yx']=b[3]-b[2]
    pref=0.1135
    if mode in('side','runner'):
        cand=[i for i in I if i['cx']<-3] or I
        mz=max(i['zx'] for i in cand); cand=[i for i in cand if i['zx']>=0.8*mz]
        if mode=='side':
            c2=[i for i in cand if i['bb'][2]<5 and i['bb'][3]>30]
            cand=c2 or cand
            cand.sort(key=lambda i:(-i['yx'],-i['size']))
        else:
            cand.sort(key=lambda i:-i['size'])
        root=cand[0]['root']; cand=[i for i in cand if i['root']==root]
    elif mode=='hinge':
        mz=max(i['zx'] for i in I); cand=[i for i in I if i['zx']>=0.8*mz]
        cand.sort(key=lambda i:-i['size']); root=cand[0]['root']; cand=[i for i in cand if i['root']==root]
        pref=0.86
    elif mode in('lift','motion','insert','other','inner'):
        # Új típusok: a kód mappájában az összes kapcsolódó alkatrész (színenként) benne van;
        # a legnagyobb befoglaló térfogatú elem a termék maga (profilnál a leghosszabb).
        vol=lambda i:max(i['bb'][1]-i['bb'][0],0.1)*max(i['yx'],0.1)*max(i['zx'],0.1)
        if mode in('lift','other','inner'):
            I=[i for i in I if i['cx']<0] or I
        if mode=='lift':
            # a korpuszoldalon álló szerkezet (ház), nem a két oldalt összekötő kar
            I=[i for i in I if i['bb'][1]-i['bb'][0]<45] or I
        if mode=='inner':
            # fém belső előlap-profil: a hossza a cikkszámban (pl. ZV7.1043C01 → 1043 mm)
            L=float(re.findall(r'1\d{3}',code)[0])
            key=lambda i:-abs((i['bb'][1]-i['bb'][0])-L)
        else:
            key=vol
        mx=max(key(i) for i in I); cand=[i for i in I if (key(i)>=mx-1 if mode=='inner' else key(i)>=0.98*mx)]
        pref={'insert':0.32 if '%s'%code[5:6]!='H' else 0.86}.get(mode,0.86)
    else:
        cand=sorted(I,key=lambda i:-i['size']); pref=0.86
    cand.sort(key=lambda i:abs(i['c']-pref))
    return cand[0]
ONLY=set(sys.argv[2].split(',')) if len(sys.argv)>2 else None
for code,mode in T.items():
    if ONLY and code not in ONLY: continue
    try:
        p=pick2(code,mode)
    except Exception as e:
        print('ERR',code,e); continue
    if not p: print('MISSING',code); continue
    data=zipfile.ZipFile(B+p['z']).read(p['n'])
    open(OUT+code+'.dae','wb').write(data)
    man[code]=dict(mode=mode,src=p['n'].strip(),zip=p['z'],bb=[round(v,1) for v in p['bb']])
old=json.load(open(OUT+'manifest.json')) if os.path.exists(OUT+'manifest.json') else {}
old.update(man); man=old
json.dump(man,open(OUT+'manifest.json','w'),indent=0)
print('done',len(man))
