# 《影子请假了》WebAR 原型

一个用 MindAR 图像识别触发的手机网页 AR 微剧。故事、场景几何体、文字、交互与背景视觉为原创；最终识别图以学生提供的猫咪剪影为主体，经去底、转正和调色后嵌入原创图卡，并由 MindAR 编译器生成配套 `targets.mind`。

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

网页需要联网加载 MindAR 与 A-Frame CDN；图像目标文件 `targets.mind` 随项目发布。

## 文件

- `index.html`：手机页面与 AR 场景。
- `styles.css`：视觉样式。
- `app.js`：图像识别启动、剧情状态、点击与拖动互动。
- `target-card.svg`：最终识别图卡，另一台设备显示它供手机扫描。
- `targets.mind`：由最终图卡编译出的 MindAR 图像追踪数据。
- `target-card.svg`：最终识别图卡；其中嵌入了从学生提供的猫咪影子图中提取、转正并加边的剪影。
- `shadow-silhouette.png`：AR 中显示的猫咪影子透明图片层。`shadow-outline.png`：拖动光点成功后出现的金色轮廓光。`light-star.svg`：光点到达猫咪后显示的星芒。

MindAR 文档：<https://hiukim.github.io/mind-ar-js-doc/>。MindAR 开源代码与示例资源：<https://github.com/hiukim/mind-ar-js>。
