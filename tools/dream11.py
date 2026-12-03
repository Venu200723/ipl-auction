"""Dream11-style T20 fantasy points per player per match, computed from Cricsheet ball-by-ball JSON."""
import json,glob,collections
def match_points(d):
    info=d['info']; reg=info['registry']['people']
    pts=collections.defaultdict(lambda: collections.Counter())
    teams={}
    for t,pl in info['players'].items():
        for n in pl: teams[reg[n]]=t; pts[reg[n]]['played']=1
    for inn in d.get('innings',[]):
        if inn.get('super_over'): continue
        for ov in inn['overs']:
            ob=collections.Counter()
            for dl in ov['deliveries']:
                b=reg[dl['batter']]; bw=reg[dl['bowler']]; r=dl['runs']; ex=dl.get('extras',{})
                wide='wides' in ex; nb='noballs' in ex
                if not wide: pts[b]['balls']+=1
                pts[b]['runs']+=r['batter']; pts[b]['batted']=1
                if r['batter']==4 and not r.get('non_boundary'): pts[b]['fours']+=1
                if r['batter']==6 and not r.get('non_boundary'): pts[b]['sixes']+=1
                conc=r['batter']+ex.get('wides',0)+ex.get('noballs',0)
                pts[bw]['conceded']+=conc
                if not wide and not nb: pts[bw]['legal']+=1; ob[bw]+=1
                if r['total']==0: pts[bw]['dots']+=1
                ob['c_'+bw]+=conc
                for w in dl.get('wickets',[]):
                    out=reg.get(w['player_out']); k=w['kind']
                    if out: pts[out]['out']=1
                    if k in('caught','bowled','lbw','stumped','caught and bowled','hit wicket'):
                        pts[bw]['wkts']+=1
                        if k in('bowled','lbw'): pts[bw]['lbwb']+=1
                    fs=[reg.get(f.get('name')) for f in w.get('fielders',[]) if f.get('name') and not f.get('substitute')]
                    if k=='caught' and fs: pts[fs[0]]['catches']+=1
                    if k=='caught and bowled': pts[bw]['catches']+=1
                    if k=='stumped' and fs: pts[fs[0]]['stump']+=1
                    if k=='run out':
                        if len(fs)==1: pts[fs[0]]['ro_direct']+=1
                        else:
                            for f in fs: pts[f]['ro_part']+=1
            for k,v in ob.items():
                if not k.startswith('c_') and v==6 and ob['c_'+k]==0: pts[k]['maidens']+=1
    return pts,teams
def score(c,role=''):
    p=4 if c['played'] else 0
    r=c['runs']; p+=r+4*c['fours']+6*c['sixes']
    p+= 16 if r>=100 else 12 if r>=75 else 8 if r>=50 else 4 if r>=25 else 0
    if c['out'] and r==0 and c['batted'] and role!='BOWLER': p-=2
    if c['balls']>=10:
        sr=100*r/c['balls']
        p+= 6 if sr>170 else 4 if sr>150 else 2 if sr>=130 else 0 if sr>=70 else -2 if sr>=60 else -4 if sr>=50 else -6
    w=c['wkts']; p+=25*w+8*c['lbwb']+c['dots']+12*c['maidens']
    p+= 12 if w>=5 else 8 if w>=4 else 4 if w>=3 else 0
    if c['legal']>=12:
        e=c['conceded']*6/c['legal']
        p+= 6 if e<5 else 4 if e<6 else 2 if e<=7 else 0 if e<10 else -2 if e<=11 else -4 if e<=12 else -6
    p+=8*c['catches']+(4 if c['catches']>=3 else 0)+12*c['stump']+12*c['ro_direct']+6*c['ro_part']
    return p
