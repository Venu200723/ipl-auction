import json,re,unicodedata
from collections import defaultdict
cb=json.load(open('cb/cb_players_all.json'))
PLACE={174146,578435}
def key(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower().replace('-',' ').replace('.',' ')
    return ' '.join(re.sub(r'[^a-z ]','',s).split())
byname=defaultdict(dict)   # key -> cbid -> {imageId, series set}
for p in cb:
    if not p.get('name') or not p.get('cbid'): continue
    e=byname[key(p['name'])].setdefault(p['cbid'],dict(name=p['name'],images=set(),series=set()))
    if p.get('imageId') and p['imageId'] not in PLACE: e['images'].add(p['imageId'])
    e['series'].add(p['series'])
KW={'India':['india','ranji','mushtaq','hazare','duleep','deodhar','premier league','irani','vinoo','cooch','u19','under 19','under-19'],
 'Australia':['australia','sheffield','big bash','marsh cup','one-day cup'],'England':['england','county','blast','hundred','lions'],
 'New Zealand':['new zealand','plunket','super smash','ford trophy'],'South Africa':['south africa','sa20','csa','momentum'],
 'West Indies':['west indies','caribbean','cpl','super50','windies'],'Sri Lanka':['sri lanka','lanka premier'],'Afghanistan':['afghanistan','shpageeza'],
 'Bangladesh':['bangladesh','bpl','dhaka'],'Ireland':['ireland','inter-provincial'],'Zimbabwe':['zimbabwe'],'USA':['usa','united states','major league'],
 'UAE':['uae','united arab','ilt20','international league'],'Nepal':['nepal'],'Netherlands':['netherlands'],'Canada':['canada'],'Japan':['japan'],'Scotland':['scotland'],'Namibia':['namibia']}
ALIAS={'Mujeeb Rahman':'Mujeeb Ur Rahman','Mayank Agarawal':'Mayank Agarwal','William Orourke':"Will O'Rourke",'Lungisani Ngidi':'Lungi Ngidi','Md Shoriful Islam':'Shoriful Islam',
 'Naveen Ul Haq':'Naveen-ul-Haq','Wesley Agar':'Wes Agar','Daniel Lawrence':'Dan Lawrence','Joshua Tongue':'Josh Tongue','Joshua Little':'Josh Little','Benjamin McDermott':'Ben McDermott',
 'William Sutherland':'Will Sutherland','Bevon-John Jacobs':'Bevon Jacobs','Sediqullah Atal':'Sediqullah Atal','Mohammad Waqar Salamkheil':'Waqar Salamkheil','Tanzim Hasan Sakib':'Tanzim Hasan Sakib',
 'Allah Mohammad Ghazanfar':'Allah Ghazanfar','Viyaskanth Vijayakanth':'Vijayakanth Viyaskanth','Esakkimuthu Ayyakutti':'Esakkimuthu A','PV.Satyanarayana Raju':'Satyanarayana Raju','Jeffery Vandersay':'Jeffrey Vandersay','Daniel Mousley':'Dan Mousley','Benjamin Sears':'Ben Sears','Zahir Khan Pakten':'Zahir Khan','L.R Chethan':'LR Chethan','Sudip Gharami':'Sudip Kumar Gharami','S. Rithik Easwaran':'Rithik Easwaran','Vaibhav Suryavanshi':'Vaibhav Sooryavanshi','Bevan John Jacobs':'Bevon Jacobs'}
def find_cb(name,country):
    for n in [name,ALIAS.get(name)]:
        if not n: continue
        c=byname.get(key(n),{})
        cands=[(cid,e) for cid,e in c.items() if e['images']]
        if country:
            kw=KW.get(country,[country.lower()])
            cands=[(cid,e) for cid,e in cands if any(k in s.lower() for s in e['series'] for k in kw)]
        if len(cands)==1:
            cid,e=cands[0]
            return dict(cbid=cid,imageId=sorted(e['images'])[-1],series=sorted(e['series'])[:3])
        if len(cands)>1: return 'AMBIG'
    return None
if __name__=='__main__':
    from match_ipl import find
    for f in ['ipl2027.json','ipl2026.json']:
        pl=json.load(open('../site/data/'+f))['players']; ipl=cb_=wm=0; miss=[];amb=[]
        for p in pl:
            if find(p['name'],p['country'])[0]: ipl+=1; continue
            r=find_cb(p['name'],p['country'])
            if isinstance(r,dict): cb_+=1; continue
            if r=='AMBIG': amb.append(p['name'])
            if p.get('img'): wm+=1; continue
            miss.append(p['name']+('*' if p['status']=='Capped' else ''))
        print(f,'ipl',ipl,'cb',cb_,'wiki',wm,'total',ipl+cb_+wm,'/',len(pl)); print(' ambig',amb); print(' miss',len(miss),miss)
