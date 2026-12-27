import * as T from 'three'
import {V,M,TAU,coord,rand,sin,cos,abs,smooth,min,max,scene,data,grove,materials,villageKit,meshByName,avenue,terraceHeight,trailLevel,ground,colliders,Scatter} from './world'
import {block,piece,copies,rocks,addScatter,stream,grid,pollen,reeds,signboard,tube,pine,glyph,aura} from './land'
import {Field,wind} from './garden'
const y=M.ground
export const village=new T.Group()
const town=village
const windows:T.Vector3[]=[]
const wheelX=15.63, wheelS=84.7
function landscape(){
  const path=materials.paving as T.MeshStandardMaterial
  const plaza=path.clone()
  plaza.onBeforeCompile=()=>{}
  const field=(materials.soil as T.MeshStandardMaterial).clone()
  field.vertexColors=false
  const last=data.points.at(-1)!
  const soilHeight=(x:number,s:number)=>{
    const hill=smooth(Math.hypot(x-9,(s-102)*.84),18,45)
    const ridge=hill*(6.5+2.25*cos(x*.51-s*.2)+sin(s*.52+x*.43))*smooth(s,72,106)
    const inset=min(smooth(s,65,68),1-smooth(s,91,94),1-smooth(abs(x-15.6),2.16,3.3))
    let base=trailLevel(s)+terraceHeight(x)-y-.119
    if(x<0)base+=smooth(-x,4,32)*smooth(abs(s-101),1.7,8)*2.3
    const high=base+ridge*smooth(abs(s-101),2,12)-inset*2.12-.66*(1-smooth(abs(x+11.27),1,2.25))*(1-smooth(abs(s-101),9,12))
    const fieldMask=1-smooth(Math.hypot((x+16)/13,(s-85)/14),.82,1.3)
    return high*(1-fieldMask)+1.26*fieldMask
  }
  grid(town,166,160,field,(u,v)=>{
    const x=u*101-42,s=64+v*91
    return [x,soilHeight(x,s),-s,x/3,s/3]
  })
  grid(town,6,80,path,(a,b)=>{
    const s=last[1]+b*(93-last[1]),x=avenue(s)+(a-.5)*5.14
    return [x,trailLevel(s),-s,1.54*a-.27,s/3.4]
  })
  grid(town,56,44,plaza,(a,b)=>{
    const x=-5.8+29.6*a,s=92.91+24*b
    return [x,y+.006,-s,x/3.8,s/3.8]
  })
  const millstream=stream(town,15.6,.76,79.84,5.89,26.2,false)
  // 西边石桥连接梯田和上村，步道在水渠上抬起。
  grid(town,95,4,plaza,(a,b)=>{
    const x=-27.2+a*21.61,s=101+(b-.5)*4.3
    return [x,terraceHeight(x)+.013,-s,x/3.8,s/3.8]
  })
  stream(town,-11.27,1.559,101,3.7,25,false)
  for(const sign of [-1,1]){
    for(let j=0;j<=5;j++)block(town,materials.granite,-14.4+j*1.2,2,101+sign*1.91,.27,.95,.27)
    block(town,materials.granite,-11.39,2.28,101+sign*1.91,6.34,.14,.16)
    block(town,materials.ashlar,-11.39,1.85,101+sign*1.91,6.34,.34,.16)
  }
  // 水轮边的栈道和挑檐木栏。
  for(let j=0;j<31;j++){
    const s=76.2+j*.515
    block(town,materials.timber,11.93,y-.11,s,3.21,.24,.49)
    if(j%3===0){
      block(town,materials.timber,13.29,y-.15,s,.166,1.8,.18)
      block(town,materials.timber,13.29,y+.674,s,.224,.14,.22)
    }
  }
  block(town,materials.timber,13.29,y+.469,83.94,.108,.096,15.68)
  block(town,materials.timber,13.29,y+.217,83.94,.104,.076,15.68)
  // 层层田埂、禾苗与石砌挡土墙。
  const stone=rocks()
  const furrow=new T.MeshStandardMaterial({color:0x355b35,map:field.map,roughness:.93,side:T.DoubleSide})
  const shoots=new Scatter(new T.ConeGeometry(.066,.37,4),new T.MeshLambertMaterial({color:0x6b9655}))
  for(const [cx,cs,dx,ds,h] of [[-16,85,13,14,1.46],[40,103,13,23,2.75],[2,131,19,9,3.1]]){
    for(let band=0;band<7;band++){
      const r=1-band*.102
      const level=h+band*.67
      function rim(u:number){
        const a=u*TAU
        const b=r*(1+.112*sin(3*a+cx)+.047*sin(6*a+cs))
        return [cx+cos(a)*dx*b,cs+sin(a)*ds*b]
      }
      grid(town,76,1,materials.ashlar,(u,v)=>{
        const [x,s]=rim(u)
        return [x,level-(1-v)*1.55,-s,u*36,v]
      })
      grid(town,76,1,furrow,(u,v)=>{
        const [x,s]=rim(u)
        return [x*v+cx*(1-v),level,-(s*v+cs*(1-v)),x*.27,s*.27]
      })
      for(let j=0;j<160;j++){
        const [x,s]=rim(j/160)
        for(const scale of [.943,.979])shoots.push(x*scale+cx*(1-scale),level+.118,-s*scale-cs*(1-scale),1.34,rand(.83,1.32),1.28,j)
      }
    }
  }
  const sprouts=addScatter(town,shoots);sprouts.userData.range=51;sprouts.layers.set(1)
  for(let j=0;j<350;j++){
    const x=rand(-35,50),s=rand(67,148)
    if(abs(x-9)<18&&s<123||abs(s-101)<5)continue
    const k=rand(.6,2.72)
    stone.push(x,1.2+rand(-.5,.63),-s,k,k*rand(.6,1.8),k,rand(0,TAU))
  }
  for(let j=0;j<62;j++){
    const x=rand(-54,62),s=rand(133,158)
    if(x>13&&x<43)continue
    stone.push(x,2,-s,rand(4,9),rand(7,18),rand(4,9),j*.47)
  }
  for(let i=0;i<128;i++){
    const s=rand(68,92)
    const x=(i%2===0?12.8:18.35)+rand(-.31,.37)
    const r=rand(.16,.74)
    stone.push(x,.73,-s,r,r*.77,r,i)
  }
  addScatter(town,stone)
  const plants:number[][]=[]
  for(let j=0;j<1070;j++){
    const s=rand(63,124),x=rand(-7,29)
    if(abs(x-avenue(s))<3.03||s>92&&s<117&&x>-6.4&&x<24.4||x>10.2&&x<19.3&&s<93)continue
    plants.push([x,trailLevel(s)-.087,s,rand(.51,1.04)])
  }
  for(let i=0;i<82;i++){
    const a=rand(0,TAU),d=rand(1.17,2.42)
    plants.push([9+cos(a)*d,y+.207,108+sin(a)*d,rand(.34,.73)])
  }
  reeds(town,plants)
  pine(town,[[0,1,70,1.45],[-5,1,78,1.7],[23,1,71,1.68],[30,1.6,86,1.41],[3,y,117,1.27],[17,y,119,1.43],[-9,3,110,1.18],[-26,5,98,1.74],[15,2,127,1.64],[34,4,100,1.72],[20,2,130,2.05]])
  const copses:number[][]=[]
  for(let i=0;i<56;i++){
    const x=i<26?rand(-37,-9):rand(27,46),s=rand(66,129)
    if(s>92&&s<111&&x<0||x>0&&s>84&&s<119||Math.hypot(x+16,s-85)<13.7)continue
    copses.push([x,soilHeight(x,s)-.27,s,rand(.77,1.62)])
  }
  for(let i=0;i<16;i++){
    const x=rand(-30,4),s=rand(66,70)
    if(x<-4)copses.push([x,soilHeight(x,s)-.15,s,rand(.82,1.51)])
  }
  pine(town,copses)
  return millstream
}

function valleyEdges(){
  // 沿原有山谷外沿补足山势，让俯视、起飞和回望时都能看到连贯的远景。
  const stone=rocks()
  const wild=(materials.stone as T.MeshStandardMaterial).clone()
  wild.color.set(0x516b8e)
  grid(town,166,172,wild,(a,b)=>{
    const x=a*430-204,s=b*411-110
    const radius=Math.hypot((x-6)/54,(s-75)/102)
    const ridge=smooth(radius,.71,1.16)
    const rough=10+8*cos(.137*x+.095*s)+4*sin(x*.34-s*.17)+2.84*cos(x*.71+s*.24)+1.65*sin(x*1.7-s)
    return [x,-10+ridge*(rough+10.2)-smooth(s,160,194)*13,-s,x*.053,s*.053]
  })
  for(let i=0;i<240;i++){
    const a=i*2.399
    const f=rand(1,1.65)
    const x=5+cos(a)*f*43,s=74+sin(a)*f*91
    const h=rand(6,29)*(s>155?.51:1)
    if(x>9&&s>142)continue
    stone.push(x,-6.4,-s,rand(5,11),h,rand(6,10),a,rand(-.1,.1),rand(-.18,.18))
  }
  addScatter(town,stone)
  const green=new Field()
  for(let i=0;i<18;i++){
    const a=rand(0,TAU),height=rand(.11,.44)
    green.leaf(new V(rand(-.16,.16),0,rand(-.16,.16)),new V(.14*sin(a),height,.14*cos(a)),rand(.007,.021),new T.Color(.05,.25,.083),true)
  }
  const g=green.geo()
  g.computeVertexNormals()
  const grass=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  const blades=new Scatter(g,grass)
  for(let i=0;i<5800;i++){
    const x=rand(-8,32),s=rand(65,123)
    if((s<93&&abs(x-avenue(s))<2.58)||(s>=93&&s<117&&x>=-6&&x<24)||(s<93&&x>10.38&&x<18.45))continue
    const k=rand(.42,1.32)
    blades.push(x,trailLevel(s)-.15,-s,k,k,k,rand(0,TAU))
  }
  const wildGrass=addScatter(town,blades);wildGrass.userData.range=31;wildGrass.layers.set(1)
}
function homes(){
  const inns=[[-4,y,110.9,.61,1.12],[20,y,115.7,-.59,.97],[5.45,3.12,125.2,.12,1.03],[-16,5.41,85,.19,.85],[41,6.86,104,-.88,.78]]
  const lodges=[[-4.9,y,95.01,1.08,.98],[23.1,y,97.3,-1.25,1.05],[-6.53,y,121.51,.36,.945],
    [24.67,y,107.6,-1.46,.83],[-25,5.1,107,.4,.85],[-23,5.18,94,2.48,.81],[-15,5.22,118,.17,1.03],
    [1.05,6.72,132,.16,.79],[31.33,4.8,124,-.62,.88],[17.5,4.29,133.6,-.41,.87],[28,3.02,75,-.63,1.12]]
  copies(town,villageKit,'Inn',inns)
  copies(town,villageKit,'Lodge',lodges)
  copies(town,villageKit,'Market',[[.82,y,96.62,1.22],[19.1,y,98.6,-1.18],[.93,y,106.7,.81],[17.5,y,110,-.94],[-19.8,4.7,104,.23]])
  copies(town,villageKit,'Kiosk',[[3.1,y,80,.5,.95],[14.1,y,119,.14,.81]])
  for(const [x,h,s,yaw,k] of [...inns,...lodges]){
    colliders.push({p:new V(x,h,-s),r:3.39*k,h:6.7*k})
    const p=new V(0,2.16,3.86).multiplyScalar(k).applyAxisAngle(new V(0,1,0),yaw).add(new V(x,h,-s))
    windows.push(p)
    aura(town,p.x,p.y,-p.z,7.83*k,0xff7d21,.39)
    for(const a of [-1,1]){
      const l=new V(a*2.12,2.28,3.59).multiplyScalar(k).applyAxisAngle(new V(0,1,0),yaw).add(new V(x,h,-s))
      aura(town,l.x,l.y,-l.z,2.7*k,0xff6315,.73)
    }
  }
  for(const [idx,name] of ['听溪客栈','青玉坊','望月楼'].entries()){
    const [x,h,s,a,k]=inns[idx]
    const p=new V(0,2.96,3.36).multiplyScalar(k).applyAxisAngle(new V(0,1,0),a).add(new V(x,h,-s))
    signboard(town,name,p,2*k,.52*k).rotation.y=a
  }
  // 村民分散围坐，正前方留出和守树人交谈的通道。
  const villagers:number[][][]=[[],[],[]]
  for(let i=0;i<17;i++){
    const a=.62+5.17*i/16,d=rand(4.62,5.95)
    villagers[i%2].push([9+d*sin(a),y,108-d*cos(a),a+Math.PI+rand(-.35,.35),rand(.88,1.075)])
  }
  villagers[0].push([2.2,y,97.1,-1.2],[18.3,y,100.5,1.5],[3.3,y,110,.4],[3.45,y,82,2])
  villagers[1].push([.9,y,97,2.55],[15.81,y,96,-.91],[1.98,y,103,-1.4],[12.11,y,96.6,1.47])
  for(let i=0;i<2;i++)copies(town,villageKit,'Villager'+i,villagers[i])
  const sage=piece(town,villageKit,'Villager2',7.72,y,104.94,.46,1.08)
  return sage
}

function oldTree(){
  const model=meshByName(grove,'Peach2_bark')
  const bark=(materials.bark as T.MeshStandardMaterial).clone()
  bark.color.set(0x96775e)
  const trunk=new T.Mesh(model.geometry,bark)
  trunk.castShadow=true;trunk.receiveShadow=true
  trunk.position.set(9,y+.19,-108);trunk.scale.set(1.78,1.79,1.78)
  town.add(trunk)
  const plinth=new T.Mesh(new T.CylinderGeometry(2.63,2.81,.27,32),materials.granite)
  plinth.position.set(9,y+.09,-108);town.add(plinth)
  const crown=new Field()
  for(const tip of data.trees[2]){
    const origin=coord(tip).multiplyScalar(1.78)
    for(let i=0;i<90;i++){
      const a=rand(0,TAU)
      const pos=origin.clone().add(new V(rand(-1.16,1.16),rand(-.76,.84),rand(-1.12,1.12)))
      const shade=rand(.45,1.72)
      crown.leaf(pos,new V(.34*cos(a),rand(-.22,.22),.34*sin(a)),rand(.073,.14),new T.Color(.061*shade,.51*shade,.24*shade))
    }
  }
  const geometry=crown.geo();geometry.computeVertexNormals()
  const leaf=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.42})
  wind(leaf,.077)
  const leaves=new T.Mesh(geometry,leaf);leaves.position.copy(trunk.position);town.add(leaves)
  const vein=new T.MeshBasicMaterial({color:0x91ffca,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const points=trunk.geometry.attributes.position
  // 树干流光跟随真实模型骨架，不穿出枝梢。
  for(let k=0;k<7;k++){
    const spine=[]
    for(let j=0;j<8;j++){
      const a=j*11+(j%2===0?0:2)
      const avg=new V()
      for(let n=0;n<9;n++)avg.add(new V().fromBufferAttribute(points,(a+n)%points.count))
      avg.multiplyScalar(1/9).multiplyScalar(1.78)
      const angle=k*TAU/7+j*.58
      avg.x+=cos(angle)*(.61-j*.033)
      avg.z+=sin(angle)*(.61-j*.033)
      spine.push(avg.add(trunk.position))
    }
    tube(town,vein,spine,.019)
  }
  for(let i=0;i<14;i++){
    const a=i*2.36
    const path=[]
    for(let k=0;k<13;k++){
      const r=k/12, theta=a+.25*sin(r*5)
      path.push(new V(9+(r*2.56)*cos(theta),y+.25+1.25*(1-r)**4,-108+(r*2.56)*sin(theta)))
    }
    tube(town,vein,path,.021)
  }
  const spirit=new T.PointLight(0x52ffbb,9,13)
  spirit.position.set(9,5.48,-105.5);town.add(spirit)
  const light=aura(town,9,5.4,106,12.27,0x58ffb6,.25)
  const dust=pollen(town,[[9,1.9,108,4.52,9.6]],580,0x8affc3,156)
  const seal=glyph(town,2.71,0x9dffcf)
  seal.position.set(9,y+.252,-108);seal.rotation.x=-Math.PI/2
  return (t:number,energy:number)=>{
    vein.opacity=.084+energy*.81
    bark.emissive.setRGB(.006+energy*.014,.009+energy*.116,.011+energy*.067)
    leaf.emissive.setRGB(.001,.024+energy*.138,.028+energy*.027)
    spirit.intensity=7+energy*(65+5*sin(t*3))
    light.material.opacity=.093+energy*.41
    seal.rotation.z=t*.196;seal.material.opacity=.19+energy*.71
    dust.scale.setScalar(1)
    dust.material.uniforms.size.value=78+energy*161
  }
}
function brazier(){
  const wood=new Scatter(new T.CylinderGeometry(.048,.072,1.24,7),materials.timber)
  const rim=new T.Mesh(new T.CylinderGeometry(.71,.44,.36,16),materials.copper)
  rim.position.set(14.9,y+.29,-98.1);town.add(rim)
  const flame=new T.Group()
  const fire=new T.MeshBasicMaterial({color:0xff8b23,transparent:true,opacity:.88,blending:T.AdditiveBlending})
  for(let j=0;j<14;j++){
    wood.push(14.9,y+.56,-98.1,1,1,1,j*1.68,1.3)
    const f=new T.Mesh(new T.SphereGeometry(1,6,6),fire)
    f.position.set(rand(-.24,.24),0,rand(-.24,.24))
    flame.add(f)
  }
  addScatter(town,wood)
  const light=new T.PointLight(0xff6b17,14,8)
  light.position.set(14.9,3.14,-98.1);town.add(light)
  flame.position.set(14.9,y+.67,-98.1);town.add(flame)
  const shine=aura(town,14.9,y+1,97.7,4.7,0xff741b,.92)
  return (t:number)=>{
    light.intensity=17+2*sin(4.8*t)+1.18*sin(14*t)
    shine.material.opacity=.76+.08*sin(8*t)
    flame.children.forEach((f,i)=>{
      const k=.36+.17*sin(9*t+2.81*i)
      f.position.y=k*.7;f.scale.set(.078,k,.072);f.rotation.z=.21*sin(t*6+i)
    })
  }
}
export function buildVillage(){
  scene.add(town)
  const millstream=landscape()
  const sage=homes(),tree=oldTree(),fire=brazier()
  valleyEdges()
  const wheel=piece(town,villageKit,'Waterwheel',wheelX,4.01,wheelS,0)
  piece(town,villageKit,'Stand',wheelX,4.01,wheelS)
  const mark=glyph(town,.55,0xffc46a)
  mark.position.set(wheelX,7.12,-wheelS+1)
  const dial=glyph(town,.59,0x7affee);dial.position.set(wheelX,7.13,-wheelS+1.04)
  const lantern=new T.PointLight(0xffbf75,6.4,4.89)
  lantern.position.set(8.64,3.77,-103.31)
  town.add(lantern)
  const lights=[0,1,2].map(()=>{const p=new T.PointLight(0xff9442,13,8);town.add(p);return p})
  pollen(town,[[6,1.58,83,9,4],[9,1.8,103,16,5.5],[0,2.6,86,23,7]],440,0xe8fe7c,174)
  const routeCurve=new T.CatmullRomCurve3([[14.9,1.72,-84],[12.41,1.65,-90.36],[11.6,1.65,-93],[11.98,1.65,-99],[10.76,1.65,-104],[9.45,1.68,-105.72]].map(p=>new V(...p)))
  const channel=new T.MeshStandardMaterial({color:0x13556a,roughness:.16,metalness:.21})
  const sides=[[],[]] as T.Vector3[][]
  grid(town,2,84,channel,(a,b)=>{
    const p=routeCurve.getPointAt(b),d=routeCurve.getTangentAt(b)
    p.addScaledVector(new V(-d.z,0,d.x),(a-.5)*.48)
    if(a!==.5&&Math.round(b*84)%4===0)sides[a].push(p)
    return [p.x,p.y,p.z,a,b*19]
  })
  for(const points of sides)tube(town,materials.granite,points,.058,5)
  const rising=new T.BufferGeometry()
  const path=new T.CatmullRomCurve3([[9,2,-108],[10,5.2,-108],[16,9.9,-109],[19,15.5,-119],[28,22.1,-132.7]].map(p=>new V(...p)))
  const stars=new T.BufferAttribute(new Float32Array(270*3),3)
  rising.setAttribute('position',stars)
  const swarm=new T.Points(rising,new T.PointsMaterial({color:0x98ffca,blending:T.AdditiveBlending,transparent:true,depthWrite:false,size:.118}))
  swarm.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 d=gl_PointCoord-.5;
      float r=dot(d,d);
      diffuseColor.a*=.54*exp(-18.*r)+.88*exp(-93.*r);
      #include <opaque_fragment>
    `)
  }
  swarm.frustumCulled=false;town.add(swarm)
  const colors=new T.MeshBasicMaterial({color:0x68faff,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const sparks=new T.InstancedMesh(new T.IcosahedronGeometry(.067,1),colors,75)
  sparks.frustumCulled=false
  town.add(sparks)
  const bead=new T.Object3D()
  let spin=3*Math.PI/4,swirl=0
  return (camera:T.Camera,t:number,dt:number,step:number,notch:number,age:number,flight:number)=>{
    if(!town.visible)return
    const ordered=[...windows].sort((a,b)=>a.distanceToSquared(camera.position)-b.distanceToSquared(camera.position))
    lights.forEach((l,i)=>{l.position.copy(ordered[i]);l.intensity=16+2*sin(i+t*3)})
    sage.rotation.y=.46+.072*sin(1.1*t)
    const target=-notch*Math.PI/4
    const prevSpin=spin
    if(step>=2)spin=spin-dt*.66
    else spin+=Math.atan2(sin(target-spin),cos(target-spin))*(1-Math.exp(-dt*8))
    swirl+=spin-prevSpin
    millstream.material.uniforms.flow.value=swirl
    if(Math.abs(spin)>TAU*2)spin%=TAU
    wheel.rotation.z=spin
    mark.material.opacity=notch%8===0?1:.78+.2*sin(t*3)
    channel.emissive.setRGB(.003,step>=2?.153:.026,step>=2?.198:.046)
    swarm.visible=step===4&&(flight<0||flight<.55)
    if(swarm.visible){
      const distance=flight<0?smooth(age,.02,2.7)*.47:.47+flight*2.15
      for(let i=0;i<stars.count;i++){
        const f=min(1,max(0,distance*(.09+.91*i/stars.count)))
        const p=path.getPointAt(f)
        const a=i*2.4+t*2
        const radius=(.4+.61*sin(i*2+t))*(1.31-.11*f)
        stars.setXYZ(i,p.x+sin(a)*radius,p.y+.55*cos(i+t),p.z+cos(a)*radius)
      }
      stars.needsUpdate=true
      swarm.material.opacity=smooth(age,0,.65)*(1-smooth(flight,.35,.55))
    }
    mark.visible=dial.visible=step<2
    dial.position.set(wheelX-3.12*sin(spin),4.01+3.12*cos(spin),-wheelS+1.04)
    dial.rotation.z=t*.52
    const energy=step>=4?.55+.45*smooth(age,0,2):step>=2?.43:0
    tree(t,energy);fire(t)
    sparks.visible=step>=2
    if(sparks.visible){
      for(let i=0;i<sparks.count;i++){
        const f=(i/sparks.count+t*.22)%1
        bead.position.copy(routeCurve.getPointAt(f))
        bead.position.x+=.087*sin(i*4+t*5)
        bead.position.y+=.077+abs(sin(i+t))*.152
        bead.scale.setScalar((.53+.32*sin(i*.72+t*5))*(step===2?smooth(age,f*2.18,f*2.18+.25):1))
        bead.updateMatrix();sparks.setMatrixAt(i,bead.matrix)
      }
      sparks.instanceMatrix.needsUpdate=true
    }
  }
}
