import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
const root = join(import.meta.dirname, '..');
const source = readFileSync(join(root, 'management.js'), 'utf8');
const start = source.indexOf('function guildIdentity(');
const end = source.indexOf('function showOpening(');
assert.ok(start > -1 && end > start, 'draft helpers must stay above showOpening');
const data = new Map();
const localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
const {draftRoleNeeds,draftFilterCandidates,draftReinforcement,readDraftPreferences,writeDraftPreferences,draftCandidateCard,candidateRecommendations,candidateBadges} = new Function('window','number','money','escapeText','portrait',
  source.slice(start, end) + '\nreturn {draftRoleNeeds,draftFilterCandidates,draftReinforcement,readDraftPreferences,writeDraftPreferences,draftCandidateCard,candidateRecommendations,candidateBadges};')({localStorage},String,n=>n+'냥',String,()=>'');

const fighter = (id, role_id, ca) => ({id, role_id, ca, name: 'F' + id});
const lineup = {size:8, role_counts:[3,2,0,1,0,2], role_needs:[0,0,4,1,5,0]};

test('role diagnosis uses the counts and priorities supplied by the engine', () => {
  const {counts, needs, short} = draftRoleNeeds(lineup);
  assert.deepEqual(counts, [3,2,0,1,0,2]);
  assert.deepEqual(needs, [0,0,4,1,5,0]);
  assert.deepEqual(short, ['사수', '주술', '치유']);
});

test('an incomplete lineup does not mark every role for reinforcement', () => {
  const incomplete = {size:0, role_counts:[0,0,0,0,0,0], role_needs:[5,4,4,3,5,3]};
  const {needs, short} = draftRoleNeeds(incomplete);
  assert.deepEqual(needs, [0,0,0,0,0,0]);
  assert.deepEqual(short, []);
});

test('role and need-only filters combine, and rows carry the need weight', () => {
  const {needs} = draftRoleNeeds(lineup);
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
  assert.match(draft, /draftRoleNeeds\(draft\.lineup\)/);
  assert.match(draft, /draftFilterCandidates\(draft\.candidates/);
  assert.match(draft, /조건에 맞는 신인 후보가 없습니다/);
  assert.match(source, /const draftSorts=\{[^}]*need:'주력 8인 부족 역할'/);
});


test('draft badges give the actual count behind the recommendation', () => {
  const {counts}=draftRoleNeeds(lineup);
  assert.deepEqual(draftReinforcement({role_id:4,need:5},counts),{badge:'우선 보강',reason:'주력 8인에 치유 없음'});
  assert.deepEqual(draftReinforcement({role_id:3,need:1},counts),{badge:'추가 보강',reason:'주력 8인에 주술 1명'});
  assert.equal(draftReinforcement({role_id:0,need:0},counts),null);
});

test('draft choices persist with safe defaults for invalid browser preferences', () => {
  const chosen={role:'4',needOnly:true,key:'need',ascending:true};
  writeDraftPreferences(chosen);
  assert.deepEqual(readDraftPreferences(),chosen);
  writeDraftPreferences({role:'invalid',needOnly:1,key:'invalid',ascending:'true'});
  assert.deepEqual(readDraftPreferences(),{role:'all',needOnly:false,key:'pa',ascending:false});
  data.set('moonpa.draft.preferences.v1','corrupt');
  assert.deepEqual(readDraftPreferences(),{role:'all',needOnly:false,key:'pa',ascending:false});
});


test('candidate card exposes comparable values and preserves the draft pick control',()=>{
  const row={id:23,name:'온청',age:17,role:'치유형',role_id:4,need:5,ca:84,pa:162,wage:12};
  const html=draftCandidateCard(row,draftRoleNeeds(lineup).counts,true);
  assert.match(html,/현재 전력<\/dt><dd>84[\s\S]*잠재력<\/dt><dd>162[\s\S]*주급<\/dt><dd>12냥/);
  assert.match(html,/우선 보강[\s\S]*주력 8인에 치유 없음/);
  assert.match(html,/data-pick="23"[^>]*disabled/);
});

test('recommendation is capped at three and excludes unavailable candidates',()=>{
  const candidates=Array.from({length:7},(_,i)=>({id:i,role_id:4,ca:80,pa:145+i,eligible:i!==6}));
  const featured=candidateRecommendations(candidates,{4:5});
  assert.deepEqual([...featured],[5,4,3]);
  const html=candidateBadges({...candidates[5],pa:160,fee:100,notable:{rarity:'named'}},{
    counts:{4:1},needs:{4:5},featured,team:[{role_id:4,ca:79}],cash:150
  });
  assert.match(html,/추천.*치유 보강.*고잠재력.*주력 편입 후보.*네임드.*계약금 부담/);
});
