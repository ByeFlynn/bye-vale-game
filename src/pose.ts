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
  runMix?:number,
  flightTime:number,duration:number,turn:number,climb:number,grade:number,yaw:number
}
// 一米水平路程对应的相位增量。脚底支撑时按同一比例向后移，抵消角色的前进。
export const stepRate=(run:number)=>mix(3.67,2.76,run)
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
  // 由关节的实际长度限定可达范围，腿长改变时无需压低根骨补偿。
  const legSpan:Record<string,number>={}
  for(const side of ['L','R']){
    const knee=rest['Shin'+side]
    legSpan[side]=rest['Thigh'+side].distanceTo(knee)+knee.distanceTo(rest['Foot'+side])-.0017
  }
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
    const load=ride*(.57*turn*turn+.34*climb*climb+.09*(.5+.5*sin(t*2.1)))
    const crouch=.136*prep+.149*land+.113*load
    const breath=sin(t*2.48)
    // 合眼比睁眼快，周期中安排两次间隔不同的眨眼。
    const cycle=(t+8.64)%8.64
    const blink=cycle<5?cycle-2.34:cycle-6.99
    const close=smooth(blink,0,.067)*(1-smooth(blink,.093,.23))
    for(const {weights,index} of lids)weights[index]=close
    const drift=atan2(sin(yaw-lastYaw),cos(yaw-lastYaw))
    lastYaw=yaw
    wind=mix(wind,clamp(drift/max(.01,dt),-2,2),1-exp(-dt*9))
    const run=frame.runMix??Number(running)
    const rate=stepRate(run)
    const support=mix(1.17,.80,run)
    const transfer=-cos(stride)*gait
    // 把重心交给一条腿，肩线和髋线轻微反向。飞行时头部先找前方，腰背跟进。
    const still=(1-air)*(1-gait)
    const lean=(.333+.184*load+.043*climb)*speed
    const twist=-.46*ride+(.068+.028*run)*swing+.078*still
    const bend=-(lean+(.044+.119*run)*gait+.16*prep+.18*land)
    const sway=(.011-.004*run)*transfer
    const roll=.032*still+.019*transfer
    q.Hips.copy(rot(.31*bend,twist,roll-.076*turn*air))
    q.Spine.copy(rot(bend*.78+.012*breath,-.595*ride+.014*swing-.075*turn*air,-.44*roll-.096*turn*air))
    q.Chest.copy(rot(bend+.017*breath-.061*cast,-.77*ride-(.059+.035*run)*swing-.135*turn*air-.058*still,-.91*roll-.185*turn*air))
    q.Neck.copy(rot(bend*.48-.014*(1-air),-.44*ride-.26*turn*air,.02*turn*air))
    q.Head.copy(rot(-.018*(1-air)+.017*sin(t*1.7)+.085*climb*air-.069*land+.07*cast,-.093*ride-.34*turn*air+.081*sin(t*.85)*(1-air),.093*turn*air+.024*still))
    const ankles:V[]=[]
    const feet:Q[]=[]
    // 坡上预留低处支撑腿所需的伸展量，避免重心每次换脚都被可达半径突然压低。
    const bob=mix(.023+.031*sin(stride)**2,.078-.048*sin(stride)**2,run)+.315*abs(grade)
    let drop=crouch+.149*ride+.012*ride*sin(t*2.4)+gait*bob+.004*(1-breath)+.008*still
    const shift=new V(sway-.064*turn*ride-.026*still,0,-.152*crouch-.085*ride)
    for(const s of sides){
      // 支撑区间内踝高和脚掌俯仰固定。离地后用三次曲线衔接两端速度，先提跟再送脚。
      const phase=atan2(-s*sin(stride),-s*cos(stride))
      const arc=2*(Math.PI-support)
      const u=clamp((phase+(phase<0?2*Math.PI:0)-support)/arc,0,1)
      const planted=abs(phase)<=support
      const advance=(planted?-phase:support*(2*smooth(u,0,1)-1)-arc*u*(1-u)*(1-2*u))*gait/rate
      const wave=sin(Math.PI*u)**2
      const lift=wave/(.24+.76*wave)*gait
      const pitch=-lift*(.21+.51*run)*cos(Math.PI*u)
      const height=lift*mix(.09,.194,run)*(1+.31*cos(Math.PI*u))
      const foot=new V(s*mix(.071,.018,ride),.087+height+advance*grade,-advance+s*(.361+crouch*.18)*ride-.076*still*(s>0?1:0))
      const hip=rest['Thigh'+limb(s)].clone().sub(rest.Hips).applyQuaternion(q.Hips).add(rest.Hips).add(shift)
      const reach=sqrt(max(.03,legSpan[limb(s)]**2-(foot.x-hip.x)**2-(foot.z-hip.z)**2))
      drop=max(drop,hip.y-foot.y-reach)
      feet.push(rot(pitch+Math.atan(grade)*gait,-s*.042*(1-ride)+(s>0?-.33:.053)*ride))
      ankles.push(foot)
    }
    bones.Root.position.copy(shift).setY(-drop)
    for(let j=0;j<2;j++){
      const s=sides[j],k=limb(s)
      solveLeg(s,ankles[j],feet[j],ride)
      // 肩先动，肘与腕依次跟进，转弯时空出的手作为平衡杆。
      const a=-s*swing
      const reachAt=(lag:number)=>flying?smooth(sec,.015+lag,1.04+lag)*smooth(left,.055-lag*.3,1.04-lag*.8):0
      const open=reachAt(0),elbow=reachAt(.078),wrist=reachAt(.141)
      const reach=clamp(open+cast,0,1),seal=s<0
      const handSeal=clamp((seal?wrist:0)+(seal?1:.65)*cast,0,1)
      const behind=seal?0:open
      const strideArm=a*mix(.245,.52,run)
      const rollArm=s*(.04*still+.015*gait*cos(stride+.47))+.115*turn*air
      q['Collar'+k].copy(q.Chest).multiply(rot(0,s*.08*open,rollArm*.52-s*.043*open))
      const balance=.065*turn+.051*sin(2.05*t-.62)+.052*climb
      const upper=rot(-.098+strideArm+.058*s*still+(seal?.41*reach:0)-(.878+balance)*behind,
        .04*s,s*(-.076+.031*a*a+.056*reach+.105*turn*turn*air))
      const foreReach=clamp((seal?elbow:0)+(seal?1:.65)*cast,0,1)
      const lower=rot(.073+strideArm+(.17+.57*run)*gait+(.033*sin(t*2.1-.21)+2.13+.083*turn)*foreReach-(seal?0:(.982+balance)*elbow),-.24*foreReach,
        s*(-.065-.237*foreReach+.087*behind+.061*turn*air))
      q['Upper'+k].copy(q.Chest).multiply(upper)
      q['Fore'+k].copy(q.Chest).multiply(lower)
      q['Hand'+k].copy(q['Fore'+k]).multiply(rot(.068+(.648+.048*turn)*handSeal+.041*gait*sin(stride-.51)+wrist*(.07*sin(2*t-.92)-.051*climb),s*(.116*wrist+.061*turn*air),-s*(.074+.029*behind+.06*wrist*cos(t*2.02-.71))))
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
    // 三条轮廓错开峰谷，马尾走高弧，内摆较沉，轻纱末端回翻。
    for(let i=1;i<=6;i++){
      const v=i/6
      const lag=t*3.66-v*4.13
      const sweep=[0,.135,.655,1.208,1.675,1.975,1.56][i]*speed
      const flow=-sweep-.028-.245*v*gait+v*(.081*sin(lag)+.19*speed*sin(lag*1.35)+.087*gait*cos(2*stride-4*v))-.19*land*v
      follow('Pony',i,q.Head,flow,-.211*v+(.341-.195*gait)*v*sin(lag*.67)-.21*wind*v+.33*turn*ride*v,25-13*v)
    }
    for(const s of sides){
      const k=limb(s)
      for(let i=1;i<=5;i++){
        const v=i/5
        const wave=t*3.59+.75*s-4.6*v
        const flutter=.068*sin(wave*.71)+.186*speed*sin(wave*1.35)+.087*gait*cos(2*stride+.67*s-v*3.5)
        const side=s*(.019+.095*speed+.049*gait)+v*(.42*turn*ride-.19*wind)
        const knee=max(0,s*swing)
        const thick=[0,.18,.528,1.07,1.49,1.41][i]*speed
        const thin=[0,.295,.60,1.155,1.54,1.71][i]*speed
        const walk=.18*gait+.44*land
        follow('Skirt'+k,i,q.Hips,-thick-walk+flutter*v-.34*max(-s*swing,0)*(1.15-.67*v),side+.083*v*sin(wave*.72),24-12*v)
        follow('Veil'+k,i,q.Hips,-thin-1.19*walk-.039+v*(.094*sin(wave-.48)+.218*speed*sin(wave*1.14-.33)+.118*gait*cos(2*stride+s-v*4)),side+s*(.051+.078*knee)+.135*v*sin(wave*.67),21-12*v)
        follow('Front'+k,i,q.Hips,.025+.53*knee+.071*gait+(s===-1?1.04-.56*v+.23*load:-.175-.413*v)*ride+.21*land+flutter*v*.74,side*.74+s*(.048+.119*ride),26-11*v)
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
