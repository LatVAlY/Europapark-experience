import * as T from 'three';

// Assemble the plan first. OSM layers describe crossing order, never metres.
const LOST=[[-246,-161,'Pegasus'],[-89,450,'Atlantica'],[29,-177,'Volo da Vinci']]; /* unnamed in the survey */
export function circuits(tracks,starts={},profile=null){
  const rest=tracks.slice(),routes=[];
  while(rest.length){
    let [name,first]=rest.shift();const p=first.slice(),key=name;
    while(String(p[0])!==String(p.at(-1))){
      const end=String(p.at(-1));
      const i=rest.findIndex(([n,q])=>n===key&&(String(q[0])===end||String(q.at(-1))===end));
      if(i<0)break;
      const [,q]=rest.splice(i,1)[0];
      p.push(...(String(q[0])===end?q:q.slice().reverse()).slice(1));
    }
    if(String(p[0])!==String(p.at(-1)))continue; // sidings
    p.pop();
    if(!name)name=LOST.find(([x,z])=>Math.hypot(p[0][0]-x,p[0][1]-z)<3)?.[2]||'';
    const points=p.filter(([x,z],i)=>!i||x!==p[i-1][0]||z!==p[i-1][1]).map(([x,z])=>new T.Vector3(x,0,z));
    if(points.length<4)continue;
    const plan=new T.CatmullRomCurve3(points,true);
    plan.arcLengthDivisions=Math.max(500,points.length*6);
    const length=plan.getLength();
    if(length<45)continue;
    const wood=name.startsWith('WODAN'),blue=name.startsWith('blue'),silver=name==='Silver Star';
    const splash=name==='Atlantica';
    const low=/Old|Jim Knopf|Whales|Josefina|Silverstone|Fjord|EP-Express|Panoramabahn/.test(name);
    // Hand-shaped vertical profiles, indexed by horizontal chainage from each survey joint.
    const keys=wood?[[0,5],[28,14],[47,12],[132,4],[174,5],[221,19],[262,3],[293,14],[338,5],[397,40],[456,6],[482,12],[530,4],[576,18],[609,19],[638,19],[690,5],[711,9],[743,3],[791,18],[865,5],[911,3],[925,5]]:
      silver?[[0,6],[33,6],[139,73],[195,6],[288,47],[361,7],[448,42],[521,6],[590,30],[640,27],[706,6],[782,28],[876,6],[912,6],[966,35],[1030,6],[1095,18],[1165,5],[1220,11],[1270,6],[1317,6]]:
      blue?[[0,6],[9,9],[20,27],[54,5],[103,4],[145,18],[206,4],[278,4],[328,15],[372,6],[399,17],[415,20],[462,5],[504,14],[544,19],[596,14],[650,3],[680,3],[734,38],[799,5],[860,27],[922,4],[958,6]]:
      splash?[[0,1],[110,1],[148,4],[214,28],[277,26],[336,1],[389,1]]:null;
    const shape=profile?.(name);let u0=0;
    if(shape&&starts[name]){let d=1e9;for(let i=0;i<400;i++){const q=plan.getPointAt(i/400),e=(q.x-starts[name][0])**2+(q.z-starts[name][1])**2;if(e<d){d=e;u0=i/400;}}u0-=22/length;}
    function height(u){
      if(shape)return shape(((u-u0)%1+1)%1,length);
      if(low)return .36;
      if(!keys)return 4+Math.min(11,length/42)*Math.sin(Math.PI*u*Math.max(1,Math.round(length/105)))**2;
      const s=u*keys.at(-1)[0],i=keys.findIndex(([d],j)=>j>0&&d>=s);
      const [a,y]=keys[i-1],[b,h]=keys[i],f=(s-a)/(b-a);
      return y+(h-y)*f*f*(3-2*f);
    }
    const count=Math.ceil(length/1.5);
    const curve=new T.CatmullRomCurve3(Array.from({length:count},(_,i)=>{
      const v=plan.getPointAt(i/count);v.y=height(i/count);return v;
    }),true);
    curve.arcLengthDivisions=count*3;
    routes.push({name,curve,wood,blue,silver,splash,low});
  }
  return routes;
}
