import {chromium} from 'playwright-core'
import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const low=process.argv.includes('--low')
const quality=low?0:2
const dedicated=process.argv.includes('--dedicated')
const gpu=dedicated?'--force_high_performance_gpu':'--force_low_power_gpu'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11',gpu,'--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']})
const results=[]
try{
  const page=await browser.newPage({viewport:low?{width:1280,height:720}:{width:1920,height:1080}})
  page.on('pageerror',error=>results.push(error.message))
  page.on('console',m=>{if(m.type()==='error')results.push(m.text())})
  const base=process.env.TAOYUAN_URL||'http://127.0.0.1:5192/'
  await page.goto(base+'?capture=bench&q='+quality+(dedicated?'&dedicated=1':'&integrated=1'))
  await page.waitForSelector('body[data-ready]',{state:'attached'})
  await mkdir('proof/全程',{recursive:true})
  const meta=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas')
    const gl=canvas.getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'未知',pixels:[canvas.width,canvas.height],
      loadMs:Math.round(performance.now()),transferredBytes:location.protocol==='file:'?null:performance.getEntriesByType('resource').reduce((a,b)=>a+b.transferSize,0)}
  })
  console.log(meta)
  await page.keyboard.press('p')
  await page.waitForTimeout(2500)
  await page.keyboard.press('r')
  await page.waitForTimeout(700)
  const summary=await page.evaluate(async()=>{
    const frames=[],peaks=[],draws=[],areas=new Set()
    let start=0,prev=0,end=-1
    const stages=[],stalls=[]
    const key=code=>{
      window.dispatchEvent(new KeyboardEvent('keydown',{code}))
      window.dispatchEvent(new KeyboardEvent('keyup',{code}))
    }
    await new Promise(resolve=>{
      function next(now){
        if(!start)start=now
        if(prev){
          frames.push(now-prev)
          if(now-prev>150)stalls.push({at:+((now-start)/1000).toFixed(2),ms:+(now-prev).toFixed(1),area:document.querySelector('#area').textContent})
        }
        prev=now
        const sec=(now-start)/1000
        if(!frames.length)key('KeyP')
        const state=window.preview.state()
        if(state.stage===7&&end<0)end=sec
        if(!stages.length||stages.at(-1).stage!==state.stage)stages.push({stage:state.stage,at:+sec.toFixed(2)})
        if(frames.length%12===0){
          const info=window.preview.info()
          peaks.push(info.triangles);draws.push(info.calls)
          areas.add(document.querySelector('#area').textContent)
        }
        if(sec<165&&(end<0||sec<end+2.1))requestAnimationFrame(next)
        else resolve()
      }
      requestAnimationFrame(next)
    })
    frames.sort((a,b)=>a-b)
    const round=n=>Math.round(n*100)/100
    const duration=(prev-start)/1000
    return {seconds:round(duration),frames:frames.length,averageFPS:round(frames.length/duration),
      frameTimeP95ms:round(frames[Math.floor(frames.length*.95)]),frameTimeP99ms:round(frames[Math.floor(frames.length*.99)]),
      maxFrameTimeMs:round(frames.at(-1)),samplesOver33_5ms:frames.filter(t=>t>33.5).length,
      sampledMaxDrawCalls:Math.max(...draws),sampledMaxTriangles:Math.max(...peaks),areas:[...areas],stages,stalls}
  })
  assert.equal(summary.stages.at(-1).stage,7)
  assert.ok(summary.areas.includes('飞云涧'))
  assert.deepEqual(results,[])
  console.log(summary)
  await writeFile('proof/全程/perf-'+(dedicated?'dedicated-':'integrated-')+quality+'.json',JSON.stringify({...meta,quality,browser:browser.version(),...summary},null,2))
}finally{await browser.close()}
