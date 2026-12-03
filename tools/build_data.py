import json,re
from collections import Counter,defaultdict
p26=json.load(open('players2026_raw.json')); p27=json.load(open('players2027_stage.json')); imgs=json.load(open('images.json'))
ret27=json.load(open('retained2027.json'))
PHOTO=json.load(open('photo_map.json'))
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
def photo(q):
    m=PHOTO.get(q['id'])
    if m: q.update(img=m['img'],imgSource=m['page'],imgCredit=m['src'])
    elif q.get('img'): q['imgCredit']='Wikimedia Commons'

NAT={'India':['indian'],'Australia':['australian'],'England':['english','british'],'New Zealand':['new zealand'],'South Africa':['south african'],
 'West Indies':['west indi','jamaican','trinidad','barbad','guyan','antiguan','vincentian','kittitian','grenad','lucian','dominican'],'Sri Lanka':['sri lankan'],
 'Afghanistan':['afghan'],'Bangladesh':['bangladeshi'],'Ireland':['irish'],'Zimbabwe':['zimbabwean'],'USA':['american'],'UAE':['emirati','uae'],'Nepal':['nepal'],
 'Netherlands':['dutch'],'Canada':['canadian'],'Japan':['japanese'],'Scotland':['scottish'],'Namibia':['namibian']}
ALLNAT=[w for v in NAT.values() for w in v]
def image_for(name,country,dob=None):
    v=imgs.get(name)
    if not v or not v.get('img'): return None
    d=(v.get('desc') or '').lower()
    if re.sub(r'[^a-z]','',name.split()[-1].lower()) not in re.sub(r'[^a-z]','',v['title'].lower()): return None
    mine=NAT.get(country,[])
    if any(w in d for w in mine): ok=True
    elif any(w in d for w in ALLNAT): ok=False
    else: ok = v['title']==name
    if ok and dob:
        y=re.search(r'born (\d{4})',d)
        if y and y.group(1)!=dob[-4:]: ok=False
    if not ok: return None
    url=v['img'].split('?')[0].replace('https://thumb.wikimedia.org/','https://upload.wikimedia.org/')
    return dict(img=url,imgSource='https://en.wikipedia.org/wiki/'+v['title'].replace(' ','_'))
def style26(p):
    b=p['bowl'].lower()
    return ', '.join(x for x in [p['bat'], p['bowl'].title().replace('Arm ','arm ') if p['bowl'] else ''] if x)
# ---------- 2026 ----------
SRC26='https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf'
players=[]
for p in p26:
    q=dict(id='26-%d'%p['sr'],name=p['name'],country=p['country'],overseas=p['country']!='India',role=p['role'],style=style26(p),status=p['status'],
           set=p['set'],setNo=p['setNo'],base=p['base'],prevTeam=p['prevTeam'],listNo=p['sr'])
    im=image_for(p['name'],p['country'],p['dob'])
    if im: q.update(im)
    photo(q)
    players.append(q)
purse26={'CSK':(4340,16,4),'DC':(2180,17,3),'GT':(1290,20,4),'KKR':(6430,12,2),'LSG':(2295,19,4),'MI':(275,20,7),'PBKS':(1150,21,6),'RCB':(1640,17,6),'RR':(1605,16,7),'SRH':(2550,15,6)}
ed26=dict(id='2026',title='TATA IPL 2026 Player Auction (Abu Dhabi, 16 Dec 2025)',
  teams={k:dict(purse=v[0],count=v[1],overseas=v[2],retained=[]) for k,v in purse26.items()},
  players=players,
  sources=[dict(what='Player list, sets, roles, capped status and reserve (base) prices',url=SRC26,note='Official BCCI/IPL auction list PDF (version 15.12.25, 369 players incl. late additions)'),
           dict(what='Remaining purse, squad size and overseas count after retentions',url='https://www.iplt20.com/news/article/tata-ipl-2026-player-retentions-announced',note='IPL media advisory, 15 Nov 2025')])
json.dump(ed26,open('../site/data/ipl2026.json','w'),separators=(',',':'),ensure_ascii=False)
# ---------- 2027 ----------
MAN={'Avesh Khan':('BOWLER','RHB, Right arm Fast Medium'),'Ben Stokes':('ALL-ROUNDER','LHB, Right arm Fast Medium'),'David Warner':('BATTER','LHB'),
 'Mahli Beardman':('BOWLER','Right arm Fast'),'Sam Billings':('WICKETKEEPER','RHB'),'Sonny Baker':('BOWLER','Right arm Fast'),'Trent Boult':('BOWLER','Left arm Fast Medium'),
 "Will O'Rourke":('BOWLER','Right arm Fast'),'Shimron Hetmyer':('BATTER','LHB'),'Allah Mohammad Ghazanfar':('BOWLER','Right arm Off Spin'),'David Wiese':('ALL-ROUNDER','RHB, Right arm Medium Fast'),
 'Rassie van der Dussen':('BATTER','RHB'),'Jayden Seales':('BOWLER','Right arm Fast'),'Keemo Paul':('ALL-ROUNDER','RHB, Right arm Fast Medium'),'Matthew Forde':('BOWLER','Right arm Fast Medium'),
 'Mohammad Nabi':('ALL-ROUNDER','RHB, Right arm Off Spin'),'Chris Lynn':('BATTER','RHB'),'Matthew Kuhnemann':('BOWLER','Left arm Orthodox Spin'),'Scott Boland':('BOWLER','Right arm Fast Medium'),
 'Tymal Mills':('BOWLER','Left arm Fast'),'Jaydev Unadkat':('BOWLER','Left arm Medium Fast'),'Tushar Deshpande':('BOWLER','Right arm Medium Fast'),'Blair Tickner':('BOWLER','Right arm Fast Medium'),
 'Matthew Fisher':('BOWLER','Right arm Fast Medium'),'Duan Jansen':('ALL-ROUNDER','RHB, Left arm Fast'),'Marques Ackerman':('BATTER','RHB'),'Matthew Breetzke':('BATTER','RHB'),
 'Ottneil Baartman':('BOWLER','Right arm Fast Medium'),'Dushmantha Chameera':('BOWLER','Right arm Fast'),'Sonal Dinusha':('ALL-ROUNDER','LHB, Left arm Orthodox Spin'),'Andre Fletcher':('BATTER','RHB'),
 'John Campbell':('BATTER','LHB'),'Newman Nyamhuri':('BOWLER','Left arm Fast Medium'),'Mayank Agarwal':('BATTER','RHB'),'Umran Malik':('BOWLER','Right arm Fast'),
 'Aaryavir Sehwag':('BATTER','RHB'),'Mohit Ulva':('BOWLER','Right arm Medium'),'Kavyan Patel':('BATTER',''),'Lloyd Pope':('BOWLER','Right arm Leg Spin'),'Benjamin Ito-Davis':(None,'')}
SPIN=re.compile(r'spin|orthodox|chinaman|wrist',re.I)
pl=[]
AVAIL={'Bevon Jacobs':'Available for 10% of the season','Jhye Richardson':'Available for 50% of the season','Lloyd Pope':'Available for 50% of the season','Sam Billings':'Available for 80% of the season'}
WITHDRAWN={'Scott Boland'}
for i,p in enumerate(p27):
    if p['name'] in WITHDRAWN: continue
    if 'role' in p:
        role=p['role']; style=', '.join(x for x in [p.get('bat'),(p.get('bowl') or '').title().replace('Arm ','arm ')] if x); rs='IPL 2026 official auction list'
    else:
        role,style=MAN[p['name']]; rs='Public player profiles (not in the IPL 2026 list)'
    if p['country']=='Japan': status='Associate'
    elif p['base']>=75: status='Capped'
    else: status='Uncapped'
    pl.append(dict(id='27-%d'%(i+1),name=p['name'],country=p['country'],overseas=p['country']!='India',role=role,style=style,status=status,base=p['base'],roleSource=rs,
        priceNote='Base price as reported from the IPL 2027 auction register (ipl.com, Cricket Addictor, Sportstar, India Today). Official final list due 4 Dec 2026.'))
    if p['name'] in AVAIL: pl[-1]['avail']=AVAIL[p['name']]
    im=image_for(p['name'],p['country'])
    if im: pl[-1].update(im)
    photo(pl[-1])
# provisional sets, IPL-style: capped BA/AL/WK/FA/SP by base price, then uncapped
def code(p):
    r=p['role']
    if r=='BATTER': c='BA'
    elif r=='ALL-ROUNDER': c='AL'
    elif r=='WICKETKEEPER': c='WK'
    elif r=='BOWLER': c='SP' if SPIN.search(p['style'] or '') else 'FA'
    else: c='AL'
    return ('U' if p['status']!='Capped' else '')+c
groups=defaultdict(list)
for p in pl: groups[code(p)].append(p)
for g in groups.values(): g.sort(key=lambda p:-p['base'])
sets=[];n=0
for rnd in range(10):
    for c in ['BA','AL','WK','FA','SP']:
        g=groups.get(c,[])[rnd*8:(rnd+1)*8]
        if g: sets.append((f'{c}{rnd+1}',g))
for c in ['UBA','UAL','UWK','UFA','USP']:
    if groups.get(c): sets.append((c+'1',groups[c]))
for k,(name,g) in enumerate(sets):
    for p in g: p['set']=name; p['setNo']=k+1
assert all('set' in p for p in pl)
teams27={}
purse27={'CSK':2805,'DC':3950,'GT':875,'KKR':4165,'LSG':4745,'MI':3025,'PBKS':1860,'RCB':1415,'RR':2705,'SRH':4015}
for k,v in ret27.items():
    teams27[k]=dict(purse=purse27[k],count=len(v),overseas=sum(x['overseas'] for x in v),retained=[dict(name=x['name'],overseas=x['overseas'],**({'img':PHOTO['r-'+slug(x['name'])]['img']} if 'r-'+slug(x['name']) in PHOTO else {})) for x in v])
ed27=dict(id='2027',title='TATA IPL 2027 Player Auction register (Goa, 16 Dec 2026) – players with reported base prices',teams=teams27,players=sorted(pl,key=lambda p:(p['setNo'],-p['base'])),
  sources=[dict(what='Register size, salary cap available after retentions (MI updated to Rs 30.25 cr after a later trade)',url='https://www.iplt20.com/news/article/1-220-players-feature-on-auction-register-for-tata-ipl-2027-player-auction',note='IPL media advisory, 25 Nov 2026'),
           dict(what='Retained squads (names, overseas, traded)',url='https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced',note='IPL media advisory, 18 Nov 2026'),
           dict(what='Base prices of registered players (Rs 2 cr to Rs 30 lakh)',url='https://www.ipl.com/cricket/news/ipl-2027-auction-base-price-list-full-players-list-from-2-crore-to-30-lakh/',note='ipl.com (not the official IPL site), 29 Nov 2026'),
           dict(what='Base prices cross-check',url='https://cricketaddictor.com/cricket-news/ipl-2027-full-list-of-registered-players-ben-stokes-and-shai-hope-among-big-names-466419/',note='Cricket Addictor, 25 Nov 2026'),
           dict(what='Capped Indian players and base prices cross-check',url='https://sportstar.thehindu.com/cricket/ipl/ipl-auction-2027-player-register-capped-overseas-associate-full-list/article71741399.ece',note='Sportstar'),
           dict(what='Per-player base prices, Scott Boland withdrawal, part-season availability',url='https://sportstralia.com.au/cricket/ipl-2027-auction-player-list/',note='Sportstralia (citing Sky Sports)'),
           dict(what='Rs 2 cr list cross-check',url='https://www.indiatoday.in/sports/cricket/story/ipl-2027-auction-ben-stokes-aaryavir-sehwag-david-warner-3046174-2026-11-24',note='India Today, 24 Nov 2026')])
json.dump(ed27,open('../site/data/ipl2027.json','w'),separators=(',',':'),ensure_ascii=False)
idx=dict(editions=[
 dict(id='2027',file='ipl2027.json',label=f'IPL 2027 auction (latest) – {len(pl)} registered players with reported base prices',
      note=f'Real retained squads and official remaining purses after the 17 Nov 2026 retentions. Base prices are as reported by the media from the 1,220-player register; the official final list and sets come out on 4 Dec 2026, so the sets here are arranged by us in the IPL style. {sum(1 for p in pl if p.get("img"))} players have photos.'),
 dict(id='2026',file='ipl2026.json',label=f'IPL 2026 auction (official list) – {len(players)} players with official sets',
      note=f'The complete official BCCI auction list for the 16 Dec 2025 auction: official sets, roles and base prices, and the real purses after the 2026 retentions. {sum(1 for p in players if p.get("img"))} players have photos.')])
json.dump(idx,open('../site/data/index.json','w'),indent=1,ensure_ascii=False)
print('2026',len(players),'imgs',sum(1 for p in players if p.get('img')))
print('2027',len(pl),'imgs',sum(1 for p in pl if p.get('img')),[ (s,len(g)) for s,g in sets])
print(Counter(p['status'] for p in pl))
