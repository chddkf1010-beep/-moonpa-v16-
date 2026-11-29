import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
const root = join(import.meta.dirname, '..');
const source = readFileSync(join(root, 'management.js'), 'utf8');

function extract(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start > -1, name + ' missing');
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(name + ' not closed');
}

const state = {month: 1, guild: '청운문'};
const siteName = (id, name) => name || '구역 ' + id;
const money = value => Number(value).toLocaleString('ko-KR');
const escapeText = value => String(value ?? '');
const brief = () => new Function('state', 'siteName', 'money', 'escapeText', 'defenseReports',
  ['settlementContests','settlementContestCards','weeklyBriefing'].map(extract).join('\n') + '\nreturn weeklyBriefing;')(state, siteName, money, escapeText, r=>r.tactical_defenses??[]);

const report = battle => ({
  season: 2, month: 1, week: 1, end_week: 4, cash_change: 312, members: [],
  battle,
  briefing: {
    tier_before: 4, rank_before: 8, tier: 4, rank: 7,
    territories_before: 1, territories: 1, defenses: [],
    next: {stage: 'week', ready: 8, injured: 0, away: 0, fixed: 100, debt: 0, exposed: [], target: null}
  }
});

test('a failed conquest is reported in the monthly summary with its injuries', () => {
  const html = brief()(report({
    practice: false, success: false, zone: 3, zone_name: '노구진',
    participants: [
      {side: 0, name: '이청', injured: 2},
      {side: 0, name: '설하', injured: 0},
      {side: 1, name: '적수', injured: 1}
    ]
  }));
  assert.match(html, /노구진 점령전/);
  assert.match(html, /패배/);
  assert.match(html, /부상 이청/);
  assert.doesNotMatch(html, /부상 적수/);
});

test('a successful conquest reports the win and no-injury state', () => {
  const html = brief()(report({
    practice: false, success: true, zone: 5, zone_name: '흑풍채',
    participants: [{side: 0, name: '이청', injured: 0}]
  }));
  assert.match(html, /흑풍채 점령전/);
  assert.match(html, /승리/);
  assert.match(html, /부상 없음/);
});

test('practice battles and months without a battle add no conquest line', () => {
  const practice = brief()(report({practice: true, success: true, zone: 3, zone_name: '노구진', participants: []}));
  assert.doesNotMatch(practice, /점령전/);
  assert.doesNotMatch(brief()(report(null)), /점령전/);
});


test('one card joins three attackers, their qualifier order and the final defense', () => {
  const fixture=report(null);
  fixture.defense_qualifiers=[
    {week:2,zone:3,sides:['화산','무당'],winner:'무당'},
    {week:2,zone:3,sides:['무당','소림'],winner:'소림'}
  ];
  fixture.briefing.defenses=[
    {week:2,zone:3,zone_name:'노구진',attacker:'소림',held:true},
    {week:3,zone:3,zone_name:'노구진',attacker:'곤륜',held:false}
  ];
  fixture.tactical_defenses=[
    {...fixture.briefing.defenses[0],participants:[{side:0,injured:2,name:'철무진'}],gross_loss:0}
  ];
  const html=brief()(fixture);
  assert.equal(html.match(/<article class="settlement-contest">/g)?.length,1);
  assert.match(html,/노구진 · 2주 · 방어전/);
  assert.match(html,/공격 문파 화산 · 무당 · 소림/);
  assert.match(html,/무당 진출.*소림 진출/s);
  assert.match(html,/최종전 소림 vs 우리 수비대 · <strong>방어 성공/);
  assert.match(html,/아군 부상 철무진/);
  assert.match(html,/곤륜의 노구진 공격/);
  assert.doesNotMatch(html,/소림의 노구진 공격/);
});

test('if our attackers lose the qualifier, the final credits the rival', () => {
  const fixture=report(null);
  fixture.conquest_duels=[{week:1,zone:3,sides:['청운문','화산'],winner:'화산'}];
  fixture.conquest_final={zone:3,attacker:'화산',success:true};
  const html=brief()(fixture);
  assert.match(html,/최종전 화산 · <strong>점령 성공/);
  assert.doesNotMatch(html,/우리 공격대 ·/);
});
