import {buildSword} from './sword'
import * as T from 'three'
import {M,V,scene,route,rand,uniformTime,TAU,sin,cos,smooth,abs,summitKit,materials,player,textures,clamp} from './world'
import {aura,stream,piece,addScatter,rocks,pine,reeds,glyph,signboard,pollen,grid,tube} from './land'

export const summit=new T.Group()
const x=34,z=170,y=40
export let journey:T.CatmullRomCurve3
function flightCurve(){return new T.CatmullRomCurve3([
  route(M.tree).p,new V(11.1,3.65,-103.18),new V(15.99,6.96,-104.67),new V(17.91,11.56,-111),
  new V(19.6,16.9,-121),new V(26.98,21.43,-131.72),new V(34.55,26.3,-132.34),
  new V(40.53,33.93,-136.6),new V(38,38.15,-141.82),new V(34.47,38.79,-145.26),route(M.landing).p
],false,'catmullrom',.52)}
export const flightDuration=14.2
function banks(){
  // 透明云层按高度分布，掠过浮台时依旧能透过间隙看到山谷。
  const quad=new T.PlaneGeometry(1,1)
  const m=new T.ShaderMaterial({
    uniforms:{time:uniformTime,n:{value:textures.rockN}},
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`varying vec2 st; varying vec3 loc; varying float depth;
    void main(){st=uv;vec4 p=instanceMatrix*vec4(position,1.);loc=p.xyz;
      vec4 mv=viewMatrix*p;depth=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec2 st; varying vec3 loc;varying float depth;
    uniform float time;uniform sampler2D n;
    float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1131,.1031,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float vnoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec2 p=vec2(loc.x+loc.z*.64+time*.38,loc.y)*vec2(.17,.24);
      float f=.53*vnoise(p)+.257*vnoise(p*2.22)+.129*vnoise(p*4.6)+.068*vnoise(p*10.);
      float density=smoothstep(.1,.44,f-.74*length(st-.5)) * (1.-smoothstep(.38,.5,max(abs(st.y-.5),abs(st.x-.5))));
      vec3 c=mix(vec3(.029,.092,.215),vec3(.34,.535,.817),smoothstep(.15,.93,.65*st.y+.38*f));
      gl_FragColor=vec4(c,density*smoothstep(3.,18.,depth)*.58*smoothstep(1.,32.,cameraPosition.y));
      #include <colorspace_fragment>
    }`})
  const clouds=new T.InstancedMesh(quad,m,88)
  for(let i=0;i<88;i++){
    const a=TAU*(i%22)/22
    const dst=rand(19,67),h=rand(21,37)
    const o=new T.Object3D()
    o.position.set(x+sin(a)*dst,h,-z+cos(a)*dst)
    o.scale.set(rand(32,65),rand(9,19),1)
    o.rotation.y=a;o.updateMatrix()
    clouds.setMatrixAt(i,o.matrix)
  }
  clouds.renderOrder=1;summit.add(clouds);return clouds
}
function cliffs(){
  const stone=rocks()
  const trees:number[][]=[],plants:number[][]=[]
  const turf=(materials.soil as T.MeshStandardMaterial).clone()
  turf.vertexColors=false
  turf.color.set(0x799065)
  const cliff=(materials.stone as T.MeshStandardMaterial).clone()
  cliff.vertexColors=true;cliff.side=T.DoubleSide
  function island(a:number,h:number,b:number,r:number,depth:number,wood=true){
    // 让每片悬岩沿不同的节理断开，越靠下越尖，土层从岩唇向内收拢。
    const radius=(t:number,f:number)=>r*(.19+.8*Math.pow(f,.63))*
      (1+.064*sin(3*t+a)+.069*cos(7*t+h)+.052*sin(13*t+f*3)+.044*sin(23*t-f*7))
    const edge=(t:number,f:number)=>{
      const d=radius(t,f)
      const zz=-b+d*cos(t)-r*.17*(1-f)
      return [a+d*sin(t)+r*.15*(1-f)*sin(b),b===z?Math.min(-158.6,zz):zz]
    }
    grid(summit,76,26,cliff,(u,f)=>{
      const t=u*TAU, [xx,zz]=edge(t,f)
      const fracture=(.68*sin(9*t+f*5)+.44*cos(17*t+f*8))*(1-f)*r*.192
      const yy=h-.15-(depth+r*.6)*(1-f)+fracture
      return [xx,yy,zz,u*r*1.51,yy*.19,.38+.62*f]
    },true)
    grid(summit,76,5,turf,(u,f)=>{
      const [xx,zz]=edge(u*TAU,1)
      // 岛顶采用平面投影，避免靠近圆心的苔藓被拉成辐射状条纹。
      const tx=a+(xx-a)*(1-f),tz=-b+(zz+b)*(1-f)
      return [tx,h-.151*(1-f)**4,tz,tx*.31,tz*.31]
    })
    for(let j=0;j<33;j++){
      const t=j*2.4
      const f=rand(.07,.99)
      const [xx,zz]=edge(t,f)
      const rr=r*rand(.063,.219)
      stone.push(xx,h-.22-rr-(1-f)*(depth+.26*r),zz,rr,rr*rand(1.06,2.44),rr,t,.13,.117)
    }
    if(wood){
      for(let j=0;j<75;j++){
        const t=j*TAU/75,dist=r*rand(.69,.89)
        plants.push([a+sin(t)*dist,h-.115,b+cos(t)*dist,rand(.39,1.45)])
      }
      trees.push([a-(a===28?.69:.25)*r,h-.1,b+(a===28?1.15:0),.19*r])
      for(let i=0;i<22;i++){
        const d=rand(.19,.87)*r
        plants.push([a+d*sin(i),h-.15,b+d*cos(i),rand(.66,1.38)])
      }
    }
  }
  island(x,y-.43,z,11.65,27,false)
  island(x,37.66,149.41,5.39,9.44,false)
  island(28,19.35,134.8,5.33,10.3)
  for(const [a,h,b,r,d] of [[-9,47,174,5.5,10],[58,45,191,3.74,6],[79,49.3,173,5.2,10],[66,51,149,3.15,7.18],[0,35,152,4,8],[55,38,125,5,14],[8,50,200,4.75,10],[29,40,231,6,14]]){
    island(a,h,b,r,d)
  }
  // 主瀑和侧瀑均由上游水唇、流动水幕、岩壁与落水雾组成。
  for(const [a,h,b,w] of [[10,46.1,183,8.59],[-15,22.11,139,5.31],[43,39.5,161.9,3.37],[25.3,39.3,162.3,2.64],[28,19.2,130,1.87]]){
    if(a===10||a===-15){
      for(let k=0;k<65;k++){
        const xx=rand(-10,10),r=rand(2.28,5.19)
        stone.push(a+xx,rand(.14,.84)*h,-b-r*1.2,r,rand(4,h*.37),r,k,.06,.064)
      }
      stone.push(a,h-6.65,-b-7.1,11.2,7.59,7.55)
      trees.push([a+4.8,h-.45,b+4,1.28],[a-3.2,h-1.39,b+5,1.85])
    }
    stream(summit,a,(h+2)*.5,b,w,h-2,true)
    stream(summit,a-.14,(h+2)*.5,b-.21,w*.79,h-2,true)
    aura(summit,a,h-1,b-.35,w*1.8,0x7cdaff,.37)
  }
  for(const side of [-1,1]){
    for(let k=0;k<80;k++){
      const a=side*rand(.51,2.9)
      plants.push([x+Math.sin(a)*rand(10.7,11.65),39.47,z+Math.cos(a)*rand(10.7,11.65),rand(.95,1.94)])
    }
    for(let j=0;j<29;j++){
      const w=rand(.24,1.28)
      stone.push(x+side*rand(4.1,5.4),37.24,-rand(146,154),w,.59*w,.77*w,j*.19)
    }
    for(let j=0;j<75;j++)plants.push([x+side*rand(3.03,4.15),37.72,rand(146,153.16),rand(.59,1.33)])
  }
  addScatter(summit,stone)
  pine(summit,trees)
  reeds(summit,plants,true)
  return banks()
}
export function buildSummit(){
  journey=flightCurve()
  scene.add(summit)
  const clouds=cliffs()
  piece(summit,summitKit,'HeavenGate',x,y,z)
  piece(summit,summitKit,'Terrace',x,y,z)
  signboard(summit,'閬苑仙門',new V(x,y+9.3,-z+1.59),1.27,2.53)
  const tile=(materials.paving as T.MeshStandardMaterial).clone()
  tile.color.set(0xfaffff);tile.emissive.setRGB(.043,.078,.118)
  grid(summit,4,8,tile,(a,b)=>[x+(a-.5)*7.86,37.787,-144.16-b*8.97,a*2.12,b*2.65])
  const rings:[[number,number,number,number],...number[][]]=[[22.35,42.1,164,1.37],[45.65,42.1,164,1.37],[24.76,42.6,174,1.1],[43.24,42.6,174,1.1],[28,22.13,132.7,1.47]]
  const emblems=rings.map(([a,h,b,r])=>{
    const sigil=glyph(summit,r,0xffcf79)
    sigil.position.set(a,h,-b)
    aura(summit,a,h,b,r*4.66,0xffb657,.46)
    return sigil
  })
  const cloudLight=aura(summit,8.18,43.26,179,25,0x91d4ef,.32)
  cloudLight.material.depthTest=true
  const large=glyph(summit,5.66,0x99f5ff)
  large.position.set(x,y+.038,-z+1.9);large.rotation.x=-Math.PI/2
  const bloom=aura(summit,x,y+3.1,z,16,0x85eaff,.52)
  const light=new T.PointLight(0xa1e8ff,98,18)
  light.position.set(x,y+3.45,-z+4.52)
  summit.add(light)
  const step=new T.PointLight(0xcfeaff,61,12)
  step.position.set(x,41.8,-154.5)
  summit.add(step)
  for(const side of [-1,1]){
    const rim=new T.PointLight(0xbde3ff,48,11)
    rim.position.set(x+side*4.2,44,-166.7)
    summit.add(rim)
    aura(summit,x+side*3.72,41.73,168.89,4.9,0x94dfff,.54)
  }
  const veil=glyph(summit,3.18,0xffda94)
  veil.position.set(x,y+3.98,-z+.13)
  const portal=new T.Mesh(new T.PlaneGeometry(6.34,8.22),new T.ShaderMaterial({
    depthWrite:false,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{t:uniformTime,openedGate:{value:0},samplerN:{value:textures.rockN}},
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D samplerN;uniform float t,openedGate;varying vec2 v;void main(){
      vec2 p=v-.5;
      float a=atan(p.y,p.x);
      float l=length(p);
      float n=texture2D(samplerN,vec2(a*.5+.05*t,l*.96-t*.12)).r;
      float ray=.5+.5*sin(31.*l-4.*t+1.1*sin(3.*a+2.*t));
      float e=1.-smoothstep(.35,.5,max(abs(p.x),abs(p.y)));
      vec3 c=mix(vec3(.08,.32,.72),vec3(.4,1.,1.),ray*n);
      gl_FragColor=vec4(c,e*openedGate*(.54+.4*n));
      #include <colorspace_fragment>
    }`
  }))
  portal.position.set(x,y+4.08,-z)
  summit.add(portal)
  pollen(summit,[[x,y+1,z,12,9],[x,37.72,151,8,3.3],[29,18,132,14,15],[17,9,118,8,13]],1280,0x87fff9,212)
  const tickSword=buildSword(summit)
  const markers=new T.Group()
  summit.add(markers)
  for(let i=0;i<8;i++){
    const angle=i*TAU/8
    const r=8.32
    const mark=glyph(markers,.55,0xabeaff)
    mark.position.set(x+r*sin(angle),40.041,-z+r*cos(angle))
    mark.rotation.x=-Math.PI/2
  }
  return (t:number,progress:number,age:number,flight:number,backward:boolean,cameraY:number)=>{
    if(!summit.visible)return
    clouds.visible=cameraY>7.5
    const opened=progress===7?1:progress===6?smooth(age,0,1.72):0
    const clear=flight>=0&&backward?0:1-smooth(-player.position.z,167.41,170.08)
    const pulse=sin(opened*Math.PI)
    veil.visible=portal.visible=bloom.visible=clear>.01
    veil.rotation.z=t*(.17+opened*.59)
    veil.material.opacity=(.7+opened*.12)*clear
    veil.scale.setScalar(1-opened*.86)
    portal.material.uniforms.openedGate.value=opened*(.53+.17*pulse)*clear
    emblems.forEach((g,i)=>{
      g.position.y=rings[i][1]+.14*sin(t*1.07+i)
      g.rotation.z=(i%2?1:-1)*t*(.19+opened*.25)
    })
    large.rotation.z=t*(.11+opened*.24)
    large.material.opacity=.54+.17*opened
    light.intensity=59+46*pulse+3*sin(t*2)-22*opened
    bloom.material.opacity=(.12+.32*pulse+.08*opened)*clear
    tickSword(t,flight>=0)
  }
}
