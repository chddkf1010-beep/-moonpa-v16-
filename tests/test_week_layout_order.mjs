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


const checks = new Function(source.slice(source.indexOf('function monthlyBattleChecks('),start)
  + '\nreturn monthlyBattleChecks;')();
const roster=Array.from({length:24},(_,i)=>({id:i+1}));
const assign=(ids,role)=>Object.fromEntries(ids.map(id=>[id,role]));
const eight=Array.from({length:8},(_,i)=>i+1);

test('the checklist requires a legal target only for a full attack crew', () => {
  const attack=assign(eight,'attack');
  const zones=[{id:10}];
  const blocked=checks(roster,attack,11,zones,0);
  assert.deepEqual(blocked.rows.map(r=>r.level),['required']);
  assert.equal(blocked.rows[0].focus,'#target-zone');
  assert.deepEqual(checks(roster,attack,10,zones,0).rows,[]);
  assert.deepEqual(checks(roster,{},10,zones,0).rows.map(r=>r.level),['optional']);
});

test('partial crews prompt for fallback and an empty garrison stays optional', () => {
  const partial=checks(roster,{1:'attack',2:'defend'},null,[],1);
  assert.deepEqual(partial.rows.map(r=>r.level),['confirm','confirm']);
  assert.deepEqual(checks(roster,{},null,[],1).rows.map(r=>r.level),['optional']);
  assert.equal(checks(roster,{2:'defend'},null,[],0).rows[0].level,'required');
});

test('the checklist counts expedition commitments and excludes canceled partial attacks', () => {
  const away=roster.map(f=>f.id===22?{...f,expedition:true}:f);
  const ids=Array.from({length:20},(_,i)=>i+1);
  assert.equal(checks(away,assign(ids,'training'),null,[],0).rows[0].level,'required');
  const partial={...assign(ids.slice(0,19),'training'),21:'attack'};
  assert.deepEqual(checks(away,partial,null,[],0).rows.map(r=>r.level),['confirm']);
});
