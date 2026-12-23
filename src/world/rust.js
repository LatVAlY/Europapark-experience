import {LITE,by} from '../core/lite.js';
import { Clearance } from './clearance.js';
import { mappedRides } from './mappedRides.js';
import { circuits } from './circuits.js';
import { farBegin, farDraw, farEnd, crowdParts } from '../rides/riders.js';
import { mapIndoor } from '../rides/interiors.js';
import { mapRides, mapFlats, starts, heights } from '../rides/onmap.js';
import * as T from 'three';
import data from '../assets/rust.json';
import lines from '../assets/lines.json';
import { gates, regionAt, line } from './rustMap.js';
import { Street } from './contact.js';
import { Batcher, mtx, rng, bake, VC_MAT, textPlane } from '../core/util.js';
import { M, col, roofMat, glow } from '../core/mats.js';
import { NIGHT_MATS } from './buildings.js';
import { waterMaterial } from './lake.js';
import { loadKit, Scatter, KIT } from './kit.js';
import { groundMaps, buildGround } from './ground.js';
import { buildTown } from './town.js';
import { plantKinds, buildGarden, JET_LIGHT } from './garden.js';
import { LAMPS } from '../core/lamplight.js';
import { settle, world, createMover } from './lives.js';

const vec=(x,z,y=0)=>new T.Vector3(x,y,z);
const mid=p=>p.reduce(([a,b],[x,z])=>[a+x/p.length,b+z/p.length],[0,0]);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const box=new T.BoxGeometry(),plane=new T.PlaneGeometry(),post=new T.CylinderGeometry(1,1,1,8);
const flat=new T.PlaneGeometry().rotateX(-Math.PI/2);
function polygon(points,tile=4){
  const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
  const g=new T.ShapeGeometry(shape);
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/tile,uv.getY(i)/tile);
  return g.rotateX(-Math.PI/2);
}
function surfaceGrid(){
  const cv=document.createElement('canvas');cv.width=2200;cv.height=3000;
  const g=cv.getContext('2d');g.setTransform(2,0,0,2,1400,1200);
  g.lineJoin=g.lineCap='round';
  function paint(p,color,w){
    line(g,p);g.strokeStyle=g.fillStyle=color;
    if(w){g.lineWidth=w;g.stroke();}else g.fill();
  }
  paint(data.boundary,'#004000');
  for(const p of data.water)paint(p,'#0000ff');
  for(const [p,w] of data.rivers)paint(p,'#0000ff',w);
  for(const p of data.paving)paint(p,'#00ff00');
  for(const p of data.roads)paint(p,'#00ff00',5);
  for(const [p,w] of data.paths)paint(p,'#00ff00',w);
  for(const [id,,p] of data.buildings)if(id!=='40403277')paint(p,'#ff0000');
  const pixels=g.getImageData(0,0,cv.width,cv.height).data,kind=new Uint8Array(pixels.length/4);cv.width=0;
  for(let i=0,o=0;o<kind.length;i+=4)kind[o++]=pixels[i]>128?4:pixels[i+2]>128?3:pixels[i+1]>128?2:pixels[i+1]>0?1:0;
  return (x,z)=>kind[Math.floor(2*x+1400)+2200*Math.floor(2*z+1200)]??0;
}

/* the broad forecourt between the French shops and the mill is missing from the survey */
data.paving.push([[-58,-153],[-37,-142],[-32,-137],[-49,-121],[-65,-133],[-65,-142],[-58,-153]]);
/* railway, monorail and boat circuits, surveyed as closed loops; the rafting channel is also dug into the ground */
for(const k in lines)if(k!=='Whale Adventures')data.tracks.push([k,lines[k]]);
data.rivers=[[lines['Fjord-Rafting'],5.8],[lines['Whale Adventures'],5.8]];
for(const p of data.paths)if(p[0].some(([x,z],i,a)=>i&&Math.hypot((x+a[i-1][0])/2+200,(z+a[i-1][1])/2-364)<6))p[2]=true;
export async function buildRust(scene,all,people,quality,agents,rides,flats){
  const group=new T.Group();scene.add(group);
  const b=new Batcher(),random=rng(981),street=new Street(),ticks=[],surface=surfaceGrid();
  const K=await loadKit(quality),scatter=new Scatter(group),maps=groundMaps(),clearance=new Clearance(surface),lights=[];
  plantKinds(scatter,K);
  {const c=crowdParts();if(c)for(let k=0;k<6;k++)scatter.kind('sitter'+k,[{to:70,parts:[{geo:c.geo[k+'.sit'],mat:c.mat,shadow:1}]}],1.4);}
  const pool=waterMaterial({flat:.7}),lakes=[];
  /* the point of a lake furthest from its shore */
  function heart(p){let b=null,d=-1;for(let i=0;i<4000;i++){const q=p[i%p.length],o=p[(i*7+3)%p.length],x=q[0]+(o[0]-q[0])*random(),z=q[1]+(o[1]-q[1])*random();if(surface(x,z)!==3)continue;let e=1e9;for(const [a,c] of p)e=Math.min(e,Math.hypot(a-x,c-z));if(e>d){d=e;b=[x,z];}}return b;}
  for(const p of data.water){
    const area=Math.abs(p.slice(1).reduce((n,[x,z],i)=>n+p[i][0]*z-p[i][1]*x,0))/2;
    const big=area>2500,m=new T.Mesh(polygon(p),big?waterMaterial({flat:2.6}):pool);if(big){const [x,z]=heart(p);lakes.push({m,x,z,R:Math.sqrt(area/Math.PI)*1.15+10,tod:-1});}m.position.y=-.25;m.userData.noWeather=m.userData.keep=true;m.name='water';group.add(m);
  }
  const parkPaths=[];
  for(const [p] of data.paths)for(let i=1;i<p.length;i++){const l=distance(p[i-1],p[i]);if(l>2)parkPaths.push([p[i-1],p[i],l]);}
  const iron=col(0x202826,.36,.52);
  const town=buildTown({group,K,scatter,data,regionAt,surface,clearance});
  // Geodesic Eurosat shell and observation tower over their recorded footprints.
  // Broad stone forecourt between the shops and the mill.
  const sphere=new T.IcosahedronGeometry(20.8,8);
  // Keep the outside shell reflective and substantial while allowing the
  // indoor coaster to read through it. The original solid shell hid the ride.
  const skin=new T.MeshStandardMaterial({color:0xaab4bd,metalness:.92,roughness:.3,flatShading:true,transparent:true,depthWrite:false,envMapIntensity:1.5});
  skin.userData.noWeather=true;skin.customProgramCacheKey=()=>'dome2';
  skin.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>','float facing=abs(dot(normal,normalize(vViewPosition)));diffuseColor.a=mix(.93,.40,smoothstep(.25,.98,facing));\n#include <opaque_fragment>');};
  const shell=new T.Mesh(sphere,skin);
  shell.position.set(-86,20,-161);shell.renderOrder=3;group.add(shell);
  group.add(Object.assign(new T.LineSegments(new T.WireframeGeometry(sphere),new T.LineBasicMaterial({color:0x3a4650,opacity:.55,transparent:true})),{name:'Eurosat seams'}));
  group.children.at(-1).scale.setScalar(1.002);
  group.children.at(-1).position.set(-86,20,-161);
  cabaret(group,b,ticks);
  street.add(-63.25,-152.65,5,.1,10,1.35,1.13);
  b.build(group);
  bake(group,{vertexColorKey:VC_MAT});
  const routes=circuits(data.tracks,starts,heights),reserve=[];
  clearance.prepare(routes);
  const used=mapRides({group,routes,all,rides,clearance,surface,lane:maps.lane,K});
  mappedRides(group,routes.filter(r=>!used.has(r)),all,ticks,clearance,street);
  const trains=rides.filter(r=>r.mapped).map(r=>({get pos(){return r.cars[Math.min(2,r.cars.length-1)].position;},get speed(){return r.sim.v;},wood:r.def.track==='wood'}));
  mapFlats({group,all,flats,surface,clearance,street,reserve});
  mapIndoor({group,all,rides,flats,K});
  const jets=[],benches=[],spots=settle({group,scatter,surface,maps,street,fronts:town.fronts,reserve,jets});
  const planted=buildGarden({springs:jets,benches,group,reserve,K,scatter,data,regionAt,surface,maps,clearance,street,fronts:town.fronts,flags:town.flags,lights});
  const ground=buildGround(group,K,maps,quality);scatter.build();
  const blocked=(x,z)=>{const s=surface(x,z);return s===0||s===3||s===4;};
  function snap(x,z){
    let best=Infinity,point;
    for(const [a,c,l] of parkPaths){
      const dx=c[0]-a[0],dz=c[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(l*l)));
      const q=vec(a[0]+u*dx,a[1]+u*dz),d=Math.hypot(q.x-x,q.z-z);
      if(d<best&&!blocked(q.x,q.z)&&!street.contact(q,null,.33,0)){best=d;point=q;}
    }
    return point;
  }
  for(const ride of all){
    const pos=gates[ride.id];
    ride.entrance=snap(...pos);
    ride.faceTo=vec(...pos);
    if(ride.entrance.distanceTo(ride.faceTo)<.2)ride.faceTo.x-=1;
  }
  // Friends chatting wherever there is room beside the flow of people.
  const chats=[];
  for(let tries=0;tries<9000&&chats.length<240;tries++){
    const [a,c]=parkPaths[Math.floor(random()*parkPaths.length)],t=random(),x=a[0]+(c[0]-a[0])*t+(random()-.5)*14,z=a[1]+(c[1]-a[1])*t+(random()-.5)*14;
    if(surface(x,z)!==2||maps.lane(x,z)||maps.at(maps.more,0,x,z)<150||street.contact(vec(x,z),null,1.3,0)||chats.some(q=>(q.x-x)**2+(q.z-z)**2<16))continue;
    const n=2+Math.floor(random()*2.6),turn=random()*6;for(let i=0;i<n;i++){const w=turn+i*6.283/n;chats.push({x:x+.8*Math.sin(w),z:z+.8*Math.cos(w),a:w+Math.PI,kid:random()<.16});}
  }
  const walkers=parkPaths.filter(([a,c,l])=>l>4&&maps.at(maps.more,0,(a[0]+c[0])/2,(a[1]+c[1])/2)>150).flatMap(([a,c,l])=>Array.from({length:Math.ceil(l/9)},()=>({
    a,c,l,u:random()*2,speed:.83+random()*.65,kid:random()<.18,offset:random()*2.6-1.3
  })));
  let mover=null;
  /* six pictures from just above the water, with the kit's plants and windows drawn for each direction in turn */
  function shoot(renderer,scene,l){
    const res=LITE?128:quality==='medium'?256:512,rt=l.rt??=new T.WebGLCubeRenderTarget(res,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),cam=l.cam??=new T.CubeCamera(.4,3000,rt),was=renderer.getRenderTarget(),shade=renderer.shadowMap.autoUpdate,hid=[];
    cam.position.set(l.x,.9,l.z);if(cam.coordinateSystem!==renderer.coordinateSystem){cam.coordinateSystem=renderer.coordinateSystem;cam.updateCoordinateSystem();}cam.updateMatrixWorld(true);
    group.traverse(o=>{if(o.visible&&(o.name==='water'||o.name==='blades')){o.visible=false;hid.push(o);}});renderer.shadowMap.autoUpdate=false;
    cam.children.forEach((c,i)=>{c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();scatter.update({position:cam.position,fov:60,projectionMatrix:c.projectionMatrix,matrixWorldInverse:c.matrixWorldInverse,getWorldDirection:v=>c.getWorldDirection(v)},true);rt.texture.generateMipmaps=i===5;renderer.setRenderTarget(rt,i);renderer.clear();renderer.render(scene,c);});
    renderer.setRenderTarget(was);renderer.shadowMap.autoUpdate=shade;for(const o of hid)o.visible=true;const u=l.m.material.uniforms;u.uProbe.value=rt.texture;u.uPc.value.set(l.x,.9,l.z,l.R);
  }
  function draw(v,x,z,d,t){
    return !!people?.draw(v,x,z,d,t);
  }
  function distant(v,i,x,z,h,moving,t){ farDraw(v.kid?4+i%2:i%4,x,z,h,moving?(t*v.speed*.72+i*.37)%1:-1,i*7+3,.95+(i%7)*.016); }
  return {trim(){maps.out=maps.more=maps.near=null;},group,trains,clearance,street,surface,blocked,snap,lights,scatter,spots,world:()=>world({surface,maps,street,spots,benches,all}),mirror(renderer,scene,tod,camera,dt){
    if(quality==='low')return;if(tod!==this.tod){this.tod=tod;this.still=0;}if((this.still+=dt)<.35)return;
    const l=lakes.filter(q=>q.tod!==tod&&Math.hypot(q.x-camera.position.x,q.z-camera.position.z)<q.R+190)[0];if(l){l.tod=tod;shoot(renderer,scene,l);scatter.update(camera,true);}
  },live(wx){mover=createMover({agents,people,surface,street,spots,wx});return mover;},planted,K,update(dt,t,camera){
    KIT.time.value+=dt;KIT.night.value=LAMPS.on.value;JET_LIGHT.value.setScalar(1-.86*KIT.night.value);scatter.update(camera);ground.userData.follow?.(camera);
    for(const tick of ticks)tick(dt,t);
    const eye=globalThis.__park?.film?.eye;people?.begin();farBegin();
    const near2=quality==='low'?0:LITE?by(0,225,121):1296,cut=LITE?by(0,4900,3000):camera.position.y>25?250000:22500;
    mover?.update(dt,t,camera,near2,cut,eye);
    chats.forEach((v,i)=>{
      const d=(camera.position.x-v.x)**2+(camera.position.z-v.z)**2;
      if(d>cut||eye&&(eye[0]-v.x)**2+(eye[2]-v.z)**2<5)return;
      if(d<near2&&people){people.live(v,5000+i,dt,0,v.a);if(draw(v,v.x,v.z,d,t))return;}
      distant(v,i,v.x,v.z,v.a,false,t);
    });
    walkers.forEach((v,i)=>{
      const {a,c,l}=v,talking=null;
      if(!talking)v.u=(v.u+dt*v.speed/l)%2;
      const u=1-Math.abs(1-v.u),dx=c[0]-a[0],dz=c[1]-a[1];
      const x=a[0]+u*dx-v.offset*dz/l,z=a[1]+u*dz+v.offset*dx/l;
      const d=(camera.position.x-x)**2+(camera.position.z-z)**2;
      if(d>cut||d<1.2||blocked(x,z)||eye&&(eye[0]-x)**2+(eye[2]-z)**2<7)return;
      const h=talking?Math.atan2(talking.x-x,talking.z-z):Math.atan2(dx,dz)+(v.u>1?Math.PI:0);
      if(d<near2&&people){people.live(v,i,dt,talking?0:v.speed,h);if(draw(v,x,z,d,t))return;}
      distant(v,i,x,z,h,!talking,t);
    });
    farEnd();
    people?.end();
  }};
}

// Red mill, marquee and illuminated lattice above the CanCan entrance.
function cabaret(group,b,ticks){
  const red=col(0x9e1520,.53),dark=col(0x441923,.49),brass=col(0xc39853,.35,.55);
  const bulbs=glow(0xffc578,1.3);NIGHT_MATS.push(bulbs);
  const frame=new T.Group();
  frame.position.set(-63.25,0,-152.65);frame.rotation.y=1.13;
  group.add(frame);
  const part=(parent,g,m,x,y,z)=>{
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o;
  };
  const beam=(parent,m,x,y,z,w,h,d)=>part(parent,new T.BoxGeometry(w,h,d),m,x,y,z);
  beam(frame,dark,0,3,-.25,10,6,1.4);
  for(let i=-1;i<=1;i++){
    const x=i*3;
    beam(frame,M.glass,x,1.53,.5,2.52,3,.12);
    beam(frame,brass,x,1.5,.63,.055,3,.07);
    for(const s of [-1,1])beam(frame,red,x+s*1.36,1.62,.65,.24,3.24,.27);
  }
  beam(frame,red,0,3.55,1.2,10.6,.5,2.55);
  beam(frame,brass,0,3.29,1.2,10.75,.09,2.6);
  beam(frame,red,0,5.7,.45,10.4,.28,.6);
  const label=textPlane('MOULIN ROUGE',9.9,1.48,{color:'#ffe7ac',bg:'#9d0b1c',border:'#d8a560',size:54});
  label.position.set(0,4.62,.68);frame.add(label);
  label.material.emissiveMap=label.material.map;label.material.emissive.set(0xffcf80);NIGHT_MATS.push(label.material);
  const dot=new T.SphereGeometry(.062,6,4);
  for(let i=-17;i<=17;i++)for(const [y,z] of [[3.52,2.5],[5.7,.79]])part(frame,dot,bulbs,i*.29,y,z);
  part(frame,new T.CylinderGeometry(1.7,2.5,6.6,32),red,0,9,-.35);
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10;
    const rib=beam(frame,dark,Math.sin(a)*2.1,9,Math.cos(a)*2.1-.35,.085,6.6,.1);
    rib.rotation.order='YXZ';rib.rotation.set(-.12,a,0);
  }
  for(const [h,r] of [[6,2.65],[7,2.48],[11.9,1.95],[12.35,2.06]])
    part(frame,new T.CylinderGeometry(r,r,.18,32),dark,0,h,-.35);
  part(frame,new T.ConeGeometry(2.15,2.7,24),red,0,13.8,-.35);
  const wheel=new T.Group();wheel.userData.keep=true;wheel.position.set(0,11.38,2.13);frame.add(wheel);
  part(wheel,new T.SphereGeometry(.43,12,8),brass,0,0,0);
  for(let i=0;i<4;i++){
    const blade=new T.Group();blade.rotation.z=i*Math.PI/2;wheel.add(blade);
    beam(blade,red,0,2.48,0,.19,4.96,.14);
    beam(blade,red,.87,3.08,0,.09,3.76,.12);
    for(let k=0;k<11;k++){
      beam(blade,red,.45,1.21+.37*k,0,.9,.09,.11);
      part(blade,dot,bulbs,0,1.21+.37*k,.09);
    }
  }
  ticks.push((dt,t)=>wheel.rotation.z=.68+t*.19);
  const gate=textPlane('EUROPA-PARK',12,2,{bg:'#173561',color:'#fff4c4',size:59});
  gate.position.set(-20.1,6.8,-312.5);gate.rotation.y=-2;group.add(gate);
  for(let i=0;i<2;i++){
    const x=-17-i*7,z=-320+i*15;
    b.add(new T.CylinderGeometry(1.7,2,13,12),M.plaster,mtx(x,6.5,z));
    b.add(new T.ConeGeometry(2.6,6,12),roofMat(0x354c6c),mtx(x,16,z));
    b.add(new T.SphereGeometry(.32,8,6),brass,mtx(x,19,z));
  }
}
