import json,requests,time
S=requests.Session(); S.headers['User-Agent']='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
teams=['chennai-super-kings','mumbai-indians','royal-challengers-bengaluru','kolkata-knight-riders','sunrisers-hyderabad','rajasthan-royals','delhi-capitals','punjab-kings','lucknow-super-giants','gujarat-titans']
out=[]
for y in range(2027,2007,-1):
    n=0
    for t in teams:
        try: d=S.get(f'https://www.iplt20.com/api/bff/cms/teams/{t}',params=dict(tab='squad',season=y),timeout=30).json()
        except Exception as e: print('err',t,y,e); continue
        for p in (d.get('data') or {}).get('squad',{}).get('players',[]) or []:
            out.append(dict(season=y,team=t,externalId=p.get('externalId'),name=p.get('name'),country=p.get('country'),role=p.get('role'),slug=p.get('slug'),img=p.get('imageUrl'))); n+=1
        time.sleep(0.3)
    print(y,n,flush=True)
json.dump(out,open('ipl_squads_all.json','w'),indent=0)
