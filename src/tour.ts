import * as T from 'three'
import {traceSword} from './sword'
import {makePose,stepRate} from './pose'
import {flightDuration} from './summit'
import {Story} from './story'
import {M,V,scene,player,colliders,route,ground,abs,cos,sin,mix,clamp,smooth,min,max} from './world'
import {soundscape} from './ambience'
import {peachSeal} from './token'

const id=<K extends HTMLElement=HTMLElement>(name:string)=>document.getElementById(name) as K
const angle=(a:number)=>Math.atan2(sin(a),cos(a))
function bearing(u:number){
  const d=route(u+3.6).p.sub(route(u-1.4).p)
  return Math.atan2(d.x,-d.z)
}
function contactShadow(){
  const shadow=new T.Mesh(new T.PlaneGeometry(1.45,1.45),new T.ShaderMaterial({
    vertexShader:`varying vec2 st; void main(){st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;void main(){vec2 c=st-.5;gl_FragColor=vec4(.001,.005,.013,.64*exp(-16.*dot(c,c)));}`,
    transparent:true,depthWrite:false
  }))
  scene.add(shadow)
  const normal=new V()
  return (p:T.Vector3,u:number,heading:number,flying:boolean)=>{
    const slope=route(u+.2).p.y-route(u-.2).p.y
    shadow.visible=player.visible&&!flying
    normal.set(-sin(heading)*slope,.4,cos(heading)*slope).normalize()
    shadow.quaternion.setFromUnitVectors(new V(0,0,1),normal)
    shadow.position.copy(p);shadow.position.y+=.03
    return slope/.4
  }
}

export function createTour(camera:T.PerspectiveCamera){
  const panel=id<HTMLDialogElement>('panel'), ui=id('ui'), back=id('back'), keys=id('keys')
  const view=id<HTMLSelectElement>('view'), assist=id<HTMLInputElement>('assist')
  const canvas=id<HTMLCanvasElement>('game'),pad=id('pad')
  const sound=soundscape(), updateSeal=peachSeal(), body=makePose(player),contact=contactShadow()
  const pressed=new Set<string>(),axis=new T.Vector2()
  const story=new Story(sound.cue)
  const followOffset=new V(),followRotation=new T.Quaternion()
  let eye=false,clean=false
  let orbit=0,tilt=0,distance=4.84,walk=0,swing=0,runMix=0,playerYaw=0,opening=0,autoYaw=0
  let revealTimer=0, drag=-1,stick=-1,px=0,py=0, lastMove=-2,look=0,strafe=0
  function setClean(v:boolean){
    ui.hidden=clean=v;back.hidden=!v
    document.body.classList.remove('reveal')
  }
  function reset(load=false){
    if(load&&!story.saved)return
    clearInput()
    story.reset(load);body.reset();sound.reset()
    orbit=tilt=walk=swing=look=strafe=runMix=0
    autoYaw=playerYaw=bearing(story.u)
    opening=load?1:0;distance=4.84
    keys.style.opacity=load?'0':'1'
    eye=false;view.value='0'
    setClean(false)
  }
  function setAuto(){
    if(story.photo)story.view(0)
    if(story.stage===7&&!story.auto)reset()
    story.started=true;story.auto=!story.auto;orbit=tilt=0
    autoYaw=bearing(story.u)
    if(story.auto)assist.checked=true
    story.say(story.auto?'自动漫游　·　按 P 停下':'漫游已停止',1.55)
  }
  function changeView(first:boolean){
    eye=first;view.value=first?'1':'0'
    tilt=0;story.started=true;distance=4.84
    story.say(first?'第一人称':'第三人称',1.1)
  }
  function clearInput(){
    pressed.clear();axis.set(0,0)
    stick=drag=-1;pad.firstElementChild!.setAttribute('style','')
  }
  function settings(){
    clearInput()
    id('auto').innerText=story.auto?'停下漫游':'自动漫游'
    panel.showModal()
  }
  const fullscreen=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{story.say('浏览器暂不支持全屏')}
  }
  id('settings').onclick=settings
  id('close').onclick=id('resume').onclick=()=>panel.close()
  id('replay').onclick=()=>{reset();panel.close()}
  id('auto').onclick=()=>{setAuto();panel.close()}
  id('touchV').onclick=()=>changeView(!eye)
  view.onchange=()=>changeView(view.value==='1')
  id('photo').onclick=()=>setClean(true)
  back.onclick=()=>setClean(false)
  id('continue').onclick=id('loadgame').onclick=()=>reset(true)
  id('full').onclick=fullscreen
  addEventListener('blur',clearInput)
  addEventListener('pointermove',()=>{
    if(!clean)return
    document.body.classList.add('reveal')
    clearTimeout(revealTimer)
    revealTimer=window.setTimeout(()=>document.body.classList.remove('reveal'),1700)
  })
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(e.code==='KeyM'&&!e.repeat){sound.toggle();return}
    if(panel.open)return
    if(e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    if(/^Digit[0-7]$/.test(e.code)){
      const k=Number(e.code.at(-1))
      story.view(k===story.photo?0:k);clearInput();return
    }
    if(e.code==='KeyG'){clearInput();story.atlas();return}
    if(story.map.open)return
    if(e.code==='Escape'){
      e.preventDefault()
      if(clean)setClean(false)
      else if(story.photo)story.view(0)
      else if(story.busy)story.cancel()
      else settings()
      return
    }
    if(story.busy==='wheel'&&!story.photo){
      if(['KeyA','ArrowLeft'].includes(e.code)){story.turn(-1);return}
      if(['KeyD','ArrowRight'].includes(e.code)){story.turn(1);return}
    }
    pressed.add(e.code)
    switch(e.code){
      case 'KeyV':changeView(!eye);break
      case 'KeyH':setClean(!clean);break
      case 'KeyF':void fullscreen();break
      case 'KeyP':setAuto();break
      case 'KeyR':reset();break
      case 'KeyC':reset(true);break
      case 'KeyE':story.use();break
    }
  })
  addEventListener('keyup',e=>pressed.delete(e.code))
  canvas.onpointerdown=e=>{
    if(((story.busy||story.photo)&&story.photo<6)||drag!==-1)return
    drag=e.pointerId;px=e.clientX;py=e.clientY
    canvas.setPointerCapture(drag)
  }
  canvas.onpointermove=e=>{
    if(e.pointerId!==drag)return
    const diff=e.clientX-px,dy=e.clientY-py
    if(abs(diff)+abs(dy)<1)return
    px=e.clientX;py=e.clientY
    if(story.photo>=6){
      story.viewYaw=angle(story.viewYaw+diff*.0062)
      story.viewTilt=clamp(story.viewTilt-dy*.0029,-.49,.35)
      return
    }
    orbit=angle(orbit+diff*.0047)
    tilt=clamp(tilt-dy*.0036,-.88,eye||!story.started?1.05:.32)
    lastMove=story.elapsed
    keys.style.opacity='0'
  }
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=-1}
  canvas.onwheel=e=>{
    if(story.photo===6){story.viewDistance=clamp(story.viewDistance+.00142*e.deltaY,.51,3.16);return}
    if(!story.started||eye||story.photo)return
    distance=clamp(distance+e.deltaY*.003,2.85,6.56)
  }
  function joystick(e:PointerEvent){
    if(stick!==e.pointerId)return
    const r=pad.getBoundingClientRect()
    axis.set((e.clientX-r.left-46)/34,(r.top+46-e.clientY)/34).clampLength(0,1)
    pad.firstElementChild!.setAttribute('style','transform:translate('+axis.x*34+'px,'+(-axis.y*34)+'px)')
  }
  pad.onpointerdown=e=>{stick=e.pointerId;pad.setPointerCapture(stick);joystick(e)}
  pad.onpointermove=joystick
  pad.onpointerup=pad.onpointercancel=()=>{axis.set(0,0);stick=-1;pad.firstElementChild!.setAttribute('style','')}
  const held=(a:string,b:string)=>Number(pressed.has(a)||pressed.has(b))
  const temp=new V(),forward=new V()
  return {
    get rig(){return body},
    get engine(){return sound.engine},
    get paused(){return panel.open||story.map.open},
    get panorama(){return story.photo===1||story.photo===3},
    get state(){return {u:story.u,offset:story.offset,stage:story.stage,notch:story.notch,age:story.age,flight:story.photo===7?story.demoFlight:story.flight,backward:story.photo===7?false:story.backward,busy:story.busy,auto:story.auto,photo:story.photo}},
    seek(next:number,hero:boolean){
      story.started=next>0;story.u=story.started?next:18.7;eye=!hero
      story.stage=next>=180?5:next>M.wheel?2:next>M.seal?1:0
      orbit=tilt=story.offset=0;autoYaw=playerYaw=bearing(story.u)
      keys.style.opacity=story.started?'0':'1'
      opening=story.started?1:0
    },
    update(dt:number,t:number){
      story.tick(dt,t)
      let {u,offset}=story
      if(story.justLanded){
        orbit=tilt=strafe=look=0
        playerYaw=autoYaw=bearing(u);story.justLanded=false
      }
      let along=held('KeyW','ArrowUp')-held('KeyS','ArrowDown')+axis.y
      let across=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+axis.x
      const manual=!story.locked&&(abs(along)+abs(across)>.01)
      if(manual){story.started=true;story.auto=false}
      const running=pressed.has('ShiftLeft')||pressed.has('ShiftRight')||axis.length()>.96
      if(story.auto)along=1
      const norm=max(1,Math.hypot(along,across))
      along/=norm;across/=norm
      if(!assist.checked&&!story.auto){
        const delta=autoYaw+orbit-route(u).heading
        const wx=along*cos(delta)-across*sin(delta)
        across=across*cos(delta)+along*sin(delta)
        along=wx
      }
      const ease=1-Math.exp(-dt*16)
      look=story.locked?0:mix(look,along,ease)
      strafe=story.locked?0:mix(strafe,across,ease)
      const pace=story.auto?3.08:running?5.46:2.84
      const before=route(u,offset).p
      if(!story.locked){
        const prev=u
        u=clamp(u+look*pace*dt,story.top?M.landing:10,story.ceiling)
        const limit=route(u).width-.48
        const lane= -route(u).p.z
        const branch=lane>99.34&&lane<102.66
        if(offset < -6.62&&!branch&&prev<150)u=prev
        if(prev>122&&prev<129&&offset<=-6.56&&strafe<-.41&&!branch){
          u=mix(prev,125.46,1-Math.exp(-dt*7))
        }
        const left=branch||offset< -6.62?34.5:limit
        offset=clamp(offset+strafe*pace*dt,-left,limit)
        if(story.auto)offset*=Math.exp(-dt*2.4)
        else if(assist.checked&&abs(across)<.04&&offset>=-6.62)offset*=Math.exp(-dt*abs(look)*.93)
        story.u=u;story.offset=offset
      }
      const {p,heading}=route(u,offset)
      const delta=before.sub(p)
      // 含坡度的三维路程会令脚底沿坡漂移。只按水平位移推进相位，坡高交由脚踝补偿。
      const travel=Math.hypot(delta.x,delta.z)
      const speed=dt>0?min(1,travel/dt/2.81):0
      runMix=mix(runMix,Number(running),1-Math.exp(-dt*10))
      swing=mix(swing,speed,1-Math.exp(-dt*(speed>swing?17:12)))
      walk+=travel*stepRate(runMix)
      const dir=delta.length()>.0005?Math.atan2(-delta.x,delta.z):playerYaw
      playerYaw+=angle(dir-playerYaw)*(1-Math.exp(-dt*13))
      player.rotation.set(0,-playerYaw,0,'YXZ')
      if(story.started){
        opening=min(1,opening+dt*1.28)
        keys.style.opacity='0'
      }
      if(assist.checked||story.auto){
        const head=u>116&&offset<-6.7?-Math.PI*.5:bearing(u)
        autoYaw+=angle(head-autoYaw)*(1-Math.exp(-dt*5.6))
        if((manual||story.auto)&&t-lastMove>1.22&&drag<0){
          orbit*=Math.exp(-dt*2.34);tilt*=Math.exp(-dt*1.85)
        }
      }
      const yaw=autoYaw+orbit
      forward.set(sin(yaw),0,-cos(yaw))
      if(!story.started){
        camera.position.set(0,3,0)
        camera.rotation.set(.064+tilt,-yaw,0,'YXZ')
      }else if(eye){
        camera.position.copy(p);camera.position.y+=1.72+.009*sin(walk*2)*swing
        camera.rotation.set(tilt+(story.top?.109:-.032),-yaw,0,'YXZ')
      }else{
        const a=smooth(opening,0,1)
        const d=mix(4.7,distance,a)
        const pitch=mix(.064,-.147,a)+min(.32,tilt)+(story.top?.219*(1-smooth(u,185,198)):.037*smooth(u,94,116))
        const h=mix(3,1.23+distance*.099,a)
        const base=p.clone();base.y+=h
        const offsetCamera=forward.clone().multiplyScalar(-d*cos(pitch))
        offsetCamera.y=-d*sin(pitch)*a+(.006*sin(walk*2)*swing)
        const dir=offsetCamera.clone().normalize()
        let dest=offsetCamera.length()
        for(const {p:ob,r,h:oh} of colliders){
          temp.copy(ob).sub(base)
          const center=temp.x*dir.x+temp.z*dir.z
          if(center<.35||center>dest+1||base.y+center*dir.y>ob.y+oh)continue
          const gap=(temp.x-dir.x*center)**2+(temp.z-dir.z*center)**2
          if(gap<(r+.36)**2)dest=min(dest,max(1.42,center-.4-Math.sqrt((r+.36)**2-gap)))
        }
        camera.position.copy(base).addScaledVector(dir,dest)
        const floor=ground(camera.position.x,-camera.position.z)
        camera.position.y=max(floor+.72,camera.position.y,p.y+.87)
        camera.rotation.set(pitch,-yaw,0,'YXZ')
      }
      player.visible=story.started&&!eye&&opening>.035&&!story.locked
      const casting=([1,4,6].includes(story.stage)&&story.age<1.48)?sin(story.age*2.12):0
      player.position.copy(p)
      // 用当前步行镜头衔接起势。落地前将视角缓缓引向下一段路的跟随位置。
      if(!story.photo&&story.flight>=0){
        const depart=1-smooth(story.flightTime,0,.94)
        const arrive=smooth(story.flightTime,flightDuration-1.03,flightDuration)
        if(depart>0){
          followOffset.copy(camera.position).sub(p)
          followRotation.copy(camera.quaternion)
        }else if(arrive>0){
          const top=!story.backward
          const pitch=eye?(top?.109:-.032):(top?.072:-.11)
          if(eye)followOffset.set(0,1.72,0)
          else followOffset.set(0,1.23+distance*.099-distance*sin(pitch),distance*cos(pitch))
          followRotation.setFromEuler(new T.Euler(pitch,0,0,'YXZ'))
        }
        story.specialCamera(camera,orbit*(1-arrive),tilt*(1-arrive),eye)
        if(depart+arrive>0){
          camera.position.lerp(followOffset.add(player.position),depart+arrive)
          camera.quaternion.slerp(followRotation,depart+arrive)
        }
      }else story.specialCamera(camera,orbit,tilt,eye)
      const flying=story.photo===7||story.flight>=0&&!story.photo
      const grade=story.photo===6?contact(player.position,70,0,false):contact(p,u,heading,flying)
      const clock=story.photo===7?story.demoTime:flying?story.flightTime:-1
      if(!story.photo||story.photo>=6)body.step({t,dt,stride:walk,gait:story.photo?0:swing,running,runMix,cast:story.photo?0:casting,
        flightTime:clock,duration:flightDuration,turn:flying?story.turnRate:0,
        climb:flying?story.climb:0,grade:flying?0:grade*cos(playerYaw-heading),yaw:-player.rotation.y})
      traceSword(t,clock,flightDuration)
      updateSeal(t,story.sealTime<0?-1:t-story.sealTime)
      sound.step({u,t,stride:walk,moving:speed>.14&&!story.locked,running,clock,duration:flightDuration,
        turn:flying?story.turnRate:0,climb:flying?story.climb:0,stage:story.stage,photo:story.photo,talking:story.busy==='talk'})
      story.draw()
    }
  }
}
