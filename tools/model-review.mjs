import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--force_low_power_gpu','--use-angle=d3d11']})
const release=process.argv.includes('--proof')
const path=release?'proof/照溪':'.qa/hero'
await mkdir(path,{recursive:true})
try{
  const p=await browser.newPage({viewport:{width:release?1500:1000,height:release?1350:900}})
  p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-600))})
  p.on('pageerror',err=>console.error(err))
  await p.goto((process.env.TAOYUAN_URL||'http://127.0.0.1:5192/')+'?capture=video')
  await p.waitForSelector('[data-ready]',{state:'attached'})
  await p.evaluate(()=>{preview.stop();preview.seek(72,true);preview.advance(2.6)})
  let yaw=0,distance=2.31
  if(release){
    await p.keyboard.press('6')
    await p.evaluate(()=>preview.advance(1.45))
    yaw=2.76+.24*Math.sin(1.451*.45)
  }
  for(const [name,a,h,dist,air] of [['背影',0,.97,1.91],['正面',3.14,.97,1.91],['面部',2.81,1.696,.54],['侧面',1.57,.97,1.91],['眨眼',2.81,1.696,.54,-1],['剑诀',1.2,.96,1.97,4],['俯冲',2.26,.99,1.78,6]]){
   if(release){
     if(air)continue
     // 沿用游戏近观机位和可见性裁剪，让每个视角的桃花、枝干与倒影都随镜头更新。
     const radius=dist<1?dist:1.995
     await p.mouse.move(700,570)
     await p.mouse.down()
     await p.mouse.move(700+(a-yaw)/.0062,570)
     await p.mouse.up()
     const jpg=await p.evaluate(dy=>{
       const canvas=preview.renderer.domElement
       canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:dy}))
       preview.frame(0)
       return canvas.toDataURL('image/jpeg',.96).split(',')[1]
     },(radius-distance)/.00142)
     yaw=a;distance=radius
     await writeFile(path+'/'+name+'.jpg',Buffer.from(jpg,'base64'))
     if(name==='面部'){
       // 固定近观的视角与光线，以设计稿的画幅重新渲染，保留月簪和佩剑。
       const photo=await p.evaluate(()=>{
         const {camera,renderer,scene}=preview
         const canvas=renderer.domElement
         const width=canvas.width,height=canvas.height,aspect=camera.aspect
         const w=2291,h=1830,k=1.92
         try{
           renderer.setSize(w,h,false)
           camera.setViewOffset(width*k,height*k,635*k-w/2,650*k-h/2,w,h)
           renderer.render(scene,camera)
           return canvas.toDataURL('image/jpeg',.985).split(',')[1]
         }finally{
           camera.clearViewOffset()
           camera.aspect=aspect
           camera.updateProjectionMatrix()
           renderer.setSize(width,height,false)
         }
       })
       await writeFile(path+'/桃林近景.jpg',Buffer.from(photo,'base64'))
     }
     continue
   }
   const b64=await p.evaluate(({a,h,dist,air})=>{
     const {camera,renderer,scene,player,rig}=preview
     if(air===-1)rig.step({t:2.42,dt:1/60,flightTime:-1,duration:14.2,gait:0,stride:0,running:false,cast:0,turn:0,climb:0,grade:0,yaw:0})
     if(air>0)for(let j=0;j<120;j++)rig.step({t:air+j/60,dt:1/60,flightTime:air,duration:14.2,gait:0,stride:0,running:false,cast:0,turn:air===6?.65:0,climb:.15,grade:0,yaw:0})
     const at=player.position.clone()
     at.y+=h
     camera.position.set(Math.sin(a)*dist,.12,Math.cos(a)*dist).applyQuaternion(player.quaternion).add(at)
     camera.lookAt(at)
     renderer.render(scene,camera)
     return renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1]
   },{a,h,dist,air})
   await writeFile(path+'/'+name+'.jpg',Buffer.from(b64,'base64'))
  }
}finally{await browser.close()}
