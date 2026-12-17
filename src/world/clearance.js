// Plan-space broad phase for building footprints and closely sampled running lines.
const cell=(x,z)=>Math.floor(x/8)*4096+Math.floor(z/8);
function insert(map,item,x0,z0,x1,z1){
  for(let i=Math.floor(x0/8);i<=Math.floor(x1/8);i++)
    for(let j=Math.floor(z0/8);j<=Math.floor(z1/8);j++){
      const key=i*4096+j;
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(item);
    }
}
function nearPolygon(p,x,z,r){
  let inside=false;
  for(let i=1;i<p.length;i++){
    const [a,b]=p[i-1],[c,d]=p[i],u=c-a,v=d-b;
    if((b>z)!==(d>z)&&x<a+u*(z-b)/v)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
    if((a+t*u-x)**2+(b+t*v-z)**2<=r*r)return true;
  }
  return inside;
}

export class Clearance {
  roofs=new Map();
  rails=new Map();
  constructor(surface){this.surface=surface;}
  building(p,h){
    const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);
    insert(this.roofs,{p,h},Math.min(...xs)-5,Math.min(...zs)-5,Math.max(...xs)+5,Math.max(...zs)+5);
  }
  roof(x,z,r){
    let y=0;
    for(const b of this.roofs.get(cell(x,z))||[])
      if(b.h>y&&nearPolygon(b.p,x,z,r))y=b.h;
    return y;
  }
  prepare(routes){
    for(const route of routes){
      if(!route.low)this.lift(route);
      const {curve}=route;
      const n=Math.ceil(curve.getLength()/.48);
      for(let i=0;i<n;i++){
        const {x,y,z}=curve.getPointAt(i/n);
        insert(this.rails,{x,y,z,route,u:i/n},x-2.5,z-2.5,x+2.5,z+2.5);
      }
    }
  }
  lift({curve,name,wood,blue,silver}){
    const p=curve.points,n=p.length,original=p.map(q=>q.y);
    // Keep the crossing order of the animated trains. The Bobbahn spirals
    // have overlapping plan coordinates, with each lap on a separate level.
    const crossings=[];
    if(wood||blue||silver||name==='Schweizer Bobbahn'){
      for(let i=0;i<n;i++)for(let j=i+8;j<Math.min(n,i+n-8);j++){
        if((p[i].x-p[j].x)**2+(p[i].z-p[j].z)**2> (name==='Schweizer Bobbahn'?3.5:2.6)**2)continue;
        const above=name==='Schweizer Bobbahn'?j/n<.33||i/n>.30||j/n>.85:original[i]>original[j];
        crossings.push(above?[i,j]:[j,i]);
      }
    }
    const floor=p.map(({x,z})=>this.roof(x,z,3.8));
    // Raise a smooth neighbourhood on either side of each obstruction, including
    // across the start seam. Preserve the surveyed horizontal coordinates.
    for(let pass=0;pass<12;pass++){
      const target=floor.map((h,i)=>h?Math.max(h+2.4,p[i].y):p[i].y);
      for(const [top,bottom] of crossings)target[top]=Math.max(target[top],p[bottom].y+4.8);
      let changed=false;
      for(let i=0;i<n;i++){
        const delta=target[i]-p[i].y;
        if(delta<.003)continue;
        changed=true;
        const radius=Math.min(Math.floor(n/2),26);
        for(let j=-radius;j<=radius;j++){
          const q=p[(i+j+n)%n];
          q.y=Math.max(q.y,target[i]-.95*(Math.sqrt(16+j*j)-4));
        }
      }
      if(!changed)break;
    }
    // Soften the joins in the lower envelope without reducing clearance.
    for(let k=0;k<4;k++){
      const h=p.map(o=>o.y);
      p.forEach((v,i)=>v.y=Math.max(v.y,(h[(i+n-1)%n]+2*h[i]+h[(i+1)%n])/4));
    }
    for(const [top,bottom] of crossings)p[top].y=Math.max(p[top].y,p[bottom].y+4.7);
    curve.updateArcLengths();
  }
  ground(x,z){
    if(this.roof(x,z,1.35))return false;
    for(const a of [-.85,0,.85])for(const b of [-.85,0,.85])
      if(this.surface(x+a,z+b)===2)return false;
    return true;
  }
  // Test along the entire member, including splayed legs and overhead headers.
  // Exempt only the few metres of its own running line at the attachment.
  clear(a,b,route,u){
    const n=Math.ceil(a.distanceTo(b)/.55);
    for(let i=0;i<=n;i++){
      const t=i/n,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,z=a.z+(b.z-a.z)*t;
      const roof=this.roof(x,z,1);if(roof&&y<roof+.35)return false;
      for(const v of this.rails.get(cell(x,z))||[]){
        if(y<v.y-1.15||y>v.y+3.45||(x-v.x)**2+(z-v.z)**2>2.05**2)continue;
        const d=Math.abs(u-v.u);
        if(v.route===route&&Math.min(d,1-d)*route.curve.getLength()<6)continue;
        return false;
      }
    }
    return true;
  }
}
