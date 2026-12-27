import * as T from 'three'
import {V,scene,route,TAU,cos,sin,rand,smooth} from './world'
import {halo} from './night'

export const endPoint=74.8
export function peachSeal(){
  const base=route(endPoint).p
  const symbol=new T.Group()
  scene.add(symbol)
  symbol.position.copy(base);symbol.position.y+=2.14
  const metal=new T.MeshBasicMaterial({color:0xffdf95,side:T.DoubleSide})
  const light=new T.PointLight(0xffbe61,2,5.3)
  light.position.copy(symbol.position)
  scene.add(light)
  const bloom=halo(symbol.position,2.1,0xffb952,.56)
  const ink=new T.MeshBasicMaterial({color:0xffc785,side:T.DoubleSide})
  const core=new T.Group()
  symbol.add(core)
  for(let j=0;j<5;j++){
    const dir=TAU*j/5
    const flower=new T.Shape()
    flower.moveTo(0,.025)
    flower.bezierCurveTo(.099,.102,.063,.156,0,.187)
    flower.bezierCurveTo(-.063,.156,-.099,.102,0,.025)
    const lobe=new T.Mesh(new T.ShapeGeometry(flower,10),ink)
    lobe.rotation.z=dir
    core.add(lobe)
  }
  for(const size of [.236,.258,.336])symbol.add(new T.Mesh(new T.TorusGeometry(size,.003,6,80),metal))
  const beads=new T.InstancedMesh(new T.OctahedronGeometry(.012),metal,32)
  for(let i=0;i<32;i++){
    const a=i*TAU/32
    const s=i%4===0?1.7:.57
    beads.setMatrixAt(i,new T.Matrix4().makeScale(s,s,s).setPosition(.296*cos(a),.296*sin(a),0))
  }
  symbol.add(beads)
  const dust=new Float32Array(192*3)
  const vel=Array.from({length:192},()=>new V(rand(-1,1),rand(-.85,1.25),rand(-1,1)).normalize().multiplyScalar(rand(.7,2.95)))
  const bg=new T.BufferGeometry()
  bg.setAttribute('position',new T.BufferAttribute(dust,3))
  const sparks=new T.Points(bg,new T.PointsMaterial({color:0xfecc80,transparent:true,size:.046,depthWrite:false,blending:T.AdditiveBlending}))
  sparks.position.copy(symbol.position);sparks.frustumCulled=false
  scene.add(sparks)
  const spirit=new T.PointLight(0x5efad1,0,9)
  spirit.position.copy(base).add(new V(-3.85,3.2,-3.7))
  scene.add(spirit)
  const glow=halo(spirit.position,8.65,0x52ffdb,0)
  return (t:number,elapsed:number)=>{
    const active=elapsed>=0
    symbol.position.y=base.y+2.14+.098*sin(1.42*t)
    symbol.rotation.y=.23+.22*sin(.86*t)
    core.rotation.z=t*.42
    symbol.scale.setScalar(active?1-smooth(elapsed,0,.76):1)
    bloom.position.copy(symbol.position)
    bloom.material.opacity=active?1-smooth(elapsed,.03,1.21):.52+.1*sin(t*2.5)
    spirit.intensity=active?(54+5*sin(t*2))*smooth(elapsed,0,1.25):0
    glow.material.opacity=active?smooth(elapsed,.16,1.4)*.44:0
    light.intensity=active?18*(1-smooth(elapsed,.08,1.9)):1.76
    sparks.visible=active&&elapsed<3.1
    if(sparks.visible){
      vel.forEach((v,i)=>{
        const f=(1-Math.exp(-elapsed*1.76))*1.55
        dust[i*3]=v.x*f;dust[i*3+1]=v.y*f+.49*elapsed;dust[i*3+2]=v.z*f
      })
      bg.attributes.position.needsUpdate=true
      sparks.material.opacity=1-smooth(elapsed,.94,3.1)
    }
  }
}
