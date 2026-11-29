import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
const source=readFileSync(join(import.meta.dirname,'..','prebattle-ui.js'),'utf8');
const {tacticalSlots,placeTacticalMember}=new Function(source.slice(0,source.indexOf('const prebattleUI'))+
  'return {tacticalSlots,placeTacticalMember};')();

test('the tactical board keeps eight slots and retains complete or irregular formations',()=>{
  const partial=[{id:5,row:'front',skills:['a']},{id:6,row:'back',skills:['b']}];
  const {front,back}=tacticalSlots(partial);
  assert.equal(front.length,3);
  assert.equal(back.length,5);
  assert.equal(new Set([...front,...back].map(slot=>slot.index)).size,8);
  const full=Array.from({length:8},(_,i)=>({id:i+1,row:i<5?'front':'back',skills:[]}));
  assert.equal(tacticalSlots(full).front.length,5);
});
test('swaps carry selected skills while the slot keeps its row',()=>{
  const before=[{id:5,row:'front',skills:['a']},{id:6,row:'back',skills:['b']}];
  const after=placeTacticalMember(before,0,'front',{id:6,equipped:['other']});
  assert.deepEqual(after.slice(0,2),[
    {id:6,row:'front',skills:['b']},{id:5,row:'back',skills:['a']}
  ]);
  assert.equal(before[0].id,5);
  assert.deepEqual(placeTacticalMember(after,1,'back',null)[1],{id:null,row:'back',skills:[]});
});
