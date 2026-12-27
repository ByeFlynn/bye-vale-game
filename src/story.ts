import * as T from 'three'
import type {Cue} from './ambience'
import { M,V,player,route,clamp,cos,sin,smooth } from './world'
import {pilot} from './flight'
import {journey,flightDuration} from './summit'
import './journey.css'

export const $=<K extends HTMLElement=HTMLElement>(name:string)=>document.getElementById(name) as K
const saveKey='taoyuan-moonpass-progress-1'
export const scenes=[
  {name:'山谷俯瞰',eye:[-23,49,-47],at:[9,3,-96]},
  {name:'桃源渡',eye:[0,3,0],at:[0,4.28,-20]},
  {name:'溪谷全景',eye:[15.38,5.64,-65.02],at:[8.1,11.28,-108]},
  {name:'桃溪村',eye:[9,5.82,-87],at:[9,5.08,-108]},
  {name:'云海仙门',eye:[37.14,41.9,-145.6],at:[33.6,44.3,-170]}
]
const titles=['桃花引路','水车取月','拜见云伯','唤醒灵树','御剑乘风','云门问道','踏入星河','重游桃源']
const words=[
  '水车停了三十年。今夜，竟又有人把月光引进了村子。',
  '可见这树下的纹路？将你带来的桃花印放进阵心，山中的灵气就会顺着树根醒来。',
  '待萤火飞向云端，便可御剑而行。过了浮台，别忘了回头看一眼故乡。'
]
const prompts=['点亮桃花印','拨动分水闸','与云伯交谈','以花印引灵','御剑登云','点亮门前法阵','跨过仙门','御剑归谷']
const quests=['循萤火，过月桥','前往溪畔水车取月','沿灵流前往灵树','在灵树下引灵','踏剑追随萤火','登白石阶，启法阵','走过敞开的仙门','仙门已开，自在游历']
const triggers=[M.seal,M.wheel,M.tree,M.tree,M.tree,M.altar,M.finish,M.finish]
export const angle=(a:number)=>Math.atan2(sin(a),cos(a))
function progressAt(t:number){
  const k=clamp(t/flightDuration,0,1)
  return .54*smooth(k,.024,.972)+.46*smooth(k,.002,.997)
}
export class Story{
  u=18.7
  offset=0
  stage=0
  age=0
  notch=-3
  busy:'wheel'|'talk'|''=''
  photo=0
  viewStart=0
  viewYaw=0
  viewTilt=0
  viewDistance=2.31
  demoFlight=-1
  demoTime=-1
  flight=-1
  startPoint=new V()
  flightTime=0
  backward=false
  auto=false
  started=false
  line=0
  sealTime=-1
  elapsed=0
  wait=0
  seenFork=false
  near=0
  hintUntil=0
  chapterUntil=0
  saved=0
  justLanded=false
  turnRate=0
  climb=0
  map=$<HTMLDialogElement>('map')
  button=$('interact')
  constructor(private readonly cue:(event:Cue)=>void){
    try{this.saved=clamp(Number(localStorage.getItem(saveKey))||0,0,7)}catch{}
    this.saved=Math.floor(this.saved)
    $('atlas').onclick=()=>this.atlas()
    this.map.querySelector('button')!.onclick=()=>this.map.close()
    this.map.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(el=>el.onclick=()=>this.view(Number(el.dataset.view)))
    $('nextShot').onclick=()=>this.view(this.photo%7+1)
    $('prevShot').onclick=()=>this.view((this.photo+5)%7+1)
    $('leaveShot').onclick=()=>this.view(0)
    $('minus').onclick=()=>this.turn(-1)
    $('plus').onclick=()=>this.turn(1)
    $('lock').onclick=$('next').onclick=this.button.onclick=()=>this.use()
    $('cancel').onclick=()=>this.cancel()
  }
  get locked(){return !!this.busy||this.photo>0||this.flight>=0}
  get top(){return this.u>=M.landing}
  get target(){return this.stage>=7&&!this.top?M.tree:triggers[this.stage]}
  get ceiling(){return this.stage===6&&this.age<1.15?M.altar:this.stage>=7&&!this.top?M.tree:this.target}
  get canUse(){return !this.locked&&this.u>=this.target-(this.stage===6?.21:3.13)&&Math.abs(this.offset)<3.1&&this.age>(this.stage===4?1.53:.34)}
  get waiting(){return this.auto&&this.u>=this.target-.03}
  say(message:string,duration=2.4){
    $('hint').textContent=message
    this.hintUntil=this.elapsed+duration
  }
  chapter(name:string,text:string,duration=3.32){
    $('chapter').querySelector('b')!.textContent=name
    $('chapter').querySelector('p')!.textContent=text
    this.chapterUntil=this.elapsed+duration
  }
  atlas(){
    if(this.map.open){this.map.close();return}
    const path=$('journey');path.replaceChildren()
    titles.forEach((text,i)=>{
      const row=document.createElement('span')
      row.className=i<this.stage?'passed':i===this.stage?'now':''
      row.textContent=(i<this.stage?'✓　':i===this.stage?'◆　':'◇　')+text
      path.append(row)
    })
    $<HTMLButtonElement>('loadgame').disabled=!this.saved
    this.drawMap()
    this.map.showModal()
  }
  drawMap(){
    const svg=document.getElementById('valleyMap')!
    const project=(p:T.Vector3)=>[34-3*p.z-.27*p.x,142-2.25*p.x+.221*p.z]
    const path=(name:string,sample:(f:number)=>T.Vector3)=>{
      const points=Array.from({length:101},(_,i)=>project(sample(i/100)).map(k=>k.toFixed(1)).join(','))
      svg.querySelector('#'+name)!.setAttribute('d','M'+points.join(' L'))
    }
    path('footpath',f=>route(10+f*(M.tree-10)).p)
    path('westpath',f=>route(125.4,-34.5*f).p)
    path('airpath',f=>journey.getPointAt(f))
    path('stairpath',f=>route(M.landing+26*f).p)
    const stops=svg.querySelector('#stops')!
    const marker=(p:T.Vector3,label:string,dx:number,dy:number)=>{
      const [x,y]=project(p)
      const ns='http://www.w3.org/2000/svg'
      const pin=document.createElementNS(ns,'circle')
      pin.setAttribute('cx',String(x));pin.setAttribute('cy',String(y));pin.setAttribute('r','4')
      const text=document.createElementNS(ns,'text')
      text.setAttribute('x',String(x+dx));text.setAttribute('y',String(y+dy));text.textContent=label
      stops.append(pin,text)
    }
    if(!stops.hasChildNodes()){
      marker(route(18.7).p,'桃源渡',6,31)
      marker(route(37).p,'月桥',6,-24)
      marker(route(M.seal).p,'桃花坞',3,32)
      marker(route(M.wheel).p,'水车',-10,-22)
      marker(route(M.tree).p,'灵树',17,36)
      marker(route(125.4,-33).p,'上村梯田',4,29)
      marker(journey.getPointAt(.49),'浮台',-11,-22)
      marker(route(M.altar).p,'云海仙门',2,33)
    }
    const point=this.flight>=0?journey.getPointAt(this.flight):route(this.u,this.offset).p
    svg.querySelector('#location')!.setAttribute('transform','translate('+project(point).join(' ')+')')
  }
  view(n:number){
    this.map.close()
    this.photo=n
    this.viewStart=this.elapsed
    this.viewYaw=0;this.viewTilt=0;this.viewDistance=2.31
    this.demoFlight=this.demoTime=-1
    if(n)$('scenic').textContent=n===6?'照溪 · 拖动环视':n===7?'御剑 · 双鹤同行':scenes[n-1].name
  }
  set(stage:number){
    this.stage=stage;this.age=0;this.near=0;this.wait=0
    if(stage>0){
      this.saved=Math.max(this.saved,stage)
      try{localStorage.setItem(saveKey,String(this.saved))}catch{}
    }
  }
  reset(load=false){
    if(load&&!this.saved)return
    this.seenFork=false;this.auto=false;this.busy='';this.view(0);this.flight=-1;this.notch=-3;this.backward=false
    this.u=load?[18.7,M.seal,M.wheel,M.tree,M.tree,M.landing,M.altar,M.finish][this.saved]:18.7
    this.offset=0;this.started=load
    this.sealTime=load?this.elapsed-10:-1
    this.set(load?this.saved:0)
    this.age=10;this.chapterUntil=0
    this.say(load?'已回到上次的落脚处':'')
  }
  turn(delta:number){
    if(this.busy!=='wheel')return
    this.notch+=delta
    this.cue(!delta?'wheel':this.notch%8===0?'aligned':'turn')
    $('alignment').textContent=this.notch%8===0?'青纹已合，合闸引水':'转动水轮，让青色月纹与金环重合'
  }
  cancel(){
    this.busy='';this.auto=false;this.wait=0;this.near=0
  }
  depart(back:boolean){
    this.startPoint.copy(route(this.u,this.offset).p)
    this.backward=back;this.flightTime=0
    this.flight=back?1:0
    this.offset=0;this.started=true
    this.chapter(back?'归谷':'御剑行',back?'山月随人归':'乘风过浮台，抬眼见仙门',2.7)
  }
  use(){
    if(this.photo||this.flight>=0)return
    if(this.busy==='wheel'){
      if(this.notch%8!==0){
        this.cue('miss')
        $('alignment').textContent='闸门未合，再转一格试试'
        return
      }
      this.cue('open');this.busy='';this.set(2);this.chapter('月照溪流','循着青光，去村中寻守树人')
      return
    }
    if(this.busy==='talk'){
      this.line++
      if(this.line>=words.length){
        this.busy='';this.set(3)
      }else this.showLine()
      return
    }
    if(!this.canUse)return
    switch(this.stage){
      case 0:
        this.cue('seal');this.sealTime=this.elapsed;this.set(1)
        this.chapter('月桥初渡','桃花印已亮，前往水亭旁的水车')
        break
      case 1:
        this.busy='wheel';this.wait=0;this.turn(0);break
      case 2:
        this.busy='talk';this.wait=0;this.line=0;this.showLine();break
      case 3:
        this.cue('tree');this.set(4);this.chapter('灵树苏醒','青光穿过枝叶，远处仙门回应了你')
        break
      case 4:this.depart(false);break
      case 5:
        this.cue('gate');this.set(6);this.chapter('云门已开','踏过阵心，穿行星河')
        break
      case 6:
        this.cue('finish');this.set(7);this.auto=false;this.chapter('云门问月','一溪月色归桃源　·　此行圆满',6.28)
        break
      case 7:this.depart(this.top);break
    }
  }
  showLine(){
    this.cue('line')
    $('talk').querySelector('p')!.textContent=words[this.line]
    $('next').textContent=this.line===words.length-1?'谢过云伯　E':'继续　E  ▸'
  }
  tick(dt:number,t:number){
    this.elapsed=t
    if(this.photo)return
    this.age+=dt
    if(this.flight>=0){
      this.flightTime+=dt
      const k=clamp(this.flightTime/flightDuration,0,1)
      const f=progressAt(this.flightTime)
      this.flight=this.backward?1-f:f
      if(k>=1){
        this.u=this.backward?M.tree:M.landing
        this.justLanded=true;this.flight=-1
        if(this.stage<5)this.set(5)
        else this.auto=false
        this.chapter(this.backward?'桃溪村':'云海仙门',this.backward?'人间灯火，依旧如初':'沿白石阶登上云台')
      }
      return
    }
    if(this.stage===6&&this.u>=M.finish-.21)this.use()
    if(!this.seenFork&&this.u>119&&this.u<M.tree&&!this.auto){
      this.seenFork=true
      this.say('广场左侧石桥通往上村梯田',3.45)
    }
    if(!this.auto)return
    if(this.busy){
      this.wait+=dt
      if(this.busy==='wheel'&&this.wait>.59){
        if(this.notch%8===0)this.use()
        else this.turn(this.notch<0?1:-1)
        this.wait=0
      }else if(this.busy==='talk'&&this.wait>3.25){this.use();this.wait=0}
    }else if(this.waiting){
      this.near+=dt
      if(this.near>(this.stage===4?3.52:this.stage===3?1.3:.82))this.use()
    }
  }
  draw(){
    const flying=this.flight>=0
    const place=flying?'飞云涧':this.top?'云海仙门':this.u<29?'桃源渡':this.u<50?'月桥':this.u<87?'桃花坞':this.u<116?'听溪水亭':this.offset<-22?'上村梯田':'桃溪村'
    const task=this.offset< -6.62?'向右过桥，回到广场':flying?(this.backward?'御剑归谷':'随风登临云台'):Math.abs(this.offset)>3&&this.u>=this.target-3?'返回石路中央':quests[this.stage]
    if($('area').textContent!==place)$('area').textContent=place
    if($('quest').textContent!==task)$('quest').textContent=task
    const seal=document.querySelector<HTMLElement>('.seal')!
    const nr=this.top?'肆':flying?'肆':this.u>=87?'叁':this.u>=50?'贰':'壹'
    if(seal.textContent!==nr)seal.textContent=nr
    const action=this.stage===7&&!this.top?'再次登云':prompts[this.stage]
    if(this.button.dataset.name!==action){
      this.button.dataset.name=action
      this.button.innerHTML='<kbd>E</kbd> '+action
    }
    this.button.hidden=!this.canUse||this.auto||this.stage===6
    $('chapter').hidden=this.photo>0||!!this.busy||this.elapsed>this.chapterUntil
    $('hint').hidden=this.elapsed>=this.hintUntil
    $('waterlock').hidden=this.busy!=='wheel'||!!this.photo
    $('talk').hidden=this.busy!=='talk'||!!this.photo
    $('views').hidden=!this.photo
    $('ui').classList.toggle('busy',!!this.busy||!!this.photo)
    $('continue').hidden=this.started||this.saved===0
  }
  specialCamera(camera:T.PerspectiveCamera,orbit:number,tilt:number,first:boolean){
    if(this.photo===6){
      const a=this.viewYaw+2.76+.24*sin((this.elapsed-this.viewStart)*.45)
      const d=this.viewDistance
      const p=route(70).p
      player.position.copy(p);player.rotation.set(0,0,0);player.visible=true
      const center=p.clone();center.y+=.973+.727*(1-smooth(d,.49,2.03))
      camera.position.copy(center).add(new V(sin(a)*d,.11-this.viewTilt*d,cos(a)*d))
      camera.lookAt(center)
    }else if(this.photo===7){
      const clock=(this.elapsed-this.viewStart)%(flightDuration+1.68)
      this.demoTime=clamp(clock-.54,0,flightDuration)
      this.demoFlight=progressAt(this.demoTime)
      const attitude=pilot(camera,route(M.tree).p,this.demoFlight,this.demoTime,false,this.viewYaw,this.viewTilt,false)
      this.turnRate=attitude.turn;this.climb=attitude.climb
    }else if(this.photo){
      const v=scenes[this.photo-1]
      camera.position.fromArray(v.eye)
      camera.lookAt(new V().fromArray(v.at))
      player.visible=false
    }else if(this.flight>=0){
      const attitude=pilot(camera,this.startPoint,this.flight,this.flightTime,this.backward,orbit,tilt,first)
      this.turnRate=attitude.turn
      this.climb=attitude.climb
    }else if(this.busy==='wheel'){
      camera.position.set(14.54,4.13,-74.97)
      camera.lookAt(15.63,3.27,-84.7)
      player.visible=false
    }else if(this.busy==='talk'){
      camera.position.set(9.16,3.19,-102.39)
      camera.lookAt(7.99,2.96,-105.13)
      player.visible=false
    }
  }
}
