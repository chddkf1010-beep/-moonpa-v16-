"""Versioned, safe JSON graph saves for the complete in-memory campaign.

No pickle, executable Python, dynamic imports, or arbitrary class names from
save files. Object references preserve shared fighters, the live ledger, draft
order, pending weekly assignment and in-progress battles.
"""
from __future__ import annotations

import base64
import collections
from dataclasses import fields, is_dataclass
import hashlib
import json
import math
import random
import re
import zlib

from campaign import Campaign
from moonpa_month import MONTH_ENDS, month_number, valid_metric_snapshot
from combat import Battle, Unit
import moonpa_notables as notables
from moonpa_world_v15 import Fighter, Guild, Zone, expand_sites
from moonpa_growth import Development, Trait
from moonpa_economy_v15_1 import World15, Ledger, Debt, assert_world
from moonpa_names import NameRegistry
from moonpa_tracking import Ownership

FORMAT = 'moonpa-v3-save'
VERSION = 1
MAX_FILE_CHARS = 12_000_000
MAX_RAW_BYTES = 40_000_000
MAX_NODES = 200_000
MAX_DEPTH = 150
CLASSES = {cls.__name__: cls for cls in (
    Campaign, World15, Ledger, Debt, Fighter, Guild, Zone,
    Development, Trait, Ownership, NameRegistry, Battle, Unit,
)}
# The only non-dataclass object layouts allowed by the decoder.
ATTRS = {
    'Campaign': {'seed','world','guild','interactive','phase','draft_pool',
                 'draft_order','draft_cursor','draft_round','draft_picks',
                 'season','week','battle','zone','result','practice',
                 'pending_week','week_report','recruitment_attempts','elite_play','group_play','month_run','transfer_talks','contract_talks','incoming_market','transfer_receipts'},
    'NameRegistry': {'rng','used_people','used_sects'},
    'Battle': {'units','seed','round','winner','events','frames','orders','context'},
    'Ledger': {'world','capture','entries','stats','categories','by_season',
               'opening','source','sink','transfer_in','transfer_out','transactions',
               'accrued','transfer_id'},
    'World15': {
        'seed','rng','strategy','guilds','zones','fa','new_fid','player','stats',
        'yearly','globalweek','player_reached_1','names','conservative','mentors',
        'spells','closed_spells','player_snapshots','player_best_division',
        'player_titles','debts','season_active','week_active','player_id',
        'player_bankrupted','player_bankrupt_season','capture_ledger','money',
        'roster_overflow_events','roster_auto_releases','accrued_unpaid',
        'bankruptcies','season_data','unemployment_exit','freeagent_weekly',
        'severance_total','checkpoints','new_foundations','missed_wages_weeks',
        'loan_balance','trade_swaps','transfer_banned_attempts','long_missions',
        'long_completed','long_abandoned','kiyun_manuals','kiyun_bonds',
        'elite_completed','facilities','player_treasury_policy','notables','notable_progress',
        'prebattle_plans','honor_titles','honor_history','honor_fighters',
        'honor_tracking','honor_baselines','honor_known_names',
        'honor_sect_collections','growth_history','growth_first','training_focus','player_journal','season_tournament','annual_training','market_news'
    }
}
for _name, _cls in CLASSES.items():
    if is_dataclass(_cls):
        ATTRS[_name] = {field.name for field in fields(_cls)}
FACTORIES = {'Counter': collections.Counter, 'dict': dict,
             'list': list, 'int': int, 'set': set, 'none': None}


class SaveError(ValueError):
    """User-visible save/import problem. The running campaign stays intact."""


class Encoder:
    def __init__(self):
        self.nodes = []
        self.seen = {}

    def value(self, value, depth=0):
        if depth > MAX_DEPTH:
            raise SaveError('게임 기록이 너무 깊어 저장할 수 없습니다.')
        if value is None or type(value) in (str, bool, int):
            return value
        if type(value) is float:
            if not math.isfinite(value):
                raise SaveError('게임 상태에 올바르지 않은 숫자가 있습니다.')
            return value
        if type(value) is tuple:
            return {'tuple': [self.value(x,depth+1) for x in value]}
        identity = id(value)
        if identity in self.seen:
            return {'ref': self.seen[identity]}
        index = len(self.nodes)
        if index >= MAX_NODES:
            raise SaveError('게임 데이터가 저장 한도를 초과했습니다.')
        self.seen[identity] = index
        self.nodes.append(None)
        if type(value) is list:
            node = {'type':'list','values':[self.value(x,depth+1) for x in value]}
        elif type(value) is set:
            node = {'type':'set','values':[self.value(x,depth+1) for x in value]}
        elif type(value) is collections.Counter:
            node = {'type':'counter','items':self.pairs(value,depth)}
        elif type(value) is collections.defaultdict:
            factory = next((k for k,v in FACTORIES.items()
                            if v is value.default_factory),None)
            if factory is None:
                raise SaveError('지원하지 않는 게임 장부 형식입니다.')
            node = {'type':'defaultdict','factory':factory,'items':self.pairs(value,depth)}
        elif type(value) is dict:
            node = {'type':'dict','items':self.pairs(value,depth)}
        elif type(value) is random.Random:
            node = {'type':'random','state':self.value(value.getstate(),depth+1)}
        else:
            kind = type(value).__name__
            if CLASSES.get(kind) is not type(value):
                raise SaveError('저장할 수 없는 게임 객체가 포함되어 있습니다.')
            attributes = ({field.name:getattr(value,field.name) for field in fields(value)}
                          if is_dataclass(value) else vars(value))
            if not set(attributes) <= ATTRS[kind]:
                raise SaveError('알 수 없는 게임 상태 필드가 있습니다.')
            node = {'type':'object','class':kind,
                    'attributes':{k:self.value(v,depth+1) for k,v in attributes.items()}}
        self.nodes[index] = node
        return {'ref':index}

    def pairs(self, mapping, depth):
        return [[self.value(k,depth+1),self.value(v,depth+1)]
                for k,v in mapping.items()]

    def encode(self, game):
        root = self.value(game)
        return {'root':root,'nodes':self.nodes}


class Decoder:
    def __init__(self, graph):
        if type(graph) is not dict or set(graph)!={'root','nodes'}:
            raise SaveError('세이브 데이터 구조가 올바르지 않습니다.')
        self.nodes=graph['nodes']
        if type(self.nodes) is not list or not 1<=len(self.nodes)<=MAX_NODES:
            raise SaveError('게임 데이터에 허용되지 않는 객체 수가 있습니다.')
        self.objects=[None]*len(self.nodes)
        self.loaded=set()

    def value(self, value, depth=0):
        if depth>MAX_DEPTH:
            raise SaveError('세이브 데이터의 중첩 단계가 너무 깊습니다.')
        if value is None or type(value) in (bool,int,str):
            return value
        if type(value) is float:
            if not math.isfinite(value):
                raise SaveError('세이브 파일에 유효하지 않은 숫자가 있습니다.')
            return value
        if type(value) is not dict or len(value)!=1:
            raise SaveError('세이브 참조 데이터가 올바르지 않습니다.')
        if 'tuple' in value:
            if type(value['tuple']) is not list:
                raise SaveError('세이브의 순서 정보가 잘못되었습니다.')
            return tuple(self.value(x,depth+1) for x in value['tuple'])
        if 'ref' not in value or type(value['ref']) is not int:
            raise SaveError('세이브 참조 번호가 올바르지 않습니다.')
        index=value['ref']
        if not 0<=index<len(self.nodes):
            raise SaveError('세이브 참조가 유효하지 않습니다.')
        if index in self.loaded:
            return self.objects[index]
        node=self.nodes[index]
        if type(node) is not dict:
            raise SaveError('게임 객체의 정보가 손상됐습니다.')
        kind=node.get('type')
        if kind=='list':
            self.check_keys(node,{'type','values'})
            instance=[]
        elif kind=='set':
            self.check_keys(node,{'type','values'})
            instance=set()
        elif kind in ('dict','counter','defaultdict'):
            required={'type','items'}|({'factory'} if kind=='defaultdict' else set())
            self.check_keys(node,required)
            if kind=='counter':instance=collections.Counter()
            elif kind=='defaultdict':
                if node['factory'] not in FACTORIES:
                    raise SaveError('허용되지 않는 게임 장부 유형입니다.')
                instance=collections.defaultdict(FACTORIES[node['factory']])
            else:instance={}
        elif kind=='random':
            self.check_keys(node,{'type','state'})
            instance=random.Random()
        elif kind=='object':
            self.check_keys(node,{'type','class','attributes'})
            name=node['class']
            if type(name) is not str or name not in CLASSES:
                raise SaveError('지원하지 않는 게임 객체가 있습니다.')
            instance=object.__new__(CLASSES[name])
        else:
            raise SaveError('알 수 없는 게임 객체 종류입니다.')
        self.objects[index]=instance
        self.loaded.add(index)
        if kind in ('list','set'):
            items=node['values']
            if type(items) is not list:
                raise SaveError('게임 객체 목록이 손상됐습니다.')
            for item in items:
                resolved=self.value(item,depth+1)
                if kind=='list':instance.append(resolved)
                else:instance.add(resolved)
        elif kind in ('dict','counter','defaultdict'):
            entries=node['items']
            if type(entries) is not list:
                raise SaveError('게임 장부 내역이 손상됐습니다.')
            for pair in entries:
                if type(pair) is not list or len(pair)!=2:
                    raise SaveError('게임 장부 항목이 잘못되었습니다.')
                key=self.value(pair[0],depth+1)
                instance[key]=self.value(pair[1],depth+1)
        elif kind=='random':
            state=self.value(node['state'],depth+1)
            instance.setstate(state)
        elif kind=='object':
            attributes=node['attributes']
            if node['class']=='Fighter' and type(attributes) is dict and 'fatigue' in attributes:
                attributes = {key: value for key,value in attributes.items() if key!='fatigue'}
            if type(attributes) is not dict or not set(attributes)<=ATTRS[node['class']]:
                raise SaveError('세이브 파일에 알 수 없는 객체 속성이 있습니다.')
            if is_dataclass(instance):
                if set(attributes)!={field.name for field in fields(instance)}:
                    raise SaveError('게임 데이터 버전이 현재 규칙과 다릅니다.')
            elif node['class'] == 'Campaign':
                # v3 saves written before playable elite missions lack this field.
                required=ATTRS['Campaign']-{'elite_play','group_play','month_run','transfer_talks','contract_talks','incoming_market','transfer_receipts'}
                if not required<=set(attributes):
                    raise SaveError('게임 상태에 필수 정보가 빠져 있습니다.')
            elif node['class'] in ('NameRegistry','Battle','Ledger'):
                # Older mid-battle saves were written before zone context existed.
                allowed = (ATTRS['Battle'], ATTRS['Battle']-{'context'}) if node['class']=='Battle' else (ATTRS[node['class']],)
                if set(attributes) not in allowed:
                    raise SaveError('게임 상태에 필수 정보가 빠져 있습니다.')
            elif node['class']=='World15':
                # World attributes may gain optional fields in later compatible builds.
                required={'seed','rng','guilds','zones','fa','money','debts',
                          'names','long_missions','spells','kiyun_manuals','kiyun_bonds'}
                if not required<=set(attributes):
                    raise SaveError('게임 세계의 필수 정보가 누락됐습니다.')
            for key,encoded in attributes.items():
                object.__setattr__(instance,key,self.value(encoded,depth+1))
            if node['class']=='Campaign' and 'elite_play' not in attributes:
                object.__setattr__(instance,'elite_play',None)
            if node['class']=='Campaign' and 'group_play' not in attributes:
                object.__setattr__(instance,'group_play',None)
            if node['class']=='Campaign' and 'month_run' not in attributes:
                object.__setattr__(instance,'month_run',None)
            if node['class']=='Campaign' and 'transfer_talks' not in attributes:
                object.__setattr__(instance,'transfer_talks',{})
            if node['class']=='Campaign' and 'contract_talks' not in attributes:
                object.__setattr__(instance,'contract_talks',{})
            if node['class']=='Campaign' and 'transfer_receipts' not in attributes:
                object.__setattr__(instance,'transfer_receipts',[])
            if node['class']=='Campaign' and 'incoming_market' not in attributes:
                from moonpa_incoming import fresh
                object.__setattr__(instance,'incoming_market',fresh())
            if node['class']=='Battle' and 'context' not in attributes:
                object.__setattr__(instance,'context',{})
        return instance

    @staticmethod
    def check_keys(node,expected):
        if set(node)!=expected:
            raise SaveError('게임 객체의 구조가 올바르지 않습니다.')


def _valid_contract_talks(talks, season):
    def valid_offer(offer):
        return (type(offer) is dict and set(offer) == {'end', 'wage'}
                and type(offer['end']) is int and season+1 <= offer['end'] <= season+5
                and type(offer['wage']) is int and 1 <= offer['wage'] <= 1_000_000)

    if type(talks) is not dict:
        return False
    for fid, talk in talks.items():
        if (type(fid) is not int or type(talk) is not dict or set(talk) != {'attempts', 'response'}
                or type(talk['attempts']) is not int or not 1 <= talk['attempts'] <= 3):
            return False
        reply = talk['response']
        if reply is None:
            continue
        if (type(reply) is not dict
                or set(reply) != {'status','offered','options','preferred','tenure','loyalty','performance'}
                or not valid_offer(reply['offered']) or type(reply['options']) is not list
                or any(not valid_offer(offer) for offer in reply['options'])
                or reply['status'] not in ('accepted','counter','declined')
                or any(type(reply[key]) is not int or reply[key] < 0
                       for key in ('preferred','tenure','loyalty','performance'))):
            return False
        if (reply['status'] == 'accepted' and reply['options'] != [reply['offered']]
                or reply['status'] == 'counter' and not 1 <= len(reply['options']) <= 2
                or reply['status'] == 'declined' and len(reply['options']) > 2):
            return False
    return True


def _validate(game):
    if type(game) is not Campaign or type(game.world) is not World15:
        raise SaveError('문파 게임 세이브 파일이 아닙니다.')
    w=game.world
    from moonpa_incoming import valid_state
    import moonpa_annual_training as annual_training
    if not annual_training.valid(getattr(w,'annual_training',None),game.season):
        raise SaveError('연간 단체훈련 기록이 올바르지 않습니다.')
    receipts=game.transfer_receipts
    if type(receipts) is not list or len(receipts)>80 or any(
            type(row) is not dict or set(row)!={'kind','status','name','role','cash','wage','contract_end','season','week'}
            or row['kind'] not in ('fa','transfer','sale')
            or row['status'] not in ('signed','expired','closed','refused')
            or any(type(row[key]) is not str or len(row[key])>32 for key in ('name','role'))
            or any(type(row[key]) is not int for key in ('cash','wage','season','week'))
            or not 1<=row['season']<=game.season or not 1<=row['week']<=52
            or (row['contract_end'] is not None and type(row['contract_end']) is not int)
            for row in receipts):
        raise SaveError('이적 거래 기록이 올바르지 않습니다.')
    from moonpa_economy_v15_1 import MARKET_NEWS_LIMIT
    news=getattr(w,'market_news',[])
    required={'season','week','fighter','fid','ca','buyer','buyer_tier','seller','seller_tier','fee','wage','contract_end','exchanges'}
    if type(news) is not list or len(news)>MARKET_NEWS_LIMIT or any(
            type(row) is not dict or set(row)!=required
            or any(type(row[key]) is not int for key in ('season','week','fid','buyer_tier','fee','wage','contract_end','exchanges'))
            or not (1<=row['season']<=game.season and 1<=row['week']<=52 and 1<=row['buyer_tier']<=4)
            or any(type(row[key]) is not str or not 1<=len(row[key])<=32 for key in ('buyer','fighter'))
            or type(row['ca']) not in (int,float) or not 0<=row['ca']<=200
            or min(row['fid'],row['fee'],row['wage'])<0 or not 0<=row['exchanges']<=3
            or (row['seller'] is None and row['exchanges'])
            or ((row['seller'] is not None or row['seller_tier'] is not None) and
                (type(row['seller']) is not str or not 1<=len(row['seller'])<=32 or
                 type(row['seller_tier']) is not int or not 1<=row['seller_tier']<=4))
            for row in news):
        raise SaveError('이적 속보 기록이 올바르지 않습니다.')
    if not valid_state(game.incoming_market):
        raise SaveError('받은 이적 제안 기록이 올바르지 않습니다.')
    if type(game.seed) is not int or game.seed!=w.seed or not 1<=game.season<=10000:
        raise SaveError('게임 시드 또는 시즌 정보가 올바르지 않습니다.')
    if not _valid_contract_talks(getattr(game, 'contract_talks', {}), game.season):
        raise SaveError('재계약 협상 상태가 올바르지 않습니다.')
    if type(game.week) is not int or not 1<=game.week<=51:
        raise SaveError('게임 주차가 올바르지 않습니다.')
    if game.phase not in ('tutorial','draft','fa','ready','report','elite','group'):
        raise SaveError('지원하지 않는 게임 진행 단계입니다.')
    if type(game.interactive) is not bool or type(w.guilds) is not dict or len(w.guilds)!=32:
        raise SaveError('게임 세계 정보가 올바르지 않습니다.')
    if w.player not in w.guilds or game.guild is not w.guilds[w.player]:
        raise SaveError('문파 소속 정보가 손상됐습니다.')
    if w.money.world is not w:
        raise SaveError('재정 장부의 세계 연결 정보가 손상됐습니다.')
    if hasattr(w,'player_journal'):
        from moonpa_player_ledger import validate
        if not validate(w,game.guild,w.player_journal):
            raise SaveError('누적 재정 장부의 잔액 또는 거래 기록이 일치하지 않습니다.')
    if hasattr(w,'season_tournament'):
        from moonpa_tournament import valid
        if not valid(w.season_tournament,w) or w.season_tournament['season']>game.season:
            raise SaveError('무투대회 대진 또는 점수 기록이 올바르지 않습니다.')
    policy=getattr(w,'player_treasury_policy','balanced')
    if type(policy) is not str or policy not in ('save','balanced','growth'):
        raise SaveError('자금 운용 정책이 올바르지 않습니다.')
    if type(w.rng) is not random.Random or type(w.names) is not NameRegistry:
        raise SaveError('게임 난수와 작명 기록이 손상됐습니다.')
    run=game.month_run
    if run is not None:
        keys={'season','start_week','month','end_week','reports','defense','rest','training','orders','group_mode'}
        if (type(run) is not dict or not keys <= set(run) or set(run)-keys-{'metrics_before'}
                or ('metrics_before' in run and not valid_metric_snapshot(run['metrics_before'])) or game.phase not in ('elite','group','ready','report')
                or run['season']!=game.season or type(run['start_week']) is not int
                or not 1<=run['start_week']<=game.week
                or run['month']!=month_number(run['start_week'])
                or run['end_week']!=MONTH_ENDS[run['month']-1]
                or not all(type(run[key]) is list for key in ('reports','defense','rest','training'))
                or run['orders'] is not None and type(run['orders']) is not list
                or len(run['reports'])>4 or type(run['group_mode']) is not bool):
            raise SaveError('진행 중인 월간 운영 정보가 손상됐습니다.')
    review = game.week_report.get('season_contracts') if isinstance(game.week_report, dict) else None
    if review is not None:
        if (type(review) is not dict or set(review) != {'playoff','released'}
                or game.phase != 'report' or game.week != 51 or game.month_run is not None
                or game.week_report.get('season') != game.season or not game.interactive):
            raise SaveError('시즌 말 재계약 단계가 올바르지 않습니다.')
        released, playoff = review['released'], review['playoff']
        expiring = {f.fid for f in game.guild.fighters if f.contract_end <= game.season}
        if (type(released) is not list or any(type(fid) is not int or fid not in expiring for fid in released)
                or len(set(released)) != len(released)
                or (playoff is not None and (type(playoff) is not list or len(playoff) != 3
                    or game.guild.gid not in playoff[:2] or any(type(gid) is not int or gid not in w.guilds
                        for gid in playoff[:2]) or type(playoff[2]) is not bool))):
            raise SaveError('시즌 말 재계약 결정이 올바르지 않습니다.')
    if game.elite_play is not None:
        state=game.elite_play
        if (game.phase!='elite' or not game.interactive or type(state) is not dict
                or state.get('stage') not in ('scene','decision','battle','aftermath')
                or type(game.pending_week) is not dict
                or not game.pending_week.get('elite_order')
                or game.practice or game.zone is not None):
            raise SaveError('정예 임무 진행 상태가 올바르지 않습니다.')
        team=game.pending_week['elite_order']['members']
        if (not 3<=len(team)<=5 or
                any(f not in game.guild.fighters for f in team)):
            raise SaveError('정예 임무 참가자 정보가 손상됐습니다.')
        if state['stage'] in ('scene','decision'):
            if game.battle is not None:
                raise SaveError('정예 임무 사건 단계에 전투 정보가 있습니다.')
        elif (type(game.battle) is not Battle or
                state['stage']=='battle' and game.battle.winner is not None or
                state['stage']=='aftermath' and (
                    game.battle.winner is None or 'elite_override' not in game.pending_week)):
            raise SaveError('정예 임무 전투 상태가 올바르지 않습니다.')
    elif game.phase=='elite':
        raise SaveError('정예 임무 진행 정보가 누락됐습니다.')
    elif game.phase=='group':
        group=game.group_play
        if (not game.interactive or type(group) is not dict or game.battle is not None
                or group.get('kind') not in ('territory','defense','conquest_duel','conquest_final','playoff','tournament')
                or (group['kind'] in ('territory','defense','conquest_duel','conquest_final','tournament')) != (game.pending_week is not None)):
            raise SaveError('진행 중인 단체전 정보가 올바르지 않습니다.')
    elif game.group_play is not None:
        raise SaveError('단체전 진행 단계가 누락됐습니다.')
    elif game.battle is not None:
        if type(game.battle) is not Battle or game.zone not in w.zones:
            raise SaveError('진행 중인 전투 정보가 손상됐습니다.')
        if game.pending_week is not None and game.practice:
            raise SaveError('주간 결산과 모의전 정보가 충돌합니다.')
    elif game.pending_week is not None:
        raise SaveError('진행 중인 결산 전투가 없습니다.')
    if any(type(f) is not Fighter or type(f.development) is not Development
           for g in w.guilds.values() for f in g.fighters):
        raise SaveError('문파원 성장 데이터가 손상됐습니다.')
    if any(type(g) is not Guild for g in w.guilds.values()):
        raise SaveError('문파 목록이 손상됐습니다.')
    checkpoint=w.checkpoints
    try:
        assert_world(w)
    except (AssertionError,KeyError,TypeError,ValueError,AttributeError) as error:
        raise SaveError('게임 장부 또는 편성 상태에 오류가 있습니다.') from error
    finally:
        w.checkpoints=checkpoint


def _discard_retired_fields(game):
    w = game.world
    if game.week_report:
        report = game.week_report
        for row in report.get('members',[]):
            row.pop('fatigue',None)
            row.pop('fatigue_change',None)
    report = game.week_report or {}
    for battle in (report.get('battle'),report.get('tactical_defense'),game.result):
        if battle:
            for row in battle.get('participants',[]):
                row.pop('fatigue',None)
    for rows in getattr(w,'growth_history',{}).values():
        for row in rows:
            row.pop('fatigue',None)
    for row in getattr(w,'growth_first',{}).values():
        row.pop('fatigue',None)


def create_save(game):
    """Return a JSON-compatible file envelope. Export must not change gameplay."""
    _validate(game)
    graph=Encoder().encode(game)
    raw=json.dumps(graph,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8')
    if len(raw)>MAX_RAW_BYTES:
        raise SaveError('저장 데이터가 너무 커 파일로 만들 수 없습니다.')
    return dict(format=FORMAT,version=VERSION,
                meta=dict(guild=game.guild.name,seed=game.seed,season=game.season,
                          week=game.week,month=month_number(game.week),phase=game.phase),
                checksum=hashlib.sha256(raw).hexdigest(),
                data=base64.b64encode(zlib.compress(raw,6)).decode('ascii'))


def load_save(envelope):
    """Return a fully checked, independent Campaign or raise without mutation."""
    if type(envelope) is not dict or set(envelope)!={'format','version','meta','checksum','data'}:
        raise SaveError('세이브 파일의 머리말이 올바르지 않습니다.')
    if envelope['format']!=FORMAT:
        raise SaveError('문파 키우기 저장 파일이 아닙니다.')
    if type(envelope['version']) is not int or envelope['version']!=VERSION:
        raise SaveError('지원하지 않는 세이브 버전입니다. (v3 파일 형식 1만 지원)')
    payload=envelope['data']
    if type(payload) is not str or len(payload)>MAX_FILE_CHARS:
        raise SaveError('저장 파일이 너무 크거나 데이터가 없습니다.')
    if type(envelope['checksum']) is not str or not re.fullmatch(r'[0-9a-f]{64}',envelope['checksum']):
        raise SaveError('세이브 검증값이 잘못되었습니다.')
    try:
        packed=base64.b64decode(payload,validate=True)
        inflate=zlib.decompressobj()
        raw=inflate.decompress(packed,MAX_RAW_BYTES+1)
        if len(raw)>MAX_RAW_BYTES or inflate.unconsumed_tail or not inflate.eof or inflate.unused_data:
            raise SaveError('저장 파일의 압축 내용이 손상되었거나 제한을 초과했습니다.')
        if hashlib.sha256(raw).hexdigest()!=envelope['checksum']:
            raise SaveError('세이브 파일의 무결성 검증에 실패했습니다.')
        graph=json.loads(raw)
        game=Decoder(graph).value(graph['root'])
        notables.ensure(game.world)
        _validate(game)
        _discard_retired_fields(game)
        expand_sites(game.world)
        meta=dict(guild=game.guild.name,seed=game.seed,season=game.season,
                  week=game.week,phase=game.phase)
        if envelope['meta'] not in (meta,dict(meta,month=month_number(game.week))):
            raise SaveError('세이브 요약과 실제 게임 데이터가 일치하지 않습니다.')
        # Keep committed battles intact; return old expedition crews only at safe phases.
        if game.pending_week is None and game.phase not in ('elite','group'):
            from moonpa_economy_v15_1 import retire_legacy_expeditions
            retire_legacy_expeditions(game.world)
        if not hasattr(game.world,'player_journal'):
            from moonpa_player_ledger import start
            start(game.world,game.guild,game.season,game.week,'migration')
        game.resume_month_defenses()
        return game
    except SaveError:
        raise
    except (ValueError,TypeError,KeyError,AttributeError,OverflowError,IndexError,
            RecursionError,UnicodeError,zlib.error) as error:
        raise SaveError('저장 파일이 손상됐거나 현재 게임에서 읽을 수 없습니다.') from error
