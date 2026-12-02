import * as ort from './vendor/ort/ort.wasm.min.mjs';
const classes='person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(',');
export class ObjectModel{
  async init(){ort.env.wasm.numThreads=crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||2):1;ort.env.wasm.wasmPaths=new URL('./vendor/ort/',import.meta.url).href;this.session=await ort.InferenceSession.create('./models/yolov10n.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});this.canvas=document.createElement('canvas');this.canvas.width=640;this.canvas.height=640;this.ctx=this.canvas.getContext('2d',{willReadFrequently:true});this.input=new Float32Array(3*640*640)}
  async detect(image){
    const w=image.width,h=image.height,s=Math.min(640/w,640/h),rw=Math.round(w*s),rh=Math.round(h*s),dx=Math.round((640-rw)/2),dy=Math.round((640-rh)/2),ctx=this.ctx;
    ctx.fillStyle='rgb(114,114,114)';ctx.fillRect(0,0,640,640);ctx.drawImage(image,dx,dy,rw,rh);const rgba=ctx.getImageData(0,0,640,640).data,n=640*640;
    for(let i=0;i<n;i++){this.input[i]=rgba[i*4]/255;this.input[n+i]=rgba[i*4+1]/255;this.input[2*n+i]=rgba[i*4+2]/255}
    const tensor=new ort.Tensor('float32',this.input,[1,3,640,640]);const outputs=await this.session.run({[this.session.inputNames[0]]:tensor});const output=outputs[this.session.outputNames[0]];
    if(output.dims.at(-1)!==6)throw new Error('物体模型输出格式不匹配：'+output.dims.join('×'));
    const boxes=[];const data=output.data;
    for(let i=0;i<data.length;i+=6){const score=data[i+4];if(score<.5)continue;const cls=Math.round(data[i+5]),x1=Math.max(0,(data[i]-dx)/s/w),y1=Math.max(0,(data[i+1]-dy)/s/h),x2=Math.min(1,(data[i+2]-dx)/s/w),y2=Math.min(1,(data[i+3]-dy)/s/h);if(x2>x1&&y2>y1&&classes[cls])boxes.push({name:classes[cls],score,x:x1,y:y1,w:x2-x1,h:y2-y1})}
    const kept=[];
    for(const box of boxes.sort((a,b)=>b.score-a.score)){
      const duplicate=kept.some(other=>{const intersection=Math.max(0,Math.min(box.x+box.w,other.x+other.w)-Math.max(box.x,other.x))*Math.max(0,Math.min(box.y+box.h,other.y+other.h)-Math.max(box.y,other.y));return intersection/(box.w*box.h+other.w*other.h-intersection)>(box.name===other.name?.6:.85)});
      if(!duplicate)kept.push(box);if(kept.length===8)break;
    }
    tensor.dispose();for(const out of Object.values(outputs))out.dispose();return kept;
  }
}
