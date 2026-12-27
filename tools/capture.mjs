import {chromium} from 'playwright-core'
import {spawn,execFileSync} from 'node:child_process'
import {writeFile,mkdir} from 'node:fs/promises'
import {once} from 'node:events'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--force_low_power_gpu','--disable-background-timer-throttling']})
const shotsOnly=process.argv.includes('--stills')
try{
  await mkdir('proof',{recursive:true})
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('pageerror',err=>console.error(err))
  page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  await page.goto((process.env.TAOYUAN_URL||'http://127.0.0.1:5192/')+'?capture=video')
  await page.waitForSelector('body[data-ready]',{state:'attached'})
  await page.waitForTimeout(1400)
  await page.evaluate(()=>window.preview.stop())
  await page.screenshot({path:'proof/入口界面.jpg',quality:95})
  await page.keyboard.press('h')
  const snap=async(n)=>{
    const jpg=await page.evaluate(()=>document.querySelector('canvas').toDataURL('image/jpeg',.966))
    await writeFile('proof/'+n+'.jpg',Buffer.from(jpg.slice(jpg.indexOf(',')+1),'base64'))
  }
  await snap('入口实机')
  if(!shotsOnly){
    const ffmpeg=process.env.FFMPEG||execFileSync('python',['-X','utf8','-c','import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'],{encoding:'utf-8'}).trim()
    const proc=spawn(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate','30','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-preset','fast','-crf','17','-movflags','+faststart','-an','proof/桃源渡漫游.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
    const finished=once(proc,'exit')
    const important=new Map([[136,'石灯'],[205,'月桥'],[300,'桥上'],[460,'桃林'],[633,'花印'],[706,'点亮']])
    for(let i=0;i<735;i++){
      if(i===45)await page.keyboard.press('p')
      const jpg=await page.evaluate(()=>{
        window.preview.frame(1/30)
        const u=document.querySelector('canvas').toDataURL('image/jpeg',.935)
        return u.slice(u.indexOf(',')+1)
      })
      if(!proc.stdin.write(Buffer.from(jpg,'base64')))await once(proc.stdin,'drain')
      if(important.has(i))await snap(important.get(i))
      if(i%120===0)console.log('已录制',i,'帧')
    }
    proc.stdin.end()
    if((await finished)[0]!==0)throw Error('录像输出失败')
    console.log('漫游结束',await page.locator('#quest').textContent())
  }
}finally{
  await browser.close()
}
