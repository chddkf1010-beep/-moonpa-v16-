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
  extract('weeklyBriefing') + '\nreturn weeklyBriefing;')(state, siteName, money, escapeText, () => []);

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
