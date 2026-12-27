import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {V,TAU,scene,uniformTime,rand,waterLevel,lampPositions,textures,sin,cos,min,route} from './world'

const noise=`
float hash21(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float n2(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
}
float fractal(vec2 p){
  return .56*n2(p)+.26*n2(p*2.07+6.)+.123*n2(p*4.3)+.057*n2(p*10.);
}
`
const moon=new V(.262,.451,-1).normalize()
function atmosphere(){
  const mat=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{panorama:{value:textures.range},moon:{value:moon},time:uniformTime},
    vertexShader:`
    varying vec3 ray;
    void main(){
      ray=position;
      vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position=p.xyww;
    }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D panorama;
      uniform vec3 moon;
      uniform float time;
      ${noise}
      void main(){
        vec3 d=normalize(ray);
        float angle=atan(d.x,-d.z);
        float u=1.-abs(mod(angle*.63661977+.545,2.)-1.);
        float v=-.003+1.54*atan(d.y,length(d.xz));
        v-=.064*(1.-smoothstep(.16,.6,v));
        vec3 c=texture2D(panorama,vec2(u,clamp(v,.001,.999))).rgb * vec3(.59,.66,.74);
        float windows=smoothstep(.002,.097,c.r-c.b*.77);
        c+=windows*vec3(1.89,.548,.091);
        c=mix(c,vec3(.002,.006,.025),smoothstep(.88,1.27,v));
        c=mix(vec3(.023,.068,.148)+vec3(.022,.045,.07)*fractal(vec2(angle*9.,v*29.)),c,smoothstep(-.17,.12,v));
        vec2 stars=vec2(angle*135.,asin(d.y)*135.);
        vec2 vec=fract(stars)-.5;
        float star=hash21(floor(stars));
        c+=vec3(.61,.74,1.)*smoothstep(.962,1.,star)*exp(-75.*dot(vec,vec))*smoothstep(.66,1.,v)*(.66+.28*sin(time*1.9+star*620.));
        float l=length(d-moon);
        c+=vec3(.056,.16,.29)*(exp(-l*11.)+.65*exp(-l*28.));
        if (l<.048){
          vec2 p=vec2(dot(d,cross(moon,vec3(0.,1.,0.))),d.y-moon.y)*22.;
          float pattern=fractal(p*3.5+vec2(16.6,8.))+fractal(p*14.)*.3;
          float sea=smoothstep(.64,.78,pattern);
          vec3 crater=vec3(.71,.876,1.04)*(.78+.42*pattern-.32*sea)+.26*pow(l/.045,5.);
          c=mix(c,crater,1.-smoothstep(.0435,.045,l));
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `})
  const sky=new T.Mesh(new T.SphereGeometry(110,40,28),mat)
  sky.frustumCulled=false;sky.renderOrder=-100
  scene.add(sky)
  scene.fog=new T.FogExp2(0x4278a4,.01865)
}

let water:Reflector
export const riverVisible=()=>water.visible
let drawReflection:Reflector['onBeforeRender']
const quality={value:1}
export function riverQuality(level:number){
  quality.value=level
  const h=[144,300,480][level]
  water.getRenderTarget().setSize(Math.round(h*1.78),h)
}
function river(){
  water=new Reflector(new T.PlaneGeometry(39,19),{textureWidth:640,textureHeight:360,clipBias:.003,multisample:0})
  const m=water.material as T.ShaderMaterial
  m.uniforms.t=uniformTime
  m.uniforms.quality=quality
  m.uniforms.moon={value:moon}
  m.uniforms.ripples={value:textures.rockN}
  m.vertexShader=`
    uniform mat4 textureMatrix;
    varying vec4 projection;
    varying vec3 p;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      projection=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`
  m.fragmentShader=`
    uniform sampler2D tDiffuse,ripples;
    uniform vec3 moon;
    uniform float t,quality;
    varying vec4 projection;
    varying vec3 p;
    ${noise}
    void main(){
      vec3 view=normalize(cameraPosition-p);
      vec2 a=p.xz*vec2(.048,.12);
      vec2 b=a*vec2(1.8,.93);
      vec2 r1=texture2D(ripples,a+vec2(.012,-.028)*t).xy;
      vec2 r2=texture2D(ripples,b.yx+vec2(.017,.021)*t).yx;
      vec2 grad=(r1+r2-1.)*vec2(.16,.33);
      grad+=vec2(.018*sin(p.x*4.+t+p.z*2.),.029*cos(p.z*15.+2.5*t+sin(p.x*3.1)));
      vec3 normal=normalize(vec3(grad.x,1.,grad.y));
      vec3 rr=reflect(-view,normal);
      vec2 uv=projection.xy/projection.w+grad*vec2(.11,.29);
      vec3 refl=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
      float spec=pow(max(dot(rr,moon),0.),98.);
      float fres=pow(1.-max(dot(view,normal),.0),3.);
      float f=fractal(p.xz*vec2(.35,.95)+vec2(-.09,.09)*t);
      vec3 tint=vec3(.002,.028,.058)*(.45+.83*f);
      vec3 c=mix(tint,refl*vec3(.52,.78,.97),.31+.56*fres);
      c+=vec3(.15,.29,.39)*spec+vec3(.028,.094,.21)*pow(max(dot(rr,moon),.0),15.);
      c+=smoothstep(.11,.27,grad.y)*vec3(.037,.121,.185)*f;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  water.rotation.x=-Math.PI/2
  water.position.set(0,waterLevel,-22)
  drawReflection=water.onBeforeRender
  let lastTime=-1
  water.onBeforeRender=function(...args){
    if(uniformTime.value-lastTime<[.115,.047,.026][quality.value]&&uniformTime.value>lastTime)return
    lastTime=uniformTime.value
    drawReflection.apply(this,args)
  }
  scene.add(water)
}

const glows:T.Sprite[]=[],soft:T.Sprite[]=[]
const paper:T.MeshBasicMaterial[]=[]
const lightLevel:number[]=[]
let traveled=0
const lights=[new T.PointLight(0xffa255,5.4,5.7),new T.PointLight(0xffa255,5.4,5.7)]
let haze:T.Texture
export function halo(p:T.Vector3,size:number,tint:number,intensity:number){
  const mat=new T.SpriteMaterial({map:haze,color:tint,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:intensity})
  const sprite=new T.Sprite(mat)
  sprite.position.copy(p);sprite.scale.setScalar(size)
  sprite.renderOrder=4
  scene.add(sprite)
  return sprite
}
let key:T.DirectionalLight
let shadowZone=-1
function light(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const ctx=canvas.getContext('2d')!
  const radial=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [t,a] of [[0,1],[.095,.79],[.23,.42],[.48,.115],[.73,.033],[1,0]])radial.addColorStop(t,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=radial;ctx.fillRect(0,0,128,128)
  haze=new T.CanvasTexture(canvas)
  key=new T.DirectionalLight(0x91ccff,2.84)
  key.target.position.set(0,0,-22)
  key.position.set(16,27,-49)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-27,right:27,top:31,bottom:-31,near:.1,far:84})
  key.shadow.mapSize.set(2048,2048)
  key.shadow.normalBias=.029;key.shadow.bias=-.00021
  key.shadow.autoUpdate=false;key.shadow.needsUpdate=true
  scene.add(key,key.target,new T.HemisphereLight(0x88bbff,0x364166,.91),...lights)
  const fill=new T.DirectionalLight(0x79b4ff,.39)
  fill.position.set(-7,9,8);scene.add(fill)
  lampPositions.forEach((p,i)=>{
    const lamp=scene.getObjectByName('Lamp'+i+'_paper') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
    lamp.material=lamp.material.clone();paper.push(lamp.material)
    const glow=halo(p,2.36,0xffa249,.82)
    glows.push(glow)
    const ring=halo(p.clone().add(new V(0,-1.1,0)),3.7,0xff9039,.21)
    ring.material.rotation=.15
    ring.scale.y=1.24;soft.push(ring)
  })
}
function fogBanks(){
  const quad=new T.PlaneGeometry(1,1)
  const m=new T.ShaderMaterial({
    depthWrite:false,transparent:true,side:T.DoubleSide,uniforms:{t:uniformTime},
    vertexShader:`varying vec2 st; varying vec3 v;
    void main(){
      st=uv;
      vec4 wp=instanceMatrix*vec4(position,1.);
      v=wp.xyz;
      gl_Position=projectionMatrix*viewMatrix*wp;
    }`,
    fragmentShader:`uniform float t;varying vec2 st; varying vec3 v;
    ${noise}
    void main(){
       float opacity=1.-smoothstep(.05,.49,length(st-.5));
       float billow=fractal(v.xy*vec2(.34,1.)+vec2(t*.105,v.z+t*.043));
       opacity*=smoothstep(.16,.92,billow)*smoothstep(1.3,15.,distance(cameraPosition,v));
       gl_FragColor=vec4(.12,.28,.49,opacity*.246);
       #include <colorspace_fragment>
    }`
  })
  const fog=new T.InstancedMesh(quad,m,26)
  for(let i=0;i<26;i++){
    const x=rand(-22,22),s=rand(15.8,58)
    fog.setMatrixAt(i,new T.Matrix4().makeScale(rand(12,38),rand(2,6),1).setPosition(x,rand(.8,5),-s))
  }
  fog.renderOrder=1
  scene.add(fog)
}

let petals:T.InstancedMesh
const petalCloud:T.Vector3[]=[]
function drifting(){
  const g=new T.BufferGeometry()
  const pts=[],ph=[]
  for(let i=0;i<860;i++){
    const p=route(rand(7,81),rand(-13,13)).p
    pts.push(p.x,p.y+rand(.08,3.6),p.z)
    ph.push(rand(0,TAU),rand(.3,1.1))
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setAttribute('phase',new T.Float32BufferAttribute(ph,2))
  const motes=new T.Points(g,new T.ShaderMaterial({
    uniforms:{t:uniformTime},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float t; attribute vec2 phase; varying float pulse;varying float hue;
    void main(){
      float n=phase.x;
      vec3 loc=position+vec3(.54*sin(t*.31+n*52.),.35*sin(t*.58+n*2.),.42*cos(n+t*.31));
      vec4 eye=modelViewMatrix*vec4(loc,1.);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(255.*phase.y/-eye.z,4.,42.);
      pulse=pow(.5+.5*sin(t*(.65+phase.y)+n*25.),3.)*smoothstep(1.,4.,-eye.z)*(1.-smoothstep(22.,55.,-eye.z));
      hue=step(4.4,n);
    }`,
    fragmentShader:`varying float pulse;varying float hue;
    void main(){
      float r=distance(gl_PointCoord,vec2(.5));
      vec3 c=mix(vec3(.83,1.,.33),vec3(.21,1.,.93),hue);
      gl_FragColor=vec4(c*(.36*exp(-18.*r*r)+2.2*exp(-230.*r*r)),pulse);
    }`
  }))
  motes.renderOrder=6; scene.add(motes)
  petals=new T.InstancedMesh(new T.CircleGeometry(.032,5),
    new T.MeshLambertMaterial({color:0xffb3ce,side:T.DoubleSide,emissive:0x33152c}),340)
  for(let i=0;i<petals.count;i++)petalCloud.push(route(rand(19,82),rand(-10,10)).p.add(new V(0,rand(0,7),0)))
  petals.frustumCulled=false
  scene.add(petals)
}
const empty=new T.Object3D()
export function stepNight(camera:T.Camera,t:number,postcard=false,u=18.7){
  const s=-camera.position.z
  const zone=s<54?0:s<127?1:2
  if(shadowZone!==zone){
    shadowZone=zone
    key.target.position.set(...([[0,0,-22],[8,3,-94],[34,40,-164]][zone] as [number,number,number]))
    key.position.copy(key.target.position).add(new V(16,27,-27))
    key.shadow.needsUpdate=true
  }
  const fly=T.MathUtils.smoothstep(camera.position.y,10,36)
  const fog=scene.fog as T.FogExp2
  fog.density=postcard?.0048:.01865-.0085*fly-.0027*T.MathUtils.smoothstep(s,56,90)
  key.intensity=2.84+fly*.67
  water.visible=s<46||postcard||(s<94&&camera.getWorldDirection(empty.position).z>.06)

  traveled=u<=18.71?u:Math.max(traveled,u)
  for(let i=0;i<paper.length;i++){
    const start=[17,17.54,38,40,64,66][i]
    const rise=T.MathUtils.smoothstep(traveled,start,start+2.29)
    const intensity=i<2?.77+.23*rise:.038+rise*.962
    lightLevel[i]=intensity
    paper[i].color.setRGB(3*intensity,1.7*intensity,.61*intensity)
    soft[i].material.opacity=.21*intensity
  }
  const closest=[...lampPositions].sort((a,b)=>camera.position.distanceToSquared(a)-camera.position.distanceToSquared(b))
  lights.forEach((l,i)=>{
    l.position.copy(closest[i])
    l.intensity=(7.35+.24*sin(t*4+i)+.15*cos(t*8))*lightLevel[lampPositions.indexOf(closest[i])]
  })
  glows.forEach((g,i)=>{
    const direction=empty.position.subVectors(camera.position,lampPositions[i]).normalize()
    g.position.copy(lampPositions[i]).addScaledVector(direction,.32)
    g.material.opacity=(.94+.05*sin(t*4+i))*lightLevel[i]
  })
  petalCloud.forEach((p,i)=>{
    empty.position.set(p.x+1.43*sin(i+t*.41),((p.y+700-t*.43)%7)-.32,p.z+.76*cos(i*4+t*.36))
    empty.rotation.set(i+sin(i+t*1.44),i+.72*t,t+i*.7)
    empty.scale.set(.71,1.32,.88)
    empty.updateMatrix()
    petals.setMatrixAt(i,empty.matrix)
  })
  petals.instanceMatrix.needsUpdate=true
}
export function night(){
  atmosphere()
  light()
  river()
  fogBanks()
  drifting()
}
