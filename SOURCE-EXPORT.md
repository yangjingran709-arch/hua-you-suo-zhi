独立源码位于 exports/index.html，全部样式、业务脚本和档案清单已内嵌，无需打包工具。
图片、字体、视频和识别模型使用原站 HTTPS 资源，需要联网。目录与替换说明见 exports/README.txt。
下载包：exports/huayou-standalone.zip。
重新导出：python scripts/export-standalone.py。
样式修改后：python scripts/build-styles.py，再重新导出。
首屏采用响应式 WebP、WOFF2 和媒体按需加载，原始资源保留。
已使用 Chromium 模拟检查入口和脚本；本地 file:// 在当前测试环境受策略限制，Windows/macOS 摄像头权限需真机验证。
