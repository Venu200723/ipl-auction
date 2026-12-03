import json,os,re,requests,concurrent.futures as cf,hashlib
from PIL import Image
from match_ipl import find
from match_cb import find_cb
S=requests.Session(); S.headers['User-Agent']='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
OUT='../site/assets/players'; os.makedirs(OUT,exist_ok=True)
CACHE='imgcache'; os.makedirs(CACHE,exist_ok=True)
SQ=json.load(open('ipl/ipl_squads_all.json'))
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
jobs={}; mapping={}
def plan(stem,name,country,wikiimg=None):
    c=[]
    m,how=find(name,country)
    if m:
        for q in sorted([q for q in SQ if q['externalId']==m['externalId']],key=lambda q:-q['season']):
            c.append((q['img'],'IPL official headshot',f"https://www.iplt20.com/players/{m['slug']}",f"{m['name']} / {m['country']} ({how}, {q['season']} {q['team']})"))
    r=find_cb(name,country)
    if isinstance(r,dict):
        c.append((f"https://static.cricbuzz.com/a/img/v1/300x300/i1/c{r['imageId']}/i.jpg",'Cricbuzz',f"https://www.cricbuzz.com/profiles/{r['cbid']}/{slug(name)}",f"cb {r['cbid']} {r['series']}"))
    if wikiimg: c.append((wikiimg[0],'Wikimedia Commons',wikiimg[1],'wikipedia'))
    seen=set(); c=[x for x in c if not (x[0] in seen or seen.add(x[0]))]
    if c: jobs[stem]=c
for f in ['ipl2027.json','ipl2026.json']:
    d=json.load(open('../site/data/'+f))
    for p in d['players']:
        w=(p['img'],p['imgSource']) if p.get('img') and 'wikimedia' in p['img'] else None
        plan(p['id'],p['name'],p['country'],w)
for t,v in json.load(open('retained2027.json')).items():
    for x in v: plan('r-'+slug(x['name']),x['name'],None)
print('planned',len(jobs),flush=True)
def fetch1(c,out):
    url,src,page,info=c
    cp=f"{CACHE}/{hashlib.md5(url.encode()).hexdigest()}"
    try:
        if os.path.exists(cp+'.bad'): return False
        if not os.path.exists(cp):
            r=S.get(url,timeout=60); ct=r.headers.get('content-type','')
            if r.status_code!=200 or not ct.startswith('image') or 'svg' in ct or r.content[:1]==b'<':
                open(cp+'.bad','w').write(f'{r.status_code} {ct}'); return False
            open(cp,'wb').write(r.content)
        if open(cp,'rb').read(1)==b'<': return False
        im=Image.open(cp); im.load()
        im=im.convert('RGBA') if im.mode in ('RGBA','LA','P') else im.convert('RGB')
        w,h=im.size
        if src=='IPL official headshot': im=im.crop((int(w*.17),0,int(w*.83),int(h*.77)))
        im.thumbnail((300,350)); im.save(out,'WEBP',quality=72,method=6)
        return True
    except Exception as e:
        return False
def fetch(item):
    stem,cands=item; out=f'{OUT}/{stem}.webp'
    for i,c in enumerate(cands):
        if fetch1(c,out): return stem,i
    return stem,None
fails=[]
with cf.ThreadPoolExecutor(6) as ex:
    for stem,i in ex.map(fetch,jobs.items()):
        if i is None: fails.append(stem); continue
        c=jobs[stem][i]; mapping[stem]=dict(img=f'assets/players/{stem}.webp',src=c[1],page=c[2],match=c[3])
json.dump(mapping,open('photo_map.json','w'),indent=0)
from collections import Counter
print('ok',len(mapping),'fail',len(fails),fails[:30]); print(Counter(v['src'] for v in mapping.values()))
