import { bake, VC_MAT } from '../core/util.js';
import * as T from 'three';
import { circuits } from './circuits.js';

const Y=new T.Vector3(0,1,0),box=new T.BoxGeometry(),tube=new T.CylinderGeometry(.5,.5,1,8);
const material=new T.MeshStandardMaterial({roughness:.72});
const metal=new T.MeshStandardMaterial({roughness:.34,metalness:.5});
const wrap=u=>u-Math.floor(u);

function frame(curve,u,bank){
  const pos=curve.getPointAt(wrap(u)),dir=curve.getTangentAt(wrap(u));
  const right=dir.clone().cross(Y).normalize();
  if(bank){
    const d=3/curve.getLength();
    const turn=curve.getTangentAt(wrap(u+d)).sub(curve.getTangentAt(wrap(u-d))).dot(right);
    right.applyAxisAngle(dir,Math.atan(turn*2.7)*.65);
  }
  const up=right.clone().cross(dir);
  return {pos,dir,right,up,at:(x,y)=>pos.clone().addScaledVector(right,x).addScaledVector(up,y)};
}

export function mappedRides(group,tracks,all,ticks){
  const trains=[];
  for(const {curve,name,wood,blue,silver,splash,low} of circuits(tracks)){
    const buckets=new Map(),length=curve.getLength(),bank=!splash&&!low;
    const steel=blue?0x1559ad:name.startsWith('Voltron')?0x343338:0xd3d5d4;
    const beam=(a,b,w,h,color,round=false,axis=null)=>{
      const dir=b.clone().sub(a),len=dir.length();
      if(len<.001)return;
      dir.normalize();
      const m=new T.Matrix4();
      if(axis){
        const normal=axis.clone().cross(dir).normalize();
        m.makeBasis(dir.clone().cross(normal),dir,normal);
      }else m.makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(Y,dir));
      m.scale(new T.Vector3(w,len+Math.min(.09,w*.55),h)).setPosition(a.clone().lerp(b,.5));
      const geo=round?tube:box;
      if(!buckets.has(geo))buckets.set(geo,[]);
      buckets.get(geo).push([m,color]);
    };
    const n=Math.ceil(length/(wood?1.05:1.35));
    const frames=Array.from({length:n},(_,i)=>frame(curve,i/n,bank));
    const stride=wood?3:8;
    const footing=(p,y)=>new T.Vector3(p.x,y,p.z);
    // Clear an opening through timber bents where another run passes underneath.
    const supports=[];
    function opening(head){
      let floor=0;
      for(const {pos} of frames){
        if(pos.y+3.3<head.y&&Math.abs(pos.x-head.x)<3&&Math.abs(pos.z-head.z)<3)
          floor=Math.max(floor,pos.y+3.25);
      }
      return floor;
    }
    for(let i=0;i<n;i++){
      const a=frames[i],b=frames[(i+1)%n];
      for(const side of [-1,1]){
        const x=side*.57;
        beam(a.at(x,0),b.at(x,0),.15,.15,wood?0xa9a59e:steel,true);
        if(wood||splash){
          beam(a.at(x,-.25),b.at(x,-.25),.34,.42,wood?0x835738:steel,false,a.right);
          const edge=side*(wood?1.16:1.42);
          beam(a.at(edge,-.31),b.at(edge,-.31),.46,.14,wood?0xad855d:steel,false,a.right);
          beam(a.at(edge,.75),b.at(edge,.75),.085,.085,wood?0xab835b:steel,false,a.right);
          if(i%2===0)beam(a.at(edge,-.36),a.at(edge,.75),.09,.09,wood?0x725039:steel);
        }
      }
      beam(a.at(-.84,-.13),a.at(.84,-.13),.17,.19,wood?0x71472e:steel,false,a.up);
      if(!wood&&!low)beam(a.at(0,-.38),b.at(0,-.38),.44,.5,steel,false,a.right);
      if(i%stride||low)continue;
      if(!wood){
        const head=a.at(0,-.5),spread=head.y>15?head.y*.19:0;
        for(const x of spread?[-spread,spread]:[0]){
          const base=footing(a.at(x,-.5),0);
          beam(base,head,.43,.43,0xaaaead,true);
          beam(base,footing(base,.63),.88,.88,0x908981);
        }
        continue;
      }
      beam(a.at(-1.38,-.55),a.at(1.38,-.55),.26,.32,0x654733,false,a.up);
      const posts=[-1.11,1.11].map(x=>a.at(x,-.55));
      const base=opening(a.pos);
      supports.push({posts,base});
      if(base)beam(footing(posts[0],base),footing(posts[1],base),.32,.36,0x68472c);
      for(const p of posts){
        beam(footing(p,base),p,.24,.24,0x886345);
        if(!base)beam(footing(p,0),footing(p,.52),.55,.55,0x999084);
      }
      for(let y=base+.6;y<Math.min(...posts.map(p=>p.y));y+=3.4)
        beam(footing(posts[0],y),footing(posts[1],y),.17,.16,0x64462f);
    }
    supports.forEach(({posts,base},i)=>posts.forEach((a,j)=>{
      const next=supports[(i+1)%supports.length],b=next.posts[j];
      for(let y=Math.max(base,next.base)+.55;y<Math.min(a.y,b.y);y+=3.4){
        beam(footing(a,y),footing(b,y),.16,.19,0x9b7758);
        const top=Math.min(y+3.4,a.y,b.y);
        if(top-y>.65){
          beam(footing(a,y),footing(b,top),.145,.145,0x765034);
          beam(footing(b,y),footing(a,top),.145,.145,0x88664a);
        }
      }
    }));
    for(const [geo,list] of buckets){
      const mesh=new T.InstancedMesh(geo,geo===box?material:metal,list.length);
      list.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color));});
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.name='Circuit '+name;group.add(mesh);
    }
    if(wood||blue||silver){
      const ride=all.find(r=>r.id===(wood?'wodan':blue?'bluefire':'silverstar'));
      // Share geometry with the boardable train, keeping the mapped pose independent.
      const cars=ride.cars.map(source=>{
        const car=new T.Group();
        source.updateWorldMatrix(true,true);
        const inv=source.matrixWorld.clone().invert();
        source.traverseVisible(o=>{
          if(!o.isMesh||o.isSkinnedMesh)return;
          const part=new T.Mesh(o.geometry,o.material);
          part.applyMatrix4(inv.clone().multiply(o.matrixWorld));part.castShadow=true;car.add(part);
        });
        bake(car,{vertexColorKey:VC_MAT});group.add(car);return car;
      });
      const top=Math.max(...frames.map(f=>f.pos.y));
      let s=length*(wood?.43:blue?.76:.11),speed=6;
      const train={pos:cars[2].position,speed,wood};
      trains.push(train);
      ticks.push(dt=>{
        const p=curve.getPointAt(wrap(s/length));
        const u=wrap(s/length);
        const lift=(wood&&u>.37&&u<.43)||(silver&&u>.025&&u<.115);
        const target=lift?4.6:Math.sqrt(36+19.62*Math.max(0,top-p.y));
        speed=T.MathUtils.damp(speed,target,2,dt);s=(s+speed*dt)%length;train.speed=speed;
        cars.forEach((car,i)=>{
          const f=frame(curve,(s-i*ride.carGap)/length,true);
          car.position.copy(f.pos);
          car.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(f.right,f.up,f.dir.negate()));
        });
      });
    }
  }
  return trains;
}
