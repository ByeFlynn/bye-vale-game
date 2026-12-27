import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=d3d11','--force_low_power_gpu']})
try{
 const p=await browser.newPage({viewport:{width:800,height:450}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 // 独立测试上下文从结局出发，先返程再登云，两趟都走正常交互。
 await p.addInitScript(()=>localStorage.setItem('taoyuan-moonpass-progress-1','7'))
 await p.goto((process.env.TAOYUAN_URL||'http://127.0.0.1:5192/')+'?capture=video')
 await p.waitForSelector('body[data-ready]',{state:'attached'})
 await p.evaluate(()=>preview.stop())
 await p.keyboard.press('c')
 await p.evaluate(()=>preview.advance(1.5))
 for(const back of [true,false]){
   await p.keyboard.press('e')
   const sample=await p.evaluate(()=>{
     const {renderer,camera,player,frame,rig}=preview
     const render=renderer.render
     // 固定步长只检查骨架运动，跳过光栅化，避免帧率影响结果。
     renderer.render=()=>{player.updateMatrixWorld(true);camera.updateMatrixWorld(true)}
     const sword=player.getObjectByName('BackSword')
     const blade=preview.scene.getObjectByName('FlyingSword')
     const feet=['FootL','FootR'].map(n=>player.getObjectByName(n))
     const prev=player.quaternion.clone(),cam=camera.quaternion.clone(),root=player.position.clone()
     let overlap=0,err=0,frames=0,seen=0
     const peak={}
     const measure=(key,value,at)=>{
       if(!peak[key]||value>peak[key].value)peak[key]={value,at}
     }
     const start=preview.state()
     for(let i=1;i<=862;i++){
       frame(1/60)
       const state=preview.state()
       if(state.flight>=0)frames++
       if(blade.visible&&sword.visible)overlap++
       if(blade.visible&&state.flight>.04&&state.flight<.95){
         seen++
         for(const bone of feet){
           const x=bone.getWorldPosition(player.position.clone())
           err=Math.max(err,Math.abs(player.worldToLocal(x).y-.087))
         }
       }
       measure('body',prev.angleTo(player.quaternion)*180/Math.PI,i)
       measure('camera',cam.angleTo(camera.quaternion)*180/Math.PI,i)
       measure('step',root.distanceTo(player.position),i)
       prev.copy(player.quaternion);cam.copy(camera.quaternion);root.copy(player.position)
     }
     renderer.render=render
     frame(.01)
     return {back:start.backward,bones:rig.names.length,err,overlap,seen,frames,peak,end:preview.state().u}
   })
   console.log(sample)
   assert.equal(sample.back,back)
   assert.equal(sample.bones,82)
   assert.ok(sample.seen>500&&sample.frames>840)
   assert.equal(sample.overlap,0)
   assert.ok(sample.err<.003)
   assert.ok(sample.peak.body.value<5&&sample.peak.camera.value<(back?5:2))
   await p.evaluate(()=>preview.advance(2.5))
 }
 await p.goto(pathToFileURL('角色设计/照溪/照溪.html').href+'#game')
 await p.waitForSelector('.art.pair img')
 assert.ok(await p.evaluate(()=>Array.from(document.images).every(img=>img.complete&&img.naturalWidth>0)))
 assert.deepEqual(errors,[])
 console.log('往返航程、双脚位置、转向、背剑切换、角色图册检查通过')
}finally{await browser.close()}
