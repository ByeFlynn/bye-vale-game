import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--disable-background-timer-throttling','--use-angle=d3d11','--force_low_power_gpu']})
try{
  await mkdir('.qa',{recursive:true})
  const width=Number(process.env.WIDTH||1440)
  const page=await browser.newPage({viewport:{width,height:Math.round(width*9/16)}})
  page.on('console',m=>{if(m.type()!=='debug')console.log(m.type(),m.text().slice(-1800))})
  page.on('pageerror',err=>console.log('ERROR',String(err),err.stack))
  await page.goto((process.env.TAOYUAN_URL||'http://127.0.0.1:5192/')+'?capture=video')
  await page.waitForSelector('body[data-ready]',{state:'attached',timeout:35000})
  await page.waitForTimeout(1000)
  await page.screenshot({path:'.qa/ui.jpg',quality:94})
  console.log(await page.evaluate(()=>{let a=window.preview.info();return {...a,stats:a.stats.slice(-12)}}))
  await page.evaluate(()=>{window.preview.stop();document.getElementById('ui').style.display='none'})
  for(const pos of process.argv.slice(2)){
    if(Number(pos)<10)await page.keyboard.press(pos)
    else {
      await page.keyboard.press('0')
      await page.evaluate(u=>window.preview.seek(u,true),Number(pos))
    }
    await page.evaluate(()=>{window.preview.frame(.05);window.preview.frame(.05)})
    await page.waitForTimeout(80)
    const snap=await page.locator('#game').screenshot({path:'.qa/v'+pos+'.jpg',quality:93})
  }
}finally{await browser.close()}
