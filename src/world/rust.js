import { Clearance } from './clearance.js';
import { mappedRides } from './mappedRides.js';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import shrubURL from '../assets/shrub.glb?url';
import data from '../assets/rust.json';
import { gates, regionAt, line } from './rustMap.js';
import { Street } from './contact.js';
import { Batcher, mtx, rng, bake, VC_MAT, textPlane } from '../core/util.js';
import { M, col, roofMat, glow } from '../core/mats.js';
import { styleFacade, storefront, NIGHT_MATS } from './buildings.js';
import { instTrees } from './park.js';
import { waterMaterial } from './lake.js';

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
// Hip roof on a star-shaped footprint. An inset ring creates a ridge on long buildings.
function hipRoof(p,cx,cz,area){
  let span=Infinity,angle=0,longest=0;
  for(let i=1;i<p.length;i++){
    const [x,z]=p[i-1],dx=p[i][0]-x,dz=p[i][1]-z,w=Math.hypot(dx,dz);
    if(w<.01)continue;
    span=Math.min(span,Math.sign(area)*(dx*(cz-z)-dz*(cx-x))/w);
    if(w>longest){angle=Math.atan2(dz,dx);longest=w;}
  }
  if(span<1.6||span>16||longest>46)return null;
  const c=Math.cos(angle),s=Math.sin(angle),pos=[],uv=[],rise=Math.min(4,span*.72);
  function vertex([x,z],top){
    const u=(x-cx)*c+(z-cz)*s,v=(z-cz)*c-(x-cx)*s;
    const a=top?.56*u:1.034*u,b=top?.12*v:1.034*v;
    pos.push(cx+a*c-b*s,top?rise:0,cz+a*s+b*c);uv.push(a/3,b/3);
  }
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i];
    vertex(a,false);vertex(b,false);vertex(b,true);
    vertex(a,false);vertex(b,true);vertex(a,true);
    vertex(a,true);vertex(b,true);vertex([cx,cz],true);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(area>0)geo.setIndex(Array.from({length:pos.length/3},(_,i)=>i-i%3+2-i%3));
  geo.computeVertexNormals();return geo;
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
  for(const p of data.paving)paint(p,'#00ff00');
  for(const p of data.roads)paint(p,'#00ff00',5);
  for(const [p,w] of data.paths)paint(p,'#00ff00',w);
  for(const [id,,p] of data.buildings)if(id!=='40403277')paint(p,'#ff0000');
  const pixels=g.getImageData(0,0,cv.width,cv.height).data;
  return (x,z)=>{
    const i=4*(Math.floor(2*x+1400)+2200*Math.floor(2*z+1200));
    return pixels[i]>128?4:pixels[i+2]>128?3:pixels[i+1]>128?2:pixels[i+1]>0?1:0;
  };
}

export async function buildRust(scene,all,people,quality,agents){
  const group=new T.Group();scene.add(group);
  const b=new Batcher(),random=rng(981),street=new Street(),ticks=[],surface=surfaceGrid();
  const floor=(p,y,m)=>b.add(polygon(p),m,mtx(0,y,0));
  b.add(flat,M.grass,mtx(0,-.08,0,0,2600,1,2600));
  const water=waterMaterial({flat:.45}),asphalt=col(0x696963,.95);
  for(const p of data.water)floor(p,-.04,water);
  for(const p of data.parking)floor(p,-.033,asphalt);
  for(const p of data.paving)floor(p,-.012,M.cobble);
  const parkPaths=[];
  function lane(p,width,material,y){
    for(let i=1;i<p.length;i++){
      const a=p[i-1],c=p[i],length=distance(a,c);
      if(!length)continue;
      const yaw=Math.atan2(c[0]-a[0],c[1]-a[1]);
      const g=new T.PlaneGeometry(width,length+.12).rotateX(-Math.PI/2);
      const uv=g.attributes.uv;
      for(let j=0;j<4;j++)uv.setXY(j,uv.getX(j)*width/3,uv.getY(j)*(length+.12)/3);
      b.add(g,material,mtx((a[0]+c[0])/2,y,(a[1]+c[1])/2,yaw));
      b.add(new T.CircleGeometry(width/2,12).rotateX(-Math.PI/2),material,mtx(a[0],y-.003,a[1]));
      if(material===M.paving && length>2)parkPaths.push([a,c,length]);
    }
  }
  for(const p of data.roads)lane(p,5,asphalt,-.024);
  for(const [p,w,bridge] of data.paths){
    lane(p,w,M.paving,bridge?.035:random()*.005);
    if(bridge)for(let i=1;i<p.length;i++){
      const a=p[i-1],c=p[i],yaw=Math.atan2(c[0]-a[0],c[1]-a[1]);
      for(const side of [-1,1]){
        const x=(a[0]+c[0])/2+side*Math.cos(yaw)*w/2,z=(a[1]+c[1])/2-side*Math.sin(yaw)*w/2;
        b.add(box,M.darkMetal,mtx(x,.53,z,yaw,.08,1.04,distance(a,c)));
        street.add(x,z,1.04,.04,.08,distance(a,c),yaw);
      }
    }
  }
  const plants=[],lights=[],clearance=new Clearance(surface);
  const slate=roofMat(0x536071),stone=col(0xe1d5bc),iron=col(0x202826,.36,.52);
  const bulb=glow(0xffda93,1);NIGHT_MATS.push(bulb);
  for(const [id,name,p,height,levels,retail] of data.buildings){
    if(id==='221049331')continue;
    const [cx,cz]=mid(p),style=regionAt(cx,cz).style,variant=Math.floor(random()*4);
    const gate=id==='40403277',dome=id==='221049363';
    const footprint=Math.abs(p.slice(1).reduce((n,[x,z],i)=>n+p[i][0]*z-p[i][1]*x,0))/2;
    const sampledFloors=dome?2:Math.min(5,+levels|| (retail?2:1+Math.floor(random()*3)));
    // Tiny unlabelled outbuildings should not become three-storey towers.
    const floors=!levels&&!name&&footprint<24?1:sampledFloors;
    const h=gate?11:dome?6.4:parseFloat(height)||floors*3.2;
    const wall=styleFacade(style,variant),base=gate?5.4:0;
    const area=p.slice(1).reduce((n,[x,z],i)=>n+p[i][0]*z-p[i][1]*x,0);
    const roof=style==='french'||style==='english'?slate:roofMat([0xa5583f,0x76504a,0x566064][variant%3]);
    const hip=!gate&&!dome&&hipRoof(p,cx,cz,area);
    if(hip)hip.computeBoundingBox();
    const chimney=['french','german','italian'].includes(style)?1.5:0;
    clearance.building(p,h+Math.max(chimney,hip?hip.boundingBox.max.y:0)+.15);
    floor(p,h+.06,hip?M.darkWood:roof);
    if(hip)b.add(hip,roof,mtx(0,h+.075,0));
    for(let i=1;i<p.length;i++){
      const a=p[i-1],c=p[i],w=distance(a,c);if(w<.05)continue;
      const x=(a[0]+c[0])/2,z=(a[1]+c[1])/2;
      const yaw=Math.atan2(a[1]-c[1],c[0]-a[0])+(area>0?Math.PI:0);
      const local=(u,y,v,r=0,sx=1,sy=1,sz=1)=>mtx(x+u*Math.cos(yaw)+v*Math.sin(yaw),y,z-u*Math.sin(yaw)+v*Math.cos(yaw),yaw+r,sx,sy,sz);
      const g=plane.clone(),uv=g.attributes.uv,bays=Math.max(1,Math.round(w/3.2));
      for(let k=0;k<4;k++)uv.setXY(k,uv.getX(k)*bays,uv.getY(k)*floors);
      b.add(g,wall,local(0,(h+base)/2,0,0,w,h-base,1));
      b.add(box,stone,local(0,h-.09,0,0,w+.12,.23,.47));
      if(gate){
        if(w>5)b.add(post,M.stone,local(-w/2,2.7,0,0,.43,5.4,.43));
        continue;
      }
      if(w>3)b.add(box,M.stone,local(0,.23,0,0,w,.46,.17));
      if(w<5||w>38||dome)continue;
      if(retail && h>=3.2){
        storefront(b,local,style,w,0,floors,variant,(name||'Café').toUpperCase());
        for(const side of [-1,1]){
          const m=local(side*(w/2-.6),.32,.68);
          b.add(new T.CylinderGeometry(.42,.31,.64,10),col(0x894834),m);
          const pt=new T.Vector3().setFromMatrixPosition(m);
          plants.push([pt.x,.61,pt.z]);street.add(pt.x,pt.z,1.4,.39);
        }
      }
      if(style==='swiss'&&w>6&&floors>1){
        const y=h-h/floors+.25;
        b.add(box,M.darkWood,local(0,y,.49,0,w-.55,.16,1.08));
        b.add(box,M.darkWood,local(0,y+.87,1,0,w-.55,.11,.14));
        const count=Math.ceil((w-.65)/.24);
        for(let j=0;j<=count;j++)
          b.add(box,M.darkWood,local((j/count-.5)*(w-.65),y+.44,1,0,.105,.86,.09));
        for(const side of [-1,1]){
          b.add(box,M.darkWood,local(side*(w-.65)*.5,y+.86,.52,0,.12,.12,1));
          b.add(box,M.darkWood,local(side*(w-.65)*.5,y+.46,.12,0,.12,.85,.14));
        }
      }
      if(w>7){
        b.add(post,iron,local(w*.5-.16,h/2,.12,0,.066,h,.066));
        for(let level=1;level<floors;level++)
          b.add(box,stone,local(0,h*level/floors,0,0,w,.12,.28));
        if(style==='french'||style==='german'||style==='italian'){
          for(let j=0;j<bays;j++){
            const u=w*((j+.5)/bays-.5);
            b.add(box,stone,local(u,h-h/floors+.62,.12,0,1.52,.13,.36));
            if(j%2===0 && w>9){
              b.add(box,stone,local(u,h+.68,-.94,0,1,.48,.86));
              b.add(post,col(0x924530),local(u,h+1.14,-.94,0,.2,.56,.2));
              b.add(box,stone,local(u,h+.29,-.94,0,.86,.61,.72));
            }
          }
        }
      }
    }
  }
  // Geodesic Eurosat shell and observation tower over their recorded footprints.
  // Broad stone forecourt between the shops and the mill.
  floor([[-58,-153],[-37,-142],[-32,-137],[-49,-121],[-65,-133],[-65,-142]],-.008,M.paving);
  const sphere=new T.IcosahedronGeometry(20.8,8);
  // Keep the outside shell reflective and substantial while allowing the
  // indoor coaster to read through it. The original solid shell hid the ride.
  const shell=new T.Mesh(sphere,new T.MeshStandardMaterial({color:0xb8c3ce,metalness:.42,roughness:.28,flatShading:true,transparent:true,opacity:.2,depthWrite:false,side:T.DoubleSide}));
  shell.position.set(-86,20,-161);shell.renderOrder=3;group.add(shell);
  group.add(Object.assign(new T.LineSegments(new T.WireframeGeometry(sphere),new T.LineBasicMaterial({color:0x273b4d,opacity:.77,transparent:true})),{name:'Eurosat seams'}));
  group.children.at(-1).scale.setScalar(1.002);
  group.children.at(-1).position.set(-86,20,-161);
  b.add(post,M.white,mtx(-1,37,-118,0,1.45,74,1.45));
  b.add(post,M.gold,mtx(-1,74,-118,0,2.3,3,2.3));
  const cabin=new T.Group();group.add(cabin);
  for(const [y,m] of [[0,M.glass],[-1.42,M.white],[1.42,M.white]]){
    const part=new T.Mesh(new T.CylinderGeometry(5,5,y?.42:2.55,32),m);part.position.y=y;cabin.add(part);
  }
  ticks.push((dt,t)=>cabin.position.set(-1,32+28*Math.sin(t*.09),-118));
  cabaret(group,b,ticks);
  street.add(-63.25,-152.65,5,.1,10,1.35,1.13);
  const treeList={decid:[],conifer:[]};
  function tree(x,z){
    if(surface(x,z)!==1)return;
    treeList[random()<.22?'conifer':'decid'].push([x,z,.8+.6*random(),random()]);
    street.add(x,z,6,.22);
  }
  for(const [x,z] of data.trees)tree(x,z);
  for(const p of data.wood){
    const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);
    for(let x=Math.min(...xs);x<Math.max(...xs);x+=5)for(let z=Math.min(...zs);z<Math.max(...zs);z+=5){
      let inside=false;
      for(let i=1;i<p.length;i++){
        const [a,c]=p[i-1],[d,e]=p[i];
        if((c>z)!==(e>z)&&x<a+(d-a)*(z-c)/(e-c))inside=!inside;
      }
      if(inside)tree(x+random()*3,z+random()*3);
    }
  }
  for(const [p,w,,queue] of data.paths){
    if(queue||w<3)continue;
    let gap=0;
    for(let i=1;i<p.length;i++){
      const a=p[i-1],c=p[i],l=distance(a,c);if(!l)continue;
      for(;gap<l;gap+=23){
        const x=a[0]+((c[0]-a[0])*gap-(c[1]-a[1])*(w/2+.24))/l;
        const z=a[1]+((c[1]-a[1])*gap+(c[0]-a[0])*(w/2+.24))/l;
        if(surface(x,z)!==1)continue;
        b.add(post,iron,mtx(x,1.93,z,0,.071,3.86,.071));
        b.add(post,iron,mtx(x,.35,z,0,.155,.7,.155));
        b.add(new T.SphereGeometry(.26,8,6),bulb,mtx(x,4,z));
        b.add(new T.ConeGeometry(.37,.26,8),iron,mtx(x,4.35,z));
        street.add(x,z,4.5,.15);lights.push([x,z]);
      }
      gap-=l;
    }
  }
  b.build(group);
  bake(group,{vertexColorKey:VC_MAT});
  const trains=mappedRides(group,data.tracks,all,ticks,clearance,street);
  instTrees(group,treeList,ticks);
  if(plants.length && quality!=='low'){
    const model=await new GLTFLoader().loadAsync(shrubURL);
    const mesh=model.scene.getObjectByProperty('isMesh',true);
    const mat=new T.MeshStandardMaterial({map:mesh.material.map,alphaTest:.42,side:T.DoubleSide});
    const shrubs=new T.InstancedMesh(mesh.geometry,mat,plants.length);
    plants.forEach(([x,y,z],i)=>shrubs.setMatrixAt(i,mtx(x,y,z,random()*6,3.2,3,3.2)));
    shrubs.castShadow=shrubs.receiveShadow=true;group.add(shrubs);
  }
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
  // Four standing groups in the pedestrian plaza leave the centre aisle clear.
  const chats=[[-46,-148],[-51,-146],[-53,-151],[-59,-149]].flatMap(([x,z])=>
    [0,2.12,4.3].map(a=>({x:x+.88*Math.sin(a),z:z+.88*Math.cos(a),a:a+Math.PI,kid:random()<.16})));
  const walkers=parkPaths.filter(([a,c,l])=>l>6).flatMap(([a,c,l])=>Array.from({length:Math.ceil(l/7)},()=>({
    a,c,l,u:random(),speed:.83+random()*.65,kid:random()<.18,offset:random()*1.5-.75
  })));
  // Reuse guest identities and conversation state. Only offer people who were drawn.
  const available=agents.filter(a=>a.g&&!a.staff);
  const visitors=[...chats,...walkers];
  for(let i=0;i<Math.min(available.length,visitors.length);i++){
    visitors[i].guest=available[i];
    visitors[i].kid=!!available[i].kid;
  }
  const visible=[];
  function near(x,z){
    let best=null,range=2.4;
    for(const a of visible){
      const d=Math.hypot(x-a.px,z-a.pz);
      if(d<range){best=a;range=d;}
    }
    return best;
  }
  function draw(v,x,z,d,t){
    if(people.draw(v,x,z,d,t)&&v.guest){
      v.guest.px=x;v.guest.pz=z;visible.push(v.guest);
    }
  }
  return {group,trains,clearance,street,surface,blocked,snap,lights,near,update(dt,t,camera){
    for(const tick of ticks)tick(dt,t);
    if(!people)return;
    visible.length=0;people.begin();
    chats.forEach((v,i)=>{
      const d=(camera.position.x-v.x)**2+(camera.position.z-v.z)**2;
      if(d>2304||blocked(v.x,v.z))return;
      people.live(v,5000+i,dt,0,v.a);draw(v,v.x,v.z,d,t);
    });
    walkers.forEach((v,i)=>{
      const {a,c,l}=v;
      const talking=v.guest?.g?.talk;
      if(!talking)v.u=(v.u+dt*v.speed/l)%2;
      const u=1-Math.abs(1-v.u),dx=c[0]-a[0],dz=c[1]-a[1];
      const x=a[0]+u*dx-v.offset*dz/l,z=a[1]+u*dz+v.offset*dx/l;
      const d=(camera.position.x-x)**2+(camera.position.z-z)**2;
      if(d>2304||blocked(x,z))return;
      people.live(v,i,dt,talking?0:v.speed,talking?Math.atan2(talking.x-x,talking.z-z):Math.atan2(dx,dz)+(v.u>1?Math.PI:0));
      draw(v,x,z,d,t);
    });
    people.end();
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
