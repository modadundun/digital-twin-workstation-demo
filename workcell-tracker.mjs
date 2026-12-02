// Events require consecutive visual observations. A lost box is never a placement.
const center=b=>({x:b.x+b.w/2,y:b.y+b.h/2});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inside=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))/(a.w*a.h||1);
const near=(p,b)=>Math.hypot(Math.max(b.x-p.x,0,p.x-b.x-b.w),Math.max(b.y-p.y,0,p.y-b.y-b.h))<.055;
const project=(p,c)=>({x:p.x*c.scale+c.dx,y:p.y*c.scale+c.dy});
const identity={scale:1,dx:0,dy:0,valid:true};
export class WorkcellTracker{
  constructor(){this.reset()}
  reset(){this.tracks=[];this.nextId=1;this.events=[];this.previousPoints=[];this.lastStamp=null;this.current={phase:'observe',label:'等待画面',target:'',evidence:''};this.pending=null}
  update(detections,points,stamp,scene,camera=identity){
    if(this.lastStamp!==null&&(stamp<this.lastStamp||stamp-this.lastStamp>900))this.reset();
    const dt=this.lastStamp===null?0:stamp-this.lastStamp;this.lastStamp=stamp;
    if(!camera.valid){this.tracks=detections.map(b=>({...b,id:this.nextId++,center:center(b),lastSeen:stamp,near:points.some(p=>near(p,b)),speed:0,handMove:0,still:0,contactMs:0,awayMs:0,travel:0,inBoxMs:0,held:false}));this.previousPoints=points;this.current={phase:'observe',label:'观察中',target:'',evidence:'视角变化 · 暂停动作判定'};this.pending=null;return this.tracks}
    const available=new Set(this.tracks),seen=[],cartons=detections.filter(d=>d.name==='carton');
    for(const b of detections){
      const c=center(b);let track,minimum=Infinity;
      for(const old of available){if(old.name!==b.name||stamp-old.lastSeen>500)continue;const predicted=project(old.center,camera);predicted.x+=(old.vx||0)*dt/1000;predicted.y+=(old.vy||0)*dt/1000;const d=distance(c,predicted);if(d<minimum&&d<Math.max(.16,Math.min(.28,Math.hypot(b.w,b.h)*.7))){track=old;minimum=d}}
      if(track)available.delete(track);
      else track={id:this.nextId++,name:b.name,center:c,lastSeen:stamp,still:0,contactMs:0,awayMs:0,held:false,travel:0,inBoxMs:0};
      const consecutive=Math.abs(stamp-track.lastSeen-dt)<1,observedDt=consecutive?dt:0,oldCenter=project(track.center,camera),delta={x:c.x-oldCenter.x,y:c.y-oldCenter.y},speed=dt&&consecutive?distance(c,oldCenter)*1000/dt:0;
      const touching=points.filter(p=>near(p,b));let together=false,handMove=0,downward=false;
      for(const p of touching){const old=this.previousPoints.map(q=>project(q,camera)).sort((a,z)=>distance(a,p)-distance(z,p))[0];if(!old||distance(old,p)>.2)continue;const hv={x:p.x-old.x,y:p.y-old.y},hm=Math.hypot(hv.x,hv.y),om=Math.hypot(delta.x,delta.y);handMove=Math.max(handMove,hm);if(hm>.007&&om>.007&&(hv.x*delta.x+hv.y*delta.y)/(hm*om)>.25){together=true;if(hv.y>.008&&delta.y>.008)downward=true}}
      if(!consecutive){track.still=0;track.contactMs=0;track.awayMs=0;track.inBoxMs=0;track.travel=0;track.exitSeen=false;track.contactPoint=null;track.arranging=false;track.held=false;together=false;downward=false}
      const nearNow=touching.length>0;track.contactMs=nearNow?track.contactMs+observedDt:0;track.awayMs=nearNow?0:track.awayMs+observedDt;track.still=speed<.055?track.still+observedDt:0;
      if(nearNow){track.contactPoint={...touching[0]};track.exitSeen=false}else if(track.contactPoint){track.contactPoint=project(track.contactPoint,camera);if(points.some(p=>!near(p,b)&&distance(p,track.contactPoint)<.22))track.exitSeen=true}
      const carton=cartons.sort((a,z)=>distance(center(a),c)-distance(center(z),c))[0],inBox=carton&&inside(b,carton)>.30;
      const approaching=carton&&distance(oldCenter,center(carton))-distance(c,center(carton))>.008;
      if(inBox&&nearNow&&together&&speed>.055)track.arranging=true;
      if(nearNow&&together)track.travel+=Math.hypot(delta.x,delta.y);
      else if(!track.held)track.travel=Math.max(0,track.travel-.006);
      if(b.name==='material'&&nearNow&&together&&approaching&&!inBox&&track.contactMs>=100&&track.travel>.022&&!track.held){track.held=true;this.event(track,'疑似拿取',stamp)}
      if(track.held&&inBox)track.inBoxMs+=observedDt;else if(!inBox)track.inBoxMs=0;
      if(track.held&&track.still>=300&&track.awayMs>=180&&track.exitSeen&&points.length>0&&consecutive){this.event(track,track.inBoxMs>=200?'疑似装入':'疑似放置',stamp);track.held=false;track.travel=0;track.arranging=false;track.justPlaced=stamp}
      else if(track.arranging&&track.still>=300&&track.awayMs>=180&&track.exitSeen&&points.length>0&&consecutive){this.event(track,'疑似放置',stamp);track.arranging=false;track.justPlaced=stamp}
      Object.assign(track,{displayName:b.displayName,method:b.method},b,{center:c,lastSeen:stamp,vx:dt?Math.max(-.8,Math.min(.8,delta.x*1000/dt)):0,vy:dt?Math.max(-.8,Math.min(.8,delta.y*1000/dt)):0,near:nearNow,speed,handMove,inBox,together,approaching,downward,visible:true});seen.push(track);
    }
    this.tracks=[...seen,...available].filter(t=>stamp-t.lastSeen<650);this.previousPoints=points;
    const active=seen.filter(t=>t.name==='material'&&t.near).sort((a,b)=>Number(b.held)-Number(a.held)||b.handMove-a.handMove)[0];
    const packaging=seen.find(t=>t.name==='package'&&t.near),cartonTouch=seen.find(t=>t.name==='carton'&&t.near);
    let state={phase:'observe',label:seen.length?'观察中':'未识别到物料',target:'',evidence:seen.length?'物料可见 · 等待接触':''};
    if(scene==='shandong'){
      if(active?.inBox&&active.downward)state={phase:'place',label:'放置入箱',target:'物料 → 纸箱',evidence:'腕部与物料向箱内下移'};
      else if(active?.inBox&&(active.handMove>.009||active.speed>.04))state={phase:'load',label:'装箱中',target:'物料 → 纸箱',evidence:'腕部接近 · 物料进入箱内'};
      else if(active&&(active.held||active.together&&active.approaching&&active.handMove>.009))state={phase:'pick',label:active.held?'拿取中':'拿取迹象',target:'物料组',evidence:'手与物料朝纸箱移动'};
      else if(active)state={phase:'contact',label:active.speed>.06?'搬动物料':'接触物料',target:'物料组',evidence:active.speed>.06?'腕部接近 · 物料移动':'腕部接近'};
      else if(cartonTouch&&cartonTouch.handMove>.009)state={phase:'contact',label:'整理纸箱',target:'纸箱',evidence:'腕部在纸箱区域移动'};
    }else if(packaging){state={phase:'wrap',label:packaging.handMove>.009||packaging.speed>.04||packaging.motion>.025?'包裹 / 整理':'接触包装件',target:'包装件 · 包装纸板',evidence:'腕部接近'+(packaging.handMove>.009?' · 手部移动':'')}}
    const placed=seen.find(t=>t.justPlaced!==undefined&&stamp-t.justPlaced<800);if(placed&&['observe','contact'].includes(state.phase))state={phase:'place',label:'放置迹象',target:'箱内物料',evidence:'物料停稳 · 手部退出'};
    if(this.current.phase===state.phase&&this.current.label===state.label){this.current=state;this.pending=null}
    else if(this.pending?.label===state.label&&stamp-this.pending.since>=120){const previous=this.current;this.current=state;this.pending=null;if(state.phase==='place'&&state.label==='放置入箱'&&previous.phase!=='place'&&active)this.event(active,'放置迹象',stamp);if(state.phase==='pick'&&previous.phase!=='pick'&&active)this.event(active,'疑似拿取',stamp);if(state.phase==='load'&&previous.phase!=='load'&&active)this.event(active,'疑似装箱',stamp);if(state.phase==='wrap'&&state.label==='包裹 / 整理'&&previous.label!==state.label&&packaging)this.event(packaging,'疑似包裹',stamp)}
    else if(this.pending?.label!==state.label)this.pending={label:state.label,since:stamp};
    return seen;
  }
  event(track,action,stamp){if(this.events.some(e=>e.id===track.id&&e.action===action&&stamp-e.stamp<1200))return;this.events.unshift({id:track.id,name:track.name,action,stamp});this.events=this.events.slice(0,12)}
}
