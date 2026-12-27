import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import process from 'node:process'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--disable-background-timer-throttling','--use-angle=d3d11','--force_low_power_gpu','--disable-backgrounding-occluded-windows']})
try{
  await mkdir('.qa',{recursive:true})
  const page=await browser.newPage({viewport:{width:1600,height:900}})
  page.on('console',m=>{if(m.type()!=='debug')console.log(m.type(),m.text().slice(-1800))})
  page.on('pageerror',err=>console.log('ERROR',String(err),err.stack))
  await page.goto('http://127.0.0.1:5192/?capture=1')
  await page.waitForSelector('body[data-ready]',{state:'attached',timeout:35000})
  await page.waitForTimeout(1500)
  await page.screenshot({path:'.qa/intro.jpg',quality:94})
  console.log(await page.evaluate(()=>{let a=window.preview.info();return {...a,stats:a.stats.slice(-12)}}))
  await page.evaluate(()=>{window.preview.stop();document.querySelector('#ui').hidden=true})
  for (const pos of process.argv.slice(2).map(Number)){
    await page.evaluate(u=>window.preview.seek(u,true),pos)
    await page.waitForTimeout(100)
    await page.screenshot({path:'.qa/p'+pos+'.jpg',quality:92})
  }
}finally{await browser.close()}
