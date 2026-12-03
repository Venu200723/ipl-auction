import re,json,requests,time,concurrent.futures as cf,glob
S=requests.Session(); S.headers['User-Agent']='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
series=set()
for f in glob.glob('*.html'):
    series|=set(re.findall(r'/cricket-series/(\d+)/([a-z0-9-]+)',open(f,errors='ignore').read()))
series={sid:slug for sid,slug in series if 'women' not in slug and 'wbbl' not in slug and 'softball' not in slug}
print(len(series),'series',flush=True)
def squads(item):
    sid,slug=item
    try:
        h=S.get(f'https://www.cricbuzz.com/cricket-series/{sid}/{slug}/squads',timeout=30).text
    except Exception as e: return sid,[]
    ids=sorted(set(re.findall(r'squadId\\?":(\d+)',h)))
    out=[]
    for q in ids:
        try:
            d=S.get(f'https://www.cricbuzz.com/api/cricket-series/series-squads/{sid}/{q}',timeout=30).json()
        except Exception: continue
        for p in d.get('player',[]):
            if p.get('isHeader'): continue
            out.append(dict(cbid=p.get('id'),name=p.get('name'),role=p.get('role'),imageId=p.get('imageId'),series=slug,squad=q))
    return sid,out
allp=[]
with cf.ThreadPoolExecutor(4) as ex:
    for sid,out in ex.map(squads,series.items()):
        allp+=out; print(sid,series[sid],len(out),flush=True)
json.dump(allp,open('cb_players.json','w'))
print('total',len(allp),len({p['cbid'] for p in allp}))
