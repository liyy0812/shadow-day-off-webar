# 《影子请假了》WebAR 原型

一个用 MindAR 图像识别触发的手机网页 AR 微剧。体验中的影子角色、场景几何体、文字、交互与背景视觉均为本项目原创；图像追踪的初版使用 MindAR 官方公开示例图卡及其配套 `.mind` 目标文件，便于先运行预览。

## 体验步骤

1. 在手机浏览器打开网页，点“打开相机，寻找影子”，并允许相机权限。
2. 在另一台设备打开首页的识别图，或电脑屏幕上显示它。手机对准完整图像，等 AR 影子出现。
3. 点“种子、纸条、星光”三枚理由卡，读完影子的三段回应。
4. 把发光星点拖到“影子”标记上。
5. 选择“邀请它回家”或“祝它独立生活”，看对应结局。

预计体验 45–75 秒。画面中使用的网页技术是 HTML/CSS/JavaScript、A-Frame 与 MindAR；MindAR 读取相机帧并跟踪识别图，A-Frame 在目标坐标系里绘制角色和物件，网页按钮负责剧情交互。

## 本地预览

相机必须通过安全上下文访问。可在项目目录用 Python 启动本地服务器，再在这台电脑的浏览器打开 `http://localhost:8000`；手机通过局域网访问时通常需要 HTTPS 才能启动相机，因此正式手机体验请用 HTTPS 部署。

```powershell
python -m http.server 8000
```

目前需要网络访问 MindAR/A-Frame CDN 和其示例目标文件。离线部署需要把这些库与目标文件一起本地化。

## 文件

- `index.html`：手机页面与 AR 场景。
- `styles.css`：视觉样式。
- `app.js`：图像识别启动、剧情状态、点击与拖动互动。
- `assets/target-card.svg`：本项目原创的故事概念图，当前预览版的识别目标使用 MindAR 官方示例图。

MindAR 文档：<https://hiukim.github.io/mind-ar-js-doc/>。MindAR 开源代码与示例资源：<https://github.com/hiukim/mind-ar-js>。
