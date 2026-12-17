import json,os,sys,zipfile,collections
exec(open('choose.py').read().split("for code,mode in T.items():")[0].replace("T=json.loads","T0=json.loads"))
CODES="Z30N000S.04 Z30M000S.04 Z30K000S Z30C000S Z30D000S ZB7N000S ZB7M000S ZB7K000S ZB7C000S ZB7F000S ZB4M000S ZB4K000S ZF7N7002 ZF7M7002 ZF7K7002 ZF7C7002 ZSF.35A2 ZF4.1002".split()
O=OUT+'fix/'; os.makedirs(O,exist_ok=True); man={}
for code in CODES:
    I=[];seen=set()
    for z,n in files(code):
        if n in seen: continue
        seen.add(n); i=info(z,n); b=i['bb']; i['cx']=(b[0]+b[1])/2; I.append(i)
    if not I: print('MISSING',code); continue
    neg=[i for i in I if i['cx']<0] or I
    cnt=collections.Counter(tuple(round(v) for v in i['bb']) for i in neg)
    best=cnt.most_common(1)[0][0]
    cand=[i for i in neg if tuple(round(v) for v in i['bb'])==best]
    cand.sort(key=lambda i:abs(i['c']-0.1135))
    p=cand[0]
    open(O+code+'.dae','wb').write(zipfile.ZipFile(B+p['z']).read(p['n']))
    man[code]=dict(mode='fix',src=p['n'].strip(),bb=[round(v,1) for v in p['bb']],n=len(I))
    print(code,p['n'].strip(),man[code]['bb'],len(I),len(cand))
json.dump(man,open(O+'manifest.json','w'),indent=0)
