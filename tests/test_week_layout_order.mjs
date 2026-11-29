import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';

const root = join(import.meta.dirname, '..');
const source = readFileSync(join(root, 'management.js'), 'utf8');
const start = source.indexOf('function showWeek()');
const end = source.indexOf('function weeklyBriefing(');
const week = source.slice(start, end);

test('monthly planning keeps the assignment grid above the zone map', () => {
  const grid = week.indexOf('class="management-grid"');
  const map = week.indexOf('${zoneMap()}');
  assert.ok(grid > -1, 'management grid missing');
  assert.ok(map > -1, 'zone map missing');
  assert.ok(grid < map, 'zone map must not push the planning grid below the fold');
  assert.doesNotMatch(week, /class="week-top"/, 'retired two-column week shell should be gone');
});

test('side board exposes defense, target and attack before the budget block', () => {
  const defense = week.indexOf('id="defense-recommend"');
  const target = week.indexOf('id="target-zone"');
  const attack = week.indexOf('id="recommend"');
  const budget = week.indexOf('id="week-budget"');
  for (const [name, index] of [['defense', defense], ['target', target], ['attack', attack], ['budget', budget]])
    assert.ok(index > -1, name + ' control missing');
  assert.ok(defense < budget, 'defense recommendation should be visible before the budget detail');
  assert.ok(target < budget, 'target picker should be visible before the budget detail');
  assert.ok(attack < budget, 'attack recommendation should be visible before the budget detail');
});

test('zone tiles keep their target-selection wiring and scroll back to the plan', () => {
  assert.match(week, /data-zone-tile/);
  assert.match(week, /#target-zone'\)\.value=z\.id/);
  assert.match(week, /scrollIntoView\(\{block:'center'\}\)/);
});
