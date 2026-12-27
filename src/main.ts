import './style.css'
import {buildCranes} from './cranes'
import {buildEffects} from './effects'
import {visibility} from './visibility'
import * as T from 'three'
import {uniformTime, scene, player, loadScene} from './world'
import {night,stepNight,riverQuality} from './night'
import {garden,entrance} from './garden'
import {buildVillage,village} from './village'
import {buildSummit,summit} from './summit'
import {reeds} from './land'
import {road,rand,ground} from './world'
import {createTour} from './tour'

const game=document.querySelector('canvas')!
const message=document.querySelector<HTMLElement>('#message')!
const query=new URLSearchParams(location.search)
async function boot(){
  const renderer=new T.WebGLRenderer({canvas:game,antialias:true,alpha:false,powerPreference:query.has('dedicated')?'high-performance':query.has('integrated')?'low-power':'default',preserveDrawingBuffer:query.get('capture')==='video'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.info.autoReset=false
  const camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.065,332)
  camera.layers.enable(1)
  const quality=document.querySelector<HTMLSelectElement>('#quality')!
  let setting='2'
  try{setting=localStorage.getItem('taoyuan-quality')||setting}catch{}
  const requested=query.get('q')||setting
  quality.value=/^[0-2]$/.test(requested)?requested:'2'
  const resize=()=>{
    const q=Number(quality.value)
    const limit=[1280*720,1600*900,1920*1080][q]
    const scale=Math.min(devicePixelRatio,Math.sqrt(limit/(innerWidth*innerHeight)))
    renderer.setSize(Math.round(innerWidth*scale),Math.round(innerHeight*scale),false)
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<1.5?Math.min(79,54+27*(1.5-camera.aspect)):54
    camera.updateProjectionMatrix()
    riverQuality(q)
  }
  await loadScene(p=>{
    document.querySelector<HTMLElement>('#loader i')!.style.width=(p*95)+'%'
    message.innerText=p<.4?'月上山间':p<.85?'花开幽谷':'石灯初明'
  })
  garden()
  night()
  const ferns:number[][]=[]
  for(let n=0;n<420;n++){
    const x=rand(-10,10),s=rand(1,54)
    const near=road(x,s)
    const h=ground(x,s,near)
    if(h>-.5&&near.dist>.17&&near.dist<3.78)ferns.push([x,h-.04,s,rand(.46,1.02)])
  }
  reeds(entrance,ferns)
  const tickTown=buildVillage(),tickPeak=buildSummit()
  // 倒影只覆盖月桥水域，远处屋瓦、村民和浮岛无需在镜面里再画一遍。
  for(const zone of [village,summit]){
    zone.traverse(o=>{
      if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Sprite||o instanceof T.Line)o.layers.set(1)
    })
  }
  resize()
  addEventListener('resize',resize)
  quality.onchange=()=>{try{localStorage.setItem('taoyuan-quality',quality.value)}catch{}resize()}
  const tour=createTour(camera)
  const tickCranes=await buildCranes(),tickEffects=buildEffects()
  const cull=visibility()
  let last=performance.now(),elapsed=0
  function frame(dt:number,step=dt){
    elapsed+=dt;uniformTime.value=elapsed
    tour.update(dt,elapsed)
    const s=-camera.position.z
    entrance.visible=s<96||tour.panorama
    village.visible=s>28||tour.panorama
    summit.visible=s>45||tour.panorama
    const {stage,notch,age,flight,backward,photo,u}=tour.state
    const villageView=photo===1||photo===4||photo===7
    tickTown(camera,elapsed,step,villageView?4:stage,notch,villageView?4:age,flight)
    tickPeak(elapsed,photo?5:stage,age,photo&&photo!==7?-1:flight,backward,camera.position.y)
    stepNight(camera,elapsed,tour.panorama,u)
    tickCranes(elapsed,camera,photo&&photo!==7?-1:flight,backward)
    tickEffects(elapsed,camera,tour.state)
    cull(camera,Number(quality.value),tour.panorama)
    renderer.info.reset()
    renderer.render(scene,camera)
  }
  // 在加载帘下编译各区材质并上传建筑、植被的顶点缓冲。
  message.textContent='山河渐显'
  await renderer.compileAsync(scene,camera)
  renderer.setSize(320,180,false)
  for(const u of [105,180,0]){tour.seek(u,true);frame(0)}
  resize()
  player.visible=false
  frame(0)
  const loader=document.querySelector<HTMLElement>('#loader')!
  loader.classList.add('done')
  setTimeout(()=>{loader.hidden=true},800)
  let stop=false
  const stats:number[]=[]
  const loop=(now:number)=>{
    if(stop)return
    const delta=(now-last)*.001
    last=now
    if(delta>0&&delta<2) stats.push(delta)
    if(stats.length>12000)stats.shift()
    if(!tour.paused&&!document.hidden)frame(Math.max(0,Math.min(delta,.1)))
    requestAnimationFrame(loop)
  }
  last=performance.now()
  if(query.has('capture')){
    Object.assign(window,{preview:{
      rig:tour.rig,audio:tour.engine,player,camera,renderer,scene,
      advance:(duration:number)=>{
        for(let i=0;i<Math.round(duration*60);i++){
          elapsed+=1/60;tour.update(1/60,elapsed)
        }
        frame(.001,duration)
      },frame,state:()=>tour.state,info:()=>({...renderer.info.render,width:game.width,height:game.height,position:camera.position.toArray(),stats}),
      stop:()=>{stop=true},seek:(u:number,isHero=false)=>{tour.seek(u,isHero);frame(0)}
    }})
  }
  document.body.dataset.ready='true'
  requestAnimationFrame(loop)
}
boot().catch(e=>{
  console.error(e)
  message.innerText='加载中断，请检查 WebGL 和本地资源后刷新。'
})
