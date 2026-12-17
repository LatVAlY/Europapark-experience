import data from '../assets/rust.json';
import {AREAS} from './layout.js';

// Local metres east/south from 7.722 E, 48.266 N. Theme labels and approximate ride access points.
const centres = {
 germany:[90,-262],italy:[6,-195],netherlands:[-102,235],england:[-52,91],ireland:[113,-43],
 switzerland:[-102,-80],austria:[47,460],scandinavia:[-169,373],portugal:[-74,456],
 iceland:[-261,435],greece:[-188,-81],russia:[-145,147],croatia:[-189,17],france:[-46,-136],
 spain:[-13,542],luxembourg:[-115,196],grimm:[98,273],adventure:[20,244],minimoys:[153,250]
};
export const regions = AREAS.map(a=>({...a,c:centres[a.id]})).concat([
 {id:'monaco',flag:['#ce1126','#fff'],en:'Monaco',name:'Monaco',style:'french',c:[-135,-198],r:47},
 {id:'liechtenstein',flag:['#002b7f','#ce1126'],en:'Liechtenstein',name:'Liechtenstein',style:'austrian',c:[-22,5],r:36}
]);
export const gates = {
 silverstar:[-124.7,-189.1],bluefire:[-197,439],wodan:[-249,479],voltron:[-134,30],euromir:[-137,108],eurosat:[-62,-152],
 arthur:[156,263],poseidon:[-202,-74],atlantica:[-68,480],pegasus:[-198,-205],matterhorn:[-116,-92],bobbahn:[-33,-30],
 alpenexpress:[48,436],flume:[18,386],fjord:[-133,433],volodavinci:[22,-169],castello:[-13,-214],snorri:[-143,346],
 whales:[-208,484],batavia:[-149,272],panorama:[92,-218],epexpress:[-7,-322],koffiekopjes:[-120,243],autodrom:[-104,129],
 bellevue:[-54,398],eurotower:[-1,-118],voletarium:[35,-323],vindjammer:[-100,367],kassandra:[-170,-28],
 feriaswing:[81,510],kolumbusjolle:[91,482],arena:[-12,524]
};
export function regionAt(x,z) {
 let best,dist=Infinity;
 for(const a of regions) {
   const d=Math.hypot(a.c[0]-x,a.c[1]-z);
   if(d<dist){dist=d;best=a;}
 }
 return best;
}
export function line(g,p){
 g.beginPath();
 for(const [x,z] of p) g.lineTo(x,z);
}
export function drawRust(cv,labels,all,zoom=1,centre=[-187,82]){
 const w=cv.width,h=cv.height,g=cv.getContext('2d');
 const s=zoom*Math.min(w/955,h/1440),ox=w/2-centre[0]*s,oz=h/2-centre[1]*s;
 const X=x=>ox+x*s,Z=z=>oz+z*s;
 g.fillStyle='#182a2a';g.fillRect(0,0,w,h);
 g.save();g.setTransform(s,0,0,s,ox,oz);
 g.lineCap='round';g.lineJoin='round';
 function fill(p,color){line(g,p);g.fillStyle=color;g.fill();}
 function stroke(p,color,width){line(g,p);g.strokeStyle=color;g.lineWidth=width;g.stroke();}
 fill(data.boundary,'#536850');
 for(const p of data.wood)fill(p,'#284737');
 for(const p of data.parking)fill(p,'#495657');
 for(const p of data.water)fill(p,'#37899d');
 for(const p of data.roads)stroke(p,'#90a095',4);
 for(const p of data.paving)fill(p,'#e1d7bc');
 for(const [p,width] of data.paths)stroke(p,'#e1d7bc',Math.max(width,2.4/s));
 for(const [,,p] of data.buildings)fill(p,'#a6846a');
 for(const [,p] of data.tracks)stroke(p,'#cf974d',1.65/s);
 for(const p of data.rail)stroke(p,'#303335',1.1/s);
 g.restore();
 if(labels){
   const f=Math.max(11*devicePixelRatio,Math.min(18*devicePixelRatio,19*s));
   g.textAlign='center';g.font='600 '+f+'px system-ui';g.strokeStyle='#132323';g.lineWidth=4;
   const occupied=[];
   for(const a of regions){
     const x=X(a.c[0]),y=Z(a.c[1])-6;
     const text=a.id==='grimm'?'Grimm':a.id==='minimoys'?'Minimoys':a.en;
     if(zoom<1.6 && ['adventure','liechtenstein','switzerland'].includes(a.id))continue;
     const size=g.measureText(text).width;
     if(occupied.some(([u,v,width])=>Math.abs(u-x)<(width+size)/2+4 && Math.abs(v-y)<f*1.25))continue;
     occupied.push([x,y,size]);
     g.strokeText(text,x,y);g.fillStyle='white';g.fillText(text,x,y);
   }
   for(const r of all){
     g.beginPath();g.arc(X(r.entrance.x),Z(r.entrance.z),4*devicePixelRatio,0,Math.PI*2);
     g.fillStyle='#ffd078';g.fill();g.lineWidth=1;g.stroke();
     if(zoom>3){
       g.save();g.font='600 '+12*devicePixelRatio+'px system-ui';g.lineWidth=3;
       g.strokeText(r.name,X(r.entrance.x),Z(r.entrance.z)+16*devicePixelRatio);
       g.fillText(r.name,X(r.entrance.x),Z(r.entrance.z)+16*devicePixelRatio);g.restore();
     }
   }
   g.textAlign='left';g.fillStyle='white';g.font='bold '+f+'px system-ui';
   g.fillText('↑ N',15,30*devicePixelRatio);
   g.fillText('100 m',16,h-25*devicePixelRatio);g.fillRect(16,h-18*devicePixelRatio,s*100,2);
 }
 return {X,Z,s,toWorld:(x,y)=>[(x-ox)/s,(y-oz)/s]};
}
