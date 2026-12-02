"""Export the existing site as readable, inline HTML; no build tool required to run it."""
from pathlib import Path
import re,json,zipfile
root=Path(__file__).resolve().parents[1]
base='https://yangjingran709-arch.github.io/hua-you-suo-zhi/'
def resources(s):
 return s.replace('./assets/',base+'assets/')
imports=re.compile(r'import\s*\{([^}]+)\}\s*from\s*[\'"]([^\'"]+)[\'"]\s*;')
seen=set(); chunks=[]
def module(name):
 name=name.split('?')[0].removeprefix('./')
 if name in seen:return
 s=(root/name).read_text()
 for m in imports.finditer(s):module(m[2])
 seen.add(name)
 def imp(m):
  names=re.sub(r'\s+as\s+',':',m[1]); key=m[2].split('?')[0].removeprefix('./')
  return 'const {'+names+'} = __modules['+json.dumps(key)+'];'
 exports=re.findall(r'export\s+(?:const|let|var|function|class)\s+(\w+)',s)
 s=imports.sub(imp,s)
 s=re.sub(r'\bexport\s+(?=(?:const|let|var|function|class)\b)','',s)
 chunks.append('\n// ===== 原始文件：'+name+' =====\n__modules['+json.dumps(name)+'] = (() => {\n'+resources(s)+'\nreturn {'+','.join(exports)+'};\n})();\n')
html=(root/'index.html').read_text()
entries=re.findall(r'<script\b[^>]*src="\./([^"?]+)[^"]*"[^>]*>\s*</script>',html)
html=re.sub(r'<script\b[^>]*src="\./[^\"]+"[^>]*>\s*</script>','',html)
css=resources((root/'site.css').read_text())
html=re.sub(r'<link[^>]*href="\./site.css[^\"]*"[^>]*>','<style>\n/* 全站样式：按原文件顺序保留 */\n'+css+'\n</style>',html)
# Keep metadata and manifests inside the HTML, so opening from disk never fetches JSON via file://.
data={}
for p in [root/'data.json',*sorted((root/'assets').rglob('*.json'))]:
 try:data[p.relative_to(root).as_posix()]=json.loads(resources(p.read_text()))
 except (UnicodeError,json.JSONDecodeError):pass
bootstrap=r'''// ===== 内嵌档案与素材清单；图片、字体、视频和识别模型使用 HTTPS =====
const __assetBase = '''+json.dumps(base)+''';
const __data = '''+json.dumps(data,ensure_ascii=False)+''';
const __nativeFetch = window.fetch.bind(window);
window.fetch = function(input, options) {
 const value = typeof input === 'string' ? input : input.url;
 let key = value.split('?')[0].replace(/^\.\//, '');
 if (key.startsWith(__assetBase)) key = key.slice(__assetBase.length);
 if (Object.prototype.hasOwnProperty.call(__data, key)) return Promise.resolve(new Response(JSON.stringify(__data[key]), {headers:{'Content-Type':'application/json'}}));
 return __nativeFetch(input, options);
};
const __modules = Object.create(null);
'''
for entry in entries:
 if entry in ('main.js','performance.js'):
  chunks.append('\n// ===== 原始文件：'+entry+' =====\n(() => {\n'+resources((root/entry).read_text())+'\n})();\n')
 else:module(entry)
script=bootstrap+''.join(chunks)
script=script.replace('</script','<\\/script')
html=resources(html)
# Explicit structural comments retain the actual, independently clickable components.
html=re.sub(r'(<section\b[^>]*id="([^"]+)"[^>]*>)',lambda m:'\n<!-- 页面板块：'+m[2]+' -->\n'+m[1],html)
html=html.replace('<header','<!-- 顶部导航 -->\n<header',1).replace('<footer','<!-- 网站底部 -->\n<footer',1)
html=html.replace('</body>','<!-- 全部交互脚本：无需外部打包工具 -->\n<script>\n'+script+'\n</script>\n</body>')
out=root/'exports';out.mkdir(exist_ok=True)
(out/'index.html').write_text(html)
readme='''画有所指 · 独立前端源码

文件：index.html
样式全部位于 <style>，业务脚本全部位于 <script>，档案数据与逐帧清单已内嵌。
不需要 Node、npm 或打包工具。保存并双击 index.html 即可打开页面。

资源地址：'''+base+'''assets/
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
'''
(out/'README.txt').write_text(readme)
with zipfile.ZipFile(out/'huayou-standalone.zip','w',zipfile.ZIP_DEFLATED) as z:
 for name in ['index.html','README.txt']:z.write(out/name,name)
print('Exported',len(html.encode()),'bytes to',out/'index.html')
