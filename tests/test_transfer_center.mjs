import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
const source=readFileSync(join(import.meta.dirname,'..','transfer-center.js'),'utf8');
const center=new Function('escapeText','money','signedMoney',source+'\nreturn transferCenter;')(
  value=>String(value).replaceAll('<','&lt;'),n=>n+'냥',n=>(n>0?'+':'')+n+'냥'
);
const roster=[{id:1,role_id:4,ca:110,wage:30},{id:2,role_id:0,ca:70,wage:12}];
const candidates=[
  {id:3,name:'치유 신인',role_id:4,ca:95,pa:150,wage:20},
  {id:4,name:'전열 지원',role_id:1,ca:105,pa:143,wage:38},
  {id:5,name:'후열 사수',role_id:2,ca:80,pa:158,wage:10}
];
test('purpose changes the actual shortlist and ranking without mutating candidates',()=>{
  assert.deepEqual(center.purposeRows(candidates,'need',{4:4,2:2}).map(f=>f.id),[3,5]);
  assert.deepEqual(center.purposeRows(candidates,'ca',{}).map(f=>f.id),[4,3,5]);
  assert.deepEqual(center.purposeRows(candidates,'value',{}).map(f=>f.id),[5,3,4]);
  assert.deepEqual(center.purposeRows(candidates,'rear',{}).map(f=>f.id),[5]);
  assert.deepEqual(center.purposeRows(candidates,'front',{}).map(f=>f.id),[4]);
  assert.deepEqual(candidates.map(f=>f.id),[3,4,5]);
});
test('preview accounts for the players sent, retained wages, role counts and exact cash',()=>{
  const game={cash:900,roster,transfer_center:{}};
  const delta=center.impact(game,{incoming:[candidates[2]],outgoing:[roster[0]],cash:-120});
  assert.deepEqual(delta.cash,[900,780]);
  assert.deepEqual(delta.wage,[42,22]);
  assert.deepEqual(delta.size,[2,2]);
  assert.deepEqual(delta.roles,[['사수',0,1],['치유',1,0]]);
  assert.equal(game.roster.length,2);
  assert.match(center.impactMarkup(delta),/900냥 → 780냥/);
});
test('expired bids show urgency only while open and expired payments stay empty',()=>{
  const game={cash:900,roster,incoming:{offers:[
    {status:'open',remaining:1},{status:'expired',remaining:0,fighter_name:'만료 무인',season:1}
  ]},transfer_center:{live:[{id:3,name:'후보',turn:2,max_turns:4}]}};
  assert.match(center.summary(game),/1주 남음 1건/);
  assert.match(center.receipts(game),/만료 무인.*제안 만료.*현금 이동 없음/s);
});
