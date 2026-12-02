工位物料演示模型源码

运行网站不需要训练，也不需要独立显卡。此目录仅提供模型对应的标注、训练代码及实际选定的PyTorch权重。

依赖：Python 3.10，torch 2.3.1，ultralytics 8.3.0，onnx 1.16.2。训练时需要安装Ultralytics的常规依赖。
python train.py initial
python train.py refine
python train.py export

原始素材为用户提供的两段视频；24个检查画面、68个区域框。物料按组标注，纸箱内部分白色物料另由实时外观区域补充。
初轮冻结部分骨干后出现类别混淆，随后全层微调修正。最终采用refine的last.pt，即此处selected.pt；不是默认按最后一轮选取：在6个留出画面、置信度0.4、IoU0.5、四类合并统计下，best候选为TP12/FP5/FN6，last为TP13/FP3/FN5，因此采用last。留出片段来自相同视频，不代表跨车间性能。
模型输出类别：carton（纸箱）、material（物料组）、package（包装件）、wrapping（包装纸板）。
基础模型：https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt
代码与基础模型许可AGPL-3.0，许可证全文见../licenses/YOLOv10-AGPL-3.0.txt。
