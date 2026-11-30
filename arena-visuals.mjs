/* Presentation only. No rule or result is set by these helpers. */
const colors={fist:'#f8b272',sword:'#b3f6ee',cleave:'#ff866c',spear:'#8ce8d0',
  arrow:'#c9e6ff',darts:'#dbcaf7',pulse:'#b9a0ff',hex:'#d89eff',shield:'#f7db8c',
  formation:'#aad9ff',inner:'#edcd82',heal:'#9df4ae',cleanse:'#94ecff',
  taunt:'#ff8a72',bind:'#c7adff',stealth:'#b4a0dd',reflection:'#ffe097',miss:'#dddeda',breach:'#ff7669'};
const personal={hit:'fist',strike:'sword',sword:'sword',arrow:'arrow',pin:'bind',curse:'hex',
  mend:'heal',heal:'heal',taunt:'taunt',guard:'inner',veil:'stealth',fang:'darts',ambush:'stealth',
  riposte:'reflection',ward:'shield',wall:'formation',cleanse:'cleanse',link:'spear'};
const group={strike:'sword',arrow:'arrow',hex:'hex',heal:'heal',shield:'shield',
  taunt:'taunt',ambush:'stealth',trail:'stealth',link:'spear',breach:'breach',miss:'miss'};
const arts={rain:'arrow',poison:'darts',tiger:'cleave',swordlight:'sword',lotus:'formation',
  wall:'formation',turtle:'shield',reflect:'reflection',mercy:'heal',cleanse:'cleanse',
  medic:'heal',revive:'formation',net:'bind',silence:'pulse',fog:'hex',morale:'taunt',
  wing:'formation',wedge:'spear',withdraw:'formation',escort:'formation'};
const variants=[
  ['wall','taunt','guard','strike'],['hit','strike','guard','riposte'],
  ['arrow','arrow','guard','arrow'],['ward','curse','cleanse','arrow'],
  ['heal','ward','cleanse','heal'],['fang','veil','strike','fang']
];
const secrets=['wall','strike','arrow','curse','heal','fang'];
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function material({kind,skill,role,art}){
  const special=skill?.match(/^secret_(\d)$/), advanced=skill?.match(/^advanced_(\d)_(\d)$/);
  const base=special?secrets[Number(special[1])]:
    advanced?variants[Number(advanced[1])]?.[Number(advanced[2])]:skill;
  let key=art?arts[art]:personal[base]??group[kind];
  if(!art&&key==='sword'&&(role==='guard'||role===0))key='fist';
  if(!art&&advanced&&base==='strike'&&role===1)key='cleave';
  if(!art&&advanced&&base==='arrow'&&role===3)key='pulse';
  if(kind==='miss'||kind==='resist')key='miss';
  if(kind==='reflection')key='reflection';
  key??='pulse';
  return {key,color:colors[key],secret:Boolean(special||art),
    lunge:['fist','sword','cleave','spear','stealth','darts'].includes(key)&&kind!=='buff'};
}
export function preference(){
  try{const value=localStorage.getItem('moonpa:combat-visuals');
    if(['calm','standard','cinematic'].includes(value))return value;}catch{}
  return 'standard';
}
export function savePreference(value){
  try{localStorage.setItem('moonpa:combat-visuals',value);}catch{}
}
export function visualDuration({kind,key,secret},speed,level){
  if(!speed)return 0;
  const base=kind==='knockout'?780:secret?1320:key==='formation'?860:
    ['arrow','darts','bind'].includes(key)?440:['sword','fist','spear','miss'].includes(key)?330:650;
  if(level==='calm')return Math.round(base*.55/speed);
  return Math.round(secret||kind==='knockout'?base/Math.sqrt(speed):base/speed);
}

const terrainMoods={
  field:['#454f43','#8d8b6e','#34463c','#756745'],
  forest:['#233c3d','#658076','#1e382b','#515840'],
  mountain:['#394651','#8396a4','#3a4951','#6c5f58'],
  river:['#30505e','#78979e','#28464c','#6b715e'],
  gate:['#543d35','#aa886c','#545149','#715747'],
  gorge:['#593e36','#a5715d','#493630','#7f5949']
};
export function drawScenery(ctx,terrain){
  const [sky,haze,horizon,earth]=terrainMoods[terrain]??terrainMoods.field;
  const bg=ctx.createLinearGradient(0,0,0,430);
  for(const [stop,color] of [[0,sky],[.13,haze],[.26,horizon],[1,earth]])bg.addColorStop(stop,color);
  ctx.fillStyle=bg;ctx.fillRect(0,0,900,430);
  for(let layer=0;layer<3;layer++){
    ctx.fillStyle=['#18242332','#17292440','#14201e46'][layer];
    ctx.beginPath();ctx.moveTo(0,89);ctx.lineTo(0,63);
    for(let i=0;i<=30;i++){
      const ridge=(terrain==='mountain'||terrain==='gorge')?32:16;
      ctx.lineTo(i*30,61+layer*9-ridge*Math.sin(i*1.37+layer*1.7)**2);
    }
    ctx.lineTo(900,89);ctx.fill();
  }
  for(let i=0;i<35;i++){
    const x=i*29, y=75+i*13%9;
    if(terrain==='forest'){
      ctx.fillStyle='#192e27aa';ctx.beginPath();ctx.moveTo(x-10,y+5);ctx.lineTo(x,y-28-i%6);
      ctx.lineTo(x+12,y+5);ctx.fill();
    }else if(terrain==='gate'){
      ctx.fillStyle='#303039c0';ctx.fillRect(x,y-23-(i%4===0?8:0),29,23);
    }else if(terrain==='river'){
      ctx.fillStyle='#c7e4ea46';ctx.fillRect(x,y+3,18,1);
    }
  }
  ctx.strokeStyle='#f3dfad23';ctx.lineWidth=1;
  for(let x=-270;x<=1170;x+=80){
    ctx.beginPath();ctx.moveTo(450+(x-450)*.19,84);ctx.lineTo(x,430);ctx.stroke();
  }
  for(let i=1;i<=9;i++){
    const y=81+i*i*4.2;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(900,y);ctx.stroke();
  }
  for(const [x,color] of [[124,'#81e5b918'],[322,'#81e5b92a'],[578,'#fc907c24'],[776,'#fc907c16']]){
    ctx.fillStyle=color;ctx.strokeStyle=color;ctx.setLineDash([6,9]);
    ctx.beginPath();ctx.ellipse(x,239,92,133,0,0,2*Math.PI);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.ellipse(x,239,51,75,0,0,2*Math.PI);ctx.stroke();ctx.setLineDash([]);
  }
}

export function paintMaterial(ctx,{key,color},from,to,p,detail=1){
  const {x,y}=from,{x:tx,y:ty}=to, angle=Math.atan2(ty-y,tx-x);
  const line=(ax,ay,bx,by,width=2)=>{
    ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.lineWidth=width;ctx.stroke();
  };
  const ring=(cx,cy,r,a=0,b=2*Math.PI)=>{
    ctx.beginPath();ctx.arc(cx,cy,r,a,b);ctx.lineWidth=2;ctx.stroke();
  };
  ctx.save();ctx.strokeStyle=ctx.fillStyle=color;ctx.globalAlpha*=Math.max(0,1-p*.84);
  if(detail>1){ctx.shadowColor=color;ctx.shadowBlur=10;}
  if(['arrow','darts','spear'].includes(key)){
    const t=Math.min(1,p*2.25),px=x+(tx-x)*t,py=y+(ty-y)*t-(key==='arrow'?33*Math.sin(t*Math.PI):0);
    ctx.setLineDash(key==='darts'?[3,8]:[]);
    line(px-Math.cos(angle)*(key==='spear'?63:34),py-Math.sin(angle)*25,px,py,key==='spear'?4:2);
    ctx.setLineDash([]);
    if(t===1)ring(tx,ty,7+p*18);
  }else if(['sword','cleave','reflection'].includes(key)){
    const span=key==='cleave'?41:27;
    ring(tx,ty,11+p*span,angle-1.13,angle+1.2);
    line(tx-span,ty+span*.55,tx+span,ty-span*.55,key==='cleave'?5:2);
    if(key==='reflection')line(x,y,tx,ty,3);
  }else if(key==='stealth'||key==='hex'){
    for(let i=0;i<detail+2;i++){
      const a=angle+i*2.39;ctx.beginPath();
      ctx.ellipse(tx+Math.cos(a)*p*23,ty+Math.sin(a)*p*15,9+p*12,3+p*6,a,0,Math.PI*2);ctx.fill();
    }
    if(key==='hex')ring(tx,ty,15+p*18);
  }else if(['shield','formation','inner','heal','cleanse','bind'].includes(key)){
    if(key==='bind')ctx.setLineDash([3,4]);
    ring(tx,ty,13+p*21);ring(tx,ty,9+p*13,angle,angle+5);ctx.setLineDash([]);
    if(key==='formation'||key==='cleanse')line(x,y,tx,ty);
    for(let i=0;i<detail+3;i++){
      const a=i*2.39,r=10+i*2;
      ctx.fillRect(tx+Math.cos(a)*r,ty+Math.sin(a)*r-p*28,2,3);
    }
  }else if(key==='taunt'||key==='breach'){
    ring(x,y,9+p*50);
    ctx.setLineDash([4,6]);line(tx,ty,x,y,3);ctx.setLineDash([]);
    const head=key==='taunt'?from:to, a=key==='taunt'?angle+Math.PI:angle;
    for(const offset of [-.45,.45])line(head.x,head.y,head.x-13*Math.cos(a+offset),head.y-13*Math.sin(a+offset));
  }else{
    if(key==='pulse')line(x,y,x+(tx-x)*p,y+(ty-y)*p,4);
    ring(tx,ty,6+p*31);
    for(let i=0;i<detail+3;i++){
      const a=i*2.39,r=5+p*(19+i);
      ctx.fillRect(tx+Math.cos(a)*r,ty+Math.sin(a)*r,3,3);
    }
  }
  ctx.restore();
}

export class BattleCamera {
  constructor(){this.reset();}
  reset(){
    this.hp=new Map();this.artCount=0;this.eventCount=0;this.firstDown=false;
    this.lastSeen=new Set();this.cue=null;this.ended=false;this.defeated=new Map();
  }
  start(game,now,level){
    this.reset();this.hp=new Map(game.units.map(u=>[u.id,u.hp]));
    this.show('개전','opening',null,now,740,level);
  }
  show(label,type,point,now,duration,level){
    if(level!=='calm')this.cue={label,type,point:point?{x:point.x,y:point.y}:null,at:now,duration};
  }
  read(game,now,level,speed){
    const duration=ms=>Math.round(ms/Math.sqrt(Math.max(1,speed)));
    const downs=game.units.filter(u=>this.hp.get(u.id)>0&&!u.hp);
    const heavy=game.units.find(u=>u.hp>0&&(this.hp.get(u.id)-u.hp)/u.max>=.24);
    for(const u of downs)this.defeated.set(u.id,now);
    this.hp=new Map(game.units.map(u=>[u.id,u.hp]));
    const art=game.artEvents.slice(this.artCount)[0];
    const collapse=game.milestones.slice(this.eventCount).find(row=>row.type==='break');
    this.artCount=game.artEvents.length;this.eventCount=game.milestones.length;
    const sides=[0,1].map(side=>game.units.filter(u=>u.side===side&&u.hp));
    const last=sides.find((side,index)=>side.length===1&&game.initial[index]>1&&!this.lastSeen.has(index));
    if(last)this.lastSeen.add(last[0].side);
    const first=!this.firstDown&&downs[0];
    if(first)this.firstDown=true;
    if(game.finished&&!this.ended){
      this.ended=true;
      this.show(game.winner===-1?'무승부':game.winner===0?'아군 승리':'아군 패배','result',null,now,duration(1750),level);
    }else if(art){
      const n=art.points.length;
      const point=n?{x:art.points.reduce((sum,p)=>sum+p.x,0)/n,y:art.points.reduce((sum,p)=>sum+p.y,0)/n}:null;
      this.show(art.sect+' · '+art.name,'art',point,now,duration(1320),level);
    }else if(first)this.show(first.name+' · 첫 전투불능','down',first,now,duration(780),level);
    else if(collapse)this.show((collapse.side===0?'아군':'적군')+' 전열 붕괴','collapse',
      {x:game.fronts[collapse.side]?.x??450,y:225},now,duration(790),level);
    else if(!this.cue||now-this.cue.at>this.cue.duration){
      if(last)this.show(last[0].name+' · 마지막 생존자','last',last[0],now,duration(740),level);
      else if(heavy)this.show(heavy.name+' · 큰 피해','heavy',heavy,now,duration(610),level);
    }
  }
  pace(now,level){
    if(level==='calm'||!this.cue)return 1;
    const {type,at}=this.cue, hold=type==='art'?300:type==='down'?160:type==='collapse'?135:0;
    return now-at<hold?(level==='cinematic'?.25:.56):1;
  }
  frame(now,level){
    const cue=this.cue, ratio=cue?(now-cue.at)/cue.duration:1;
    if(level==='calm'||!cue||ratio>=1)return {zoom:1,x:450,y:215,active:null};
    const push=Math.sin(Math.PI*clamp(ratio*1.14,0,1));
    return {zoom:cue.point?1+push*(level==='cinematic'?.16:.088):1,
      x:clamp(cue.point?.x??450,170,730),y:clamp(cue.point?.y??215,112,324),active:cue};
  }
}

// Track where infiltrators actually moved, including turns around terrain.
export class InfiltrationTrails {
  constructor(){this.trails=new Map();}
  reset(){this.trails.clear();}
  read(game){
    for(const unit of game.units){
      const flanking=['edge','cross','strike'].includes(unit.flank);
      const entering=unit.invasion&&!this.trails.has(unit.id);
      const active=unit.hp&&unit.role==='dash'&&unit.tauntUntil<=game.time&&
        (flanking||entering||unit.breachLane?.open);
      if(!active)continue;
      const prior=this.trails.get(unit.id);
      const start={x:unit.prevX,y:unit.prevY,at:game.time};
      const path=prior?.filter(point=>game.time-point.at<=1.5)??[];
      if(!path.length)path.push(start);
      const last=path.at(-1);
      if(Math.hypot(unit.x-last.x,unit.y-last.y)>=4)
        path.push({x:unit.x,y:unit.y,at:game.time});
      this.trails.set(unit.id,path);
    }
  }
  visible(time){
    return [...this.trails.values()].map(path=>path.filter(point=>time-point.at<=1.5))
      .filter(path=>path.length>=2);
  }
}

export function activeTaunts(game){
  const alive=new Map(game.units.filter(unit=>unit.hp>0).map(unit=>[unit.id,unit]));
  return [...alive.values()].flatMap(target=>{
    const guard=alive.get(target.tauntedBy);
    return target.tauntUntil>game.time&&guard?[{target,guard}]:[];
  });
}

export function openFrontLanes(game,side){
  return (game.lanes?.[side]??[]).filter(lane=>lane.open&&lane.units.length);
}
