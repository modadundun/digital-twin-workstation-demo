import * as THREE from 'three';
import {OrbitControls} from './vendor/three/OrbitControls.js';
export class EquipmentView{
  constructor(host,onSelect){
    this.host=host;this.onSelect=onSelect;this.groups=new Map();this.materialObjects=new Map();this.selected=null;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#102638');this.scene.fog=new THREE.Fog('#102638',12,22);
    this.camera=new THREE.PerspectiveCamera(38,1,.1,50);this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.outputColorSpace=THREE.SRGBColorSpace;host.append(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xd7faff,0x26384e,2));const light=new THREE.DirectionalLight(0xffffff,2.8);light.position.set(3,7,5);this.scene.add(light);const fill=new THREE.DirectionalLight(0x54c7ef,1);fill.position.set(-4,3,-3);this.scene.add(fill);
    this.scene.add(new THREE.GridHelper(18,36,0x40627b,0x223d52));
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.target.set(0,.4,.3);this.controls.enablePan=false;this.controls.minDistance=3;this.controls.maxDistance=16;this.controls.maxPolarAngle=Math.PI*.47;this.controls.addEventListener('change',()=>this.render());
    this.labelLayer=document.createElement('div');this.labelLayer.className='three-labels';host.append(this.labelLayer);
    this.empty=document.createElement('span');this.empty.className='three-empty';this.empty.textContent='标定设备后显示示意';host.append(this.empty);
    this.renderer.domElement.setAttribute('aria-label','可拖动旋转的三维设备示意');
    let down;this.renderer.domElement.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);this.renderer.domElement.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;const r=this.renderer.domElement.getBoundingClientRect();const p=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);const ray=new THREE.Raycaster();ray.setFromCamera(p,this.camera);const hit=ray.intersectObjects([...this.groups.values()].map(v=>v.group),true)[0];if(hit)this.onSelect(hit.object.userData.equipment)});
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resetCamera();
  }
  resetCamera(){this.camera.position.set(5.4,4.5,6.8);this.controls.target.set(0,.4,.3);this.controls.update();this.resize()}
  resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);this.render()}
  build(record){
    const group=new THREE.Group(),body=new THREE.MeshPhongMaterial({color:0x3c8793,specular:0x8caeb9,shininess:55}),frame=new THREE.MeshPhongMaterial({color:0x526c78,shininess:25}),rim=new THREE.MeshPhongMaterial({color:0xa4bec5,shininess:70});
    const add=(geometry,material,x,y,z)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.userData.equipment=record.id;group.add(mesh);return mesh};
    const beam=(w,h,d,x,y,z)=>add(new THREE.BoxGeometry(w,h,d),frame,x,y,z);
    const width=Math.max(1.4,Math.min(3,record.box.w*6));
    if(record.kind==='drum'){
      for(const z of [-.4,.4]){const mesh=add(new THREE.CylinderGeometry(.34,.34,width*.82,28),body,0,.84,z);mesh.rotation.z=Math.PI/2;for(const x of [-width*.41,width*.41]){const end=add(new THREE.CylinderGeometry(.36,.36,.07,28),rim,x,.84,z);end.rotation.z=Math.PI/2;beam(.14,.55,.16,x,.4,z)}}
      beam(width,.14,1.3,0,.2,0);for(const z of [-.64,.64])beam(width,.09,.08,0,.55,z);
     }else if(record.kind==='conveyor'||record.kind==='bench'){
      const length=record.kind==='conveyor'?2.9:1.7;
      add(new THREE.BoxGeometry(width,.12,length),body,0,.85,0);
      for(const x of [-width*.44,width*.44])for(const z of [-length*.4,length*.4])beam(.09,.8,.09,x,.4,z);
      for(const x of [-width/2,width/2])beam(.07,.13,length,x,.96,0);
      if(record.kind==='conveyor'){for(let z=-length*.44;z<length*.45;z+=.32){const roller=add(new THREE.CylinderGeometry(.055,.055,width*.94,12),rim,0,.93,z);roller.rotation.z=Math.PI/2}}
    }else if(record.kind==='tool'){
      const roll=add(new THREE.CylinderGeometry(.38,.38,.45,28),rim,0,.9,0);roll.rotation.x=Math.PI/2;
      add(new THREE.BoxGeometry(.15,.65,.25),body,.35,.4,.15);beam(.85,.12,.45,.1,.65,0);beam(.12,.28,.45,-.4,.8,0);
    }else if(record.kind==='rack'){
      for(const x of [-width/2,width/2])for(const z of [-.5,.5])beam(.09,1.15,.09,x,.575,z);
      for(const y of [.3,.76,1.12]){for(const z of [-.5,.5])beam(width,.07,.07,0,y,z);for(const x of [-width/2,width/2])beam(.07,.07,1,x,y,0)}
    }else{beam(width,.16,1.15,0,.13,0);add(new THREE.BoxGeometry(width*.75,.95,.85),body,0,.7,0);add(new THREE.BoxGeometry(width*.38,.3,.04),new THREE.MeshPhongMaterial({color:0x0d2534}),0,.85,.45)}
    const helper=new THREE.BoxHelper(group,0x4ee1f2);helper.visible=false;this.scene.add(group,helper);
    const label=document.createElement('button');label.type='button';label.textContent=record.name;label.setAttribute('aria-label','选择三维设备 '+record.name);label.onclick=()=>this.onSelect(record.id);this.labelLayer.append(label);
    return {group,helper,label,body,record};
  }
  setRecords(records){
    for(const v of this.groups.values()){this.scene.remove(v.group,v.helper);v.group.traverse(m=>{if(m.geometry)m.geometry.dispose();if(m.material)m.material.dispose()});v.helper.geometry.dispose();v.helper.material.dispose();v.label.remove()}
    this.groups.clear();for(const r of records)this.groups.set(r.id,this.build(r));this.empty.hidden=!!records.length;this.update([],this.selected);
  }
  update(matches,selected){
    this.selected=selected;const byId=new Map(matches.map(m=>[m.id,m]));
    for(const [id,v]of this.groups){const m=byId.get(id),b=m||v.record.box;v.group.position.set((b.x+b.w/2-.5)*6,0,(b.y+b.h/2-.5)*5);const active=!!m;v.body.color.set(active?0x3e8794:0x394956);v.body.emissive.set(id===selected&&active?0x0b4b56:0x000000);v.helper.visible=id===selected;v.helper.update();v.label.classList.toggle('selected',id===selected);v.label.setAttribute('aria-pressed',String(id===selected));v.label.classList.toggle('unmatched',!active)}this.render();
  }
  setMaterials(objects,phase){
    const present=new Set(objects.map(b=>b.id));
    for(const [id,item]of this.materialObjects)if(!present.has(id)){this.scene.remove(item.group);item.group.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});this.materialObjects.delete(id)}
    for(const b of objects){
      let item=this.materialObjects.get(b.id);
      if(item&&item.name!==b.name){this.scene.remove(item.group);item.group.traverse(m=>{m.geometry?.dispose();m.material?.dispose()});this.materialObjects.delete(b.id);item=null}
      if(!item){
        const group=new THREE.Group(),material=new THREE.MeshPhongMaterial({color:b.name==='material'?0xe7e9e2:0xb58951,shininess:15});
        const add=(w,h,d,x,y,z)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);group.add(m)};
        if(b.name==='carton'){add(1.05,.05,.8,0,.03,0);for(const z of [-.4,.4])add(1.05,.55,.04,0,.3,z);for(const x of [-.52,.52])add(.04,.55,.8,x,.3,0)}
        else if(b.name==='wrapping')add(1.5,.035,1,0,.04,0);
        else if(b.name==='package')add(1.1,.38,.6,0,.2,0);
        else{for(const x of [-.25,.25])add(.4,.28,.38,x,.15,0)}
        item={group,material,name:b.name};this.materialObjects.set(b.id,item);this.scene.add(group);
      }
      item.group.position.set((b.x+b.w/2-.5)*6,.65,(b.y+b.h/2-.5)*5);item.material.emissive.set((b.near||b.held)&&phase!=='observe'?0x403710:0x000000);
    }
    this.render();
  }
  render(){
    this.renderer.render(this.scene,this.camera);const w=this.host.clientWidth,h=this.host.clientHeight;
    for(const v of this.groups.values()){const p=v.group.position.clone().add(new THREE.Vector3(0,1.48,0)).project(this.camera);v.label.style.left=Math.max(63,Math.min(w-63,(p.x+1)*w/2))+'px';v.label.style.top=Math.max(20,Math.min(h-20,(1-p.y)*h/2))+'px';v.label.hidden=p.z>1}
  }
}
