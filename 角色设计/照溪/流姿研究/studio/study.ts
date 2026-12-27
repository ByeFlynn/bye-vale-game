import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {makePose} from './initial_pose'
import {makePose as makeStudy} from '../../../../src/pose'

const $=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E
const stage=$('viewport'),canvas=document.querySelector('canvas')!,seek=$<HTMLInputElement>('seek')
const {sin,cos,max,min,PI}=Math
const {clamp,smoothstep:smooth}=T.MathUtils
const modal=document.querySelector('dialog')!
for(const img of document.querySelectorAll<HTMLImageElement>('figure img')){
  const open=()=>{modal.querySelector('img')!.src=img.src;modal.showModal()}
  img.tabIndex=0;img.onclick=open;img.onkeydown=e=>{if(e.key==='Enter')open()}
}
modal.onclick=()=>modal.close()

async function init(){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setPixelRatio(min(2,devicePixelRatio||1))
  renderer.setClearColor(0,0)
  const loader=new GLTFLoader()
  const files=(window as any).files as string[]
  const [a,b,blade]=await Promise.all(files.map(s=>loader.parseAsync(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer,'')))
  files.length=0
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,20)
  const shade=document.createElement('canvas')
  shade.width=shade.height=128
  const ctx=shade.getContext('2d')!,g=ctx.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'#070c14a9');g.addColorStop(.41,'#131b2858');g.addColorStop(1,'#131b2800')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  const shadowMap=new T.CanvasTexture(shade)
  function create(model:T.Group,study:boolean){
    const scene=new T.Scene()
    const actor=new T.Group(),sword=blade.scene.getObjectByName('FlyingSword')!.clone()
    const rig=study?makeStudy(model):makePose(model)
    actor.add(model,sword);scene.add(actor)
    model.traverse(obj=>{
      if(!(obj instanceof T.Mesh))return
      const mat=obj.material as T.MeshStandardMaterial
      obj.frustumCulled=false
      mat.side=T.DoubleSide
      if(study&&mat.name==='ZX_Blue'){mat.color.set(0x336d7c);mat.roughness=.51}
      if(mat.name==='ZX_Chiffon'){
        mat.transparent=true;mat.opacity=.48;mat.depthWrite=false
        obj.renderOrder=3
      }
    })
    sword.position.set(0,-.058,0)
    sword.traverse(obj=>{
      if(!(obj instanceof T.Mesh))return
      const m=obj.material
      m.side=T.DoubleSide
      if(m.name.includes('aqua')){m.color.set(0xc3ffff);m.emissive.set(0x569b9e)}
      if(m.name.includes('moonstone'))m.color.set(0xb6d4db)
      if(m.name.includes('filigree'))m.color.set(0xd3a56a)
    })
    const light=(rgb:number,power:number,x:number,y:number,z:number)=>{
      const l=new T.DirectionalLight(rgb,power)
      l.position.set(x,y,z);scene.add(l);return l
    }
    const key=light(0xffedd8,2.08,3,3,2)
    const rim=light(0xc3e7ff,2.8,2,3,-4)
    const fill=light(0xdbe9ff,.66,-3,1,1)
    scene.add(new T.HemisphereLight(0xe2ebf8,0xb1aaac,1.04))
    const shadow=new T.Mesh(new T.PlaneGeometry(1.31,.85),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}))
    scene.add(shadow);shadow.rotation.x=-PI/2;shadow.position.y=-.012
    return {rig,model,actor,scene,sword,key,rim,fill,shadow}
  }
  const pair=[create(a.scene,false),create(b.scene,true)]
  const notes=['看肩线怎样落入袖口，再看腰封下缘是否顺着后摆。','从背面看两片青衣交替分开，露出承重腿与靴跟。','看前膝承重、后手舒展，以及青衣和白纱的弯折位置。','看肩与髋的反向扭转，再跟着发梢和纱角观察回摆。','两侧按各自眼睛高度对齐。观察眉峰、虹膜高光、睫毛闭合和下颌转折。']
  const lengths=[6,4,14.2,6,8]
  let mode=0,t=0,elapsed=0,yaw=0,tilt=.073,zoom=1,rate=1,play=!matchMedia('(prefers-reduced-motion: reduce)').matches
  const show=()=>{$('play').textContent=play?'暂停':'播放'}
  function tick(u:number,dt:number){
    const step=mode===1,fly=mode===2||mode===3
    const sec=mode===2?u:mode===3?u+4:-1
    const air=fly?smooth(sec,.16,1.31)*smooth(14.2-sec,.2,1.23):0
    const turn=air*(mode===3?.84*sin(u*PI/3):.81*sin(u*1.04-1.73))
    const climb=air*(mode===3?.21*cos(u*PI/3):.32*cos(u*.74))
    const f={t:u+8+elapsed,dt,flightTime:sec,duration:14.2,turn,climb,grade:0,yaw:0,stride:u*PI*2.5,gait:step?1:0,cast:0,running:false}
    for(const h of pair){
      h.rig.step(f)
      const k=fly?smooth(sec,.21,.61)*smooth(14.2-sec,.16,.55):0
      h.sword.visible=k>0;h.sword.scale.set(.9*k,.83*k,.665*k)
      h.actor.rotation.set(.22*climb,0,-turn*.259,'YXZ')
      h.shadow.material.opacity=1-air
    }
  }
  function draw(){
    const w=stage.clientWidth,h=stage.clientHeight
    if(w!==canvas.clientWidth||h!==canvas.clientHeight||Math.abs(w*renderer.getPixelRatio()-canvas.width)>.99)resize()
    const aspect=.5*w/h
    const close=mode===4,fly=mode===2||mode===3
    const span=close?max(.432,.338/aspect)/zoom:max(2.18,(fly?max(1.45,2.86*Math.abs(sin(yaw))+.48*Math.abs(cos(yaw))):1.16)/aspect)/zoom
    const target=close?1.577:fly?.866:.93
    camera.position.set(5*sin(yaw)*cos(tilt),target+5*sin(tilt),5*cos(yaw)*cos(tilt));camera.lookAt(0,target,0)
    camera.top=.50*span;camera.bottom=-.5*span;camera.left=-.5*span*aspect;camera.right=-camera.left;camera.updateProjectionMatrix()
    renderer.setScissorTest(true)
    pair.forEach((p,j)=>{
      if(close){
        const lift=j*.134
        camera.position.y=target+lift+5*sin(tilt)
        camera.lookAt(0,target+lift,0)
      }
      const probe=(light:T.DirectionalLight,r:number,e:number,d:number)=>light.position.set(r*sin(yaw+d),e,r*cos(yaw+d))
      probe(p.key,3,2.9,-.77);probe(p.fill,3,1.1,.96);probe(p.rim,3,1.51,2.78)
      renderer.setScissor(j*w/2,0,w/2,h);renderer.setViewport(j*w/2,0,w/2,h)
      renderer.render(p.scene,camera)
    })
    renderer.setScissorTest(false)
    seek.value=String(Math.round(t*100))
    $('time').textContent=t.toFixed(2)+' / '+lengths[mode].toFixed(1)+' s'
  }
  function resize(){renderer.setSize(stage.clientWidth,stage.clientHeight,false)}
  function jump(u:number){
    t=u;for(const h of pair)h.rig.reset()
    // 预热一段历史，拖动时间轴时保留纱与发梢的滞后。
    for(let j=68;j>=0;j--)tick(u-j/60,1/60)
    draw()
  }
  function highlight(){
    for(const el of document.querySelectorAll<HTMLElement>('[data-v]'))el.setAttribute('aria-pressed',String(Math.abs(Math.atan2(sin(yaw-Number(el.dataset.v)),cos(yaw-Number(el.dataset.v))))<.035))
  }
  function reset(){
    yaw=[Math.PI,0,1.57,.93,2.85][mode];tilt=mode===4?.058:mode>=2?.159:.073;zoom=1;highlight()
  }
  function select(idx:number){
    mode=idx;elapsed=0;reset();seek.max=String(lengths[idx]*100)
    for(const el of document.querySelectorAll<HTMLElement>('[data-m]'))el.setAttribute('aria-pressed',String(Number(el.dataset.m)===mode))
    $('note').textContent=notes[mode]
    jump([.44,.26,4.65,1.44,.44][idx])
  }
  for(const el of document.querySelectorAll<HTMLElement>('[data-m]'))el.onclick=()=>select(Number(el.dataset.m))
  for(const el of document.querySelectorAll<HTMLElement>('[data-v]'))el.onclick=()=>{yaw=Number(el.dataset.v);tilt=mode===4?.058:mode>=2?.159:.073;highlight();draw()}
  $('reset').onclick=()=>{reset();draw()}
  const toggle=()=>{play=!play;show()}
  $('play').onclick=toggle
  $('speed').onclick=()=>{rate=rate===1?.5:rate===.5?.25:1;$('speed').textContent=(rate===1?'1.0':rate)+' ×'}
  seek.oninput=()=>{play=false;elapsed=0;show();jump(Number(seek.value)/100)}
  window.addEventListener('keydown',e=>{if(e.code==='Space'&&!modal.open&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();toggle()}})
  let x=0,y=0
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);x=e.clientX;y=e.clientY}
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return
    yaw-=(e.clientX-x)*.011;tilt=clamp(tilt+(e.clientY-y)*.006,-.57,.86)
    x=e.clientX;y=e.clientY;highlight();draw()
  }
  canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-.001*e.deltaY),.75,2.35);draw()}
  window.onresize=()=>{resize();draw()}
  resize();select(0);show();$('status').hidden=true
  document.body.dataset.ready='yes'
  let then=performance.now()
  function loop(now:number){
    const dt=clamp((now-then)*.001,0,.08)*rate
    then=now
    if(play&&!document.hidden&&!modal.open&&stage.getBoundingClientRect().bottom>0){
      t+=dt
      if(t>lengths[mode]){elapsed+=lengths[mode];t-=lengths[mode]}
      tick(t,dt);draw()
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
init().catch(e=>{$('status').textContent='三维对照需要启用 WebGL 2，可先浏览下方的设计图。';console.error(e)})
