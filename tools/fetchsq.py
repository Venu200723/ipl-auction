import json,requests,concurrent.futures as cf,re
S=requests.Session(); S.headers['User-Agent']='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
sw={}
for f in ['sweep_9000_10700.json','sweep_10700_12400.json']: sw.update(json.load(open(f)))
jobs=[(sid,v['title'],q) for sid,v in sw.items() if not re.search(r'women|wbbl|wpl|softball',v['title'],re.I) for q in v['squads']]
print(len(jobs),'squads',flush=True)
def one(j):
    sid,t,q=j
    try: d=S.get(f'https://www.cricbuzz.com/api/cricket-series/series-squads/{sid}/{q}',timeout=30).json()
    except Exception: return []
    return [dict(cbid=p.get('id'),name=p.get('name'),role=p.get('role'),imageId=p.get('imageId'),series=t.split('|')[0].strip(),squad=q) for p in d.get('player',[]) if not p.get('isHeader')]
out=json.load(open('cb_players.json'))
with cf.ThreadPoolExecutor(8) as ex:
    for i,r in enumerate(ex.map(one,jobs)):
        out+=r
        if i%300==0: print(i,len(out),flush=True)
json.dump(out,open('cb_players_all.json','w'))
print('total',len(out),len({p['cbid'] for p in out}))
