const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const identity={scale:1,dx:0,dy:0,valid:true};
export class CameraMotion{
  reset(){this.previous=null;this.anchor=null}
  update(frame,people=[],anchor=null){
    const old=this.previous,previousAnchor=this.anchor;this.previous=frame;this.anchor=anchor?{...anchor}:null;
    if(!old||old.w!==frame.w||old.h!==frame.h)return {...identity};
    const {w,h,data}=frame,half=5,flows=[];
    for(const fy of [.10,.23,.36])for(const fx of [.15,.38,.62,.85]){
      if(people.some(p=>fx>=p.x&&fx<=p.x+p.w&&fy>=p.y&&fy<=p.y+p.h))continue;
      const px=Math.round(fx*w),py=Math.round(fy*h),values=[];let sum=0,energy=0;
      for(let y=-half;y<=half;y++)for(let x=-half;x<=half;x++){const v=old.data[(py+y)*w+px+x];values.push(v);sum+=v}
      const mean=sum/values.length;for(const v of values)energy+=(v-mean)**2;if(energy/values.length<100)continue;
      let best={score:0};
      for(let dy=-7;dy<=7;dy++)for(let dx=-7;dx<=7;dx++){
        const qx=px+dx,qy=py+dy;if(qx<half||qx>=w-half||qy<half||qy>=h-half)continue;
        let dot=0,s=0,s2=0,i=0;
        for(let y=-half;y<=half;y++)for(let x=-half;x<=half;x++){const v=data[(qy+y)*w+qx+x];s+=v;s2+=v*v;dot+=(values[i++]-mean)*v}
        const variance=s2-s*s/values.length,score=variance>1?dot/Math.sqrt(energy*variance):0;
        if(score>best.score)best={score,dx,dy};
      }
      if(best.score>.82)flows.push({px,py,...best});
    }
    if(flows.length>=2){
      const dx=median(flows.map(p=>p.dx)),dy=median(flows.map(p=>p.dy)),good=flows.filter(p=>Math.hypot(p.dx-dx,p.dy-dy)<2.5);
      if(good.length>=2)return {scale:1,dx:median(good.map(p=>p.dx))/w,dy:median(good.map(p=>p.dy))/h,valid:true};
    }
    if(anchor&&previousAnchor&&anchor.id===previousAnchor.id&&anchor.viewKey===previousAnchor.viewKey){
      const scale=anchor.w/previousAnchor.w,dx=anchor.x+anchor.w/2-scale*(previousAnchor.x+previousAnchor.w/2),dy=anchor.y+anchor.h/2-scale*(previousAnchor.y+previousAnchor.h/2);
      if(scale>.85&&scale<1.18&&Math.hypot(dx,dy)<.12)return {scale,dx,dy,valid:true};
    }
    let diff=0;for(let i=0;i<data.length;i++)diff+=Math.abs(data[i]-old.data[i]);
    return {...identity,valid:diff/data.length<7};
  }
}
