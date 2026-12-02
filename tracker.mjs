// Motion states are derived from detections, never from a clip's filename/time.
export const movable = new Set(['bottle','cup','wine glass','fork','knife','spoon','bowl','scissors','cell phone','remote','mouse','keyboard','book','vase','toothbrush','hair drier','banana','apple','orange','carrot','sports ball','backpack','handbag','suitcase','teddy bear']);
export class InteractionTracker {
  constructor(){this.reset()}
  reset(){this.tracks=[];this.nextId=1;this.events=[];this.current=null}
  update(detections,hands,stamp){
    const available=new Set(this.tracks);const seen=[];
    for(const d of detections){
      const cx=d.x+d.w/2,cy=d.y+d.h/2;
      let t,dist=Infinity;
      for(const old of available){if(old.name!==d.name||stamp-old.lastSeen>650)continue;const v=Math.hypot(cx-old.cx,cy-old.cy);if(v<dist&&v<Math.max(.16,Math.hypot(d.w,d.h)*.5)){dist=v;t=old}}
      if(t)available.delete(t);
      else{t={id:this.nextId++,name:d.name,cx,cy,anchorX:cx,anchorY:cy,lastSeen:stamp,lastContact:-Infinity,stillSince:stamp,nearSince:null,awaySince:null,contactOrigin:null,settled:false,held:false,phase:'已检测'};this.tracks.push(t)}
      const near=hands.some(hand=>hand.some(p=>Math.hypot(Math.max(d.x-p.x,0,p.x-d.x-d.w),Math.max(d.y-p.y,0,p.y-d.y-d.h))<.04));
      if(near)t.lastContact=stamp;
      const touching=near||stamp-t.lastContact<450;
      const displacement=Math.hypot(cx-t.anchorX,cy-t.anchorY);
      const movementThreshold=Math.max(.012,Math.min(d.w,d.h)*.065);
      const wasSettled=t.settled;
      if(displacement>movementThreshold){t.anchorX=cx;t.anchorY=cy;t.stillSince=stamp;t.moved=true;if(!t.held)t.settled=false}
      const stillFor=stamp-t.stillSince;
      if(!t.held&&stillFor>500){t.settled=true;t.moved=false}
      if(movable.has(t.name)){
        if(touching){
          t.awaySince=null;
          if(t.nearSince===null){t.nearSince=stamp;t.contactOrigin={x:cx,y:cy,w:d.w,h:d.h,settled:wasSettled}}
          const moved=Math.hypot(cx-t.contactOrigin.x,cy-t.contactOrigin.y)>Math.max(.027,Math.min(d.w,d.h)*.16) || Math.abs(Math.log((d.w*d.h)/(t.contactOrigin.w*t.contactOrigin.h)))>.3;
          if(!t.held&&moved&&stamp-t.nearSince>160){
            t.held=true;t.phase='随手移动';
            if(t.contactOrigin.settled)this.addEvent(t,'疑似拿起',stamp);
          }else if(!t.held)t.phase='手部靠近';
        }else{
          if(t.awaySince===null)t.awaySince=stamp;
          if(stamp-t.awaySince>350){t.nearSince=null;t.contactOrigin=null}
          if(t.held&&stillFor>650&&stamp-t.awaySince>350){t.held=false;t.settled=true;t.phase='已放置';this.addEvent(t,'疑似放下',stamp)}
          else if(!t.held)t.phase=t.settled?'静置':t.moved?'移动中':'已检测';
        }
      }
      Object.assign(t,d,{cx,cy,lastSeen:stamp,near});seen.push(t);
    }
    // Occlusion is not evidence of placement; never turn a lost box into an event.
    this.tracks=this.tracks.filter(t=>stamp-t.lastSeen<1100);
    this.current=seen.filter(t=>movable.has(t.name)).sort((a,b)=>(Number(b.held)*4+Number(b.near)*2+b.score)-(Number(a.held)*4+Number(a.near)*2+a.score))[0]??null;
    return seen;
  }
  addEvent(t,action,stamp){this.events.unshift({id:t.id,name:t.name,action,stamp});this.events=this.events.slice(0,4)}
}
