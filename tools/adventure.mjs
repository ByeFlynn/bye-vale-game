import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--force_low_power_gpu','--disable-background-timer-throttling']})
const release=process.argv.includes('--proof')
const out=release?'proof/全程':'.qa'
await mkdir(out,{recursive:true})
try{
 const page=await browser.newPage({viewport:release?{width:1920,height:1080}:{width:1366,height:768}})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const start=async()=>{
   await page.goto((process.env.TAOYUAN_URL||'http://127.0.0.1:5192/')+'?capture=video')
   await page.waitForSelector('body[data-ready]',{state:'attached',timeout:40000})
   await page.evaluate(()=>window.preview.stop())
   await page.waitForTimeout(960)
 }
 await start()
 const state=()=>page.evaluate(()=>window.preview.state())
 const key=async k=>page.keyboard.press(k)
 const tick=async sec=>page.evaluate(t=>window.preview.advance(t),sec)
 const hold=async(k,sec)=>{await page.keyboard.down(k);await tick(sec);await page.keyboard.up(k);await tick(.4)}
 const expect=async target=>{const s=await state();console.log(s.u.toFixed(2),s.stage,s.busy||'-',s.flight.toFixed(3));assert.equal(s.stage,target)}
 const shot=async (name,ui=false)=>{
   await tick(.05)
   if(ui)await page.screenshot({path:out+'/'+name+'.jpg',quality:94})
   else{
     const raw=await page.evaluate(()=>document.querySelector('canvas').toDataURL('image/jpeg',.955).split(',')[1])
     await writeFile(out+'/'+name+'.jpg',Buffer.from(raw,'base64'))
   }
 }
 const action=async (sec=.6)=>{await key('e');await tick(sec)}
 if(release){
   await shot('开场界面',true)
   assert.equal(await page.locator('#keys').evaluate(el=>getComputedStyle(el).opacity),'1')
   for(const [index,n] of ['全谷','入口','溪谷','村落','仙门'].entries()){
     await key(String(index+1));await tick(.2);await shot(n)
   }
   await key('0')
 }
 await key('6');await tick(1.5);assert.equal((await state()).photo,6)
 await shot('照溪')
 await page.mouse.move(121,460);await page.mouse.down();await page.mouse.move(632,460);await page.mouse.up()
 await tick(.8);await shot('背影')
 await key('7');await tick(9.26)
 assert.equal((await state()).photo,7)
 await shot('双鹤')
 await key('0');await tick(.22);await expect(0)
 await hold('w',4);await shot('月桥')
 await hold('w',19);await expect(0)
 await action(1);await expect(1)
 await hold('w',14);await action()
 assert.equal((await state()).busy,'wheel')
 await shot('合闸',true)
 await action()
 assert.equal((await state()).busy,'wheel')
 await key('a'); await tick(.3)
 for(let i=0;i<4;i++){await key('d');await tick(.22)}
 assert.equal((await state()).notch,0)
 await shot('月纹',true)
 await action(2.9);await expect(2)
 await hold('w',7.23)
 await shot('桃溪村')
 await hold('a',10.85);await shot('梯田')
 assert.ok((await state()).offset< -28)
 await hold('d',10.85)
 await hold('w',4.35)
 await action();assert.equal((await state()).busy,'talk')
 await shot('云伯',true)
 await action();await action();await action();await expect(3)
 await action(4);await expect(4);await shot('灵树')
 await action(.5)
 assert.ok((await state()).flight>=0)
 await key('g')
 await shot('御剑地图',true)
 await key('Escape')
 for(const step of [1,2,3,4,5,6,7]){
   await tick(step===7?1:2)
   await shot('御剑'+step)
 }
 await tick(1.91);await expect(5)
 await shot('落地')
 await hold('w',8);await action(3.51);await expect(6)
 await shot('开门')
 await hold('w',4);await expect(7)
 await shot('结局',true)
 await action(1.45);await shot('归剑')
 await tick(3.52);await shot('返程')
 await tick(4.43);await shot('下山')
 await tick(2.86);await shot('回村')
 await tick(3.1);await expect(7)
 assert.ok((await state()).u<130)
 await key('r');await tick(.51);await expect(0)
 await key('c');await tick(.24);await expect(7)
 await key('r');await tick(.25);await key('p')
 for(let i=0;i<90;i++){
   await tick(1)
   if((await state()).stage===7)break
 }
 await expect(7)
 await key('g')
 assert.ok(await page.isVisible('#map'))
 await shot('山河图',true)
 await key('Escape')
 await start();await tick(.12);await expect(0)
 await key('c');await tick(.12);await expect(7)
 assert.deepEqual(errors,[])
 console.log('手动通关、返程、进度恢复、自动漫游、取景检查通过')
}finally{await browser.close()}
