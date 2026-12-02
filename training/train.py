from pathlib import Path
import os,sys,yaml,torch
from ultralytics import YOLO
HERE=Path(__file__).resolve().parent
os.chdir(HERE)
os.environ['YOLO_AUTOINSTALL']='false'
os.environ['WANDB_DISABLED']='true'
if __name__=='__main__':
 torch.set_num_threads(2)
 cfg=yaml.safe_load((HERE/'data.yaml').read_text(encoding='utf-8'));cfg['path']=str(HERE/'dataset');(HERE/'data.yaml').write_text(yaml.safe_dump(cfg,allow_unicode=True),encoding='utf-8')
 stage=sys.argv[1] if len(sys.argv)>1 else 'initial'
 common=dict(data=str(HERE/'data.yaml'),imgsz=320,batch=8,device=0,workers=0,cache=False,project=str(HERE),exist_ok=True,pretrained=True,optimizer='AdamW',cos_lr=True,amp=False,plots=False,save=True,verbose=False,hsv_h=.01,hsv_s=.25,hsv_v=.25)
 if stage=='initial':
  model=YOLO('yolov8n.pt');model.train(**common,name='run',epochs=160,lr0=.001,patience=35,freeze=8,close_mosaic=15,mosaic=.6,degrees=6,translate=.08,scale=.25,fliplr=.3)
 elif stage=='refine':
  model=YOLO(str(HERE/'run/weights/last.pt'));model.train(**common,name='refine',epochs=240,lr0=.002,patience=0,freeze=0,close_mosaic=10,mosaic=0,degrees=3,translate=.03,scale=.08,fliplr=0)
 elif stage=='export':
  YOLO(str(HERE/'selected.pt')).export(format='onnx',imgsz=320,opset=17,simplify=False,dynamic=False)
 else:raise ValueError('Use initial, refine or export')
