import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Vector3,Quaternion} from 'three'

// 同一套脚踝坐标在正放、慢放与快速采样中都应落在剑面上。
const root=new URL('./',import.meta.url)
for(const baseline of [true,false]){
const {outputFiles}=await build({entryPoints:[fileURLToPath(new URL(baseline?'initial_pose.ts':'../../../../src/pose.ts',root))],format:'esm',write:false})
const module=outputFiles[0].text.replace('"three"',JSON.stringify(import.meta.resolve('three')))
const library=await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'))
const makeStudy=library.makePose
const raw=await readFile(new URL(baseline?'initial_zhaoxi.glb':'../../../../public/models/zhaoxi.glb',root))
for(const fps of [24,30,60]){
 const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
 const rig=makeStudy(scene)
 assert.equal(rig.names.length,82)
 const track=['Hips','SkirtR1','VeilL1','FootL','FootR'].map(n=>scene.getObjectByName(n))
 let worst=0, total=0, sumA=0, sumB=0
 for(let i=0;i<=14.2*fps;i++){
   const t=i/fps
   rig.step({t:8+t,flightTime:t,dt:1/fps,duration:14.2,turn:.81*Math.sin(t*1.04-1.73),climb:.32*Math.cos(t*.74),grade:0,yaw:0,stride:0,gait:0,running:false,cast:0})
   if(t>=1.16&&t<13){
     for(const foot of track.slice(3)){
       const p=foot.getWorldPosition(new Vector3())
       worst=Math.max(worst,Math.abs(p.y-.087),Math.abs(Math.abs(p.x)-.018))
     }
     const a=rig.sample(),quat=k=>new Quaternion().fromArray(a[rig.names.indexOf(k)+1])
     sumA+=quat('Hips').angleTo(quat('SkirtR1'))*180/Math.PI
     sumB+=quat('Hips').angleTo(quat('VeilL1'))*180/Math.PI
     total++
   }
 }
 console.log(baseline?'原版':'女侠',fps,'帧/秒，脚踝最大误差（毫米）',worst*1000,'青衣、白纱首节均角（度）',sumA/total,sumB/total)
 assert(worst<.003)
}
}
