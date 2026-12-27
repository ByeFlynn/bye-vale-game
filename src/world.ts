import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export type Layout = {points:number[][], trees:number[][][], lamps:number[][], peak:number, length:number}
export const V = T.Vector3, TAU = 2*Math.PI
export const uniformTime = { value: 0 }
export const textures: Record<string,T.Texture> = {}
export const {sin,cos,abs,min,max,sqrt} = Math
export const clamp = T.MathUtils.clamp
export const smooth = T.MathUtils.smoothstep
export const mix = T.MathUtils.lerp
let seed = 781
export function rand(a=0,b=1) {
  seed = (Math.imul(seed,1664525)+1013904223)>>>0
  return a+(b-a)*(seed/4294967296)
}
export const coord = (arr:number[])=>new V(arr[0],arr[2],-arr[1])
export const scene = new T.Scene()
export let data:Layout, grove:T.Group, player:T.Group, villageKit:T.Group, summitKit:T.Group
export const waterLevel = -.89
export const lampPositions:T.Vector3[] = []
export const colliders:{p:T.Vector3, r:number, h:number}[]=[]
// 里程沿水车、广场、登门石阶连续编号，飞行段使用单独的三维航线。
export const M={seal:73.5,wheel:105,tree:127.5,landing:180,altar:199.2,finish:206,ground:1.62,top:40}
export function avenue(s:number) {
  const last=data.points.at(-1)!
  const k=clamp((s-last[1])/(78-last[1]),0,1)
  return last[0]+(9-last[0])*(k+k*k-k*k*k)
}
export function trailLevel(s:number){
  const a=data.points.at(-1)!
  return mix(a[2],M.ground,clamp((s-a[1])/10,0,1))
}
export function terraceHeight(x:number) {return M.ground+3.4*smooth(-x,14,24)}
export function route(u:number, lateral=0) {
  if(u>=M.landing-6){
    const s=u-32
    const stair=clamp((s-153.08)/5.34,0,1)
    const y=M.top-2.22+2.22*stair
    return {p:new V(34+lateral,y,-s),heading:0,width:s<159?3.35:3.04}
  }
  if(u>data.length){
    const s=data.points.at(-1)![1]+u-data.length
    const x=avenue(s)
    const heading=Math.atan2(avenue(s+.05)-avenue(s-.05),.1)
    const width=2.57+smooth(s,88,96)*4.64
    return {p:new V(x+lateral,trailLevel(s)+terraceHeight(x+lateral)-M.ground,-s),heading,width}
  }
  const f = clamp(u/data.length,0,.999999)* (data.points.length-1)
  const j = Math.floor(f), a=data.points[j], b=data.points[j+1]
  const heading = Math.atan2(b[0]-a[0],b[1]-a[1])
  const p = coord(a).lerp(coord(b), f-j)
  p.x += cos(heading)*lateral
  p.z += sin(heading)*lateral
  return {p, heading, width:mix(a[3],b[3],f-j)}
}
export function road(x:number,s:number) {
  let d=1e9,j=0
  for(let i=0;i<data.points.length;i+=5) {
    const a=data.points[i]
    const q=(a[0]-x)**2+(a[1]-s)**2
    if(q<d){d=q;j=i}
  }
  const a=data.points[j]
  return {dist:sqrt(d)-a[3],height:a[2],u:j*data.length/(data.points.length-1)}
}
export function ground(x:number,s:number, near=road(x,s)){
  if(s>=80)return terraceHeight(x)-.084
  if(s>58 && abs(x-avenue(s))<3.4 && s>=61.92)return trailLevel(s)-.073
  const t = smooth(near.dist,-.07,3.3)
  const height = near.height-.026
  const inlet = min(s-15.8-1.22*sin(x*.52),28.65+.98*sin(x*.34)-s,11.8-abs(x)+1.6*sin(s*.5))
  const inBridge = smooth(near.u,27,30)*(1-smooth(near.u,49.5,52.1))
  const ridge = max(0,abs(x)-12)*.252 + max(0,s-55)*.145 + max(0,-s-8)*.36
  const h = .08 + .26*sin(.6*x+.16*s)+.19*cos(.8*s-.25*x)+.12*sin(x*1.9+s*.9)+.076*cos(s*1.95-x*2.8)+.052*sin(s*3.6+x*3.7)
  const base = height + t*(h+ridge*(1.08+.35*sin(x*.37+s*.23)))
  const water = smooth(inlet,-1.1,1.45) * max(smooth(near.dist,-.06,1.25),inBridge)
  return mix(mix(base,-2.85,water),trailLevel(s)-.08,smooth(s,60,72))
}

export function meshByName(node:T.Object3D,name:string) {
  const m = node.getObjectByName(name)
  if (!(m instanceof T.Mesh)) throw new Error('找不到模型 '+name)
  return m
}

export class Scatter {
  matrices: T.Matrix4[]=[]
  colors: T.Color[]=[]
  constructor(public geom:T.BufferGeometry,public mat:T.Material){}
  push(x:number,y:number,z:number,sx:number,sy=sx,sz=sx,angle=0,r=0,t=0,col?:T.Color) {
    this.matrices.push(new T.Matrix4().compose(new V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(r,angle,t,'YXZ')),new V(sx,sy,sz)))
    if(col)this.colors.push(col)
  }
  add(shadow=false,receive=true) {
    const inst=new T.InstancedMesh(this.geom,this.mat,this.matrices.length)
    this.matrices.forEach((a,i)=>inst.setMatrixAt(i,a))
    this.colors.forEach((c,i)=>inst.setColorAt(i,c))
    inst.castShadow=shadow;inst.receiveShadow=receive
    scene.add(inst)
    return inst
  }
}

export const materials:Record<string,T.Material>={}
function surfaces(){
  const standard=(tag:string,color:number,map?:string,n=.6,roughness=.8,metalness=0)=>{
    const mat=new T.MeshStandardMaterial({color,map:map?textures[map]:null,normalMap:map?textures[map+'N']||null:null,
      normalScale:new T.Vector2(n,n),roughness,metalness,side:T.DoubleSide})
    materials[tag]=mat
    return mat
  }
  const path=standard('paving',0xd4edff,'road',1.09,.69)
  path.roughnessMap=textures.roadA
  path.aoMap=textures.roadA
  path.aoMapIntensity=1.46
  path.onBeforeCompile=(shader)=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
    '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor*1.04,0.27,0.79);')
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eye=normalize(vViewPosition);
      vec3 lightDirection=normalize(mat3(viewMatrix)*vec3(.30,.57,-.94));
      vec3 halfDirection=normalize(eye+lightDirection);
      float glint=pow(max(0.,dot(normal,halfDirection)),34.);
      vec3 rockSample=texture2D(roughnessMap,vRoughnessMapUv).rgb;
      float moisture=1.-smoothstep(.49,.91,rockSample.g);
      float fringe=smoothstep(.48,.78,abs(vMapUv.x-.5));
      float lightLeak=.5+.5*sin(vMapUv.x*11.+.75*sin(vMapUv.y*2.1));
      outgoingLight*=mix(vec3(1.),vec3(.46,.61,.54),fringe)*(.91+.13*lightLeak);
      outgoingLight+=vec3(.105,.236,.39)*glint*(.21+moisture)*rockSample.r*(1.-fringe*.83);
      #include <opaque_fragment>`)
  }
  standard('granite',0x9abada,'rock',.32,.52)
  standard('ashlar',0x748fb0,'rock',.48,.72)
  standard('stone',0x759cba,'rock',1,.78)
  standard('roof',0x506383,'rock',.3,.56)
  standard('shadow',0x3d576b,'rock')
  standard('timber',0xa9a9b2,'wood',.6,.64)
  standard('bark',0x89829a,'bark',1.22,.79)
  standard('gold',0xbb8852,undefined,.5,.34,.55)
  materials.paper = new T.MeshBasicMaterial({color:new T.Color(3,1.7,.61),toneMapped:false})
  standard('soil',0x5b764e,'earth',1.1,.92)
  standard('tile',0x334668,'rock',.32,.47)
  standard('lacquer',0xb3583a,'wood',.18,.5)
  standard('wall',0xc4af91,'rock',.14,.81)
  standard('moonstone',0x98ccfd,'rock',.145,.35).emissive.setRGB(.053,.09,.136)
  standard('celadon',0x488caf,'rock',.16,.33)
  standard('copper',0xb58856,undefined,.3,.41,.33)
  standard('filigree',0xf3c384,undefined,.28,.37,.38).emissive.setRGB(.114,.059,.012)
  for(const [key,clr] of Object.entries({window:0xffb968,lamp:0xff6129,aqua:0x87ffeb})){
    materials[key]=new T.MeshBasicMaterial({color:clr,side:T.DoubleSide})
  }
}
declare global {
  interface Window {taoyuanFiles?:Record<string,string>}
}
const assetURL=(p:string)=>window.taoyuanFiles?.[p]||p
export async function loadScene(progress:(p:number)=>void) {
  const lt=new T.TextureLoader()
  const gltf=new GLTFLoader()
  const keys=['range','bloom','road','roadA','roadN','earth','earthN','rock','rockN','wood','bark','barkN']
  let done=0
  const inc=()=>progress(++done/(keys.length+6))
  const asset=async(k:string)=>{
    const t=await lt.loadAsync(assetURL('/textures/'+k+(['range','bloom'].includes(k)?'.png':'.jpg')))
    t.colorSpace=k.endsWith('N')||k.endsWith('A')?T.NoColorSpace:T.SRGBColorSpace
    t.anisotropy=k==='bloom'?2:k.startsWith('road')?8:4
    if(k!=='bloom'&&k!=='range') {
      t.wrapS=t.wrapT=T.RepeatWrapping
      if(k==='rock'||k==='rockN')t.repeat.set(2.3,2.3)
    }
    textures[k]=t;inc()
  }
  const model=async(k:string)=>{const o=(await gltf.loadAsync(assetURL('/models/'+k+'.glb'))).scene;inc();return o}
  const [crossing,trees,layout,hero,town,peak]=await Promise.all([
    model('crossing'),model('grove'),
    fetch(assetURL('/models/valley.json')).then(r=>r.json()).then(r=>{inc();return r as Layout}),
    model('zhaoxi'),model('village'),model('summit'),Promise.all(keys.map(asset))
  ])
  data=layout;grove=trees;player=hero
  surfaces()
  villageKit=town;summitKit=peak
  for(const lib of [town,peak])lib.traverse(m=>{
    if(m instanceof T.Mesh) {
      m.material=materials[m.material.name]||m.material
      m.material.side=T.DoubleSide
      m.receiveShadow=true
      m.castShadow=!m.material.isMeshBasicMaterial
    }
  })
  crossing.traverse(m=>{
    if(m instanceof T.Mesh){
      m.material=materials[m.material.name]||m.material
      m.castShadow=m.material!==materials.paper && m.material!==materials.paving
      m.receiveShadow=true
    }
  })
  scene.add(crossing)
  data.lamps.forEach(a=>{lampPositions.push(coord(a).add(new V(0,1.13,0)))})
  player.traverse(m=>{
    if(!(m instanceof T.Mesh))return
    m.castShadow=false;m.frustumCulled=false
    const mat=m.material as T.MeshStandardMaterial
    if(mat.name==='ZX_Chiffon'){
      mat.transparent=true;mat.opacity=.49;mat.depthWrite=false
      m.renderOrder=3
    }
    if(mat.userData.lit)return
    mat.userData.lit=true
    mat.side=T.DoubleSide
    const kind=mat.name.replace('ZX_','')
    const skin=/Skin|Eye|Pupil/.test(kind),hair=kind==='Hair'
    const shine=/Jade|Celadon|Gold|Thread|Petal|Peach/.test(kind)
    const silk=/Silk|Chiffon|Cloud|Blue|Aqua|Velvet/.test(kind)
    const rim=hair?.092:skin?.041:silk?.106:.074
    const fill=kind==='FaceSkin'?.393:skin?.345:shine?.42:silk?.146:.084
    mat.customProgramCacheKey=()=>[rim,fill,kind==='FaceSkin',kind==='Chiffon'].join('-')
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 woven;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n woven=position;')
      shader.fragmentShader='varying vec3 woven;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.73);
        outgoingLight=outgoingLight*.85+diffuseColor.rgb*vec3(1.,.908,.854)*${fill.toFixed(3)};
        outgoingLight+=edge*vec3(.5,.83,1.)*${rim.toFixed(3)};
        ${silk?`
          float u=atan(woven.x,woven.z+.004);
          float seams=.012*sin(16.*u+4.*woven.y+.48*sin(9.*u));
          float wrap=.93+.07*smoothstep(1.105,1.32,woven.y)-.19*exp(-pow(abs(woven.y-1.106)*15.,2.));
          float sheen=pow(max(0.,dot(normal,normalize(vec3(-.53,.52,.65)))),4.);
          outgoingLight*=wrap+seams;
          outgoingLight+=diffuseColor.rgb*sheen*.093;
        `:''}
        ${kind==='FaceSkin'?`
          float softKey=smoothstep(-.38,.92,dot(normal,normalize(vec3(.41,.62,.66))));
          outgoingLight+=diffuseColor.rgb*(softKey*vec3(.292,.241,.22)-.038);
          float lip=1.-smoothstep(.004,.009,length((woven.xy-vec2(0.,1.659))*vec2(.42,1.)));
          outgoingLight+=vec3(.082,.048,.038)*lip*pow(max(0.,dot(normal,normalize(vec3(.14,.4,.9)))),9.);
        `:''}
        ${kind==='Chiffon'?`
          diffuseColor.a=clamp(diffuseColor.a+.33*edge,.4,.85);
        `:''}
        #include <opaque_fragment>`)
    }
  })
  scene.add(player)
}
