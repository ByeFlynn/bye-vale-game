import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {scene,V,TAU,sin,cos,smooth,clamp} from './world'

// 三列坐标依次为横向位置、海拔、沿山谷的纵深。山谷和云海各队各自走闭合航线，保持队形间距。
const path=(nodes:number[][],loop=true)=>new T.CatmullRomCurve3(
  nodes.map(([x,y,s])=>new V(x,y,-s)),loop,'catmullrom',.54
)
const corridors=[
  {speed:4.7,phase:.0,count:3,track:path([
    [-1.3,7.39,23.96],[7.8,6.95,22.4],[15.9,11.5,23.1],[20,12.75,28],[19.6,13.32,37.4],
    [8.9,10.92,42.9],[-7.5,10.43,45],[-20,12.2,39],[-19.2,11.52,26],[-10.35,9.48,23.1]
  ])},
  {speed:5.9,phase:.01,count:4,track:path([
    [13.63,13.69,93.5],[-6,14.4,92.2],[-17.4,18.1,101],[-12,17.56,114.6],
    [2.74,15.45,116.6],[21.3,16.5,114.7],[33.6,18.1,106.2],[30.7,15.13,95.2]
  ])},
  {speed:5.7,phase:.0,count:3,track:path([
    [25.5,48.1,159.7],[14.1,47.82,157.6],[7.4,51.25,147],[17,54.15,137.2],
    [42.38,52,130.3],[52,51.2,143.6],[49.96,47.6,155.4],[39,46,158.3]
  ])},
  {speed:6.4,phase:.025,count:3,track:path([
    [51.4,51.5,179],[38,57,188],[11,58.7,199],[-5,56.86,179.5],
    [6.14,55.54,161.18],[24.73,59.19,158.8],[43.1,58.45,165.36]
  ])}
]

// 伴飞采用两条独立的三维航线，经过浮台时分别走瀑布外侧与谷内，给人物的剑路留出间隔。
const escorts=[
  path([[1,13.4,112],[9.45,13.53,111],[12.7,14.6,112],[14.82,17.6,118.4],
        [17.27,20.67,126],[20.71,24.22,131.44],[31.08,27.15,138.54],[41.52,31.7,141],
        [42.7,38.1,146.6],[45,42.5,150.3],[56,46.6,155]],false),
  path([[39.1,12.04,110],[30.34,13.87,111],[23.4,14.8,115.65],[21.93,17.84,122.4],
        [24.74,20.95,127.8],[29.87,23.21,131.26],[37.9,26.68,132.94],[43.6,31.38,135.5],
        [46.35,37.26,140],[50.5,41.7,146],[62,46.5,149]],false)
]

// 回谷时贴着谷内一侧下降，临近村庄时分头抬高，避免与客栈和灵树相交。
const descent=[
  path([[.4,14.87,84],[6.98,12.31,94],[13.11,12.7,101],[16.07,15.2,108],
        [18.12,18.85,115],[20.13,21.55,122],[24.51,24.86,127.28],[32.59,29.5,128.7],
        [39.61,34.73,128],[42.85,38.84,133],[43.51,44.6,143]],false),
  path([[4.7,13.45,86],[3.45,13.33,96],[5.33,14.13,107],[8.81,15.93,115],
        [12.46,19.23,123.57],[15.32,21.96,130.1],[21.59,25.3,136.8],[27.84,29.74,139.92],
        [30.44,35.05,137],[32.27,40.14,135.62],[33.5,44.13,132]],false)
]

function bird(model:T.Group,seed:number){
  const root=clone(model)
  const mesh=root.getObjectByName('Crane') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>
  const mat=mesh.material=mesh.material.clone()
  mesh.layers.set(1)
  // 飞羽为双面薄片，透明度只用于伴飞接入与距离淡出。羽缘保留一圈月光。
  mat.transparent=true;mat.depthWrite=true;mat.forceSinglePass=true
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float sheen=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.5);
      outgoingLight+=diffuseColor.rgb*(vec3(.42,.46,.52)+vec3(.22,.31,.36)*sheen);
      outgoingLight+=vec3(.017,.028,.044)*sheen;
      #include <opaque_fragment>`)
  }
  // 固定包围球包含扇翅最高点，避免按当前帧蒙皮重复求边界。
  mesh.boundingSphere=new T.Sphere(new V(),1.57)
  const joint=(key:string)=>{
    const bone=mesh.skeleton.getBoneByName(key)!
    const rest=bone.quaternion.clone()
    const delta=new T.Quaternion()
    const euler=new T.Euler()
    return (bend:number,twist:number,sweep:number)=>{
      delta.setFromEuler(euler.set(bend,twist,sweep,'ZXY'))
      bone.quaternion.copy(rest).multiply(delta)
    }
  }
  const neck=joint('Neck'),head=joint('Head'),tail=joint('Tail'),legs=joint('Legs')
  const sides=['L','R'].map(id=>({
    shoulder:joint('Shoulder'+id),elbow:joint('Elbow'+id),wrist:joint('Wrist'+id),
    tips:joint('Tips'+id),sign:id==='R'?1:-1
  }))
  const size=.972+.11*cos(seed*7.11)
  root.scale.setScalar(size)
  const phase=seed*2.37
  const step=TAU*(1.087+.058*cos(seed*5.74))
  const a=new V(),b=new V()
  return {root,pose:(t:number,p:T.Vector3,before:T.Vector3,after:T.Vector3,alpha:number)=>{
    a.subVectors(p,before).normalize()
    b.subVectors(after,p).normalize()
    const turn=clamp(Math.atan2(a.z*b.x-a.x*b.z,a.x*b.x+a.z*b.z)*.88,-.48,.48)
    a.add(b).normalize()
    const yaw=Math.atan2(-a.x,-a.z)
    const pitch=clamp(Math.asin(a.y),-.53,.53)
    // 个体异步扑翼。上举时收拢腕部，下拍时展翅，外侧飞羽比肩部滞后约四分之一拍。
    const beat=phase+t*step+.108*sin(t*1.22+seed)
    const air=sin(t*.94+phase*1.12)+.32*cos(t*1.76+phase)
    const effort=Math.max(smooth(air,-.72,.04),smooth(pitch,.1,.41)*.78)
    const stroke=beat+.105*sin(beat+.46)
    const fold=.5+.5*cos(stroke)
    const sway=.055*sin(t*1.34+phase)
    root.position.copy(p)
    root.position.y+=.093*sin(.91*t+phase)-.066*sin(stroke-.33)*effort
    root.rotation.set(pitch*.76+.025*cos(stroke)*effort,yaw,turn+sway,'YXZ')
    mat.opacity=alpha
    for(const side of sides){
      const bank=side.sign*turn
      const flex=effort*(1-.12*bank)
      side.shoulder(.117+.78*sin(stroke)*flex+.14*bank,side.sign*.044*cos(stroke)*flex,side.sign*(.055-.143*fold*flex))
      side.elbow(-.03+.19*sin(stroke-.71)*flex,side.sign*.114*fold*flex,side.sign*(.068+.215*fold*flex))
      side.wrist(-.044+.354*sin(stroke-1.3)*flex,-side.sign*.238*fold*flex,-side.sign*(.068+.31*fold*flex))
      side.tips(.061+.242*sin(stroke-1.65)*flex,.054*side.sign*flex,-.051*side.sign)
    }
    neck(-.17*pitch+.035*cos(stroke-.4)*effort,-turn*.24,turn*.135+sway*.44)
    head(-.31*pitch-.046*cos(stroke-.58)*effort,-turn*.71,turn*.18-sway*.51)
    tail(.047*cos(stroke-.21)*effort-.074*pitch,.23*turn,-turn*.24)
    legs(-.038*sin(stroke-.91)*effort-.087*pitch,.04*turn,-turn*.086)
  }}
}

export async function buildCranes():Promise<(t:number,camera:T.Camera,flight:number,backward?:boolean)=>void>{
  const url='/models/crane.glb'
  const glb=await new GLTFLoader().loadAsync(window.taoyuanFiles?.[url]||url)
  const flock=new T.Group()
  flock.name='归鹤'
  scene.add(flock)
  let serial=1
  const create=()=>{
    const q=bird(glb.scene,serial++)
    q.root.visible=false
    flock.add(q.root)
    return q
  }
  const followers=escorts.map(create)
  const flights=corridors.map(c=>({...c,length:c.track.getLength(),team:Array.from({length:c.count},create)}))
  const p=new V(),q=new V(),r=new V()
  const forward=new V(),eye=new V(),lateral=new V()
  const show=(animal:ReturnType<typeof bird>,t:number,camera:T.Camera,fade=1)=>{
    const dist=eye.subVectors(p,camera.position).length()
    const depth=eye.dot(forward)
    const alpha=fade*smooth(dist,5.7,8.75)*(1-smooth(dist,55,82))
    animal.root.visible=alpha>.002&&depth> -1.6
    if(animal.root.visible)animal.pose(t,p,q,r,alpha)
  }
  return (t,camera,flight,backward=false)=>{
    camera.getWorldDirection(forward)
    for(const {track,speed,phase,length,team} of flights){
      for(let i=0;i<team.length;i++){
        const spread=(i%2?1:-1)*Math.ceil(i/2)
        const offset=i===0?0:3.26*Math.abs(spread)+1.6*(i%2)
        const u=(1+(t*speed-offset)/length+phase)%1
        track.getPointAt(u,p)
        track.getPointAt((1+u-1.38/length)%1,q)
        track.getPointAt((u+1.38/length)%1,r)
        lateral.subVectors(r,q)
        lateral.set(-lateral.z,0,lateral.x).normalize().multiplyScalar(spread*2.26)
        lateral.y=spread*.456
        p.add(lateral);q.add(lateral);r.add(lateral)
        show(team[i],t,camera)
      }
    }
    for(let i=0;i<escorts.length;i++){
      const alpha=backward
        ?smooth(flight,.157,.291)*(1-smooth(flight,.824,.923))
        :smooth(flight,.063,.175)*(1-smooth(flight,.89,.991))
      if(!alpha){followers[i].root.visible=false;continue}
      const d=backward?-.018:.018
      const track=backward?descent[i]:escorts[i]
      track.getPoint(flight,p)
      track.getPoint(clamp(flight-d,0,1),q)
      track.getPoint(clamp(flight+d,0,1),r)
      show(followers[i],t,camera,alpha)
    }
  }
}
