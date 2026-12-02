import * as ort from './vendor/ort/ort.wasm.min.mjs';
export const materialNames={carton:'纸箱',material:'物料组',package:'包装件',wrapping:'包装纸板'};
const names=Object.keys(materialNames),size=320;
export function overlap(a,b){const v=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));return v/(a.w*a.h+b.w*b.h-v||1)}
export class MaterialModel{
  async init(){
    this.session=await ort.InferenceSession.create('./models/workcell-materials.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});
    this.canvas=document.createElement('canvas');this.canvas.width=this.canvas.height=size;this.ctx=this.canvas.getContext('2d',{willReadFrequently:true});this.input=new Float32Array(3*size*size);
  }
  async detect(image,scene){
    const w=image.width||image.videoWidth,h=image.height||image.videoHeight,s=Math.min(size/w,size/h),rw=Math.round(w*s),rh=Math.round(h*s),dx=Math.round((size-rw)/2),dy=Math.round((size-rh)/2),ctx=this.ctx;
    ctx.fillStyle='rgb(114,114,114)';ctx.fillRect(0,0,size,size);ctx.drawImage(image,dx,dy,rw,rh);
    const p=ctx.getImageData(0,0,size,size).data,n=size*size;for(let i=0;i<n;i++){this.input[i]=p[4*i]/255;this.input[n+i]=p[4*i+1]/255;this.input[2*n+i]=p[4*i+2]/255}
    const input=new ort.Tensor('float32',this.input,[1,3,size,size]),out=await this.session.run({[this.session.inputNames[0]]:input}),tensor=out[this.session.outputNames[0]],data=tensor.data,count=tensor.dims[2];
    if(tensor.dims[1]!==8)throw Error('物料模型输出格式不匹配');
    const boxes=[];
    for(let i=0;i<count;i++){
      let cls=0,score=0;for(let j=0;j<4;j++)if(data[(j+4)*count+i]>score){score=data[(j+4)*count+i];cls=j}
      if(score<.4||(scene==='shandong'?cls>1:cls<2))continue;
      const cx=data[i],cy=data[count+i],bw=data[2*count+i],bh=data[3*count+i];
      const x=Math.max(0,(cx-bw/2-dx)/s/w),y=Math.max(0,(cy-bh/2-dy)/s/h),x2=Math.min(1,(cx+bw/2-dx)/s/w),y2=Math.min(1,(cy+bh/2-dy)/s/h);
      if(x2>x&&y2>y)boxes.push({name:names[cls],score,x,y,w:x2-x,h:y2-y});
    }
    input.dispose();Object.values(out).forEach(t=>t.dispose());const kept=[];
    for(const b of boxes.sort((a,b)=>b.score-a.score))if(!kept.some(k=>k.name===b.name&&overlap(k,b)>.45)){kept.push(b);if(kept.length===8)break}
    return kept;
  }
}
