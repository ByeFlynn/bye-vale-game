import {AudioEngine,type Bus,type Clip} from './audio-engine'

export type Cue='seal'|'wheel'|'turn'|'aligned'|'miss'|'open'|'line'|'tree'|'gate'|'finish'
type Motion={
  u:number,t:number,stride:number,moving:boolean,running:boolean,clock:number,duration:number,
  turn:number,climb:number,stage:number,photo:number,talking:boolean
}
const key='taoyuan-sound-1'
const steps:Clip[]=['step0','step3','step4','step1','step2','step5']
const near=(v:number,c:number,r:number)=>Math.exp(-(((v-c)/r)**2))
const clamp=(v:number)=>Math.max(0,Math.min(1,v))

function controls(engine:AudioEngine){
  const toggle=document.querySelector<HTMLInputElement>('#ambient')!
  const button=document.querySelector<HTMLButtonElement>('#sound')!
  try{
    const saved=JSON.parse(localStorage.getItem(key)||'{}')
    if(typeof saved.enabled==='boolean')engine.enabled=saved.enabled
    for(const bus of Object.keys(engine.levels) as Bus[]){
      const value=saved[bus]
      if(Number.isInteger(value)&&value>=0&&value<=100)engine.levels[bus]=value
    }
  }catch{}
  const save=()=>{
    try{localStorage.setItem(key,JSON.stringify({enabled:engine.enabled,...engine.levels}))}catch{}
  }
  const draw=()=>{
    toggle.checked=engine.enabled
    button.classList.toggle('on',engine.enabled)
    button.setAttribute('aria-pressed',String(engine.enabled))
    button.title=(engine.enabled?'关闭':'开启')+'游戏声音（M）'
  }
  const change=()=>{
    engine.set(!engine.enabled)
    draw();save()
  }
  draw()
  button.onclick=change
  toggle.onchange=change
  for(const bus of Object.keys(engine.levels) as Bus[]){
    const slider=document.querySelector<HTMLInputElement>('#'+bus+'Level')!
    const value=document.querySelector<HTMLOutputElement>('#'+bus+'Value')!
    slider.value=String(engine.levels[bus])
    value.value=slider.value+'%'
    slider.oninput=()=>{
      engine.setLevel(bus,slider.valueAsNumber)
      value.value=slider.value+'%'
      save()
    }
    if(bus==='effects')slider.onchange=()=>engine.play('jade',.33,1.16)
  }
  const passive=new URLSearchParams(location.search).get('capture')==='video'
  const unlock=(e:Event)=>{
    if(passive||!e.isTrusted||button.contains(e.target as Node)||e.target===toggle)return
    if(e instanceof KeyboardEvent&&(e.metaKey||e.altKey||e.ctrlKey||e.code==='KeyM'||e.repeat))return
    engine.wake()
  }
  for(const name of ['pointerdown','touchend','keydown','click'])addEventListener(name,unlock,true)
  document.addEventListener('visibilitychange',()=>engine.visibility())
  return change
}

export function soundscape(){
  const engine=new AudioEngine()
  const toggle=controls(engine)
  const play=engine.play.bind(engine)
  let beat=0,previous=-1,view=0,lastMix=-10,nearBridge=false,previewLift=false
  function reset(){
    engine.clear()
    beat=view=0
    previous=-1;lastMix=-10;nearBridge=previewLift=false
  }
  function cue(event:Cue){
    switch(event){
      case 'seal':play('jade',.58);play('aura',.31,1.18,.08,.12);break
      case 'wheel':play('dial',.30,.82);break
      case 'turn':play('ratchet',.32,1.03,.13);break
      case 'aligned':play('ratchet',.32,.91,.13);play('jade',.36,1.25,0,.085);break
      case 'miss':play('dial',.38,.72,-.09);break
      case 'open':play('latch',.44,.88);play('sluice',.58,.78,.2,.14);break
      case 'line':play('silk',.14,1.18);break
      case 'tree':play('silk',.19);play('aura',.5,.92);play('jade',.32,.8,.17,1.21);break
      case 'gate':play('gate',.55);play('aura',.39,.81,-.12,.37);break
      case 'finish':play('jade',.5,.68);break
    }
  }
  function step(m:Motion){
    const {photo,clock,duration,t}=m
    const flight=clock>=0
    const count=Math.floor(m.stride/Math.PI+.5)
    if(photo!==view){
      engine.clear()
      previous=clock>.2?clock:-1
      previewLift=false
      view=photo
    }
    // 取腿向前摆到极点且靴底落下的那一帧，奔跑按同一动作相位加密。
    if(m.moving&&!flight&&!photo&&count!==beat){
      const side=count%2?.12:-.12
      const hard=m.u>=174
      const gain=(m.running?.23:.15)*(hard?1.12:1)
      play(steps[count%steps.length],gain,(m.running?1.06:.96)+(count%5)*.018+(hard?.09:0),side)
      if(m.running&&count%3===1)play('silk',.077,1.47,-side)
    }
    beat=count
    if(flight){
      if(clock<previous)previous=-1
      const crosses=(mark:number)=>previous<mark&&clock>=mark
      if(crosses(.21)){
        play('draw',.65,.98,.13)
        if(photo!==7||!previewLift)engine.soar()
        previewLift=true
      }
      if(crosses(.77))play('rush',.55,.89,-.04)
      if(crosses(3.47))play('crane',.37,1.05,.52,0,'nature')
      if(crosses(5.91))play('wing',.19,1.12,-.55,0,'nature')
      if(crosses(8.15))play('rush',.23,.65,m.turn*.62)
      if(crosses(9.73))play('crane',.28,.90,-.43,0,'nature')
      if(crosses(duration-.59))play('land',.39,.84)
      if(crosses(duration-.19))play('sheath',.42,.82,.11)
    }
    previous=clock
    if(!engine.ready||!engine.enabled||engine.time-lastMix<.045)return
    lastMix=engine.time
    // 桥下溪流、水闸放水、云海气流随位置与动作淡变。观景时按实际机位选区。
    const u=photo?[0,73,18,92,116,184,70,128][photo]:m.u
    const ground=1-clamp(clock)*clamp(duration-clock)
    const summit=u>170
    const pace=flight?clamp(clock/1.7)*clamp((duration-clock)/1.35):0
    const progress=clamp(clock/duration)
    const speed=pace*(.44+2.24*progress*(1-progress))
    const draft=speed*(.17+.159*Math.abs(m.turn)+.07*Math.abs(m.climb))
    engine.environment('air',(summit?.072:.034)+draft+.012*Math.sin(t*.48),.82+.14*speed+.11*Math.abs(m.turn)*speed)
    const brook=.26*near(u,39,14)+(m.stage>=2?.225:.115)*near(u,105,9)+.022
    engine.environment('water',(summit?.043:brook)*ground+.072*near(clock,7.2,2.1))
    engine.environment('birds',(summit?.003:.012+.051*Math.sin(t*.178+1.12)**4)*ground*(m.talking?.35:1),.93+.035*Math.sin(t*.19))
    if(!photo&&!flight&&u>27&&u<48&&!nearBridge){
      play('crane',.29,.95,-.45,0,'nature')
      nearBridge=true
    }
  }
  return {cue,step,reset,toggle,engine}
}
