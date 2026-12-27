import {Bone,Group,Mesh,Vector3 as V,Quaternion as Q,Euler,MathUtils} from 'three'

const {sin,cos,abs,sqrt,max,min,exp,ceil,atan2}=Math
const {lerp:mix,clamp,smoothstep:smooth}=MathUtils
const rot=(x=0,y=0,z=0)=>new Q().setFromEuler(new Euler(x,y,z,'YXZ'))
const sides=[-1,1]
const limb=(s:number)=>s===1?'R':'L'

// 按骨链解算弯曲与横摆。固定子步保留风阻、重力、惯性，避免卡顿帧导致抖动。
class Strand{
  a=0;b=0;va=0;vb=0
  step(dt:number,pitch:number,side:number,k:number){
    const n=max(1,ceil(dt*120)),h=dt/n
    for(let j=0;j<n;j++){
      const damp=exp(-1.63*k*h)
      this.va=(this.va+((pitch-this.a)*k*k-6.4*sin(this.a))*h)*damp
      this.vb=(this.vb+((side-this.b)*k*k-5.3*sin(this.b))*h)*damp
      this.a+=this.va*h;this.b+=this.vb*h
    }
  }
}
export type PoseFrame={
  t:number,dt:number,stride:number,gait:number,running:boolean,cast:number,
  flightTime:number,duration:number,turn:number,climb:number,grade:number,yaw:number
}
export function makePose(model:Group){
  model.updateMatrixWorld(true)
  const bones:Record<string,Bone>={},bind:Record<string,Q>={},q:Record<string,Q>={}
  const rest:Record<string,V>={},parents:Record<string,string>={}
  const springs:Record<string,Strand>={}
  const sword=model.getObjectByName('BackSword')!
  const lids:{weights:number[],index:number}[]=[]
  model.traverse(o=>{
    if(o instanceof Mesh&&o.morphTargetInfluences&&o.morphTargetDictionary?.Blink!==undefined)
      lids.push({weights:o.morphTargetInfluences,index:o.morphTargetDictionary.Blink})
    if(!(o instanceof Bone))return
    const key=o.name
    bones[key]=o
    parents[key]=o.parent instanceof Bone?o.parent.name:''
    bind[key]=o.getWorldQuaternion(new Q())
    q[key]=new Q()
    rest[key]=o.getWorldPosition(new V())
  })
  const inv:Record<string,Q>={}
  for(const k in bind)inv[k]=bind[k].clone().invert()
  let lastYaw=0,wind=0
  // 世界静止姿态增量与骨骼局部轴分开计算，保留美术制作时的骨骼朝向。
  function apply(){
    const tmp=new Q()
    for(const key in bones){
      const parent=parents[key]
      const bone=bones[key]
      bone.quaternion.copy(q[key]).multiply(bind[key])
      if(parent)bone.quaternion.premultiply(tmp.copy(inv[parent]).multiply(tmp2.copy(q[parent]).invert()))
    }
  }
  const tmp2=new Q()
  function solveLeg(s:number,ankle:V,foot:Q,air:number){
    const name=limb(s),thigh='Thigh'+name,shin='Shin'+name
    const start=rest[thigh].clone().sub(rest.Hips).applyQuaternion(q.Hips).add(rest.Hips).add(bones.Root.position)
    const a=rest[shin].clone().sub(rest[thigh])
    const b=rest['Foot'+name].clone().sub(rest[shin])
    const forward=ankle.clone().sub(start)
    const l=clamp(forward.length(),.14,a.length()+b.length()-.00001)
    forward.normalize()
    const pole=new V(s*(.075+.29*air),0,-1)
    pole.addScaledVector(forward,-pole.dot(forward)).normalize()
    const proj=(a.lengthSq()-b.lengthSq()+l*l)/(2*l)
    const knee=forward.clone().multiplyScalar(proj).addScaledVector(pole,sqrt(max(0,a.lengthSq()-proj*proj)))
    q[thigh].setFromUnitVectors(a.normalize(),knee.clone().normalize())
    q[shin].setFromUnitVectors(b.normalize(),forward.multiplyScalar(l).sub(knee).normalize())
    q['Foot'+name].copy(foot)
  }
  function reset(){
    for(const k in springs)springs[k]=new Strand()
    wind=0;lastYaw=0
  }
  function sample(){
    const round=(n:number)=>Math.round(n*100000)/100000
    return [bones.Root.position.toArray().map(round),...Object.keys(bones).map(k=>q[k].toArray().map(round))]
  }
  function step(frame:PoseFrame){
    const {t,dt,stride,running,cast,turn,flightTime:sec,duration,grade,climb,yaw}=frame
    const flying=sec>=0,left=duration-sec
    const air=flying?smooth(sec,.08,1.05)*smooth(left,.06,1.16):0
    const ride=flying?smooth(sec,.25,.99)*smooth(left,.16,1.07):0
    const prep=flying?smooth(sec,0,.39)*(1-smooth(sec,.39,1.37)):0
    const land=flying?smooth(left,0,.52)*(1-smooth(left,.52,1.34)):0
    const speed=flying?smooth(sec,.14,1.49)*smooth(left,.32,1.71):0
    const gait=frame.gait*(1-air),swing=sin(stride)*gait
    const crouch=.169*prep+.185*land+.042*abs(turn)*ride
    const breath=sin(t*2.48)
    // 合眼比睁眼快，周期中安排两次间隔不同的眨眼。
    const cycle=(t+8.64)%8.64
    const blink=cycle<5?cycle-2.34:cycle-6.99
    const close=smooth(blink,0,.067)*(1-smooth(blink,.093,.23))
    for(const {weights,index} of lids)weights[index]=close
    const drift=atan2(sin(yaw-lastYaw),cos(yaw-lastYaw))
    lastYaw=yaw
    wind=mix(wind,clamp(drift/max(.01,dt),-2,2),1-exp(-dt*9))
    const rise=running?.185:.123
    const span=running?.395:.30
    const twist=-.53*ride-.11*swing
    const bend=-(.185*speed+.063*gait+(running?.133*gait:0)+.13*prep+.21*land)
    const sway=.031*sin(stride+.6)*gait
    q.Hips.copy(rot(0,twist,0))
    q.Spine.copy(rot(bend*.62,-.59*ride+.036*swing,-.057*turn*air))
    q.Chest.copy(rot(bend+.01*breath-.061*cast,-.59*ride+.145*swing-.12*turn*air,.048*gait*cos(stride)-.099*turn*air))
    q.Neck.copy(rot(bend*.35-.025*(1-air),-.37*ride-.18*turn*air,.04*turn*air))
    q.Head.copy(rot(-.058*(1-air)+.016*sin(t*1.7)+.12*climb*air-.105*land+.07*cast,-.15*ride-.26*turn*air+.048*sin(t*.85)*(1-air),.10*turn*air))
    const ankles:V[]=[]
    const feet:Q[]=[]
    let drop=crouch+.093*ride+.017*ride*sin(t*2.4)+gait*(.022+.026*abs(sin(stride)))+.005*(1-breath)
    const shift=new V(sway-.044*turn*ride-.011*(1-gait)*(1-air),0,-.082*crouch-.024*ride)
    for(const s of sides){
      const wave=s*sin(stride),advance=wave*span*gait
      const lift=max(0,s*cos(stride))*gait
      const pitch=(.15*wave-.23*lift)*gait
      const foot=new V(s*mix(.105,.018,ride),.087+lift*rise+advance*grade,-advance+s*(.264+crouch*.32)*ride)
      const hip=rest['Thigh'+limb(s)].clone().sub(rest.Hips).applyQuaternion(q.Hips).add(rest.Hips).add(shift)
      const reach=sqrt(max(.03,.837**2-(foot.x-hip.x)**2-(foot.z-hip.z)**2))
      drop=max(drop,hip.y-foot.y-reach)
      feet.push(rot(pitch+Math.atan(grade)*gait,-s*.042*(1-ride)+(s>0?-.33:.053)*ride))
      ankles.push(foot)
    }
    bones.Root.position.copy(shift).setY(-drop)
    for(let j=0;j<2;j++){
      const s=sides[j],k=limb(s)
      solveLeg(s,ankles[j],feet[j],ride)
      q['Collar'+k].copy(q.Chest)
      const a=-s*swing
      const open=air*(1-.53*land)
      const reach=clamp(open+cast+.64*prep,0,1)
      const seal=s<0
      const handSeal=reach*(seal?1:cast*.65)
      const behind=seal?0:open
      const strideArm=a*(running?.73:.51)
      const upper=rot(.015+strideArm+.35*handSeal-.65*behind,.043*s,s*(.047+.11*abs(a)+.126*reach+.19*abs(turn)*air))
      const lower=rot(.073+strideArm+.34*gait+(running?.51*gait:0)+2.06*handSeal-.63*behind,-.24*handSeal,s*(.014-.37*handSeal+.173*behind))
      q['Upper'+k].copy(q.Chest).multiply(upper)
      q['Fore'+k].copy(q.Chest).multiply(lower)
      q['Hand'+k].copy(q['Fore'+k]).multiply(rot(.09+.42*handSeal,.23*s*reach,-s*(.078+.09*behind)))
      for(let i=0;i<5;i++){
        const name='Finger'+k+i
        const curl=(i>1&&i<4?1.14*handSeal:.04)+(.17+.23*gait)*(1-reach)
        q[name].copy(q['Hand'+k]).multiply(rot(0,0,-s*(i===4?.12:curl)))
        q[name+'b'].copy(q[name]).multiply(rot(0,0,-s*curl))
      }
    }
    sword.visible=!flying||sec<=.21||left<=.16
    // 每条链的末端恢复较慢，转向产生惯性。布料遇到外摆的膝盖时向外让开。
    function follow(prefix:string,i:number,anchor:Q,x:number,y:number,k:number,twistAxis=false){
      const name=prefix+i
      const spring=springs[name]??=new Strand()
      spring.step(dt,x,y,k)
      q[name].copy(anchor).multiply(rot(spring.a,twistAxis?spring.b:0,twistAxis?0:spring.b))
    }
    for(let i=1;i<=6;i++){
      const v=i/6
      const lag=t*4-v*4
      const sweep=(i===1?.33:i===2?.85:1.22+.31*v)*speed
      const flow=-sweep-.035-.21*v*gait+v*(.045*sin(lag)+.089*speed*sin(lag*1.4)+.13*gait*cos(2*stride-3*v))-.31*land*v
      follow('Pony',i,q.Head,flow,-.20*v+.175*v*sin(lag*.66)-.22*wind*v+.3*turn*ride*v,25-12*v,false)
    }
    for(const s of sides){
      const k=limb(s)
      for(let i=1;i<=5;i++){
        const v=i/5
        const flutter=.044*sin(t*3+s-v*2)+.084*speed*sin(t*6+s-v*3)+.095*gait*cos(2*stride+s-v*2)
        const motion=.205*gait+speed*(.95+.53*v)+.31*land
        const side=s*(.016+.063*speed+.039*gait)+v*(.31*turn*ride-.14*wind)
        const knee=max(0,s*swing)
        follow('Skirt'+k,i,q.Hips,-motion*.87+flutter*v-.19*max(-s*swing,0),side,21-10*v)
        follow('Veil'+k,i,q.Hips,-motion*1.03+flutter*v*1.5-.014,side+s*(.046+.068*knee),17-7*v)
        follow('Front'+k,i,q.Hips,.031+.39*knee+.04*gait+(s===-1?.73:.02)*ride+.21*land+flutter*v,side*.71+s*.059,26-11*v)
      }
    }
    for(let i=1;i<=3;i++){
      follow('Knot',i,q.Hips,.12+.23*gait+.31*ride+.14*swing,-.16-.12*ride+.049*sin(t*3-i),25-i*4)
      follow('Charm',i,q.Chest,-.034-.28*gait-.09*abs(swing),.11*sin(t*3-i*.38)-.22*wind,24-i*4)
    }
    apply()
  }
  return {step,reset,sample,names:Object.keys(bones)}
}
