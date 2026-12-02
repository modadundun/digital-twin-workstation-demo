import {ObjectModel} from './yolo.js';
import {HandLandmarker} from './vendor/vision_bundle.mjs';
import {InteractionTracker} from './tracker.mjs';
const labels={'person':'人员','bicycle':'自行车','car':'汽车','motorcycle':'摩托车','airplane':'飞机','bus':'公交车','train':'火车','truck':'卡车','boat':'船','traffic light':'信号灯','fire hydrant':'消防栓','stop sign':'停止标志','parking meter':'停车计时器','bench':'长椅','bird':'鸟','cat':'猫','dog':'狗','horse':'马','sheep':'羊','cow':'牛','elephant':'象','bear':'熊','zebra':'斑马','giraffe':'长颈鹿','backpack':'背包','umbrella':'雨伞','handbag':'手提包','tie':'领带','suitcase':'行李箱','frisbee':'飞盘','skis':'滑雪板','snowboard':'单板滑雪板','sports ball':'球','kite':'风筝','baseball bat':'球棒','baseball glove':'棒球手套','skateboard':'滑板','surfboard':'冲浪板','tennis racket':'网球拍','bottle':'瓶子','wine glass':'高脚杯','cup':'杯子','fork':'叉子','knife':'刀具','spoon':'勺子','bowl':'碗','banana':'香蕉','apple':'苹果','sandwich':'三明治','orange':'橙子','broccoli':'西兰花','carrot':'胡萝卜','hot dog':'热狗','pizza':'披萨','donut':'甜甜圈','cake':'蛋糕','chair':'椅子','couch':'沙发','potted plant':'盆栽','bed':'床','dining table':'桌子','toilet':'马桶','tv':'显示器','laptop':'笔记本电脑','mouse':'鼠标','remote':'遥控器','keyboard':'键盘','cell phone':'手机','microwave':'微波炉','oven':'烤箱','toaster':'烤面包机','sink':'水槽','refrigerator':'冰箱','book':'书本','clock':'时钟','vase':'花瓶','scissors':'剪刀','teddy bear':'玩偶','hair drier':'吹风机','toothbrush':'牙刷'};
const handLinks=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
const $=id=>document.getElementById(id);
const translate=name=>labels[name]||name;
export class StationAnalyzer{
  constructor(){this.generation=0;this.tracker=new InteractionTracker();this.work=document.createElement('canvas');this.reset()}
  async init(files){
    this.detector=new ObjectModel();await this.detector.init();
    this.handsModel=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'./models/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.35,minHandPresenceConfidence:.35,minTrackingConfidence:.5});
  }
  reset(){this.generation++;this.tracker.reset();this.lastRun=-Infinity;this.lastMediaTime=-1;this.hands=[];this.objects=[];this.origin=null;if($('operation')){$('operation').textContent='等待操作';$('operationObject').textContent='';$('objectList').textContent='等待检测';$('objectCount').textContent='0';$('personCount').textContent='0';$('eventList').textContent='暂无拿放记录'}}
  async infer(video,now){
    if(video.currentTime<this.lastMediaTime-.1)this.reset();
    const generation=this.generation,stamp=video.currentTime*1000;this.lastMediaTime=video.currentTime;this.lastRun=now;
    const s=Math.min(1,640/video.videoWidth);this.work.width=Math.round(video.videoWidth*s);this.work.height=Math.round(video.videoHeight*s);this.work.getContext('2d').drawImage(video,0,0,this.work.width,this.work.height);
    this.hands=this.handsModel.detectForVideo(this.work,now).landmarks;
    const boxes=await this.detector.detect(this.work);
    if(generation!==this.generation)return;
    this.objects=this.tracker.update(boxes,this.hands,stamp);this.render();
  }
  label(name){return translate(name)}
  render(){
    const counts=new Map();for(const d of this.objects)counts.set(d.name,(counts.get(d.name)||0)+1);
    $('objectCount').textContent=String(this.objects.length);$('personCount').textContent=String(this.objects.filter(o=>o.name==='person').length);$('objectList').replaceChildren();
    if(!counts.size)$('objectList').textContent='未检测到物体';
    for(const [name,count]of counts){const row=document.createElement('div');row.className='object-row';const n=document.createElement('span');n.textContent=translate(name);const v=document.createElement('strong');v.textContent=String(count);row.append(n,v);$('objectList').append(row)}
    const current=this.tracker.current;const event=this.tracker.events[0];const recent=event&&this.lastMediaTime*1000-event.stamp<1900;
    $('operation').textContent=recent?event.action:current?current.phase:this.objects.some(o=>o.name==='person')?'检测到人员':'等待检测';
    $('operationObject').textContent=translate(recent?event.name:current?.name||'');
    $('eventList').replaceChildren();if(!this.tracker.events.length)$('eventList').textContent='暂无拿放记录';
    for(const e of this.tracker.events){const row=document.createElement('div');row.className='event-row';const time=document.createElement('time');const sec=Math.floor(e.stamp/1000);time.textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');const text=document.createElement('span');text.textContent=e.action+' · '+translate(e.name);row.append(time,text);$('eventList').append(row)}
  }
  draw(canvas,video,mirrored){
    const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);const w=r.width,h=r.height;if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}const ctx=canvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);if(!video.videoWidth)return;const s=Math.min(w/video.videoWidth,h/video.videoHeight),vw=video.videoWidth*s,vh=video.videoHeight*s,dx=(w-vw)/2,dy=(h-vh)/2;const map=p=>[mirrored?w-dx-p.x*vw:dx+p.x*vw,dy+p.y*vh];
    ctx.lineWidth=1.8;ctx.lineCap='round';ctx.strokeStyle='#b5f43d';ctx.fillStyle='#dfffaa';
    for(const hand of this.hands){for(const [a,b]of handLinks){ctx.beginPath();ctx.moveTo(...map(hand[a]));ctx.lineTo(...map(hand[b]));ctx.stroke()}for(const p of hand){ctx.beginPath();ctx.arc(...map(p),2,0,Math.PI*2);ctx.fill()}}
    ctx.font='bold 14px SimSun,serif';
    for(const o of this.objects){const [x0,y0]=map({x:mirrored?o.x+o.w:o.x,y:o.y}),bw=o.w*vw,bh=o.h*vh;const x=Math.max(dx,Math.min(x0,dx+vw)),y=Math.max(dy,Math.min(y0,dy+vh));const width=Math.min(bw,dx+vw-x),height=Math.min(bh,dy+vh-y);if(width<=0||height<=0)continue;const color=o.name==='person'?(o.id%2?'#ff3030':'#ed23ff'):'#ffff00';ctx.strokeStyle=color;ctx.lineWidth=2;ctx.strokeRect(x,y,width,height);const label=translate(o.name)+'-'+o.id,tw=ctx.measureText(label).width+14,tx=Math.min(x,w-tw),ty=Math.max(dy,y-24);ctx.fillStyle=color;ctx.fillRect(tx,ty,tw,23);ctx.fillStyle=o.name==='person'?'#ffffff':'#111111';ctx.fillText(label,tx+7,ty+16)}
  }
}
