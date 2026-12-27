import clips from './audio-bank.json'

export type Clip=keyof typeof clips
export type Bus='music'|'effects'|'nature'
type Voice={source:AudioBufferSourceNode,level:GainNode}
const path=(name:string)=>window.taoyuanFiles?.['/audio/'+name]||'/audio/'+name

// 游戏播放和实机录像使用同一张音频图。录像时把事件放到画面对应的音频时钟上。
export class AudioEngine {
  enabled=true
  levels={music:60,effects:80,nature:50}
  private context?:AudioContext|OfflineAudioContext
  private root!:GainNode
  private buses!:Record<Bus,GainNode>
  private music?:AudioBuffer
  private bank?:AudioBuffer
  private song?:Voice
  private startTime=0
  private loops:Partial<Record<Clip,Voice>>={}
  private playing=new Set<Voice>()
  private queued:(()=>void)[]=[]
  private suspendTimer=0
  private lifted=false
  private stamp=0

  get time(){return this.context instanceof OfflineAudioContext?this.stamp:this.context?.currentTime||0}
  get ready(){return !!this.context&&!!this.bank}
  private async init(ctx:AudioContext|OfflineAudioContext){
    this.context=ctx
    this.root=ctx.createGain()
    this.root.gain.value=this.enabled?.94:0
    const limit=ctx.createDynamicsCompressor()
    limit.threshold.value=-7
    limit.knee.value=6
    limit.ratio.value=9
    limit.attack.value=.003
    limit.release.value=.21
    this.root.connect(limit).connect(ctx.destination)
    const channel=(bus:Bus)=>{
      const node=ctx.createGain()
      node.gain.value=this.levels[bus]/100
      node.connect(this.root)
      return node
    }
    this.buses={music:channel('music'),effects:channel('effects'),nature:channel('nature')}
    const load=async(file:string)=>{
      const r=await fetch(path(file))
      if(!r.ok)throw new Error('声音资源加载失败 '+file)
      return ctx.decodeAudioData(await r.arrayBuffer())
    }
    await Promise.all([
      load('valley.wav').then(b=>{
        this.bank=b
        // 从暂停菜单首次启声时，场景尚未推进，先使用入口处的环境电平。
        const initial={air:.034,water:.038,birds:.042}
        for(const id of ['air','water','birds'] as const){
          const [offset,duration]=clips[id]
          const v=this.voice(b,'nature',initial[id],id==='water'?-.2:id==='birds'?.32:0)
          v.source.loop=true
          v.source.loopStart=offset
          v.source.loopEnd=offset+duration
          v.source.start(this.time,offset)
          this.loops[id]=v
        }
        for(const f of this.queued.splice(0))f()
      }),
      load('moon.mp3').then(b=>{
        this.music=b
        this.playScore(this.lifted?49:0,.16)
      })
    ])
  }
  private voice(buffer:AudioBuffer,bus:Bus,volume:number,pan:number){
    const ctx=this.context!
    const source=ctx.createBufferSource(),level=ctx.createGain()
    level.gain.value=volume
    source.buffer=buffer
    source.connect(level)
    if(pan){
      const spatial=ctx.createStereoPanner()
      spatial.pan.value=pan
      level.connect(spatial).connect(this.buses[bus])
    }else level.connect(this.buses[bus])
    const voice={source,level}
    source.onended=()=>{
      source.disconnect()
      level.disconnect()
      this.playing.delete(voice)
    }
    return voice
  }
  private playScore(offset:number,fade:number){
    const now=this.time
    const v=this.voice(this.music!,'music',0,0)
    v.source.loop=true
    v.source.start(now,offset)
    v.level.gain.setValueAtTime(0,now)
    v.level.gain.linearRampToValueAtTime(.83,now+fade)
    if(this.song){
      const {source,level}=this.song
      level.gain.cancelAndHoldAtTime(now)
      level.gain.linearRampToValueAtTime(0,now+fade)
      source.stop(now+fade+.02)
    }
    this.song=v
    this.startTime=now-offset
  }
  // 御剑时进入同一首曲子的高音段。已经在该乐句时继续自然播放。
  soar(){
    if(!this.enabled||!this.context)return
    this.lifted=true
    if(!this.music)return
    const phase=(this.time-this.startTime)%this.music.duration
    if(phase<46||phase>56)this.playScore(49.1,1.8)
  }
  setLevel(bus:Bus,value:number){
    this.levels[bus]=value
    if(this.context)this.buses[bus].gain.setTargetAtTime(value/100,this.time,.018)
  }
  // 必须在用户手势回调内创建或恢复上下文。切到后台和静音时停表。
  wake(){
    if(!this.enabled||document.hidden||this.context instanceof OfflineAudioContext)return
    clearTimeout(this.suspendTimer)
    if(!this.context){
      if(!window.AudioContext)return
      const ctx=new AudioContext()
      void this.init(ctx).catch(e=>console.warn('音频未能完整载入',e))
    }
    const ctx=this.context as AudioContext
    if(ctx.state!=='running')void ctx.resume().catch(()=>{})
  }
  set(value:boolean){
    this.enabled=value
    if(value)this.wake()
    else this.clear()
    if(!this.context)return
    this.root.gain.setTargetAtTime(value?.94:0,this.time,.014)
    if(!value)this.suspendTimer=window.setTimeout(()=>{
      if(!this.enabled&&this.context instanceof AudioContext)void this.context.suspend()
    },130)
  }
  visibility(){
    if(!(this.context instanceof AudioContext))return
    if(document.hidden)void this.context.suspend()
    else if(this.enabled)this.wake()
  }
  environment(key:'air'|'water'|'birds',gain:number,rate=1){
    const v=this.loops[key]
    if(!v)return
    v.level.gain.setTargetAtTime(gain,this.time,key==='air'?.20:.45)
    v.source.playbackRate.setTargetAtTime(rate,this.time,.36)
  }
  play(id:Clip,volume:number,rate=1,pan=0,delay=0,bus:Bus='effects'){
    if(!this.enabled||!this.context||this.levels[bus]===0)return
    if(!this.bank){
      const when=this.time
      if(this.queued.length<8)this.queued.push(()=>{
        const late=this.time-when
        if(late<delay+.38)this.play(id,volume,rate,pan,Math.max(0,delay-late),bus)
      })
      return
    }
    const [offset,duration]=clips[id]
    const v=this.voice(this.bank,bus,volume,pan)
    this.playing.add(v)
    v.source.playbackRate.value=rate
    v.source.start(this.time+delay,offset,duration)
  }
  clear(){
    this.queued=[]
    const now=this.time
    for(const v of this.playing){
      v.level.gain.setTargetAtTime(0,now,.009)
      v.source.stop(now+.06)
    }
    this.playing.clear()
  }
  async record(seconds:number){
    if(this.context)throw new Error('请在首次交互前开始录制')
    this.enabled=true
    const ctx=new OfflineAudioContext(2,Math.ceil(seconds*48000),48000)
    await this.init(ctx)
  }
  at(seconds:number){this.stamp=seconds}
  async finish(){
    if(!(this.context instanceof OfflineAudioContext))throw new Error('未启动离线录音')
    this.root.gain.setTargetAtTime(0,this.stamp-.74,.14)
    return this.context.startRendering()
  }
}
