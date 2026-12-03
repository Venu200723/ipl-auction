import json,glob,collections,csv,re,unicodedata,statistics,os,pickle
from dream11 import match_points,score
COMPS={'ipl':'IPL','t20s':'T20I','sma':'SMAT','sat':'SA20','bbl':'BBL','ilt':'ILT20','cpl':'CPL','ntb':'T20 Blast','mlc':'MLC'}
SW={'2024':1,'2025':2,'2026':3}
CACHE='fstats.pkl'
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower().replace('-',' ').replace('.',' ').replace("'",'')
    return re.sub(r'[^a-z ]','',s).split()
def load():
    if os.path.exists(CACHE): return pickle.load(open(CACHE,'rb'))
    mt=collections.defaultdict(list)   # id -> [(comp, season, counter, team)]
    for comp in COMPS:
        for f in glob.glob(f'{comp}/*.json'):
            d=json.load(open(f)); i=d['info']
            if i.get('gender')!='male' or i.get('match_type')!='T20' and comp!='ipl': continue
            date=i['dates'][0]
            if date<'2024-01-01': continue
            s=date[:4] if comp!='ipl' else str(i['season'])[:4]
            if s not in SW: continue
            pts,teams=match_points(d)
            for pid,c in pts.items():
                if c['played']: mt[pid].append((comp,s,dict(c),teams[pid]))
    names=collections.defaultdict(set); uniq={}
    for r in csv.DictReader(open('people.csv')):
        names[r['identifier']].update([r['name'],r['unique_name']]); uniq[r['identifier']]=r['unique_name']
    for r in csv.reader(open('names.csv')):
        if r[0]!='identifier': names[r[0]].add(r[1])
    out=(dict(mt),{k:v for k,v in names.items() if k in mt},uniq)
    pickle.dump(out,open(CACHE,'wb')); return out
MT,NAMES,UNIQ=load()
full=collections.defaultdict(set); init=collections.defaultdict(set)
for pid,ns in NAMES.items():
    for n in ns:
        t=norm(n)
        if not t: continue
        full[' '.join(t)].add(pid)
        init[(t[0][0],t[-1])].add(pid)
def t20i_team(pid): return {m[3] for m in MT[pid] if m[0]=='t20s'}
def tslug(t): return re.sub(r'[^a-z0-9]+','-',t.lower()).strip('-').replace('bangalore','bengaluru')
def ipl_seasons(pid): return {(m[1],tslug(m[3])) for m in MT[pid] if m[0]=='ipl'}
CTRY={'United States of America':'USA','U.S.A.':'USA','United Arab Emirates':'UAE'}
def okc(pid,country):
    if not country: return True
    tt=t20i_team(pid)
    if tt and country not in {CTRY.get(x,x) for x in tt}: return False
    if country!='India' and any(m[0]=='sma' for m in MT[pid]): return False
    return True
ALIAS={'Syed Khaleel Ahmed':'Khaleel Ahmed','Md Shami':'Mohammed Shami','Mohammad Shami':'Mohammed Shami','Mohammad Siraj':'Mohammed Siraj','Allah Ghazanfar':'AM Ghazanfar','Allah Mohammad Ghazanfar':'AM Ghazanfar',
 'Vaibhav Suryavanshi':'V Suryavanshi','Yashaswi Jaiswal':'Yashasvi Jaiswal','Tilak Verma':'Tilak Varma','Lhuan-Dre Pretorious':'Lhuan-dre Pretorius','Smaran Ravichandaran':'R Smaran','Gurnoor Singh Brar':'Gurnoor Brar',
 'Harnoor Pannu':'Harnoor Singh','Pyla Avinash':'P Avinash','Vyshak Vijaykumar':'Vijaykumar Vyshak','Raj Angad Bawa':'RA Bawa','Mohd. Arshad Khan':'Arshad Khan','R. Sai Kishore':'R Sai Kishore','T. Natarajan':'T Natarajan',
 'Abhishek Porel':'Abishek Porel','Mayank Agarawal':'Mayank Agarwal','K.S Bharat':'KS Bharat','Shahbaz Ahamad':'Shahbaz Ahmed','Gus Atkinson':'AAP Atkinson','Rasikh Dar':'Rasikh Salam','Smaran Ravichandran':'R Smaran','Yudhvir Charak':'Yudhvir Singh','Varun Chakaravarthy':'CV Varun','Nitish Kumar Reddy':'Nithish Kumar Reddy','Vaibhav Sooryavanshi':'V Suryavanshi','Mehidy Hasan Miraz':'Mehidy Hasan','Kamindu Mendis':'PHKD Mendis','Digvesh Rathi':'DS Rathi','Mitch Owen':'Mitchell Owen','Naveen Ul Haq':'Naveen-ul-Haq','Mujeeb Rahman':'Mujeeb Ur Rahman','Lungisani Ngidi':'Lungi Ngidi','Kumar Kartikeya Singh':'Kumar Kartikeya'}
def resolve(name,country=None,ipl_hint=None):
    """ipl_hint: set of (season, team full name) from IPL squads, used to disambiguate."""
    for n in [ALIAS.get(name),name]:
        if not n: continue
        t=norm(n); c={p for p in full.get(' '.join(t),set()) if okc(p,country)}
        if len(c)==1: return c.pop(),'name'
        if len(c)>1 and ipl_hint:
            c2=[p for p in c if ipl_seasons(p)&ipl_hint]
            if len(c2)==1: return c2[0],'name+team'
    t=norm(ALIAS.get(name,name))
    if len(t)<2: return None,None
    c={p for p in init.get((t[0][0],t[-1]),set()) if okc(p,country)}
    # require first-name compat: cricsheet unique names are initials ("V Kohli"); accept if any full name variant starts with the same first token or is an initial form
    def compat(p):
        for n in NAMES[p]:
            u=norm(n)
            if u[-1]!=t[-1]: continue
            if u[0]==t[0] or (len(u[0])<=3 and u[0][0]==t[0][0] and len(u)==2): return True
        return False
    c={p for p in c if compat(p)}
    if ipl_hint:
        c2=[p for p in c if ipl_seasons(p)&ipl_hint]
        if len(c2)==1: return c2[0],'initials+team'
        if len(c2)>1: return None,'ambig'
        p=by_team(name,ipl_hint)
        if p: return p,'team+surname'
    if ipl_hint:
        p=by_team(name,ipl_hint)
        if p: return p,'team+surname'
    if len(c)==1:
        p=next(iter(c))
        # without a team cross-check only accept internationals/IPL players (domestic-only initials matches are too risky)
        if country and country!='India' or any(m[0]=='ipl' for m in MT[p]): return p,'initials'
    return None,('ambig' if len(c)>1 else None)
import difflib
BYST=collections.defaultdict(set)
for _pid,_ms in MT.items():
    for _m in _ms:
        if _m[0]=='ipl': BYST[(_m[1],tslug(_m[3]))].add(_pid)
def _sim(a,b): return a==b or (len(a)>=4 and len(b)>=4 and difflib.SequenceMatcher(None,a,b).ratio()>=0.85)
def by_team(name,hint):
    t=[x for x in norm(ALIAS.get(name,name)) if len(x)>2]
    if not t: return None
    cands=set().union(*[BYST.get(h,set()) for h in hint]) if hint else set()
    good=[]
    for pid in cands:
        toks={x for n in NAMES.get(pid,()) for x in norm(n) if len(x)>2}
        sur=any(_sim(t[-1],x) for x in toks)
        other=sum(1 for y in t[:-1] if any(_sim(y,x) for x in toks))
        if (sur and (other or len(t)==1)) or (other>=1 and len(t)>=2 and any(_sim(t[0],x) for x in toks) and sur is False and len(t)==2 and False):
            good.append(pid)
    if len(good)!=1:
        # surname-only or first-name-only within the same team-season, if unique
        good=[pid for pid in cands if any(_sim(t[-1],x) for x in {x for n in NAMES.get(pid,()) for x in norm(n) if len(x)>2})]
    return good[0] if len(good)==1 else None
BASE=None
def rating(pid,role):
    """weighted mean Dream11 points per match; IPL seasons weighted 2026:3, 2025:2, 2024:1; other T20s at half weight and x0.9"""
    W=P=0; ipl=collections.Counter(); oth=collections.Counter(); per=[]; seas=collections.defaultdict(list)
    for comp,s,c,team in MT[pid]:
        p=score(collections.Counter(c),role); w=SW[s]*(1 if comp=='ipl' else .35 if comp=='sma' else .5); f=1 if comp=='ipl' else .75 if comp=='sma' else .9
        W+=w; P+=w*p*f; per.append(p*f)
        (ipl if comp=='ipl' else oth)[s]+=1
        if comp=='ipl': seas[s].append(p)
    return W,P,per,ipl,oth,seas
def player_fp(name,country,role,ipl_hint=None):
    pid,how=resolve(name,country,ipl_hint)
    base=BASES.get(role or 'BATTER',25)
    if not pid: return dict(r=round(base*.6,1),sd=14,e=1,src='Estimate: no IPL/T20 data matched (role baseline)')
    W,P,per,ipl,oth,seas=rating(pid,role)
    K=8
    r=(P+K*base*.6)/(W+K)
    sd=statistics.pstdev(per) if len(per)>2 else 18
    src=' · '.join([f"IPL {s}: {len(v)} m, {sum(v)/len(v):.0f} pts/m" for s,v in sorted(seas.items(),reverse=True)])
    no=sum(oth.values())
    if no: src+=(' · ' if src else '')+f"other T20s 2024-26: {no} m"
    return dict(r=round(r,1),sd=round(min(max(sd,8),40),1),n=sum(ipl.values()),o=no,cs=pid,how=how,src=src)
# role baselines: median IPL points/match by role over regular IPL players is computed in build step; defaults here
BASES={'BATTER':30,'WICKETKEEPER':30,'ALL-ROUNDER':32,'BOWLER':30}
