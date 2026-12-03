import json,re,unicodedata,difflib
NICK={'matt':'matthew','josh':'joshua','will':'william','tom':'thomas','sam':'samuel','dan':'daniel','ben':'benjamin','chris':'christopher','mitch':'mitchell','wes':'wesley','alex':'alexander','nick':'nicholas'}
def fsim(a,b):
    a=NICK.get(a,a); b=NICK.get(b,b)
    return a==b or difflib.SequenceMatcher(None,a,b).ratio()>=0.85 or (len(a)<=2 and b.startswith(a[0])) or (len(b)<=2 and a.startswith(b[0]))
sq=json.load(open('ipl/ipl_squads_all.json'))
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower().replace('-',' ').replace('.',' ')
    s=s.replace('mohd.','mohammed').replace('mohd ','mohammed ').replace('md ','mohammad ').replace('md. ','mohammad ')
    return re.sub(r'[^a-z ]','',s).split()
CMAP={'West Indies':'West Indies'}
# best (latest season) per externalId
by={}
for p in sorted(sq,key=lambda p:-p['season']):
    by.setdefault(p['externalId'],p)
ipl=list(by.values())
ALIAS={  # our name -> IPL name (manually verified same person)
 'Mujeeb Rahman':'Mujeeb Ur Rahman','Mayank Agarawal':'Mayank Agarwal','William Orourke':"Will O'Rourke",'Lungisani Ngidi':'Lungi Ngidi',
 'K.S. Bharat':'KS Bharat','Quinton De Kock':'Quinton de Kock','Allah Mohammad Ghazanfar':'Allah Ghazanfar',
 'Auqib Dar':'Auqib Nabi','Sediqullah Atal':'Sediq Atal','Harnoor Pannu':'Harnoor Singh','Kumar Kartikeya Singh':'Kumar Kartikeya','Tejasvi Singh':'Tejasvi Dahiya','Naveen Ul Haq':'Naveen-ul-Haq','Lungisani Ngidi':'Lungi Ngidi','Mohd. Arshad Khan':'Arshad Khan','R. Sai Kishore':'Sai Kishore','T. Natarajan':'T Natarajan','Vaibhav Suryavanshi':'Vaibhav Sooryavanshi','Shahbaz Ahamad':'Shahbaz Ahmed','Bevan John Jacobs':'Bevon Jacobs','Tanay Thyagarajann':'Tanay Thyagarajan','Ben Howell':'Benny Howell',
}
def key(n): return ' '.join(norm(n))
idx={}
for p in ipl: idx.setdefault(key(p['name']),[]).append(p)
BLOCK={('K.Ajay Singh','Karanveer Singh'),('Shiva Singh','Shivam Singh'),('Prince Rai','Prince Balwant Rai')}
def find(name,country):
    r=_find(name,country)
    if r[0] and (name,r[0]['name']) in BLOCK: return None,None
    return r
def _find(name,country):
    n=ALIAS.get(name,name)
    c=[p for p in idx.get(key(n),[]) if not country or p['country']==country]
    if len(c)==1: return c[0],'exact'
    # surname + first initial + country, unique
    t=norm(n)
    if not t: return None,None
    c=[p for p in ipl if (not country or p['country']==country) and norm(p['name']) and norm(p['name'])[-1]==t[-1] and fsim(norm(p['name'])[0],t[0])]
    if len(c)==1: return c[0],'fuzzy'
    # all tokens of shorter contained in longer, same country
    c=[p for p in ipl if (not country or p['country']==country) and (set(t)<=set(norm(p['name'])) or set(norm(p['name']))<=set(t)) and len(set(t)&set(norm(p['name'])))>=2]
    if len(c)==1: return c[0],'subset'
    return None,None
if __name__=='__main__':
    p26=json.load(open('../site/data/ipl2026.json'))['players']; p27=json.load(open('../site/data/ipl2027.json'))['players']
    ret=json.load(open('retained2027.json'))
    for lab,pl in [('2027',p27),('2026',p26)]:
        hit=0;fz=[];miss=[]
        for p in pl:
            m,how=find(p['name'],p['country'])
            if m: hit+=1
            if m and how!='exact': fz.append((p['name'],p['country'],m['name'],how))
            if not m: miss.append(p['name']+('*' if p['status']=='Capped' else ''))
        print(lab,hit,'/',len(pl)); print(' fuzzy:',fz); print(' miss:',miss)
    allr=[(x['name'],x['overseas']) for v in ret.values() for x in v]
    rm=[n for n,o in allr if not find(n,None)[0]]
    print('retained',len(allr)-len(rm),'/',len(allr),rm)
