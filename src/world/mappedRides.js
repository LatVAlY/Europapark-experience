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

export function mappedRides(group,tracks,all,ticks,clearance,street){
  const trains=[];
  const routes=circuits(tracks);
  clearance.prepare(routes);
  for(const route of routes){
    const {curve,name,wood,blue,silver,splash,low}=route;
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
    const supports=[];
    function foot(base,head,size){
      beam(base,footing(base,.56),size,size,0x908981);
      street.add(base.x,base.z,.6,size*.67);
      const neck=base.clone().lerp(head,Math.min(1,2.5/Math.max(1,head.y)));
      street.add(neck.x,neck.z,head.y,.26);
    }
    function steelSupport(a,u){
      const head=a.at(0,-.52),side=a.right.clone().setY(0).normalize();
      const spread=head.y>15?head.y*.19:0;
      const candidates=spread?[-spread,spread,0]:[0];
      for(const d of [2.8,4.5,6.5,9,12])candidates.push(-d,d);
      const placed=[];
      for(const x of candidates){
        if(placed.some(q=>q*x>=0))continue;
        const base=footing(head,0).addScaledVector(side,x);
        if(!clearance.ground(base.x,base.z)||!clearance.clear(base,head,route,u))continue;
        beam(base,head,.43,.43,0xaaaead,true);
        foot(base,head,.88);placed.push(x);
        if(!spread||!x||placed.length===2)break;
      }
      return placed.length>0;
    }
    let nextSupport=0;
    for(let i=0;i<n;i++){
      const a=frames[i],b=frames[(i+1)%n];
      if(name==='Schweizer Bobbahn'){
        // A banked U-channel, with its running surface continuous through turns.
        for(const x of [-1,1]){
          beam(a.at(x*1.18,.88),b.at(x*1.18,.88),.12,.12,0x969da4,true);
          beam(a.at(x*1.13,-.22),b.at(x*1.13,-.22),.12,.12,0x808995,true);
        }
      } else for(const side of [-1,1]){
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
      if(low||i<nextSupport||i>n-2)continue;
      if(!wood){
        if(steelSupport(a,i/n))nextSupport=i+stride;
        continue;
      }
      const posts=[-1.11,1.11].map(x=>a.at(x,-.55));
      const u=i/n;
      // Carry the trestle over roads and lower runs on a raised crosshead.
      // Keep the full upper lattice even when a ground column is impossible.
      const clear=(p,q)=>clearance.clear(p,q,route,u);
      const top=Math.min(...posts.map(p=>p.y));
      let base=posts.every(p=>clearance.ground(p.x,p.z))?0:4.8;
      while(base<top&&(!posts.every(p=>clear(footing(p,base),p))||
        !clear(footing(posts[0],base),footing(posts[1],base))))base+=1;
      if(base>=top)continue;
      nextSupport=i+stride;
      beam(a.at(-1.38,-.55),a.at(1.38,-.55),.26,.32,0x654733,false,a.up);
      supports.push({posts,u,base});
      for(const p of posts){
        beam(footing(p,base),p,.24,.24,0x886345);
        if(!base)foot(footing(p,0),p,.55);
      }
      if(base){
        const side=a.right.clone().setY(0).normalize();
        beam(footing(posts[0],base),footing(posts[1],base),.38,.42,0x68472c);
        posts.forEach((p,j)=>{
          const start=footing(p,base);
          for(let offset=0;offset<=9;offset++){
            const joint=start.clone().addScaledVector(side,j?offset:-offset),end=footing(joint,0);
            if(!clearance.ground(end.x,end.z)||!clear(start,joint)||!clear(joint,end))continue;
            beam(start,joint,.36,.38,0x68472c);
            beam(joint,end,.34,.34,0x765034);foot(end,joint,.62);break;
          }
        });
      }
      for(let y=base+.6;y<top;y+=3.4){
        const left=footing(posts[0],y),right=footing(posts[1],y);
        if(clearance.clear(left,right,route,u))beam(left,right,.17,.16,0x64462f);
      }
    }
    supports.forEach(({posts,u,base},i)=>posts.forEach((a,j)=>{
      const next=supports[(i+1)%supports.length],b=next.posts[j];
      if(wrap(next.u-u)*length>10)return;
      const brace=(p,q,color)=>{
        if(clearance.clear(p,q,route,u))beam(p,q,.16,.17,color);
      };
      for(let y=Math.max(base,next.base)+.55;y<Math.min(a.y,b.y);y+=3.4){
        brace(footing(a,y),footing(b,y),0x9b7758);
        const top=Math.min(y+3.4,a.y,b.y);
        if(top-y>.65){
          brace(footing(a,y),footing(b,top),0x765034);
          brace(footing(b,y),footing(a,top),0x88664a);
        }
      }
    }));
    if(name==='Schweizer Bobbahn'){
      const profile=[[-1.18,.88],[-1.15,.42],[-1.05,.14],[-.83,-.06],[-.57,-.16],[0,-.2],[.57,-.16],[.83,-.06],[1.05,.14],[1.15,.42],[1.18,.88]];
      const vertices=[],indices=[],w=profile.length;
      frames.forEach((f,i)=>profile.forEach(([x,y],j)=>{
        vertices.push(...f.at(x,y).toArray());
        if(j===0)return;
        const a=i*w+j,b=((i+1)%n)*w+j;
        indices.push(a-1,a,b,b,b-1,a-1);
      }));
      const channel=new T.BufferGeometry();
      channel.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      channel.setIndex(indices);channel.computeVertexNormals();
      const mesh=new T.Mesh(channel,new T.MeshStandardMaterial({color:0xc2c9ce,metalness:.45,roughness:.36,side:T.DoubleSide}));
      mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
    }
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
