import * as T from 'three'
import {V,scene,rand,TAU,materials,textures,grove,data,meshByName,Scatter,sin,cos,abs,ground,road,uniformTime,colliders,coord,route,smooth,min,max} from './world'

export class Field {
  p:number[]=[]
  c:number[]=[]
  i:number[]=[]
  uv:number[]=[]
  vertex(v:T.Vector3,col:T.Color,u=0,t=0) {
    this.p.push(v.x,v.y,v.z)
    this.c.push(col.r,col.g,col.b)
    this.uv.push(u,t)
  }
  leaf(root:T.Vector3, d:T.Vector3, w:number, col:T.Color, grass=false) {
    const i=this.p.length/3
    const side=new V(d.z,rand(-.25,.25)*d.length(),-d.x).normalize().multiplyScalar(w)
    const mid=root.clone().addScaledVector(d,.43)
    mid.y+=d.length()*(grass?.115:.19)
    if(!grass){
      const vein=mid.clone().add(new V(0,.012,0))
      const a=root.clone().lerp(mid,.77),b=mid.clone().lerp(root.clone().add(d),.52)
      this.vertex(root,col.clone().multiplyScalar(.35))
      this.vertex(a.clone().sub(side),col)
      this.vertex(a.add(side),col.clone().multiplyScalar(.58))
      this.vertex(vein,col.clone().multiplyScalar(1.48))
      this.vertex(b.clone().addScaledVector(side,-.57),col.clone().multiplyScalar(1.16))
      this.vertex(b.addScaledVector(side,.57),col.clone().multiplyScalar(.84))
      this.vertex(root.clone().add(d),col.clone().multiplyScalar(1.32))
      this.i.push(i,i+1,i+3,i,i+3,i+2,i+1,i+4,i+3,i+3,i+5,i+2,i+4,i+6,i+3,i+3,i+6,i+5)
      return
    }
    this.vertex(root,col.clone().multiplyScalar(.28))
    this.vertex(mid.clone().sub(side),col)
    this.vertex(mid.add(side),col.clone().multiplyScalar(.65))
    this.vertex(root.clone().add(d),col.clone().multiplyScalar(1.4))
    this.i.push(i,i+1,i+2,i+1,i+3,i+2)
  }
  geo(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.i)
    return g
  }
}
export function wind(mat:T.Material,strength:number) {
  mat.onBeforeCompile=shader=>{
    shader.uniforms.windTime=uniformTime
    shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec4 pos = vec4(position, 1.);
      #ifdef USE_INSTANCING
        pos = instanceMatrix * pos;
      #endif
      transformed.x += ${strength.toFixed(4)} * (sin(pos.x*0.93+pos.z*1.46+windTime*1.6) + 0.33*sin(pos.z*4.5+windTime*2.3+pos.y*1.56));
    `)
  }
  mat.customProgramCacheKey=()=>String(strength)
}
function turf(){
  const g=new T.PlaneGeometry(88,97,250,275)
  g.rotateX(-Math.PI/2);g.translate(0,0,-16.5)
  const points=g.attributes.position
  const uv=g.attributes.uv
  const shade=[]
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),s=-points.getZ(i)
    const path=road(x,s)
    points.setY(i,ground(x,s,path))
    uv.setXY(i,x*.5,s*.5)
    const q=.45+smooth(path.dist,-.12,.5)*.5
    shade.push(q*.85,q,.94*q)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(shade,3))
  g.computeVertexNormals()
  const soil=materials.soil as T.MeshStandardMaterial
  soil.vertexColors=true
  const mesh=new T.Mesh(g,soil)
  mesh.receiveShadow=true
  scene.add(mesh)
  const grassMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  wind(grassMat,.012)
  const clump=new Field()
  for(let k=0;k<18;k++){
    const a=rand()*TAU, b=rand(.04,.27)
    const scale=rand(.34,1)
    const c=new T.Color().setRGB(.082*scale,.28*scale,.106*scale)
    clump.leaf(new V(rand(-.2,.2),-.05,rand(-.2,.2)),new V(cos(a)*b,rand(.07,.36)-b*.18,sin(a)*b),rand(.009,.034),c,true)
  }
  const patch=clump.geo()
  patch.computeVertexNormals()
  const sharp=new Field()
  for(let i=0;i<8;i++){
    const a=rand()*TAU,b=rand(.09,.23)
    sharp.leaf(new V(), new V(b*cos(a),rand(.12,.31),b*sin(a)),.043,new T.Color().setRGB(.076,.23,.134),true)
  }
  const broad=sharp.geo()
  broad.computeVertexNormals()
  const pebble=meshByName(grove,'Boulder').geometry
  const deco=meshByName(grove,'ScholarRock').geometry
  const col=new Scatter(deco,materials.stone)
  for(const side of [-1,1]){
    col.push(side*6.55,-.24,-9.68,1.05,1.04,1,side===1?.05:Math.PI,.05,.084*side)
    col.push(side*13,0,0,1.2,2,1.6,.55*side,.12,.25)
  }
  col.add(true)
  const rock=new Scatter(pebble,materials.stone)
  const shoulder=new Scatter(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({color:0x37464c,roughness:.94,flatShading:true}))
  const fieldFlowers=new Field()
  for(let z=-15;z<57;z+=12){
    for(const side of [-1,1]){
      const flock=new Scatter(patch,grassMat), shrub=new Scatter(broad,grassMat)
      for(let j=0;j<890;j++){
        const s=z+rand(0,12),x=rand(0,19)*side
        const p=road(x,s)
        if(p.dist<.003)continue
        const h=ground(x,s,p)
        if(h<-.87)continue
        const k=rand(.55,1.39)*(.84+.48*smooth(p.dist,0,.9))*(.92+.28*sin(x*4+s*1.32))
        if(j%7===0)shrub.push(x,h,-s,k*1.37,k*1.42,k*1.35,rand(0,6))
        else flock.push(x,h,-s,k,k,k,rand(0,6))
        if(rand()<.067){
          const light=rand()>.5?0xffeeee:0xb9acff
          for(let f=0;f<6;f++){
            const base=new V(x+rand(-.16,.16),h+rand(.1,.31)*k,-s+rand(-.1,.1))
            const n=fieldFlowers.p.length/3
            const r=rand(.014,.027)
            for(let l=0;l<5;l++)fieldFlowers.vertex(base.clone().add(new V(r*cos(l*1.257),r*sin(l*1.257),r*cos(l*1.257+1.5))),new T.Color(light))
            fieldFlowers.i.push(n,n+1,n+2,n,n+2,n+3,n,n+3,n+4)
          }
        }
      }
      for(const o of [flock.add(),shrub.add()]){o.layers.set(1);o.userData.range=32}
    }
  }
  const wild=new T.Mesh(fieldFlowers.geo(),new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,color:0x96a0d2}))
  scene.add(wild)
  for(let k=0;k<1740;k++){
    let s=rand(-10,65),x=rand(-24,24)
    if(k<310){
      s=rand(14,30)
      x=rand(-14,14)
    }
    const p=road(x,s)
    const groundY=ground(x,s,p)
    const r=min(p.dist-.05,rand(.15,.96)*(abs(x)>14?2.8:1))
    if(r<.1||groundY < -1.94||s>61&&abs(x-4)<4)continue
    if(k<415||abs(x)>15&&k<670){
      rock.push(x,groundY-.24*r,-s,r,r*rand(.59,1.32),r*.8,rand(0,6.28),rand(-.21,.21),rand(-.35,.35))
    }else{
      const b=r*.185
      shoulder.push(x,groundY,-s,b,b*.63,b*1.4,rand(0,6.28))
    }
  }
  for(let i=0;i<44;i++){
    const a=i*TAU/44,x=sin(a)*37,z=cos(a)*59-24
    if(z>-61||abs(x)>28)rock.push(x,-3,z,rand(5.5,10),rand(6,12),rand(6,12),a,.15*sin(a*3),.2*cos(a*7))
  }
  rock.add(true);shoulder.add().layers.set(1)
}

// 同株花枝的主轴按末梢朝向旋转，交叉角用来保留树冠体积。
function orchard(){
  const flowers=new T.MeshBasicMaterial({map:textures.bloom,side:T.DoubleSide,vertexColors:true,alphaTest:.28})
  flowers.alphaToCoverage=true
  wind(flowers,.03)
  const sites=[[-12.65,23.5,1.10,.18,1],[13.42,23.6,1.09,-.23,0],[-7.78,14.2,.58,-1.4,0],[8.68,14.8,.53,1.7,1],
    [-14,34,1.2,2.5,2],[-2.4,31,.75,1.7,0],[6.3,30.6,.78,2.7,1],[-8.4,42,1.36,1.4,1],[.2,34,1.02,-3,1],
    [-3,48,1.15,-.7,2],[7.9,47,1.39,2.4,2],[-2.55,56,1.32,2.35,2],[-6.8,-5,1.1,.4,0],[7,-6,1.31,2,1]]
  for(let i=0;i<65;i++){
    const x=rand(-27,27),s=rand(25,67)
    if((s>55&&abs(x)<8)||road(x,s).dist<2.38||sites.some(q=>(x-q[0])**2+(s-q[1])**2<21)) continue
    sites.push([x,s,rand(.59,1.03),rand(0,TAU),i%3])
  }
  data.trees.forEach((tips,i)=>{
    const trunk=meshByName(grove,'Peach'+i+'_bark')
    const crown=new Field()
    for(const tip of tips) {
      const end=coord(tip)
      for(let j=0;j<3;j++){
        const up=coord(tip.slice(3)).add(new V(rand(-.51,.51),rand(-.2,.51),rand(-.48,.48))).normalize()
        const side=new V().crossVectors(up,new V(rand(-1,1),rand(-.75,.75),rand(-1,1))).normalize()
        const root=end.clone().addScaledVector(up,rand(-.43,.035))
        const size=tip[6]*rand(.87,1.56)
        const factor=smooth(end.y,1.5,6.1)*.57+.25
        const col=new T.Color().setRGB(rand(.39,.87),rand(.58,.97),rand(1.48,2.4)).multiplyScalar(factor*rand(.47,1.12))
        const n=crown.p.length/3
        for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
          const p=root.clone().addScaledVector(side,(u-.5)*size).addScaledVector(up,v*size)
          crown.vertex(p,col.clone().multiplyScalar(v?1.17:.43),u,v)
        }
        crown.i.push(n,n+1,n+2,n,n+2,n+3)
      }
    }
    const trunks=new Scatter(trunk.geometry,materials.bark)
    const crowns=new Scatter(crown.geo(),flowers)
    for(const [x,s,k,r,kind] of sites){
      if(kind!==i)continue
      const h=ground(x,s)
      if(h<-.66)continue
      const height=k*(s>28&&s<42?.88:1)
      trunks.push(x,h,-s,k,height,k,r)
      crowns.push(x,h,-s,k,height,k,r)
      colliders.push({p:new V(x,h,-s),r:.42*k,h:4*k})
    }
    trunks.add(true)
    crowns.add(false,false)
  })
}

// 每一节竹筒用凸起的节环收口，细枝与竹叶共享同一个局部坐标。
function bamboo(){
  const stems=new Field(), blades=new Field()
  const green=new T.Color()
  for(let n=0;n<10;n++){
    const a=TAU*n/10, rad=rand(.17,.95), h=rand(6.2,11.8),w=rand(.035,.083)
    const x=cos(a)*rad,z=sin(a)*rad
    const bx=x*.15+rand(-.09,.09), bz=z*.15+rand(-.09,.09)
    const origin=(y:number)=>new V(x+bx*y+.26*sin(.49*y+a),y,z+bz*y)
    const step=rand(.46,.74)
    const color=new T.Color().setRGB(rand(.036,.069),rand(.11,.28),rand(.06,.121))
    let previous=-1
    for(let y=-.32;y<h;y+=step){
      const radius=w*(1-.66*(y/h)**2)
      for(const [off,thick,light] of [[0,1,.52],[.025,1.134,1.42],[.047,.99,1],[step-.011,1,.95]]){
        const start=stems.p.length/3
        const cen=origin(y+off)
        for(let j=0;j<7;j++){
          const t=TAU*j/7
          const q=cen.clone().add(new V(cos(t)*thick*radius,0,sin(t)*thick*radius))
          stems.vertex(q,color.clone().multiplyScalar(light))
          if(previous>=0){
            const k=(j+1)%7
            stems.i.push(start+j,previous+k,previous+j,start+j,start+k,previous+k)
          }
        }
        previous=start
      }
      if(y<1.7||rand()<(y>4?.24:.68))continue
      const angle=rand()*TAU
      const direction=new V(cos(angle),rand(.15,.68),sin(angle))
      const root=origin(y)
      const end=root.clone().addScaledVector(direction,rand(.48,1.52))
      const side=new V(-direction.z,.2,direction.x)
      const v=blades.p.length/3
      blades.vertex(root.clone().addScaledVector(side,.021),color)
      blades.vertex(end,color)
      blades.vertex(root.clone().addScaledVector(side,-.021),color)
      blades.i.push(v,v+1,v+2)
      for(let j=0;j<13;j++){
        const pt=root.clone().lerp(end,rand(.24,1))
        const leaf=direction.clone().multiplyScalar(rand(.17,.53)).addScaledVector(side,rand(-.42,.42))
        leaf.y=rand(-.55,.092)
        green.setRGB(.085,.285,.152).multiplyScalar(rand(.27,1.48))
        blades.leaf(pt,leaf,rand(.016,.047),green)
      }
    }
  }
  const culmMat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.51,metalness:.05,color:0xacced0})
  const leafMat=culmMat.clone()
  leafMat.roughness=.59;leafMat.color.set(0xcde8fd)
  wind(leafMat,.048)
  const culm=stems.geo(), blade=blades.geo()
  culm.computeVertexNormals();blade.computeVertexNormals()
  for(const sign of [-1,1]){
    const clumps=[[5.68,5.6],[6.93,7.94],[8.24,9.73],[9.5,11.5],[8.34,4.1],[6.2,1.6],[5.7,-1.3],[5.1,-4.5],[7,-6],[9.3,-8.4],[9.5,1.3],[12,12.5],[11,7],[13.4,14.6],[9.8,8.4],[14.4,19],[16.6,21],[18.1,22.6],[15.2,33],[19,37],[18.38,45],[16,53],[10,54],[8,56],[9.4,59],[11.6,62],[6.5,-11],[1.5,-12]]
    for(let i=0;i<clumps.length;i+=5){
      const shoots=new Scatter(culm,culmMat),leaves=new Scatter(blade,leafMat)
      for(const [r,s] of clumps.slice(i,i+5)){
      const x=r*sign
      const y=ground(x,s)
      const k=rand(.78,1.21) * (s>48?.71:1),a=rand(0,TAU),t=sign*rand(-.11,.23)
      shoots.push(x,y-.22,-s,k,k,k,a,0,t)
      leaves.push(x,y-.22,-s,k,k,k,a,0,t)
      }
      shoots.add(true)
      const foliage=leaves.add();foliage.layers.set(1);foliage.userData.range=42
    }
  }
}
export const entrance=new T.Group()
export function garden(){
  const existed=scene.children.slice()
  turf();orchard();bamboo()
  const fallen=new Scatter(new T.CircleGeometry(.025,5),new T.MeshLambertMaterial({color:0xffabc5,side:T.DoubleSide}))
  for(let i=0;i<1220;i++){
    const u=rand(13,81),w=route(u).width-.19
    const {p}=route(u,rand(-w,w))
    const k=rand(.31,.85)
    fallen.push(p.x,p.y+.006,p.z,k,k*1.43,k,rand(0,TAU),-Math.PI/2+rand(-.28,.28))
  }
  fallen.add().layers.set(1)
  for(const o of [...scene.children])if(!existed.includes(o))entrance.add(o)
  scene.add(entrance)
}
