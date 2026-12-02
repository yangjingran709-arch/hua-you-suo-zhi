const fs=require('fs/promises'),path=require('path');
const root=path.resolve(__dirname,'../..'),base='https://yangjingran709-arch.github.io/hua-you-suo-zhi/';
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.svg':'image/svg+xml','.wasm':'application/wasm','.woff':'font/woff'};
async function localRoute(context){await context.route('**/*',async route=>{const url=route.request().url();if(!url.startsWith(base))return route.abort();let rel=decodeURIComponent(new URL(url).pathname.slice('/hua-you-suo-zhi/'.length))||'index.html';const p=path.join(root,rel);if(!p.startsWith(root+'/'))return route.abort();try{await route.fulfill({status:200,contentType:types[path.extname(p)]||'application/octet-stream',body:await fs.readFile(p)});}catch{await route.fulfill({status:404,body:'missing '+rel});}});}
module.exports={localRoute,base};
