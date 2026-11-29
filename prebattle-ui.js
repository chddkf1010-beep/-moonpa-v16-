/* 8v8 prebattle editor. No combat simulation, no settlement, no arena mutation.
   It consumes a versioned input contract from engine/moonpa_prebattle.py. */
function tacticalSlots(formation) {
  const filled=formation.map((entry,index)=>({entry,index})).filter(slot=>slot.entry.id);
  const front=filled.filter(slot=>slot.entry.row==='front');
  const back=filled.filter(slot=>slot.entry.row==='back');
  const unused=Array.from({length:8},(_,index)=>index).filter(index=>!formation[index]?.id);
  for(const index of unused){
    const row=front.length<3||back.length>=5?'front':'back';
    (row==='front'?front:back).push({entry:{id:null,row,skills:[]},index});
  }
  return {front,back};
}

function placeTacticalMember(entries, index, row, member) {
  const next=Array.from({length:8},(_,i)=>entries[i]||{id:null,row:'back',skills:[]});
  const previous=next[index];
  if(!member){next[index]={id:null,row,skills:[]};return next;}
  const from=next.findIndex((entry,i)=>i!==index&&entry.id===member.id);
  const original=from>=0?next[from]:previous.id===member.id?previous:null;
  if(from>=0)next[from]={...previous,row:original.row};
  next[index]={id:member.id,row,skills:original?[...original.skills]:
    member.equipped.length?[...member.equipped]:member.skills.slice(0,1).map(skill=>skill.id)};
  return next;
}

function tacticalChecklist(plan,roster,enemy,mode,dirty){
  const rows=[], slots=plan.formation??[], filled=slots.map((e,i)=>({e,i,f:roster.find(f=>f.id===e.id)})).filter(x=>x.e.id);
  const add=(tone,text,indices=[])=>rows.push({tone,text,indices});
  const ids=new Set(filled.map(x=>x.e.id));
  add(filled.length===8&&ids.size===8?'ok':'error',`${ids.size}/8명 편성${ids.size!==filled.length?' · 중복 인원 있음':''}`,Array.from({length:8},(_,i)=>i).filter(i=>!slots[i]?.id));
  const unavailable=filled.filter(x=>!x.f||!x.f.available);
  add(unavailable.length?'error':'ok',unavailable.length?`출전 불가 ${unavailable.length}명 · ${unavailable.map(x=>x.f?.name??x.e.id).join(', ')}`:'편성 문파원 출전 가능',unavailable.map(x=>x.i));
  const front=filled.filter(x=>x.e.row==='front'),back=filled.filter(x=>x.e.row==='back');
  if(front.length<2||front.length>5)add('error',`전열 ${front.length}명 · 2~5명 필요`,front.map(x=>x.i));
  else add('ok',`전열 ${front.length}명 · 후열 ${back.length}명`);
  if(filled.length&&!back.some(x=>x.f?.role_id===4))add('warning','후열에 치유형 문파원이 없습니다.',back.map(x=>x.i));
  if(mode==='defense'&&filled.length&&!front.some(x=>x.f?.role_id===0))add('warning','방어전 전열에 수호형 문파원이 없습니다.',front.map(x=>x.i));
  const empty=filled.filter(x=>!x.e.skills?.length);
  if(empty.length)add('warning',`무공 미장착 ${empty.length}명 · ${empty.map(x=>x.f?.name??x.e.id).join(', ')}`,empty.map(x=>x.i));
  const overflow=filled.filter(x=>x.f&&(x.e.skills?.length??0)>x.f.slots);
  if(overflow.length)add('error',`무공 슬롯 초과 ${overflow.length}명`,overflow.map(x=>x.i));
  const locked=filled.filter(x=>x.f&&(x.e.skills??[]).some(k=>!x.f.skills?.some(sk=>sk.id===k)));
  if(locked.length)add('error',`미습득 또는 사용할 수 없는 무공 ${locked.length}명`,locked.map(x=>x.i));
  if(filled.length&&!empty.length&&!overflow.length&&!locked.length)add('ok','장착 무공 및 슬롯 정상');
  const roles=new Map();for(const x of filled)if(x.f){const role=x.f.role_id;roles.set(role,[...(roles.get(role)??[]),x]);}
  for(const group of roles.values())if(group.length>=4)add('warning',`${group[0].f.role} 역할 ${group.length}명 · 역할 편중 확인`,group.map(x=>x.i));
  if(!ids.has(plan.captain)||!ids.has(plan.deputy)||plan.captain===plan.deputy)add('error','대장·부대장 지정을 확인하세요.');
  const rivals=enemy?.members??[];
  if(filled.length===8&&filled.every(x=>Number.isFinite(x.f?.ca))&&rivals.length&&rivals.every(x=>Number.isFinite(x.ca))){
    const own=filled.reduce((n,x)=>n+x.f.ca,0)/8,opp=rivals.reduce((n,x)=>n+x.ca,0)/rivals.length;
    if(opp>0){const delta=(own-opp)/opp*100;add(delta<=-10?'warning':'ok',`평균 CA ${own.toFixed(1)} 대 ${opp.toFixed(1)} · 상대 대비 ${delta>=0?'+':''}${delta.toFixed(1)}%`);}
  }
  add(dirty?'warning':'ok',dirty?'저장되지 않은 편성 변경이 있습니다.':'저장되지 않은 변경 없음');
  return rows;
}

const prebattleUI=(()=>{
  let view=null,plan=null,diagnosis=null,comparison=null,picked=null,baseFormation=[],briefing='',dirty=false;
  const openSkills=new Set(), skillFilters=new Map();
  let undo=null,problemOnly=false,viewClock='';
  const clock=()=>`${state.seed}:${state.guild}:${state.season}:${state.week}`;
  const reset=()=>{view=null;plan=null;diagnosis=null;comparison=null;picked=null;baseFormation=[];briefing='';dirty=false;undo=null;problemOnly=false;viewClock='';openSkills.clear();skillFilters.clear();};
  const remember=()=>{undo={plan:clone(plan),dirty,diagnosis:clone(diagnosis),comparison:clone(comparison),briefing};};
  function revert(){if(!undo)return;({plan,dirty,diagnosis,comparison,briefing}=undo);undo=null;picked=null;render();notice('최근 편성 변경을 되돌렸습니다.');}
  const clone=value=>JSON.parse(JSON.stringify(value));
  const selected=()=>plan.formation.filter(x=>Number.isInteger(x.id)&&x.id>0);
  const roster=()=>view?.roster||[];
  const data=()=>({formation:selected().map(x=>({id:x.id,row:x.row,skills:[...x.skills]})),
                   captain:plan.captain,deputy:plan.deputy});
  const payload=()=>({mode:view.mode,zone_id:view.zone_id,data:data()});
  function load(mode,zone_id=null){
    const stamp=clock();
    const same=stamp===viewClock&&!!view;
    const resume=mode===undefined&&same;
    if(!same)reset();
    const requestedMode=mode??(resume?view.mode:'attack');
    const requestedZone=resume?view.zone_id:zone_id;
    return runMarket('prebattle_view',{mode:requestedMode,zone_id:requestedZone},result=>{
      const saved=result.plan||{formation:[],captain:null,deputy:null};
      const retain=resume&&result.mode===view.mode&&result.zone_id===view.zone_id&&
        JSON.stringify(saved.formation)===JSON.stringify(baseFormation)&&
        selected().every(entry=>result.roster.some(f=>f.id===entry.id&&f.available&&entry.skills.every(key=>f.skills.some(sk=>sk.id===key))));
      const lost=resume&&dirty&&!retain;
      view=result;viewClock=stamp;
      if(!retain){
        plan=clone(saved);diagnosis=view.diagnosis;comparison=null;picked=null;
        baseFormation=clone(plan.formation);
        briefing=view.briefing||'수동 편성 또는 부문주 자동편성을 진행하세요.';
        dirty=false;undo=null;problemOnly=false;
      }else if(dirty){diagnosis=null;comparison=null;}
      else diagnosis=result.diagnosis;
      render();
      if(lost)notice('명단 또는 저장 전술이 변경되어 이전 임시 편성을 복원할 수 없습니다.');
    });
  }
  function updated(message='편성이 변경되었습니다. 편성 진단을 눌러 평가를 갱신하세요.'){
    diagnosis=null;comparison=null;dirty=true;
    notice(message);
    render();
  }
  function skillLabel(key){
    const s=roster().flatMap(f=>f.skills).find(s=>s.id===key);
    return s?.name||key;
  }
  function abilityLabel(id,appointment){
    const f=roster().find(x=>x.id===id);
    return f?.[appointment+'_ability']?.label||'지정 필요';
  }
  function skillPicker(fighter, entry) {
    const filter=skillFilters.get(fighter.id)??'all';
    const rows=martialUI.sortedSkills(fighter.skill_catalog??fighter.skills,entry.skills,fighter.level,filter);
    return `<details data-pb-skill-picker ${openSkills.has(fighter.id)?'open':''}>
      <summary>무공 변경 · ${entry.skills.map(skillLabel).map(escapeText).join(', ')||'없음'}</summary>
      ${martialUI.filterBar(filter,'data-pb-skill-filter')}
      <p class="prebattle-skill-count" role="status">현재 장착 ${entry.skills.length}/${fighter.slots}</p>
      <p class="martial-shortage" data-pb-skill-error role="alert" hidden></p>
      <div class="prebattle-skills">${rows.length?rows.map(skill=>{
        const unlocked=martialUI.known(skill,fighter.level);
        return `<label class="${unlocked?'':'prebattle-skill-locked'}">
          <input type="checkbox" data-pb-skill="${escapeText(skill.id)}" ${entry.skills.includes(skill.id)?'checked':''}
            ${unlocked?'':'disabled'}>
          <span>${martialUI.tag(skill)}</span><span>${escapeText(skill.name)}</span>
          <small>${unlocked?martialUI.skillResources(skill):'잠김 · Lv.'+skill.level+' 필요'}</small></label>`;
      }).join(''):'<p class="muted-copy">이 역할의 무공이 없습니다.</p>'}</div>
    </details>`;
  }

  function render(){
    if(currentTab!=='warroom'||!view)return;
    const box=panel();
    const candidates=sortMembers('warroom-own',roster().filter(x=>x.available));
    const lanes=tacticalSlots(plan.formation);
    const current=data().formation;
    const checklist=tacticalChecklist(plan,roster(),view.enemy,view.mode,dirty);
    const problemSlots=new Set(checklist.filter(row=>row.tone!=='ok').flatMap(row=>row.indices));
    const kits=formation=>JSON.stringify(formation.filter(entry=>entry.id)
      .map(entry=>[entry.id,entry.skills]).sort((a,b)=>a[0]-b[0]));
    const changedSkills=kits(baseFormation)!==kits(current);
    const members=selected().map(x=>roster().find(f=>f.id===x.id)).filter(Boolean);
    const statsNames={strength:'근력',defense:'방어',stamina:'체력',agility:'민첩',
                      inner_power:'내공',sorcery:'주술',insight:'통찰',willpower:'의지'};
    const attrLine=f=>Object.entries(f.attrs).map(([k,v])=>`<span>${statsNames[k]||escapeText(k)} <b>${v}</b></span>`).join('');
    box.innerHTML=`<div class="prebattle-page">
      <section class="wood prebattle-heading">
        <div class="office-title"><div><h2>전술판</h2></div>
          <div class="inline-controls">
            <button type="button" data-pb-mode="attack" aria-pressed="${view.mode==='attack'}">점령전</button>
            <button type="button" data-pb-mode="defense" aria-pressed="${view.mode==='defense'}">방어전</button>
          </div></div>

        <label class="field">분석 대상 구역
          <select id="pb-zone" ${view.zones.length?'':'disabled'}>${view.zones.map(z=>
            `<option value="${z.id}" ${z.id===view.zone_id?'selected':''}>${siteTargetLabel(state.zones.find(site=>site.id===z.id)??{...z,owner_name:z.opponent})}</option>`).join('')}</select>
        </label>
        ${view.zones.length?'':`<p>이 모드에 선택할 수 있는 구역이 없습니다. 점령할 상대 구역 또는 현재 보유 구역이 필요합니다.</p>`}
      </section>
      ${view.enemy?`<section class="wood pb-check-board"><div class="office-title"><h3>편성 점검</h3><span>${checklist.filter(r=>r.tone!=='ok').length}건 확인</span></div><ul>${checklist.map(row=>`<li class="pb-check-${row.tone}"><span>${row.tone==='ok'?'✓':row.tone==='error'?'!':'△'}</span> ${escapeText(row.text)}</li>`).join('')}</ul><div class="controls"><button type="button" id="pb-problems" aria-pressed="${problemOnly}" ${!problemSlots.size&&!problemOnly?'disabled':''}>${problemOnly?'전체 슬롯 보기':'문제 있는 슬롯만 보기'}</button><button type="button" id="pb-undo" ${undo?'':'disabled'}>최근 변경 되돌리기</button></div></section><section class="wood field-board">
        <div class="office-title"><h3>8대8 진형</h3><span>${members.length===8?'편성 완료':(8-members.length)+'자리 부족'}</span></div>
        <div class="field-board-grid">
          <div class="field-side field-enemy"><h4>${escapeText(view.enemy.name)}</h4>
            ${['front','back'].map(row=>`<div class="field-lane"><strong>${row==='front'?'전열':'후열'}</strong><div>
              ${view.enemy.members.filter(f=>f.row===row).map(f=>`<span class="field-unit role-tone-${f.role_id}">${roleIcon(f.role_id)}${escapeText(f.name)}</span>`).join('')}
            </div></div>`).join('')}</div>
          <div class="field-divider" aria-label="중앙 교전선"></div>
          <div class="field-side field-allies"><h4>${escapeText(view.our_guild)}</h4>
            ${['front','back'].map(row=>`<div class="field-lane"><strong>${row==='front'?'전열':'후열'}</strong><div>
              ${lanes[row].map(({entry,index})=>{
                const f=candidates.find(item=>item.id===entry.id);
                return `<button type="button" data-field-slot="${index}" data-field-row="${row}" draggable="${!!f}" data-field-member="${f?.id??''}"
                  class="field-unit ${f?'role-tone-'+f.role_id:'field-empty'}" aria-label="${row==='front'?'전열':'후열'} ${index+1}번 ${f?escapeText(f.name):'빈 자리'}">
                  ${f?roleIcon(f.role_id)+escapeText(f.name):'빈 자리'}</button>`;
              }).join('')}
            </div></div>`).join('')}</div>
        </div>
        ${diagnosis?`<div class="field-metrics">${[['전선 유지력',diagnosis.frontline],['후열 원거리 화력',diagnosis.ranged_fire]]
          .map(([label,value])=>`<label>${label} <b>${value}/100</b><progress value="${value}" max="100"></progress></label>`).join('')}</div>`:''}
        <p id="field-instruction" class="muted-copy">${picked?'대상 슬롯을 선택하세요.':'문파원을 선택한 뒤 슬롯을 누르거나 끌어 놓으세요.'}</p>
        <details class="field-reserves"><summary>배치할 문파원 · ${candidates.length}명</summary><div class="field-pool">
          ${candidates.map(f=>`<button type="button" class="role-tone-${f.role_id}" draggable="true" data-field-pick="${f.id}"
            aria-pressed="${picked===f.id}">${roleIcon(f.role_id)}${escapeText(f.name)}</button>`).join('')}</div></details>
      </section><div class="prebattle-layout">
        <div class="prebattle-own">
          <section class="wood"><div class="office-title"><h3>출전 8명 · 아군 편성</h3><span>${members.length}/8명</span></div>
            <p class="muted-copy">전열은 2~5명입니다. 아래에서 열과 장착 무공을 세부 조정할 수 있습니다.</p>
            ${memberSortControl('warroom-own',{name:'이름',role:'역할',ca:'현재 전력',level:'레벨'})}
            <div class="prebattle-slots">${Array.from({length:8},(_,i)=>lanes.front.concat(lanes.back).find(slot=>slot.index===i)).map(({entry,index:i})=>{
              const f=roster().find(u=>u.id===entry.id);
              return `<article class="prebattle-slot ${problemSlots.has(i)?'pb-slot-problem':''}" data-pb-slot="${i}" ${problemOnly&&!problemSlots.has(i)?'hidden':''}>
                <div class="prebattle-slot-head"><strong>${i+1}번 · ${f?escapeText(f.name):'미배치'}</strong>
                  <select data-pb-member aria-label="${i+1}번 출전 문파원">
                    <option value="">선택</option>
                    ${candidates.map(u=>`<option value="${u.id}" ${entry.id===u.id?'selected':''}>${escapeText(u.name)} · ${escapeText(u.role)} · 전력 ${u.ca}</option>`).join('')}
                  </select>
                  <select data-pb-row aria-label="${i+1}번 전열 후열" ${f?'':'disabled'}>
                    <option value="front" ${entry.row==='front'?'selected':''}>전열</option>
                    <option value="back" ${entry.row==='back'?'selected':''}>후열</option>
                  </select>
                </div>
                ${f?`<div class="prebattle-unit-details"><small>Lv ${f.level} · 전력 ${f.ca} · 무공 ${entry.skills.length}/${f.slots}</small>
                  ${skillPicker(f,entry)}</div>`:''}</article>`;
            }).join('')}</div>
            <details class="martial-guide" ${changedSkills?'open':''}>
              <summary>장착 무공 변경 미리보기</summary>
              ${martialUI.comparison(baseFormation,current,roster(),'기존 편성 → 현재 선택')}
            </details>
          </section>
          <section class="wood prebattle-lead"><h3>대장·부대장</h3>
            <div class="prebattle-leader-grid"><label>대장<select id="pb-captain"><option value="">대장 선택</option>
              ${members.map(f=>`<option value="${f.id}" ${plan.captain===f.id?'selected':''}>${escapeText(f.name)}</option>`).join('')}</select></label>
              <label>부대장<select id="pb-deputy"><option value="">부대장 선택</option>
              ${members.map(f=>`<option value="${f.id}" ${plan.deputy===f.id?'selected':''}>${escapeText(f.name)}</option>`).join('')}</select></label></div>
            <p><strong>대장 효과</strong> · ${escapeText(abilityLabel(plan.captain,'captain'))}</p>
            <p><strong>부대장 효과</strong> · ${escapeText(abilityLabel(plan.deputy,'deputy'))}</p>
            <small>효과는 향후 8대8 전투 엔진에서 한 번만 계산하도록 패킷에 명시합니다. 이 화면에서는 적용되지 않습니다.</small>
          </section>
          <section class="wood"><h3>전술 진단</h3>
            ${diagnosis?`<div class="prebattle-diagnostics">${[
              ['전선 유지력',diagnosis.frontline],['후열 보호력',diagnosis.rear_protection],
              ['돌파력',diagnosis.breakthrough],['원거리 화력',diagnosis.ranged_fire]
            ].map(([label,n])=>`<label>${label} · <strong>${n}/100</strong><progress max="100" value="${n}"></progress></label>`).join('')}
              <p>${diagnosis.notes.map(escapeText).join(' ')}</p><small>${escapeText(diagnosis.meaning)}</small></div>`:
              '<p class="muted-copy">편성을 저장하거나 진단 버튼을 누르면 실제 문파원 능력치를 기준으로 평가합니다.</p>'}
            ${comparison?.after?`<div class="field-comparison"><strong>추천 편성 전후</strong>
              ${[['전선 유지력','frontline'],['후열 보호력','rear_protection'],['돌파력','breakthrough'],['원거리 화력','ranged_fire']]
                .map(([label,key])=>`<p>${label} <b>${comparison.before?.[key]??'미편성'} → ${comparison.after[key]}</b></p>`).join('')}</div>`:''}
            <div class="controls">
              <button id="pb-auto" type="button">부문주 자동편성</button>
              <button id="pb-preview" type="button">편성 진단</button>
              <button id="pb-save" class="primary" type="button" ${view.locked?'disabled':''}>편성 저장</button>
              <button id="pb-export" type="button" data-view-detail>8대8 입력 JSON 내보내기</button>
            </div>
            <p class="prebattle-brief"><strong>부문주 보고</strong> · ${escapeText(briefing)}</p>
            ${dirty?'<small>저장되지 않은 변경 사항이 있습니다.</small>':'<small>조회 화면 또는 저장된 편성입니다.</small>'}
          </section>
        </div>
        <aside class="prebattle-enemy">
          <details class="wood operation-disclosure" data-mode-disclosure id="pb-enemy-details" ${operationViewMode()==='detail'?'open':''}><summary>상대 정보 · ${escapeText(view.enemy.name)}</summary>
            <p><strong>${escapeText(view.enemy.name)}</strong> · ${view.enemy.members.length}명</p>
            <p class="muted-copy">${escapeText(view.enemy.note)}</p>
            <p class="muted-copy">상대 대장 ${escapeText(view.enemy.members.find(x=>x.id===view.enemy.captain)?.name||'')} /
                부대장 ${escapeText(view.enemy.members.find(x=>x.id===view.enemy.deputy)?.name||'')}</p>
            <p><strong>대장 효과</strong> · ${escapeText(view.enemy.members.find(x=>x.id===view.enemy.captain)?.captain_ability.label||'')}</p>
            <p><strong>부대장 효과</strong> · ${escapeText(view.enemy.members.find(x=>x.id===view.enemy.deputy)?.deputy_ability.label||'')}</p>
            ${memberSortControl('warroom-enemy',{name:'이름',role:'역할',ca:'현재 전력',level:'레벨',row:'전열·후열'})}
            <div class="prebattle-rivals">${sortMembers('warroom-enemy',view.enemy.members).map(f=>`<details>
              <summary><strong>${escapeText(f.name)}</strong> · ${escapeText(f.role)} · ${f.row==='front'?'전열':'후열'} · Lv ${f.level} · 전력 ${f.ca}</summary>
              <div class="prebattle-attrs">${attrLine(f)}</div>
              <p>장착 무공: ${f.equipped.map(key=>escapeText(f.skills.find(x=>x.id===key)?.name||key)).join(', ')}</p>
              <p class="muted-copy">무공 세부 효과: ${f.skills.filter(sk=>f.equipped.includes(sk.id)).map(sk=>
                escapeText(sk.name)+' (내공 '+sk.cost+', 대기 '+sk.cooldown+', 위력 '+sk.power+')').join(' / ')}</p>
            </details>`).join('')}</div>
          </details>
        </aside>
      </div>`:''}
      <section class="wood prebattle-foot">
        <h3>연무장</h3><p data-view-detail>${escapeText(view.note)}</p>
        <p class="muted-copy">연무장은 모든 문파원(부상·다른 임무 배치 포함)을 불러오고 점령전과 방어전 전술을 각각 저장합니다. 출전 8명·진형·대장·부대장·문파 무공 2종을 설정할 수 있습니다. 연습 전투는 재정·경험치·점령 상태에 영향을 주지 않습니다.</p>
        <button type="button" class="primary" id="pb-arena" ${view.locked?'disabled':''}>연무장에서 전술 설정·저장</button>
      </section>
    </div>`;
    bind();
  }
  function bind(){
    const root=panel();
    root.querySelectorAll('[data-pb-mode]').forEach(button=>button.onclick=()=>{
      if(dirty&&!confirm('저장하지 않은 편성 변경이 있습니다. 전투 모드를 바꾸시겠습니까?'))return;
      load(button.dataset.pbMode);
    });
    const zone=root.querySelector('#pb-zone');
    if(zone)zone.onchange=()=>{
      if(dirty&&!confirm('저장하지 않은 편성 변경이 있습니다. 구역을 바꾸시겠습니까?')){
        zone.value=String(view.zone_id);return;
      }
      load(view.mode,Number(zone.value));
    };
    if(!view.enemy)return;
    root.querySelector('#pb-undo').onclick=revert;
    root.querySelector('#pb-problems').onclick=()=>{problemOnly=!problemOnly;render();};
    bindSort(root,'warroom-own',render);
    bindSort(root,'warroom-enemy',render);
    function replace(index,row,id){
      if(busy)return;
      const member=roster().find(f=>f.id===id&&f.available);
      if(id&&!member){notice('출전 가능한 문파원을 선택하세요.');return;}
      remember();
      plan.formation=placeTacticalMember(plan.formation,index,row,member);
      const ids=selected().map(f=>f.id);
      if(!ids.includes(plan.captain))plan.captain=ids[0]??null;
      if(!ids.includes(plan.deputy)||plan.deputy===plan.captain)
        plan.deputy=ids.find(fid=>fid!==plan.captain)??null;
      picked=null;
      updated();
    }
    function pick(id){
      if(busy||!id)return;
      picked=picked===id?null:id;
      root.querySelectorAll('[data-field-pick]').forEach(button=>
        button.setAttribute('aria-pressed',String(Number(button.dataset.fieldPick)===picked)));
      root.querySelector('#field-instruction').textContent=picked?'대상 슬롯을 선택하세요.':'문파원을 선택한 뒤 슬롯을 누르거나 끌어 놓으세요.';
    }
    root.querySelectorAll('[data-field-pick],[data-field-member]').forEach(button=>{
      const id=Number(button.dataset.fieldPick??button.dataset.fieldMember);
      if(id)button.ondragstart=event=>{
        event.dataTransfer.setData('application/x-moonpa-fighter',String(id));
        event.dataTransfer.effectAllowed='move';
      };
      if(button.hasAttribute('data-field-pick'))button.onclick=()=>pick(id);
    });
    root.querySelectorAll('[data-field-slot]').forEach(button=>{
      const {fieldSlot,fieldRow,fieldMember}=button.dataset;
      button.onclick=()=>{
        if(!picked){pick(Number(fieldMember));return;}
        replace(Number(fieldSlot),fieldRow,picked);
        panel().querySelector('[data-field-slot="'+fieldSlot+'"]')?.focus({preventScroll:true});
      };
      button.ondragover=event=>{if(event.dataTransfer.types.includes('application/x-moonpa-fighter'))event.preventDefault();};
      button.ondrop=event=>{
        event.preventDefault();
        const id=Number(event.dataTransfer.getData('application/x-moonpa-fighter'));
        if(id)replace(Number(fieldSlot),fieldRow,id);
      };
    });
    root.querySelectorAll('[data-pb-slot]').forEach(slot=>{
      const index=Number(slot.dataset.pbSlot);
      slot.querySelector('[data-pb-member]').onchange=e=>replace(index,
        slot.querySelector('[data-pb-row]').value,Number(e.target.value));
      const row=slot.querySelector('[data-pb-row]');
      if(row)row.onchange=e=>{
        const entry=plan.formation[index];
        if(entry&&entry.row!==e.target.value){remember();entry.row=e.target.value;updated();}
      };
      const picker=slot.querySelector('[data-pb-skill-picker]');
      if(!picker)return;
      const entry=plan.formation[index],fighter=roster().find(f=>f.id===entry.id);
      const error=picker.querySelector('[data-pb-skill-error]');
      picker.ontoggle=()=>{
        if(!picker.isConnected)return;
        if(picker.open)openSkills.add(fighter.id);
        else openSkills.delete(fighter.id);
      };
      picker.querySelectorAll('[data-pb-skill-filter]').forEach(button=>button.onclick=()=>{
        if(busy)return;
        const filter=button.dataset.pbSkillFilter;
        openSkills.add(fighter.id);
        skillFilters.set(fighter.id,filter);
        render();
        panel().querySelector(`[data-pb-slot="${index}"] [data-pb-skill-filter="${filter}"]`)?.focus({preventScroll:true});
      });
      picker.querySelectorAll('[data-pb-skill]').forEach(input=>input.onchange=()=>{
        const key=input.dataset.pbSkill;
        if(input.checked&&entry.skills.length>=fighter.slots){
          input.checked=false;
          error.textContent='장착 슬롯이 가득 찼습니다. 먼저 무공을 해제하세요.';
          error.hidden=false;
          return;
        }
        remember();
        entry.skills=input.checked?[...entry.skills,key]:entry.skills.filter(id=>id!==key);
        openSkills.add(fighter.id);
        updated();
        panel().querySelector(`[data-pb-slot="${index}"] [data-pb-skill="${key}"]`)?.focus({preventScroll:true});
      });
    });
    root.querySelector('#pb-captain').onchange=e=>{
      remember();
      plan.captain=Number(e.target.value)||null;
      if(plan.captain===plan.deputy)plan.deputy=selected().find(x=>x.id!==plan.captain)?.id||null;
      updated();
    };
    root.querySelector('#pb-deputy').onchange=e=>{
      remember();
      plan.deputy=Number(e.target.value)||null;
      if(plan.captain===plan.deputy)plan.captain=selected().find(x=>x.id!==plan.deputy)?.id||null;
      updated();
    };
    const arenaButton=root.querySelector('#pb-arena');
    if(arenaButton)arenaButton.onclick=()=>{
      if(dirty&&!confirm('편성실에서 저장하지 않은 변경 사항이 있습니다. 연무장에서는 마지막 저장 편성부터 시작합니다. 이동하시겠습니까?'))return;
      openTacticsArena(view.mode,view.zone_id);
    };
    root.querySelector('#pb-auto').onclick=()=>runMarket('prebattle_auto',
      payload(),result=>{
        remember();
        plan=clone(result.plan);
        briefing=result.plan.briefing;
        comparison={before:result.before,after:result.diagnosis};
        diagnosis=result.diagnosis;dirty=true;picked=null;
        render();notice('부문주가 진형과 역할 구성을 바탕으로 편성을 제안했습니다.');
      });
    root.querySelector('#pb-preview').onclick=()=>runMarket('prebattle_preview',payload(),result=>{
      diagnosis=result.diagnosis;render();notice('현재 편성의 특성을 분석했습니다.');
    });
    root.querySelector('#pb-save').onclick=()=>runMarket('prebattle_save',payload(),result=>{
      view=result.view;plan=clone(result.view.plan);baseFormation=clone(plan.formation);
      diagnosis=result.diagnosis;dirty=false;undo=null;problemOnly=false;
      render();notice(view.mode==='attack'?'점령대 편성을 저장했습니다. 주간 운영에서 해당 구역을 선택하고 추천 편성을 누르세요.':'8대8 방어 편성을 저장했습니다.');
    });
    root.querySelector('#pb-export').onclick=()=>runMarket('prebattle_preview',payload(),result=>{
      diagnosis=result.diagnosis;
      const file=new Blob([JSON.stringify(result.packet,null,2)],{type:'application/json'});
      const href=URL.createObjectURL(file);
      const link=document.createElement('a');
      link.href=href;link.download='moonpa-prebattle-'+view.mode+'-'+view.zone_id+'.json';
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(href),500);
      render();notice('전투 입력 패킷을 내보냈습니다. 전투·보상 정산은 수행되지 않았습니다.');
    });
  }
  const hasUnsaved=()=>dirty&&viewClock===clock();
  return {load,reset,hasUnsaved};
})();
