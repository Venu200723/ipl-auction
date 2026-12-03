import re,json
txt=open('5af2e0.txt').read().split('\n')
cur=None;out=[];i=0
bands={'₹2 Crore':200,'₹1.5 Crore':150,'₹1.25 Crore':125,'₹1 Crore':100,'₹75 Lakh':75,'₹30 Lakh':30}
lines=txt[32:303]
j=0
while j<len(lines):
    l=lines[j]
    for k,v in bands.items():
        if l.startswith(k): cur=v
    if re.fullmatch(r'\d+',l) and j+2<len(lines):
        out.append(dict(name=lines[j+1],country=lines[j+2],base=cur)); j+=3; continue
    j+=1
print(len(out))
p26={p['name'].lower():p for p in json.load(open('players2026_raw.json'))}
alias={'mujeeb ur rahman':'mujeeb ur rahman','allah mohammad ghazanfar':'allah ghazanfar','tom curran':'tom curran'}
miss=[]
for p in out:
    k=p['name'].lower()
    m=p26.get(k) or p26.get(alias.get(k,''))
    if not m:
        # surname+country fuzzy
        cands=[q for q in p26.values() if q['name'].split()[-1].lower()==k.split()[-1] and q['country']==p['country']]
        if len(cands)==1: m=cands[0]
    if m: p.update(role=m['role'],status26=m['status'],bat=m['bat'],bowl=m['bowl'],match26=m['name'])
    else: miss.append(p['name']+' / '+p['country'])
json.dump(out,open('players2027_stage.json','w'),indent=1)
print(len(miss),'missing:',miss)
