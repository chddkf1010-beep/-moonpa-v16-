"""Monthly player decisions on the existing 52-week simulation clock."""
from bisect import bisect_left


MONTH_ENDS = (4, 8, 13, 17, 21, 26, 30, 34, 39, 43, 47, 52)


def month_number(week):
    return bisect_left(MONTH_ENDS, week)+1



def metric_snapshot(guild):
    """Capture real roster values; no simulation, RNG, or financial changes."""
    from moonpa_growth import ATTRIBUTES
    members={}
    for f in guild.fighters:
        attrs={key:round(min(200,value+sum(t.bonus for t in f.development.traits
                                           if t.attribute==i)),1)
               for i,(key,value) in enumerate(zip(ATTRIBUTES,f.development.attributes))}
        members[f.fid]=dict(ca=round(f.ca,1),pa=round(f.pa,1),attrs=attrs)
    return dict(ca=round(sum(row['ca'] for row in members.values()),1),
                renown=round(guild.renown,2),members=members)


def metric_changes(before, after):
    """Compare exactly the same member IDs; roster total includes arrivals/departures."""
    diff=lambda a,b: round(b-a,2)
    members={}
    for fid in before['members'].keys() & after['members'].keys():
        old,new=before['members'][fid],after['members'][fid]
        members[fid]=dict(ca=diff(old['ca'],new['ca']),pa=diff(old['pa'],new['pa']),
                          attrs={key:diff(old['attrs'][key],new['attrs'][key])
                                 for key in old['attrs'].keys() & new['attrs'].keys()})
    return dict(ca=diff(before['ca'],after['ca']),
                renown=diff(before['renown'],after['renown']),members=members,
                joined=len(after['members'].keys()-before['members'].keys()),
                left=len(before['members'].keys()-after['members'].keys()))


def valid_metric_snapshot(data):
    from math import isfinite
    from moonpa_growth import ATTRIBUTES
    numeric=lambda n: type(n) in (int,float) and isfinite(n)
    return (type(data) is dict and set(data)=={'ca','renown','members'}
            and numeric(data['ca']) and numeric(data['renown'])
            and type(data['members']) is dict
            and all(type(fid) is int and type(row) is dict
                    and set(row)=={'ca','pa','attrs'}
                    and numeric(row['ca']) and numeric(row['pa'])
                    and type(row['attrs']) is dict and set(row['attrs'])==set(ATTRIBUTES)
                    and all(numeric(v) for v in row['attrs'].values())
                    for fid,row in data['members'].items()))


def summarize(reports, month, end_week):
    first,last=reports[0],reports[-1]
    summary=dict(last,month=month,week=first['week'],end_week=end_week,
                 cash_before=first['cash_before'],battle=first['battle'])
    summary['cash_change']=summary['cash']-summary['cash_before']
    for key in ('income','expenses','investment_paid'):
        summary[key]=sum(report.get(key,0) for report in reports)
    for key in ('entries','missions','long_missions','elite_missions','tactical_defenses','conquest_duels','defense_qualifiers','tournament_matches'):
        summary[key]=[dict(row,week=report['week']) if key!='entries' else row
                      for report in reports for row in report.get(key,[])]
    summary['tournament_final']=next((r['tournament_final'] for r in reversed(reports) if r.get('tournament_final')),None)
    summary['conquest_final']=next((r['conquest_final'] for r in reports if r.get('conquest_final')),None)
    summary['tactical_defense']=next(iter(summary['tactical_defenses']),None)
    absence={}
    attack=first.get('battle_absence',{}).get('attack')
    if attack and not summary['battle']:
        absence['attack']=attack
    # Old in-progress saves may lack reasons for earlier weeks.
    if not any(r['briefing']['defenses'] or r.get('tactical_defenses') for r in reports):
        reasons=[r.get('battle_absence',{}).get('defense') for r in reports]
        if all(reasons):
            absence['defense']=['no_attack'] if 'no_attack' in reasons else list(dict.fromkeys(reasons))
    summary['battle_absence']=absence
    assert sum(e['amount'] for e in summary['entries'])==summary['cash_change']
    summary['briefing']=dict(last['briefing'],
        rank_before=first['briefing']['rank_before'],
        tier_before=first['briefing']['tier_before'],
        territories_before=first['briefing']['territories_before'],
        defense_plan=first['briefing']['defense_plan'],
        defenses=[dict(row,week=r['week']) for r in reports for row in r['briefing']['defenses']])

    territories={}
    for report in reports:
        for row in report['territories']:
            aggregate=territories.setdefault(row['zone'],dict(row,days=0,gross=0))
            aggregate['days']+=row['days']
            aggregate['gross']+=row['gross']
    summary['territories']=list(territories.values())

    members={}
    trainees={}
    for report in reports:
        for row in report['members']:
            previous=members.get(row['id'],{})
            members[row['id']]=dict(row,
                ca_change=round(previous.get('ca_change',0)+row['ca_change'],3),
                levels=previous.get('levels',0)+row['levels'],
                xp_before=previous.get('xp_before',row['xp_before']),
                injured_before=previous.get('injured_before',row['injured_before']))
        for row in report['training_report']['rows']:
            previous=trainees.get(row['id'],{})
            trainees[row['id']]=dict(row,paid=previous.get('paid',0)+row['paid'],
                invested=previous.get('invested',0)+row['invested'])
    for fid,row in trainees.items():
        row['ca_change']=members[fid]['ca_change']
    summary['members']=list(members.values())
    summary['new_injuries']=len({row['id'] for r in reports for row in r['members']
                                 if not row['injured_before'] and row['injured']})
    summary['training_report']=dict(
        planned_count=len(trainees), funded_count=sum(row['paid']>0 for row in trainees.values()),
        paid_total=sum(r['training_report']['paid_total'] for r in reports),
        investment_total=sum(r['training_report']['investment_total'] for r in reports),
        rows=sorted(trainees.values(),key=lambda row:(-row['paid'],row['id'])),
        note='CA 변동은 한 달 동안 수행한 모든 활동을 합친 실측치입니다.')
    budgets=[r['budget'] for r in reports if r['budget'] is not None]
    if budgets:
        summary['budget']={key:sum(b[key] for b in budgets) for key in ('fixed','preparation')}
    return summary
