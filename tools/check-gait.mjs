import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'

// 直接读取正式蒙皮和姿势驱动，在内存中编译，避免依赖浏览器帧率或旧的烘焙数据。
const source=await readFile(new URL('../src/pose.ts',import.meta.url),'utf8')
const compiled=ts.transpileModule(source,{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}
}).outputText.replace(/from ['"]three['"]/, 'from '+JSON.stringify(import.meta.resolve('three')))
const {makePose,stepRate}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'))
const bytes=await readFile(new URL('../public/models/zhaoxi.glb',import.meta.url))
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
const rig=makePose(scene)
const parts=['Hips','Chest','Head','FootL','FootR']
const bones=Object.fromEntries(parts.map(n=>[n,scene.getObjectByName(n)]))
const point=new Vector3()
const stats=[]
for(const [running,grade] of [[false,0],[true,0],[false,.18],[false,-.18]]){
  rig.reset()
  const speed=running?5.46:2.84,dt=1/120
  const tracks={Hips:[],Chest:[],Head:[],height:[]}
  const prev={}
  let travel=0,slide=0,error=0
  for(let i=0;i<480;i++){
    const t=i*dt,stride=t*speed*stepRate(Number(running))
    rig.step({t,dt,stride,gait:1,running,cast:0,flightTime:-1,duration:14.2,turn:0,climb:0,grade,yaw:0})
    if(i<120)continue
    scene.updateMatrixWorld(true)
    for(const name of parts){
      bones[name].getWorldPosition(point)
      if(!name.startsWith('Foot')){
        tracks[name].push(point.x)
        if(name==='Head')tracks.height.push(point.y)
        continue
      }
      // 只测支撑中段。跟部着地、蹬离地面时踝关节本来就会移动。
      const s=name==='FootL'?-1:1
      const planted=-s*Math.cos(stride)>(running?.72:.40)
      if(planted&&prev[name]?.planted){
        travel+=speed*dt
        slide+=Math.abs(point.z-prev[name].z-speed*dt)
        error=Math.max(error,Math.abs(point.y+grade*point.z-.087))
      }
      prev[name]={planted,z:point.z}
    }
  }
  const range=values=>+(1000*(Math.max(...values)-Math.min(...values))).toFixed(2)
  const {Hips,Chest,Head,height}=tracks
  const kind=running?'跑':'走'
  stats.push({步态:kind,坡度:grade,髋横移:range(Hips),胸横移:range(Chest),头横移:range(Head),
    头起伏:range(height),支撑滑移百分比:+(slide*100/travel).toFixed(4)})
  assert.ok(range(Hips)<30&&range(Chest)<30&&range(Head)<32,kind+'时上身横摆过大')
  assert.ok(range(height)<65,kind+'时头部起伏过大')
  assert.ok(travel>3&&slide/travel<.005&&error<.001,kind+'时支撑脚滑动或离地')
}
console.log('稳定直行时的骨骼峰峰值，位移单位为毫米')
console.table(stats)
