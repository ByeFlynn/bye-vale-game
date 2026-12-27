import * as T from 'three'
import {V,clamp,sin,cos,mix,smooth,player} from './world'
import {journey,flightDuration} from './summit'

const wrap=(a:number)=>Math.atan2(sin(a),cos(a))
const blendAngle=(x:number,y:number,k:number)=>x+wrap(y-x)*k
// 起步和归谷均固定在实际交互点，沿原航线渐入，避免触发后瞬间挪位。
export function glide(f:number,returning:boolean,start:T.Vector3){
  const x=clamp(f,0,1)
  const p=journey.getPointAt(x)
  if(returning){
    const u=smooth(x,.841,1)
    p.lerp(start,u)
    p.y+=1.82*4*u*(1-u)
  }else p.lerp(start,1-smooth(x,0,.081))
  p.y+=.21*smooth(x,0,.08)*(1-smooth(x,.94,1))
  return p
}
export function pilot(camera:T.PerspectiveCamera,start:T.Vector3,flight:number,sec:number,back:boolean,orbit:number,tilt:number,eye:boolean){
  const left=flightDuration-sec
  const air=smooth(sec,.16,1.31)*smooth(left,.2,1.23)
  const f=flight,sign=back?-1:1
  const position=glide(f,back,start)
  function tangent(u:number,w=.039){
    return glide(u+w*sign,back,start).sub(glide(u-w*sign,back,start)).normalize()
  }
  const heading=(d:T.Vector3)=>Math.atan2(d.x,-d.z)
  const d=tangent(f)
  const a=heading(d)
  const before=heading(tangent(clamp(f-.049*sign,0,1)))
  const after=heading(tangent(clamp(f+.049*sign,0,1)))
  const turn=clamp(wrap(after-before)*.95,-1,1)*air
  let facing=blendAngle(back?Math.PI:0,a,smooth(sec,0,1.2))
  facing=blendAngle(facing,back?Math.PI:0,1-smooth(left,.33,1.64))
  if(back)facing+=Math.PI*(1-smooth(left,0,1.08))-Math.PI*(1-smooth(sec,0,1.13))
  const climb=clamp(d.y,-.79,.79)*air
  player.position.copy(position)
  player.rotation.set(.22*climb,-facing,-turn*.259,'YXZ')
  player.visible=!eye
  if(eye){
    camera.position.copy(position);camera.position.y+=1.72-air*.166
    camera.rotation.set(tilt+.41*climb,-facing-orbit,0,'YXZ')
    return {turn,climb}
  }
  const k=smooth(f,.11,.32)*(1-smooth(f,.76,.968))
  // 侧后方有意留出前脚、剑尖和去路。镜头不继承剑的横滚。
  const lead=heading(tangent(f,.084))
  const entry=back?Math.PI*smooth(sec,0,1.33)*smooth(f,.016,.136):0
  const yaw=blendAngle(entry,lead,k)-(back?-.61:.77)*k+orbit
  const distance=4.8-.47*air
  const h=2.33-.46*air+Math.max(0,-climb)*1.05
  camera.position.copy(position).add(new V(-sin(yaw)*distance,h+Math.max(0,-tilt*4),cos(yaw)*distance))
  const aim=position.clone().addScaledVector(d,k*.87)
  aim.y=position.y+1.62-.57*air+.047*climb+.52*smooth(f,.78,.955)*(1-air)+Math.max(0,tilt*2)
  if(back)camera.position.y+=.84*smooth(f,.015,.042)*(1-smooth(f,.078,.145))
  camera.lookAt(aim)
  return {turn,climb}
}
