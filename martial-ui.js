/* Personal martial arts for the campaign's round-based battle rules. */
const martialUI = (() => {
  const families=['호위 기법','검법','궁술','주술','의술','암살술'];
  const combinations=[
    {first:'taunt',second:'wall',note:'도발로 적 전열의 공격을 유도한 뒤, 방패진으로 아군 전열을 보호합니다.'},
    {first:'riposte',second:'strike',note:'반격 태세로 상대 공격을 받아낸 뒤, 적 전열에 강한 일격을 가합니다.'},
    {first:'pin',second:'arrow',note:'봉쇄 사격으로 적의 행동을 끊고, 다음 기회에 원거리 공격을 이어갑니다.',requires:'pin'},
    {first:'curse',second:'ward',note:'적의 공격력을 낮추고, 호신술로 아군 한 명을 보호합니다.'},
    {first:'cleanse',second:'heal',note:'정화술로 약화나 도발을 풀고, 회복 무공으로 체력을 보충합니다.'},
    {first:'veil',second:'fang',note:'은신으로 단일 대상 공격을 피하고, 그림자 습격으로 노출된 후열을 노립니다.'}
  ];
  const offenseByRole=['strength','strength','agility','sorcery','sorcery','agility'];
  const traitNames={strength:'근력',defense:'방어',stamina:'체력',agility:'민첩',sorcery:'술법',willpower:'정신력'};
  const escape=value=>escapeText(value);
  const qi=skill=>skill.qi??Math.max(0,skill.cost-2*(skill.rank??0));
  const known=(skill,level)=>skill.unlocked??level>=skill.level;
  const familyOf=skill=>skill.secret?'secret':'ordinary';
  const benefits={wall:'아군 전열 보호',taunt:'적 전열의 공격 유도',heal:'아군 체력 회복',cleanse:'아군 상태이상 해제',
    curse:'적 공격력 약화',ward:'아군 피해 경감·반사',fang:'상대 후열 공격 가능',arrow:'원거리 견제',
    pin:'원거리 견제',riposte:'피격 경감과 반격',strike:'단일 대상 돌파',veil:'단일 대상 공격 회피',
    hit:'단일 대상 공격',guard:'자신이 받는 피해 경감'};

  function targetLabel(skill,role) {
    if(skill.mode==='taunt')return '적 전열 최대 2명';
    if(skill.mode==='wall')return '아군 전열 전체';
    if(skill.target==='self')return '자신';
    if(skill.target==='ally')return '아군 1명';
    if(skill.target==='front'&&role!==5)return '적 전열 우선 · 1명';
    return '전열·후열 적 1명';
  }

  function combinationsFor(skills) {
    return combinations.flatMap(pair=>{
      const first=skills.find(skill=>skill.mode===pair.first&&(!pair.requires||skill.id===pair.requires));
      const second=skills.find(skill=>skill.mode===pair.second);
      return first&&second?[{first,second,note:pair.note}]:[];
    });
  }

  function recommend(fighter, row=null) {
    const primary=[...(fighter.attributes??[])].sort((a,b)=>b.weight-a.weight||b.effective-a.effective).slice(0,2);
    const equipped=new Set(fighter.equipped??[]);
    const active=fighter.skills.filter(skill=>equipped.has(skill.id));
    const coverage=new Set(active.flatMap(skill=>skill.tags??[]));
    return fighter.skills.filter(skill=>known(skill,fighter.level)).map(skill=>{
      const attributes=skill.mode==='heal'?['sorcery','willpower']:[offenseByRole[fighter.role_id]];
      const attr=primary.find(value=>attributes.includes(value.key));
      const tags=skill.tags??[];
      const roleFit=(row==='front'&&tags.includes('전열 방어'))||(row==='back'&&
        tags.some(tag=>['후열 공격','회복','지원'].includes(tag)));
      const partner=combinationsFor([...active.filter(unit=>unit.id!==skill.id),skill])
        .find(pair=>pair.first.id===skill.id||pair.second.id===skill.id);
      const fit=benefits[skill.mode]??'역할 기본 무공';
      // Fixed-effect support may suit a row, but raising attributes does not amplify it.
      const statFit=attr&&skill.power>0;
      const missing=tags.find(tag=>!coverage.has(tag)&&['전열 방어','후열 공격','제어','회복','반격','지원'].includes(tag));
      const reason=roleFit? (row==='front'?'전열':'후열')+' 배치에서 '+fit:
        statFit? '주력 '+traitNames[attr.key]+' 활용 · '+fit:
        partner? (partner.first.id===skill.id?partner.second.name:partner.first.name)+'과 함께 활용':
        missing?'현재 장착에 '+missing+' 보완':fit;
      return {skill,reason,score:Number(roleFit)*5+Number(!!statFit)*4+Number(!!partner)*3+
        Number((skill.rank??0)>0)+Number(!!skill.secret)*2+Number(!!missing)*2};
    }).sort((a,b)=>b.score-a.score||qi(a.skill)-qi(b.skill)||a.skill.level-b.skill.level).slice(0,3);
  }

  function profile(formation, fighters) {
    const metrics={rear:0,protection:0,heal:0,control:0,qi:0};
    const byId=new Map(fighters.map(f=>[f.id,f]));
    for(const entry of formation){
      const fighter=byId.get(entry.id);
      if(!fighter)continue;
      const list=new Map(fighter.skills.map(skill=>[skill.id,skill]));
      for(const key of entry.skills){
        const skill=list.get(key);
        if(!skill)continue;
        const tags=skill.tags??[];
        metrics.rear+=Number(tags.includes('후열 공격')||(fighter.role_id===5&&skill.power>0&&skill.target==='front'));
        metrics.protection+=Number(['wall','ward','taunt','riposte','guard'].includes(skill.mode));
        metrics.heal+=Number(tags.includes('회복'));
        metrics.control+=Number(tags.includes('제어'));
        metrics.qi+=qi(skill);
      }
    }
    return metrics;
  }

  function comparison(before, after, availableFighters, heading='무공 변경 미리보기') {
    const current=profile(before,availableFighters), next=profile(after,availableFighters);
    const items=[['rear','후열 공격 기술'],['protection','보호·방어 기술'],['heal','회복 기술'],
      ['control','제어 기술'],['qi','전 기술 1회씩 내공 합계']];
    const changes=items.filter(([key])=>current[key]!==next[key]);
    const summary=changes.map(([key,label])=>label+' '+(next[key]>current[key]?'증가':'감소')).join(' · ');
    return `<div class="martial-preview"><h3>${escape(heading)}</h3>
      <dl>${items.map(([key,label])=>`<dt>${label}</dt><dd>${current[key]} → ${next[key]}</dd>`).join('')}</dl>
      <p>${summary||'장착 기능과 내공 합계는 같아요.'}</p>
      <small>개인 라운드 전투의 기술 구성 기준입니다. 8·10인 단체전에서는 역할별 개인 기술과 문파 무공을 사용합니다.</small></div>`;
  }

  function slotAction(loadout, key, index, limit) {
    if(loadout.includes(key)||index<0||index>=limit||index>loadout.length)return loadout;
    const next=[...loadout];
    next[index]=key;
    return next;
  }

  const categories={attack:'공격',defense:'방어',control:'제어',support:'지원',survival:'생존',tactics:'전술'};
  const primary={
    hit:'attack',strike:'attack',arrow:'attack',fang:'attack', guard:'defense',
    wall:'defense',ward:'defense',riposte:'defense',taunt:'control',curse:'control',
    heal:'support',cleanse:'support',veil:'survival'
  };
  const roleLabels=['전열 방어','전열 돌파','원거리 화력','약화·보호','치유·정화','후열 침투'];
  const tacticalModes=['wall','taunt','fang','strike'];
  function category(skill) {
    if(skill.mode==='pin')return skill.tags?.includes('제어')?'control':'attack';
    return primary[skill.mode]??'tactics';
  }

  function tag(skill) {
    const key=category(skill);
    return `<span class="martial-tag martial-tag-${key}">${categories[key]}</span>`+
      (tacticalModes.includes(skill.mode)?' <span class="martial-tag martial-tag-tactics">전술</span>':'');
  }

  function filterBar(active, attribute) {
    return `<div class="martial-filters" role="group" aria-label="무공 역할">
      ${Object.entries({all:'전체',...categories}).map(([key,label])=>
        `<button type="button" ${attribute}="${key}" aria-pressed="${active===key}">${label}</button>`).join('')}
    </div>`;
  }

  function sortedSkills(skills, selected, level, active) {
    const order=skill=>selected.includes(skill.id)?0:!known(skill,level)?3:skill.secret?2:1;
    return skills.filter(skill=>active==='all'||category(skill)===active||
      (active==='tactics'&&tacticalModes.includes(skill.mode)))
      .sort((a,b)=>order(a)-order(b)||Number(!!a.secret)-Number(!!b.secret)||a.level-b.level);
  }

  function skillResources(skill) {
    return `내공 ${qi(skill)} · 재사용 ${skill.cooldown}라운드`;
  }

  function quickSummary(skill,role) {
    if (['wall','curse','ward','cleanse'].includes(skill.mode)&&skill.note)
      return skill.note.split(' · ').slice(0,skill.mode==='ward'?2:1).join(' · ');
    if (skill.mode==='pin'&&category(skill)==='control')return '원거리 피해 · 적의 다음 행동 취소';
    if (skill.power>0)return targetLabel(skill,role)+' · '+(skill.mode==='heal'?'회복':'공격')+
      ' ×'+Number(skill.power.toFixed(2));
    return benefits[skill.mode]??skill.note;
  }

  function duration(skill) {
    if(['guard','wall','riposte'].includes(skill.mode))return '시전 라운드';
    if(['taunt','curse','ward','veil'].includes(skill.mode))return '2라운드';
    if(skill.mode==='pin'&&category(skill)==='control')return '다음 행동까지 · 최대 2라운드';
    return '즉시';
  }

  const navigationMemory=new Map();
  function mount(root, initial, options) {
    const scope=options.scope??null;
    const saved=navigationMemory.get(initial.id);
    const base=JSON.stringify(initial.equipped);
    const compatible=saved?.scope===scope&&saved.base===base&&saved.loadout.every(id=>initial.skills.some(sk=>sk.id===id));
    let fighter=initial,loadout=compatible?[...saved.loadout]:[...fighter.equipped],slot=compatible?saved.slot:null;
    const prefs={family:saved?.family??'all',filter:saved?.filter??'all',availability:saved?.availability??'all'};
    let message='',undo=null;
    const details=new Set(saved?.details??[]);
    const rememberNavigation=()=>navigationMemory.set(fighter.id,{scope,base:JSON.stringify(fighter.equipped),loadout:[...loadout],slot,...prefs,details:[...details]});
    const get=id=>fighter.skills.find(skill=>skill.id===id);
    const persisted=()=>JSON.stringify(fighter.equipped)===JSON.stringify(loadout);
    const canWrite=()=>!options.locked;
    const learnable=skill=>known(skill,fighter.level);
    const overflow=()=>Math.max(0,loadout.length-fighter.slots);
    const findFocus=key=>[...root.querySelectorAll('[data-arts-focus]')].find(node=>node.dataset.artsFocus===key);
    const toggleSkill=key=>{
      const skill=get(key);
      if(!skill||!learnable(skill)||!canWrite())return;
      const index=loadout.indexOf(key);
      if(index>=0)loadout.splice(index,1);
      else if(slot!==null&&slot<loadout.length)loadout=slotAction(loadout,key,slot,fighter.slots);
      else loadout.push(key);
      slot=null;
      message='';
    };

    function card(skill) {
      const id=escape(skill.id), acquired=learnable(skill), inSlot=loadout.includes(skill.id);
      const saved=fighter.equipped.includes(skill.id);
      const status=inSlot?(saved?'장착 중':'장착 예정'):saved?'해제 예정':'장착 가능';
      const state=acquired?status:`잠김 · Lv.${skill.level} 자동 해금 · 현재 Lv.${fighter.level}`;
      const trainLabel=skill.rank>=3?'최대 숙련':fighter.points?'숙련도 올리기':'포인트 부족';
      const pair=combinationsFor(fighter.skills.filter(learnable)).find(pair=>pair.first.id===skill.id||pair.second.id===skill.id);
      const open=details.has(id)?' open':'';
      return `<article class="martial-card ${inSlot?'martial-equipped':''} ${acquired?'':'martial-locked'}">
        <header><div>${tag(skill)} <b>${escape(skill.name)}</b>${skill.secret?' <small class="martial-secret">비전</small>':''}</div>
          <small>숙련 ${skill.rank}/3</small></header>
        ${acquired?`<p class="martial-effect">${escape(quickSummary(skill,fighter.role_id))}</p>`:''}
        <div class="martial-card-line"><small>${skillResources(skill)}</small>
          <small class="${inSlot?'martial-equipped-label':acquired?'martial-known':'martial-locked-label'}">${state}</small></div>
        ${acquired?`<div class="martial-item-actions">
          <button type="button" data-arts="equip" data-id="${id}" data-arts-focus="skill-${id}"
            ${canWrite()?'':'disabled'} aria-pressed="${inSlot}">${inSlot?'장착 해제':'장착'}</button>
          <button type="button" class="martial-train" data-arts="train" data-id="${id}"
            data-arts-focus="train-${id}" ${fighter.points&&skill.rank<3&&canWrite()?'':'disabled'}>${trainLabel}</button></div>`:''}
        <details data-martial-detail="${id}"${open}><summary data-arts-focus="detail-${id}">상세 효과 보기</summary>
          <p>${escape(skill.note||quickSummary(skill,fighter.role_id))}</p>
          <p>${escape(targetLabel(skill,fighter.role_id))} · ${duration(skill)} · Lv.${skill.level} 해금</p>
          <p>숙련 단계별 내공 · ${Array.from({length:4},(_,rank)=>`${rank}단계 ${qi({...skill,qi:null,rank})}`).join(' / ')}</p>
          ${skill.next_qi!=null?`<p>다음 숙련 시 내공 ${qi(skill)} → ${skill.next_qi} · 무공 포인트 1점</p>`:''}
          ${skill.secret?' <p>개인 서사 전승으로 획득하는 비전 무공입니다.</p>':''}
          ${pair?`<p>함께 쓰기 · ${escape(pair.first.id===skill.id?pair.second.name:pair.first.name)}</p>`:''}
        </details>
      </article>`;
    }

    function paint(focusKey, preservePosition=false) {
      rememberNavigation();
      const anchor=preservePosition?findFocus(focusKey):null;
      const previousTop=anchor?.getBoundingClientRect().top;
      const rows=sortedSkills(fighter.skills.filter(skill=>(prefs.family==='all'||familyOf(skill)===prefs.family)&&
        (prefs.availability==='all'||(learnable(skill)&&(prefs.availability==='known'||!loadout.includes(skill.id))))),
        loadout,fighter.level,prefs.filter);
      const recommendations=recommend(fighter,options.row);
      const pairs=combinationsFor(loadout.map(get).filter(Boolean));
      const nextSlot=[5,10,15,20].find(level=>level>fighter.level);
      const usedQi=loadout.reduce((sum,id)=>sum+qi(get(id)),0);
      const availableSlots=Math.max(0,fighter.slots-loadout.length);
      const role=(options.row?(options.row==='front'?'전열 · ':'후열 · '):'')+roleLabels[fighter.role_id];
      root.innerHTML=`<h2>무공 수련</h2>
        <section class="martial-loadout"><dl class="martial-kpis">
          <div><dt>장착 무공</dt><dd>${loadout.length}/${fighter.slots}</dd></div>
          <div><dt>남은 무공 포인트</dt><dd>${fighter.points}점</dd></div>
          <div><dt>빈 슬롯</dt><dd>${availableSlots}개</dd></div>
          <div><dt>전투 역할</dt><dd>${role}</dd></div>
          <div><dt>내공 여유 <small>전 기술 1회 사용 기준</small></dt><dd>${fighter.max_qi==null?'—':fighter.max_qi-usedQi}</dd></div>
        </dl><div class="martial-head"><h3>현재 장착</h3>
          <small>${nextSlot?'다음 슬롯 Lv.'+nextSlot:'최대 슬롯'}</small></div>
          <ol class="martial-slots">${Array.from({length:fighter.slots},(_,index)=>{
            const skill=get(loadout[index]);
            return `<li><button type="button" data-arts="slot" data-index="${index}" data-arts-focus="slot-${index}"
              aria-pressed="${slot===index}" ${!skill||!canWrite()?'disabled':''}
              ${skill?`aria-label="${index+1}번 슬롯 ${escape(skill.name)} 교체 대상 선택"`:''}>
              <span>${skill?escape(skill.name):'빈 슬롯'}</span>${skill?tag(skill):''}</button>
              ${skill?`<button type="button" class="action-destructive" data-arts="remove" data-index="${index}"
                data-arts-focus="remove-${index}" aria-label="${escape(skill.name)} 장착 해제" ${canWrite()?'':'disabled'}>해제</button>`:''}</li>`;
          }).join('')}</ol>
          ${overflow()?`<p class="martial-shortage" role="alert">장착 슬롯을 ${overflow()}개 초과했습니다. 무공을 해제한 뒤 저장하세요.</p>
            <ul class="martial-overflow">${loadout.slice(fighter.slots).map(id=>
              `<li>${escape(get(id).name)} <button type="button" data-arts="equip" data-id="${escape(id)}">해제</button></li>`).join('')}</ul>`:''}
          ${slot!==null?`<p class="muted-copy">${slot+1}번 슬롯 교체 중 · 보유 무공에서 새 무공을 고르세요.</p>`:''}
          <p class="martial-status" role="status">${escape(message||(!canWrite()?'현재 단계에서는 무공을 변경할 수 없습니다.':persisted()?'저장된 장착 상태':'저장 전 변경 사항'))}</p>
        </section>
        <section><h3>보유 무공</h3><div class="martial-filters" role="group" aria-label="무공 계열">
          ${Object.entries({all:'전체 계열',ordinary:families[fighter.role_id]??'기본 무공',secret:'비전 전승'}).map(([key,label])=>
            `<button type="button" data-arts="family" data-id="${key}" data-arts-focus="${key}" aria-pressed="${prefs.family===key}">${label}</button>`).join('')}</div>
          ${filterBar(prefs.filter,'data-arts-filter')}
          <div class="martial-filters" role="group" aria-label="장착 상태">
            ${Object.entries({all:'모든 상태',known:'장착 가능만',unequipped:'미장착만'}).map(([key,label])=>
              `<button type="button" data-arts="availability" data-id="${key}" data-arts-focus="availability-${key}" aria-pressed="${prefs.availability===key}">${label}</button>`).join('')}
            <button type="button" data-arts="collapse" data-arts-focus="collapse">무공 상세 모두 접기</button></div>
          <div class="martial-cards">${rows.length?rows.map(card).join(''):'<p>이 조건에 맞는 무공이 없습니다.</p>'}</div></section>
        <div class="martial-save"><button id="save-skills" class="primary" type="button" data-arts="save"
          data-arts-focus="save" ${persisted()||!canWrite()||overflow()?'disabled':''}>장착 저장</button>
          ${undo?`<button type="button" data-arts="undo" data-arts-focus="undo">장착 변경 되돌리기</button>`:''}</div>
        <details class="martial-guide operation-disclosure" data-mode-disclosure ${typeof operationViewMode==='function'&&operationViewMode()==='detail'?'open':''}><summary>추천 무공</summary>
          ${recommendations.length?`<ol class="martial-recommendations">${recommendations.map(({skill,reason})=>
            `<li><b>${escape(skill.name)}</b><small>${escape(reason)}</small></li>`).join('')}</ol>`:'<p>해금된 무공이 없습니다.</p>'}</details>
        <details class="martial-guide operation-disclosure" data-mode-disclosure ${typeof operationViewMode==='function'&&operationViewMode()==='detail'?'open':''}><summary>연계 전술</summary>
          ${pairs.length?pairs.map(pair=>`<p><b>${escape(pair.first.name)} + ${escape(pair.second.name)}</b> · ${escape(pair.note)}</p>`).join(''):
            '<p>함께 활용할 수 있는 두 무공을 장착하면 전술 설명이 표시됩니다.</p>'}
          <small>기존 기술을 순서대로 사용하는 운용 예시입니다.</small></details>
        <details class="martial-guide operation-disclosure" data-mode-disclosure ${typeof operationViewMode==='function'&&operationViewMode()==='detail'?'open':''}><summary>해금과 무공 포인트 획득</summary>
          <ul><li>일반 무공은 레벨에 따라 자동 해금됩니다. 레벨이 오를 때 무공 포인트를 1점 얻습니다. <a href="#member-cultivation">성장 기록 보기</a></li>
          <li>전승받은 비전 무공은 <a href="#member-personal-story">개인 서사</a>에서 확인할 수 있습니다.</li>
          <li>숙련은 최대 3단계이며 단계마다 1점이 듭니다. 장착과 교체는 무료입니다.</li></ul></details>
        ${persisted()||overflow()?'':comparison([{id:fighter.id,skills:fighter.equipped}],[{id:fighter.id,skills:loadout}],[fighter])}`;
      const focus=findFocus(focusKey);
      const fallback=focus?.disabled?findFocus(focusKey?.replace('train-','detail-')):null;
      const restore=fallback||focus;
      restore?.focus({preventScroll:true});
      if(previousTop!=null&&restore)window.scrollBy(0,restore.getBoundingClientRect().top-previousTop);
    }

    root.addEventListener?.('toggle',event=>{const node=event.target;if(node.matches?.('[data-martial-detail]')){if(node.open)details.add(node.dataset.martialDetail);else details.delete(node.dataset.martialDetail);rememberNavigation();}},true);
    root.onclick=event=>{
      for(const detail of root.querySelectorAll('[data-martial-detail]')){
        const key=detail.dataset.martialDetail;
        if(detail.open)details.add(key);
        else details.delete(key);
      }
      const filterButton=event.target.closest('[data-arts-filter]');
      if(filterButton?.dataset.artsFilter){
        prefs.filter=filterButton.dataset.artsFilter;
        paint();
        root.querySelector?.(`[data-arts-filter="${prefs.filter}"]`)?.focus({preventScroll:true});
        return;
      }
      const button=event.target.closest('[data-arts]');
      if(!button||button.disabled)return;
      const {arts,id,index,artsFocus}=button.dataset;
      if(arts==='family')prefs.family=id;
      if(arts==='availability')prefs.availability=id;
      if(arts==='collapse')details.clear();
      if(arts==='slot')slot=slot===Number(index)?null:Number(index);
      if(arts==='equip'||arts==='remove'){
        undo={loadout:[...loadout],saved:false};
        if(arts==='equip')toggleSkill(id);
        else {loadout.splice(Number(index),1);slot=null;message='';}
      }
      if(arts==='undo'){
        if(!undo||!canWrite())return;
        const finish=detail=>{
          if(detail)fighter=detail;
          loadout=[...(detail?.equipped??undo.loadout)];undo=null;slot=null;
          message='최근 장착 변경을 되돌렸습니다.';paint('save');
        };
        if(undo.saved)options.save([...undo.loadout],finish);
        else finish();
        return;
      }
      if(arts==='save'){
        if(overflow()||!canWrite()||persisted())return;
        const previous=[...fighter.equipped];
        options.save([...loadout],detail=>{
          fighter=detail;loadout=[...detail.equipped];slot=null;undo={loadout:previous,saved:true};
          message='장착 저장 완료';paint('undo');
        });
        return;
      }
      if(arts==='train'){
        options.train(id,detail=>{fighter=detail;message=get(id).name+' 숙련도 상승';paint(artsFocus,true);});
        return;
      }
      paint(artsFocus);
    };
    paint();
  }

  return {mount,resetNavigation:()=>navigationMemory.clear(),comparison,profile,recommend,slotAction,combinationsFor,tag,filterBar,sortedSkills,skillResources,known};
})();
