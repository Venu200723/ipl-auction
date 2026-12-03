import json,os,re,sys,statistics,collections,concurrent.futures as cf
sys.path.insert(0,os.path.abspath('stats'))
os.chdir('stats'); import fstats; os.chdir('..')
from match_ipl import find
import imgpipe
SQ=json.load(open('ipl/ipl_squads_all.json'))
SITE='../site/data/'
TEAMS=['CSK','MI','RCB','KKR','SRH','RR','DC','PBKS','LSG','GT']
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
ROLE={'batsman':'BATTER','batter':'BATTER','bowler':'BOWLER','all-rounder':'ALL-ROUNDER','allrounder':'ALL-ROUNDER','wicketkeeper':'WICKETKEEPER','wicket-keeper':'WICKETKEEPER','wicketkeeper batter':'WICKETKEEPER'}
SETNAME={'M':'Marquee','BA':'Capped batters','AL':'Capped all-rounders','WK':'Capped wicketkeepers','FA':'Capped fast bowlers','SP':'Capped spinners',
 'UBA':'Uncapped batters','UAL':'Uncapped all-rounders','UWK':'Uncapped wicketkeepers','UFA':'Uncapped fast bowlers','USP':'Uncapped spinners','AC':'Accelerated'}
def setname(code):
    m=re.match(r'([A-Z]+)(\d+)',code or '')
    return f"{SETNAME.get(m.group(1),m.group(1))} {m.group(2)}" if m else (code or '')
def ipl_info(name,country):
    m,how=find(name,country)
    if not m: return None,set()
    rows=[q for q in SQ if q['externalId']==m['externalId']]
    return m,{(str(q['season']),q['team']) for q in rows}
# role medians from regular IPL players
def calibrate():
    by=collections.defaultdict(list)
    for p in SQ:
        if p['season']!=2026: continue
        r=ROLE.get(p['role'].lower())
        pid,how=fstats.resolve(p['name'],p['country'],{(str(p['season']),p['team'])})
        if not pid or not r: continue
        W,P,per,ipl,oth,seas=fstats.rating(pid,r)
        if sum(ipl.values())>=10: by[r].append(sum(sum(v) for v in seas.values())/sum(len(v) for v in seas.values()))
    for r,v in by.items(): fstats.BASES[r]=round(statistics.median(v),1)
    fstats.BASES['WICKETKEEPER']=fstats.BASES['BATTER']
    print('role medians (IPL 2024-26 regulars):',fstats.BASES,{r:len(v) for r,v in by.items()})
calibrate()
FPSTAT=collections.Counter()
def fp(name,country,role):
    m,hint=ipl_info(name,country)
    r=fstats.player_fp(name,country,role,hint or None)
    FPSTAT['est' if r.get('e') else 'ipl' if r.get('n') else 'other']+=1
    r.pop('cs',None); r.pop('how',None); return r
def role_of(name,country=None,fallback='BATTER'):
    m,_=find(name,country)
    if m and ROLE.get(m['role'].lower()): return ROLE[m['role'].lower()]
    return fallback
# ---------------- images ----------------
PHOTO=json.load(open('photo_map.json'))
jobs={}
def want_img(stem,name,country):
    if stem in PHOTO and os.path.exists('../site/'+PHOTO[stem]['img']): return
    c=imgpipe.plan(name,country)
    if c: jobs[stem]=c
def run_imgs():
    print('fetching',len(jobs),'images',flush=True)
    with cf.ThreadPoolExecutor(8) as ex:
        for stem,res in zip(jobs,ex.map(lambda kv: imgpipe.get(*kv),jobs.items())):
            if res: PHOTO[stem]=res
    json.dump(PHOTO,open('photo_map.json','w'),indent=0)
import hashlib
PLACEHOLDER={open('mega/placeholder_md5.txt').read().strip()}
SKIP={'25-341'}   # second 'Akash Singh' (Arunachal WK, b.1995) - not the LSG pacer; no reliable photo/stats match
def img_fields(stem):
    x=PHOTO.get(stem)
    if stem in SKIP: return {}
    if x and os.path.exists('../site/'+x['img']) and hashlib.md5(open('../site/'+x['img'],'rb').read()).hexdigest() in PLACEHOLDER:
        os.remove('../site/'+x['img']); PHOTO.pop(stem,None); return {}
    return dict(img=x['img'],imgSource=x['page'],imgCredit=x['src']) if x else {}
# ---------------- 2025 mega ----------------
raw=json.load(open('mega/players2025_raw.json'))
for p in raw: want_img(f"25-{p['sr']}",p['name'],p['country'])
ret25={}
for line in open('mega/ret25.txt'):
    head,rest=line.strip().split(': ',1); t,purse,rtm,unc=head.split('|')
    pl=[]
    for x in rest.split(', '):
        n,price=x.split('='); os_=n.startswith('*'); n=n.lstrip('*')
        pl.append(dict(name=n,overseas=os_,price=int(price)))
    ret25[t]=dict(purse=int(purse),rtm=int(rtm),rtmUncappedOnly=unc=='1',retained=pl)
ret26={}
for line in open('mega/ret26.txt'):
    t,rest=line.strip().split(': ',1)
    ret26[t]=[dict(name=re.sub(r'\s*\(T\)','',x).lstrip('*').strip(),overseas=x.startswith('*'),traded='(T)' in x) for x in rest.split(', ')]
for t,v in list(ret25.items()):
    for x in v['retained']: want_img('r-'+slug(x['name']),x['name'],None)
for t,v in ret26.items():
    for x in v: want_img('r-'+slug(x['name']),x['name'],None)
run_imgs()
def enrich_ret(x):
    x['role']=x.get('role') or role_of(x['name'])
    x.update({k:v for k,v in img_fields('r-'+slug(x['name'])).items() if k=='img'})
    x['fp']=fp(x['name'],None,x['role'])
    return x
players=[]
for p in raw:
    style=', '.join(filter(None,[p['bat'],p['bowl'].title().replace('Arm','arm') if p['bowl'] else '']))
    q=dict(id=f"25-{p['sr']}",name=p['name'],country=p['country'],overseas=p['country']!='India',role=p['role'],style=style,status=p['status'],
           set=p['set'],setNo=p['setNo'],setName=setname(p['set']),base=p['base'],listNo=p['sr'],prevTeam=p['team24'] or '',rtm=p['rtm'] or '')
    q.update(img_fields(q['id'])); q['fp']=fp(p['name'],p['country'],p['role']) if q['id'] not in SKIP else dict(r=round(fstats.BASES[p['role']]*.6,1),sd=14,e=1,src='Estimate: no IPL/T20 data matched (role baseline)')
    players.append(q)
teams={}
for t in TEAMS:
    v=ret25[t]; rl=[enrich_ret(dict(x)) for x in v['retained']]
    teams[t]=dict(purse=v['purse'],count=len(rl),overseas=sum(x['overseas'] for x in rl),retained=rl,rtm=v['rtm'],rtmUncappedOnly=v['rtmUncappedOnly'])
ed25=dict(id='2025',title='TATA IPL 2025 Mega Auction (Jeddah, 24-25 Nov 2024) – official final list with RTM',mega=True,freshPurse=12000,
  teams=teams,players=players,sources=[
  dict(what='Player list, set numbers, sets, roles, capped status, 2024 team, reserve (base) prices and franchise RTM eligibility',url='https://www.iplt20.com/cms/files/jot2qw8s50z1/6E2lO7kLr5D84oVOWK5ObY/528abc7f4c308e5454e22988a2081107/IPL_2025_Auction_List_Nov_19.pdf',note='Official "TATA IPL 2025 Auction List with RTM – 19.11.24" PDF (574 players announced 15 Nov 2024 plus 3 late additions = 577 rows)'),
  dict(what='Announcement: 574 players, 366 Indian / 208 overseas, 204 slots (70 overseas), INR 2 Cr top reserve price',url='https://www.iplt20.com/news/article/tata-ipl-2025-player-auction-list-announced',note='IPL media advisory, 15 Nov 2024'),
  dict(what='Retained players, retention prices and remaining purse per team',url='https://www.iplt20.com/cms/files/jot2qw8s50z1/7a6GEXbjtPPPsKin7AJNcm/8aa5d3365eb6f019ab8226f42713095e/IPL-2025-Retained-Players.pdf',note='Official IPL 2025 Retained Players PDF; announcement https://www.iplt20.com/news/article/tata-ipl-2025-player-retentions-list-announced'),
  dict(what='RTM cards left per team (PBKS 4, RCB 3, DC 2, CSK/GT/LSG/MI/SRH 1, KKR/RR 0; MI and SRH RTM usable only on an uncapped player)',url='https://www.timesnownews.com/sports/cricket/ipl-retentions-2025-purse-remaining-and-rtms-card-available-for-all-10-teams-in-mega-auction-article-114817137',note='Derived from the retention rules (6 retention/RTM slots, max 5 capped) and reported on 31 Oct 2024'),
  dict(what='Fantasy points: ball-by-ball data for IPL 2024-2026 and other T20s',url='https://cricsheet.org/downloads/',note='Cricsheet (open data); scored with Dream11-style T20 points'),
])
json.dump(ed25,open(SITE+'ipl2025.json','w'),separators=(',',':'))
# ---------------- 2026 / 2027 ----------------
for f,retsrc in [('ipl2026.json',ret26),('ipl2027.json',None)]:
    d=json.load(open(SITE+f))
    for p in d['players']:
        p['setName']=setname(p.get('set'))
        p['fp']=fp(p['name'],p['country'],p.get('role') or 'BATTER')
    for t,v in d['teams'].items():
        if retsrc: v['retained']=[dict(name=x['name'],overseas=x['overseas']) for x in retsrc[t]]
        v['retained']=[enrich_ret(x) for x in v['retained']]
        v.setdefault('rtm',0)
    if not any(s['url'].startswith('https://cricsheet') for s in d['sources']):
        d['sources'].append(dict(what='Fantasy points: ball-by-ball data for IPL 2024-2026 and other T20s',url='https://cricsheet.org/downloads/',note='Cricsheet (open data); scored with Dream11-style T20 points'))
    if f=='ipl2026.json' and not any('retained players' in s['what'] for s in d['sources']):
        d['sources'].append(dict(what='Names of the 173 retained players',url='https://www.iplt20.com/news/article/tata-ipl-2026-player-retentions-announced',note='IPL media advisory, 15 Nov 2025'))
    json.dump(d,open(SITE+f,'w'),separators=(',',':'))
json.dump(PHOTO,open('photo_map.json','w'),indent=0)
print('fp sources',FPSTAT)
nimg=sum(1 for p in players if p.get('img')); print('mega photos',nimg,'/',len(players))
print('mega retained photos',sum(1 for t in teams.values() for x in t['retained'] if x.get('img')),'/',sum(len(t['retained']) for t in teams.values()))
