import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises'
import {extname} from 'node:path'

// 将生产构建、纹理、模型与对应许可封到同一文档，便于离线双击打开。
const mime={'.mp3':'audio/mpeg','.wav':'audio/wav','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.json':'application/json'}
async function data(path) {
  const bytes=await readFile('dist'+path)
  return 'data:'+mime[extname(path)]+';base64,'+bytes.toString('base64')
}
let html=await readFile('dist/index.html','utf8')
const js=await readFile('dist'+html.match(/src="(\/assets\/[^"]+\.js)"/)[1],'utf8')
const css=await readFile('dist'+html.match(/href="(\/assets\/[^"]+\.css)"/)[1],'utf8')
const seal=await data('/seal.svg')
const pack={}
for(const dir of ['models','textures','audio']){
  for(const name of await readdir('dist/'+dir)){
    if(dir==='models'&&name==='wanderer.glb')continue
    const url='/'+dir+'/'+name
    pack[url]=await data(url)
  }
}
const license=await readFile('node_modules/three/LICENSE','utf8')
html=html.replaceAll('/seal.svg',seal)
  .replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+css+'</style>')
  .replace(/<script type="module"[^>]+><\/script>/,'')
  .replace('</body>',()=>'<script type="application/json" id="licenses">'+JSON.stringify({three:license})+'</script>\n<script>window.taoyuanFiles='+JSON.stringify(pack)+'</script>\n<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>\n</body>')
await mkdir('release',{recursive:true})
await writeFile('release/桃源渡.html',html)
console.log('离线版已输出至 release/桃源渡.html')
