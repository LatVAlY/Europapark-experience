// Run in the browser console after the mapped park loads. Tests the actual
// generated buildings and instance transforms, including seeded roof heights.
(() => {
 const {THREE:T,rust}=window.__park,c=rust.clearance,bad=[],tracks=[];
 const m=new T.Matrix4(),v=new T.Vector3();
 let legs=0;
 for(const o of rust.group.children){
 if(!o.isInstancedMesh||!o.name.startsWith('Circuit ')||o.geometry.type!=='CylinderGeometry')continue;
 for(let i=0;i<o.count;i++){
 o.getMatrixAt(i,m);
 const e=m.elements;
 if(Math.hypot(e[0],e[1],e[2])<.4)continue;
 legs++;
 for(let j=0;j<=60;j++){
 v.set(0,j/60-.5,0).applyMatrix4(m);
 const h=c.roof(v.x,v.z,.5)
 if(h&&v.y<h){bad.push(o.name);break}
 if(v.y<.5&&rust.surface(v.x,v.z)===2){bad.push('road '+o.name);break}
 if(j<53)for(const rail of c.rails.get(Math.floor(v.x/8)*4096+Math.floor(v.z/8))||[]){
 if(Math.hypot(rail.x-v.x,rail.z-v.z)<1.2&&v.y>=rail.y&&v.y<rail.y+2.6){tracks.push(o.name);j=61;break}
 }
 }
 }
 }
 const routes=new Set(),results=[];
 for(let entries of c.rails.values())for(const {route} of entries)routes.add(route);
 for(let {name,low,curve} of routes){
 if(low)continue;
 let min=Infinity,at=null;
 for(let i=0;i<curve.getLength()*3;i++){
 const v=curve.getPointAt(i/(curve.getLength()*3)),roof=c.roof(v.x,v.z,2);
 if(roof&&v.y-roof<min){min=v.y-roof;at=v.toArray().map(Math.round)}
 }
 results.push([name,min.toFixed(2),at])
 }
 console.table(results.map(([ride,margin,location])=>({ride,margin,location})));
 if(!legs||bad.length||tracks.length||results.length!==16||results.some(([,margin])=>!(Number(margin)>=2)))
   throw Error(JSON.stringify({legs,bad,tracks,results}));
 return {legs,elevatedRoutes:results.length};
})();
