import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'

const target=process.env.TAOYUAN_URL||'http://127.0.0.1:5192/'
const url=/^(https?|file):/i.test(target)?new URL(target):pathToFileURL(target)
url.searchParams.set('capture','1')

// 在网页脚本执行前接入浏览器原生音频图。只观察最终输出和音源生命周期，不访问游戏内部状态。
function installProbe(){
  const meters=new Map()
  const probe=window.soundProbe={
    reset(){
      this.since=this.lastSound=performance.now()
      this.peak=this.samples=this.audible=this.starts=0
      this.shots=[]
    }
  }
  probe.reset()
  const {connect,disconnect}=AudioNode.prototype
  AudioNode.prototype.connect=function(destination,...ports){
    if(destination!==this.context.destination)return connect.call(this,destination,...ports)
    // 每个上下文只串联一个分析器，保留整条混音链路和原本的连接返回值。
    if(!meters.has(destination)){
      const meter=this.context.createAnalyser()
      meter.fftSize=8192
      connect.call(meter,destination)
      meters.set(destination,{meter,buffer:new Float32Array(meter.fftSize)})
    }
    connect.call(this,meters.get(destination).meter,...ports)
    return destination
  }
  AudioNode.prototype.disconnect=function(...args){
    if(meters.has(args[0]))args[0]=meters.get(args[0]).meter
    return disconnect.apply(this,args)
  }
  setInterval(()=>{
    let peak=0
    for(const {meter,buffer} of meters.values()){
      // 暂停后的分析器保留最后一帧，不能当成仍在播放的声音。
      if(meter.context.state!=='running')continue
      meter.getFloatTimeDomainData(buffer)
      for(const value of buffer)peak=Math.max(peak,Math.abs(value))
    }
    probe.samples++
    probe.peak=Math.max(probe.peak,peak)
    if(peak>0.00005)probe.lastSound=performance.now()
    if(peak>0.0002)probe.audible++
  },40)
  const create=AudioContext.prototype.createBufferSource
  AudioContext.prototype.createBufferSource=function(...args){
    const source=create.apply(this,args)
    const start=source.start
    source.start=function(...args){
      start.apply(this,args)
      probe.starts++
      if(this.loop||!this.buffer)return
      const [when=0,offset=0,duration=Infinity]=args
      const from=Math.max(when,this.context.currentTime)
      const rate=this.playbackRate.value*2**(this.detune.value/1200)
      const length=Math.min(duration,this.buffer.duration-offset)/rate
      const shot={at:performance.now()-probe.since+(from-this.context.currentTime)*1000,length,complete:false}
      probe.shots.push(shot)
      this.addEventListener('ended',()=>{
        // 用音频时钟核对自然播完，容许一次浏览器渲染量子及主线程采样偏差。
        shot.complete=length>0&&this.context.currentTime-from>=length-0.025
      },{once:true})
    }
    return source
  }
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--enable-gpu','--use-angle=d3d11','--force_low_power_gpu','--disable-background-timer-throttling'
]})
try{
  const page=await browser.newPage({viewport:{width:1024,height:720}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text())})
  await page.addInitScript(installProbe)
  const ready=()=>page.waitForSelector('body[data-ready]',{state:'attached',timeout:60000})
  const press=key=>page.keyboard.press(key)
  const reset=()=>page.evaluate(()=>window.soundProbe.reset())
  const sample=()=>page.evaluate(()=>{
    const {starts,shots,audible,peak}=window.soundProbe
    return {starts,shots,audible,peak}
  })
  const until=async (message,condition)=>{
    try{
      await page.waitForFunction(condition,null,{polling:50,timeout:12000})
    }catch(error){
      throw new Error(message+'，音频采样 '+JSON.stringify(await sample()),{cause:error})
    }
  }
  const audible=async message=>{
    await reset()
    await until(message,()=>soundProbe.audible>=8)
  }
  const silentWindow=message=>until(message,()=>soundProbe.samples>=8&&performance.now()-soundProbe.lastSound>650)
  const quiet=async message=>{await reset();await silentWindow(message)}
  const master=async enabled=>{
    assert.equal(await page.isChecked('#ambient'),enabled,'设置中的游戏声音开关不同步')
    assert.equal(await page.getAttribute('#sound','aria-pressed'),String(enabled),'工具栏的声音开关不同步')
  }
  const settings=async()=>{
    await press('Escape')
    await page.waitForSelector('#panel')
  }
  const resume=async()=>{
    await page.click('#resume')
    await page.waitForSelector('#panel',{state:'hidden'})
  }
  const levels=async (values,write=true)=>{
    for(const [name,value] of Object.entries(values)){
      const input=page.locator('#'+name+'Level')
      const output=page.locator('#'+name+'Value')
      if(write)await input.fill(String(value))
      assert.equal(await input.inputValue(),String(value),name+' 滑块数值错误')
      assert.ok(await output.isVisible(),name+' 百分比不可见')
      assert.equal((await output.innerText()).trim(),value+'%',name+' 百分比显示错误')
    }
  }

  await page.goto(url.href)
  await ready()
  await master(true)
  await silentWindow('交互前应保持安静')
  assert.equal((await sample()).audible,0,'首次操作前已有声音')
  await press('v')
  await until('首次键盘操作未启动音源或没有可听输出',()=>soundProbe.starts>0&&soundProbe.audible>=8)
  await press('m')
  await master(false)
  await quiet('游戏中按 M 未静音')
  await press('m')
  await master(true)
  await audible('游戏中按 M 未恢复声音')

  await settings()
  const saved={music:43,effects:76,nature:29}
  await levels(saved)
  await press('m')
  await master(false)
  await quiet('设置中按 M 未静音')
  await resume()
  await quiet('关闭设置后静音丢失')
  await page.reload()
  await ready()
  await master(false)
  assert.equal((await sample()).audible,0,'静音的页面刷新时发生漏音')
  await reset()
  await press('v')
  await silentWindow('刷新后首次操作错误地解除了静音')
  assert.equal((await sample()).audible,0,'静音刷新后发生短暂漏音')
  await settings()
  await levels(saved,false)
  await press('m')
  await master(true)
  await audible('设置中按 M 未恢复试听')

  // 分别独听各通道，防止背景音乐或环境声掩盖动作音效回归。
  await levels({music:0,nature:0,effects:0})
  await quiet('三个滑块归零后仍有声音')
  await levels({music:saved.music})
  await audible('单独开启背景音乐无声')
  await levels({music:0})
  await quiet('背景音乐归零后仍有声音')
  await levels({nature:saved.nature})
  await audible('单独开启环境声无声')
  await levels({nature:0,effects:saved.effects})
  await resume()
  await quiet('原地站立时动作通道持续发声')
  await reset()
  await page.keyboard.down('w')
  try{
    await until('连续行走未产生可听、完整的脚步音效',()=>
      soundProbe.shots.length>=3&&soundProbe.shots.some(s=>s.complete)&&soundProbe.audible>=3)
  }finally{
    await page.keyboard.up('w')
  }
  const walking=await sample()
  await quiet('停止行走后脚步仍在播放')
  await reset()
  await press('7')
  await page.locator('#scenic',{hasText:'御剑'}).waitFor()
  // 御剑观赏在开场约半秒后起势，排除按键瞬间的界面提示音。
  await until('御剑起势时未播完可听的一次性音效',()=>
    soundProbe.shots.some(s=>s.at>=350&&s.complete)&&soundProbe.audible>=2)
  const flight=await sample()
  assert.deepEqual(errors,[])
  console.log('首次解锁、静音恢复、分轨试听、设置持久化、脚步起停和御剑音效通过',
    {脚步音源:walking.shots.length,御剑音源:flight.shots.length,御剑峰值:flight.peak.toFixed(4)})
}finally{
  await browser.close()
}
