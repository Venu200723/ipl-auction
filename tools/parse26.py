import re, json
countries=['New Zealand','South Africa','West Indies','Sri Lanka','Afghanistan','Australia','England','India','Bangladesh','Ireland','Zimbabwe','USA','UAE','Nepal','Netherlands','Canada','Japan','Scotland','Namibia','Oman','Malaysia','Hong Kong','Italy','Singapore','Kuwait']
cre='|'.join(re.escape(c) for c in sorted(countries,key=len,reverse=True))
row=re.compile(r'^\s*(\d+)\s+(\d+)\s+([A-Z]+\d+)\s+(.+?)\s+('+cre+r')\s+(.*?)(\d\d/\d\d/\d{4})\s+(\d+)\s+(BATTER|ALL-ROUNDER|WICKETKEEPER|BOWLER)\s+(.*?)\s+(Capped|Uncapped|Associate)\s+(\d+)\s+(.+?)\s*$')
out=[];bad=[]
for line in open('l26.txt'):
    if not re.match(r'^\s*\d+\s+\d+\s+[A-Z]+\d+\s',line): continue
    m=row.match(line)
    if not m: bad.append(line); continue
    sr,setno,setcode,name,country,state,dob,age,role,rest,cua,price,surname=m.groups()
    name=re.sub(r'\s+',' ',name).strip()
    rest_tokens=rest.split()
    bat='LHB' if 'LHB' in rest_tokens[:1] else ('RHB' if 'RHB' in rest_tokens[:1] else '')
    bowl=re.search(r'((?:RIGHT|LEFT) ARM [A-Za-z ]+?)(?=\s{2,}|\s+\d|\s+[A-Z]{2,4}\s|$)',rest)
    team=re.search(r'\b(CSK|MI|RCB|KKR|SRH|RR|DC|PBKS|LSG|GT)\b',rest)
    out.append(dict(sr=int(sr),setNo=int(setno),set=setcode,name=name,country=country,role=role,bat=bat,bowl=(bowl.group(1).strip() if bowl else ''),status=cua,base=int(price),prevTeam=team.group(1) if team else '',state=state.strip(),dob=dob))
print(len(out),'parsed; bad',len(bad))
for b in bad: print('BAD',b)
json.dump(out,open('players2026_raw.json','w'),indent=0)
from collections import Counter
print(Counter(p['base'] for p in out)); print(Counter(p['status'] for p in out)); print(len(set(p['set'] for p in out)),'sets')
print([p for p in out if p['sr'] in (1,12,229,362,369)])
