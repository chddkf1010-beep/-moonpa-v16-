"""Optional annual training for the player campaign and observed growth reports."""
from math import isfinite

from moonpa_growth import ATTRIBUTES

PROGRAMS = {
    'body': ('체력 단련', 2000, '실제 활동의 방어·체력 성장 +8%'),
    'joint': ('실전 합동훈련', 4000, '실제 전투의 전력 성장·경험치 +10%'),
    'inner': ('내공 수련', 3500, '내공·술법 성장 +8% · 훈련 경험치 +10%'),
}
DEFER = 'defer'
BASE_COST_SCALE = (100, 85, 70, 50)


def selected(world, guild):
    record = getattr(world, 'annual_training', None)
    return record['key'] if (record and guild.gid == world.player
                             and record['season'] == world.season_active) else DEFER


def modifiers(program, *, battle=False):
    boosted = {'body': ('defense', 'stamina'), 'inner': ('inner_power', 'sorcery')}.get(program, ())
    return tuple(1.10 if program == 'joint' and battle else 1.08 if key in boosted else 1
                 for key in ATTRIBUTES)


def experience(program, xp, *, battle=False, training=False):
    boosted = (program == 'joint' and battle) or (program == 'inner' and training)
    return xp + xp // 10 if boosted else xp


def snapshot(guild):
    return {f.fid: dict(name=f.name, ca=round(f.ca, 3), level=f.lv,
                        mastery=sum(f.mastery.values()),
                        defense=round(f.development.attributes[1], 3))
            for f in guild.fighters}


def current(game):
    record = getattr(game.world, 'annual_training', None)
    return record if record and game.season == record['season'] else None


def initialize(game, key=DEFER, cost=0):
    record = dict(season=game.season, key=key, cost=cost, start_week=game.week,
                  start=snapshot(game.guild), wins=0, losses=0,
                  half=None, year=None, half_seen=False)
    game.world.annual_training = record
    return record


def available(game):
    return (game.interactive and game.phase == 'ready' and game.week == 1
            and not game.market_closed() and not game.world.player_bankrupted
            and current(game) is None)


def cost_for(guild, key):
    return PROGRAMS[key][1] * BASE_COST_SCALE[guild.tier - 1] // 100


def choose(game, season, key):
    if type(season) is not int or season != game.season or not available(game):
        raise ValueError('연초 단체훈련을 선택할 수 있는 시기가 아닙니다.')
    if not isinstance(key, str) or (key != DEFER and key not in PROGRAMS):
        raise ValueError('지원하지 않는 단체훈련입니다.')
    cost = 0 if key == DEFER else cost_for(game.guild, key)
    if game.guild.cash < cost:
        raise ValueError(f'훈련비가 {cost-game.guild.cash:,}냥 부족합니다.')
    world = game.world
    world.season_active, world.week_active, world.globalweek = game.season, game.week, game.clock
    world.money.spend(game.guild, cost, 'annual_group_training')
    world.money.reconcile()
    initialize(game, key, cost)


def observe(game, week, outcomes):
    record = current(game)
    if record is None:
        return
    record['wins'] += sum(outcomes)
    record['losses'] += len(outcomes) - sum(outcomes)
    if week == 26:
        record['half'] = checkpoint(game, record)


def checkpoint(game, record):
    return dict(roster=snapshot(game.guild), wins=record['wins'], losses=record['losses'])


def finish(game):
    record = current(game)
    if record is None:
        return None
    record['year'] = checkpoint(game, record)
    return report(record, 'year')


def report(record, period):
    end = record.get(period)
    if end is None:
        return None
    common = sorted(record['start'].keys() & end['roster'].keys())
    rows = []
    for fid in common:
        first, last = record['start'][fid], end['roster'][fid]
        rows.append(dict(id=fid, name=last['name'], ca_before=first['ca'], ca_after=last['ca'],
                         ca=round(last['ca']-first['ca'], 3), levels=last['level']-first['level'],
                         mastery=last['mastery']-first['mastery'],
                         defense=round(last['defense']-first['defense'], 3)))
    size = len(rows)
    def average(roster, key):
        return round(sum(roster[fid][key] for fid in common)/size, 2) if size else None

    return dict(season=record['season'], start_week=record['start_week'], key=record['key'],
                name=PROGRAMS.get(record['key'], ('보류',))[0], cost=record['cost'],
                ca=[average(roster, 'ca') for roster in (record['start'],end['roster'])],
                level=[average(roster, 'level') for roster in (record['start'],end['roster'])],
                members=size, arrivals=len(end['roster'].keys()-record['start'].keys()),
                growth=sum(row['ca']>0 or row['levels']>0 or row['mastery']>0 or row['defense']>0 for row in rows),
                mastery=sum(max(0,row['mastery']) for row in rows),
                wins=end['wins'], losses=end['losses'], rows=sorted(rows,key=lambda row:(-row['ca'],row['id'])))


def view(game):
    record = current(game)
    choices = []
    if available(game):
        for key,(name,_,effect) in PROGRAMS.items():
            cost = cost_for(game.guild,key)
            choices.append(dict(key=key,name=name,cost=cost,effect=effect,shortfall=max(0,cost-game.guild.cash)))
    if record is None:
        return dict(choices=choices)
    half = report(record, 'half')
    warnings = []
    if half:
        next_stage = game.next_week_briefing(game.season)
        expiring = sum(f.contract_end <= game.season for f in game.guild.fighters)
        if next_stage.get('exposed'):
            warnings.append(f"보호가 끝난 보유 거점 {len(next_stage['exposed'])}곳 · 방어 편성 확인")
        if expiring:
            warnings.append(f'시즌 말 계약 만료 {expiring}명')
        if next_stage.get('debt') or game.guild.cash < 4*next_stage.get('fixed',0):
            warnings.append('보유 은자 또는 미상환 채무 확인')
        if next_stage.get('injured'):
            warnings.append(f"부상 {next_stage['injured']}명 · 가용 인원 확인")
    return dict(choices=choices, half=half, half_pending=bool(half and not record['half_seen']),
                warnings=warnings, name=PROGRAMS.get(record['key'], ('보류',))[0], cost=record['cost'])


def acknowledge(game, season):
    record = current(game)
    if type(season) is not int or not record or record['season'] != season or not record['half']:
        raise ValueError('확인할 상반기 중간집계가 없습니다.')
    record['half_seen'] = True


def valid(record, season):
    if record is None:
        return True

    def integer(value, low=0, high=10**7):
        return type(value) is int and low <= value <= high

    def roster(rows):
        return type(rows) is dict and len(rows) <= 32 and all(
            integer(fid,1) and type(row) is dict
            and set(row)=={'name','ca','level','mastery','defense'}
            and type(row['name']) is str and len(row['name']) <= 32
            and integer(row['level'],1,20) and integer(row['mastery'])
            and all(type(row[key]) in (int,float) and isfinite(row[key]) and 0 <= row[key] <= 200
                    for key in ('ca','defense')) for fid,row in rows.items())

    def checkpoint_valid(item):
        return item is None or (type(item) is dict and set(item)=={'roster','wins','losses'}
                                and roster(item['roster']) and integer(item['wins']) and integer(item['losses']))

    return (type(record) is dict and
            set(record)=={'season','key','cost','start_week','start','wins','losses','half','year','half_seen'}
            and integer(record['season'],1,season) and record['key'] in (*PROGRAMS, DEFER)
            and integer(record['cost'],0,4000) and integer(record['start_week'],1,51)
            and integer(record['wins']) and integer(record['losses']) and type(record['half_seen']) is bool
            and roster(record['start']) and checkpoint_valid(record['half']) and checkpoint_valid(record['year']))
