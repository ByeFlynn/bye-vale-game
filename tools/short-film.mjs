import {chromium} from 'playwright-core'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const ffmpeg=process.env.FFMPEG||execFileSync('python',['-X','utf8','-c','import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'],{encoding:'utf8'}).trim()
const run=args=>execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y',...args],{stdio:'inherit',windowsHide:true})
const scout=process.argv.includes('--scout')
const folder=scout?'.qa/short/scout':'.qa/short/render'
const fps=30
const duration=55
const n=fps*duration
const skip=scout?15:1
const url=process.env.FILM_URL||'http://127.0.0.1:5192/'
await mkdir(folder,{recursive:true})
await mkdir('proof/短片',{recursive:true})
if(!process.argv.includes('--encode')){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--force_low_power_gpu','--disable-background-timer-throttling']})
 try{
  const page=await browser.newPage({viewport:scout?{width:324,height:576}:{width:1080,height:1920}})
  const errors=[]
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,450));errors.push(m.text().slice(0,200))}})
  const html=(await readFile('index.html','utf8')).replace('/src/main.ts','/tools/short-scene.ts')
  await page.route('**/film.html?*',r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html}))
  await page.goto(url+'film.html?capture=video')
  await page.waitForFunction(()=>window.film||document.body.dataset.error,null,{timeout:60000})
  assert.deepEqual(errors,[])
  const start=Date.now()
  const resume=scout?0:Number(process.argv.find(v=>v.startsWith('--from='))?.slice(7)||0)
  // 如果中断，从已保存的最后一段继续。先等步长重放环境、动作与音频时钟。
  if(resume)await page.evaluate(({resume,fps})=>{
    for(let i=0;i<resume;i++)window.film.frame(i/fps,1/fps,i%90===0||i===resume-1)
  },{resume,fps})
  for(let i=resume;i<n;i+=skip){
    const jpg=await page.evaluate(({i,skip,fps})=>{
      for(let j=Math.max(0,i-skip+1);j<i;j++)window.film.frame(j/fps,1/fps,false)
      return window.film.frame(i/fps,skip/fps,true)
    },{i,skip,fps})
    await writeFile(folder+'/'+String(i/skip).padStart(4,'0')+'.jpg',Buffer.from(jpg,'base64'))
    if(i%150===0)console.log('短片秒数',i/fps,'用时',Math.round((Date.now()-start)/1000))
  }
  const {pcm,peak,visible}=await page.evaluate(()=>window.film.mixdown())
  assert.deepEqual(errors,[])
  assert.ok(peak>.01&&peak<1)
  if(!scout)assert.equal(visible,384)
  console.log('主角入画帧数',visible,'音频峰值',peak)
  await writeFile(folder+'/mix.pcm',Buffer.from(pcm,'base64'))
 }finally{await browser.close()}
}
// 缩略格用于核对场景切换、视线、主体出入画和穿帮。
for(let j=0;j<4;j++){
 run(['-framerate',String(fps/skip),'-start_number',String(j*30*15/skip),'-i',folder+'/%04d.jpg','-vf',
   (scout?'':'select=not(mod(n\\,15)),')+'scale=180:320,tile=6x5:padding=2:margin=2:color=0x101619','-q:v','3','-frames:v','1',folder+'/sheet'+j+'.jpg'])
}
if(!scout){
 const output='proof/短片/月照桃源·御剑云门.mp4'
 run(['-framerate','30','-i',folder+'/%04d.jpg','-f','s16le','-ar','48000','-ac','2','-i',folder+'/mix.pcm',
   '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,eq=gamma=1.045:saturation=1.04,fade=t=out:st=54.13:d=0.85',
   '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:v','libx264','-preset','fast','-crf','17','-maxrate','18M','-bufsize','30M',
   '-af','volume=6.9dB,afade=t=out:st=53.16:d=1.83','-c:a','aac','-ar','48000','-b:a','224k','-movflags','+faststart','-t','55',output])
 run(['-ss','0.967','-i',output,'-frames:v','1','-q:v','1','proof/短片/月照桃源·封面.jpg'])
}
