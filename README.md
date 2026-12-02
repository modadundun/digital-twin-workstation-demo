# 数字孪生视觉工位分析系统

江西财经大学 · 虚拟现实学院 · VR实验室（演示）。包含山东宏业发展集团与上海八斗科技有限公司两个工位视频入口。

**[下载 Windows 便携版](https://github.com/modadundun/digital-twin-workstation-demo/releases/latest/download/digital-twin-workstation-windows.zip)**

解压整个压缩包，双击“启动演示.cmd”，使用 Chrome 或 Edge 打开。Windows 10/11 64位，无需安装 Python 或 Node；演示模型与视频均随包提供，可离线使用。

- 人员、设备、工具、纸箱、物料组与包装件标注。
- 根据接触、物料移动与箱内关系推断拿取、放置、装箱或包裹整理。
- 当前操作、目标、最近记录和三维示意随实际画面变化。
- 支持本地视频、摄像头与设备框选标定。

![山东工位实页](assets/previews/shandong.png)

![上海工位实页](assets/previews/shanghai.png)

工位物料模型针对随附的两段视频适配，动作结果为视觉推断；三维内容为参数化示意。物料计数按区域/组计算，未做逐件产量、缺陷或合格率统计。其他视频和摄像头沿用通用物体模式。

单位文字及标识为演示界面元素；视频由用户提供，不据此认定拍摄企业或正式部署关系。模型与组件来源、许可、使用方法见[使用说明](使用说明.txt)和[licenses](licenses/)。物料训练源码、标注及选定权重在[training](training/)。
