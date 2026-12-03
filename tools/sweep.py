import re,json,requests,concurrent.futures as cf,sys,os
S=requests.Session(); S.headers['User-Agent']='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
a,b=int(sys.argv[1]),int(sys.argv[2])
def one(sid):
    try:
        h=S.get(f'https://www.cricbuzz.com/cricket-series/{sid}/x/squads',timeout=30).text
    except Exception: return sid,None,[]
    t=re.search(r'<title>([^<]+)',h); t=t.group(1) if t else ''
    return sid,t,sorted(set(re.findall(r'squadId\\?":(\d+)',h)))
res={}
with cf.ThreadPoolExecutor(8) as ex:
    for sid,t,ids in ex.map(one,range(a,b)):
        if ids: res[sid]=dict(title=t,squads=ids)
json.dump(res,open(f'sweep_{a}_{b}.json','w'))
print(a,b,len(res))
