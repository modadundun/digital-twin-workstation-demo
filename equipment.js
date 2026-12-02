import {EquipmentMatcher,loadReference} from './equipment-match.js';
import {EquipmentView} from './equipment-view.js';
const $=id=>document.getElementById(id);
const storageKey=key=>'motion-equipment:'+key;
export class EquipmentController{
  constructor(video,stage){
    this.video=video;this.stage=stage;this.canvas=$('equipmentCanvas');this.matcher=new EquipmentMatcher();this.records=[];this.matches=[];this.selected=null;this.history=new Map();this.rows=new Map();this.token=0;this.lastScan=-Infinity;this.calibrating=false;
    this.view=new EquipmentView($('equipmentView'),id=>this.select(id));$('resetView').onclick=()=>this.view.resetCamera();document.querySelector('.equipment-details').addEventListener('toggle',()=>this.plot());$('calibrate').onclick=()=>this.calibrating?this.cancel():this.beginCalibration();
    $('calibrationCancel').onclick=()=>this.cancel();$('equipmentDialog').addEventListener('cancel',()=>this.cancel());
    $('equipmentForm').onsubmit=async e=>{e.preventDefault();try{const record={id:'EQ'+Date.now().toString(36),name:$('equipmentName').value.trim(),kind:$('equipmentKind').value,box:this.pending.box,dataURL:this.pending.dataURL};if(!record.name){$('calibrationError').textContent='请输入设备名称';return;}await this.install([...this.records,record],++this.token,true);this.cancel();this.scan(performance.now(),true)}catch(err){$('calibrationError').textContent=err.message}};
    this.canvas.addEventListener('pointerdown',e=>{if(!this.calibrating)return;const p=this.point(e);if(!p)return;this.start=p;this.drag={x:p.x,y:p.y,w:0,h:0};this.canvas.setPointerCapture(e.pointerId)});
    this.canvas.addEventListener('pointermove',e=>{if(!this.start)return;const p=this.point(e,true);this.drag={x:Math.min(this.start.x,p.x),y:Math.min(this.start.y,p.y),w:Math.abs(p.x-this.start.x),h:Math.abs(p.y-this.start.y)};this.draw()});
    this.canvas.addEventListener('pointerup',()=>{if(!this.start)return;this.start=null;if(this.drag.w<.04||this.drag.h<.04){$('calibrationHint').textContent='区域太小，请重新框选';return}this.captureCalibration()});
    stage.addEventListener('click',e=>{if(this.calibrating)return;const p=this.point(e);if(!p)return;const hits=this.matches.filter(m=>p.x>=m.x&&p.x<=m.x+m.w&&p.y>=m.y&&p.y<=m.y+m.h).sort((a,b)=>a.w*a.h-b.w*b.h);if(hits[0])this.select(hits[0].id)});
    window.addEventListener('resize',()=>{this.draw();this.plot()});this.ready=this.setSource('shandong');
  }
  async setSource(key){
    this.cancel();this.key=key;const token=++this.token;this.records=[];this.matcher.records=[];this.clear();this.buildList();this.view.setRecords([]);
    const saved=localStorage.getItem(storageKey(key));const defs=saved!==null?JSON.parse(saved):['shandong','shanghai'].includes(key)?await(await fetch('./assets/equipment/'+key+'.json')).json():[];
    await this.install(defs,token,false);
  }
  async install(defs,token,persist){
    const prepared=await Promise.all(defs.map(loadReference));if(token!==this.token)return;
    if(persist)localStorage.setItem(storageKey(this.key),JSON.stringify(defs));
    this.records=defs;this.matcher.records=prepared;this.matcher.clear();this.matches=[];this.history.clear();this.selected=defs.some(r=>r.id===this.selected)?this.selected:defs[0]?.id||null;this.lastScan=-Infinity;this.buildList();this.view.setRecords(defs);this.render();
    if(this.video.readyState>=2)this.scan(performance.now(),true);
  }
  clear(){this.matcher.clear();this.matches=[];this.history.clear();this.lastScan=-Infinity;this.render();this.draw()}
  scan(now,force=false){
    if(this.calibrating||this.video.readyState<2||(!force&&now-this.lastScan<400))return;
    this.lastScan=now;this.matches=this.matcher.scan(this.video);
    for(const r of this.records){const match=this.matches.find(m=>m.id===r.id);const arr=this.history.get(r.id)||[];arr.push([now,match?.motion??null]);this.history.set(r.id,arr.filter(([t])=>now-t<10000))}
    this.render();this.draw();this.plot();
  }
  select(id){this.selected=id;this.render();this.draw();this.plot()}
  buildList(){
    const list=$('equipmentList');list.replaceChildren();this.rows.clear();
    if(!this.records.length){const empty=document.createElement('div');empty.className='equipment-empty';empty.textContent='尚未标定设备';list.append(empty)}
    for(const r of this.records){const row=document.createElement('div');row.className='equipment-row';const button=document.createElement('button');button.type='button';button.className='equipment-select';button.setAttribute('aria-label','选择设备 '+r.name);const name=document.createElement('span');name.textContent=r.name;const score=document.createElement('strong');score.className='device-score';button.append(name,score);button.onclick=()=>this.select(r.id);const remove=document.createElement('button');remove.type='button';remove.className='equipment-remove';remove.textContent='×';remove.setAttribute('aria-label','删除设备 '+r.name);remove.onclick=()=>this.install(this.records.filter(d=>d.id!==r.id),++this.token,true).catch(e=>{$('error').hidden=false;$('error').textContent=e.message});row.append(button,remove);list.append(row);this.rows.set(r.id,{row,button,score})}
  }
  render(){
    $('equipmentCount').textContent=String(this.matches.length);$('equipmentTotal').textContent=String(this.records.length);const byId=new Map(this.matches.map(m=>[m.id,m]));
    for(const [id,v]of this.rows){const m=byId.get(id);v.score.textContent=m?Math.round(m.score*100)+'%':'未匹配';v.row.classList.toggle('selected',id===this.selected);v.row.classList.toggle('unmatched',!m);v.button.setAttribute('aria-pressed',String(id===this.selected))}
    const record=this.records.find(r=>r.id===this.selected),m=byId.get(this.selected);$('equipmentSelection').textContent=record?.name||'设备区域分析';$('equipmentMetrics').textContent=m?'相似度 '+Math.round(m.score*100)+'%'+(m.motion===null?'':' · 画面变化 '+(m.motion*100).toFixed(1)+'%'):record?'未匹配':'请先标定设备';this.view.update(this.matches,this.selected);
  }
  plot(){
    const c=$('equipmentChart'),r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio,2);c.width=Math.round(r.width*d);c.height=Math.round(r.height*d);const ctx=c.getContext('2d');ctx.scale(d,d);const w=r.width,h=r.height;ctx.strokeStyle='#2c4558';ctx.lineWidth=1;for(const y of [8,h/2,h-10]){ctx.beginPath();ctx.moveTo(28,y);ctx.lineTo(w-3,y);ctx.stroke()}ctx.fillStyle='#8fa7bb';ctx.font='10px sans-serif';ctx.fillText('20%',0,11);ctx.fillText('0',10,h-8);const now=Number.isFinite(this.lastScan)?this.lastScan:performance.now();ctx.beginPath();let open=false;
    for(const [t,v]of this.history.get(this.selected)||[]){if(v===null){open=false;continue}const x=28+(1-(now-t)/10000)*(w-31),y=h-10-Math.min(.2,v)/.2*(h-20);if(!open){ctx.moveTo(x,y);open=true}else ctx.lineTo(x,y)}ctx.strokeStyle='#3ed8e9';ctx.lineWidth=1.6;ctx.stroke();
  }
  geometry(){const r=this.canvas.getBoundingClientRect(),s=Math.min(r.width/this.video.videoWidth,r.height/this.video.videoHeight);return{r,s,dx:(r.width-this.video.videoWidth*s)/2,dy:(r.height-this.video.videoHeight*s)/2,mirror:this.stage.classList.contains('mirrored')}}
  point(e,clamp=false){if(!this.video.videoWidth)return null;const {r,s,dx,dy,mirror}=this.geometry();let x=(e.clientX-r.left-dx)/(this.video.videoWidth*s),y=(e.clientY-r.top-dy)/(this.video.videoHeight*s);if(!clamp&&(x<0||x>1||y<0||y>1))return null;x=Math.min(1,Math.max(0,x));y=Math.min(1,Math.max(0,y));return{x:mirror?1-x:x,y}}
  draw(){
    const r=this.canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio,2);this.canvas.width=Math.round(r.width*d);this.canvas.height=Math.round(r.height*d);const ctx=this.canvas.getContext('2d');ctx.scale(d,d);if(!this.video.videoWidth)return;const {s,dx,dy,mirror}=this.geometry(),vw=this.video.videoWidth*s,vh=this.video.videoHeight*s;
    const box=(b,color,label,dashed=false)=>{const x=mirror?r.width-dx-(b.x+b.w)*vw:dx+b.x*vw,y=dy+b.y*vh;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash(dashed?[6,4]:[]);ctx.strokeRect(x,y,b.w*vw,b.h*vh);ctx.setLineDash([]);if(label){ctx.font='bold 13px "Microsoft YaHei",sans-serif';const width=ctx.measureText(label).width+12,tx=Math.min(x,r.width-width),ty=Math.max(dy,y-23);ctx.fillStyle=color;ctx.fillRect(tx,ty,width,22);ctx.fillStyle='#092232';ctx.fillText(label,tx+6,ty+16)}};
    if(this.calibrating){if(this.drag)box(this.drag,'#4ee7ee','',true);return}for(const m of this.matches)box(m,m.id===this.selected?'#ffe46b':'#4ee7ee',m.name);
  }
  beginCalibration(){if(this.video.readyState<2)return;this.wasPlaying=!this.video.paused;this.video.pause();this.calibrating=true;this.drag=null;this.canvas.classList.add('calibrating');$('calibrate').textContent='取消标定';$('calibrate').setAttribute('aria-pressed','true');$('calibrationHint').textContent='框选设备区域';$('calibrationHint').hidden=false;this.draw()}
  captureCalibration(){
    const b=this.drag,c=document.createElement('canvas'),scale=Math.min(1,240/(b.w*this.video.videoWidth));c.width=Math.max(1,Math.round(b.w*this.video.videoWidth*scale));c.height=Math.max(1,Math.round(b.h*this.video.videoHeight*scale));const ctx=c.getContext('2d');ctx.drawImage(this.video,b.x*this.video.videoWidth,b.y*this.video.videoHeight,b.w*this.video.videoWidth,b.h*this.video.videoHeight,0,0,c.width,c.height);const pixels=ctx.getImageData(0,0,c.width,c.height).data;let sum=0,sum2=0,n=0;for(let i=0;i<pixels.length;i+=16){const v=(pixels[i]+pixels[i+1]+pixels[i+2])/3;sum+=v;sum2+=v*v;n++}if(sum2/n-(sum/n)**2<36){$('calibrationHint').textContent='纹理不足，请重新框选';return}this.pending={box:{...b},dataURL:c.toDataURL('image/png')};$('equipmentName').value='设备'+String(this.records.length+1).padStart(2,'0');$('equipmentKind').value='box';$('calibrationError').textContent='';$('equipmentDialog').showModal();$('equipmentName').focus();
  }
  cancel(){
    const resume=this.calibrating&&this.wasPlaying;this.calibrating=false;this.wasPlaying=false;this.start=null;this.drag=null;this.canvas.classList.remove('calibrating');$('calibrate').textContent='标定设备';$('calibrate').setAttribute('aria-pressed','false');$('calibrationHint').hidden=true;if($('equipmentDialog').open)$('equipmentDialog').close();this.draw();if(resume)this.video.play().catch(e=>{$('error').hidden=false;$('error').textContent=e.message});
  }
}
