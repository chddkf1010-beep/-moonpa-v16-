/* Roster-only management view. Assignment controls stay in monthly planning. */
function rosterBatchPlan(roster,ids,assignments,action){
  const chosen=roster.filter(f=>ids.has(f.id));
  const next={...assignments};
  const eligible=chosen.filter(f=>!f.expedition&&(action==='rest'?next[f.id]!=='rest':['attack','defend'].includes(next[f.id])));
  for(const f of eligible){if(action==='rest')next[f.id]='rest';else delete next[f.id];}
  const reserved=roster.filter(f=>f.expedition||(next[f.id]&&next[f.id]!=='auto')).length;
  return {next,eligible,skipped:chosen.length-eligible.length,valid:action!=='rest'||reserved<=20,reserved};
}

const rosterUI = (() => {
  const defaults = () => ({query:'',role:'all',rarity:'all',status:'all',caMin:'',paMin:'',gapMin:'',sort:'ca',density:'comfortable',view:'all'});
  let filters = defaults();
  const selected=new Set();
  let selectionClock='',focusChoice='balanced';
  const focusOptions=[['balanced','균형 수련'],['attack','공격 특화'],['defense','방어 특화'],['ranged','원거리 특화'],['internal','내공 특화'],['support','생존·지원 특화']];
  const gapOf = member => Math.max(0,Number(member.pa)-Number(member.ca));
  const stateOf = member => member.expedition ? 'expedition' : member.injured ? 'injured' : 'ready';
  const labelOf = member => member.expedition ? '원정 중' : member.injured ? '부상 ' + member.injured + '주' : '정상';
  const rarityOf = member => member.notable?.rarity || 'normal';
  const strengthPercent = value => Math.min(100,Math.max(0,100 * Number(value) / 200)).toFixed(1);
  function filterRows(roster, criteria=filters) {
    const query = String(criteria.query || '').trim().toLocaleLowerCase();
    const results = roster.filter(member => {
      if (query && ![member.name,member.role,member.notable?.title,member.personal_title]
        .some(value => String(value || '').toLocaleLowerCase().includes(query))) return false;
      if (criteria.role !== 'all' && member.role !== criteria.role) return false;
      if (criteria.rarity !== 'all' && rarityOf(member) !== criteria.rarity) return false;
      if (criteria.status !== 'all' && stateOf(member) !== criteria.status) return false;
      if (criteria.caMin !== '' && Number(member.ca) < Number(criteria.caMin)) return false;
      if (criteria.paMin !== '' && Number(member.pa) < Number(criteria.paMin)) return false;
      if (criteria.gapMin !== '' && gapOf(member) < Number(criteria.gapMin)) return false;
      return true;
    });
    const sort = {
      ca:(a,b)=>b.ca-a.ca, pa:(a,b)=>b.pa-a.pa, gap:(a,b)=>gapOf(b)-gapOf(a),
      lv:(a,b)=>b.lv-a.lv, wage:(a,b)=>b.wage-a.wage,
      contract:(a,b)=>a.contract_end-b.contract_end,
      name:(a,b)=>String(a.name).localeCompare(String(b.name),'ko')
    }[criteria.sort] || ((a,b)=>b.ca-a.ca);
    return results.sort((a,b)=>sort(a,b)||Number(a.id)-Number(b.id));
  }
  function option(value,label,current) {
    return '<option value="' + escapeText(value) + '"' + (value === current?' selected':'') + '>' + escapeText(label) + '</option>';
  }
  function meter(value,className,label) {
    return '<span class="roster-meter" role="meter" aria-label="' + escapeText(label) +
      '" aria-valuemin="0" aria-valuemax="200" aria-valuenow="' + Math.min(200,Math.max(0,Number(value))) +
      '"><i class="' + className + '" style="width:' + strengthPercent(value) + '%"></i></span>';
  }
  function row(member,season) {
    const status = stateOf(member);
    const duration = Math.max(0,Number(member.contract_end)-Number(season)+1);
    const near = duration <= 1;
    return '<tr class="roster-rich-row" data-roster-id="' + Number(member.id) + '">' +
      '<th scope="row"><div class="roster-identity"><input class="roster-select" type="checkbox" data-batch-select="' + Number(member.id) + '" aria-label="' + escapeText(member.name) + ' 선택" ' + (selected.has(member.id)?'checked':'') + ' ' + (state.phase==='ready'?'':'disabled') + '><span class="member-face">' + portrait(member) + '</span>' +
      '<span class="roster-identity-text"><button type="button" class="member-link" data-roster-detail="' + Number(member.id) + '">' +
      escapeText(member.name) + '</button><small>' + roleIcon(member.role_id) + escapeText(member.role) +
      (member.personal_title?' · ' + escapeText(member.personal_title):'') + '</small>' +
      (member.notable ? heroTag(member) : '') + '</span></div></th>' +
      '<td><div class="roster-power"><b>' + Number(member.ca).toFixed(1) + '</b>' +
      meter(member.ca,'roster-ca','현재 전력') + monthlyDeltaMarkup(monthlyMemberChange(member.id)?.ca) + '</div></td>' +
      '<td><div class="roster-power"><b>' + Number(member.pa).toFixed(1) + '</b>' +
      meter(member.pa,'roster-pa','잠재력') + monthlyDeltaMarkup(monthlyMemberChange(member.id)?.pa) + '</div></td>' +
      '<td class="roster-gap">+' + gapOf(member).toFixed(1) +
      '<small>Lv ' + Number(member.lv) + '</small></td>' +
      '<td><span class="roster-state ' + status + '">' + escapeText(labelOf(member)) + '</span></td>' +
      '<td><span class="' + (near?'roster-contract-warning':'') + '">' + duration + '시즌</span></td>' +
      '<td>' + money(member.wage) + '<small class="roster-wage-note">주급</small></td>' +
      '<td><button type="button" class="roster-detail-button" data-roster-detail="' + Number(member.id) +
      '" aria-label="' + escapeText(member.name) + ' 상세 보기">상세</button></td></tr>';
  }
  function roleGroups(rows,season) {
    const groups=new Map();
    for(const member of rows){
      if(!groups.has(member.role))groups.set(member.role,{role:member.role,id:member.role_id,members:[],expiring:0});
      const group=groups.get(member.role);
      group.members.push(member);
      if(member.contract_end<=season)group.expiring++;
    }
    return [...groups.values()].sort((a,b)=>(a.id??99)-(b.id??99)||a.role.localeCompare(b.role,'ko'));
  }
  function rowsMarkup(roster,season) {
    const rows = filterRows(roster);
    const count='<p class="roster-result-count" aria-live="polite">검색 결과 <strong>' + rows.length +
      '</strong>명 / 전체 ' + roster.length + '명</p>';
    if(!rows.length)return count+uiStateMessage('empty',
      roster.length?'조건에 맞는 문파원이 없습니다.':'등록된 문파원이 없습니다.',
      roster.length?'다른 역할이나 검색어를 선택하세요.':'시장에서 문파원을 영입하면 명부에 표시됩니다.',
      roster.length?'<button type="button" class="action-destructive" data-roster-reset>필터 초기화</button>':'');
    const bodies=filters.view==='role'?roleGroups(rows,season).map(group=>
      '<tbody class="roster-role-group"><tr><th scope="rowgroup" colspan="8">' + escapeText(group.role) +
      ' <span>' + group.members.length + '명 · 이번 시즌 계약 종료 ' + group.expiring + '명</span></th></tr>' +
      group.members.map(member=>row(member,season)).join('') + '</tbody>').join(''):
      '<tbody>'+rows.map(member=>row(member,season)).join('')+'</tbody>';
    return count+'<div class="table-scroll roster-rich-scroll"><table class="roster-rich-table ' +
      (filters.density === 'compact' ? 'compact' : 'comfortable') +
      '"><thead><tr><th>문파원</th><th>현재 전력</th><th>잠재력</th><th>성장 여지</th>' +
      '<th>상태</th><th>계약</th><th>봉록</th><th>상세</th></tr></thead>'+bodies+'</table></div>';
  }
  function batchBar(roster,season){
    const count=selected.size,enabled=state.phase==='ready'&&!state.dead;
    return '<section class="roster-batch" aria-label="문파원 일괄 관리"><div class="roster-batch-top"><strong>일괄 관리 · <span data-batch-count>'+count+'</span>명 선택</strong><span class="muted-copy">필터 밖 선택도 유지</span></div>'+
      '<div class="controls"><button type="button" data-batch-pick="all" '+(enabled?'':'disabled')+'>전체 선택</button>'+
      '<button type="button" data-batch-pick="visible" '+(enabled?'':'disabled')+'>검색 결과 선택</button>'+
      '<button type="button" data-batch-pick="expiring" '+(enabled?'':'disabled')+'>계약 만료 예정만</button>'+
      '<button type="button" data-batch-pick="clear" '+(enabled?'':'disabled')+'>선택 해제</button></div>'+
      '<div class="controls"><label>수련 방향 <select data-batch-focus '+(enabled?'':'disabled')+'>'+focusOptions.map(([key,name])=>option(key,name,focusChoice)).join('')+'</select></label>'+
      '<button type="button" data-batch-action="focus" '+(enabled&&count?'':'disabled')+'>수련 방향 적용</button>'+
      '<button type="button" data-batch-action="rest" '+(enabled&&count?'':'disabled')+'>휴식 지정</button>'+
      '<button type="button" data-batch-action="exclude" '+(enabled&&count?'':'disabled')+'>전투 직접 배치 해제</button></div>'+
      '<small class="muted-copy">휴식·배치 해제는 이번 달 임시 배치에 반영됩니다. 직접 배치 해제는 저장 전술을 변경하지 않으며 자동 출전 가능성은 남습니다.</small></section>';
  }
  function render(roster,season) {
    const clock=state.seed+':'+state.guild+':'+state.season+':'+state.week;
    if(selectionClock!==clock){selected.clear();selectionClock=clock;}
    const owned=new Set(roster.map(f=>f.id));for(const id of selected)if(!owned.has(id))selected.delete(id);
    const injured=roster.filter(m=>m.injured).length;
    const expedition=roster.filter(m=>m.expedition).length;
    const ready=roster.filter(m=>!m.injured&&!m.expedition).length;
    const contracts=roster.filter(m=>m.contract_end<=season).length;
    const roles=[...new Set(roster.map(m=>m.role))].sort((a,b)=>a.localeCompare(b,'ko'));
    return '<section class="wood roster-board" id="roster-board">' +
      '<header class="roster-board-head"><div><small>제자 성장 · 인재 관리</small><h2>문파원 명부</h2>' +
      '</div>' +
      '<button type="button" id="roster-open-growth">주력 8인 육성</button></header>' +
      '<div class="roster-summary">' +
      '<div><small>전체 인원</small><strong>' + roster.length + '명</strong></div>' +
      '<div><small>추천 주력</small><strong>' + roster.filter(m=>m.recommended&&!m.injured&&!m.expedition).slice(0,8).length + '명</strong></div>' +
      '<div><small>활동 가능</small><strong>' + ready + '명</strong></div>' +
      '<div><small>부상</small><strong class="negative">' + injured + '명</strong></div>' +
      '<div><small>장기 원정</small><strong>' + expedition + '명</strong></div>' +
      '<div><small>이번 시즌 계약 종료</small><strong class="' + (contracts?'warning':'') + '">' + contracts + '명</strong></div></div>' +
      '<div class="roster-toolbar"><label>이름·역할·칭호 검색<input type="search" data-roster-query placeholder="문파원 검색" value="' + escapeText(filters.query) + '"></label>' +
      '<label>역할<select data-roster-filter="role">' + option('all','전체',filters.role) +
      roles.map(role=>option(role,role,filters.role)).join('') + '</select></label>' +
      '<label>희귀도<select data-roster-filter="rarity">' +
      [['all','전체'],['normal','일반'],['named','네임드'],['legend','전설']].map(pair=>option(pair[0],pair[1],filters.rarity)).join('') + '</select></label>' +
      '<label>상태<select data-roster-filter="status">' +
      [['all','전체'],['ready','정상'],['injured','부상'],['expedition','장기 원정']].map(pair=>option(pair[0],pair[1],filters.status)).join('') + '</select></label>' +
      '<label>CA 이상<input type="number" min="0" max="200" step="1" data-roster-filter="caMin" value="' + escapeText(filters.caMin) + '" placeholder="전체"></label>' +
      '<label>PA 이상<input type="number" min="0" max="200" step="1" data-roster-filter="paMin" value="' + escapeText(filters.paMin) + '" placeholder="전체"></label>' +
      '<label>성장 여지 이상<input type="number" min="0" max="200" step="1" data-roster-filter="gapMin" value="' + escapeText(filters.gapMin) + '" placeholder="전체"></label>' +
      '<label>정렬<select data-roster-filter="sort">' +
      [['ca','현재 전력 높은 순'],['pa','잠재력 높은 순'],['gap','성장 여지 높은 순'],
      ['lv','레벨 높은 순'],['wage','주급 높은 순'],['contract','계약 만료 임박순'],['name','이름순']].map(pair=>option(pair[0],pair[1],filters.sort)).join('') + '</select></label>' +
      '<div class="roster-toolbar-bottom"><span role="group" aria-label="명부 밀도">' +
      '<button type="button" data-roster-density="comfortable" aria-pressed="' + (filters.density==='comfortable') + '">기본 보기</button>' +
      '<button type="button" data-roster-density="compact" aria-pressed="' + (filters.density==='compact') + '">압축 보기</button></span>' +
      '<span role="group" aria-label="명부 구성">' +
      '<button type="button" data-roster-view="all" aria-pressed="' + (filters.view==='all') + '">전체</button>' +
      '<button type="button" data-roster-view="role" aria-pressed="' + (filters.view==='role') + '">역할별</button></span>' +
      '<button type="button" id="roster-reset" class="action-destructive" data-roster-reset>필터 초기화</button></div></div>' +
      batchBar(roster,season) + '<div id="roster-results">' + rowsMarkup(roster,season) + '</div></section>';
  }
  function bind(root,roster,season) {
    const container=root.querySelector('#roster-board');
    if (!container) return;
    const refreshBatch=()=>{const old=container.querySelector('.roster-batch');if(old)old.outerHTML=batchBar(roster,season);};
    const redraw=()=>{
      refreshBatch();
      container.querySelector('#roster-results').innerHTML=rowsMarkup(roster,season);
      container.querySelectorAll('[data-roster-density]').forEach(button =>
        button.setAttribute('aria-pressed',String(button.dataset.rosterDensity===filters.density)));
      container.querySelectorAll('[data-roster-view]').forEach(button =>
        button.setAttribute('aria-pressed',String(button.dataset.rosterView===filters.view)));
      bindPortraits();
    };
    container.querySelector('[data-roster-query]').addEventListener('input',event=>{
      filters.query=event.target.value;redraw();
    });
    container.querySelectorAll('[data-roster-filter]').forEach(control=>{
      const handler=event=>{
        filters[event.target.dataset.rosterFilter]=event.target.value;
        redraw();
      };
      control.addEventListener(control.tagName==='SELECT'?'change':'input',handler);
    });
    container.addEventListener('change',event=>{
      if(event.target.matches('[data-batch-select]')){
        const id=Number(event.target.dataset.batchSelect);
        if(event.target.checked)selected.add(id);else selected.delete(id);
        refreshBatch();
      }else if(event.target.matches('[data-batch-focus]'))focusChoice=event.target.value;
    });
    container.addEventListener('click',event=>{
      const pick=event.target.closest('[data-batch-pick]');
      if(pick){
        if(busy||state.phase!=='ready')return;
        const mode=pick.dataset.batchPick;
        selected.clear();
        const targets=mode==='all'?roster:mode==='visible'?filterRows(roster):mode==='expiring'?roster.filter(f=>f.contract_end<=season):[];
        targets.forEach(f=>selected.add(f.id));redraw();return;
      }
      const action=event.target.closest('[data-batch-action]');
      if(action){
        if(busy||state.phase!=='ready'||!selected.size)return;
        const chosen=roster.filter(f=>selected.has(f.id));
        const names=rows=>rows.map(f=>f.name).slice(0,8).join(' · ')+(rows.length>8?' 외 '+(rows.length-8)+'명':'');
        if(action.dataset.batchAction==='focus'){
          const label=focusOptions.find(([key])=>key===focusChoice)?.[1];
          if(!confirm(chosen.length+'명에게 '+label+'을 적용합니다.\n'+names(chosen)+'\n기존 수련 방향을 변경할까요?'))return;
          runMarket('growth_focus_batch',{ids:chosen.map(f=>f.id),focus:focusChoice,season:state.season,week:state.week},payload=>{
            state=payload.state;selected.clear();management('수련 방향 '+payload.result.selected_count+'명 적용 완료 · 실제 변경 '+payload.result.changed_count+'명');
          });return;
        }
        const mode=action.dataset.batchAction;
        const plan=rosterBatchPlan(roster,selected,draft.assignments,mode);
        const label=mode==='rest'?'휴식 지정':'전투 직접 배치 해제';
        if(!plan.eligible.length){notice('변경할 수 있는 문파원이 없습니다.');return;}
        if(!plan.valid){notice('직접 배치 한도 20명을 초과합니다. 현재 예상 '+plan.reserved+'명입니다.');return;}
        if(!confirm(plan.eligible.length+'명 '+label+'\n'+names(plan.eligible)+(plan.skipped?'\n변경 대상 제외 '+plan.skipped+'명':'')+(mode==='exclude'?'\n자동 배치로 돌아가며 자동 출전 가능성은 남습니다.':'\n이번 달 배치에 반영합니다.')+'\n적용하시겠습니까?'))return;
        const previous=draft.assignments;
        draft.assignments=plan.next;selected.clear();redraw();notice(label+' '+plan.eligible.length+'명 적용 완료');
        const undo=document.createElement('button');
        undo.type='button';undo.textContent='배치 변경 되돌리기';
        undo.onclick=()=>{
          if(draft.assignments!==plan.next)return;
          draft.assignments=previous;redraw();undo.remove();notice('최근 일괄 배치를 되돌렸습니다.');
        };
        container.querySelector('[data-batch-undo]')?.remove();
        undo.dataset.batchUndo='true';
        container.querySelector('.roster-batch').after(undo);
        return;
      }
      const target=event.target.closest('[data-roster-detail]');
      if (target){
        const id=Number(target.dataset.rosterDetail);
        if (roster.some(member=>member.id===id))runMarket('member',{id},showMember);
        return;
      }
      const density=event.target.closest('[data-roster-density]');
      if (density){filters.density=density.dataset.rosterDensity;redraw();return;}
      const view=event.target.closest('[data-roster-view]');
      if (view){filters.view=view.dataset.rosterView;redraw();return;}
      if (event.target.closest('[data-roster-reset]')){
        filters={...defaults(),view:filters.view,density:filters.density};
        showRoster();
        root.querySelector('#roster-reset')?.focus({preventScroll:true});
        return;
      }
      if (event.target.closest('#roster-open-growth')){
        currentTab='growth';management();
      }
    });
  }
  return {render,bind,filterRows,roleGroups,reset:()=>{filters=defaults();selected.clear();selectionClock='';}};
})();