import * as T from 'three'
import {scene,V} from './world'
import {riverVisible} from './night'

// 按每棵树、每座房屋的包围球裁剪实例。重绘月光阴影的那一帧保留完整投影。
export function visibility(){
  const matrix=new T.Matrix4()
  const frustum=new T.Frustum()
  const batches:((p:T.Vector3,scale:number)=>void)[]=[]
  const sources:T.PointLight[]=[]
  const shadows:T.LightShadow[]=[]
  let refreshShadow=false
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    if(o instanceof T.PointLight)sources.push(o)
    if(o instanceof T.DirectionalLight&&o.castShadow)shadows.push(o.shadow)
    if(!(o instanceof T.InstancedMesh)||!o.frustumCulled||o.count<2||o.instanceColor)return
    if(o.material instanceof T.ShaderMaterial)return
    const limit:number=o.userData.range||(o.castShadow?180:135)
    const base=o.instanceMatrix.array.slice()
    const original=o.count
    if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
    const bounds=Array.from({length:original},(_,i)=>{
      o.getMatrixAt(i,matrix)
      return o.geometry.boundingSphere!.clone().applyMatrix4(matrix).applyMatrix4(o.matrixWorld)
    })
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.computeBoundingSphere()
    const map=new Int32Array(original).fill(-1)
    batches.push((p,scale)=>{
      if(!o.parent?.visible)return
      const data=o.instanceMatrix.array
      // 水面倒影的视锥不同于主镜头，桥边投影物在水面可见时保持完整。
      const preserve=o.castShadow&&(refreshShadow||(o.layers.isEnabled(0)&&riverVisible()))
      let next=0,changed=false
      for(let i=0;i<original;i++){
        const box=bounds[i]
        if(!preserve&&(box.center.distanceToSquared(p)>(limit*scale+box.radius)**2||!frustum.intersectsSphere(box)))continue
        if(map[next]!==i){
          map[next]=i
          for(let j=0;j<16;j++)data[next*16+j]=base[i*16+j]
          changed=true
        }
        next++
      }
      o.count=next;o.visible=next>0
      if(changed&&next){
        o.instanceMatrix.clearUpdateRanges()
        o.instanceMatrix.addUpdateRange(0,next*16)
        o.instanceMatrix.needsUpdate=true
      }
    })
  })
  // 灯源随场景更新，渲染时复用槽位，避免每次分区切换都重新编译着色器。
  const pool=Array.from({length:5},()=>new T.PointLight())
  scene.add(...pool)
  for(const light of sources)light.visible=false
  const focus=new V()
  return (camera:T.PerspectiveCamera,quality:number,panorama:boolean)=>{
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    refreshShadow=shadows.some(light=>light.needsUpdate||light.autoUpdate)
    const scale=panorama?1.35:[.72,.87,1][quality]
    for(const batch of batches)batch(camera.position,scale)
    camera.getWorldDirection(focus).multiplyScalar(5.5).add(camera.position)
    const score=(l:T.PointLight)=>l.position.distanceToSquared(focus)/(l.distance+.8)
    const active=sources.filter(l=>l.parent?.visible).sort((a,b)=>score(a)-score(b))
    pool.forEach((slot,i)=>{
      const light=active[i]
      if(!light){slot.intensity=0;return}
      slot.color.copy(light.color)
      slot.intensity=light.intensity;slot.distance=light.distance
      slot.position.copy(light.position)
    })
  }
}
