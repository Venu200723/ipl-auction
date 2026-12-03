import json,glob,collections,statistics
from dream11 import match_points,score
SEASONS={'2024':1,'2025':2,'2026':3}
per=collections.defaultdict(list)  # id -> list of (season, counter)
app=collections.defaultdict(set)   # id -> {(season,team)}
for f in glob.glob('ipl/*.json'):
    d=json.load(open(f)); s=str(d['info']['season'])
    if s not in SEASONS: continue
    pts,teams=match_points(d)
    for pid,c in pts.items():
        if c['played']: per[pid].append((s,dict(c))); app[pid].add((s,teams[pid]))
json.dump({'per':per,'app':{k:sorted(v) for k,v in app.items()}},open('ipl_2024_26_raw.json','w'))
print(len(per),'players with IPL 2024-26 appearances')
