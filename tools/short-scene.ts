// 供竖屏短片单独启动的实机场景，复用游戏资源、动作、粒子与声音。
import * as T from 'three'
import {V,M,scene,uniformTime,player,loadScene,villageKit,route,ground,road,rand,smooth,mix} from '../src/world'
import {night,stepNight,riverQuality} from '../src/night'
import {garden,entrance} from '../src/garden'
import {buildVillage,village} from '../src/village'
import {buildSummit,summit,flightDuration} from '../src/summit'
import {reeds} from '../src/land'
import {visibility} from '../src/visibility'
import {makePose} from '../src/pose'
import {pilot} from '../src/flight'
import {traceSword} from '../src/sword'
import {peachSeal} from '../src/token'
import {buildCranes} from '../src/cranes'
import {buildEffects} from '../src/effects'
import {soundscape,type Cue} from '../src/ambience'

const canvas=document.querySelector<HTMLCanvasElement>('#game')!
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'})
renderer.setSize(innerWidth,innerHeight,false)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const camera=new T.PerspectiveCamera(58,innerWidth/innerHeight,.055,332)
camera.layers.enable(1)
const lift=30.6,first=31.3,last=44.1,gate=47.85,finish=51.47
const schedule:[number,Cue][]=[[15.23,'seal'],[21.71,'wheel'],[22.57,'turn'],[23.09,'turn'],[23.54,'aligned'],[24.07,'open'],[28.08,'tree'],[gate,'gate'],[finish,'finish']]
const start=new V()
const aim=new V(),eye=new V()
function setShot(a:number[],b:number[],k:number){
  const v=a.map((x,i)=>mix(x,b[i],k))
  eye.set(v[0],v[1],-v[2])
  aim.set(v[3],v[4],-v[5])
  camera.position.copy(eye)
  camera.lookAt(aim)
  camera.fov=v[6]
}
function landscape(t:number){
  if(t<6.8){
    setShot([-.38,3.21,.05,1.95,4.85,19,64],[.76,1.71,13.72,1.63,3.17,23.13,63],t/6.8)
  }else if(t<11.7){
    setShot([-4.26,-.28,15.32,-.76,1.38,23.56,67],[-1.97,.52,17.35,-1.52,1.66,23.86,62],(t-6.8)/4.9)
  }else if(t<16.62){
    setShot([1.76,2.17,41.27,2.21,3.85,50.5,64],[1.52,2.78,49.05,1.53,3.08,51.12,57],(t-11.7)/4.92)
  }else if(t<21.7){
    setShot([8.4,7.72,70.78,7.39,10.72,100.74,70],[8.69,4.44,83.31,8.45,7.07,104.69,67],(t-16.62)/5.08)
  }else if(t<25.54){
    setShot([10.14,4.42,73.23,15.37,4.61,84.84,62],[16.94,3.88,71.95,15.58,4.38,84.78,61],(t-21.7)/3.84)
  }else if(t<first){
    setShot([10.54,2.76,89.85,8.17,5.67,107.62,69],[6.14,4.21,100.17,8.91,4.66,108.22,69],(t-25.54)/(first-25.54))
  }else{
    // 云台俯冲至石阶，穿过仙门后抬向月亮。
    const k=(t-last)/(55-last)
    const step=1-(1-k)**1.22
    const z=mix(147.2,180.8,step)
    const x=34
    const h=42.48-.57*smooth(z,149,160)+3.23*smooth(z,168,181)
    const turn=smooth(z,168,180)
    const pitch=.071+.197*smooth(z,148,158)-.153*smooth(z,159,167)+.23*turn
    const yaw=.26*turn
    camera.position.set(x,h,-z)
    camera.rotation.set(pitch,-yaw,0,'YXZ')
    camera.fov=60+5*smooth(z,148,159)-17*smooth(z,164,180)
  }
}
async function setup(){
  await loadScene(()=>{})
  garden();night()
  const ferns:number[][]=[]
  for(let n=0;n<420;n++){
    const x=rand(-10,10),s=rand(1,54)
    const near=road(x,s),h=ground(x,s,near)
    if(h>-.5&&near.dist>.17&&near.dist<3.78)ferns.push([x,h-.04,s,rand(.46,1.02)])
  }
  reeds(entrance,ferns)
  // 在实例化之前清空三种人物模板，连同投影、倒影一并去掉。
  const models=new Set<T.BufferGeometry>()
  for(const n of ['Villager0','Villager1','Villager2']){
    const source=villageKit.getObjectByName(n)!
    source.traverse(o=>{if(o instanceof T.Mesh)models.add(o.geometry)})
    source.clear()
    source.visible=false
  }
  if(!models.size)throw Error('缺少村民模板')
  const town=buildVillage(),peak=buildSummit()
  for(const zone of [village,summit]){
    zone.traverse(o=>{
      if(o instanceof T.Mesh&&models.has(o.geometry))throw Error('场景残留村民')
      if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Sprite||o instanceof T.Line)o.layers.set(1)
    })
  }
  riverQuality(2)
  const body=makePose(player),seal=peachSeal()
  // 花印飞散的金色微粒用柔边圆形，近摄时避免出现方块。
  scene.traverse(o=>{
    if(o instanceof T.Points&&o.geometry.attributes.position.count===192&&o.material instanceof T.PointsMaterial){
      o.material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          diffuseColor.a*=1.-smoothstep(.10,.50,length(gl_PointCoord-.5));
          #include <opaque_fragment>`)
      }
    }
  })
  const flock=await buildCranes(),effects=buildEffects()
  const cull=visibility(),sound=soundscape()
  start.copy(route(M.tree).p)
  sound.engine.setLevel('music',70)
  sound.engine.setLevel('effects',76)
  sound.engine.setLevel('nature',54)
  await sound.engine.record(56)
  let previous=-1,visible=0
  function frame(t:number,dt:number,render:boolean){
    const time=t+.45
    const inShot=t>=first&&t<last
    const flying=t>=lift&&t<lift+flightDuration
    const clock=flying?t-lift:-1
    const q=T.MathUtils.clamp(clock/flightDuration,0,1)
    const f=flying?.54*smooth(q,.024,.972)+.46*smooth(q,.002,.997):-1
    const stage=t<15.23?0:t<24.07?1:t<28.08?2:t<last?4:t<gate?5:t<finish?6:7
    const age=t-([0,15.23,24.07,0,28.08,last,gate,finish][stage])
    const notch=t<22.57?-3:t<23.09?-2:t<23.54?-1:0
    const u=t<6.8?mix(18.7,29,t/6.8):t<11.7?39:t<16.62?mix(65,74,(t-11.7)/4.92):t<21.7?mix(84,100,(t-16.62)/5.08):t<25.54?105:t<first?mix(113,M.tree,(t-25.54)/(first-25.54)):t<last?M.tree:mix(180,206,smooth(t,last,finish))
    const state={stage,age,u,flight:inShot?f:-1,photo:0,backward:false}
    uniformTime.value=time
    sound.engine.at(t)
    for(const [stamp,cue] of schedule)if(t>=stamp&&previous<stamp)sound.cue(cue)
    previous=t
    let turn=0,climb=0
    if(flying){
      const attitude=pilot(camera,start,f,clock,false,.1,0,false)
      turn=attitude.turn;climb=attitude.climb
      body.step({t:time,dt,flightTime:clock,duration:flightDuration,turn,climb,stride:0,gait:0,running:false,cast:0,yaw:-player.rotation.y,grade:0})
      traceSword(time,clock,flightDuration)
      aim.copy(player.position)
      aim.y+=1.45+.12*smooth(f,.77,.96)
      camera.lookAt(aim)
      camera.fov=61.5+1.5*Math.cos(2*Math.PI*f)
      // 飞临浮台时从剑修上方掠过，接上穿过仙门的同一条轨迹。
      if(t>42.31&&t<last){
        const follow=camera.quaternion.clone(),pos=camera.position.clone(),fov=camera.fov
        landscape(t)
        const k=smooth(t,42.31,last)
        camera.position.lerpVectors(pos,camera.position,k)
        camera.quaternion.slerpQuaternions(follow,camera.quaternion.clone(),k)
        camera.fov=mix(fov,camera.fov,k)
      }
    }else traceSword(time,-1,flightDuration)
    if(!inShot){
      landscape(t)
      if(t>=last)player.position.set(34,40,camera.position.z)
    }
    player.visible=inShot
    if(inShot)visible++
    sound.step({u,t:time,stride:0,moving:false,running:false,clock,duration:flightDuration,turn,climb,stage,photo:0,talking:false})
    if(!render)return
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const s=-camera.position.z
    entrance.visible=s<96
    village.visible=s>28
    summit.visible=s>45
    seal(time,t-15.23)
    town(camera,time,dt,stage,notch,age,state.flight)
    peak(time,stage,age,state.flight,false,camera.position.y)
    stepNight(camera,time,false,u)
    if(t>=16.62&&t<31.3)(scene.fog as T.FogExp2).density=.0085
    flock(time,camera,state.flight,false)
    effects(time,camera,state)
    cull(camera,2,false)
    if((summit.visible&&scene.getObjectByName('FlyingSword')!.visible)!==player.visible)throw Error('人剑显隐异常 '+t)
    if(inShot){
      // 以躯干作为主体。42.31 秒后开始有意越过人物向前推镜。
      const marker=player.localToWorld(new V(0,1.21,0)).project(camera)
      if(t<42.31&&(Math.abs(marker.x)>.85||Math.abs(marker.y)>.9))throw Error('主角超出画幅 '+t)
    }
    renderer.render(scene,camera)
    return canvas.toDataURL('image/jpeg',.967).split(',')[1]
  }
  async function mixdown(){
    sound.engine.at(55)
    const audio=await sound.engine.finish()
    const n=55*audio.sampleRate
    const pcm=new Int16Array(n*2)
    let peak=0
    for(let c=0;c<2;c++){
      const x=audio.getChannelData(c)
      for(let i=0;i<n;i++){
        peak=Math.max(peak,Math.abs(x[i]))
        pcm[2*i+c]=Math.round(x[i]*32767)
      }
    }
    const bytes=new Uint8Array(pcm.buffer)
    const parts=[]
    for(let i=0;i<bytes.length;i+=24576)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))))
    return {pcm:parts.join(''),peak,visible}
  }
  Object.assign(window,{film:{frame,mixdown}})
}
setup().catch(e=>{console.error(e);document.body.dataset.error=String(e)})
