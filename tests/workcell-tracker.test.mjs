import test from 'node:test';
import assert from 'node:assert/strict';
import {WorkcellTracker} from '../workcell-tracker.mjs';
import {CameraMotion} from '../camera-motion.mjs';
import {cartonContents} from '../carton-contents.mjs';
const material=x=>({name:'material',x,y:.5,w:.1,h:.1,score:.9});
const box={name:'carton',x:.2,y:.5,w:.25,h:.3,score:.9};
function move(t,x,stamp,hands=[{x,y:.55}]){return t.update([material(x),box],hands,stamp,'shandong')}
test('conveyor movement and hand approach alone create no picking event',()=>{
  const t=new WorkcellTracker();for(let i=0;i<6;i++)move(t,.7-i*.03,i*200,[]);assert.equal(t.events.length,0);
  t.reset();for(let i=0;i<6;i++)move(t,.6,i*200,[{x:.75-i*.03,y:.55}]);assert.equal(t.events.length,0);
});
test('co-motion toward carton creates picking; visible settling after hand exit creates loading',()=>{
  const t=new WorkcellTracker();move(t,.65,0);move(t,.62,200);move(t,.58,400);move(t,.4,600);move(t,.34,800,[{x:.58,y:.55}]);move(t,.34,1000,[{x:.58,y:.55}]);move(t,.34,1200,[{x:.58,y:.55}]);
  assert.deepEqual(t.events.map(e=>e.action),['疑似装入','疑似拿取']);
  for(let i=0;i<4;i++)move(t,.34,1200,[]);assert.equal(t.events.length,2);
});
test('occlusion does not complete a placement, and a backward seek clears history',()=>{
  const t=new WorkcellTracker();move(t,.65,0);move(t,.62,200);move(t,.58,400);
  t.update([],[],600,'shandong');t.update([],[],1000,'shandong');move(t,.34,1200,[]);
  assert.deepEqual(t.events.map(e=>e.action),['疑似拿取']);move(t,.65,0,[]);assert.equal(t.events.length,0);
});
test('camera displacement is removed before deciding object/hand co-motion',()=>{
  const t=new WorkcellTracker();move(t,.6,0);
  for(let i=1;i<6;i++){const dx=.02*i;t.update([{...material(.6+dx)}, {...box,x:box.x+dx}],[{x:.6+dx,y:.55}],i*200,'shandong',{scale:1,dx:.02,dy:0,valid:true})}
  assert.equal(t.events.length,0);t.update([material(.4),box],[{x:.4,y:.55}],1400,'shandong',{scale:1,dx:0,dy:0,valid:false});assert.equal(t.events.length,0);
});
test('background block matching measures actual image translation',()=>{
  const w=96,h=144,a=new Float32Array(w*h),b=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=(x*31+y*17+x*y*7)%255;
  for(let y=2;y<h;y++)for(let x=3;x<w;x++)b[y*w+x]=a[(y-2)*w+x-3];
  const m=new CameraMotion();m.update({w,h,data:a});const camera=m.update({w,h,data:b});assert.equal(camera.valid,true);assert.ok(Math.abs(camera.dx-3/w)<.01);assert.ok(Math.abs(camera.dy-2/h)<.01);
});
test('carton appearance finds a textured white product, excludes blank surfaces and duplicates',()=>{
  const w=100,h=100,p=new Uint8ClampedArray(w*h*4),box={x:.2,y:.3,w:.5,h:.6};
  for(let i=0;i<w*h;i++)p.set([160,120,70,255],i*4);
  for(let y=48;y<72;y++)for(let x=32;x<57;x++)p.set([225,228,230,255],(y*w+x)*4);
  for(let y=56;y<64;y++)for(let x=39;x<49;x++)p.set([35,40,55,255],(y*w+x)*4);
  const found=cartonContents(p,w,h,[box],[]);assert.equal(found.length,1);assert.ok(found[0].x>.29&&found[0].x<.34);
  assert.equal(cartonContents(p,w,h,[box],found).length,0);
  for(let y=48;y<72;y++)for(let x=32;x<57;x++)p.set([220,213,186,255],(y*w+x)*4);
  for(let y=56;y<64;y++)for(let x=39;x<49;x++)p.set([35,40,55,255],(y*w+x)*4);
  assert.equal(cartonContents(p,w,h,[box],[]).length,0);
  for(let i=0;i<w*h;i++)p.set([160,120,70,255],i*4);
  for(let y=48;y<72;y++)for(let x=61;x<70;x++)p.set([225,228,230,255],(y*w+x)*4);
  for(let y=56;y<64;y++)for(let x=64;x<67;x++)p.set([35,40,55,255],(y*w+x)*4);
  assert.equal(cartonContents(p,w,h,[box],[]).length,0);
  p.fill(230);assert.equal(cartonContents(p,w,h,[box],[]).length,0);
});
test('downward co-motion inside the carton is a placement cue, not a completed loading',()=>{
  const t=new WorkcellTracker();
  for(let i=0;i<3;i++)t.update([{...material(.3),y:.55+i*.03},box],[{x:.33,y:.56+i*.03}],i*200,'shandong');
  assert.equal(t.current.phase,'place');assert.equal(t.current.label,'放置入箱');assert.ok(t.events.some(e=>e.action==='放置迹象'));assert.ok(!t.events.some(e=>e.action==='疑似装入'));
});
test('in-box motion must settle with a visible hand leaving before a placement record',()=>{
  for(const visible of [false,true]){
    const t=new WorkcellTracker();move(t,.33,0,[{x:.33,y:.55}]);move(t,.3,200,[{x:.3,y:.55}]);
    move(t,.3,400,visible?[{x:.48,y:.55}]:[]);move(t,.3,600,visible?[{x:.8,y:.2}]:[]);
    assert.equal(t.events.some(e=>e.action==='疑似放置'),visible);
  }
});
test('a held object does not complete loading when all hands disappear',()=>{
  const t=new WorkcellTracker();move(t,.65,0);move(t,.62,200);move(t,.58,400);move(t,.4,600);
  for(let stamp=800;stamp<=1800;stamp+=200)move(t,.34,stamp,[]);
  assert.ok(!t.events.some(e=>e.action==='疑似装入'||e.action==='疑似放置'));
});
test('an interrupted candidate cannot accumulate its debounce time',()=>{
  const t=new WorkcellTracker(),carton={name:'carton',x:.2,y:.2,w:.4,h:.4};
  for(const [stamp,x]of [[0,.30],[150,.30],[300,.32],[450,.32],[600,.34]])t.update([{name:'material',x,y:.4,w:.1,h:.1},carton],[{x:x+.05,y:.45}],stamp,'shandong');
  assert.equal(t.current.phase,'contact');assert.ok(!t.events.some(e=>e.action==='疑似装箱'));
  t.update([{name:'material',x:.36,y:.4,w:.1,h:.1},carton],[{x:.41,y:.45}],750,'shandong');assert.equal(t.current.phase,'load');
});
test('a neural material observation clears the previous in-carton appearance label',()=>{
  const t=new WorkcellTracker();t.update([{...material(.3),displayName:'箱内物料',method:'appearance'}],[],0,'shandong');
  const now=t.update([material(.31)],[],200,'shandong');assert.equal(now[0].displayName,undefined);assert.equal(now[0].method,undefined);
});
