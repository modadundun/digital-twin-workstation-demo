// Reference-based device localization. Every output box is searched in the
// current image; calibration coordinates are never emitted as detections.
const SCALES=[.86,1,1.14];
function blur(gray,w,h){const out=gray.slice();for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;out[i]=(gray[i-w-1]+2*gray[i-w]+gray[i-w+1]+2*gray[i-1]+4*gray[i]+2*gray[i+1]+gray[i+w-1]+2*gray[i+w]+gray[i+w+1])/16}return out}
export async function loadReference(record){
  const {views,...base}=record;const image=new Image();image.src=base.dataURL||new URL(base.image,new URL('./assets/equipment/',import.meta.url)).href;await image.decode();
  const alternatives=views?await Promise.all(views.map(view=>loadReference({...base,...view}))):[];
  return {...base,imageElement:image,variants:null,alternatives};
}
function prepare(record,width,height){
  const key=width+'x'+height;if(record.variantKey===key)return record.variants;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const variants=[];
  for(const scale of SCALES){
    const w=Math.max(8,Math.round(record.box.w*width*scale)),h=Math.max(8,Math.round(record.box.h*height*scale));if(w>=width||h>=height)continue;
    canvas.width=w;canvas.height=h;ctx.drawImage(record.imageElement,0,0,w,h);const data=ctx.getImageData(0,0,w,h).data;
    const raw=new Float32Array(w*h);for(let i=0;i<raw.length;i++)raw[i]=.299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2];const smooth=blur(raw,w,h);
    const stride=Math.max(1,Math.ceil(Math.sqrt(w*h/180))),offsets=[],values=[];
    for(let y=1;y<h-1;y+=stride)for(let x=1;x<w-1;x+=stride){values.push(smooth[y*w+x]);offsets.push(y*width+x)}
    const mean=values.reduce((a,b)=>a+b,0)/values.length;let energy=0;
    const centered=Float32Array.from(values,v=>{const q=v-mean;energy+=q*q;return q});
    if(energy>values.length*36)variants.push({w,h,offsets:Int32Array.from(offsets),centered,energy});
  }
  record.variantKey=key;record.variants=variants;return variants;
}
function scoreAt(gray,offset,variant){
  let sum=0,sum2=0,dot=0;const n=variant.offsets.length;
  for(let i=0;i<n;i++){const v=gray[offset+variant.offsets[i]];sum+=v;sum2+=v*v;dot+=v*variant.centered[i]}
  const variance=sum2-sum*sum/n;return variance>1?dot/Math.sqrt(variance*variant.energy):-1;
}
export function findReference(gray,width,height,record){
  let best={score:-1};
  for(const reference of [record,...record.alternatives])for(const variant of prepare(reference,width,height)){
    const radius=reference.searchRadius;
    const minX=radius===undefined?0:Math.max(0,Math.floor((reference.box.x-radius)*width)),maxX=radius===undefined?width-variant.w:Math.min(width-variant.w,Math.ceil((reference.box.x+radius)*width));
    const minY=radius===undefined?0:Math.max(0,Math.floor((reference.box.y-radius)*height)),maxY=radius===undefined?height-variant.h:Math.min(height-variant.h,Math.ceil((reference.box.y+radius)*height));
    let local={score:-1,x:minX,y:minY};
    for(let y=minY;y<=maxY;y+=2)for(let x=minX;x<=maxX;x+=2){const score=scoreAt(gray,y*width+x,variant);if(score>local.score)local={score,x,y}}
    const seed=local;
    for(let y=Math.max(minY,seed.y-2);y<=Math.min(maxY,seed.y+2);y++)for(let x=Math.max(minX,seed.x-2);x<=Math.min(maxX,seed.x+2);x++){const score=scoreAt(gray,y*width+x,variant);if(score>local.score)local={score,x,y}}
    if(local.score>best.score)best={...local,variant,reference};
  }
  if(best.score<(record.minScore??.64))return null;
  const {variant:v}=best;const values=Float32Array.from(v.offsets,o=>gray[best.y*width+best.x+o]);
  return {id:record.id,name:record.name,kind:record.kind,score:best.score,viewKey:best.reference.image||record.id,x:best.x/width,y:best.y/height,w:v.w/width,h:v.h/height,values};
}
export class EquipmentMatcher{
  constructor(){this.canvas=document.createElement('canvas');this.ctx=this.canvas.getContext('2d',{willReadFrequently:true});this.records=[];this.matches=[];this.previous=new Map()}
  async setRecords(records){this.records=await Promise.all(records.map(loadReference));this.clear()}
  clear(){this.matches=[];this.previous.clear()}
  scan(video){
    const scale=Math.min(192/video.videoWidth,192/video.videoHeight);const w=Math.round(video.videoWidth*scale),h=Math.round(video.videoHeight*scale);if(!w||!h)return [];
    this.canvas.width=w;this.canvas.height=h;this.ctx.drawImage(video,0,0,w,h);const rgba=this.ctx.getImageData(0,0,w,h).data;const gray=new Float32Array(w*h);
    for(let i=0;i<gray.length;i++)gray[i]=.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2];
    this.matches=[];const smooth=blur(gray,w,h);
    for(const record of this.records){const match=findReference(smooth,w,h,record);if(!match){this.previous.delete(record.id);continue}const prev=this.previous.get(record.id);let delta=null;if(prev&&prev.length===match.values.length){delta=0;for(let i=0;i<prev.length;i++)delta+=Math.abs(prev[i]-match.values[i]);delta/=prev.length*255}match.motion=delta;this.previous.set(record.id,match.values);delete match.values;this.matches.push(match)}
    return this.matches;
  }
}
