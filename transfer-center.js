/* Display the engine's actual market terms without authorizing a transaction. */
const transferCenter=(()=>{
  const roles=['수호','무인','사수','주술','치유','암살'];
  const purposes={all:'전체 후보 보기',need:'부족 역할 보강',ca:'즉시 전력 확보',value:'저비용 유망주',rear:'후열 화력',front:'전열 수비'};
  const kinds={fa:'낭인 계약',transfer:'문파 간 이적',sale:'받은 제안'};
  let resumeId=null;
  const outcomes={signed:'거래 완료',refused:'제안 거절',closed:'협상 종료',expired:'제안 만료'};
  const esc=value=>escapeText(value??'');
  const netWages=roster=>roster.reduce((sum,f)=>sum+f.wage,0);
  const gap=f=>Math.max(0,Math.round((f.pa-f.ca)*10)/10);
  const value=f=>gap(f)/Math.max(1,f.wage);

  let watchedScope='', watched=new Set();
  function watchlist() {
    const scope='moonpa:watch:'+state.seed+':'+state.guild+':'+state.guild_name;
    if(scope!==watchedScope){
      watchedScope=scope;
      try{watched=new Set(JSON.parse(localStorage.getItem(scope)||'[]'));}
      catch{watched=new Set();}
    }
    return watched;
  }
  function watchButton(id) {
    const active=watchlist().has(id);
    return `<button type="button" data-market-watch="${id}" aria-pressed="${active}">${active?'★ 관심 해제':'☆ 관심 등록'}</button>`;
  }
  function bindWatch(root, draw) {
    root.querySelectorAll('[data-market-watch]').forEach(button=>button.onclick=()=>{
      const id=Number(button.dataset.marketWatch),list=watchlist();
      if(list.has(id))list.delete(id);
      else list.add(id);
      try{localStorage.setItem(watchedScope,JSON.stringify([...list]));}catch{}
      draw();
      root.querySelector(`[data-market-watch="${id}"]`)?.focus({preventScroll:true});
    });
  }

  function purposeRows(rows,purpose,needs) {
    if(purpose==='all')return rows;
    const applicable={need:f=>needs[f.role_id]>0,ca:()=>true,value:f=>gap(f)>0,
      rear:f=>[2,3,5].includes(f.role_id),front:f=>[0,1].includes(f.role_id)};
    const rank=purpose==='value'?value:purpose==='need'?f=>needs[f.role_id]:f=>f.ca;
    return rows.filter(applicable[purpose]).sort((a,b)=>rank(b)-rank(a)||b.ca-a.ca||a.id-b.id);
  }

  function purposeBar(active) {
    return `<section class="market-purpose"><h3>무엇을 보강할까요?</h3>
      <div class="market-filter-chips" role="group" aria-label="영입 목적">
        ${Object.entries(purposes).map(([key,label])=>
          `<button type="button" data-market-purpose="${key}" aria-pressed="${active===key}">${label}</button>`).join('')}
      </div></section>`;
  }

  function reason(f,purpose,counts,needs) {
    const role=roles[f.role_id]??f.role;
    if(purpose==='value')return '주급 1냥당 성장 여지 '+value(f).toFixed(2);
    if(purpose==='ca')return '현재 전력 '+f.ca+' · 즉시 전력 우선';
    if(purpose==='rear')return role+' · 후열 화력·견제 후보';
    if(purpose==='front')return role+' · 전열 유지 보강 후보';
    if(needs[f.role_id]>0)return '주력 8인에 '+role+' '+(counts[f.role_id]??0)+'명';
    return '관측 전력과 성장 여지 비교';
  }

  function summary(game) {
    const center=game.transfer_center??{};
    const offers=(game.incoming?.offers??[]).filter(f=>f.status==='open');
    const soon=offers.filter(f=>f.remaining<=1).length;
    const live=center.live??[];
    const needs=center.lineup_size===8?roles.map((role,index)=>({
      role,priority:center.role_needs[index],missing:Math.max(0,(index===0?2:1)-center.role_counts[index])
    })).filter(row=>row.missing).sort((a,b)=>b.priority-a.priority).slice(0,3):[];
    const needsText=needs.length?needs.map(row=>row.role+' '+row.missing+'명 보강').join(' · '):
      center.lineup_size===8?'주요 역할 확보':'가용 8인 편성이 필요합니다';
    const forecast=game.treasury?.forecast?.balance??0;
    return `<header class="transfer-overview">
      <h2>이적 센터</h2><dl class="transfer-kpis">
        <div><dt>보유 은자</dt><dd>${money(game.cash)}</dd></div>
        <div><dt>총주급</dt><dd>${money(netWages(game.roster))}</dd></div>
        <div><dt>예상 주간 운영 잔여액</dt><dd class="${forecast<0?'office-risk':'office-gain'}">${signedMoney(forecast)}</dd></div>
        <div><dt>등록 인원</dt><dd>${game.roster.length}/${center.roster_limit??32}명</dd></div>
      </dl>
      <p><strong>주력 8인 보강</strong> · ${needsText}</p>
      <div class="transfer-open-deals">
        <span>이적 협상 <b>${live.length}건</b>${live.length?' · 이번 주 유효':''}</span>
        <span>받은 제안 <b>${offers.length}건</b></span>
        ${soon?`<span class="transfer-expiring">1주 남음 ${soon}건</span>`:''}
        ${offers.length&&game.phase!=='fa'?'<button type="button" data-center-tab="incoming">받은 제안 보기</button>':''}
      </div>
      ${game.phase!=='fa'&&live.length?`<ul class="transfer-live-list">${live.map(f=>
        `<li><button type="button" data-center-resume="${f.id}">${esc(f.name)} 협상 이어가기</button> · ${f.turn}/${f.max_turns}회</li>`).join('')}</ul>`:''}
    </header>`;
  }

  function receipts(game) {
    const rows=game.transfer_center?.receipts??[];
    const expired=(game.incoming?.offers??[]).filter(row=>row.status==='expired').slice(0,12).map(row=>({
      kind:'sale',status:'expired',name:row.fighter_name,season:row.season,week:null,cash:0,wage:0
    }));
    const all=[...rows,...expired].sort((a,b)=>b.season-a.season||(b.week??0)-(a.week??0));
    return `<details class="transfer-receipts"><summary>이적 거래 기록 · ${all.length}건</summary>
      ${all.length?`<ul>${all.map(row=>`<li><b>${esc(row.name)}</b> · ${kinds[row.kind]} · <strong>${outcomes[row.status]}</strong>
        <small>${row.season}시즌${row.week?' '+row.week+'주':''} · ${row.status==='signed'?
          '현금 '+signedMoney(row.cash)+' · 총주급 '+signedMoney(row.wage)+
          (row.contract_end?' · '+row.contract_end+'시즌 말 계약 만료':''):
          '현금 이동 없음'}</small></li>`).join('')}</ul>`:'<p class="muted-copy">완료되거나 종료된 거래가 여기에 표시됩니다.</p>'}
      <button type="button" data-center-journal>거래 장부 보기</button></details>`;
  }

  function bind(root) {
    root.querySelectorAll('[data-center-tab]').forEach(button=>button.onclick=()=>{
      if(busy)return;
      currentTab=button.dataset.centerTab;
      management();
    });
    root.querySelectorAll('[data-center-journal]').forEach(button=>button.onclick=()=>{
      if(busy)return;
      currentTab='journal';
      management();
      const category=panel().querySelector('#journal-category');
      if(category){
        category.value=[...category.options].some(o=>o.value==='recruitment')?'recruitment':'';
        category.onchange?.();
        category.scrollIntoView({block:'center'});
      }
    });
    root.querySelectorAll('[data-center-resume]').forEach(button=>button.onclick=()=>{
      if(busy)return;
      resumeId=Number(button.dataset.centerResume);
      currentTab='scout';
      management();
    });
  }

  function resume(info) {
    if(resumeId===null)return;
    const id=resumeId;
    resumeId=null;
    const fighter=info.candidates.find(f=>f.id===id);
    queueMicrotask(()=>{if(currentTab==='scout'&&fighter)showOffer(info,fighter);});
  }

  function impact(game,{incoming=[],outgoing=[],cash=0}) {
    const leaving=new Set(outgoing.map(f=>f.id));
    const next=[...game.roster.filter(f=>!leaving.has(f.id)),...incoming];
    const changedRoles=[...new Set([...incoming,...outgoing].map(f=>f.role_id))].filter(id=>roles[id]);
    const count=(array,id)=>array.filter(f=>f.role_id===id).length;
    const lineup=game.transfer_center?.lineup??[];
    const review=incoming.filter(f=>Number.isFinite(f.ca)&&lineup.length===8&&(
      !lineup.some(m=>m.role_id===f.role_id)||
      lineup.some(m=>m.role_id===f.role_id&&(m.ca<f.ca||leaving.has(m.id))))).map(f=>f.name);
    return {review,cash:[game.cash,game.cash+cash],wage:[netWages(game.roster),netWages(next)],
      size:[game.roster.length,next.length],
      roles:changedRoles.map(id=>[roles[id],count(game.roster,id),count(next,id)])};
  }

  function impactMarkup(delta) {
    return `<div class="transfer-impact"><h3>거래 후 예상 변화</h3><dl>
      <dt>보유 은자</dt><dd>${money(delta.cash[0])} → ${money(delta.cash[1])}</dd>
      <dt>총주급</dt><dd>${money(delta.wage[0])} → ${money(delta.wage[1])}</dd>
      <dt>등록 인원</dt><dd>${delta.size[0]}명 → ${delta.size[1]}명</dd>
      ${delta.roles.map(([name,from,to])=>`<dt>${name}</dt><dd>${from}명 → ${to}명</dd>`).join('')}
    </dl>${delta.review.length?`<p>주력 8인 보강 검토 · ${delta.review.map(esc).join(' · ')}</p>`:''}</div>`;
  }

  function confirmDeal({title,detail,delta,years,label},onConfirm) {
    if(busy)return;
    const dialog=document.createElement('dialog');
    dialog.className='wood trade-dialog transfer-confirm';
    dialog.setAttribute('aria-labelledby','transfer-confirm-title');
    dialog.innerHTML=`<h2 id="transfer-confirm-title">${esc(title)}</h2>${detail?'<p>'+esc(detail)+'</p>':''}
      ${years?`<label class="field">계약 기간<select id="deal-years">
        ${years.map(n=>`<option value="${n}" ${n===2?'selected':''}>${n}시즌</option>`).join('')}</select></label>`:''}
      ${impactMarkup(delta)}
      <div class="controls"><button type="button" class="primary" id="deal-confirm">${esc(label)}</button>
        <form method="dialog"><button>돌아가기</button></form></div>`;
    document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.querySelector('#deal-confirm').onclick=()=>{
      if(busy)return;
      const period=Number(dialog.querySelector('#deal-years')?.value)||null;
      dialog.close();
      onConfirm(period);
    };
    dialog.showModal();
  }

  return {summary,receipts,bind,purposeRows,purposeBar,reason,impact,impactMarkup,confirmDeal,gap,resume,watchlist,watchButton,bindWatch};
})();
