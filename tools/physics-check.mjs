import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Street, move} from '../src/world/contact.js';
import {Track} from '../src/rides/track.js';
import {RideSim} from '../src/rides/sim.js';
import {TRACK_RIDES} from '../src/rides/defs.js';

const street = new Street();
street.add(0,0,2,0,20,1,0);
street.add(0,-6,4,1);
for(const hz of [20,30,60,120]){
  const p={pos:new Vector3(0,0,2),vel:new Vector3(),jy:0,vy:0};
  for(let i=0;i<hz;i++) move(p,1/hz,new Vector3(2,0,-5),street,()=>false,()=>0,0);
  assert.ok(p.pos.x>1 && p.pos.z>=.809,'slide against wall');
  assert.ok(street.contact({x:.9,z:-6},null,.2,1),'camera collision');
  assert.ok(!street.contact({x:.9,z:-6},null,.2,5),'camera above obstacle');
}
for(const def of TRACK_RIDES){
  const track=new Track(def.layout(),{name:def.name});
  const times=[20,60].map(hz=>{
    const sim=new RideSim(track,def);
    sim.wait=0;
    for(let i=0;i<900*hz;i++){
      sim.step(1/hz);
      assert.ok(Number.isFinite(sim.s+sim.v+sim.a),def.id);
      if(sim.laps===1)return i/hz;
    }
    assert.fail('No completed lap for '+def.id);
  });
  assert.ok(Math.abs(times[0]-times[1])<.15,def.id+' frame rate drift '+times);
}
console.log(TRACK_RIDES.length+' track rides completed at 20 and 60 Hz. Street contacts passed.');
