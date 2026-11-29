import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
const root = join(import.meta.dirname, '..');
const source = readFileSync(join(root, 'management.js'), 'utf8');
const start = source.indexOf('const DRAFT_ROLE_NAMES');
const end = source.indexOf('function showOpening(');
assert.ok(start > -1 && end > start, 'draft helpers must stay above showOpening');
const {draftRoleNeeds, draftFilterCandidates} = new Function(
  source.slice(start, end) + '\nreturn {draftRoleNeeds,draftFilterCandidates};')();

const fighter = (id, role_id, ca) => ({id, role_id, ca, name: 'F' + id});
const roster = [
  fighter(1, 0, 150), fighter(2, 0, 140), fighter(3, 0, 130),
  fighter(4, 1, 120), fighter(5, 1, 110), fighter(6, 3, 100),
  fighter(7, 5, 90), fighter(8, 5, 80),
  fighter(9, 4, 10), fighter(10, 2, 5)
];

test('role diagnosis uses the actual top-8 by CA, not the whole roster', () => {
  const {counts, needs, missing, short, size} = draftRoleNeeds(roster);
  assert.equal(size, 8);
  assert.deepEqual(counts, [3, 2, 0, 1, 0, 2]);
  assert.deepEqual(missing, ['사수', '치유']);
  assert.deepEqual(short, ['사수', '주술', '치유'], 'one-member roles are still under strength');
  assert.equal(needs[4], 5, 'missing healer is the highest reinforcement need');
  assert.equal(needs[2], 4, 'missing archer is next');
  assert.equal(needs[0], 0, 'three guardians need no reinforcement');
  assert.equal(needs[5], 0, 'two assassins need no reinforcement');
});

test('a single fighter in a role lowers but does not remove the need', () => {
  const {needs} = draftRoleNeeds([fighter(1, 0, 100), fighter(2, 1, 90)]);
  assert.equal(needs[0], 3);
  assert.equal(needs[1], 2);
  assert.equal(needs[3], 3);
});

test('role and need-only filters combine, and rows carry the need weight', () => {
  const {needs} = draftRoleNeeds(roster);
  const candidates = [
    {...fighter(101, 4, 70), role: '치유'},
    {...fighter(102, 2, 80), role: '사수'},
    {...fighter(103, 0, 120), role: '수호'},
    {...fighter(104, 4, 60), role: '치유'}
  ];
  assert.deepEqual(draftFilterCandidates(candidates, '4', false, needs).map(f => f.id), [101, 104]);
  assert.deepEqual(draftFilterCandidates(candidates, 'all', true, needs).map(f => f.id), [101, 102, 104]);
  assert.deepEqual(draftFilterCandidates(candidates, '0', true, needs).map(f => f.id), []);
  assert.equal(draftFilterCandidates(candidates, '4', false, needs)[0].need, 5);
});

test('draft screen exposes role chips, a need-only toggle and a gap sort', () => {
  const draft = source.slice(source.indexOf('const draft=state.draft;'), source.indexOf("bindSort(screen,'draft'"));
  assert.ok(draft.length > 1000, 'draft render block should be found');
  assert.match(draft, /data-draft-role=/);
  assert.match(draft, /id="draft-need-only"/);
  assert.match(draft, /draftRoleNeeds\(state\.roster\)/);
  assert.match(draft, /draftFilterCandidates\(draft\.candidates/);
  assert.match(draft, /조건에 맞는 신인 후보가 없습니다/);
  assert.match(source, /const draftSorts=\{[^}]*need:'주력 8인 부족 역할'/);
});
