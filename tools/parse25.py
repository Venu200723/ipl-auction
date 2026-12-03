import re,json
from collections import Counter
countries=['New Zealand','South Africa','West Indies','Sri Lanka','Afghanistan','Australia','England','India','Bangladesh','Ireland','Zimbabwe','USA','UAE','Nepal','Netherlands','Canada','Japan','Scotland','Namibia','Oman','Italy']
cre='|'.join(re.escape(c) for c in sorted(countries,key=len,reverse=True))
row=re.compile(r'^\s*(\d+)\s+(\d+)\s+([A-Z]+\d+)\s+(.+?)\s+('+cre+r')\s+(.*?)(\d\d/\d\d/\d{4})\s+(\d+)\s+(BATTER|ALL-ROUNDER|WICKETKEEPER|BOWLER)\s+(.*?)\s+(Capped|Uncapped|Associate)\s+(\d+)(?:\s+([A-Z]{2,4}))?\s*$')
out=[];bad=[]
for line in open('l25.txt'):
    if not re.match(r'^\s*\d+\s+\d+\s+[A-Z]+\d+\s',line): continue
    m=row.match(line)
    if not m: bad.append(line); continue
    sr,setno,setcode,name,country,state,dob,age,role,rest,cua,price,rtm=m.groups()
    toks=rest.split()
    bat=toks[0] if toks and toks[0] in('LHB','RHB') else ''
    bowl=re.search(r'((?:RIGHT|LEFT) ARM [A-Za-z ]+?)(?=\s{2,}|\s+\d|\s*$)',rest)
    teams=re.findall(r'\b(CSK|MI|RCB|KKR|SRH|RR|DC|PBKS|LSG|GT|RPS|GL|KTK|PWI|DCH|KXIP)\b',rest)
    out.append(dict(sr=int(sr),setNo=int(setno),set=setcode,name=re.sub(r'\s+',' ',name),country=country,role=role,bat=bat,bowl=bowl.group(1).strip() if bowl else '',status=cua,base=int(price),rtm=rtm or '',team24=teams[-1] if teams else '',state=state.strip(),dob=dob))
print(len(out),'bad',len(bad)); [print('BAD',b[:200]) for b in bad[:5]]
print(Counter(p['base'] for p in out)); print(Counter(p['status'] for p in out)); print(Counter(p['rtm'] for p in out)); print(len(set(p['set'] for p in out)),'sets')
json.dump(out,open('players2025_raw.json','w'))
print([p for p in out if p['sr'] in (3,9,40,574)])
