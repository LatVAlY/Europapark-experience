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

// Walking and flyover views have their own OSM alignment. Test it independently.
import { readFileSync } from 'node:fs';
import { circuits } from '../src/world/circuits.js';
const map=JSON.parse(readFileSync(new URL('../src/assets/rust.json',import.meta.url)));
const routes=circuits(map.tracks);
assert.equal(routes.length,23);
assert.ok(routes.some(r=>r.splash),'missing lake circuit');
assert.equal(routes.filter(r=>r.wood||r.blue||r.silver).length,3);
for(const {curve,name,wood,blue,silver} of routes){
  assert.ok(curve.closed&&curve.getPoint(0).distanceTo(curve.getPoint(1))<.001,name);
  const pts=curve.points,n=pts.length;
  for(let i=0;i<n;i++){
    const a=pts[i],b=pts[(i+1)%n];
    assert.ok(a.distanceTo(b)<5,name+' discontinuity at '+i);
    if(!(wood||blue||silver))continue;
    for(let j=i+8;j<Math.min(n,i+n-8);j++){
      const c=pts[j];
      assert.ok(Math.hypot(a.x-c.x,a.z-c.z)>=2.6||Math.abs(a.y-c.y)>=4.4,name+' crossing '+i+' / '+j);
    }
  }
}
console.log(routes.length+' mapped circuits closed. Sampled train crossings passed.');

// Exercise the same post-layout solver against conservative test roof heights.
import { Clearance } from '../src/world/clearance.js';
const site=new Clearance((x,z)=>Math.abs(z-700)<2.5?2:1);
for(const [id,,p] of map.buildings)if(id!=='221049331')site.building(p,10);
site.prepare(routes);
let checked=0;
for(const {curve,name,low,blue,wood,silver} of routes){
  if(low)continue;
  checked++;
  const p=curve.points,n=p.length;
  for(const a of curve.getSpacedPoints(Math.ceil(curve.getLength()*3))){
    const roof=site.roof(a.x,a.z,2);
    if(roof)assert.ok(a.y>roof+2,name+' roof penetration at '+a.toArray());
  }
  for(let i=0;i<n;i++){
    const a=p[i];
    assert.ok(a.distanceTo(p[(i+1)%n])<5,name+' discontinuity after roof fit');
    if(!(wood||blue||silver||name==='Schweizer Bobbahn'))continue;
    for(let j=i+8;j<Math.min(n,i+n-8);j++){
      const b=p[j];
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=2.6||Math.abs(a.y-b.y)>=4.4,name+' crossing after roof fit');
    }
  }
}
assert.equal(site.ground(-76,-91),false,'Walliser Stuben');
assert.equal(site.ground(0,700),false,'road');
const bob=routes.find(r=>r.name==='Schweizer Bobbahn');
const q=bob.curve.getPointAt(.25);
assert.equal(site.clear(q.clone().setY(q.y-4),q.clone().setY(q.y+6),bob,.6),false,'support through lower track');
assert.equal(site.clear(new Vector3(-76,0,-91),new Vector3(-76,25,-91),bob,0),false,'support through restaurant');
console.log(checked+' elevated circuits checked against test roofs. Support collision probes passed.');
