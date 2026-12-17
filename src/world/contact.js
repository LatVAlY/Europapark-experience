// Horizontal capsule contacts against local building footprints and street furniture.
const cell = (x,z) => Math.floor(x/8)*4096 + Math.floor(z/8);
export class Street {
  cells = new Map();
  add(x,z,height,radius,width=0,depth=0,yaw=0) {
    const shape = {x,z,height,radius,w:width/2,d:depth/2,c:Math.cos(yaw),s:Math.sin(yaw)};
    const span = Math.hypot(width,depth)/2 + radius + 1;
    for(let i=Math.floor((x-span)/8);i<=Math.floor((x+span)/8);i++)
      for(let j=Math.floor((z-span)/8);j<=Math.floor((z+span)/8);j++){
        const key=i*4096+j;
        if(!this.cells.has(key)) this.cells.set(key,[]);
        this.cells.get(key).push(shape);
      }
  }
  contact(p,velocity,radius,height) {
    const nearby=this.cells.get(cell(p.x,p.z));
    if(!nearby) return false;
    let hit=false;
    for(const o of nearby){
      if(height>o.height) continue;
      const dx=p.x-o.x, dz=p.z-o.z, u=dx*o.c-dz*o.s, v=dx*o.s+dz*o.c;
      let a=u-Math.max(-o.w,Math.min(o.w,u)), b=v-Math.max(-o.d,Math.min(o.d,v));
      const distance=Math.hypot(a,b);
      let push=o.radius+radius-distance;
      if(push<=0) continue;
      if(!velocity) return true;
      if(distance>1e-7){ a/=distance; b/=distance; }
      else if(o.w-Math.abs(u)<o.d-Math.abs(v)){ a=Math.sign(u)||1; push+=o.w-Math.abs(u); }
      else { b=Math.sign(v)||1; push+=o.d-Math.abs(v); }
      const nx=a*o.c+b*o.s, nz=b*o.c-a*o.s;
      p.x+=nx*push; p.z+=nz*push;
      // Preserve tangential speed so a glancing impact slides along the wall.
      const inward=Math.min(0,velocity.x*nx+velocity.z*nz);
      velocity.x-=inward*nx; velocity.z-=inward*nz;
      hit=true;
    }
    return hit;
  }
}
export function move(player,dt,want,street,blocked,belt,wet){
  const {pos,vel}=player;
  const count=Math.ceil(dt*120);
  for(let i=0;i<count;i++){
    const h=dt/count, air=player.jy>0;
    const dx=want.x-vel.x,dz=want.z-vel.z;
    const accel=air?2.1:(want.lengthSq()===0?10:7.8)*(1-.32*wet);
    const scale=Math.min(1,accel*h/Math.max(.0001,Math.hypot(dx,dz)));
    vel.x+=dx*scale;vel.z+=dz*scale;
    player.land=Math.max(0,(player.land||0)-h);
    if(air || player.vy>0){
      player.jy+=player.vy*h-4.905*h*h;
      player.vy-=9.81*h;
      if(player.jy<=0){player.land=.22;player.jy=player.vy=0;}
    }
    const x=pos.x+h*vel.x,z=pos.z+h*(vel.z+belt(pos.x,pos.z));
    if(!blocked(x,pos.z))pos.x=x;else vel.x=0;
    if(!blocked(pos.x,z))pos.z=z;else vel.z=0;
    street.contact(pos,vel,.31,player.jy);
  }
}
