import assert from 'node:assert/strict';
import test from 'node:test';
import {Arena} from '../group-engine.mjs';
import {BattleCamera, InfiltrationTrails, activeTaunts, openFrontLanes, material, visualDuration} from '../arena-visuals.mjs';

test('skill visual materials follow actual base kinds, upgrades and secrets',()=>{
  assert.equal(material({skill:'wall',kind:'buff'}).key,'formation');
  assert.equal(material({skill:'advanced_3_2',kind:'buff'}).key,'cleanse');
  assert.equal(material({skill:'advanced_2_1',kind:'damage'}).key,'arrow');
  assert.equal(material({skill:'secret_3',kind:'debuff'}).secret,true);
  assert.equal(material({skill:'ward',kind:'reflection'}).key,'reflection');
  const ordinary={key:'arrow'}, special={key:'sword',secret:true};
  assert.equal(visualDuration(ordinary,0,'standard'),0);
  assert.ok(visualDuration(ordinary,2,'standard')*2===visualDuration(ordinary,1,'standard'));
  assert.ok(visualDuration(special,2,'standard')*2>visualDuration(special,1,'standard'));
});

test('presentation reads 8v8 and 10v10 outcomes without altering the combat rules',()=>{
  for(const terrain of Object.keys(Arena.terrains))for(const mode of [8,10]){
    const config={mode,terrain,team:Arena.place(Arena.playerTeam('hold',mode),Arena.battlefield(terrain,mode)),
      captain:0,deputy:2,scenario:'attack',loadout:['arrow','curse','mend'],chosenArts:['lotus','cleanse']};
    const game=Arena.create(config), reference=Arena.create(config), camera=new BattleCamera();
    camera.start(game,0,'cinematic');
    for(let n=1;n<=500&&!game.finished;n++){
      Arena.tick(game);Arena.tick(reference);camera.read(game,n*130,'cinematic',2);
    }
    assert.ok(game.finished&&camera.ended);
    assert.equal(camera.cue.type,'result');
    assert.deepEqual(game,reference);
    assert.equal(camera.frame(camera.cue.at+400,'calm').zoom,1);
  }
});

test('battlefield overlays use occupied lanes, the forced target, and real movement samples',()=>{
  const guard={id:8,hp:20};
  const dash={id:0,role:'dash',hp:100,x:24,y:20,prevX:10,prevY:20,flank:'edge',tauntUntil:0};
  const lane={open:true,units:[8],y:140};
  const game={units:[guard,dash],time:1,lanes:[[],[lane,{open:true,units:[],y:260}]]};
  const trails=new InfiltrationTrails();
  assert.deepEqual(openFrontLanes(game,1),[lane]);
  trails.read(game);
  game.time=1.2;
  Object.assign(dash,{prevX:24,prevY:20,x:24,y:38});
  trails.read(game);
  assert.deepEqual(trails.visible(1.2)[0].map(({x,y})=>[x,y]),[[10,20],[24,20],[24,38]]);
  Object.assign(dash,{x:70,tauntedBy:8,tauntUntil:2.2});
  trails.read(game);
  assert.deepEqual(activeTaunts(game),[{target:dash,guard}]);
  assert.equal(trails.visible(1.2)[0].at(-1).x,24);
  guard.hp=0;
  assert.deepEqual(activeTaunts(game),[]);
  assert.deepEqual(trails.visible(3),[]);
  trails.reset();
  assert.deepEqual(trails.visible(1.2),[]);
});
