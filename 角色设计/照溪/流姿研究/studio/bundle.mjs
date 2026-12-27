import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const dir=new URL('./',import.meta.url)
const file=(p)=>new URL(p,dir)
const {outputFiles}=await build({entryPoints:[fileURLToPath(file('study.ts'))],bundle:true,minify:true,write:false,platform:'browser',target:'es2022',legalComments:'none'})
const template=await readFile(file('page.html'),'utf8')
const data=await Promise.all(['initial_zhaoxi.glb','../../../../public/models/zhaoxi.glb','blade.glb'].map(p=>readFile(file(p),'base64')))
const compiled=outputFiles[0].text.replaceAll('</script','<\\/script')
let html=template.replace('<!-- 三维预览 -->',()=>'<script>window.files='+JSON.stringify(data)+';'+compiled+'</script>')
for(const name of ['01-衣装与背影','02-御剑身法']){
  html=html.replace(name+'.png','data:image/png;base64,'+await readFile(file('../'+name+'.png'),'base64'))
}
await writeFile(file('../照溪·衣装与身法.html'),html,'utf8')
console.log('已打包离线对照页',Math.round(html.length/1048576*10)/10,'MB')
