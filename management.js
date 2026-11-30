let currentTab = 'office';
let leagueTier = null;
let leagueHomeTier = null;
let draft = {clock:'', assignments:{}, zone:null};
const number = value => Number(value).toLocaleString('ko-KR');
const money = value => `${number(value)}냥`;
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const decisions = {
  replacement_required:'상대가 같은 역할의 즉시전력 또는 조건에 맞는 후계자를 요구합니다.',
  signed:'계약 완료', unavailable:'후보가 시장에 없습니다', roster_full:'임시 정원까지 가득 찼습니다',
  insufficient_cash:'계약금과 운영예비금이 부족합니다', outstanding_debt:'미지급 채무가 있습니다',
  declined_this_week:'이번 주 제안을 거절했습니다', market_closed:'전투 또는 월간 운영 중입니다',
  accepted:'수락 가능한 조건입니다', counter:'상대 문파가 조건을 변경해 제안했습니다',
  refused:'상대 문파가 거절했습니다', unfunded:'자금 또는 시장 가격 한도를 초과했습니다',
  roster:'거래 후 정원 조건을 충족하지 못합니다', locked:'이번 시즌에 이적한 문파원입니다',
  invalid:'제안 조건을 다시 확인하세요'
};
const applications = {auto:'자동 배치',training:'훈련',
  rest:'휴식',defend:'구역 방어',attack:'점령전'};
const labels = {basic_operating_income:'기본 운영수입',landless_support:'무거점 운영지원',errand_income:'과거 소일거리 수입', estate_income:'장원 수입', facility_upgrade:'건축물 승급', facility_upkeep:'시설 유지비', territory_gross:'구역 수입', territory_direct_maintenance:'구역 유지비',
  territory_scale_overhead:'구역 관리비', weekly_wages:'문파원 주급', hall_upkeep:'문파 유지비',
  mission_gross_reward:'임무 보상', mission_preparation:'임무 준비비',
  expedition_preparation:'원정 준비비', expedition_upkeep:'원정 유지비',
  expedition_reward:'원정 최종 보상',elite_preparation:'정예 임무 준비비',elite_reward:'정예 임무 보상', paid_training:'훈련비',
  paid_investment:'육성 투자', annual_group_training:'연초 단체훈련비', fa_signing_fee:'계약금', transfer_fee:'이적료',
  mentor_fee:'사부 지도비', league_sponsor:'리그 후원금',
  garrison_cost:'주둔 비용', no_territory_livelihood:'과거 생계 임무 수입', league_champion_award:'리그 우승 상금',league_runnerup_award:'리그 준우승 상금',dissolution_cash_sink:'문파 청산'};


const TREASURY_POLICY_LABELS={save:'자금 비축',balanced:'균형 투자',growth:'집중 육성'};
function treasuryPolicyControl() {
  const t=state.treasury;
  return `<label class="treasury-policy-label">월간 자금 운용
    <select data-treasury-policy aria-label="월간 자금 운용 정책" ${state.phase==='ready'?'':'disabled'}>
      ${Object.entries(TREASURY_POLICY_LABELS).map(([key,label])=>`<option value="${key}" ${key===t.policy?'selected':''}>${label}</option>`).join('')}
    </select></label>
    <small class="muted-copy">정책에 따른 추가 육성 투자율 최대 ${Math.round(t.rate*100)}% · 보호 기준 ${t.reserve_weeks}주치 ${money(t.reserve)}.
    급여·필수 훈련비·부채 상환은 정책과 관계없이 처리됩니다.</small>`;
}
function treasuryForecast() {
  const f=state.treasury.forecast;
  const weeks=state.month_weeks??1;
  return `<div class="treasury-forecast">
    <p>보유 구역 유지 가정 · 이번 달 예상 수입 <strong>${money(f.income*weeks)}</strong>
      <small>구역 순수익 ${money(f.zone*weeks)} · 장원 ${money(f.estate*weeks)} · 후원금 ${money(f.sponsor*weeks)}</small></p>
    <p>고정 지출 <strong>${money((f.fixed+f.garrison)*weeks)}</strong>
      <small>급여·문파 유지비 ${money((f.fixed-(f.facility_upkeep??0))*weeks)} · 시설 유지비 ${money((f.facility_upkeep??0)*weeks)} · 기본 주둔비 추정 ${money(f.garrison*weeks)}</small></p>
    <p>기본 월간 손익 <strong>${f.balance>=0?'+':''}${money(f.balance*weeks)}</strong></p>
    <small>점령·방어 결과, 부채 상환, 훈련비 및 추가 투자는 제외한 참고치입니다.</small>
  </div>`;
}

function panel() { return screen.querySelector('#management-panel'); }
function notice(message) { error.textContent = message; }
function heroTag(f) {return f?.notable ? `<small class="hero-tag ${f.notable.rarity==='legend'?'hero-legend':'hero-named'}">${f.notable.rarity==='legend'?'전설':'네임드'} · ${escapeText(f.notable.title)}</small>` : '';}
function heroDescription(f) {return f?.notable?`${escapeText(f.notable.skill)} · ${escapeText(f.notable.description)}`:'';}
function stats() {
  return `<div class="summary-strip">
    <div><small>보유금</small><strong>${money(state.cash)}</strong></div>
    <div><small>문파원</small><strong>${state.roster.length}명</strong></div>
    <div><small>보유 구역</small><strong>${state.zones.filter(z=>z.owner===state.guild).length}곳</strong></div>
    <div><small>리그 순위</small><strong>${state.tier}부 ${state.rank}위</strong></div>
  </div>`;
}
const CAMPAIGN_NAV=[
  ['office','운영실',['office','week','warroom','facility']],
  ['roster','문파원',['roster','growth']],
  ['free','시장',['free','scout','incoming']],
  ['league','패권지도',['league']],
  ['ledger','기록',['ledger','journal','history']]
];

function campaignNavigation() {
  const tabs={office:'운영실',league:'패권지도',history:'문파 연대기',growth:'전체 육성 현황',warroom:'전술 편성',week:'월간 배치',roster:'명부',ledger:'월간 보고',journal:'누적 재정 장부',free:'낭인 시장',scout:'이적 시장',incoming:'받은 제안',facility:'건축물'};
  const active=CAMPAIGN_NAV.find(([, ,pages])=>pages.includes(currentTab==='honors'?'history':currentTab))||CAMPAIGN_NAV[0];
  const nav=CAMPAIGN_NAV.filter(([key])=>state.phase!=='fa'||['free','ledger'].includes(key));
  const blocked=key=>state.phase==='report'&&['week','warroom','free','scout','incoming'].includes(key);
  const unread=marketUI.unreadCount();
  const bids=(state.incoming?.offers||[]).filter(r=>r.status==='open').length;
  const button=(key,label,selected)=>`<button type="button" data-tab="${key}" aria-pressed="${selected}"
    ${blocked(key)?'disabled title="결산을 마친 뒤 이용 가능"':''}>${label}${key==='free'&&unread?` <span class="market-tab-count">${unread}</span>`:''}${(key==='incoming'||key==='free')&&bids?` <span class="market-tab-count" title="받은 이적 제안">${bids}</span>`:''}</button>`;
  const groups=`<nav class="management-tabs campaign-main-nav" aria-label="주 메뉴">
    ${nav.map(([key,label])=>button(key,label,key===active[0])).join('')}</nav>`;
  const sub=state.phase==='fa'?(currentTab==='free'?['free']:['ledger','journal']):active[2];
  return {groups,sub:sub.length>1?`<nav class="management-tabs campaign-sub-nav" aria-label="${active[1]} 메뉴">
    ${sub.map(key=>button(key,tabs[key],key===currentTab||(key==='history'&&currentTab==='honors'))).join('')}</nav>`:''};
}

function monthlyOfficeForecast() {
  const f=state.treasury.forecast;
  const weeks=state.month_weeks??1;
  const income=f.income*weeks;
  const expense=(f.fixed+f.garrison)*weeks;
  return {income,expense,net:income-expense,cash:state.cash+income-expense};
}

const signedMoney=value=>(value>0?'+':'')+money(value);

function managementPrimaryAction(phase, tab, dead, seasonClosed) {
  if(dead)return null;
  if(phase==='ready')return tab==='week'?
    {step:'submit',label:'월간 진행'}:{step:'plan',label:'배치 확인'};
  if(phase==='report')return tab==='ledger'?
    {step:'advance',label:seasonClosed?'신인 드래프트로':'다음 달 준비'}:
    {step:'report',label:'결산 보기'};
  return null;
}

function currentManagementAction() {
  return managementPrimaryAction(state.phase,currentTab,state.dead,
    !!state.week_report&&state.week_report.season!==state.season);
}

function monthlyActionBar(action) {
  return action?`<div class="mobile-month-action" aria-label="월간 진행">
    <span id="mobile-month-context">${state.season}시즌 · ${state.month}개월차</span>
    <button id="mobile-month-primary" class="primary" type="button">${action.label}</button></div>`:'';
}

function sectionLinks(label, sections) {
  return `<nav class="management-sections" aria-label="${label}">${sections.map(([id,title])=>
    `<a href="#${id}">${title}</a>`).join('')}</nav>`;
}

function uiStateMessage(kind, title, detail='', action='') {
  return `<div class="ui-state ui-state-${kind}"><strong>${escapeText(title)}</strong>
    ${detail?`<p>${escapeText(detail)}</p>`:''}${action}</div>`;
}


/* Final monthly settlement: presentation only; no simulation mutation. */
function monthlySettlementSummary(s,eventLimit=3) {
  const r=s.week_report,b=r?.briefing;
  if(s.phase!=='report'||!r?.month||!b||s.week_pending||s.group_play||s.battle||s.elite_play)return null;
  const events=[],next=[];
  const add=(kind,label,priority)=>events.push({kind,label,priority});
  const warn=(label,priority)=>next.push({label,priority});
  const site=row=>row.zone_name??s.zones?.find(z=>z.id===row.zone)?.name??`구역 ${row.zone}`;
  const num=n=>Number(n).toLocaleString('ko-KR');
  const signed=n=>`${n>0?'+':''}${num(n)}`;
  let wins=0,losses=0;
  const count=win=>{if(win)wins++;else losses++;};
  const attack=r.battle;
  if(attack&&!attack.practice){
    count(attack.success);
    add(attack.success?'gain':'risk',`${site(attack)} ${attack.success?(attack.abandoned?'점령 승리 후 중립화':attack.released!=null?'거점 교체 성공':'점령 성공'):'점령 실패'}`,90);
  }else if(r.battle_absence?.attack==='eliminated'){
    count(false);add('risk','점령전 예선 탈락',80);
  }
  const defenses=new Map();
  for(const row of [...(r.tactical_defenses??(r.tactical_defense?[r.tactical_defense]:[])),...(b.defenses??[])]){
    if(typeof row.held==='boolean')defenses.set(`${row.week??r.week}:${row.zone}`,row);
  }
  for(const row of defenses.values()){
    count(row.held);add(row.held?'gain':'risk',`${site(row)} ${row.held?'방어 성공':'영지 상실'}`,row.held?65:100);
  }
  for(const row of r.tournament_matches??[]){
    if(!row.sides?.includes(s.guild)||row.winner==null)continue;
    const win=row.winner===s.guild;count(win);add(win?'gain':'risk',`무투대회 ${row.week??r.week}주 ${win?'승리':'패배'}`,85);
  }
  const levels=(r.members??[]).filter(f=>f.levels>0).length;
  const injuries=r.new_injuries??(r.members??[]).filter(f=>!f.injured_before&&f.injured).length;
  if(levels)add('gain',`문파원 ${levels}명 레벨 상승`,45);
  if(injuries)add('risk',`신규 부상 ${injuries}명`,85);
  const receipts=(s.transfer_center?.receipts??[]).filter(t=>t.status==='signed'&&t.season===r.season&&t.week>=r.week&&t.week<=(r.end_week??r.week));
  if(receipts.length)add('change',`확정 이적 거래 ${receipts.length}건`,70);
  const land=b.territories-b.territories_before;
  if(land&&!events.some(e=>e.label.includes('점령 성공')||e.label.includes('영지 상실')))add(land>0?'gain':'risk',`보유 영지 ${signed(land)}곳`,90);
  if(b.tier!==b.tier_before||b.rank!==b.rank_before)add('change',`순위 ${b.tier_before}부 ${b.rank_before}위 → ${b.tier}부 ${b.rank}위`,40);
  const change=r.cash_change;
  if(change<0)add('risk',`월간 순지출 ${signed(change)}냥`,50);
  const n=b.next??{};
  if(s.dead||n.stage==='bankrupt')warn('문파 파산 · 운영 종료',100);
  else if(s.contract_review)warn(`시즌 말 계약 검토 ${s.contract_review.pending?.length??0}명`,100);
  else if(n.stage==='draft'||r.season!==s.season)warn('신규 시즌 신인 드래프트',100);
  else{
    if(Number.isFinite(n.fixed)&&r.cash<n.fixed)warn('금고 잔액이 주당 고정비보다 적습니다.',100);
    if(n.debt>0)warn(`미상환 부채 ${num(n.debt)}냥`,90);
    if(n.exposed?.length)warn(`보호 종료 영지 ${n.exposed.length}곳 · 방어 배치 검토`,80);
    if(n.ready<8)warn(`배치 가능 ${n.ready}명 · 전투 편성 확인`,85);
    if(n.injured>0)warn(`부상 중 ${n.injured}명 · 회복 확인`,70);
    const expiring=(s.roster??[]).filter(f=>f.contract_end<=s.season).length;
    if(s.month>=11&&expiring)warn(`시즌 말 계약 만료 예정 ${expiring}명`,75);
  }
  if(!s.dead&&!s.contract_review&&n.stage==='week'){
    // Use the same current-state task model as the next month's office.
    const tasks=officeActionItems(s,{assignments:{}},0).rows;
    for(const row of tasks.filter(t=>['받은 이적 제안','진행 중 이적 협상'].includes(t.title))){
      if(row.tone!=='optional')warn(row.title+' · '+row.detail,75);
    }
  }
  const major=!!(land||attack||defenses.size||injuries||receipts.length||next.length||events.some(e=>e.priority>=80));
  return {key:`${s.seed}:${s.guild}:${r.season}:${r.month}:${r.week}:${r.end_week}`,title:`제${r.season}시즌 ${r.month}개월차 ${major?'결산':'종료'}`,major,wins,losses,
    metrics:[
      {label:'전투 결과',value:wins+losses?`${wins}승 ${losses}패`:'전투 없음',kind:losses>wins?'risk':wins?'gain':''},
      {label:'보유 영지',value:land?`${b.territories_before} → ${b.territories}`:`${b.territories}곳`,kind:land>0?'gain':land<0?'risk':''},
      {label:'금고 잔액',value:`${num(r.cash)}냥`,sub:`${signed(change)}냥`,kind:change>0?'gain':change<0?'risk':''},
      ...(major?[{label:'문파원 성장',value:`${levels}명`,kind:levels?'gain':''}]:[])
    ],events:events.sort((a,b)=>b.priority-a.priority).slice(0,eventLimit),next:next.sort((a,b)=>b.priority-a.priority).slice(0,3)};
}

function marketHeadline(row){
  const destination=row.buyer_tier+'부 '+row.buyer;
  const from=row.seller?row.seller_tier+'부 '+row.seller+' → ':'';
  return row.fighter+' · '+from+destination+(row.seller?' 이적':' 낭인 영입');
}
function marketHeadlineTerms(row){
  return '전력 '+number(row.ca)+' · '+(row.seller?'현금 이적료 ':'계약금 ')+money(row.fee)+
    (row.exchanges?' · 교환 '+row.exchanges+'명':'')+' · 주급 '+money(row.wage)+' · '+row.contract_end+'시즌 말 만료';
}
function marketNewsMarkup(rows, scope){
  if(!rows.length)return '';
  return `<section class="market-arrival-banner" aria-label="${scope} 이적 속보">
    <strong>이적 속보</strong><ul>${rows.map(row=>`<li><b>${escapeText(marketHeadline(row))}</b>
      <small>${row.season}시즌 ${row.week}주 · ${escapeText(marketHeadlineTerms(row))}</small></li>`).join('')}</ul></section>`;
}

function mergeOfficeNotices(history,seen,reportKey,records,limit=60){
  if(!reportKey||history.some(n=>n.reportKey===reportKey))return history;
  const additions=records.map((row,i)=>({...row,id:`${reportKey}:${i}`,reportKey}));
  return [...additions,...history].slice(0,limit);
}
function inboxViewModel(history,read,actions,currentReportKey){
  const tasks=actions.map((r,i)=>({id:'task:'+i,kind:'task',title:r.title,detail:r.detail,tone:r.tone,tab:r.tab,label:r.label,focus:r.focus,member:r.member,status:'확인 필요'}));
  const records=history.map(r=>({...r,status:read.has(r.id)?'기록용':'읽지 않음',current:r.reportKey===currentReportKey}));
  return {tasks,records,unread:records.filter(r=>!read.has(r.id)).length,count:tasks.length+records.filter(r=>!read.has(r.id)).length};
}
let officeNoticeHistory=[],officeNoticeRead=new Set(),officeNoticeScope='',officeNoticeFilter='all';
function resetOfficeNotices(){
  officeNoticeHistory=[];officeNoticeRead.clear();officeNoticeScope='';officeNoticeFilter='all';
}
function recordSkillNotice(member, skill, rank){
  currentOfficeNotices();
  const key=`skill:${member.id}:${skill.id}:${rank}`;
  officeNoticeHistory=mergeOfficeNotices(officeNoticeHistory,officeNoticeRead,key,[
    {kind:'record',title:member.name+' 무공 숙련 상승',detail:skill.name+' · '+rank+'단계',tone:'gain',
      member:member.id,focus:'#member-martial-arts'}
  ]);
}

function currentOfficeNotices(){
  const scope=state.seed+':'+state.guild;
  if(officeNoticeScope!==scope){resetOfficeNotices();officeNoticeScope=scope;}
  const report=state.week_report;
  // Only finalized monthly reports qualify. A ready campaign retains its last
  // confirmed report; during combat never treat an intermediate result as final.
  const summary=report?.month&&['report','ready','fa','draft'].includes(state.phase)&&!state.week_pending&&!state.group_play&&!state.battle&&!state.elite_play
    ?monthlySettlementSummary({...state,phase:'report'},Infinity):null;
  const key=summary?.key??null;
  if(summary){
    const date=report.season+'시즌 '+report.month+'개월차';
    const rows=summary.events.map(e=>({kind:'record',title:e.label,detail:date,tone:e.kind==='risk'?'warning':e.kind==='gain'?'gain':'optional'}));
    rows.push({kind:'record',title:'월간 결산 완료',detail:date+' · '+money(report.cash)+' · '+signedMoney(report.cash_change),tone:'optional'});
    officeNoticeHistory=mergeOfficeNotices(officeNoticeHistory,officeNoticeRead,key,rows);
    const active=new Set(officeNoticeHistory.map(n=>n.id));
    officeNoticeRead=new Set([...officeNoticeRead].filter(id=>active.has(id)));
  }
  for(const row of (state.market_news??[]).slice(0,8).reverse()){
    const newsKey=`market:${row.season}:${row.week}:${row.fid}:${row.buyer}`;
    officeNoticeHistory=mergeOfficeNotices(officeNoticeHistory,officeNoticeRead,newsKey,[
      {kind:'record',title:'이적 속보 · '+marketHeadline(row),
        detail:row.season+'시즌 '+row.week+'주 · '+marketHeadlineTerms(row),tone:'gain'}
    ]);
  }
  const actions=officeActionItems(state,draft,marketUI.unreadCount()).rows;
  return inboxViewModel(officeNoticeHistory,officeNoticeRead,actions,key);
}
function refreshOfficeNoticeButton(){
  const button=screen.querySelector('#hud-notices');
  if(!button)return;
  const model=currentOfficeNotices();
  button.textContent='알림함'+(model.count?' '+model.count:'');
  button.setAttribute('aria-label','알림함 · 읽지 않음 '+model.unread+'건 · 확인 필요 '+model.tasks.length+'건');
}
function openOfficeNotices(){
  if(busy||document.querySelector('.office-notice-dialog'))return;
  const dialog=document.createElement('dialog');
  dialog.className='wood office-notice-dialog';
  dialog.setAttribute('aria-labelledby','office-notice-title');
  const dismiss=()=>{dialog.close();dialog.remove();refreshOfficeNoticeButton();};
  function paint(){
    const model=currentOfficeNotices();
    const showTasks=['all','tasks'].includes(officeNoticeFilter);
    const records=officeNoticeFilter==='unread'?model.records.filter(r=>r.status==='읽지 않음'):model.records;
    const showRecords=['all','unread','records'].includes(officeNoticeFilter);
    const filters=[['all','전체'],['tasks','확인 필요'],['unread','읽지 않음'],['records','기록']];
    const taskRow=r=>`<li class="notice-row notice-${r.tone}"><div><small>확인 필요</small><strong>${escapeText(r.title)}</strong><p>${escapeText(r.detail)}</p></div>
      <button type="button" data-notice-task="${r.id}" ${state.phase==='ready'?'':'disabled'}>${escapeText(r.label)}</button></li>`;
    const recordRow=r=>`<li class="notice-row notice-${r.tone}"><div><small>${r.status}</small><strong>${escapeText(r.title)}</strong><p>${escapeText(r.detail)}</p></div><div class="notice-record-actions">
      ${r.status==='읽지 않음'?'<button type="button" data-notice-read="'+escapeText(r.id)+'">읽음</button>':''}
      ${r.current?'<button type="button" data-notice-ledger="'+escapeText(r.id)+'">상세 기록</button>':''}
      ${r.member&&state.phase==='ready'&&state.roster.some(f=>f.id===r.member)?`<button type="button" data-notice-member="${escapeText(r.id)}">무공 보기</button>`:''}</div></li>`;
    dialog.innerHTML=`<header class="notice-head"><div><h2 id="office-notice-title">통합 알림함</h2><p>읽지 않음 ${model.unread}건 · 확인 필요 ${model.tasks.length}건</p></div><button type="button" data-notice-close autofocus>닫기</button></header>
      <div class="notice-filters" role="group" aria-label="알림 분류">${filters.map(([key,label])=>`<button type="button" data-notice-filter="${key}" aria-pressed="${officeNoticeFilter===key}">${label}</button>`).join('')}</div>
      <div class="notice-list">${showTasks?`<h3>현재 처리할 일</h3>${model.tasks.length?`<ul>${model.tasks.map(taskRow).join('')}</ul>`:'<p>확인할 항목이 없습니다.</p>'}`:''}
      ${showRecords?`<h3>최근 알림 기록</h3>${records.length?`<ul>${records.map(recordRow).join('')}</ul>`:'<p>표시할 기록이 없습니다.</p>'}`:''}</div>
      <footer class="notice-footer"><small>현재 처리할 일은 해결되면 자동으로 사라집니다. 결산 기록은 이번 플레이 세션에 보관합니다.</small><button type="button" data-notice-read-all ${model.unread?'':'disabled'}>기록 모두 읽음</button></footer>`;
    refreshOfficeNoticeButton();
  }
  dialog.addEventListener('click',event=>{
    const btn=event.target.closest('button');if(!btn)return;
    if(btn.hasAttribute('data-notice-close')){dismiss();return;}
    if(btn.dataset.noticeFilter){officeNoticeFilter=btn.dataset.noticeFilter;paint();return;}
    if(btn.dataset.noticeRead){officeNoticeRead.add(btn.dataset.noticeRead);paint();return;}
    if(btn.hasAttribute('data-notice-read-all')){officeNoticeHistory.forEach(r=>officeNoticeRead.add(r.id));paint();return;}
    if(btn.dataset.noticeLedger){officeNoticeRead.add(btn.dataset.noticeLedger);dismiss();currentTab='ledger';management();window.scrollTo(0,0);return;}
    if(btn.dataset.noticeMember){
      const row=officeNoticeHistory.find(r=>r.id===btn.dataset.noticeMember);
      if(!row||state.phase!=='ready')return;
      officeNoticeRead.add(row.id);dismiss();
      officeActionNavigate({dataset:{officeAction:'roster',officeFocus:row.focus,officeMember:row.member}});
      return;
    }
    if(btn.dataset.noticeTask){
      const row=currentOfficeNotices().tasks.find(r=>r.id===btn.dataset.noticeTask);
      if(!row||state.phase!=='ready')return;
      dismiss();
      officeActionNavigate({dataset:{officeAction:row.tab,officeFocus:row.focus,officeMember:row.member}});
    }
  });
  dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
  paint();document.body.append(dialog);dialog.showModal();
}

function growthChange(value) {
  return (value>0?'+':'')+number(value);
}

function growthEvolution(pair) {
  return pair[0]==null?'—':number(pair[0])+' → '+number(pair[1])+
    ' ('+growthChange(Math.round((pair[1]-pair[0])*100)/100)+')';
}

function annualTrainingLine(report) {
  return `<p class="annual-growth-line"><strong>올해 단체훈련 · ${escapeText(report.name)}</strong>
    · 평균 CA ${growthEvolution(report.ca)} · 성장 ${report.growth}/${report.members}명 · 무공 숙련 +${report.mastery}단계</p>`;
}

function showAnnualTrainingDialog() {
  const annual=state.annual_training;
  if(state.dead||!annual||(!annual.choices.length&&!annual.half_pending))return false;
  if(document.querySelector('.annual-training-dialog[open],.monthly-settlement-modal[open]'))return true;
  const choose=annual.choices.length>0;
  const h=annual.half;
  const dialog=document.createElement('dialog');
  dialog.className='wood annual-training-dialog';
  dialog.setAttribute('aria-labelledby','annual-training-title');
  function choicePage() {
    return `<h2 id="annual-training-title">제${state.season}시즌 연초 단체훈련</h2>
      <p>올해 한 번 선택합니다. 실제 수련과 전투에 참여할 때 성장 보정이 적용됩니다.</p>
      <p><b>보유 은자 ${money(state.cash)}</b> · ${state.tier}부 적용 비용</p>
      <fieldset><legend>훈련 선택</legend>${annual.choices.map(o=>`<label class="annual-option">
        <input type="radio" name="training-program" value="${escapeText(o.key)}">
        <span><b>${escapeText(o.name)}</b><small>${escapeText(o.effect)}</small>
        ${o.key==='inner'?'<small>레벨업으로 무공 포인트를 얻습니다.</small>':''}</span>
        <span class="${o.shortfall?'office-risk':''}">${money(o.cost)}
        ${o.shortfall?`<small>${money(o.shortfall)} 부족</small>`:''}</span></label>`).join('')}</fieldset>
      <div class="controls"><button type="button" data-annual-defer>올해는 보류</button>
        <button type="button" class="primary" data-annual-confirm disabled>훈련 실시</button></div>
      <p class="muted-copy">보류하면 비용과 연간 성장 보정이 적용되지 않습니다.</p>`;
  }
  function halfPage() {
    const most=h.rows.find(row=>row.ca>0);
    const mastery=[...h.rows].sort((a,b)=>b.mastery-a.mastery||a.id-b.id)[0];
    const cards=[['평균 전력 (CA)',growthEvolution(h.ca)],['평균 레벨',growthEvolution(h.level)],
      ['성장 인원',h.growth+'/'+h.members+'명'],['무공 숙련','+'+h.mastery+'단계'],
      ['점령·방어 본선',h.wins+'승 '+h.losses+'패'],['새로 합류',h.arrivals+'명']];
    return `<h2 id="annual-training-title">제${h.season}시즌 상반기 중간집계</h2>
      <p><strong>단체훈련 · ${escapeText(h.name)}</strong> · ${h.cost?money(h.cost):'지출 없음'}</p>
      <dl class="annual-growth-kpis">${cards.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <small>시즌 ${h.start_week}주차부터 26주차까지의 실측치 · 시작과 종료에 모두 소속된 문파원 기준</small>
      ${most||mastery?.mastery>0?`<section><h3>성장 MVP</h3>
        ${most?`<p>전력 · <b>${escapeText(most.name)}</b> ${growthChange(most.ca)} CA</p>`:''}
        ${mastery?.mastery>0?`<p>무공 · <b>${escapeText(mastery.name)}</b> 숙련 ${growthChange(mastery.mastery)}단계</p>`:''}</section>`:''}
      ${annual.warnings.length?`<section><h3>하반기 확인 사항</h3><ul>${annual.warnings.map(w=>`<li>${escapeText(w)}</li>`).join('')}</ul></section>`:''}
      <details class="annual-growth-detail"><summary>상세 성장표</summary>
        <div class="table-scroll"><table><thead><tr><th>문파원</th><th>CA</th><th>레벨</th><th>숙련</th><th>방어</th></tr></thead>
          <tbody>${h.rows.map(row=>`<tr><th>${escapeText(row.name)}</th><td>${number(row.ca_before)} → ${number(row.ca_after)}</td>
            <td>${growthChange(row.levels)}</td><td>${growthChange(row.mastery)}</td><td>${growthChange(row.defense)}</td></tr>`).join('')}</tbody></table></div>
      </details><div class="controls"><button type="button" class="primary" data-annual-ack>확인</button></div>`;
  }
  dialog.innerHTML=(choose?choicePage():halfPage())+'<p class="office-risk" data-annual-error role="alert"></p>';
  dialog.addEventListener('cancel',e=>e.preventDefault());
  const submit=async(path,payload)=>{
    if(busy)return;
    busy=true;
    const enabled=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
    enabled.forEach(node=>node.disabled=true);
    try{
      state=await callEngine(path,{season:state.season,...payload});
      dialog.close();
      dialog.remove();
    }catch(e){
      dialog.querySelector('[data-annual-error]').textContent=e.message;
      enabled.forEach(node=>node.disabled=false);
      return;
    }finally{busy=false;}
    render();
  };
  if(choose){
    const confirm=dialog.querySelector('[data-annual-confirm]');
    const selected=()=>annual.choices.find(o=>o.key===dialog.querySelector('input:checked')?.value);
    dialog.addEventListener('change',()=>{
      const option=selected();
      confirm.disabled=!option||option.shortfall>0;
      confirm.textContent=option?.shortfall?'훈련비 부족':option?`${money(option.cost)} · 훈련 실시`:'훈련 실시';
    });
    confirm.onclick=()=>submit('annual_training_choose',{key:selected().key});
    dialog.querySelector('[data-annual-defer]').onclick=()=>submit('annual_training_choose',{key:'defer'});
  }else{
    dialog.querySelector('[data-annual-ack]').onclick=()=>submit('annual_training_ack',{});
  }
  document.body.append(dialog);
  dialog.showModal();
  return true;
}

let shownMonthlySettlement=null;
function showMonthlySettlement(){
  const summary=monthlySettlementSummary(state);
  if(!summary||shownMonthlySettlement===summary.key)return false;
  shownMonthlySettlement=summary.key;
  currentOfficeNotices();
  const review=!!state.contract_review,dead=!!state.dead,seasonClosed=state.week_report.season!==state.season;
  const report=state.week_report;
  const headlines=(state.market_news??[]).filter(row=>row.season===report.season&&
    row.week>=report.week&&row.week<=(report.end_week??report.week)).slice(0,2);
  const dialog=document.createElement('dialog');
  dialog.className='wood monthly-settlement-modal';
  dialog.setAttribute('aria-labelledby','monthly-settlement-title');
  dialog.innerHTML=`<style>
    .monthly-settlement-modal{box-sizing:border-box;width:min(90vw,500px);max-height:88vh;overflow:auto;padding:20px;border:1px solid #9c8257;border-radius:12px;background:#27221c;color:#f2e5cd;box-shadow:0 12px 48px #0009}
    .monthly-settlement-modal::backdrop{background:#100e0bc9}
    .monthly-settlement-modal h2{font-size:1.25rem;margin:4px 0 15px;color:#f2dfb8}
    .monthly-settlement-modal h3{font-size:.92rem;color:#e2c99d;margin:14px 0 6px}
    .monthly-settlement-modal .settle-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    .monthly-settlement-modal .settle-kpis>div{min-width:0;padding:10px;background:#393128;border-radius:7px;display:flex;flex-direction:column;gap:3px}
    .monthly-settlement-modal .settle-kpis small{color:#cbbda6;font-size:.76rem}
    .monthly-settlement-modal .settle-kpis strong{font-size:1.08rem;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    .monthly-settlement-modal .settle-gain{color:#a6d7b7}
    .monthly-settlement-modal .settle-risk{color:#f3a698}
    .monthly-settlement-modal .settle-change{color:#e7cf9a}
    .monthly-settlement-modal ul{padding:0;margin:0;list-style:none;display:grid;gap:6px}
    .monthly-settlement-modal li{font-size:.88rem;line-height:1.45;overflow-wrap:anywhere}
    .monthly-settlement-modal .settle-next{margin-top:12px;background:#403427;border-left:3px solid #e4ae65;padding:9px 12px;border-radius:5px}
    .monthly-settlement-modal .settle-next h3{margin:0 0 6px;color:#f2bf7d}
    .monthly-settlement-modal .settle-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
    .monthly-settlement-modal .settle-actions button{flex:1;min-height:42px}
    .monthly-settlement-modal .settle-actions .primary{flex:1.5;background:#bea471;color:#211b13;border-color:#bea471}
    @media(max-width:420px){.monthly-settlement-modal{padding:14px}.monthly-settlement-modal .settle-kpis>div{padding:8px}}
  </style>
  <small>문파 운영 보고서 · 확정 결과</small><h2 id="monthly-settlement-title">${escapeText(summary.title)}</h2>
  <div class="settle-kpis">${summary.metrics.map(m=>`<div><small>${escapeText(m.label)}</small><strong class="settle-${m.kind}">${escapeText(m.value)}</strong>${m.sub?`<small class="settle-${m.kind}">${escapeText(m.sub)}</small>`:''}</div>`).join('')}</div>
  ${summary.major&&summary.events.length?`<h3>주요 사건</h3><ul>${summary.events.map(e=>`<li class="settle-${e.kind}">${e.kind==='gain'?'✓ 성과':e.kind==='risk'?'! 주의':'· 변화'} · ${escapeText(e.label)}</li>`).join('')}</ul>`:''}
  ${marketNewsMarkup(headlines,'월간 결산')}
  ${summary.next.length?`<section class="settle-next"><h3>다음 단계 확인 사항</h3><ul>${summary.next.map(n=>`<li>· ${escapeText(n.label)}</li>`).join('')}</ul></section>`:''}
  ${state.week_report.annual_growth?annualTrainingLine(state.week_report.annual_growth):''}
  <div class="settle-actions">${review?'':'<button type="button" data-settle-detail>상세 기록 보기</button>'}
  <button type="button" class="primary" data-settle-confirm autofocus>${review?'계약 검토로':dead?'확인':seasonClosed?'신인 드래프트로':'확인하고 다음 달로'}</button></div>`;
  const dismiss=()=>{dialog.close();dialog.remove();};
  const detail=()=>{dismiss();currentTab='ledger';management();window.scrollTo(0,0);};
  dialog.querySelector('[data-settle-detail]')?.addEventListener('click',detail);
  dialog.querySelector('[data-settle-confirm]').addEventListener('click',()=>{
    dismiss();
    if(review){management();return;}
    if(dead){currentTab='ledger';management();return;}
    advancePhase();
  });
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(review){dismiss();management();}else detail();});
  document.body.append(dialog);dialog.showModal();
  return true;
}


/* Navigation memory is UI-only and scoped to the loaded campaign. */
const managementViews=new Map();
let displayedManagementView=null, pendingManagementRestore=null, memberReturnTab=null, lastMemberByTab=new Map();
const detailMemoryKey=(node,index)=>node.id?'id:'+node.id:node.dataset.martialDetail?'martial:'+node.dataset.martialDetail:'summary:'+String(node.querySelector('summary')?.textContent??'').trim().slice(0,160)+':'+index;
function rememberManagementView(){
  const root=panel();
  if(!displayedManagementView||!root?.childElementCount)return;
  const details=[...root.querySelectorAll('details')].map((node,index)=>[detailMemoryKey(node,index),node.open]);
  managementViews.set(displayedManagementView,{y:window.scrollY,details,mode:operationViewMode()});
}
function beginManagementView(key){
  displayedManagementView=key;pendingManagementRestore=key;
}
function restoreManagementView(){
  const key=pendingManagementRestore,root=panel();
  if(!key||key!==displayedManagementView||!root?.childElementCount)return;
  pendingManagementRestore=null;
  const saved=managementViews.get(key);
  if(saved){
    const details=new Map(saved.details);
    [...root.querySelectorAll('details')].forEach((node,index)=>{const k=detailMemoryKey(node,index);if(details.has(k)&&(!(node.matches('[data-mode-disclosure],.member-attribute-details'))||saved.mode===operationViewMode()))node.open=details.get(k);});
  }
  requestAnimationFrame(()=>{
    if(displayedManagementView!==key||panel()!==root)return;
    window.scrollTo({top:saved?.y??0,behavior:'instant'});
  });
}
function resetManagementViews(){
  managementViews.clear();displayedManagementView=null;pendingManagementRestore=null;
  memberReturnTab=null;lastMemberByTab.clear();
  scoutPreferences={};scoutPage=0;scoutPurpose='all';scoutCompare=[];
}

async function management(message = '') {
  rememberManagementView();
  displayedManagementView=null;pendingManagementRestore=null;
  if (state.dead && !state.week_report) {screen.textContent='문파가 해체되었습니다.';return;}
  notice(message);
  marketUI.observe(state);
  if (state.contract_review) {if(!showMonthlySettlement())showContractReview();return;}
  if (state.phase==='tutorial'||state.phase==='draft') {showOpening();return;}
  if (state.phase==='fa'&&!['ledger','journal'].includes(currentTab)) currentTab='free';
  if (state.phase==='report' && !['office','league','history','honors','growth','roster','ledger','journal','facility'].includes(currentTab)) currentTab='ledger';
  document.querySelector('#phase').textContent='문파 운영';
  screen.onchange=null;
  const clock = `${state.season}:${state.week}`;
  if (draft.clock!==clock) draft={clock,assignments:{},zone:null};
  const navigation=campaignNavigation();
  const action=currentManagementAction();
  beginManagementView(currentTab);
  screen.innerHTML = `<div class="campaign-toolbar">${weeklyActions()}${navigation.groups}</div>
    ${navigation.sub}<div id="management-panel"></div>${monthlyActionBar(action)}`;
  applyOperationView(screen,operationViewMode());
  screen.querySelectorAll('[data-view-mode-choice]').forEach(button=>button.onclick=()=>{
    const mode=button.dataset.viewModeChoice;
    sessionOperationView=mode;
    try{localStorage.setItem('moonpa:view-mode',mode);}catch{}
    applyOperationView(screen,mode);
  });
  screen.querySelector('#mobile-month-primary')?.addEventListener('click',()=>{
    screen.querySelector('#top-week')?.click();
  });
  screen.querySelector('#top-practice')?.addEventListener('click',()=>{if(!busy){notice('');setup();window.scrollTo(0,0);}});
  screen.querySelector('#top-week')?.addEventListener('click',()=>{
    if(busy)return;
    if(action?.step==='advance')advancePhase();
    if(action?.step==='plan'||action?.step==='report'){
      currentTab=action.step==='plan'?'week':'ledger';
      management();
    }
  });
  screen.querySelector('#hud-notices')?.addEventListener('click',openOfficeNotices);
  screen.querySelector('[data-hud-finance]')?.addEventListener('click',()=>{
    if(busy)return;
    if(currentTab!=='office'){currentTab='office';management();}
    const details=panel().querySelector('#office-finance');
    if(details){
      details.open=true;
      details.querySelector('summary')?.focus({preventScroll:true});
      details.scrollIntoView({block:'start'});
    }
  });
  screen.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{
    if(busy) return;
    currentTab=button.dataset.tab;
    management();
  });
  if(currentTab==='office') showOffice();
  if(currentTab==='league') showLeague();
  if(currentTab==='history') honorsUI.showHistory();
  if(currentTab==='honors') honorsUI.showCodex();
  if(currentTab==='growth') showAllCultivation();
  if(currentTab==='warroom') prebattleUI.load();
  if(currentTab==='week') showWeek();
  if(currentTab==='roster') showRoster();
  if(currentTab==='ledger') showLedger();
  if(currentTab==='journal') ledgerUI.showJournal(panel(),state);
  if(['week','roster'].includes(currentTab))
    bindSort(panel(),'roster',()=>reorderMembers(panel().querySelector('[data-roster-rows]'),
      'roster',state.roster));
  if(currentTab==='facility') showFacilities();
  if(currentTab==='incoming') showIncoming();
  panel().querySelectorAll('.management-sections a').forEach(link=>link.onclick=event=>{
    const section=panel().querySelector(link.hash);
    if(!section)return;
    event.preventDefault();
    for(let ancestor=section;ancestor&&ancestor!==panel();ancestor=ancestor.parentElement)if(ancestor.tagName==='DETAILS')ancestor.open=true;
    section.focus({preventScroll:true});
    section.scrollIntoView({block:'start'});
  });
  bindPortraits();
  panel().querySelectorAll('[data-member]').forEach(button=>button.onclick=()=>
    runMarket('member',{id:Number(button.dataset.member)},showMember));
  if(currentTab==='free') await runMarket('free_agents',{},showFree);
  if(currentTab==='scout') await runMarket('scout',{},showScout);
  screen.onchange=event=>{
    if(event.target.matches('[data-treasury-policy]'))
      request('treasury_policy',{policy:event.target.value});
  };
  restoreManagementView();
  if(!showAnnualTrainingDialog())showMonthlySettlement();
}

let sessionOperationView=null;
function operationViewMode(){
  if(sessionOperationView)return sessionOperationView;
  try{return localStorage.getItem('moonpa:view-mode')==='detail'?'detail':'simple';}
  catch{return 'simple';}
}
function viewDisclosure(id,label,body){
  return `<details class="operation-disclosure" data-mode-disclosure id="${id}" ${operationViewMode()==='detail'?'open':''}><summary>${escapeText(label)}</summary>${body}</details>`;
}

function applyOperationView(root, mode){
  root.dataset.viewMode=mode;
  root.querySelectorAll('.member-attribute-details,[data-mode-disclosure]').forEach(section=>section.open=mode==='detail');
  root.querySelectorAll('[data-view-mode-choice]').forEach(button=>
    button.setAttribute('aria-pressed',String(button.dataset.viewModeChoice===mode)));
}

function confirmMonthlyProgress(warnings, proceed){
  if(!warnings.length){proceed();return;}
  const dialog=document.createElement('dialog');
  dialog.className='wood monthly-preflight';
  dialog.setAttribute('aria-labelledby','monthly-preflight-title');
  dialog.innerHTML=`<h2 id="monthly-preflight-title">월간 진행 전 확인</h2>
    <ul>${warnings.map(item=>`<li>${escapeText(item)}</li>`).join('')}</ul>
    <div class="controls"><form method="dialog"><button type="submit" autofocus>취소</button></form>
      <button type="button" class="primary" data-preflight-proceed>그대로 진행</button></div>`;
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.querySelector('[data-preflight-proceed]').onclick=()=>{
    if(busy)return;
    dialog.close();
    proceed();
  };
  document.body.append(dialog);
  dialog.showModal();
}


function monthlyDeltaMarkup(value,unit='',unknown='기록 없음'){
  if(!Number.isFinite(value))return '<small class="metric-delta metric-unknown">'+escapeText(unknown)+'</small>';
  const n=Number(value.toFixed(2));
  return '<small class="metric-delta '+(n>0?'metric-up':n<0?'metric-down':'metric-flat')+'">'+(n>0?'▲ ':n<0?'▼ ':'— ')+number(Math.abs(n))+escapeText(unit)+'</small>';
}
function monthlyMemberChange(id){
  const report=state.week_report;
  if(!report?.month)return null;
  const exact=report.metric_changes?.members?.[id];
  if(exact)return exact;
  if(report.metric_changes)return null; // Newly joined, no comparable baseline.
  const old=report.members?.find(f=>f.id===id);
  return old?{ca:old.ca_change}:null;
}
function monthlyChangeCaption(){
  const r=state.week_report;
  return r?.month?'최근 확정 월간 운영 변화 · '+r.season+'시즌 '+r.month+'개월차':'월간 운영 변화 · 기록 없음';
}

function weeklyActions() {
  const action=currentManagementAction();
  const {net}=monthlyOfficeForecast();
  const notices=currentOfficeNotices();
  const report=state.week_report,changes=report?.metric_changes;
  return `<div class="weekly-actions campaign-hud" aria-label="운영 현황">
    <strong class="hud-month">${state.season}시즌 · ${state.month}개월차</strong>
    <span class="hud-metric"><small>보유 은자</small><b>${money(state.cash)}</b>${monthlyDeltaMarkup(report?.month?report.cash_change:null,'냥')}</span>
    <span class="hud-metric hud-land"><small>영지</small><b>${(state.world_map??state.zones).filter(z=>z.owner===state.guild).length}곳</b>${monthlyDeltaMarkup(report?.month&&report.briefing?report.briefing.territories-report.briefing.territories_before:null,'곳')}</span>
    <span class="hud-metric hud-power"><small>문파원 CA 합계</small><b>${number(Math.round(state.roster.reduce((sum,f)=>sum+(Number(f.ca)||0),0)*10)/10)}</b>${monthlyDeltaMarkup(changes?.ca)}</span>
    <span class="hud-metric hud-renown"><small>명성</small><b>${number(state.renown)}</b>${monthlyDeltaMarkup(changes?.renown)}</span>
    <span class="hud-metric hud-rank"><small>리그 순위</small><b>${state.tier}부 ${state.rank}위</b></span>
    ${state.phase==='ready'?`<button type="button" class="hud-metric hud-forecast" data-hud-finance title="수입·지출 계산 근거 보기"><small>이번 달 기본 예상 수지</small><b class="${net<0?'office-risk':'office-gain'}">${signedMoney(net)}</b></button>`:''}
    <small class="hud-delta-caption">${escapeText(monthlyChangeCaption())}</small>
    <div class="view-mode-options" role="group" aria-label="보기 방식">
      <button type="button" data-view-mode-choice="simple">간단 보기</button>
      <button type="button" data-view-mode-choice="detail">상세 보기</button></div>
    <button type="button" id="hud-notices" aria-label="알림함 · 읽지 않음 ${notices.unread}건 · 확인 필요 ${notices.tasks.length}건">알림함${notices.count?' '+notices.count:''}</button>
    ${state.phase==='ready'&&currentTab==='week'?'<button type="button" id="top-practice">모의전</button>':''}
    ${action?`<button class="primary" type="button" id="top-week">${action.label}</button>`:''}</div>`;
}

function advancePhase() {
  currentTab='office';
  window.scrollTo(0,0);
  request('advance_phase',{phase:state.phase});
}

function guildIdentity(id) {
  const numberId=Number(id)||0;
  const hue=(numberId*137.508+158)%360;
  const spines=['M2 11L8 3l6 8M5 11h6','M3 8h10M8 3v10M5 5l6 6m0-6-6 6','M2 8l6-5 6 5-6 5zM6 8h4',
    'M3 11c0-6 10-6 10 0M5 11c0-3 6-3 6 0','M3 12L8 4l5 8M3 6h10','M3 5l5 7 5-7M3 9h10','M3 12l10-8M4 4l8 8','M3 7l5-4 5 4v4l-5 2-5-2z'];
  const outer=['','M2 2h12v12H2z','M8 1l7 4v6l-7 4-7-4V5z','M8 1a7 7 0 1 1 0 14 7 7 0 1 1 0-14z'];
  const index=((numberId%32)+32)%32;
  return {color:`hsl(${hue.toFixed(0)} 43% 68%)`,path:spines[index%8]+outer[Math.floor(index/8)]};
}

function guildBadge(id) {
  const identity=guildIdentity(id);
  return `<svg class="guild-badge" viewBox="0 0 24 26" aria-hidden="true" style="--guild-color:${identity.color}">
    <path class="guild-banner" d="M2 2h20v15l-10 7L2 17z"/><path class="guild-symbol" transform="translate(4 3)" d="${identity.path}"/></svg>`;
}

function roleIcon(role) {
  const paths=['M8 1l5 2v4c0 4-5 7-5 7S3 11 3 7V3zM8 4v6',
    'M4 12L12 3l2-1-1 4-8 7M3 10l4 4m-4 0 2-2',
    'M4 2c8 2 8 10 0 12L7 8zM1 8h13m-2-2 2 2-2 2',
    'M5 2h7v9l-2-1-3 1-2 2V2m2 3h3M7 7h3',
    'M8 13c0-5 3-8 6-9 0 4-2 7-6 9m0 0C4 12 2 9 2 6c3 0 6 2 6 7m0-4L6 3l2-2 2 2-2 6',
    'M5 10l6-8 3-1-1 4-6 7m-4-3 5 4m-5 1 3-3'];
  return paths[role]?`<svg class="role-icon role-icon-${Number(role)}" viewBox="0 0 16 16" aria-hidden="true"><path d="${paths[role]}"/></svg>`:'';
}

function candidateRecommendations(candidates, needs) {
  return new Set(candidates.filter(f=>f.eligible!==false&&(needs[f.role_id]??0)>0)
    .sort((a,b)=>(needs[b.role_id]-needs[a.role_id])||((b.pa-b.ca)-(a.pa-a.ca))||b.ca-a.ca||a.id-b.id)
    .slice(0,3).map(f=>f.id));
}

function candidateBadges(f, {counts,needs,featured,team=[],cash}) {
  const have=counts[f.role_id], role=DRAFT_ROLE_NAMES[f.role_id];
  const current=team.filter(member=>member.role_id===f.role_id).map(member=>member.ca);
  const badges=[];
  if(featured.has(f.id))badges.push(['recommend','추천']);
  if(needs[f.role_id]>0&&role)badges.push(['need',role+' 보강']);
  if(f.pa>=150)badges.push(['potential','고잠재력']);
  if(f.eligible!==false&&current.length&&f.ca>Math.min(...current))badges.push(['potential','주력 편입 후보']);
  if(f.notable||f.rarity==='named'||f.rarity==='legend')badges.push(['potential',f.notable?.rarity==='legend'||f.rarity==='legend'?'전설':'네임드']);
  if(Number.isFinite(cash)&&f.fee>0&&(f.fee>cash*.5||['insufficient_cash','unfunded'].includes(f.reason)))badges.push(['burden','계약금 부담']);
  if(have>=2&&!needs[f.role_id])badges.push(['note','이미 충분한 역할']);
  return badges.length?`<span class="candidate-badges">${badges.map(([tone,label])=>
    `<span class="candidate-badge badge-${tone}">${escapeText(label)}</span>`).join('')}</span>`:'';
}

const DRAFT_ROLE_NAMES=['수호','무인','사수','주술','치유','암살'];
const DRAFT_PREFS_KEY='moonpa.draft.preferences.v1';
let draftPreferences;

function draftPreferenceValues(value) {
  const setting=value??{};
  return {role:['all','0','1','2','3','4','5'].includes(setting.role)?setting.role:'all',
    needOnly:setting.needOnly===true,
    key:['name','role','ca','pa','age','wage','need'].includes(setting.key)?setting.key:'pa',
    ascending:setting.ascending===true};
}

function readDraftPreferences() {
  try {return draftPreferenceValues(JSON.parse(window.localStorage.getItem(DRAFT_PREFS_KEY)));}
  catch {return draftPreferenceValues();}
}

function writeDraftPreferences(preferences) {
  try {window.localStorage.setItem(DRAFT_PREFS_KEY,JSON.stringify(preferences));}
  catch { /* The current screen still works when browser storage is unavailable. */ }
}

function draftReinforcement(fighter, counts) {
  if(!fighter.need)return null;
  const role=DRAFT_ROLE_NAMES[fighter.role_id], count=counts[fighter.role_id];
  return count===0?{badge:'우선 보강',reason:`주력 8인에 ${role} 없음`}:
    {badge:'추가 보강',reason:`주력 8인에 ${role} ${count}명`};
}

function draftRoleNeeds(lineup) {
  const counts=DRAFT_ROLE_NAMES.map((_,role)=>lineup.role_counts[role]);
  const needs=DRAFT_ROLE_NAMES.map((_,role)=>lineup.size===8?lineup.role_needs[role]:0);
  return {counts,needs,short:DRAFT_ROLE_NAMES.filter((_,role)=>needs[role]>0)};
}

function draftFilterCandidates(candidates,role,needOnly,needs) {
  return candidates.filter(f=>(role==='all'||f.role_id===Number(role))&&
      (!needOnly||(needs[f.role_id]||0)>0))
    .map(f=>({...f,need:needs[f.role_id]||0}));
}

function draftCandidateCard(fighter, counts, full, badges) {
  const fit=draftReinforcement(fighter,counts);
  return `<li><article class="draft-card">
    <header class="draft-card-identity"><span class="member-face">${portrait(fighter)}</span>
      <div><h3>${escapeText(fighter.name)}</h3><p>${roleIcon(fighter.role_id)}${escapeText(fighter.role)} · ${fighter.age}세</p></div></header>
    <dl class="draft-card-values"><div><dt>현재 전력</dt><dd>${number(fighter.ca)}</dd></div>
      <div><dt>잠재력</dt><dd>${number(fighter.pa)}</dd><small>성장 +${number(Math.max(0,Math.round((fighter.pa-fighter.ca)*10)/10))}</small></div><div><dt>주급</dt><dd>${money(fighter.wage)}</dd></div></dl>
    ${badges?candidateBadges(fighter,badges):''}
    ${fit?`<p class="draft-card-fit"><strong class="draft-fit-badge">${fit.badge}</strong> ${fit.reason}</p>`:''}
    <button type="button" class="primary" data-pick="${fighter.id}" aria-label="${escapeText(fighter.name)} 지명" ${full?'disabled':''}>지명</button>
  </article></li>`;
}

function showOpening() {
  document.querySelector('#phase').textContent=state.phase==='tutorial'?'문파 창설':'신인 드래프트';

  if(state.phase==='tutorial') {
    screen.innerHTML=`${stats()}<section class="parchment founding-shell">
      <small>강호 입문 · 제4부 리그</small><h2>나의 문파 창설</h2>
      <p>이름과 운영 방침을 정하세요. 4부 리그는 총 8개 문파로 구성되며, 기존 문파의 자리를 승계해 시작합니다.</p>
      <form id="found-sect" class="founding-form">
        <label>문파 이름 (2~12자)<input id="sect-name" name="sect-name" type="text" minlength="2" maxlength="12"
          required value="${escapeText(state.guild_name)}" autocomplete="off"></label>
        <label>문파 운영 방침<select id="sect-strategy">
          <option value="balanced">균형 운영 · 훈련·점령을 고루 수행</option>
          <option value="growth">육성 중심 · 수련과 유망주 확보 우선</option>
          <option value="transfer">영입 중심 · 이적시장과 전력 보강 적극 활용</option>
          <option value="conquest">정복 중심 · 구역 점령전 및 세력 확대 중시</option>
          <option value="baseline">안정 운영 · 재정과 기본 활동 중심</option>
        </select></label>
        <p class="muted-copy">선택한 방침은 기본 운영 및 투자 기준에 영향을 줍니다. 문파명은 같은 세계의 다른 문파와 중복될 수 없습니다.</p>
        <div class="controls"><button type="button" id="show-founders">초기 문파원 ${state.roster.length}명 보기</button>
          <button type="submit" class="primary">문파 창설 · 신인 드래프트 시작</button></div>
      </form><div id="founders" hidden></div></section>`;
    screen.querySelector('#sect-strategy').value=state.strategy||'balanced';
    screen.querySelector('#show-founders').onclick=()=>{
      const box=screen.querySelector('#founders');
      box.hidden=!box.hidden;
      if(!box.hidden){const draw=()=>{
          box.innerHTML=`<section class="wood">${memberSortControl('roster',rosterSorts)}${rosterTable()}</section>`;
          box.querySelectorAll('.member-link').forEach(button=>button.disabled=true);
          bindSort(box,'roster',draw);
          bindPortraits();
        };
        draw();
      }
    };
    screen.querySelector('#found-sect').onsubmit=event=>{
      event.preventDefault();
      const name=screen.querySelector('#sect-name').value.trim();
      const strategy=screen.querySelector('#sect-strategy').value;
      request('found_sect',{name,strategy});
    };
    return;
  }
  const draft=state.draft;
  draftPreferences??=readDraftPreferences();
  const {counts,needs,short}=draftRoleNeeds(draft.lineup);
  const hasLineup=draft.lineup.size===8;
  const draftRole=draftPreferences.role, draftNeedOnly=hasLineup&&draftPreferences.needOnly;
  memberOrders.set('draft',{key:draftPreferences.key,ascending:draftPreferences.ascending});
  const sorted=sortMembers('draft',draftFilterCandidates(draft.candidates,draftRole,draftNeedOnly,needs),'pa');
  const badges={counts,needs,featured:draft.roster_full?new Set():candidateRecommendations(draft.candidates,needs),team:draft.lineup.members??[]};
  const roleCount=role=>draft.candidates.filter(f=>f.role_id===role).length;
  screen.innerHTML=`${stats()}<section class="wood"><h2>신인 드래프트 · ${draft.round}/5라운드</h2>
    <p>라운드 ${draft.position}번째 순번 · 지명 ${draft.picks.length}/5명</p>
    <p class="muted-copy">이번 시즌 계약 · 계약금 없음. 다른 문파도 순서대로 지명해.</p>
    ${draft.picks.length?`<p>지명 완료 · ${draft.picks.map(escapeText).join(', ')}</p>`:''}
    <div class="draft-needs" role="status">
      <strong>주력 8인 진단</strong>
      ${hasLineup?`<span class="muted-copy">${escapeText(draft.lineup.source)}</span>
        <span>${DRAFT_ROLE_NAMES.map((name,role)=>`${name} ${counts[role]}`).join(' · ')}</span>
        ${short.length?`<span class="draft-needs-gap">보강 후보 · ${short.join(', ')}</span>`:''}`:
        '<span>출전 가능한 문파원이 8명 이상이면 편성 진단을 표시합니다.</span>'}
    </div>
    <div class="controls"><button id="draft-pass">이번 순번 넘기기</button>
      <button type="button" id="draft-need-only" aria-pressed="${draftNeedOnly}" ${hasLineup?'':'disabled'}>보강 역할만 보기</button>
      <button type="button" id="draft-reset-filters" class="action-destructive">필터 초기화</button></div>
    ${memberSortControl('draft',draftSorts,'pa')}
    <div class="market-filter-chips draft-role-chips" role="group" aria-label="신인 역할 필터">
      ${[['all','전체',draft.candidates.length],...DRAFT_ROLE_NAMES.map((name,role)=>[String(role),name,roleCount(role)])]
        .map(([value,label,count])=>`<button type="button" data-draft-role="${value}" aria-pressed="${draftRole===value}">${label} <small>${count}</small></button>`).join('')}
    </div>
    ${sorted.length?`<ul class="draft-cards" aria-label="드래프트 후보">${sorted.map(f=>draftCandidateCard(f,counts,draft.roster_full,badges)).join('')}</ul>`:
    uiStateMessage('empty','조건에 맞는 신인 후보가 없습니다.','필터를 초기화하거나 이번 순번을 넘길 수 있습니다.')}</section>`;
  bindSort(screen,'draft',()=>{
    Object.assign(draftPreferences,memberOrders.get('draft'));
    writeDraftPreferences(draftPreferences);
    redraw();
  });
  bindPortraits();
  function redraw() {
    const y=window.scrollY;
    showOpening();
    window.scrollTo(0,y);
  }
  const applyPreferences=update=>{
    draftPreferences=update;
    writeDraftPreferences(draftPreferences);
    redraw();
  };
  screen.querySelectorAll('[data-draft-role]').forEach(button=>button.onclick=()=>{
    applyPreferences({...draftPreferences,role:button.dataset.draftRole});
    screen.querySelector('[data-draft-role="'+button.dataset.draftRole+'"]')?.focus({preventScroll:true});
  });
  screen.querySelector('#draft-need-only').onclick=()=>{
    applyPreferences({...draftPreferences,needOnly:!draftNeedOnly});
    screen.querySelector('#draft-need-only')?.focus({preventScroll:true});
  };
  screen.querySelector('#draft-reset-filters').onclick=()=>{
    applyPreferences(draftPreferenceValues());
    screen.querySelector('#draft-reset-filters')?.focus({preventScroll:true});
  };
  const pick=id=>request('draft_pick',{season:state.season,round:draft.round,id});
  screen.querySelector('#draft-pass').onclick=()=>pick(null);
  screen.querySelectorAll('[data-pick]').forEach(button=>button.onclick=()=>pick(Number(button.dataset.pick)));
}

/* Visual stages are intentionally tied to the actual 0-5 facility level.
   Stage 0 is the empty site, not a fictional built level; all upgrade effects,
   prices, and save data remain owned by the existing campaign model. */
const facilityArtRows={training:0,estate:1,medical:2};
const facilityStageNames=['미건설 부지','기초 시설','정비된 시설','중견 문파 시설','확장 시설','대문파 완성형'];
function facilityStageArt(f,level){
  const stage=Math.min(5,Math.max(0,Math.trunc(Number(level)||0)));
  const label=escapeText(f.name)+' · '+(stage?('레벨 '+stage+' '+facilityStageNames[stage]):'미건설 부지');
  if(stage===0)return `<div class="facility-art facility-art-empty" role="img" aria-label="${label}">
    <span class="facility-empty-mark" aria-hidden="true">◇</span><span>미건설 부지</span></div>`;
  const row=facilityArtRows[f.id];
  if(!Number.isInteger(row))return `<div class="facility-art facility-art-empty" role="img" aria-label="${label}">시설</div>`;
  return `<div class="facility-art facility-art-sprite" role="img" aria-label="${label}"
    style="background-position:${(stage-1)*25}% ${row*50}%"></div>`;
}
function showFacilities() {
  const status=(f,next=false)=>{
    const discount=next?f.next_discount:f.current_discount;
    const value=next?f.next_value:f.current_value;
    return f.id==='training'?`훈련 성장 +${value}%`:f.id==='estate'?
      `주간 수입 +${value}냥 · 낭인 계약금 ${discount}% 할인`:`5주 중 ${value}주 추가 회복 1주`;
  };
  panel().innerHTML=`<section class="wood facility-page">
    <div class="office-title"><div><small>문파 건축 · 시설 외형 성장</small><h2>건축물 관리</h2></div>
      <small>시설별 Lv.0~5 · 현재와 다음 단계 미리보기</small></div>
    <p class="muted-copy">훈련소는 훈련 성장, 장원은 문파 수입, 의료시설은 부상 회복을 앞당깁니다. 채무가 있으면 시설 혜택이 정지되며 유지비는 계속 발생합니다.</p>
    <div class="facility-grid facility-visual-grid">
    ${state.facilities.map(f=>{
      const atMax=f.next_cost==null;
      const nextLevel=Math.min(f.max,f.level+1);
      const shortfall=f.shortfall??0;
      const upkeep=f.current_upkeep??0;
      const nextUpkeep=f.next_upkeep??0;
      const gain=!atMax&&f.id==='estate'?(f.next_value-nextUpkeep)-(f.current_value-upkeep):0;
      return `<article class="facility-card" data-facility="${escapeText(f.id)}">
        <div class="facility-card-heading"><h3>${escapeText(f.name)}</h3>
          <span class="facility-level">Lv.${f.level} / ${f.max}</span></div>
        <div class="facility-stage-comparison">
          <div class="facility-current">
            ${facilityStageArt(f,f.level)}
            <small>현재 · ${escapeText(facilityStageNames[f.level]||'시설')}</small></div>
          <div class="facility-next">
            ${atMax?`<div class="facility-art facility-art-max" aria-label="최종 단계 완성">
                <strong>완성</strong><span>최고 단계</span></div>`:facilityStageArt(f,nextLevel)}
            <small>${atMax?'최고 단계':`다음 · Lv.${nextLevel}`}</small></div>
        </div>
        <div class="facility-benefits">
          <p><small>현재 효과 ${f.operational?'':'· 정지 중'}</small><strong>${status(f)}</strong><small>주간 유지비 ${money(upkeep)}</small></p>
          ${atMax?'':`<p class="facility-next-benefit"><small>승급 후 효과</small><strong>${status(f,true)}</strong><small>주간 유지비 ${money(nextUpkeep)}</small></p>`}
        </div>
        ${gain>0?`<p class="muted-copy facility-return">추가 순수입 +${money(gain)}/주 · 회수 약 ${Math.ceil(f.next_cost/gain)}주 (계약금 할인 효과 제외)</p>`:''}
        ${atMax?'<div class="facility-max-label">최고 레벨 달성</div>':
          `<button class="facility-upgrade" data-upgrade="${escapeText(f.id)}" ${!f.can_upgrade?'disabled':''}>
            Lv.${nextLevel} 승급 · ${money(f.next_cost)}</button>
            ${state.phase!=='ready'?'<small class="facility-shortfall">월간 보고 종료 후 승급 가능</small>':!f.operational?'<small class="facility-shortfall">미상환 채무로 승급 불가</small>':shortfall?`<small class="facility-shortfall">4주 예비자금 ${money(shortfall)} 부족</small>`:
            '<small class="facility-ready">승급 후에도 4주 고정비 확보</small>'}<small>승급 후 현금 ${money(f.cash_after)} · 최소 예비자금 ${money(f.reserve_after)}</small>`}
      </article>`;
    }).join('')}
    </div></section>`;
  panel().querySelectorAll('[data-upgrade]').forEach(button=>button.onclick=()=>{
    if(confirm(button.textContent+'을 진행할까요?'))request('upgrade',{id:button.dataset.upgrade});
  });
}
const candidateSorts={name:'이름',role:'역할',ca:'현재 전력',pa:'잠재력',age:'나이',wage:'주급'};
const draftSorts={...candidateSorts,need:'주력 8인 부족 역할'};
const rosterSorts={...candidateSorts,lv:'레벨',contract_end:'계약 만료'};
const publicRosterSorts={name:'이름',role:'역할',ca:'현재 전력',age:'나이',level:'레벨',wage:'주급',contract_end:'계약 만료'};
const memberOrders=new Map();

function memberSortControl(list,fields,key='ca',ascending=false) {
  if(!memberOrders.has(list))memberOrders.set(list,{key,ascending});
  const order=memberOrders.get(list);
  return `<div class="inline-controls" data-sort-list="${list}"><label>정렬 <select data-sort>
    ${Object.entries(fields).map(([value,label])=>`<option value="${value}" ${order.key===value?'selected':''}>${label}</option>`).join('')}
    </select></label><button type="button" data-sort-direction>${order.ascending?'오름차순 ↑':'내림차순 ↓'}</button></div>`;
}

function sortedMembers(members,key,ascending) {
  return [...members].sort((a,b)=>{
    const x=a[key],y=b[key];
    if(x==null || y==null)return Number(x==null)-Number(y==null);
    const diff=typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'ko',{numeric:true});
    return (ascending?diff:-diff)||(a.id??0)-(b.id??0);
  });
}

function sortMembers(list,members,key='ca',ascending=false) {
  const order=memberOrders.get(list)??{key,ascending};
  return sortedMembers(members,order.key,order.ascending);
}

function bindSort(root,list,redraw) {
  const control=root.querySelector(`[data-sort-list="${list}"]`);
  if(!control)return;
  const select=control.querySelector('[data-sort]');
  const button=control.querySelector('[data-sort-direction]');
  const order=memberOrders.get(list);
  const change=(kind,property,value)=>{
    if(busy)return;
    order[property]=value;
    button.textContent=order.ascending?'오름차순 ↑':'내림차순 ↓';
    redraw();
    const focus=root.querySelector(`[data-sort-list="${list}"] [${kind}]`)||
      screen.querySelector(`[data-sort-list="${list}"] [${kind}]`);
    if(focus)focus.focus({preventScroll:true});
  };
  select.onchange=()=>change('data-sort','key',select.value);
  button.onclick=()=>change('data-sort-direction','ascending',!order.ascending);
}

function reorderMembers(container,list,members) {
  const nodes=new Map([...container.children].map(node=>[Number(node.dataset.sortId),node]));
  container.append(...sortMembers(list,members).map(member=>nodes.get(member.id)));
}

function siteName(id,name) {
  return escapeText(name??state.zones.find(z=>z.id===id)?.name??`구역 ${id}`);
}

function powerLabel(value) {
  return Number.isFinite(value) ? value.toFixed(1) : '—';
}

function siteTargetLabel(z) {
  return `${z.tier??state.tier}부 · ${siteName(z.id,z.name)} · ${escapeText(z.owner_name)} · 평균 전력 ${powerLabel(z.defense_power)}`;
}

function defenseReports(report) {
  return report.tactical_defenses??(report.tactical_defense?[report.tactical_defense]:[]);
}

function zoneMap() {
  return `<section class="wood zone-map"><h3>${state.tier}부 구역 지도</h3>
    <div class="zone-legend"><span>● 보유</span><span>◆ 공격 가능</span><span>■ 보호 중</span></div>
    <div class="zone-land" aria-label="구역 지도">${state.zones.map(z=>{
      const owned=z.owner===state.guild;
      const selected=draft.zone===z.id;
      return `<button type="button" title="${siteTargetLabel(z)}" data-zone-tile="${z.id}" class="${owned?'owned':z.selectable?'open':'protected'}" aria-pressed="${selected}">
        <strong>${owned?'●':z.selectable?'◆':'■'} ${z.tier}부 · ${siteName(z.id,z.name)}</strong><small>${escapeText(z.owner_name)}</small><small>평균 전력 ${powerLabel(z.defense_power)}</small></button>`;
    }).join('')}</div>
    <div id="zone-detail" class="zone-detail" aria-live="polite">구역에 커서를 올리면 소유 문파·수입·수비 편성을 볼 수 있습니다. 공격 가능한 구역을 클릭하면 점령 목표로 지정됩니다.</div>
  </section>`;
}

function teamForOffer(roster,assignments,key,offer) {
  const roles=offer.suggested_roles||offer.recommended_roles||[];
  const available=roster.filter(f=>!f.injured&&!f.expedition&&
    [undefined,'auto',key].includes(assignments[f.id]));
  const current=available.filter(f=>assignments[f.id]===key);
  const limit=offer.max_members??5;
  if(current.length>limit) return null;
  if(offer.saga && !available.some(f=>f.id===offer.saga_leader)) return null;
  const team=[...current];
  if(offer.saga&&!team.some(f=>f.id===offer.saga_leader)){
    if(team.length>=limit) return null;
    team.push(available.find(f=>f.id===offer.saga_leader));
  }
  const target=Math.min(limit,Math.max(3,offer.min_members??3));
  while(team.length<target){
    const covered=new Set(team.flatMap(f=>[f.role,f.role_id]));
    const priority=f=>Number(roles.some(role=>!covered.has(role)&&(role===f.role||role===f.role_id)));
    const next=available.filter(f=>!team.includes(f)).sort((a,b)=>priority(b)-priority(a)||b.ca-a.ca||a.id-b.id)[0];
    if(!next) break;
    team.push(next);
  }
  return team.length>=(offer.min_members??3)?team:null;
}

function rosterTable(assignments=false) {
  return `<div class="table-scroll"><table><thead><tr><th>문파원</th><th>역할</th><th>CA / PA</th><th>나이</th><th>레벨</th><th>남은 계약</th><th>상태</th>${assignments?'<th>이번 달 배치</th>':''}</tr></thead><tbody data-roster-rows>
  ${sortMembers('roster',state.roster).map(f=>`<tr data-sort-id="${f.id}"><th scope="row"><span class="member-face">${portrait(f)}</span><button class="member-link" data-member="${f.id}">${escapeText(f.name)}</button> ${heroTag(f)}</th><td>${f.role}</td><td>${f.ca} / ${f.pa}</td><td>${f.age}</td><td>${f.lv}</td><td>${Math.max(0,f.contract_end-state.season+1)}시즌</td>
  <td>${f.expedition?'장기 임무 파견 중':(f.injured?`<span class="bad">부상 ${f.injured}주</span>`:'정상')}</td>${assignments?`<td><select class="assignment" data-id="${f.id}" aria-label="${escapeText(f.name)} 배치" ${f.expedition?'disabled':''}>
  ${(f.expedition?[['auto','원정 파견 중']]:Object.entries(applications).filter(([key])=>!f.injured || ['auto','rest'].includes(key))).map(([key,text])=>
    `<option value="${key}" ${draft.assignments[f.id]===key?'selected':''}>${text}</option>`).join('')}</select></td>`:''}</tr>`).join('')}
  </tbody></table></div>`;
}
function showRoster() {
  panel().innerHTML=rosterUI.render(state.roster,state.season);
  rosterUI.bind(panel(),state.roster,state.season);
}
const attributes = {strength:'근력', defense:'방어', stamina:'체력', agility:'민첩',
  inner_power:'내공', sorcery:'술법', insight:'통찰', willpower:'정신력'};

// Trait bonus is already included in the API-provided effective attribute.
function attributeTraitDisplay(a) {
  const gain = Number((a.effective - a.base).toFixed(1));
  return gain > 0
    ? `${a.base} → <strong>${a.effective}</strong> <small class="trait-bonus">(+${gain})</small>`
    : String(a.effective);
}

function contractFields(terms, wage) {
  const reply=terms.response;
  const canOffer=terms.remaining_offers>0 && terms.end_seasons.length>0;
  const selected=reply?.offered.end;
  const status={accepted:'제안 수락',counter:'역제안',declined:'제안 거절'};
  return `<p>현재 주급 ${money(wage)} · 남은 제안 ${terms.remaining_offers}회 / 3회</p>
    ${reply?`<div class="skill-node"><strong>${status[reply.status]}</strong>
      <p>선호 기간 ${reply.preferred}시즌${reply.tenure?` · 연속 소속 ${reply.tenure}시즌`:''}${reply.loyalty?' · 근속 우대':''}${reply.performance?' · 이번 시즌 성적 우대':''}</p>
      ${reply.status==='declined'&&reply.options.length?'<p>이전 합의 가능 조건</p>':''}
      ${reply.options.map(({end,wage:offerWage})=>`<p>
        <button type="button" class="primary" data-sign-end="${end}" data-sign-wage="${offerWage}">${end-state.season}시즌 · 주급 ${money(offerWage)} 확정</button>
        <small>문파 주급 총액 ${money(terms.payroll)} → ${money(terms.payroll-wage+offerWage)}</small></p>`).join('')}
      </div>`:''}
    ${canOffer?`<div class="controls"><label>계약 기간 <select name="end">${terms.end_seasons.map(end=>
      `<option value="${end}" ${end===selected?'selected':''}>${end-state.season}시즌 · ${end}시즌 말 만료</option>`).join('')}</select></label>
    <label>제안 주급 (냥) <input name="wage" type="number" min="1" max="1000000" step="1" required value="${reply?.offered.wage ?? wage}"></label>
    <button type="submit" class="primary">조건 제안</button><button type="button" data-renewal-undo disabled>최근 입력 되돌리기</button></div>`:''}`;
}

function bindContractForm(form, id, terms, onSuccess) {
  const send=(action,end,wage)=>runMarket('contract_decision',{
    season:state.season,week:state.week,id,expected_end:terms.contract_end,
    action,new_end:end,wage,expected_attempts:3-terms.remaining_offers,
  },onSuccess);
  const fields=[form.elements.end,form.elements.wage].filter(Boolean);
  const undoInput=form.querySelector('[data-renewal-undo]');
  if(undoInput){
    let previous=null;
    let last=fields.map(field=>field.value);
    fields.forEach(field=>field.addEventListener('change',()=>{
      previous=last;last=fields.map(field=>field.value);undoInput.disabled=false;
    }));
    undoInput.onclick=()=>{
      if(!previous)return;
      fields.forEach((field,index)=>field.value=previous[index]);
      last=previous;previous=null;undoInput.disabled=true;
    };
  }
  form.onsubmit=event=>{
    event.preventDefault();
    if(form.elements.end && form.elements.wage)
      send('offer',Number(form.elements.end.value),Number(form.elements.wage.value));
  };
  form.querySelectorAll('[data-sign-end]').forEach(button=>button.onclick=()=>
    send('sign',Number(button.dataset.signEnd),Number(button.dataset.signWage)));
  const release=form.querySelector('[data-release]');
  if(release)release.onclick=()=>{
    if(window.confirm('이 문파원의 계약을 시즌 말에 종료할까요?'))send('release',null,null);
  };
}

function showContractReview() {
  const {pending,released}=state.contract_review;
  document.querySelector('#phase').textContent='시즌 말 재계약';
  screen.onchange=null;
  screen.innerHTML=`${stats()}<dialog class="wood trade-dialog" aria-labelledby="renewal-title">
    <h2 id="renewal-title">시즌 말 재계약</h2>
    <p>결정 대기 ${pending.length}명 · 계약 종료 결정 ${released.length}명</p>
    ${pending.map(f=>`<form class="skill-node" data-renewal-id="${f.id}">
      <h3>${escapeText(f.name)} · ${f.role} · ${f.age}세</h3>
      ${contractFields(f,f.wage)}
      <button type="button" class="action-destructive" data-release>계약 만료</button>
    </form>`).join('')}
    <p id="contract-error" class="muted-copy" role="alert"></p>
    <button type="button" id="close-contract-review" class="primary" ${pending.length?'disabled':''}>시즌 결산 확정</button>
  </dialog>`;
  const dialog=screen.querySelector('dialog');
  dialog.addEventListener('cancel',event=>event.preventDefault());
  dialog.showModal();
  for(const f of pending){
    const form=dialog.querySelector(`[data-renewal-id="${f.id}"]`);
    bindContractForm(form,f.id,f,payload=>{
      const scroll=dialog.scrollTop;
      state=payload.state;
      showContractReview();
      const next=screen.querySelector('dialog');
      next.scrollTop=scroll;
      next.querySelector(`[data-renewal-id="${f.id}"] button`)?.focus({preventScroll:true});
    });
  }
  dialog.querySelector('#close-contract-review').onclick=advancePhase;
}

function showMember(f, preserveScroll=false) {
  const key='member:'+f.id;
  if(displayedManagementView!==key){
    rememberManagementView();
    memberReturnTab=currentTab;
    lastMemberByTab.set(currentTab,f.id);
    beginManagementView(key);
  }
  panel().onchange=null;
  panel().innerHTML=`<div class="management-grid member-profile-layout"><section class="wood member-profile-header">
  <div class="controls"><button id="member-back">명부로</button></div>
  <h2><span class="member-face">${portrait(f)}</span>${escapeText(f.name)} ${heroTag(f)}</h2>${f.notable?`<p class="muted-copy"><strong>고유 절기 ${escapeText(f.notable.skill)}</strong> — ${escapeText(f.notable.description)}</p><p class="muted-copy">전설 성장 기록: 승리 ${f.notable.progress?.wins||0}회 · 처치 ${f.notable.progress?.kills||0}명</p>`:''}<p>${f.role} · ${f.age}세 · Lv ${f.level} · 주급 ${money(f.wage)} · 계약 ${f.remaining}시즌 남음</p>
  </section>
  <aside class="wood martial-workshop" id="member-martial-arts"></aside>
  <section class="wood member-profile-stats">
  ${f.renewal?.end_seasons.length?`<form id="member-renewal" class="member-training-focus">
    <h3>재계약 협상</h3>
    <small>계약 확정 시 새 주급이 즉시 적용됩니다.</small>
    ${contractFields(f.renewal,f.wage)}
  </form>`:''}
  ${!f.notable?`<p class="muted-copy">전설 성장 목표: Lv ${f.level}/10 · 점령전 ${f.legend_progress?.wins||0}/12승 · 적 처치 ${f.legend_progress?.kills||0}/20명</p>`:''}
  ${f.appearance?`<p class="muted-copy">외형: ${escapeText(f.appearance.build)} 체형 · ${escapeText(f.appearance.impression)} 인상 · ${f.appearance.details.map(escapeText).join(' · ')}</p>`:''}
  <div class="ledger-head"><span>현재 전력 <b>${f.ca}</b> ${monthlyDeltaMarkup(monthlyMemberChange(f.id)?.ca)}</span><span>잠재력 <b>${f.pa}</b> ${monthlyDeltaMarkup(monthlyMemberChange(f.id)?.pa)}</span></div>
  <p class="muted-copy">${escapeText(monthlyChangeCaption())}</p>
  <div class="member-training-focus">
    <label>개인 수련 방향
      <select id="member-focus" aria-label="개인 수련 방향" ${state.phase==='ready'?'':'disabled'}>
        ${(f.training_focus_options||[]).map(o=>`<option value="${escapeText(o.id)}" ${o.id===f.training_focus.focus?'selected':''}>${escapeText(o.name)}</option>`).join('')}
      </select>
    </label>
    <small class="muted-copy">부문주 추천: ${escapeText(f.training_focus_options.find(o=>o.id===f.training_focus.recommended)?.name||'균형 수련')} · ${escapeText(f.training_focus.recommend_reason)}</small>
    <small class="muted-copy">수련 총량은 그대로 두고 능력치별 배분만 변경합니다. 다음 실제 유료 훈련부터 적용.</small>
  </div>
  <details class="member-attribute-details"><summary>능력치·수련 배분 상세</summary><table><thead><tr><th>능력</th><th>기본</th><th>특성 적용 후</th><th>월간 변화</th><th>역할 반영 비율</th><th>수련 배분</th></tr></thead><tbody>
  ${f.attributes.map(a=>`<tr><th scope="row">${attributes[a.key]}</th><td>${a.base}</td><td>${attributeTraitDisplay(a)}</td><td>${monthlyDeltaMarkup(monthlyMemberChange(f.id)?.attrs?.[a.key])}</td><td>${a.weight}%</td><td>${f.training_focus.allocation.find(x=>x.key===a.key)?.share??0}%</td></tr>`).join('')}</tbody></table></details>
  ${f.cultivation?viewDisclosure('member-growth-disclosure','개인 성장 기록 및 육성비',cultivationDetail(f)):''}
  </section></div>`;
  const statsPanel=panel().querySelector('.member-profile-stats');
  panel().addEventListener('click',event=>{const link=event.target.closest('a[href^="#member-"]');if(!link)return;const target=panel().querySelector(link.hash);if(!target)return;for(let node=target;node&&node!==panel();node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;});
  statsPanel.querySelector('.member-attribute-details').open=screen.dataset.viewMode==='detail';
  if(f.epithets?.length){
    const badge=document.createElement('section');badge.className='personal-story';
    const title=document.createElement('h3');title.textContent='무인 별호 · 영구 보유';badge.append(title);
    for(const achievement of f.epithets){
      const note=document.createElement('p');note.className='muted-copy';
      note.textContent=achievement.name+' ['+achievement.grade+'] ×'+achievement.count+
        ' · 획득 '+achievement.seasons.join(', ')+'시즌';badge.append(note);
    }
    statsPanel.append(badge);
  }
  const heritage=document.createElement('p');
  heritage.className='muted-copy';
  heritage.textContent='기연 비급 '+(f.kiyun_manuals||0)+'개 · 보유 특성 '+(f.traits||[]).length+
    '개 · 동료 인연 '+(f.bonds||[]).map(x=>x.name+' '+x.value).join(', ');
  statsPanel.append(heritage);
  if(f.personal){
    const p=f.personal;
    const personal=document.createElement('section');
    personal.className='personal-story';
    personal.id='member-personal-story';
    const heading=document.createElement('h3');heading.textContent='개인 서사 · '+p.title;
    const origin=document.createElement('p');
    origin.textContent=p.origin+' · '+p.history+' 목표: '+p.goal;
    const record=document.createElement('small');
    record.textContent='정예 임무 성공 '+p.elite_wins+'회'+
      (p.saga?' · '+p.saga.line+' ('+p.saga.status_label+
        ', '+p.saga.chapter+'/3장)':'');
    personal.append(heading,origin,record);
    for(const event of (p.events||[]).slice(-4).reverse()){
      const note=document.createElement('p');
      note.className='muted-copy';
      note.textContent=event.season+'시즌 '+event.week+'주 · '+event.title+
        ' · '+event.outcome+' — '+event.story;
      personal.append(note);
    }
    statsPanel.append(personal);
  }
  const plans=[state.saved_attack,state.saved_defense].filter(Boolean);
  const row=plans.filter(plan=>plan.source==='arena'||(plan.season===state.season&&plan.week===state.week))
    .flatMap(plan=>plan.data?.formation??[]).find(entry=>entry.id===f.id)?.row;
  martialUI.mount(panel().querySelector('#member-martial-arts'),f,{
    scope:[state.seed,state.guild,state.season,state.week].join(':'),row,locked:state.dead||!['ready','fa'].includes(state.phase),
    train:(skill,done)=>runMarket('train_skill',{id:f.id,skill},detail=>{
      const trained=detail.skills.find(item=>item.id===skill);
      recordSkillNotice(detail,trained,trained.rank);
      const member=state.roster.find(item=>item.id===f.id);
      if(member)member.skill_points=detail.points;
      done(detail);
    }),
    save:(skills,done)=>runMarket('equip',{id:f.id,skills},result=>{
      state=result.state;done(result.detail);
    })
  });
  const renewalForm=panel().querySelector('#member-renewal');
  if(renewalForm)bindContractForm(renewalForm,f.id,f.renewal,payload=>{
    state=payload.state;
    showMember(payload.detail,true);
    if(payload.result.status==='signed')notice('재계약 완료 · '+payload.detail.contract_end+'시즌 말 만료');
  });
  panel().querySelector('#member-back').onclick=()=>{currentTab=memberReturnTab??(currentTab==='growth'?'growth':'roster');management();};
  panel().querySelector('#member-back').textContent=memberReturnTab==='growth'?'육성 현황으로':memberReturnTab==='office'?'운영실로':memberReturnTab==='warroom'?'전술판으로':memberReturnTab==='week'?'월간 배치로':'명부로';
  panel().querySelector('#member-focus')?.addEventListener('change',event=>{
    runMarket('growth_focus_set',{id:f.id,focus:event.target.value},payload=>{
      state=payload.state;
      showMember(payload.detail,true);
      notice('개인 수련 방향 저장 완료');
      if(payload.result.previous_override===payload.result.current)return;
      const undo=document.createElement('button');
      undo.type='button';undo.textContent='수련 방향 되돌리기';
      const {season,week}=state;
      undo.onclick=()=>runMarket('growth_focus_undo',{id:f.id,season,week,
        expected:payload.result.current,previous:payload.result.previous_override},result=>{
        state=result.state;showMember(result.detail,true);notice('수련 방향을 되돌렸습니다.');
      });
      panel().querySelector('.member-training-focus:has(#member-focus)').append(undo);
    });
  });
  if(!preserveScroll)restoreManagementView();
}
function exposedZones() {
  return state.zones.filter(z=>z.owner===state.guild && z.protected_until<=state.operations.clock);
}


function showLeague() {
  const league=state.league;
  if(!league?.groups?.length){
    panel().innerHTML='<section class="wood"><p>리그 정보를 불러오지 못했습니다.</p></section>';
    return;
  }
  if(leagueHomeTier!==league.current_tier || !league.groups.some(group=>group.tier===leagueTier))
    leagueTier=league.current_tier;
  leagueHomeTier=league.current_tier;
  const group=league.groups.find(group=>group.tier===leagueTier);
  const player=group.members.find(member=>member.player);
  panel().innerHTML=`<section class="wood league-page">
    <div class="league-head"><div><small>${league.season}시즌 · ${state.month}개월차</small>
      <h2>강호 리그 · ${leagueTier}부</h2>
      <p class="muted-copy">같은 부 8개 문파가 시즌 점수로 경쟁합니다. 상대 문파를 선택해 전력과 보유 구역을 확인할 수 있습니다.</p></div>
      <button type="button" id="league-office">운영실로 돌아가기</button></div>
    <nav class="league-tiers" aria-label="리그 부 선택">${league.groups.map(x=>`<button type="button" data-tier="${x.tier}" aria-pressed="${x.tier===leagueTier}">${x.tier}부${x.tier===state.tier?' · 소속':''}</button>`).join('')}</nav>
    ${renderWorldMap()}
    ${renderSeasonCup(leagueTier)}
    <div class="league-recap" id="league-standings"><strong>${player?escapeText(player.name)+' · '+player.rank+'위':'다른 부 문파 분석'}</strong>
      <span>${player?'내 점수 '+player.score+'점 · 상위 5인 전력 '+player.strength:'다른 부의 문파도 상세 정보를 확인할 수 있습니다.'}</span></div>
    ${memberSortControl('league',{rank:'순위',name:'문파명',score:'시즌 점수',strength:'상위 5인 전력',roster_power:'전체 평균 CA',zones:'보유 구역',roster:'문파원 수'},'rank',true)}
    <div class="table-scroll"><table class="league-table"><thead><tr>
      <th>순위</th><th>문파</th><th>점수</th><th>상위 5인 전력</th><th>전체 평균 CA</th><th>구역</th><th>문파원</th><th>시즌 전망</th>
    </tr></thead><tbody>${sortMembers('league',group.members,'rank',true).map(row=>`<tr class="${row.player?'player-row':''}">
      <td><strong>${row.rank}</strong></td>
      <th scope="row"><button class="member-link" data-sect="${row.id}">${escapeText(row.display_name||row.name)}${row.player?' (내 문파)':''}</button></th>
      <td>${row.score}</td><td>${row.strength}</td><td>${powerLabel(row.roster_power)}</td><td>${row.zones}곳</td><td>${row.roster}명</td>
      <td><span class="league-outlook">${escapeText(row.outlook)}</span></td></tr>`).join('')}</tbody></table></div>
    <details class="league-rules"><summary>승격·강등 규칙</summary><p>${escapeText(league.rule)}</p>
      <p>승강 플레이오프는 상대 문파와의 전력 비교 및 확률 판정으로 결정됩니다. 현재 순위는 시즌 종료 때까지 변할 수 있습니다.</p></details>
  </section>`;
  bindSort(panel(),'league',showLeague);
  bindWorldMap();
  panel().querySelector('#league-office').onclick=()=>{currentTab='office';management();};
  panel().querySelectorAll('[data-tier]').forEach(button=>button.onclick=()=>{
    leagueTier=Number(button.dataset.tier);showLeague();
  });
  panel().querySelectorAll('[data-sect]').forEach(button=>button.onclick=()=>{
    runMarket('sect_profile',{id:Number(button.dataset.sect)},showSectProfile);
  });
}

function showSectProfile(data) {
  const owned=data.zones||[];
  const attackable=owned.find(zone=>zone.selectable);
  panel().innerHTML=`<section class="wood sect-profile">
    <div class="league-head"><div><small>${data.tier}부 ${data.rank}위 · ${escapeText(data.outlook)}</small>
      <h2>${escapeText(data.display_name||data.name)}${data.player?' · 내 문파':''}</h2>
      <p>강호 명성 ${data.renown} · 상위 5인 평균 전력 ${data.strength} · 시즌 점수 ${data.score}</p><p>전체 평균 CA ${powerLabel(data.roster_power)} · 개인 CA ${powerLabel(data.ca_min)}~${powerLabel(data.ca_max)}</p></div>
      <button id="sect-back" type="button">리그 순위로</button></div>
    <div class="sect-profile-stats">
      <div><small>문파원</small><strong>${data.roster_count}명</strong></div>
      <div><small>보유 구역</small><strong>${data.zone_count}곳</strong></div>
      <div><small>재정 여력</small><strong>${escapeText(data.treasury)}</strong></div>
      <div><small>주간 급여</small><strong>${money(data.weekly_wages)}</strong></div></div>
    <p class="muted-copy">다른 문파의 재정은 주간 고정비 대비 보유금 기준의 구간으로 표시합니다. 잠재력과 숨겨진 영입 성향은 공개하지 않습니다.</p>
    <div class="sect-record"><span>점령전 ${data.record.attack_wins}/${data.record.attacks}승</span>
      <span>방어 성공 ${data.record.defense_wins}회</span>
      <span>임무 성공 ${data.record.mission_wins}/${data.record.missions}건</span>
      <span>승격 ${data.record.promoted}회 · 강등 ${data.record.relegated}회</span>
      <span>1부 우승 ${data.record.championships}회</span></div>
    <h3>보유 구역</h3><div class="sect-zones">${owned.map(z=>
      `<span>${siteName(z.id,z.name)} · ${escapeText(z.terrain.name)} · 수비 ${escapeText(z.tactic.name)} · 주간 순수익 기준 ${money(z.value)}${z.selectable?' · 점령 가능':''}</span>`).join('')||'<p>현재 보유 구역이 없습니다.</p>'}</div>
    <div class="controls"><button id="sect-history" type="button">문파 연대기</button>${!data.player?`<button id="sect-scout" type="button" ${data.market_open?'':'disabled'}>이 문파에서 스카우트</button>`:''}
      ${attackable&&state.phase==='ready'?`<button id="sect-attack" type="button" class="primary">${siteName(attackable.id,attackable.name)} 점령전 편성</button>`:''}</div>
    <h3>소속 문파원</h3>${memberSortControl('sect',publicRosterSorts)}
    <div class="table-scroll"><table><thead><tr><th>이름</th><th>역할</th><th>나이</th><th>전력</th><th>레벨</th><th>주급</th><th>계약 만료</th></tr></thead>
      <tbody>${sortMembers('sect',data.members).map(f=>`<tr><th scope="row"><span class="member-face">${portrait(f)}</span>${escapeText(f.name)} ${heroTag(f)}</th><td>${escapeText(f.role)}</td>
        <td>${f.age}</td><td>${f.ca}</td><td>${f.level}</td><td>${money(f.wage)}</td>
        <td>${f.contract_end}시즌${f.injured?' · 부상':''}</td></tr>`).join('')}</tbody></table></div>
  </section>`;
  bindSort(panel(),'sect',()=>{showSectProfile(data);bindPortraits();});
  panel().querySelector('#sect-back').onclick=showLeague;
  panel().querySelector('#sect-history').onclick=()=>honorsUI.visit('history',data.id);
  panel().querySelector('#sect-scout')?.addEventListener('click',()=>{
    currentTab='scout';
    runMarket('scout',{seller:data.id},info=>showScout(info,data.id));
  });
  panel().querySelector('#sect-attack')?.addEventListener('click',()=>{
    draft.zone=attackable.id;
    currentTab='week';management();
    panel().querySelector('#target-zone')?.focus();
  });
}


function officeActionItems(s,d={},unread=0){
  const rows=[],risk=[];
  const roster=s.roster??[],assign=d.assignments??{},clock=s.operations?.clock;
  const ready=roster.filter(f=>!f.injured&&!f.expedition);
  const owned=(s.world_map??s.zones??[]).filter(z=>z.owner===s.guild);
  const exposed=owned.filter(z=>z.tier===s.tier&&Number.isFinite(z.protected_until)&&z.protected_until<=clock);
  const guards=ready.filter(f=>assign[f.id]==='defend').length;
  const canPlan=!s.dead&&['ready','report'].includes(s.phase);
  if(!canPlan)return {rows,risk};
  const add=(tone,title,detail,tab,label,focus=null,member=null)=>rows.push({tone,title,detail,tab,label,focus,member});
  if(exposed.length&&guards!==8&&!s.tournament?.window)
    add('warning','수비대 편성 검토',`${exposed.map(z=>z.name??'구역 '+z.id).join(' · ')} · 보호 종료 · ${guards}/8명`,'week','편성','#defense-status');
  if(ready.length<8)add('urgent','출전 가능 인원 부족',`현재 ${ready.length}명 · 8인 편성 확인`,'roster','명부');
  const fixed=s.treasury?.forecast?.fixed??s.operations?.fixed;
  const debt=s.treasury?.debt??s.operations?.debt??0;
  if(Number.isFinite(fixed)&&s.cash<fixed)add('urgent','운영자금 부족','보유 은자가 주당 고정비보다 적습니다.','office','재정','#office-finance');
  if(debt>0)add('warning','미상환 부채',`${Number(debt).toLocaleString('ko-KR')}냥`,'office','재정','#office-finance');
  const contracts=roster.filter(f=>f.contract_end<=s.season);
  if(contracts.length)add(s.month===12?'urgent':s.month>=11?'warning':'optional','시즌 말 계약 만료',`${contracts.map(f=>f.name).slice(0,3).join(' · ')}${contracts.length>3?' 외 '+(contracts.length-3)+'명':''} · 총 ${contracts.length}명`,'roster','재계약','#member-renewal',contracts[0].id);
  const bids=(s.incoming?.offers??[]).filter(o=>o.status==='open'&&o.remaining>0);
  if(bids.length){
    const soon=Math.min(...bids.map(o=>o.remaining));
    add(soon<=(s.month_weeks??1)?'warning':'optional','받은 이적 제안',`${bids.length}건 · 가장 빠른 만료까지 ${soon}주`,'incoming','제안 보기');
  }
  const live=s.transfer_center?.live??[];
  if(live.length)add('warning','진행 중 이적 협상',`${live.length}건 · 현재 주차 내 확정 필요`,'scout','협상 보기');
  if(unread>0)add('optional','신규 희귀 낭인',`${unread}명 · 시장 확인`,'free','시장 보기');
  const injured=roster.filter(f=>f.injured);
  if(injured.length)add('warning','부상 문파원',`${injured.length}명 · 출전 가능 상태 확인`,'roster','명부');
  const previous=new Map((s.week_report?.members??[]).map(f=>[f.id,f]));
  for(const f of roster){
    const reasons=[];
    if(f.injured)reasons.push({tone:'urgent',text:`부상 ${f.injured}주 남음`,focus:null});
    if(f.skill_points>0)reasons.push({tone:'optional',text:`미사용 무공 포인트 ${f.skill_points}점`,focus:'#member-martial-arts'});
    if(f.contract_end<=s.season)reasons.push({tone:s.month===12?'urgent':s.month>=11?'warning':'optional',text:'시즌 말 계약 만료',focus:'#member-renewal'});
    const free=Number(f.slots)-(f.equipped?.length??0);
    if(Number.isFinite(free)&&free>0&&Array.isArray(f.skills)&&f.skills.length>(f.equipped?.length??0))
      reasons.push({tone:'warning',text:`무공 미장착 슬롯 ${free}개`,focus:'#member-martial-arts'});
    const change=previous.get(f.id)?.ca_change;
    if(Number.isFinite(change)&&change<0)reasons.push({tone:'optional',text:`최근 결산 CA ${change}`,focus:null});
    if(reasons.length)risk.push({id:f.id,name:f.name,role:f.role,reasons});
  }
  const rank={urgent:0,warning:1,optional:2};
  rows.sort((a,b)=>rank[a.tone]-rank[b.tone]);
  risk.forEach(f=>f.reasons.sort((a,b)=>rank[a.tone]-rank[b.tone]));
  risk.sort((a,b)=>rank[a.reasons[0].tone]-rank[b.reasons[0].tone]||a.id-b.id);
  return {rows,risk};
}
const OFFICE_ACTION_LABELS={urgent:'우선',warning:'주의',optional:'선택'};
function officeActionBoard(items,planning){
  const render=row=>`<li class="office-action-row office-action-${row.tone}"><span class="office-action-copy"><small class="office-action-tone">${OFFICE_ACTION_LABELS[row.tone]}</small><strong>${escapeText(row.title)}</strong><small>${escapeText(row.detail)}</small></span>
    <button type="button" data-office-action="${row.tab}" ${row.focus?`data-office-focus="${row.focus}"`:''} ${row.member!=null?`data-office-member="${row.member}"`:''} ${planning?'':'disabled'}>${row.label}</button></li>`;
  const urgent=items.rows.filter(r=>r.tone==='urgent').length;
  return `<section id="office-action-board" class="office-card office-major-card office-action-board" tabindex="-1"><div class="office-board-head"><h3>이번 달 처리할 일 <span>${items.rows.length}건</span></h3>${urgent?`<small class="office-action-urgent">우선 확인 ${urgent}건</small>`:''}</div>
    <p class="muted-copy" data-view-detail>현재 상태에 따라 자동 갱신됩니다. 처리 완료된 항목은 사라집니다.</p>
    ${items.rows.length?`<ul class="office-tasks">${items.rows.map(render).join('')}</ul>`:uiStateMessage('ready','현재 확인할 일이 없습니다.','월간 배치를 확인한 뒤 진행하세요.')}</section>`;
}
function officeRiskBoard(items,planning){
  const render=f=>`<li class="office-action-row office-action-${f.reasons[0].tone}"><span class="office-action-copy"><strong>${escapeText(f.name)} <small>${escapeText(f.role)}</small></strong><small>${f.reasons.map(r=>escapeText(r.text)).join(' · ')}</small></span><button type="button" data-office-action="roster" data-office-member="${f.id}" ${f.reasons[0].focus?`data-office-focus="${f.reasons[0].focus}"`:''} ${planning?'':'disabled'}>${f.reasons[0].focus==='#member-renewal'?'재계약':f.reasons[0].focus==='#member-martial-arts'?'무공 관리':'상세 보기'}</button></li>`;
  return `<section id="office-risk-board" class="office-card office-action-board" tabindex="-1"><div class="office-board-head"><h3>관리 필요 문파원 <span>${items.risk.length}명</span></h3></div>
  ${items.risk.length?`<ul class="office-tasks">${items.risk.slice(0,5).map(render).join('')}</ul>${items.risk.length>5?`<details class="office-more"><summary>나머지 ${items.risk.length-5}명 보기</summary><ul class="office-tasks">${items.risk.slice(5).map(render).join('')}</ul></details>`:''}`:uiStateMessage('ready','관리 필요 문파원이 없습니다.')}</section>`;
}
function officeActionNavigate(button){
  if(busy||state.phase!=='ready')return;
  const tab=button.dataset.officeAction,focus=button.dataset.officeFocus;
  currentTab=tab;
  if(button.dataset.officeMember!=null){
    management();
    runMarket('member',{id:Number(button.dataset.officeMember)},detail=>{
      showMember(detail);if(focus)panel().querySelector(focus)?.scrollIntoView({block:'center'});
    });
    return;
  }
  management();
  if(focus){const target=panel().querySelector(focus);if(target){if(target.tagName==='DETAILS')target.open=true;target.scrollIntoView({block:'center'});}}
}

function showOffice() {
  const report=state.week_report;
  const planning=state.phase==='ready'&&!state.dead;
  const checks=planning?monthlyChecksFor(state,draft):null;
  const priority=officePriority(state.phase,state.dead,checks?.rows??[]);
  const ready=state.roster.filter(f=>!f.injured&&!f.expedition);
  const injured=state.roster.filter(f=>f.injured);
  const recovered=(report?.members||[]).filter(f=>f.injured_before&&!f.injured);
  const expiring=state.roster.filter(f=>f.contract_end===state.season);
  const exposures=exposedZones();
  const guard=ready.filter(f=>draft.assignments[f.id]==='defend').length;
  const holdings=(state.world_map||state.zones).filter(z=>z.owner===state.guild);
  const forecast=monthlyOfficeForecast();
  const names=new Map(state.roster.map(f=>[f.id,f]));
  const standings=state.league?.groups.find(g=>g.tier===state.tier)?.members||[];
  const start=Math.max(0,Math.min(standings.length-4,state.rank-2));
  const rankRows=standings.slice(start,start+4);
  const recent=report?[
    ...defenseReports(report).map(r=>siteName(r.zone,r.zone_name)+' · '+(r.held?'방어 성공':'영지 상실')),
    ...(report.battle?[siteName(report.battle.zone,report.battle.zone_name)+' · '+(report.battle.success?'점령 성공':'점령 실패')]:[]),
    `월간 결산 · <b class="${report.cash_change<0?'office-risk':'office-gain'}">${signedMoney(report.cash_change)}</b>`
  ].slice(0,3):[];
  const growth=(report?.members||[]).filter(f=>f.ca_change>0&&names.has(f.id))
    .sort((a,b)=>b.ca_change-a.ca_change).slice(0,2);
  const selected=state.zones.find(z=>z.id===draft.zone&&z.selectable);
  const protectedZones=holdings.filter(z=>z.protected_until>state.operations.clock)
    .sort((a,b)=>a.protected_until-b.protected_until).slice(0,2);
  const schedule=[
    ...(selected?[`배치 중인 점령 목표 · ${siteName(selected.id,selected.name)}`]:[]),
    ...protectedZones.map(z=>`${siteName(z.id,z.name)} · 보호 ${z.protected_until-state.operations.clock}주 남음`),
    ...(expiring.length?[`시즌 말 · 계약 만료 ${expiring.length}명`]:[])
  ];
  const action=(tab,label)=>`<button type="button" data-office="${tab}">${label}</button>`;
  const unread=marketUI.unreadCount();
  const items=officeActionItems(state,draft,unread);
  const prior=report?.briefing;
  const delta=(n,unit='')=>Number.isFinite(n)&&n!==0?`<small class="${n>0?'office-gain':'office-risk'}">${n>0?'+':''}${number(n)}${unit}</small>`:'';
  const rankDelta=prior&&prior.tier===prior.tier_before?prior.rank_before-prior.rank:null;
  const changes=report?.metric_changes;
  const recentDelta=report?.month?`<div class="office-settled-deltas"><small>최근 확정 월간 결산 · ${report.season}시즌 ${report.month}개월차</small>
    <div><span>자금 ${delta(report.cash_change,'냥')||'변동 없음'}</span><span>영지 ${prior?delta(prior.territories-prior.territories_before,'곳')||'변동 없음':'—'}</span><span>순위 ${rankDelta===null?'부 변경':delta(rankDelta,'계단')||'변동 없음'}</span><span>CA 합계 ${monthlyDeltaMarkup(changes?.ca)}</span><span>명성 ${monthlyDeltaMarkup(changes?.renown)}</span></div>${changes?`<small>명단 변동 · 합류 ${changes.joined}명 · 이탈 ${changes.left}명 (CA 합계에 포함)</small>`:''}</div>`:'';
  panel().innerHTML=`<div class="office-home">
    <section id="office-priority" class="office-banner office-hq" tabindex="-1">
      <div class="hq-title">${guildBadge(state.guild)}<div><h2>${escapeText(state.guild_name)} 본부</h2>
        <p>${state.tier}부 ${state.rank}위 · 보유 영지 ${holdings.length}곳</p></div>
        <span class="hq-clock">${state.season}시즌 ${state.month}개월차</span></div>
      <dl class="hq-metrics"><div><dt>보유 은자</dt><dd>${money(state.cash)}</dd></div>
        <div><dt>이번 달 기본 예상 수지</dt><dd class="${forecast.net<0?'office-risk':'office-gain'}">${signedMoney(forecast.net)}</dd></div>
        <div><dt>진행 상태</dt><dd class="month-check-${priority?.tone??'ready'}">${checks?monthlyCheckStatus(checks.rows).label:state.phase==='report'?'결산 완료':'운영 현황'}</dd></div></dl>
      ${recentDelta}
      ${checks?`<div class="hq-lineup"><span>수비대 <b>${checks.defenders.length}/8</b></span>
        <span>목표 <b>${selected&&!state.tournament?.window?siteName(selected.id,selected.name):'미지정'}</b></span>
        <span>공격대 <b>${checks.attack.length}/8</b></span></div>`:''}
      ${priority?`<div class="hq-next"><div><small>지금 해야 할 일</small><strong>${priority.title}</strong><p>${priority.detail}</p></div>
        <button type="button" class="primary" data-office="${priority.tab}">${priority.action}</button></div>`:''}
    </section>
    ${marketNewsMarkup((state.market_news??[]).slice(0,1),'운영실')}
    ${sectionLinks('운영실 섹션',[['office-priority','문파 본부'],['office-action-board','할 일'],['office-risk-board','문파원 관리'],['office-finance-section','재정'],['office-season','시즌 현황']])}
    <div class="office-summary-grid">
      ${officeActionBoard(items,planning)}
      ${officeRiskBoard(items,planning)}
      <section class="office-card"><h3>문파 변화</h3>
        <dl class="office-lines"><dt>출전 가능</dt><dd>${ready.length}명</dd><dt>부상</dt><dd class="${injured.length?'office-risk':''}">${injured.length}명</dd>
          ${recovered.length?`<dt>최근 결산에서 복귀</dt><dd>${recovered.length}명</dd>`:''}</dl></section>
      <section id="office-finance-section" class="office-card office-major-card" tabindex="-1"><h3>이번 달 재정</h3>
        <dl class="office-lines"><dt>기본 예상 수입</dt><dd>${money(forecast.income)}</dd><dt>고정 지출</dt><dd>${money(forecast.expense)}</dd>
          <dt class="office-total">기본 예상 잔액</dt><dd class="office-total ${forecast.cash<0?'office-risk':'office-gain'}">${money(forecast.cash)}</dd></dl>
        <details class="office-more" id="office-finance"><summary>계산 근거·자금 운용 보기</summary>${treasuryForecast()}${treasuryPolicyControl()}</details></section>
      <section class="office-card"><h3>최근 기록</h3>
        ${recent.length?`<ul class="office-log">${recent.map(item=>`<li>${item}</li>`).join('')}</ul>`:uiStateMessage('empty','아직 월간 기록이 없습니다.','첫 달을 진행하면 기록이 표시됩니다.')}
        <div class="office-links">${action('ledger','기록 더 보기')}</div></section>
    </div>
    <details class="operation-disclosure office-season-disclosure" data-mode-disclosure id="office-season" tabindex="-1" ${operationViewMode()==='detail'?'open':''}><summary>이번 시즌 현황 · 리그·일정·영지</summary>
    <div class="office-summary-grid">
      <section class="office-card"><h3>${state.tier}부 리그</h3>
        <ol class="office-ranking">${rankRows.map(row=>`<li class="${row.player?'office-our-rank':''}"><span>${row.rank}위</span>
          <strong>${escapeText(row.name)}</strong><b>${number(row.score)}점</b></li>`).join('')}</ol>
        <div class="office-links">${action('league','전체 순위')}</div></section>
      <section class="office-card"><h3>다가오는 일정</h3>
        ${schedule.length?`<ul class="office-log">${schedule.map(item=>`<li>${item}</li>`).join('')}</ul>`:uiStateMessage('empty','예정 일정이 없습니다.')}
        ${state.season_trend?`<details class="office-more"><summary>이번 시즌 유행 병법</summary>
          <p><strong>${escapeText(state.season_trend.name)}</strong> · ${escapeText(state.season_trend.description)}</p></details>`:''}</section>
      <section class="office-card"><h3>관심 문파원</h3>
        <ul class="office-members">${[...growth.map(row=>[names.get(row.id),`전력 +${number(row.ca_change)}`,'office-gain']),
          ...injured.slice(0,2).map(f=>[f,`부상 ${f.injured}주 남음`,'office-risk'])]
          .map(([f,detail,tone])=>`<li><button type="button" class="member-link" data-member="${f.id}">${escapeText(f.name)}</button>
          <small>${escapeText(f.role)}</small><b class="${tone}">${detail}</b></li>`).join('')}</ul>
        ${!growth.length&&!injured.length?uiStateMessage('empty','최근 전력 상승이나 부상 기록이 없습니다.'):''}
        <div class="office-links">${action('roster','문파원 보기')}</div></section>
      <section class="office-card"><h3>보유 영지</h3>
        ${holdings.length?`<dl class="office-lines">${holdings.map(z=>`<dt>${guildBadge(z.owner)} ${siteName(z.id,z.name)}</dt>
          <dd>${Number.isFinite(z.weekly_net)?signedMoney(z.weekly_net)+'/주':'—'}</dd>`).join('')}</dl>`:uiStateMessage('empty','보유 영지가 없습니다.','패권지도에서 점령할 수 있는 영지를 확인하세요.')}
        <div class="office-links">${action('league','패권지도 보기')}</div></section>
    </div></details></div>`;
  panel().querySelectorAll('[data-office-action]').forEach(button=>button.onclick=()=>officeActionNavigate(button));
  panel().querySelectorAll('[data-office]').forEach(button=>button.onclick=()=>{
    if(busy)return;
    currentTab=button.dataset.office;
    management();
    if(currentTab==='league'&&button.textContent==='전체 순위')
      panel().querySelector('#league-standings')?.scrollIntoView();
  });
  panel().querySelectorAll('[data-defense],[data-expedition]').forEach(button=>button.onclick=()=>{
    if(busy||!planning)return;
    if(!button.hasAttribute('data-defense'))draft.jobTab='long-board';
    currentTab='week';
    management();
    if(button.hasAttribute('data-defense')) panel().querySelector('#defense-recommend')?.focus();
    else [...panel().querySelectorAll('[data-expedition-decision]')]
      .find(select=>select.dataset.expeditionDecision===button.dataset.expedition)?.focus();
  });
}

function monthlyBattleChecks(roster, assignments, zone, zones, owned) {
  const members=role=>roster.filter(f=>assignments[f.id]===role);
  const attack=members('attack'), defense=members('defend'), training=members('training'), rest=members('rest');
  const rows=[];
  const add=(level,text,focus)=>rows.push({level,text,focus});
  if([...attack,...defense,...training].some(f=>f.injured||f.expedition)||rest.some(f=>f.expedition))
    add('required','부상자나 원정 중인 문파원의 배치를 확인하세요.','#monthly-roster');
  if(defense.length>8 || (defense.length&&!owned))
    add('required','수비대는 보유 거점이 있을 때 8명까지 지정할 수 있습니다.','#defense-status');
  else if(defense.length>0&&defense.length<8)
    add('confirm','수비대가 8명 미만입니다. 그대로 진행하면 기본 수비대가 방어합니다.','#defense-status');
  else if(owned&&!defense.length)
    add('optional','수비대 미지정 · 공격을 받으면 기본 수비대로 방어합니다.','#defense-status');

  if(attack.length>8)
    add('required','공격대를 8명으로 조정하세요.','#lineup');
  else if(attack.length===8&&!zones.some(z=>z.id===zone))
    add('required','지금 공격할 수 있는 거점을 선택하세요.','#target-zone');
  else if(attack.length>0&&attack.length<8)
    add('confirm','공격대가 8명 미만입니다. 그대로 진행하면 이번 달 점령전을 쉽니다.','#lineup');
  else if(!attack.length&&zone!=null)
    add('optional','목표만 선택됨 · 공격대 8명을 편성하면 점령전에 출전합니다.','#lineup');

  const assigned=new Set([...training,...rest,...(attack.length===8?attack:[]),
    ...(defense.length===8?defense:[]),...roster.filter(f=>f.expedition)].map(f=>f.id));
  if(assigned.size>20)
    add('required','직접 배치와 진행 중인 원정을 합쳐 20명 이하로 조정하세요.','#monthly-roster');
  return {rows,attack:attack.map(f=>f.id),defenders:defense.map(f=>f.id)};
}

function monthlyCheckStatus(rows) {
  const required=rows.filter(row=>row.level==='required');
  const confirm=rows.filter(row=>row.level==='confirm');
  const optional=rows.filter(row=>row.level==='optional');
  const label=required.length?'수정 필요':confirm.length?'확인 후 진행 가능':'진행 가능';
  return {required,confirm,optional,label,tone:required.length?'required':confirm.length?'confirm':'ready'};
}

function monthlyChecksFor(state, draft) {
  const cup=state.tournament?.window;
  const assignments=cup?Object.fromEntries(Object.entries(draft.assignments).filter(([,role])=>role!=='attack')):draft.assignments;
  return monthlyBattleChecks(state.roster,assignments,cup?null:draft.zone,
    state.zones.filter(z=>z.selectable),
    state.zones.filter(z=>z.owner===state.guild&&z.tier===state.tier).length);
}

function officePriority(phase, dead, rows) {
  if(phase==='report')return {tone:'ready',title:'월간 결산이 완료됐습니다.',detail:'전투 결과와 장부를 확인하세요.',tab:'ledger',action:'결산 보기'};
  if(dead||phase!=='ready')return null;
  const status=monthlyCheckStatus(rows);
  const next=status.required[0]??status.confirm[0];
  return {tone:status.tone,title:next?status.label:'이번 달 배치를 확인하세요.',
    detail:next?.text??'현재 배치로 진행할 수 있습니다.',tab:'week',action:'배치 확인'};
}

function showWeek() {
  const owned=state.zones.filter(z=>z.owner===state.guild&&z.tier===state.tier);
  const cupWindow=state.tournament?.window;
  const zones=cupWindow?[]:state.zones.filter(z=>z.selectable);
  if(cupWindow){draft.zone=null;for(const id of Object.keys(draft.assignments))if(draft.assignments[id]==='attack')draft.assignments[id]='auto';}
  const longOffers=state.long_mission_board||[];
  const longActive=state.long_missions||[];
  const eliteOffers=state.elite_board||[];
  draft.eliteChoice ??='';
  draft.eliteDecision ??='study';
  draft.eliteLead ??='';
  draft.longChoices ??={1:'',2:''};
  draft.longApproaches ??={1:'balanced',2:'balanced'};
  draft.longActions ??={};
  const longFor=slot=>longOffers.find(x=>x.id===draft.longChoices[slot]);
  panel().innerHTML=`<section id="month-checklist" class="wood month-checklist" aria-labelledby="month-checklist-title">
    <h2 id="month-checklist-title" tabindex="-1">월간 진행 확인</h2>
    <div id="month-check-summary" class="month-check-summary" role="status"></div>
    <div id="month-checklist-items"></div></section>
    <div class="management-grid"><section class="wood"><h2 id="monthly-roster" tabindex="-1">이번 달 배치</h2>
    ${state.month===12?'<p><strong>시즌 무투대회</strong> · 49주 8강 / 50주 4강 / 51주 결승. 대회 기간 신규 점령전은 중지되며 출전 가능한 상위 전력 8명을 기본 편성합니다.</p>':''}
    <p class="muted-copy">이번 달 남은 ${state.month_weeks}주를 진행합니다. 전투·휴식에 배정하지 않은 가용 인원은 자동 수련합니다. 기본 운영수입은 파견 없이 지급됩니다.</p>
    ${memberSortControl('roster',rosterSorts)}${rosterTable(true)}</section>
    <aside class="wood side-board"><h2>월간 계획</h2><div id="staffing"></div>
    <h3>수비대 · 보유 거점 전체</h3>
    <div id="defense-status" tabindex="-1"></div><button id="defense-recommend" type="button" ${owned.length?'':'disabled'}>수비대 추천 · 8명</button>
    <label class="field">점령 목표<select id="target-zone" ${cupWindow?'disabled':''}><option value="">구역 선택</option>
    ${zones.map(z=>`<option value="${z.id}" ${draft.zone===z.id?'selected':''}>${siteTargetLabel(z)}</option>`).join('')}</select></label>
    <div id="lineup" tabindex="-1"></div><div class="controls"><button id="recommend" type="button" ${cupWindow?'disabled':''}>공격대 추천 · 8명</button></div>
    <section class="budget-preview" id="week-budget" aria-live="polite"></section>
    <hr><h3>보유 구역</h3>${state.zones.filter(z=>z.owner===state.guild).map(z=>`<p>${siteName(z.id,z.name)} · 주 ${money(z.value)} 기준</p>`).join('')||'<p>보유 구역 없음</p>'}
    </aside></div>
    ${zoneMap()}
    <section class="wood" style="display:none" aria-hidden="true"><h3>과거 원정·정예 임무</h3><nav class="inline-controls" aria-label="임무 유형">
      <button type="button" data-job="long-board">장기 원정</button>
      <button type="button" data-job="elite-board">정예 임무</button></nav>
      <div id="long-board" hidden></div><div id="elite-board" hidden></div>
    </section>`;
  const longBoard=panel().querySelector('#long-board');
  const longHeading=document.createElement('h3');
  longHeading.textContent='장기 임무 · 2~4주 원정';
  longBoard.append(longHeading);
  const longInfo=document.createElement('p');
  longInfo.className='muted-copy';
  longInfo.textContent='원정 인원은 귀환할 때까지 훈련·점령전·다른 임무·이적이 불가능해. 문파원 급여는 계속 지급하고 최종 보상은 완수 주에 정산해.';
  longBoard.append(longInfo);
  const longChoiceArea=document.createElement('div');
  longChoiceArea.className='mission-choice-area';
  const longSelectors={};
  for(const slot of [1,2]) {
    const block=document.createElement('div');
    block.className='mission-choice';
    const label=document.createElement('label');
    label.textContent='새 원정 '+slot+' · 파견 인원 2~5명';
    const select=document.createElement('select');
    select.add(new Option('원정 선택 안 함',''));
    for(const offer of longOffers) select.add(new Option(offer.title+' / '+offer.duration+'주',offer.id));
    select.value=draft.longChoices[slot]||'';
    select.disabled=longActive.length>=2;
    longSelectors[slot]=select;
    select.addEventListener('change',()=>{
      const other=slot===1?2:1;
      if(select.value && longSelectors[other].value===select.value){
        longSelectors[other].value='';
        draft.longChoices[other]='';
      }
      draft.longChoices[slot]=select.value;
      update();
    });
    const tactic=document.createElement('select');
    for(const [value,text] of [['cautious','신중하게'],['balanced','정석대로'],['bold','과감하게']])
      tactic.add(new Option(text,value));
    tactic.value=draft.longApproaches[slot];
    tactic.disabled=longActive.length>=2;
    tactic.setAttribute('aria-label','새 원정 '+slot+' 접근 방식');
    tactic.addEventListener('change',()=>draft.longApproaches[slot]=tactic.value);
    label.append(select);
    block.append(label,tactic,autoButton("expedition"+slot,()=>longFor(slot)));
    longChoiceArea.append(block);
  }
  longBoard.append(longChoiceArea);
  if(longActive.length){
    const heading=document.createElement('h4');heading.textContent='진행 중인 원정';longBoard.append(heading);
    for(const task of longActive){
      const card=document.createElement('article');card.className='mission-offer active-expedition';
      const title=document.createElement('strong');title.textContent=task.title+' · '+task.progress+'/'+task.duration+'주 완료';
      const description=document.createElement('p');description.textContent=task.event.description;
      const crew=document.createElement('small');
      crew.textContent='파견: '+task.members.map(fid=>state.roster.find(f=>f.id===fid)?.name||'#'+fid).join(' · ');
      const expense=document.createElement('small');
      expense.textContent='누적 지출 '+money(task.spent)+' · 이번 주 유지비 '+money(task.weekly_cost);
      const decision=document.createElement('select');
      decision.setAttribute('aria-label',task.title+' 중간 선택');
      for(const [value,text] of Object.entries(task.event.choices))
        decision.add(new Option(text,value));
      decision.dataset.expeditionDecision=task.id;
      decision.value=draft.longActions[task.id]||'safe';
      decision.addEventListener('change',()=>{draft.longActions[task.id]=decision.value;});
      card.append(title,description,crew,expense,decision);
      longBoard.append(card);
    }
  }
  const longGrid=document.createElement('div');longGrid.className='mission-board-grid';
  const roleLabels=['수호형','무인형','사수형','주술형','치유형','암살형'];
  for(const offer of longOffers){
    const card=document.createElement('article');card.className='mission-offer';
    const name=document.createElement('strong');name.textContent=offer.title;
    const story=document.createElement('p');story.textContent=offer.story;
    const span=document.createElement('small');
    span.textContent=offer.category+' · '+offer.duration+'주 · 참가 '+offer.min_members+'~'+offer.max_members+'명';
    const specialist=document.createElement('small');
    specialist.textContent='유리한 역할: '+offer.recommended_roles.map(i=>roleLabels[i]).join(', ');
    const cost=document.createElement('small');
    cost.textContent='완료 기준 보상 '+money(offer.reward)+' · 예상 비용 '+money(offer.total_estimated_cost);
    card.append(name,story,span,specialist,cost);
    longGrid.append(card);
  }
  if(longOffers.length)longBoard.append(longGrid);
  else{
    const endNote=document.createElement('p');
    endNote.textContent='시즌 종료까지 원정을 끝낼 수 없어 이번 주 새 장기 임무는 모집하지 않아.';
    longBoard.append(endNote);
  }
  // An independent weekly elite slot with a story choice and permanent rewards.
  const eliteBoard=panel().querySelector('#elite-board');
  const eliteHeading=document.createElement('h3');
  eliteHeading.textContent='정예 임무 · 기연 탐색';
  eliteBoard.append(eliteHeading);
  const eliteInfo=document.createElement('p');
  eliteInfo.className='muted-copy';
  eliteInfo.textContent='3~5명과 핵심 인물을 선택해. 월간 배치를 확정한 뒤 현장 조사 → 대응 선택 → 전술 전투 → 기연 보상까지 직접 진행해.';
  eliteBoard.append(eliteInfo);
  const eliteChoice=document.createElement('label');
  eliteChoice.className='field';
  eliteChoice.textContent='정예 임무 의뢰';
  const eliteSelect=document.createElement('select');
  eliteSelect.add(new Option('정예 임무 선택 안 함',''));
  for(const offer of eliteOffers)eliteSelect.add(new Option(offer.title+' · '+offer.difficulty_label,offer.id));
  eliteSelect.value=draft.eliteChoice;
  eliteSelect.addEventListener('change',()=>{draft.eliteChoice=eliteSelect.value;update();});
  eliteChoice.append(eliteSelect);
  eliteBoard.append(eliteChoice);
  const leadLabel=document.createElement('label');
  leadLabel.className='field';
  leadLabel.textContent='이야기의 핵심 인물';
  const leadSelect=document.createElement('select');
  leadSelect.setAttribute('aria-label','정예 임무 핵심 인물');
  leadSelect.addEventListener('change',()=>{draft.eliteLead=leadSelect.value;});
  leadLabel.append(leadSelect);
  eliteBoard.append(leadLabel);
  eliteBoard.append(autoButton('elite',()=>eliteOffers.find(offer=>offer.id===draft.eliteChoice)));
  const eliteGrid=document.createElement('div');
  eliteGrid.className='mission-board-grid';
  for(const offer of eliteOffers){
    const card=document.createElement('article');
    card.className='mission-offer'+(offer.saga?' active-expedition':'');
    const title=document.createElement('strong');
    title.textContent=(offer.saga?'[연속 기연] ':'')+offer.title;
    const story=document.createElement('p');story.textContent=offer.story;
    if(offer.saga){
      const leader=document.createElement('small');
      const hero=state.roster.find(f=>f.id===offer.saga_leader);
      leader.textContent='핵심 인물 '+(hero?.name||'#'+offer.saga_leader)+
        ' · 제'+offer.saga_chapter+'장 / 3장 · 마감 '+offer.saga_deadline+'주차 시계';
      card.append(leader);
    }
    const detail=document.createElement('small');
    detail.textContent=offer.category+' · '+offer.difficulty_label+' · 3~5명 · 추천: '+offer.recommended_roles.join(', ');
    const budget=document.createElement('small');
    budget.textContent='기본 보상 '+money(offer.reward)+' · 준비비 '+money(offer.cost)+' · 기연 보상 가능';
    card.append(title,story,detail,budget);eliteGrid.append(card);
  }
  eliteBoard.append(eliteGrid);
  function autoButton(key,getOffer) {
    const button=document.createElement('button');
    button.type='button';button.textContent='자동 배치';
    button.onclick=()=>{
      const offer=getOffer();
      if(!offer){notice('의뢰를 먼저 선택하세요.');return;}
      const team=teamForOffer(state.roster,draft.assignments,key,offer);
      if(!team){notice('다른 임무에 배치되지 않은 가용 인원과 필수 인물을 확인하세요.');return;}
      for(const f of team) draft.assignments[f.id]=key;
      for(const select of panel().querySelectorAll('.assignment'))
        select.value=draft.assignments[select.dataset.id]||'auto';
      notice(team.map(f=>f.name).join(', ')+' 배치 완료');update();
    };
    return button;
  }

  const jobTabs=[...panel().querySelectorAll('[data-job]')];
  const jobTab=()=>jobTabs.forEach(button=>{
    const active=button.dataset.job===(draft.jobTab||'long-board');
    button.setAttribute('aria-pressed',active);
    panel().querySelector('#'+button.dataset.job).hidden=!active;
  });
  jobTabs.forEach(button=>button.onclick=()=>{draft.jobTab=button.dataset.job;jobTab();});
  jobTab();
  const tiles=[...panel().querySelectorAll('[data-zone-tile]')];
  const reveal=z=>{
    const owned=z.owner===state.guild;
    const holdings=state.zones.filter(zone=>zone.owner===state.guild);
    const replace=holdings.length>=state.zone_cap;
    panel().querySelector('#zone-detail').innerHTML=`<strong>${siteTargetLabel(z)}</strong>
      <p>${escapeText(z.site_grade)} · 7일 기준 수입 ${money(z.gross)} − 직접 유지비 ${money(z.upkeep)} = ${money(z.gross-z.upkeep)}
      <small> · 추가 관리비 제외</small></p>
      <p>단체전 지형 · <strong>${escapeText(z.terrain.name)}</strong> ·
      ${z.field_layout?`폭 ${z.field_layout.width} · 전열 ${z.field_layout.front}칸 · 후열 ${z.field_layout.back}칸 · ${escapeText(z.field_layout.route)}`:''}</p>
      <p>상대 전술: <strong>${escapeText(z.tactic.name)}</strong> · ${escapeText(z.tactic.description)}</p>
      <p>예상 수비 편성: ${(z.group_defenders??z.enemy_lineup).map(f=>`${escapeText(f.name)}(${escapeText(f.role)}·${escapeText(f.row)}${f.ca===null?'':`·CA ${f.ca}`}${f.notable?`·${f.notable.rarity==='legend'?'전설':'네임드'} ${escapeText(f.notable.skill)}`:''})`).join(' / ')}</p>
      <p>${owned?'편성한 수비대가 이 거점을 방어합니다.':z.selectable?
        '클릭하면 공격 목표로 선택 · 점령 시 리그 +4점과 구역 수입'+(replace?' · 보유 한도에서 승리하면 기존 거점을 교체하거나 새 거점을 포기할 수 있습니다.':''):
        '보호 중 · 현재 공격 불가'}</p>`;
  };
  for(const tile of tiles){
    const z=state.zones.find(zone=>zone.id===Number(tile.dataset.zoneTile));
    tile.onmouseenter=tile.onfocus=()=>reveal(z);
    tile.onclick=()=>{
      reveal(z);
      if(!z.selectable)return;
      panel().querySelector('#target-zone').value=z.id;
      draft.zone=z.id;
      update();
      panel().querySelector('#target-zone')?.scrollIntoView({block:'center'});
    };
  }
  const selectedZone=state.zones.find(z=>z.id===draft.zone);
  if(selectedZone)reveal(selectedZone);
  const attackers=()=>state.roster.filter(f=>draft.assignments[f.id]==='attack');
  const lineup=()=>{
    panel().querySelector('#lineup').innerHTML=attackers().length
      ? '<p>단체전 화면에서 진형, 대장·부대장, 문파 무공을 정합니다.</p>' : '';
  };
  const checks=()=>monthlyChecksFor(state,draft);
  const checklist=panel().querySelector('#month-checklist');
  const labels={required:'수정 필요',confirm:'진행 시 확인',optional:'선택'};
  checklist.onclick=event=>{
    const button=event.target.closest('[data-month-check]');
    if(!button)return;
    const target=panel().querySelector(button.dataset.monthCheck);
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
  };
  const update=()=>{
    const {rows}=checks();
    const status=monthlyCheckStatus(rows);
    refreshOfficeNoticeButton();
    const summary=checklist.querySelector('#month-check-summary');
    summary.innerHTML=`<strong class="month-check-${status.tone}">${status.label}</strong>
      <span>수정 필요 ${status.required.length}건 · 진행 시 확인 ${status.confirm.length}건 · 선택 ${status.optional.length}건</span>`;
    const mobile=screen.querySelector('#mobile-month-primary');
    const label=status.required.length?'수정 항목 보기':'월간 진행';
    if(mobile)mobile.textContent=label;
    screen.querySelector('#top-week').textContent=label;
    const context=screen.querySelector('#mobile-month-context');
    if(context)context.textContent=status.label;
    checklist.querySelector('#month-checklist-items').innerHTML=rows.length?`<ul>${rows.map(row=>
      `<li><strong class="month-check-${row.level}">${labels[row.level]}</strong> ${row.text}
        <button type="button" data-month-check="${row.focus}" aria-label="${labels[row.level]} · ${row.text}">배치 보기</button></li>`).join('')}</ul>`:
      '';
    const counts=Object.values(draft.assignments);
    panel().querySelector('#staffing').textContent='점령전 '+attackers().length+'/8 · 수비대 '+counts.filter(x=>x==='defend').length+'/8 · 직접 훈련 '+counts.filter(x=>x==='training').length+'명';
    for(const tile of tiles){
      const id=Number(tile.dataset.zoneTile);
      tile.setAttribute('aria-pressed',id===draft.zone);
    }
    // A saga is always led by its original discoverer. Ordinary elite jobs let
    // the player nominate any member of the selected team.
    const selected=state.roster.filter(f=>draft.assignments[f.id]==='elite');
    const chosenOffer=eliteOffers.find(x=>x.id===draft.eliteChoice);
    const required=chosenOffer?.saga?String(chosenOffer.saga_leader):'';
    const previous=required||draft.eliteLead;
    leadSelect.replaceChildren(new Option('첫 번째 참가자 자동 선택',''));
    for(const f of selected)leadSelect.add(new Option(f.name, String(f.id)));
    leadSelect.value=required||selected.some(f=>String(f.id)===previous)?previous:'';
    // Explicitly keep the default for an empty or mismatched selection.
    if(!selected.some(f=>String(f.id)===leadSelect.value))leadSelect.value='';
    leadSelect.disabled=!!chosenOffer?.saga;
    if(required)leadSelect.value=required;
    draft.eliteLead=leadSelect.value;
    lineup();
    const defense=state.roster.filter(f=>draft.assignments[f.id]==='defend');
    panel().querySelector('#defense-status').textContent=defense.length
      ? `수비대 ${defense.length}/8명 · 보유 ${owned.length}곳 담당${defense.some(f=>f.role_id===4)?'':' · 치유형 미배치'}`
      : '수비대를 편성하지 않아도 기본 수비대로 직접 방어할 수 있어요.';
    const expeditionCosts=[1,2].reduce((sum,slot)=>{
      const offer=longFor(slot), count=counts.filter(x=>x==='expedition'+slot).length;
      return sum+(offer&&count>=offer.min_members&&count<=offer.max_members?offer.initial_cost:0);
    },0)+longActive.filter(task=>draft.longActions[task.id]!=='withdraw').reduce((sum,task)=>sum+task.weekly_cost,0);
    const preparation=expeditionCosts+(chosenOffer&&selected.length>=3&&selected.length<=5?chosenOffer.cost+(selected.length-3)*2:0);
    const residual=state.cash-state.operations.fixed-preparation;
    const forecast=state.treasury.forecast;
    const directTraining=counts.filter(x=>x==='training').length;
    const directTrainingNominal=directTraining*state.treasury.training_cost;
    const baselineCash=state.cash+forecast.balance*(state.month_weeks??1)-preparation;
    panel().querySelector('#week-budget').innerHTML=`<h3>배치 예산</h3>
      ${treasuryPolicyControl()}
      <p>첫 주 급여·유지비 ${money(state.operations.fixed)}</p>
      <p>직접 지정 집중 훈련 ${directTraining}명 · 명목 비용 ${money(directTrainingNominal)} (1인 ${money(state.treasury.training_cost)})</p>
      <p>보상 제외 잔액 <strong>${money(residual)}</strong></p>
      <p>구역 유지 가정 · 기본 현금 전망 <strong>${money(baselineCash)}</strong></p>
      <small>구역·장원·후원금·기본 운영수입·무거점 지원 및 기본 주둔비 반영. 점령·방어 결과, 부채 상환, 실제 훈련비 및 추가 육성 투자는 제외한 참고치입니다. 직접 지정 금액 외에 자동 충원·2군·대기 훈련비가 추가될 수 있습니다.</small>`;
  };
  panel().onchange=e=>{
    if(e.target.matches('.assignment')) {draft.assignments[e.target.dataset.id]=e.target.value;update();}
    if(!e.target.matches('.assignment')&&e.target.closest('#long-board,#elite-board')) update();
    if(e.target.id==='target-zone'){
      draft.zone=e.target.value?Number(e.target.value):null;
      const target=zones.find(z=>z.id===draft.zone);
      if(target)reveal(target);
      update();
    }
  };
  const recommendBattleTeam=(role,zone,saved)=>{
    if(busy) return;
    const candidates=state.roster.filter(f=>!f.injured&&!f.expedition&&
      [undefined,'auto',role].includes(draft.assignments[f.id]));
    const selected=candidates.filter(f=>draft.assignments[f.id]===role);
    const savedTeam=saved?.season===state.season&&saved.week===state.week&&saved.zone_id===zone?
      saved.data.formation.map(slot=>candidates.find(f=>f.id===slot.id)).filter(Boolean):[];
    const fillingVacancies=selected.length>0 || savedTeam.length>0;
    const reserve=f=>Number(fillingVacancies&&f.squad==='second');
    const remaining=candidates.sort((a,b)=>reserve(b)-reserve(a)||
      Number(b.recommended)-Number(a.recommended)||b.ca-a.ca||a.id-b.id);
    const team=[...new Set([...selected,...savedTeam,...remaining])].slice(0,8);
    if(team.length<8) {
      notice(`출전 가능한 문파원이 ${team.length}명입니다. 8명을 채우거나 이번 전투 배치를 취소하세요.`);return;
    }
    for(const [id,value] of Object.entries(draft.assignments)) if(value===role) delete draft.assignments[id];
    for(const f of team) draft.assignments[f.id]=role;
    for(const select of panel().querySelectorAll('.assignment')) select.value=draft.assignments[select.dataset.id]||'auto';
    update();
  };
  panel().querySelector('#recommend').onclick=()=>recommendBattleTeam('attack',draft.zone,state.saved_attack);
  panel().querySelector('#defense-recommend').onclick=()=>recommendBattleTeam('defend',state.saved_defense?.zone_id,state.saved_defense);
  screen.querySelector('#top-week').onclick=()=>{
    if(busy||state.phase!=='ready')return;
    const {rows,attack,defenders}=checks();
    if(rows.some(row=>row.level==='required')){
      checklist.querySelector('h2').focus({preventScroll:true});
      checklist.scrollIntoView({block:'start'});
      return;
    }
    const ids=key=>state.roster.filter(f=>draft.assignments[f.id]===key).map(f=>f.id);
    const defense=defenders.length===8?{members:defenders}:null;
    const eliteMembers=ids('elite');
    const eliteOffer=eliteOffers.find(x=>x.id===draft.eliteChoice);
    if(eliteMembers.length&&(eliteMembers.length<3||eliteMembers.length>5||!eliteOffer)){
      notice('정예 임무 의뢰를 선택하고 문파원 3~5명을 배치하세요.');return;
    }
    if(eliteOffer?.saga&&!eliteMembers.includes(eliteOffer.saga_leader)){
      notice('연속 기연에는 단서를 발견한 핵심 문파원을 반드시 배치하세요.');return;
    }
    const lead=eliteOffer?.saga?eliteOffer.saga_leader:
      (eliteMembers.includes(Number(draft.eliteLead))?Number(draft.eliteLead):eliteMembers[0]);
    const elite_order=eliteMembers.length?{id:eliteOffer.id,members:eliteMembers,lead,choice:'study'}:null;
    const long_orders=[];
    for(const slot of [1,2]){
      const members=ids('expedition'+slot);
      if(!members.length)continue;
      const offer=longFor(slot);
      if(!offer){notice('장기 임무 '+slot+'의 의뢰를 선택하세요.');return;}
      if(members.length<offer.min_members||members.length>offer.max_members){
        notice('원정 「'+offer.title+'」은 '+offer.min_members+'~'+offer.max_members+'명이 필요해.');return;
      }
      long_orders.push({id:offer.id,members,approach:draft.longApproaches[slot]||'balanced'});
    }
    const long_actions=longActive.map(task=>({id:task.id,choice:draft.longActions[task.id]||'safe'}));
    if(long_orders.length+longActive.length>2){
      notice('진행 중인 원정을 포함해 장기 원정은 최대 두 건이야.');return;
    }
    const confirmations=rows.filter(row=>row.level==='confirm').map(row=>row.text);
    const outstanding=officeActionItems(state,draft,0).rows.filter(row=>row.tone!=='optional').map(row=>row.title+' · '+row.detail);
    const warnings=[...new Set([...confirmations,...outstanding])];
    if(prebattleUI.hasUnsaved())warnings.unshift('저장하지 않은 전술 편성이 있습니다. 저장된 편성으로 진행합니다.');
    const openOffers=(state.incoming?.offers??[]).filter(offer=>offer.status==='open');
    if(openOffers.length&&!warnings.some(row=>row.startsWith('받은 이적 제안')))warnings.push('받은 이적 제안 '+openOffers.length+'건이 열려 있습니다.');
    const conquest=attack.length===8?{zone:draft.zone,setup:attack.map(id=>({id}))}:null;
    confirmMonthlyProgress(warnings,()=>{
      window.scrollTo(0,0);
      request('month',{season:state.season,week:state.week,assignment:{group_mode:true,training:ids('training'),rest:ids('rest'),
        long_orders,long_actions,elite_order,defense,attack:conquest,unfilled_attack:conquest?0:attack.length}});
    });
  };
  update();
}

function settlementContests(report, battle, defenses) {
  const key=(row)=>`${row.week??report.week}:${row.zone}`;
  const groups=new Map();
  for(const [kind,duels] of [['attack',report.conquest_duels??[]],['defense',report.defense_qualifiers??[]]]){
    for(const duel of duels){
      const id=kind+':'+key(duel);
      if(!groups.has(id))groups.set(id,{kind,zone:duel.zone,week:duel.week??report.week,duels:[]});
      groups.get(id).duels.push(duel);
    }
  }
  const attack=battle&&groups.get('attack:'+key(battle));
  if(attack)attack.battle=battle;
  const final=report.conquest_final&&groups.get('attack:'+key(report.conquest_final));
  if(final)final.final=report.conquest_final;
  for(const row of report.briefing.defenses??[]){
    const group=groups.get('defense:'+key(row));
    if(group)group.result=row;
  }
  for(const row of defenses){
    const group=groups.get('defense:'+key(row));
    if(group)group.replay=row;
  }
  return {
    groups:[...groups.values()].sort((a,b)=>a.week-b.week||a.zone-b.zone),
    singleAttack:attack?null:battle,
    outsideFinal:final?null:report.conquest_final,
    singleDefenses:(report.briefing.defenses??[]).filter(row=>!groups.has('defense:'+key(row))),
    singleReplays:defenses.filter(row=>!groups.has('defense:'+key(row)))
  };
}

function settlementContestCards(contests) {
  if(!contests.length)return '';
  const names=members=>members.map(escapeText).join(' · ');
  return `<div class="settlement-contests"><h3>공격자 예선과 최종전</h3>${contests.map(group=>{
    const contenders=[...new Set(group.duels.flatMap(duel=>duel.sides))];
    const winner=group.duels.at(-1).winner;
    const {battle,result,replay,final}=group;
    const injured=(replay?.participants??battle?.participants??[]).filter(p=>p.side===0&&p.injured>0);
    const outcome=result??replay;
    let summary='';
    if(outcome)summary=`${escapeText(outcome.attacker)} vs 우리 수비대 · <strong>${outcome.held?'방어 성공':'거점 상실'}</strong>`;
    else if(battle)summary=`우리 공격대 · <strong>${battle.success?'최종전 승리':'최종전 패배'}</strong>`;
    else if(final)summary=`${escapeText(final.attacker)} · <strong>${final.success?'점령 성공':'점령 실패'}</strong>`;
    return `<article class="settlement-contest">
      <h4>${siteName(group.zone,outcome?.zone_name??battle?.zone_name)} · ${group.week}주 · ${group.kind==='defense'?'방어전':'점령전'}</h4>
      <p>공격 문파 ${names(contenders)}</p>
      <ol>${group.duels.map(duel=>`<li>${names(duel.sides)} · ${escapeText(duel.winner)} 진출</li>`).join('')}</ol>
      <p>최종 진출 <strong>${escapeText(winner)}</strong> ${group.kind==='defense'?'· 예선 승자 한 문파만 수비대와 교전':''}</p>
      ${summary?`<p>최종전 ${summary}</p>`:'<p>최종전 결과 기록 없음</p>'}
      ${replay||battle?`<p>아군 부상 ${injured.length?names(injured.map(p=>p.name)):'없음'}</p>`:''}
      ${replay?.gross_loss?`<p>남은 3일 구역 수입 감소 ${money(replay.gross_loss)}</p>`:''}
    </article>`;
  }).join('')}</div>`;
}

function settlementAbsence(absence) {
  const attack={
    no_order:'점령전 출전 신청 없음', unfilled:'공격대 8명 미편성으로 점령전 휴식',
    eliminated:'공격자 예선 탈락으로 최종 점령전 미출전', tournament:'무투대회 기간이라 신규 점령전 중지'
  };
  const defense={
    no_attack:'보유 거점이 공격받은 기록 없음', no_sites:'방어할 보유 거점 없음',
    protected:'보유 거점이 보호 기간에 있어 방어전 없음', tournament:'무투대회 기간이라 거점 방어전 중지'
  };
  const reasons=Array.isArray(absence.defense)?absence.defense:[absence.defense];
  return [attack[absence.attack],...reasons.map(reason=>defense[reason])].filter(reason=>typeof reason==='string');
}

function settlementTerritoryFinance(report) {
  const battle=report.battle;
  const events=[
    ...(battle&&!battle.practice?[{...battle,label:battle.abandoned?'승리 후 중립화':battle.success?'점령 성공':'점령 실패'}]:[]),
    ...(battle&&!battle.practice&&battle.released!=null?[{zone:battle.released,label:'교체로 내준 거점'}]:[]),
    ...(report.briefing?.defenses??[]).map(row=>({...row,label:row.held?'방어 성공':'거점 상실'}))
  ];
  const keys=new Map(events.map(event=>[`${event.week??report.week}:${event.zone}`,event]));
  const fields={territory_gross:'gross',territory_direct_maintenance:'maintenance',territory_scale_overhead:'overhead'};
  const rows=new Map();
  for(const entry of report.entries??[]){
    const key=`${entry.week}:${entry.zone}`;
    const field=fields[entry.category];
    if(!Object.hasOwn(fields,entry.category)||!keys.has(key))continue;
    if(!rows.has(key))rows.set(key,{...keys.get(key),week:entry.week,gross:0,maintenance:0,overhead:0,net:0});
    const item=rows.get(key);
    item[field]+=Math.abs(entry.amount);
    item.net+=entry.amount;
  }
  return [...rows.values()].sort((a,b)=>a.week-b.week||a.zone-b.zone);
}

function settlementFinanceTable(report) {
  const rows=settlementTerritoryFinance(report);
  if(!rows.length)return '';
  return `<details class="settlement-finance">
    <summary><strong>전투 거점의 주간 장부</strong></summary>
    <p class="muted-copy">전투가 열린 주에 실제 기록된 거점 거래입니다. 문파 공통 주둔비는 전체 장부에 표시됩니다.</p>
    <div class="table-scroll"><table><thead><tr><th>주차 · 거점</th><th>전투 결과</th><th>수입</th><th>직접 유지비</th><th>규모 관리비</th><th>순수입</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><th>${r.week}주 · ${siteName(r.zone,r.zone_name)}</th><td>${r.label}</td><td>${money(r.gross)}</td>
      <td>${money(r.maintenance)}</td><td>${money(r.overhead)}</td><td>${signedMoney(r.net)}</td></tr>`).join('')}
    </tbody></table></div></details>`;
}

function weeklyBriefing(report) {
  const brief=report.briefing;
  if(!brief) return '';
  const next=brief.next;
  const signed=value=>(value>0?'+':'')+money(value);
  const leveled=report.members.filter(member=>member.levels>0).length;
  const newInjuries=report.new_injuries??report.members.filter(member=>!member.injured_before&&member.injured).length;
  const completed=(report.missions?.length||0)+(report.elite_missions?.length||0);
  const fortunes=report.elite_missions?.filter(item=>item.kiyun).length||0;
  const {groups,singleAttack:battle,singleDefenses,singleReplays,outsideFinal}=settlementContests(
    report,report.battle&&!report.battle.practice?report.battle:null,defenseReports(report));
  const battleInjured=battle?(battle.participants||[]).filter(p=>p.side===0&&p.injured>0):[];
  return `<section class="wood weekly-brief">
    <h2>${report.season}시즌 ${report.month?`${report.month}개월차 월간 보고 · ${report.week}~${report.end_week}주`:`${report.week}주 보고`}</h2>
    <div class="weekly-brief-grid">
      <div><h3>이번 달 주요 변화</h3><ul>
        <li>순위 <strong>${brief.tier_before}부 ${brief.rank_before}위 → ${brief.tier}부 ${brief.rank}위</strong></li>
        <li>보유 구역 ${brief.territories_before}개 → <strong>${brief.territories}개</strong> · 재정 ${signed(report.cash_change)}</li>
        <li>레벨 상승 ${leveled}명 · 신규 부상 ${newInjuries}명</li>
        ${battle?`<li>${siteName(battle.zone,battle.zone_name)} 점령전 · <strong class="${battle.success?'office-gain':'office-risk'}">${battle.success?'승리':'패배'}</strong>${battleInjured.length?` · 부상 ${battleInjured.map(p=>escapeText(p.name)).join(', ')}`:' · 부상 없음'}</li>`:''}
        ${brief.defense_plan?`<li>${brief.defense_plan.all_zones?'보유 거점 통합 수비대':siteName(brief.defense_plan.zone)+' 방어 배치'} · ${brief.defense_plan.members.map(escapeText).join(', ')}</li>`:''}
        ${(report.tournament_matches??[]).filter(r=>r.sides.includes(state.guild)).map(r=>`<li>무투대회 ${r.week}주 · ${r.names.map(escapeText).join(' vs ')} · ${r.winner===state.guild?'승리 (+100점)':'탈락'}</li>`).join('')}
        ${report.battle?.abandoned?'<li>점령 승리 후 신규 거점을 중립화했습니다.</li>':report.battle?.released!=null?`<li>기존 ${siteName(report.battle.released)} 거점을 중립화하고 교체했습니다.</li>`:''}
        ${outsideFinal?`<li>${escapeText(outsideFinal.attacker)} · 최종 점령전 ${outsideFinal.success?'승리':'패배'}</li>`:''}
        ${settlementAbsence(report.battle_absence??{}).map(reason=>`<li>${reason}</li>`).join('')}
        ${singleDefenses.map(item=>`<li>${escapeText(item.attacker)}의 ${siteName(item.zone,item.zone_name)} 공격 · <strong>${item.held?'방어 성공':'구역 상실'}</strong></li>`).join('')}
        ${singleReplays.map(result=>`<li>${siteName(result.zone,result.zone_name)} 실전 방어 · 아군 부상 ${result.participants
          .filter(p=>p.side===0&&p.injured>0).map(p=>escapeText(p.name)).join(', ')||'없음'} ·
          ${result.gross_loss?'남은 3일 구역 수입 감소 '+money(result.gross_loss):'구역 수입 유지'}</li>`).join('')}
      </ul></div>
      <div><h3>${next.stage==='week'?`${next.month??state.month}개월차 배치 참고`:'다음 단계'}</h3>
        ${next.stage==='bankrupt'?'<p>문파가 파산해 운영이 종료됐어.</p>':
          next.stage==='draft'?`<p>${next.season}시즌 ${next.tier}부 신인 드래프트가 열려.</p>`:
          `<ul>
            <li>배치 가능 <strong>${next.ready}명</strong> · 부상 ${next.injured}명 · 원정 중 ${next.away}명</li>
            <li>주당 고정비 <strong>${money(next.fixed)}</strong> · 미상환 부채 ${money(next.debt)}</li>
            ${next.exposed.length?`<li>보호 기간이 끝난 보유 구역 ${next.exposed.map(id=>siteName(id)).join(', ')} · 방어 배치 검토</li>`:''}
            ${next.target!==null?`<li>점령 후보 · 수비대 · ${siteName(next.target)}</li>`:''}

          </ul>`}
      </div>
    </div>
    ${settlementContestCards(groups)}
    ${settlementFinanceTable(report)}
  </section>`;
}

function battlePerformance(id, title, rows) {
  if(!rows?.length)return '';
  const fields={damage:'준 피해',hit_taken:'받은 피해',healing:'치유량',kills:'킬',absorbed:'흡수',shield_given:'보호막 부여',name:'이름'};
  return `<details class="wood battle-performance" data-performance="${id}">
    <summary><strong>${title}</strong> · 문파원별 전투 기록</summary>
    ${[0,1].filter(side=>rows.some(f=>f.side===side)).map(side=>{
      const list=id+'-'+side;
      return `<h3>${side===0?'아군':'상대'}</h3>
        ${memberSortControl(list,fields,'damage')}
        <div class="table-scroll"><table><thead><tr><th scope="col">문파원</th>
          <th scope="col">준 피해</th><th scope="col">받은 피해</th><th scope="col">치유량</th><th scope="col">킬</th><th scope="col">보호막 흡수</th><th scope="col">보호막 부여</th></tr></thead>
          <tbody data-performance-rows="${list}">${sortMembers(list,rows.filter(f=>f.side===side),'damage')
            .map(f=>`<tr data-sort-id="${f.id}"><th scope="row"><span class="member-face">${portrait(f)}</span>${escapeText(f.name)}</th>
              <td>${number(f.damage)}</td><td>${number(f.hit_taken)}</td><td>${number(f.healing)}</td><td>${number(f.kills??0)}</td><td>${number(f.absorbed??0)}</td><td>${number(f.shield_given??0)}</td></tr>`).join('')}</tbody>
        </table></div>`;
    }).join('')}</details>`;
}

function showLedger() {
  const report=state.week_report;
  if(!report) {
    panel().innerHTML=ledgerUI.render(null,state)+uiStateMessage('empty','아직 실제 결산이 없습니다.',
      '월간 배치를 확정하고 첫 달을 진행하세요.',
      state.phase==='ready'?'<button type="button" class="primary" id="ledger-empty-plan">배치 확인</button>':'');
    panel().querySelector('#ledger-empty-plan')?.addEventListener('click',()=>screen.querySelector('#top-week')?.click());
    return;
  }
  const sums=new Map();
  for(const entry of report.entries) sums.set(entry.category,(sums.get(entry.category)||0)+entry.amount);
  const names=new Map(state.roster.map(f=>[f.id,f.name]));
  const changed=report.members.filter(f=>f.ca_change||f.levels||f.xp_before!==f.xp||f.injured_before!==f.injured)
    .map(f=>({...f,name:names.get(f.id)??'#'+f.id}));
  const training=report.training_report;
  const trainingSection=training?`<section class="wood training-settlement" id="ledger-training-section" tabindex="-1">
    <h2>월간 육성 성과 · 실제 결산</h2>
    <div class="training-settlement-kpis">
      <div><small>실제 훈련비</small><strong>${money(training.paid_total)}</strong></div>
      <div><small>추가 육성 투자</small><strong>${money(training.investment_total)}</strong></div>
      <div><small>훈련비 배분 인원</small><strong>${training.funded_count}명</strong></div>
      <div><small>월간 훈련 대상</small><strong>${training.planned_count}명</strong></div>
    </div>
    ${training.rows.length?`${memberSortControl('ledger-training',{name:'이름',group:'활동',paid:'훈련비',invested:'육성 투자',ca_change:'전력 변동'},'paid')}<div class="table-scroll"><table class="growth-training-ledger">
      <thead><tr><th>문파원</th><th>실제 활동</th><th>훈련비</th><th>육성 투자</th>
        <th>월간 CA 변동</th><th>훈련비 1,000냥당 CA 변동*</th></tr></thead>
      <tbody>${sortMembers('ledger-training',training.rows,'paid').map(f=>`<tr><th>${escapeText(f.name)}</th>
        <td>${escapeText(f.group)}</td><td>${money(f.paid)}</td><td>${money(f.invested)}</td>
        <td>${f.ca_change>0?'+':''}${f.ca_change}</td>
        <td>${f.paid>0?(f.ca_change*1000/f.paid).toFixed(2):'—'}</td></tr>`).join('')}</tbody>
      </table></div>`:'<p>훈련비가 집행된 문파원이 없습니다.</p>'}
    <p class="muted-copy">* 훈련비 1,000냥당 CA 변동은 해당 기간 전체 변화량을 비용으로 나눈 관측 참고값입니다.
      ${escapeText(training.note)} 자동 배치 인원과 2군·대기 인원도 포함됩니다.</p>
  </section>`:'';

  const honor=state.last_season_review;
  const annual=report.season!==state.season&&honor?`<section class="annual-judgment"><h2>천하 결산 · ${report.season}시즌</h2>
    <p>시즌 최종 성적 · <strong>${honor.tier}부 ${honor.rank}위</strong> · 점수 ${honor.score}점</p>
    <div class="annual-judgment-summary"><strong>${escapeText(honor.result)} → ${honor.next_tier}부</strong>
       <span>순위 존호: ${escapeText(honor.rank_title||'수여 없음')} · 다음 시즌에만 유효</span></div>
    <p>특별 존호 신규 획득: ${honor.special_awards.length?honor.special_awards.map(escapeText).join(' · '):'없음'}</p>
    <p>점령전 ${honor.season_wins}/${honor.season_attacks}승 · 방어전 ${honor.season_defenses}승</p>
    ${report.annual_growth?annualTrainingLine(report.annual_growth):''}
    <div class="controls"><button id="annual-history" type="button">해당 시즌 연대기</button>
      <button id="annual-codex" type="button">강호 명예록</button></div>
    </section>`:'';
    const battles=[
    ['attack',report.battle?'점령전 · '+siteName(report.battle.zone,report.battle.zone_name):'점령전',report.battle?.performance],
    ...defenseReports(report).map(result=>[
      'defense-'+(result.week??report.week)+'-'+result.zone,'방어전 · '+siteName(result.zone,result.zone_name),result.performance]),
    ...(report.conquest_duels??[]).map((duel,i)=>['duel-'+i,'점령지 쟁탈전 · '+siteName(duel.zone),duel.performance]),
    ['npc-final','경쟁 문파의 최종 점령전',report.conquest_final?.performance],
    ['playoff','승강전',report.playoff?.performance]
  ];
  const battleDetails=battles.map(args=>battlePerformance(...args)).join('');
  const completed=state.phase==='report'?uiStateMessage('ready','월간 결산 완료',
    `결산 잔액 ${money(report.cash)}`):'';
  const sections=[['ledger-summary','결산 요약'],...(report.briefing?[['ledger-combat','전투·운영']]:[]),
    ...(training?[['ledger-training-section','육성 성과']]:[]),['ledger-transactions','거래 상세']];
  panel().innerHTML=`${sectionLinks('월간 결산 섹션',sections)}
  <div id="ledger-summary" tabindex="-1">${completed}${ledgerUI.render(report,state)}${annual}</div>
  ${report.briefing?`<div id="ledger-combat" tabindex="-1">${weeklyBriefing(report)}${battleDetails?viewDisclosure('ledger-battle-disclosure','전투 세부 기록 및 분석',battleDetails):''}</div>`:battleDetails}
  ${trainingSection?viewDisclosure('ledger-training-disclosure','월간 육성 성과 및 비용 분석',trainingSection):''}<details class="operation-disclosure" id="ledger-detail-disclosure" data-mode-disclosure ${operationViewMode()==='detail'?'open':''}><summary>거래·항목 상세 및 문파원 변동</summary><div class="management-grid"><section class="parchment" id="ledger-transactions" tabindex="-1"><h2>거래·항목 상세</h2>
  <div class="ledger-head"><span>수입 <b>${money(report.income)}</b></span><span>지출 <b>${money(report.expenses)}</b></span><span>기말 잔액 <b>${money(report.cash)}</b></span></div>
  ${report.battle?`<p>${siteName(report.battle.zone,report.battle.zone_name)} · ${report.battle.abandoned?'전투 승리 · 신규 거점 포기':report.battle.success?'점령 성공':'점령 실패'}</p>`:''}
  ${report.treasury_policy?`<p class="muted-copy">자금 정책: ${escapeText(TREASURY_POLICY_LABELS[report.treasury_policy]||report.treasury_policy)} · 선택적 육성 투자 ${money(report.investment_paid||0)}</p>`:''}
  ${report.budget?`<h3>배치 예산과 실제 지출</h3>
  <p>급여·유지비 ${money(report.budget.fixed)} → ${money(-((sums.get('weekly_wages')||0)+(sums.get('hall_upkeep')||0)+(sums.get('facility_upkeep')||0)))} 실제 지출</p>
  <p>임무·원정 비용 ${money(report.budget.preparation)} → ${money(-['mission_preparation','expedition_preparation','expedition_upkeep','elite_preparation'].reduce((sum,key)=>sum+(sums.get(key)||0),0))} 실제 지출</p>
  ${report.season!==state.season?'<small>실제 지출에는 시즌 마감 정산이 포함됩니다.</small>':''}`:''}
  <h3>장부 내역</h3><dl>${[...sums].map(([k,v])=>`<dt>${escapeText(labels[k]||k)}</dt><dd>${v>0?'+':''}${money(v)}</dd>`).join('')}</dl>
  <h3>구역별 총수입</h3><dl>${report.territories.map(t=>`<dt>${siteName(t.zone,t.zone_name)} · ${t.days}일</dt><dd>${money(t.gross)}</dd>`).join('')}</dl></section>
  <section class="wood"><h2>문파원 변동</h2>
  ${changed.length?memberSortControl('ledger-members',{name:'이름',ca_change:'전력 변동',levels:'레벨 변동',injured:'남은 부상'},'ca_change'):''}
  ${changed.length?`<dl>${sortMembers('ledger-members',changed,'ca_change').map(f=>`<dt>${escapeText(f.name)}</dt><dd>CA ${f.ca_change>0?'+':''}${f.ca_change}${f.injured?` · 부상 ${f.injured}주`:''}</dd>`).join('')}</dl>`:
    uiStateMessage('empty','이번 결산에서 변동된 문파원이 없습니다.')}
  ${report.playoff?`<p><strong>10대10 승강전</strong> · ${escapeText(report.playoff.opponent)} · ${report.playoff.winner===0?'승리':report.playoff.winner===1?'패배':'무승부'} · ${report.playoff.tier_before}부 → ${report.playoff.tier}부</p>`:''}
  </section></div></details>`;
  panel().querySelector('#annual-history')?.addEventListener('click',()=>honorsUI.visit('history',state.guild,report.season));
  panel().querySelector('#annual-codex')?.addEventListener('click',()=>honorsUI.visit('honors',state.guild));
  // Mission consequences are visible in the same week-end ledger as money.
  if(report.missions?.length) {
    const receipts=document.createElement('section');
    receipts.className='mission-receipts';
    const heading=document.createElement('h3');
    heading.textContent='임무 결과';
    receipts.append(heading);
    for(const mission of report.missions) {
      const item=document.createElement('article');
      item.className='mission-receipt';
      const name=document.createElement('strong');
      name.textContent=(mission.week?`${mission.week}주 · `:'')+mission.title+' · '+mission.outcome_label;
      const narrative=document.createElement('p');
      narrative.textContent=mission.narrative;
      const team=document.createElement('small');
      team.textContent='참가: '+mission.members.map(fid=>state.roster.find(f=>f.id===fid)?.name||'#'+fid).join(' · ');
      const financials=document.createElement('small');
      financials.textContent='보상 '+money(mission.gross)+' / 준비비 '+money(mission.cost)+' / 순수익 '+money(mission.net);
      item.append(name,narrative,team,financials);
      receipts.append(item);
    }
    const parchment=panel().querySelector('.parchment');
    parchment.insertBefore(receipts,parchment.querySelector('h3'));
  }
  if(report.long_missions?.length){
    const receipts=document.createElement('section');
    receipts.className='mission-receipts';
    const heading=document.createElement('h3');
    heading.textContent='장기 원정 보고';
    receipts.append(heading);
    for(const mission of report.long_missions){
      const card=document.createElement('article');card.className='mission-receipt';
      const title=document.createElement('strong');
      title.textContent=mission.title+' · '+mission.status_label+' · '+mission.stage+'/'+mission.duration+'주';
      const story=document.createElement('p');story.textContent=mission.narrative;
      const members=document.createElement('small');
      members.textContent='참가: '+mission.members.map(fid=>state.roster.find(f=>f.id===fid)?.name||'#'+fid).join(' · ');
      const cash=document.createElement('small');
      cash.textContent='이번 주 준비·유지비 '+money(mission.cost)+
        ' · 수령 보상 '+money(mission.gross)+' · 누적 지출 '+money(mission.total_spent);
      card.append(title,story,members,cash);
      if(mission.event){
        const update=document.createElement('small');
        update.textContent=mission.event.outcome;
        card.append(update);
      }
      receipts.append(card);
    }
    const parchment=panel().querySelector('.parchment');
    parchment.insertBefore(receipts,parchment.querySelector('h3'));
  }
  if(report.elite_missions?.length){
    const receipts=document.createElement('section');receipts.className='mission-receipts';
    const heading=document.createElement('h3');heading.textContent='정예 임무와 기연';receipts.append(heading);
    for(const mission of report.elite_missions){
      const card=document.createElement('article');card.className='mission-receipt';
      const title=document.createElement('strong');title.textContent=mission.title+' · '+mission.outcome_label;
      const story=document.createElement('p');story.textContent=mission.narrative;
      const crew=document.createElement('small');
      crew.textContent='참가: '+mission.members.map(fid=>state.roster.find(f=>f.id===fid)?.name||'#'+fid).join(' · ')+' · '+mission.choice_label;
      const net=document.createElement('small');net.textContent='보상 '+money(mission.gross)+' / 준비비 '+money(mission.cost);
      card.append(title,story,crew,net);
      if(mission.combat){
        const fight=document.createElement('small');
        fight.textContent='직접 전투 '+(mission.combat.won?'승리':'패배')+
          ' · '+mission.combat.rounds+'라운드 · 잔존 체력 '+
          Math.round(mission.combat.health*100)+'%'+
          (mission.combat.fallen.length?' · 전투불능 '+mission.combat.fallen.length+'명':'');
        card.append(fight);
      }
      if(mission.story_events?.length){
        for(const event of mission.story_events){
          const episode=document.createElement('p');
          episode.className='muted-copy';
          episode.textContent=event.title+' — '+event.text;
          card.append(episode);
        }
      }
      if(mission.kiyun){
        const reward=document.createElement('p');
        reward.textContent='기연 발견: '+mission.kiyun.label+' — '+mission.kiyun.description;
        card.append(reward);
      }
      receipts.append(card);
    }
    const parchment=panel().querySelector('.parchment');
    parchment.insertBefore(receipts,parchment.querySelector('h3'));
  }
  for(const [id,,rows] of battles){
    if(!rows?.length)continue;
    for(const side of [0,1]){
      const list=id+'-'+side;
      bindSort(panel(),list,()=>reorderMembers(panel().querySelector(`[data-performance-rows="${list}"]`),
        list,rows.filter(f=>f.side===side)));
    }
  }
  bindSort(panel(),'ledger-members',showLedger);
  bindSort(panel(),'ledger-training',showLedger);
}

async function runMarket(path,payload,onSuccess) {
  if(busy) return;
  busy=true;
  const buttons=[...screen.querySelectorAll('button')].filter(b=>!b.disabled);
  buttons.forEach(b=>b.disabled=true);
  try {onSuccess(await callEngine(path,payload));}
  catch(e){
    const target=screen.querySelector('#contract-error');
    if(target)target.textContent=e.message;
    else notice(e.message);
  }
  finally {busy=false;buttons.forEach(b=>b.disabled=false);refreshOfficeNoticeButton();restoreManagementView();}
}
function showFree(market) { return marketUI.show(market); }

let scoutPurpose='all';
let scoutCompare=[];
let scoutPreferences={},scoutPage=0;
function showScout(info, selectedSeller=null) {
  const sects=new Map(info.sects.map(s=>[s.id,s]));
  const roles=[...new Set(info.candidates.map(f=>f.role))];
  const center=state.transfer_center??{};
  const needs=center.lineup_size===8?center.role_needs:{},counts=center.role_counts??{};
  scoutCompare=scoutCompare.filter(id=>info.candidates.some(f=>f.id===id));
  panel().innerHTML=`<section class="wood">${transferCenter.summary(state)}<h3>타 문파 스카우트</h3>
    ${transferCenter.purposeBar(scoutPurpose)}
    <div class="controls market-quick-controls">
      <label><input id="scout-watch-only" type="checkbox"> 관심 매물만</label>
      <label><input id="scout-contract-ending" type="checkbox"> 시즌 말 계약 만료</label>
      <button type="button" id="scout-price-order">낮은 이적료순</button>
    </div>
    <details class="transfer-filters operation-disclosure" data-mode-disclosure ${operationViewMode()==='detail'||scoutPreferences.expanded?'open':''}><summary>세부 필터와 정렬</summary><div class="scout-filters">
      <label>문파<select id="seller"><option value="">전체 문파</option>${info.sects.map(s=>`<option value="${s.id}">${s.tier}부 · ${escapeText(s.name)}</option>`).join('')}</select></label>
      <label>포지션<select id="scout-role"><option value="">전체 역할</option>${roles.map(r=>`<option>${r}</option>`).join('')}</select></label>
      <label>현재 전력 이상<input id="min-ca" type="number" min="0" max="200" placeholder="제한 없음"></label>
      <label>잠재력 이상<input id="min-pa" type="number" min="0" max="200" placeholder="제한 없음"></label>
      <label>예상 이적료 이하<input id="max-fee" type="number" min="0" placeholder="제한 없음"></label>
      <label>주급 이하<input id="max-wage" type="number" min="0" placeholder="제한 없음"></label>
      <label>나이 이하<input id="max-age" type="number" min="0" placeholder="제한 없음"></label>
      ${memberSortControl('scout',{...candidateSorts,estimate:'예상 이적료',contract_end:'계약 만료'},'pa')}
      <label><input id="scout-available" type="checkbox" checked> 이적 제한 제외</label>
    </div></details><p id="scout-count"></p>
    <section id="scout-comparison" aria-label="비교 후보"></section>
    <div class="transfer-cards" id="scout-list"></div>
    <div class="controls"><button id="scout-prev">이전</button><span id="scout-page"></span><button id="scout-next">다음</button></div>${transferCenter.receipts(state)}</section>
    <dialog class="wood trade-dialog" id="offer" aria-labelledby="trade-title"></dialog>`;
  const get=id=>panel().querySelector('#'+id);
  for(const [id,value] of Object.entries(scoutPreferences)){const input=get(id);if(input){if(input.type==='checkbox')input.checked=value;else input.value=value;}}
  if(selectedSeller!==null)get('seller').value=String(selectedSeller);
  let page=selectedSeller!==null?0:scoutPage;
  function update() {
    for(const id of ['seller','scout-role','min-ca','min-pa','max-fee','max-wage','max-age','scout-available','scout-watch-only','scout-contract-ending']){const input=get(id);scoutPreferences[id]=input.type==='checkbox'?input.checked:input.value;}
    const seller=get('seller').value, role=get('scout-role').value;
    const max=id=>get(id).value===''?Infinity:Number(get(id).value);
    const filtered=sortMembers('scout',info.candidates.filter(f=>(seller===''||f.seller===Number(seller))&&(!role||f.role===role)
      && f.ca>=Number(get('min-ca').value)&&f.pa>=Number(get('min-pa').value)
      && f.estimate<=max('max-fee')&&f.wage<=max('max-wage')&&f.age<=max('max-age')
      && (!get('scout-available').checked||!f.locked)
      && (!get('scout-watch-only').checked||transferCenter.watchlist().has(f.id))
      && (!get('scout-contract-ending').checked||f.contract_end<=state.season)),'pa');
    const rows=transferCenter.purposeRows(filtered,scoutPurpose,needs);
    const highlighted=scoutPurpose==='all'?candidateRecommendations(rows.filter(f=>!f.locked),needs):
      new Set(rows.filter(f=>!f.locked).slice(0,3).map(f=>f.id));
    const pages=Math.max(1,Math.ceil(rows.length/24));
    page=Math.max(0,Math.min(page,pages-1));scoutPage=page;
    get('scout-count').textContent=`검색 결과 ${rows.length}명`;
    get('scout-page').textContent=`${page+1} / ${pages}`;
    get('scout-prev').disabled=page===0;get('scout-next').disabled=page+1>=pages;
    get('scout-list').innerHTML=rows.length?rows.slice(page*24,page*24+24).map(f=>{
      const live=state.transfer_center?.live.some(talk=>talk.id===f.id);
      return `<article class="transfer-card ${highlighted.has(f.id)?'transfer-featured':''}">
        <header><span class="member-face">${portrait(f)}</span><div><strong>${escapeText(f.name)}</strong>
          <small>${roleIcon(f.role_id)}${escapeText(f.role)} · ${f.age}세</small></div></header>
        ${candidateBadges(f,{counts,needs,featured:highlighted,cash:info.cash})}
        <p class="transfer-numbers">CA <b>${f.ca}</b> · PA <b>${f.pa}</b> · 성장 <b>+${transferCenter.gap(f)}</b></p>
        <p class="transfer-prices"><span>예상 이적료 <b>${money(f.estimate)}</b></span> <span>주급 <b>${money(f.wage)}</b></span></p>
        <p>${escapeText(transferCenter.reason(f,scoutPurpose,counts,needs))}</p>
        ${f.locked||info.market_closed?'<small>현재 협상 불가</small>':live?'<small class="transfer-ongoing">협상 중 · 이번 주 유효</small>':'<small class="transfer-available">협상 가능</small>'}
        <details><summary>소속·계약·상세 능력치</summary><p>${escapeText(sects.get(f.seller)?.name)} · ${f.contract_end}시즌 말 계약 만료</p>
          <div class="market-mini-attrs">${MARKET_STATS.map(key=>`<span>${MARKET_STAT_NAMES[key]} <b>${f.attrs[key]}</b></span>`).join('')}</div></details>
        <div class="market-actions"><label><input type="checkbox" data-scout-compare="${f.id}" ${scoutCompare.includes(f.id)?'checked':''}>비교 담기</label>
          ${transferCenter.watchButton(f.id)}<button class="primary" type="button" data-negotiate="${f.id}" ${f.locked||info.market_closed?'disabled':''}>${live?'협상 이어가기':'예상 조건 보기'}</button></div></article>`;
    }).join(''):uiStateMessage('empty','조건에 맞는 이적 후보가 없습니다.','영입 목적이나 필터를 바꿔 보세요.');
    get('scout-list').querySelectorAll('[data-negotiate]').forEach(button=>button.onclick=()=>
      showOffer(info,rows.find(f=>f.id===Number(button.dataset.negotiate))));
    get('scout-list').querySelectorAll('[data-scout-compare]').forEach(input=>input.onchange=()=>{
      const id=Number(input.dataset.scoutCompare);
      if(input.checked&&scoutCompare.length>=3){input.checked=false;notice('후보 비교는 최대 3명까지 가능합니다.');return;}
      if(input.checked)scoutCompare.push(id);
      else scoutCompare=scoutCompare.filter(value=>value!==id);
      compare();
    });
    transferCenter.bindWatch(get('scout-list'),update);
    bindPortraits();
  }
  function compare(){
    const cards=scoutCompare.map(id=>info.candidates.find(f=>f.id===id));
    get('scout-comparison').innerHTML=cards.length?`<h3>이적 후보 비교 · ${cards.length}/3명</h3>
      <div class="market-comparison-grid">${cards.map(f=>`<article class="market-comparison-card"><strong>${escapeText(f.name)}</strong>
        <p>${escapeText(f.role)} · CA ${f.ca} / PA ${f.pa} · 성장 +${transferCenter.gap(f)}</p>
        <p>예상 이적료 ${money(f.estimate)} · 주급 ${money(f.wage)}</p></article>`).join('')}</div>`:'';
  }
  transferCenter.bind(panel());
  panel().querySelectorAll('[data-market-purpose]').forEach(button=>button.onclick=()=>{
    scoutPurpose=button.dataset.marketPurpose;page=0;
    panel().querySelectorAll('[data-market-purpose]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    update();
  });
  panel().querySelector('.scout-filters').oninput=event=>{
    if(!event.target.closest('[data-sort-list]')){page=0;update();}
  };
  panel().querySelector('.scout-filters').onchange=panel().querySelector('.scout-filters').oninput;
  bindSort(panel(),'scout',()=>{
    scoutPurpose='all';page=0;
    panel().querySelectorAll('[data-market-purpose]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.marketPurpose==='all')));
    update();
  });

  panel().querySelector('.transfer-filters').ontoggle=event=>scoutPreferences.expanded=event.target.open;
  get('scout-watch-only').onchange=get('scout-contract-ending').onchange=()=>{page=0;update();};
  get('scout-price-order').onclick=()=>{
    const sort=panel().querySelector('[data-sort-list="scout"] select');
    if(sort){sort.value='estimate';sort.dispatchEvent(new Event('change'));}
    const direction=panel().querySelector('[data-sort-list="scout"] button');
    if(direction&&/내림/.test(direction.textContent))direction.click();
  };
  get('scout-prev').onclick=()=>{page--;update();};
  get('scout-next').onclick=()=>{page++;update();};
  get('offer').addEventListener('close',()=>{if(currentTab==='scout'&&get('scout-list'))update();});
  update();compare();transferCenter.resume(info);
}
function showOffer(info,fighter) {
  return transferTalkUI.open(info,fighter);
}

// v40 phase 2 — incoming bids on the existing management screen.
function showIncoming(){
  const data=state.incoming;
  if(!data){panel().textContent='이적 제안 정보를 불러올 수 없습니다.';return;}
  const safe=escapeText, send=(path,payload)=>request(path,{season:state.season,week:state.week,...payload});
  const listed=Object.entries(data.listings);
  const open=data.offers.filter(r=>r.status==='open');
  const labels={offered:'첫 제안',agreed:'조건 동의 · 최종 수락 필요',counter:'상대 역제안',refused:'조건 거절 · 기존 제안 유지',accepted:'이적 완료',rejected:'거절',expired:'만료',withdrawn:'철회'};
  const disabled=data.blocked?'disabled':'';
  panel().innerHTML=`<section class="wood">${transferCenter.summary(state)}<h3>우리 문파 이적 매물</h3>
  <p class="muted-copy">매물 등록은 영입 제안을 유도할 뿐 자동 매각하지 않습니다. 부상·이적 제한·양측 정원과 급여를 확인합니다.</p>
  <div class="controls"><label>문파원 <select id="incoming-member"><option value="">선택</option>${state.roster.filter(f=>!f.injured&&!f.expedition).map(f=>`<option value="${f.id}">${safe(f.name)} · ${safe(f.role)} · CA ${f.ca}</option>`).join('')}</select></label>
  <label>희망 이적금 <input id="incoming-price" type="number" min="0" max="10000000" step="1" value="300"></label><button id="incoming-list" ${disabled}>등록·수정</button></div>
  ${listed.length?listed.map(([id,price])=>`<p>${safe(state.roster.find(f=>f.id===Number(id))?.name||'#'+id)} · ${money(price)} <button type="button" class="action-destructive" data-withdraw="${id}" ${disabled}>철회</button></p>`).join(''):uiStateMessage('empty','등록된 매물이 없습니다.','위 목록에서 문파원을 선택해 등록할 수 있습니다.')}</section>
  <section class="wood"><h2>받은 영입 제안 (${open.length})</h2><p class="muted-copy">최대 3회 역제안 · 조건 합의 후 최종 수락해야 이적됩니다. 제안은 주차 기준 3주 유효합니다.</p>
  ${open.length?open.map(r=>`<article class="wood" data-incoming-id="${r.id}"><h3>${safe(r.buyer_name)} → ${safe(r.fighter_name)}</h3>
    <p><strong>${money(r.fee)}</strong> ${r.exchange_names.length?' + '+r.exchange_names.map(safe).join(' · '):''} · <span class="${r.remaining<=1?'transfer-expiring':''}">${r.remaining}주 남음</span></p>
    <p>${labels[r.reply]} · 역제안 ${r.attempts}/3</p>
    <div class="controls"><button class="primary" data-bid-action="accept" ${disabled}>최종 수락</button><button class="action-destructive" data-bid-action="reject" ${disabled}>거절</button></div>
    <details><summary>역제안 조건</summary><label>이적금 <input data-bid-fee type="number" min="0" max="10000000" step="1" value="${r.fee}"></label>
    <label>받을 문파원 (최대 3명, Ctrl/Command로 복수 선택)<select data-bid-exchange multiple size="5">${r.candidates.map(f=>`<option value="${f.id}" ${r.exchange.includes(f.id)?'selected':''}>${safe(f.name)} · 추정 CA ${f.ca} / PA ${f.pa} · 주급 ${money(f.wage)}</option>`).join('')}</select></label>
    <button data-bid-action="counter" ${data.blocked||r.attempts>=3?'disabled':''}>역제안 보내기</button></details></article>`).join(''):uiStateMessage('empty','현재 유효한 제안이 없습니다.','월간 운영 후 다시 확인하세요.')}</section>
  <section class="wood">${transferCenter.receipts(state)}</section>`;
  transferCenter.bind(panel());
  panel().querySelector('#incoming-list').onclick=()=>{
    const member=panel().querySelector('#incoming-member').value, raw=panel().querySelector('#incoming-price').value;
    if(!member||raw===''){notice('문파원과 희망 이적금을 입력하세요.');return;}
    send('incoming_listing',{id:Number(member),price:Number(raw)});
  };
  panel().querySelectorAll('[data-withdraw]').forEach(b=>b.onclick=()=>send('incoming_listing',{id:Number(b.dataset.withdraw),price:null}));
  panel().querySelectorAll('[data-bid-action]').forEach(b=>b.onclick=()=>{
    const row=b.closest('[data-incoming-id]'),r=open.find(x=>x.id===Number(row.dataset.incomingId)),choice=b.dataset.bidAction;
    if(!r)return;
    const payload={id:r.id,revision:r.revision,choice};
    if(choice==='accept'){
      const departing=state.roster.find(f=>f.id===r.fighter);
      const swap=r.exchange_members??r.candidates.filter(f=>r.exchange.includes(f.id));
      if(!departing||swap.length!==r.exchange.length){notice('현재 거래 조건을 다시 불러오세요.');return;}
      const delta=transferCenter.impact(state,{incoming:swap,outgoing:[departing],cash:r.fee});
      transferCenter.confirmDeal({title:r.fighter_name+' · 받은 이적 제안',
        detail:r.buyer_name+' · 받는 현금 '+money(r.fee),delta,label:'이적 확정'},()=>{
        runMarket('incoming_respond',{season:state.season,week:state.week,...payload},result=>{
          state=result;
          queueMicrotask(()=>management(r.fighter_name+' 이적 완료 · 받은 현금 '+signedMoney(r.fee)+' · 총주급 '+signedMoney(delta.wage[1]-delta.wage[0])));
        });
      });
      return;
    }
    if(choice==='counter'){
      const raw=row.querySelector('[data-bid-fee]').value;
      if(raw===''){notice('이적금을 입력하세요.');return;}
      payload.fee=Number(raw);payload.exchange=[...row.querySelector('[data-bid-exchange]').selectedOptions].map(o=>Number(o.value));
      if(payload.exchange.length>3){notice('교환은 최대 3명입니다.');return;}
    }
    send('incoming_respond',payload);
  });
}

// Full-roster development, independent of attack/defense formations.
function showAllCultivation(){
  const e=escapeText;
  panel().innerHTML=`<section class="wood"><h2>전체 문파원 육성 현황</h2><p class="muted-copy">전술 편성과 관계없이 소속 문파원 전원의 개인 수련 및 성장 기록을 관리합니다.</p>
    <div class="controls"><label>역할 <select id="cultivation-role"><option value="">전체</option>${[...new Set(state.roster.map(f=>f.role))].map(r=>`<option>${e(r)}</option>`).join('')}</select></label>
    <label>정렬 <select id="cultivation-sort"><option value="gap">성장 여력</option><option value="ca">현재 전력</option><option value="pa">잠재력</option><option value="age">나이 (오름차순)</option></select></label></div>
    <div class="table-scroll"><table><thead><tr><th>문파원</th><th>역할 · 나이</th><th>현재 / 잠재</th><th>성장 여력</th><th>수련 방향</th></tr></thead><tbody id="cultivation-rows"></tbody></table></div></section>`;
  function draw(){
    const role=panel().querySelector('#cultivation-role').value,key=panel().querySelector('#cultivation-sort').value;
    const value=f=>key==='gap'?f.pa-f.ca:f[key];
    const rows=state.roster.filter(f=>!role||f.role===role).sort((a,b)=>(key==='age'?value(a)-value(b):value(b)-value(a))||a.id-b.id);
    panel().querySelector('#cultivation-rows').innerHTML=rows.map(f=>`<tr><th><button class="member-link" data-cultivate="${f.id}">${e(f.name)}</button></th><td>${e(f.role)} · ${f.age}세</td><td>${f.ca} / ${f.pa}</td><td>${Math.max(0,f.pa-f.ca).toFixed(1)}</td><td>${e(f.focus_name||'균형 수련')}${f.injured?' · 부상':''}</td></tr>`).join('');
    panel().querySelectorAll('[data-cultivate]').forEach(b=>b.onclick=()=>runMarket('member',{id:Number(b.dataset.cultivate)},showMember));
  }
  panel().querySelector('#cultivation-role').onchange=draw;panel().querySelector('#cultivation-sort').onchange=draw;draw();
}
function cultivationDetail(f){
  const g=f.cultivation;if(!g)return '';
  const e=escapeText,curve={early:'조숙형',standard:'일반형',late:'대기만성형'},o=g.ownership;
  const history=g.seasons.map(x=>`<tr><th>${x.season}시즌 ${x.week}주</th><td>${x.ca}</td><td>${x.pa}</td><td>${x.level}</td></tr>`).join('');
  const recent=g.recent.map(x=>`<tr><th>${x.season}시즌 ${x.week}주</th><td>${x.ca}</td><td>${e(x.activity)}</td></tr>`).join('');
  return `<section class="personal-story" id="member-cultivation"><h3>개인 성장 기록</h3><p>${curve[g.curve]||e(g.curve)} · 성장 정점 ${g.peak_age}세 · 현재 연령 계수 ${g.age_factor} · 성장 여력 ${g.gap}</p>
    ${o?`<p>현 소속 영입 CA ${o.ca} → ${f.ca} (${o.change>=0?'+':''}${o.change})</p><p>현재 소속 실제 육성비 ${money(o.total)} · 수련 ${money(o.training)} / 투자 ${money(o.investment)} / 사사 ${money(o.mentor)}</p>`:'<p>현재 소속의 비용 기록 없음</p>'}
    <p class="muted-copy">기존 실제 주간 기록의 시즌별 마지막 관측값입니다. 기록이 없는 시기는 추정하지 않습니다.</p>
    <div class="table-scroll"><table><thead><tr><th>관측 시점</th><th>CA</th><th>PA</th><th>Lv</th></tr></thead><tbody>${history||'<tr><td colspan="4">기록 없음</td></tr>'}</tbody></table></div>
    <details><summary>최근 주간 관측 기록</summary><div class="table-scroll"><table><thead><tr><th>시점</th><th>CA</th><th>활동</th></tr></thead><tbody>${recent||'<tr><td colspan="3">기록 없음</td></tr>'}</tbody></table></div></details></section>`;
}

function renderSeasonCup(tier){
  const t=state.tournament;
  if(!t?.season)return '<section class="wood"><h3>시즌 무투대회</h3><p>49주 8강 · 50주 4강 · 51주 결승. 승리당 100점, 최대 300점. 시즌 종료 시 기존 운영 성적 최대 700점과 합산합니다.</p></section>';
  const matches=t.matches.filter(r=>r.tier===tier);
  const e=escapeText;
  return `<section class="wood"><h3>${t.season}시즌 ${tier}부 무투대회</h3><p class="muted-copy">49주 8강 / 50주 4강 / 51주 결승 · 1승 100점 · 정규 성적 최대 700점</p>
    <div class="table-scroll"><table><thead><tr><th>단계</th><th>대진</th><th>승자</th></tr></thead><tbody>${[49,50,51].flatMap(week=>matches.filter(r=>r.week===week).sort((a,b)=>a.slot-b.slot).map(r=>`<tr><th>${{49:'8강',50:'4강',51:'결승'}[week]}</th><td>${r.names.map(e).join(' vs ')}</td><td>${e(r.names[r.sides.indexOf(r.winner)])}</td></tr>`)).join('')||'<tr><td colspan="3">대진 진행 예정</td></tr>'}</tbody></table></div>
    ${t.final?`<h4>최종 리그 점수</h4><div class="table-scroll"><table><thead><tr><th>문파</th><th>정규(700)</th><th>대회(300)</th><th>합계</th></tr></thead><tbody>${Object.values(t.final).filter(r=>r.tier===tier).sort((a,b)=>b.total-a.total).map(r=>`<tr><th>${e(r.name)}</th><td>${r.regular}</td><td>${r.cup}</td><td>${r.total}</td></tr>`).join('')}</tbody></table></div>`:''}</section>`;
}
