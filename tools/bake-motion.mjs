import {chromium} from 'playwright-core'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=d3d11','--force_low_power_gpu']})
try{
 const p=await browser.newPage({viewport:{width:800,height:450}})
 p.on('pageerror',e=>console.log(e))
 await p.goto('http://127.0.0.1:5192/?capture=video')
 await p.waitForSelector('body[data-ready]',{state:'attached'})
 await p.evaluate(()=>preview.stop())
 // 使用实际运行时骨架和相同的动力学子步，记录去除航线平移后的站姿和飞行。
 const data=await p.evaluate(()=>{
    const {rig}=preview
    const fps=24
    const clips={}
    for(const [name,speed,length] of [['待机',0,4],['步行',1,2],['奔跑',2,2],['引灵',3,2.25]]){
      rig.reset()
      const frames=clips[name]=[]
      for(let i=-fps;i<=fps*length;i++){
        const t=i/fps
        rig.step({t,dt:1/fps,gait:speed===1||speed===2?1:0,stride:t*Math.PI*(speed===1?3:4),running:speed===2,
          cast:speed===3&&t>0&&t<1.65?Math.sin(t/1.65*Math.PI):0,flightTime:-1,duration:14.2,turn:0,climb:0,grade:0,yaw:0})
        if(i>=0)frames.push(rig.sample())
      }
    }
    return {names:rig.names,fps,clips}
 })
 await p.keyboard.press('7')
 const result=await p.evaluate(()=>{
   const {rig,player,frame}=preview
   const samples=[]
   let error=0,worstY=0,off=0
   rig.reset()
   for(let i=0;i<373;i++){
     frame(i===0?0:1/24)
     samples.push(rig.sample())
     const s=preview.state()
     if(s.flight>.039&&s.flight<.958){
       for(const k of ['FootL','FootR']){
         const bone=player.getObjectByName(k)
         const v=bone.getWorldPosition(player.position.clone())
         const py=v.clone().project(preview.camera).y
         worstY=Math.min(worstY,py)
         if(py<-.96)off++
         error=Math.max(error,Math.abs(player.worldToLocal(v).y-.087))
       }
     }
   }
   return {samples,error,worstY,off}
 })
 console.log('御剑离剑最大偏差（米）',result.error,'踝关节最低屏幕坐标',result.worstY,'出画次数',result.off)
 assert.ok(result.error<.003)
 assert.equal(result.off,0)
 data.clips['御剑起落']=result.samples
 assert.equal(new Set(data.names).size,data.names.length)
 await writeFile('blender/照溪动作.json',JSON.stringify(data))
 console.log('记录完成',data.names.length,Object.entries(data.clips).map(([k,v])=>[k,v.length]))
}finally{await browser.close()}
