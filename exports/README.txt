画有所指 · 独立前端源码

文件：index.html
样式全部位于 <style>，业务脚本全部位于 <script>，档案数据与逐帧清单已内嵌。
不需要 Node、npm 或打包工具。保存并双击 index.html 即可打开页面。

资源地址：https://yangjingran709-arch.github.io/hua-you-suo-zhi/assets/
图片、字体、逐帧 PNG、视频和 MediaPipe 模型通过上述 HTTPS 地址联网加载。
这些资源没有打包进本 ZIP；本文件不是完全离线版。
如果需要自托管，请将源码中的上述地址整体替换为自己的 assets/ 目录地址，并复制原仓库 assets/ 文件夹。
完整原项目： https://github.com/yangjingran709-arch/hua-you-suo-zhi

目录：
  index.html  完整页面、样式、脚本与档案数据
  README.txt  本说明

页面包含：首页、项目影像、四种手势入口及现有主题、画报档案、关于项目、详情与放大弹窗。
导航使用原有页面内锚点；点击四种手势卡片才进入互动界面。
摄像头需要浏览器许可。部分浏览器限制本地文件的摄像头或模型加载，遇到限制请使用 HTTPS 网站或本地 HTTP 服务；仍可通过手动滑杆浏览逐帧画面。
摄像头图像在浏览器本地处理。Windows/macOS 真机与真人摄像头仍需验收。
