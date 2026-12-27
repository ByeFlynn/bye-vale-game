import {chromium} from 'playwright-core'
import {spawn,execFileSync} from 'node:child_process'
import {mkdir,copyFile} from 'node:fs/promises'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--force_low_power_gpu','--disable-background-timer-throttling']})
const hero=process.argv.includes('--hero')
const out=hero?'proof/照溪/照溪御剑.mp4':'proof/全程/云门问月.mp4'
const hz=24
const remix=process.argv.includes('--remix')
const base=hero?'.qa/audio/hero':'.qa/audio/tour'
try{
  await mkdir(hero?'proof/照溪':'proof/全程',{recursive:true})
  await mkdir('.qa/audio',{recursive:true})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.goto((process.env.TAOYUAN_URL||'http://127.0.0.1:5192/')+'?capture=video&q=2')
  await page.waitForSelector('body[data-ready]',{state:'attached',timeout:50000})
  await page.evaluate(async({duration,remix})=>{
    const p=window.preview
    p.stop()
    await p.audio.record(duration)
    if(remix)p.renderer.render=()=>{}
  },{duration:hero?22:91,remix})
  await page.keyboard.press('h')
  const ffmpeg=process.env.FFMPEG||execFileSync('python',['-X','utf8','-c','import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'],{encoding:'utf-8'}).trim()
  const proc=remix?null:spawn(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate',String(hz),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','20','-maxrate','11M','-bufsize','15M','-movflags','+faststart','-an',base+'-silent.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=proc?once(proc,'exit'):null
  let completed=0,count=0
  try{
    if(hero){
      await page.keyboard.press('6')
      await page.mouse.move(115,400)
      await page.mouse.down()
    }
    // 按游戏时钟推进，保留起降、引灵及开门原速，赶路稍加快并缩短静止对白。
    for(let i=0;i<hz*(hero?21:90);i++){
      if(hero){
        // 按游戏内的拖动灵敏度从正面绕到背后，再播放一趟御剑预览。
        if(i<hz*5.5){
          const t=Math.min(1,Math.max(0,(i/hz-1.25)/3.88))
          await page.mouse.move(115+550*t*t*(3-2*t),400)
        }else if(i===hz*5.5){
          await page.mouse.up()
          await page.keyboard.press('7')
        }
      }else if(i===hz*1.5)await page.keyboard.press('p')
      const {jpg,state}=await page.evaluate(({hz,hero,i,remix})=>{
        const p=window.preview
        if(hero&&i<=hz*2.5){
          // 由面部近景逐渐退至全身，用真实滚轮输入复现近观的取景变化。
          const distance=j=>{
            const f=Math.max(0,Math.min(1,(j/hz-.7)/1.8))
            return .576+1.61*f*f*(3-2*f)
          }
          const deltaY=(distance(i)-(i===0?2.31:distance(i-1)))/.00142
          p.renderer.domElement.dispatchEvent(new WheelEvent('wheel',{deltaY}))
        }
        const s=p.state()
        const factor=hero?1:s.busy==='talk'?3.7:s.flight>=0||s.stage===4||s.stage>=6?1:s.busy?1.08:1.34
        p.audio.at(i/hz)
        p.frame(factor/hz)
        if(remix)return {jpg:'',state:p.state()}
        const data=document.querySelector('#game').toDataURL('image/jpeg',.932)
        return {jpg:data.substring(data.indexOf(',')+1),state:p.state()}
      },{hz,hero,i,remix})
      if(proc&&!proc.stdin.write(Buffer.from(jpg,'base64')))await once(proc.stdin,'drain')
      if(count++%(hz*10)===0)console.log('已输出',i/hz,'秒，当前进度',state.stage)
      if(hero){
        assert.equal(state.photo,i<hz*5.5?6:7)
        if(state.flight===1)completed++
      }else if(state.stage===7&&++completed>=hz*2.75)break
    }
  }finally{proc?.stdin.end()}
  if(done)assert.equal((await done)[0],0)
  // 画面按固定帧率录制，声音按同一帧的时间戳离线渲染，不受截图耗时影响。
  const raw=await page.evaluate(async seconds=>{
    const engine=window.preview.audio
    engine.at(seconds)
    const audio=await engine.finish()
    const n=Math.round(seconds*audio.sampleRate)
    const a=audio.getChannelData(0),b=audio.getChannelData(1)
    const pcm=new Int16Array(n*2)
    let peak=0
    for(let i=0;i<n;i++){
      peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]))
      pcm[2*i]=Math.round(Math.max(-1,Math.min(1,a[i]))*32767)
      pcm[2*i+1]=Math.round(Math.max(-1,Math.min(1,b[i]))*32767)
    }
    const data=new Uint8Array(pcm.buffer),chunks=[]
    for(let j=0;j<data.length;j+=24576)chunks.push(btoa(String.fromCharCode(...data.subarray(j,j+24576))))
    return {data:chunks.join(''),peak}
  },count/hz)
  console.log('混音峰值',raw.peak)
  assert.ok(raw.peak>.001&&raw.peak<1)
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-i',remix?out:base+'-silent.mp4',
    '-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-map','0:v:0','-map','1:a:0','-c:v','copy',
    '-c:a','aac','-b:a','192k','-movflags','+faststart',base+'-mix.mp4'],
    {input:Buffer.from(raw.data,'base64'),windowsHide:true})
  assert.deepEqual(errors,[])
  assert.ok(completed>0)
  await copyFile(base+'-mix.mp4',out)
  console.log(hero?'已录制照溪转身与御剑，视频时长':'已录到仙门结局，视频时长',count/hz,'秒')
}finally{await browser.close()}
