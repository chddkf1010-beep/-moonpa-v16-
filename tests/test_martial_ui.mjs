import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';

const source=readFileSync(join(import.meta.dirname,'..','martial-ui.js'),'utf8');
const art=new Function('escapeText',source+'\nreturn martialUI;')(
  text=>String(text).replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'));
const skill=(id,tags,opts={})=>({id,name:id,mode:id,tags,target:'front',rank:0,level:1,
  cooldown:2,qi:14,cost:14,next_qi:12,power:0,unlocked:true,...opts});
const taunt=skill('taunt',['전열 방어','제어']);
const wall=skill('wall',['전열 방어','지원'],{target:'self',qi:18});
const locked=skill('advanced',['전열 방어'],{level:5,unlocked:false});
const member={id:7,role_id:0,level:1,slots:2,points:0,equipped:['taunt','wall'],skills:[taunt,wall,locked]};

test('recommendations and pairing reflect the real unlocks and base control effects',()=>{
  assert.deepEqual(new Set(art.recommend(member,'front').map(x=>x.skill.id)),new Set(['taunt','wall']));
  assert.equal(art.combinationsFor([taunt,wall]).length,1);
  const arrow=skill('arrow',['후열 공격']);
  assert.equal(art.combinationsFor([skill('advanced_pin',['후열 공격'],{mode:'pin'}),arrow]).length,0);
});
test('only valid selected slots are changed without reordering other skills',()=>{
  const current=['taunt','wall'];
  assert.deepEqual(art.slotAction(current,'strike',0,2),['strike','wall']);
  assert.deepEqual(art.slotAction(current,'wall',0,2),current);
  assert.deepEqual(art.slotAction(current,'strike',2,2),current);
  assert.deepEqual(art.slotAction(['taunt'],'strike',1,2),['taunt','strike']);
});
test('changing skills updates capability and effective qi instead of combat power',()=>{
  const before=[{id:7,skills:member.equipped}], after=[{id:7,skills:['wall']}];
  assert.equal(art.profile(before,[member]).qi,32);
  assert.equal(art.profile(after,[member]).control,0);
  const html=art.comparison(before,after,[member]);
  assert.match(html,/제어 기술 감소/);
  assert.match(html,/32 → 18/);
  assert.match(html,/개인 라운드 전투/);
});
test('the workshop does not save automatically and commits ordered slots explicitly',()=>{
  const root={innerHTML:'',querySelectorAll:()=>[]};
  const saved=[];
  art.mount(root,member,{locked:false,row:'front',save:(skills,callback)=>{
    saved.push(skills);
    callback({...member,equipped:skills});
  }});
  const click=(arts,data={})=>root.onclick({target:{closest:()=>({dataset:{arts,...data}})}});
  assert.match(root.innerHTML,/Lv\.5 자동 해금/);
  assert.match(root.innerHTML,/taunt \+ wall/);
  click('remove',{index:0});
  assert.equal(saved.length,0);
  assert.match(root.innerHTML,/저장 전 변경 사항/);
  click('save');
  assert.deepEqual(saved,[['wall']]);
  assert.match(root.innerHTML,/장착 저장 완료/);
  click('undo');
  assert.deepEqual(saved,[['wall'],['taunt','wall']]);
  assert.match(root.innerHTML,/최근 장착 변경을 되돌렸습니다/);
});

test('the workshop flags overflow and only saves after a slot is freed',()=>{
  const strike=skill('strike',['단일 돌파'],{level:4});
  const fighter={...member,level:4,max_qi:70,skills:[...member.skills,strike]};
  const root={innerHTML:'',querySelectorAll:()=>[]};
  const saved=[];
  art.mount(root,fighter,{save:(skills,done)=>{
    saved.push(skills);
    done({...fighter,equipped:skills});
  }});
  const click=(arts,data={})=>root.onclick({target:{closest:selector=>
    selector==='[data-arts]'?{dataset:{arts,...data}}:null}});
  assert.match(root.innerHTML,/전 기술 1회 사용 기준<\/small><\/dt><dd>38/);
  click('equip',{id:'strike'});
  assert.match(root.innerHTML,/장착 슬롯을 1개 초과/);
  assert.match(root.innerHTML,/data-arts-focus="save" disabled/);
  click('save');
  assert.deepEqual(saved,[]);
  click('equip',{id:'taunt'});
  click('save');
  assert.deepEqual(saved,[['wall','strike']]);
});

test('filters classify actual effects and sort equipped before locked skills',()=>{
  const arrow=skill('arrow',['후열 공격']);
  const pin=skill('pin',['제어']);
  const variant=skill('advanced_2_1',['후열 공격'],{mode:'pin',level:8,unlocked:false});
  const rows=[variant,arrow,pin];
  assert.equal(art.sortedSkills(rows,['pin'],5,'all')[0],pin);
  assert.deepEqual(art.sortedSkills(rows,[],5,'control'),[pin]);
  assert.deepEqual(art.sortedSkills(rows,[],5,'attack'),[arrow,variant]);
});
