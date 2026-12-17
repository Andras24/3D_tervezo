import json,glob,os,math,sys
out=sys.argv[1]
I={}
for f in sorted(glob.glob('out/*.json')):
    d=json.load(open(f))
    if d.get('error') or not d.get('samples'): continue
    n=d['frame']['n']; tilt=math.degrees(math.atan2(n[0],n[1]))
    if abs(tilt)>50: continue  # oszlopos / üvegpánt furcsa keretben: család
    I[d['code']]=(d,tilt)
tables={}; codes={}
def key(d):
    return json.dumps([[round(v,1) for v in r] for r in d['samples']])
seen={}
for code,(d,tilt) in sorted(I.items()):
    k=None
    for kk,rep in seen.items():
        a=I[rep][0]['samples']; b=d['samples']
        if len(a)!=len(b) or len(I[rep][0]['links'])!=len(d['links']): continue
        ok=True
        for ra,rb in zip(a,b):
            for j in range(1,len(ra)):
                tol=0.02 if (j>=3 and (j-3)%3==0) else 0.4
                if abs(ra[j]-rb[j])>tol: ok=False;break
            if not ok: break
        if ok: k=kk;break
    if k is None:
        k=code
        seen[k]=code
        S=[[int(round(r[0]))]+[round(v,2) for v in r[1:3]]+sum([[round(r[3+3*l],4),round(r[4+3*l],2),round(r[5+3*l],2)] for l in range(len(d['links']))],[]) for r in d['samples']]
        tables[code]=dict(max=d['max'],links=len(d['links']),s=S)
    c=d['frame']['c']
    codes[code]=dict(t=seen[k],x=round(c[0],2),z=round(c[1],2),tilt=round(tilt,1),links=d['links'])
json.dump({c:dict(parts=I[c][0]['parts'],links=I[c][0]['links']) for c in I},open('parts.json','w'))
fam=[(110,'71B3550'),(155,'71B7550'),(170,'71T6550'),(95,'71B9550'),(100,'91M2550'),(94,'75T4100')]
L=[]
L.append('/**\n * A Blum pántok valós nyitási pályája – GENERÁLT FÁJL, ne szerkeszd kézzel.\n * Forrás: a Blum hivatalos CAD modelljei (Blum/ mappa zip-jei, „Egyedi termék (3D)”), a pántok külön\n * alkatrészeiből (kar, csésze, csuklókarok) felismert csapokkal felépített síkbeli csuklós mechanizmus,\n * numerikusan megoldva 0°-tól a névleges nyitásszögig. Generálta: scripts/blum-cad/4_kinematika.py.\n *\n * Minta (2°-onként): [θ fok, du, dw, (ry, tx, tz) × csuklókar]\n *  – θ: az ajtó elfordulása; du, dw: a csésze közepének elmozdulása (mm) a csésze keretében\n *    (u az ajtó síkjában a pánt felőli él felé, w előre, az ajtóra merőlegesen);\n *  – ry (rad), tx, tz (mm): a csuklókar helyzete a csészéhez képest a CAD tengelyein, a csésze\n *    közepe körül (three.js: rotation.y = ry).\n * Cikkszámonként: t = a tábla, x / z = a csésze közepe az ajtó belső síkján a CAD keretben (mm),\n * tilt = a csésze síkjának dőlése (szögpánt), fok.\n */')
L.append('export interface HingeKinTable { max: number; links: number; s: number[][] }')
L.append('export const HINGE_KIN_TABLES: Record<string, HingeKinTable> = {')
for k,t in tables.items():
    L.append('  %s: { max: %s, links: %d, s: %s },'%(json.dumps(k),t['max'],t['links'],json.dumps(t['s'],separators=(',',':'))))
L.append('};')
L.append('export const HINGE_KIN_CODE: Record<string, { t: string; x: number; z: number; tilt: number }> = {')
for c,v in codes.items():
    L.append('  %s: { t: %s, x: %s, z: %s, tilt: %s },'%(json.dumps(c),json.dumps(v['t']),v['x'],v['z'],v['tilt']))
L.append('};')
L.append('/** Családi pálya a saját CAD nélküli pántokhoz: névleges szög → minta cikkszám. */')
L.append('export const HINGE_KIN_FAMILY: { angle: number; code: string }[] = %s;'%json.dumps([dict(angle=a,code=c) for a,c in fam if c in codes]).replace('"angle"','angle').replace('"code"','code'))
open(out,'w').write('\n'.join(L)+'\n')
print('tables',list(tables),'codes',len(codes),'bytes',os.path.getsize(out))
