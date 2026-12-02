import {cartonContents} from './carton-contents.mjs';
import {MaterialModel,materialNames} from './material-model.js';
import {WorkcellTracker} from './workcell-tracker.mjs';
import {CameraMotion} from './camera-motion.mjs';
const $=id=>document.getElementById(id),labels=materialNames;
export class WorkcellController{
  constructor(video,stage,equipment){
    this.video=video;this.stage=stage;this.equipment=equipment;this.canvas=$('materialsCanvas');this.model=new MaterialModel();this.tracker=new WorkcellTracker();this.camera=new CameraMotion();this.buffer=document.createElement('canvas');this.ctx=this.buffer.getContext('2d',{willReadFrequently:true});this.scene='shandong';this.reset();
  }
  async init(){await this.model.init()}
  setSource(key){this.scene=['shandong','shanghai'].includes(key)?key:null;this.reset()}
  reset(){this.tracker.reset();this.camera.reset();this.objects=[];this.frame=null;this.equipment.view.setMaterials([],null);this.render();this.draw()}
  async detect(image){return this.scene?await this.model.detect(image,this.scene):[]}
  update(image,detections,hands,poses,people,stamp,station){
    if(this.lastStamp!==undefined&&(stamp<this.lastStamp||stamp-this.lastStamp>900))this.reset();this.lastStamp=stamp;
    if(!this.scene){this.renderGeneric(station);return}
    const ratio=Math.min(128/image.width,192/image.height);this.buffer.width=Math.round(image.width*ratio);this.buffer.height=Math.round(image.height*ratio);this.ctx.drawImage(image,0,0,this.buffer.width,this.buffer.height);
    const p=this.ctx.getImageData(0,0,this.buffer.width,this.buffer.height).data,data=new Float32Array(p.length/4);for(let i=0;i<data.length;i++)data[i]=.299*p[4*i]+.587*p[4*i+1]+.114*p[4*i+2];
    if(this.scene==='shandong')detections.push(...cartonContents(p,this.buffer.width,this.buffer.height,detections.filter(b=>b.name==='carton'),detections.filter(b=>b.name==='material')));
    const frame={w:this.buffer.width,h:this.buffer.height,data},old=this.frame;this.frame=frame;
    const anchor=this.equipment.matches.find(m=>m.id==='SD01'||m.id==='SH03');const camera=this.camera.update(frame,people,anchor);
    const points=hands.flatMap(hand=>[hand[0],hand[8],hand[12]]).filter(Boolean);
    for(const pose of poses)for(const i of [15,16])if(pose[i]&&(pose[i].visibility??1)>.45&&pose[i].x>=0&&pose[i].x<=1&&pose[i].y>=0&&pose[i].y<=1)points.push(pose[i]);
    for(const b of detections)b.motion=this.regionChange(b,frame,old,camera);
    this.objects=this.tracker.update(detections,points,stamp,this.scene,camera);this.render();this.draw();this.equipment.view.setMaterials(this.objects,this.tracker.current.phase);
  }
  regionChange(b,frame,old,camera){
    if(!old||!camera.valid||old.w!==frame.w||old.h!==frame.h)return null;let sum=0,n=0;
    for(let gy=0;gy<8;gy++)for(let gx=0;gx<8;gx++){const x=b.x+(gx+.5)/8*b.w,y=b.y+(gy+.5)/8*b.h,px=(x-camera.dx)/camera.scale,py=(y-camera.dy)/camera.scale;if(px<0||py<0||px>=1||py>=1)continue;sum+=Math.abs(frame.data[Math.min(frame.h-1,Math.floor(y*frame.h))*frame.w+Math.min(frame.w-1,Math.floor(x*frame.w))]-old.data[Math.floor(py*old.h)*old.w+Math.floor(px*old.w)]);n++}
    return n?sum/n/255:null;
  }
  render(){
    const state=this.tracker.current;$('workAction').textContent=state.label;$('workTarget').textContent=state.target||'—';$('workEvidence').textContent=state.evidence||'等待接触与物料移动';
    for(const el of document.querySelectorAll('[data-phase]')){const active=el.dataset.phase===state.phase;el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current')}
    $('loadPhase').textContent=this.scene==='shanghai'?'包装':'装箱';$('loadPhase').dataset.phase=this.scene==='shanghai'?'wrap':'load';
    $('cartonCount').textContent=String(this.objects.filter(b=>b.name==='carton'||b.name==='package').length);$('materialCount').textContent=String(this.objects.filter(b=>b.name==='material'||b.name==='wrapping').length);
    const list=$('materialList');list.replaceChildren();
    if(!this.objects.length)list.textContent='等待纸箱和物料';
    for(const b of this.objects){const row=document.createElement('div');row.className='material-row';const name=document.createElement('span');name.textContent=(b.displayName||labels[b.name])+' #'+b.id;const state=document.createElement('strong');state.textContent=b.held?'随手移动':b.near?'接触中':b.speed>.06?'移动中':'可见';row.append(name,state);list.append(row)}
    this.renderEvents(this.tracker.events);
  }
  renderEvents(events){
    const host=$('workEvents');host.replaceChildren();if(!events.length){host.textContent='等待动作记录';return}
    for(const event of events.slice(0,3)){const row=document.createElement('div');row.className='event-row';const time=document.createElement('time');const sec=Math.floor(event.stamp/1000);time.textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');const text=document.createElement('span');text.textContent=event.action+' · '+(labels[event.name]||event.name);row.append(time,text);host.append(row)}
  }
  renderGeneric(station){
    $('workAction').textContent=station.tracker.current?.phase||'观察中';$('workTarget').textContent=station.label(station.tracker.current?.name||'')||'—';$('workEvidence').textContent='通用物体分析';$('materialList').textContent='当前来源未配置工位物料';this.renderEvents(station.tracker.events.map(e=>({...e,name:station.label(e.name)})));
  }
  draw(){
    const c=this.canvas,r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio,2);c.width=Math.round(r.width*d);c.height=Math.round(r.height*d);const ctx=c.getContext('2d');ctx.scale(d,d);if(!this.video.videoWidth)return;
    const s=Math.min(r.width/this.video.videoWidth,r.height/this.video.videoHeight),vw=this.video.videoWidth*s,vh=this.video.videoHeight*s,dx=(r.width-vw)/2,dy=(r.height-vh)/2,mirror=this.stage.classList.contains('mirrored');
    for(const b of this.objects){const x=mirror?r.width-dx-(b.x+b.w)*vw:dx+b.x*vw,y=dy+b.y*vh,color=b.name==='carton'||b.name==='package'?'#ffcf58':'#7cf09b';ctx.strokeStyle=color;ctx.lineWidth=2;ctx.strokeRect(x,y,b.w*vw,b.h*vh);const label=(b.displayName||labels[b.name])+' #'+b.id;ctx.font='bold 13px "Microsoft YaHei",sans-serif';const width=ctx.measureText(label).width+12,tx=Math.max(dx,Math.min(x,dx+vw-width)),ty=Math.max(dy,y-23);ctx.fillStyle=color;ctx.fillRect(tx,ty,width,22);ctx.fillStyle='#102535';ctx.fillText(label,tx+6,ty+16)}
  }
}
