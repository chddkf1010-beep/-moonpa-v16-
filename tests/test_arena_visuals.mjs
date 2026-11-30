import assert from 'node:assert/strict';
import test from 'node:test';
import {Arena} from '../group-engine.mjs';
import {BattleCamera, material, visualDuration} from '../arena-visuals.mjs';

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
