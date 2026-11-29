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

  function mount(root, initial, options) {
    let fighter=initial, loadout=[...fighter.equipped], slot=loadout.length<fighter.slots?loadout.length:null;
    let family='ordinary', error='';
    const get=id=>fighter.skills.find(skill=>skill.id===id);
    const persisted=()=>JSON.stringify(fighter.equipped)===JSON.stringify(loadout);
    const canWrite=()=>!options.locked;
    const learnable=skill=>known(skill,fighter.level);
    const restoreFocus=key=>[...root.querySelectorAll('[data-arts-focus]')].find(node=>node.dataset.artsFocus===key)?.focus({preventScroll:true});
    const selectSkill=key=>{
      if(!get(key)||!learnable(get(key))||!canWrite())return;
      const index=slot??loadout.length;
      loadout=slotAction(loadout,key,index,fighter.slots);
      slot=loadout.length<fighter.slots?loadout.length:null;
      error='';
    };
    function card(skill) {
      const acquired=learnable(skill), inSlot=loadout.includes(skill.id), saved=fighter.equipped.includes(skill.id);
      const training=acquired&&skill.rank<3;
      const pair=combinationsFor(fighter.skills.filter(learnable)).find(pair=>pair.first.id===skill.id||pair.second.id===skill.id);
      const detail=skill.note||(skill.power>0?'기본 공격 배율 ×'+Number(skill.power.toFixed(2)):'지정한 대상에 효과를 부여합니다.');
      const open=slot===null&&loadout.length===fighter.slots;
      return `<article class="martial-card ${inSlot?'martial-equipped':''} ${acquired?'':'martial-locked'}">
        <header><b>${escape(skill.name)}</b><small>숙련 ${skill.rank}/3</small></header>
        <div class="martial-tags">${(skill.tags??[]).map(tag=>`<span>${escape(tag)}</span>`).join('')}</div>
        <p>${escape(targetLabel(skill,fighter.role_id))} · 내공 <b>${qi(skill)}</b>
          ${skill.power>0?` · ${skill.mode==='heal'?'회복':'공격'} ×${Number(skill.power.toFixed(2))}`:''}</p>
        <small class="${acquired?'martial-known':'martial-locked-label'}">${acquired?
          (inSlot?(saved?'✓ 장착 중':'✓ 장착 예정'):'✓ 습득'):'🔒 Lv.'+skill.level+' 자동 해금'}</small>
        <div class="controls">
          <button type="button" data-arts="equip" data-id="${escape(skill.id)}" data-arts-focus="skill-${escape(skill.id)}"
            ${!acquired||inSlot||!canWrite()||open?'disabled':''}>${inSlot?'장착 선택됨':'장착'}</button>
          ${training?`<button class="primary" type="button" data-arts="train" data-id="${escape(skill.id)}"
            ${fighter.points&&canWrite()?'':'disabled'}>1점 수련</button>`:''}
        </div>
        <details><summary>상세 효과</summary><p>${escape(detail)}</p>
          <p>재사용 대기 ${skill.cooldown}라운드 · ${skill.secret?'개인 서사 전승 및 ':''}Lv.${skill.level} 해금</p>
          <p>${skill.next_qi==null?'최대 숙련':`다음 숙련 · 내공 ${qi(skill)} → ${skill.next_qi} · 수련 포인트 1점`}</p>
          ${training&&!fighter.points?'<p class="martial-shortage">수련 포인트 1점 부족 · 레벨업으로 획득</p>':''}
          ${pair?`<p>함께 쓰기 · ${escape(pair.first.id===skill.id?pair.second.name:pair.first.name)}</p>`:''}
        </details>
      </article>`;
    }
    function paint(){
      const rows=fighter.skills.filter(skill=>familyOf(skill)===family);
      const recommendations=recommend(fighter,options.row);
      const pairs=combinationsFor(loadout.map(get).filter(Boolean));
      const nextSlot=[5,10,15,20].find(level=>level>fighter.level);
      const suffix=`<small>${nextSlot?'다음 슬롯 Lv.'+nextSlot:'최대 슬롯'}</small>`;
      root.innerHTML=`<h2>무공 수련</h2>
        <section class="martial-loadout"><div class="martial-head"><h3>장착 슬롯</h3>
          <span>${loadout.length}/${fighter.slots} · 수련 포인트 <b>${fighter.points}</b></span></div>
          <ol>${Array.from({length:fighter.slots},(_,index)=>{
            const skill=get(loadout[index]);
            return `<li><button type="button" data-arts="slot" data-index="${index}" data-arts-focus="slot-${index}"
              aria-pressed="${slot===index}" ${index>loadout.length||!canWrite()?'disabled':''}>
              <small>${index+1}</small> ${skill?escape(skill.name):'비어 있음'}</button>
              ${skill?`<button type="button" class="action-destructive" data-arts="remove" data-index="${index}"
                aria-label="${escape(skill.name)} 장착 해제" ${canWrite()?'':'disabled'}>해제</button>`:''}</li>`;
          }).join('')}</ol>
          ${suffix}${canWrite()?`<p class="muted-copy">${slot===null?'교체할 슬롯을 먼저 선택하세요.':'무공을 누르면 선택한 슬롯에 배치됩니다.'}</p>`:''}
          <p class="martial-status" role="status">${escape(error||(!canWrite()?'현재 단계에서는 무공을 변경할 수 없습니다.':persisted()?'저장된 장착 상태':'저장 전 변경 사항'))}</p>
          <button id="save-skills" class="primary" type="button" data-arts="save" ${persisted()||!canWrite()?'disabled':''}>장착 저장</button></section>
        <section><h3>이 문파원에게 추천</h3>
          ${recommendations.length?`<ol class="martial-recommendations">${recommendations.map(({skill,reason})=>
            `<li><b>${escape(skill.name)}</b><small>${escape(reason)}</small></li>`).join('')}</ol>`:'<p>해금된 무공이 없습니다.</p>'}</section>
        <section><h3>무공 계열</h3><div class="controls" role="group" aria-label="무공 계열">
          <button type="button" data-arts="family" data-id="ordinary" data-arts-focus="ordinary" aria-pressed="${family==='ordinary'}">${families[fighter.role_id]??'기본 무공'}</button>
          <button type="button" data-arts="family" data-id="secret" data-arts-focus="secret" aria-pressed="${family==='secret'}">비전 전승</button></div>
          <div class="martial-cards">${rows.length?rows.map(card).join(''):'<p>전승받은 비전 무공이 없습니다. 기존 전승 기록은 개인 서사에서 확인할 수 있습니다.</p>'}</div></section>
        <details class="martial-guide"${pairs.length?' open':''}><summary>연계 전술</summary>
          ${pairs.length?pairs.map(pair=>`<p><b>${escape(pair.first.name)} + ${escape(pair.second.name)}</b> · ${escape(pair.note)}</p>`).join(''):
            '<p>함께 활용할 수 있는 두 무공을 장착하면 전술 설명이 표시됩니다.</p>'}
          <small>기존 기술을 순서대로 사용하는 운용 예시입니다.</small></details>
        <details class="martial-guide"><summary>해금과 수련 포인트 획득</summary>
          <ul><li>일반 무공은 문파원 레벨에 따라 자동 해금됩니다. 레벨이 오를 때 수련 포인트를 1점 얻습니다. <a href="#member-cultivation">성장 기록 보기</a></li>
          <li>비전 무공은 과거 개인 서사 전승 보상입니다. 현재 전승 목록에는 기존에 획득한 무공이 표시됩니다. <a href="#member-personal-story">개인 서사 보기</a></li>
          <li>수련은 단계마다 1점이며 숙련은 최대 3단계입니다. 장착과 교체는 무료입니다.</li></ul></details>
        ${persisted()?'':comparison([{id:fighter.id,skills:fighter.equipped}],[{id:fighter.id,skills:loadout}],[fighter])}`;
    }
    root.onclick=event=>{
      const button=event.target.closest('[data-arts]');
      if(!button||button.disabled)return;
      const {arts,id,index,artsFocus}=button.dataset;
      if(arts==='family')family=id;
      if(arts==='slot')slot=Number(index);
      if(arts==='equip')selectSkill(id);
      if(arts==='remove'){loadout.splice(Number(index),1);slot=loadout.length;}
      if(arts==='save'){
        options.save([...loadout],detail=>{fighter=detail;loadout=[...detail.equipped];error='장착 저장 완료';paint();});
        return;
      }
      if(arts==='train'){
        options.train(id,detail=>{fighter=detail;error=get(id).name+' 수련 완료';paint();restoreFocus('skill-'+id);});
        return;
      }
      paint();
      if(artsFocus)restoreFocus(artsFocus);
    };
    paint();
  }

  return {mount,comparison,profile,recommend,slotAction,combinationsFor};
})();
