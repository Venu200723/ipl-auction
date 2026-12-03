import json,requests,time,re
S=requests.Session(); S.headers['User-Agent']='ipl-auction-game/1.0 (https://github.com/Venu200723/ipl-auction; personal fan project)'
p26=json.load(open('players2026_raw.json')); p27=json.load(open('players2027_stage.json'))
names=sorted(set(p['name'] for p in p26)|set(p['name'] for p in p27))
def q(titles):
    for a in range(8):
        r=S.get('https://en.wikipedia.org/w/api.php',params=dict(action='query',titles='|'.join(titles),redirects=1,prop='pageimages|description',piprop='thumbnail',pithumbsize=320,format='json',formatversion=2),timeout=30)
        if r.status_code==200:
            try: return r.json()
            except: pass
        print('retry',r.status_code,flush=True); time.sleep(5*(a+1))
    raise SystemExit('failed')
def lookup(cands):
    # cands: dict title->name
    res={}
    titles=list(cands)
    for i in range(0,len(titles),50):
        d=q(titles[i:i+50])['query']
        m={}
        for n in d.get('normalized',[]): m[n['to']]=n['from']
        red={}
        for r in d.get('redirects',[]): red[r['to']]=r['from']
        for pg in d.get('pages',[]):
            if pg.get('missing'): continue
            t=pg['title']; src=red.get(t,t); src=m.get(src,src)
            desc=(pg.get('description') or '').lower()
            if 'cricket' not in desc: continue
            res[src]=dict(title=t,desc=pg.get('description'),img=(pg.get('thumbnail') or {}).get('source'))
        time.sleep(1.5)
    return res
out={}
for suffix in ['',' (cricketer)',' (Indian cricketer)',' (Australian cricketer)',' (English cricketer)',' (South African cricketer)',' (New Zealand cricketer)',' (West Indian cricketer)',' (Sri Lankan cricketer)',' (Afghan cricketer)',' (Bangladeshi cricketer)',' (cricketer, born 2000)',' (cricketer, born 2001)',' (cricketer, born 2002)',' (cricketer, born 2003)',' (cricketer, born 2004)',' (cricketer, born 2005)',' (cricketer, born 1999)',' (cricketer, born 1998)',' (cricketer, born 1997)']:
    todo=[n for n in names if n not in out]
    if not todo: break
    cands={n+suffix:n for n in todo}
    r=lookup(cands)
    for t,v in r.items():
        n=cands.get(t)
        if n and n not in out: out[n]=v
    print(repr(suffix),len(out),sum(1 for v in out.values() if v['img']),flush=True)
json.dump(out,open('images.json','w'),indent=0)
