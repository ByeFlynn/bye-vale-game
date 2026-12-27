import {chromium} from 'playwright-core'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {access,mkdir,rename,rm} from 'node:fs/promises'

// 在项目目录运行 node tools/walk-review.mjs，复用已开启的开发服务器。
const before='角色设计/照溪/流姿研究/studio/v3'
const output='proof/照溪/步行对照.mp4'
const temp=output+'.'+process.pid+'.mp4'
const width=1280,height=720,fps=30,seconds=10
await Promise.all(['pose.ts','zhaoxi.glb'].map(file=>access(before+'/'+file)))
await mkdir('proof/照溪',{recursive:true})
const ffmpeg=process.env.FFMPEG||execFileSync('python',['-X','utf8','-c','import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'],{encoding:'utf8',windowsHide:true}).trim()
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--force_low_power_gpu','--use-angle=d3d11']})
try{
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  // 避免正在编辑的文件经热更新混入同一段样片。
  await page.routeWebSocket('**/*',()=>{})
  await page.goto((process.env.TAOYUAN_URL||'http://127.0.0.1:5192/')+'?capture=video&q=0')
  await page.waitForSelector('body[data-ready]',{state:'attached',timeout:90000})
  await page.evaluate(async({width,height,fps,before})=>{
    const {renderer,player,rig}=window.preview
    window.preview.stop()
    // 取游戏实际加载的模块，保证两套骨骼、蒙皮与渲染器用的是同一份 Three.js。
    const resource=pattern=>{
      const url=performance.getEntriesByType('resource').find(r=>pattern.test(r.name))?.name
      if(!url)throw Error('未找到游戏模块 '+pattern)
      return url
    }
    const [T,{GLTFLoader},oldPose,newPose]=await Promise.all([
      import(resource(/\/three\.js\?/)),import(resource(/GLTFLoader.*\.js\?/)),
      import('/'+before+'/pose.ts'),import('/src/pose.ts')
    ])
    const old=(await new GLTFLoader().loadAsync('/'+before+'/zhaoxi.glb')).scene
    const rigs=[oldPose.makePose(old),rig]
    const models=[old,player]
    const stage=new T.Scene()
    const camera=new T.PerspectiveCamera(26,width/2/height,.1,80)
    renderer.setSize(width,height,false)
    renderer.setScissorTest(true)
    const styles=new Map()
    player.traverse(m=>{if(m.isMesh)styles.set(m.material.name,m.material)})
    for(const model of models){
      model.position.set(0,0,0)
      model.rotation.set(0,0,0)
      model.traverse(m=>{
        if(!m.isMesh)return
        m.castShadow=!m.material.transparent
        m.frustumCulled=false
        if(model===player)return
        // 保留原版贴图与面料本色，只同步正式游戏里的着色方式和薄纱透明度。
        const mat=m.material,style=styles.get(mat.name)
        if(!style)return
        for(const k of ['side','transparent','opacity','depthWrite','onBeforeCompile','customProgramCacheKey'])mat[k]=style[k]
        if(mat.transparent){m.renderOrder=3;m.castShadow=false}
      })
      stage.add(model)
    }
    rigs.forEach(r=>r.reset())

    // 中性摄影棚，镜头不追随胯部左右移动。脚下方砖每格一米，随路程向后退。
    stage.background=new T.Color(0x486477)
    stage.fog=new T.Fog(stage.background,5.75,12)
    stage.add(new T.HemisphereLight(0xe1f2ff,0xb8a597,1.68))
    const key=new T.DirectionalLight(0xfff1dc,2.18)
    key.position.set(3.2,5.5,3.7)
    key.castShadow=true
    key.shadow.mapSize.set(1024,1024)
    Object.assign(key.shadow.camera,{left:-1.8,right:1.8,top:2.2,bottom:-1.4,near:1,far:13})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias=.006
    const rim=new T.DirectionalLight(0xbadfff,2.23)
    rim.position.set(-3,3,-2)
    stage.add(key,rim)
    const tile=document.createElement('canvas')
    tile.width=tile.height=256
    const brush=tile.getContext('2d')
    brush.fillStyle='#839ca4'
    brush.fillRect(0,0,256,256)
    brush.strokeStyle='#677f8c'
    brush.lineWidth=1.5
    brush.strokeRect(0,0,256,256)
    const texture=new T.CanvasTexture(tile)
    texture.colorSpace=T.SRGBColorSpace
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.repeat.set(48,48)
    texture.anisotropy=8
    const floor=new T.Mesh(new T.PlaneGeometry(48,48),new T.MeshStandardMaterial({map:texture}))
    floor.rotation.x=-Math.PI/2
    floor.receiveShadow=true
    stage.add(floor)
    const film=document.createElement('canvas')
    film.width=width
    film.height=height
    const ctx=film.getContext('2d',{alpha:false})
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font='bold 25px "KaiTi","Microsoft YaHei",serif'
    ctx.letterSpacing='4px'
    // 共用实机正常步速、步幅和时间，先预热一秒，让发丝和布料进入稳定状态。
    const speed=2.84,rate=newPose.stepRate(0)
    let tick=0
    function advance(){
      const t=++tick/60,distance=t*speed
      texture.offset.set(.5,distance%1)
      const frame={t,dt:1/60,stride:distance*rate,gait:1,running:false,runMix:0,cast:0,
        flightTime:-1,duration:14.2,turn:0,climb:0,grade:0,yaw:0}
      rigs.forEach(r=>r.step(frame))
    }
    window.walkFrame=i=>{
      while(tick<60+i*60/fps)advance()
      const angle=T.MathUtils.smoothstep(i/fps,4,6)*Math.PI/2
      camera.position.set(5.2*Math.sin(angle),1.24,5.2*Math.cos(angle))
      camera.lookAt(0,.99,0)
      for(let side=0;side<2;side++){
        models.forEach((m,index)=>m.visible=index===side)
        renderer.setViewport(side*width/2,0,width/2,height)
        renderer.setScissor(side*width/2,0,width/2,height)
        renderer.render(stage,camera)
      }
      ctx.drawImage(renderer.domElement,0,0)
      ctx.fillStyle='#f9e1b47a'
      ctx.fillRect(width/2-1,0,2,height)
      for(const [index,label] of ['调整前','调整后'].entries()){
        const x=(index+.5)*width/2
        ctx.fillStyle='#f9e1b4bd'
        ctx.fillRect(x-105,37,46,1)
        ctx.fillRect(x+59,37,46,1)
        ctx.fillStyle='#fff3d8'
        ctx.fillText(label,x+2,38)
      }
      return film.toDataURL('image/jpeg',.97).split(',')[1]
    }
  },{width,height,fps,before})
  const encoder=spawn(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-c:v','mjpeg',
    '-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-crf','16','-preset','fast',
    '-pix_fmt','yuv420p','-movflags','+faststart',temp],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(encoder,'close')
  encoder.stdin.on('error',err=>errors.push(err.message))
  try{
    for(let i=0;i<fps*seconds;i++){
      const frame=await page.evaluate(n=>window.walkFrame(n),i)
      if(errors.length)throw Error(errors.join('\n'))
      if(!encoder.stdin.write(Buffer.from(frame,'base64')))await once(encoder.stdin,'drain')
      if((i+1)%60===0)console.log('已生成 %d / %d 帧',i+1,fps*seconds)
    }
  }finally{
    encoder.stdin.end()
    await done
  }
  if(encoder.exitCode!==0||errors.length)throw Error(errors.join('\n')||'视频编码失败')
  await rename(temp,output)
  console.log(output)
}finally{
  await browser.close()
  await rm(temp,{force:true})
}
