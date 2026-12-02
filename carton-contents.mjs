// Calibrated appearance cue for the white products inside the demo's brown carton.
// The boxes below come from current pixels, never a saved video timeline.
export function cartonContents(rgba,w,h,cartons,materials){
  const result=[];
  for(const box of cartons){
    const x0=Math.max(0,Math.floor(box.x*w)),y0=Math.max(0,Math.floor(box.y*h)),x1=Math.min(w,Math.ceil((box.x+box.w)*w)),y1=Math.min(h,Math.ceil((box.y+box.h)*h));
    const mask=new Uint8Array(w*h),visited=new Uint8Array(w*h);
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*w+x)*4,r=rgba[i],g=rgba[i+1],b=rgba[i+2],max=Math.max(r,g,b),min=Math.min(r,g,b);if(min>145&&max-min<max*.19&&b>=r-6&&g>=r-10)mask[y*w+x]=1}
    const joined=mask.slice();for(let y=y0+1;y<y1-1;y++)for(let x=x0+1;x<x1-1;x++)if(mask[y*w+x])for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)joined[(y+dy)*w+x+dx]=1;
    const components=[];
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const start=y*w+x;if(visited[start]||!joined[start])continue;const queue=[start];visited[start]=1;let minX=w,minY=h,maxX=0,maxY=0,count=0;
      for(let k=0;k<queue.length;k++){const p=queue[k],px=p%w,py=Math.floor(p/w);if(mask[p]){minX=Math.min(minX,px);minY=Math.min(minY,py);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);count++}for(const q of [px>x0?p-1:-1,px<x1-1?p+1:-1,py>y0?p-w:-1,py<y1-1?p+w:-1]){const qx=q%w,qy=Math.floor(q/w);if(q<0||qx<x0||qx>=x1||qy<y0||qy>=y1||visited[q]||!joined[q])continue;visited[q]=1;queue.push(q)}}
      if(count<30||maxX-minX<w*.06||maxY-minY<h*.055)continue;
      const b={name:'material',displayName:'箱内物料',method:'appearance',x:Math.max(x0,minX-1)/w,y:Math.max(y0,minY-1)/h,w:Math.min(x1-minX,maxX-minX+3)/w,h:Math.min(y1-minY,maxY-minY+3)/h};
      const interiorX=(b.x+b.w/2-box.x)/box.w;if(interiorX<.15||interiorX>.72)continue;
      let sum=0,sum2=0,n=0;for(let py=minY;py<=maxY;py++)for(let px=minX;px<=maxX;px++){const i=(py*w+px)*4,v=(rgba[i]+rgba[i+1]+rgba[i+2])/3;sum+=v;sum2+=v*v;n++}
      if(sum2/n-(sum/n)**2<180)continue;
      const duplicate=materials.some(a=>{const intersection=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));return intersection/Math.min(a.w*a.h,b.w*b.h)>.6});
      if(!duplicate)components.push({...b,whiteFraction:count/((maxX-minX+1)*(maxY-minY+1))});
    }
    result.push(...components.sort((a,b)=>b.w*b.h-a.w*a.h).slice(0,2));
  }
  return result;
}
