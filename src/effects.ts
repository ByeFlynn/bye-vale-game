import * as T from 'three'
import {scene,route,M,TAU,waterLevel,ground,road} from './world'

type Progress={stage:number,age:number,u:number,flight:number,photo:number,backward:boolean}
type Tick=(time:number,camera:T.PerspectiveCamera,state:Progress)=>void
type Dice=(a?:number,b?:number)=>number

// 每个系统使用自己的随机序列，改动光效数量不会移动林木和建筑。
function sequence(seed:number):Dice{
  return (a=0,b=1)=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return a+(b-a)*seed/4294967296
  }
}
const clock={value:0}
function batch(name:string,geo:T.BufferGeometry,mat:T.ShaderMaterial,items:number[][],order:number){
  const obj=new T.InstancedMesh(geo,mat,items.length)
  const m=new T.Matrix4()
  items.forEach(([x,y,z,r=1],i)=>obj.setMatrixAt(i,m.makeScale(r,r,r).setPosition(x,y,z)))
  obj.name=name
  obj.frustumCulled=false
  obj.layers.set(1)
  obj.renderOrder=order
  obj.castShadow=obj.receiveShadow=false
  scene.add(obj)
  return obj
}
const soft={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
const twoSided={side:T.DoubleSide,forceSinglePass:true}

// 光轴固定在世界空间，横截面随观察方向旋转。相机靠近光轴或迎着轴心时淡出。
function moonlight():Tick{
  const spans=[
    [-3.04,.08,-5.4,1.84,10.1,.109],[2.23,.05,-8.74,1.25,12.42,.086],
    [-.66,.3,-13.8,3,14,.095],[-5.8,-.69,-21.4,2.52,13,.12],
    [6.1,-.65,-20.5,1.76,14,.116],[-2.7,.4,-31.72,1.78,12.5,.145],
    [-6,.35,-35.79,2.09,13.69,.148],[.56,.34,-40.7,1.33,10.49,.146],
    [-2.22,.56,-46.4,2.19,12.11,.15],[3.08,.85,-50.45,2.5,12.8,.145],
    [-1.17,.42,-56.26,1.97,13.2,.09],[5.62,1.09,-60.36,1.5,10,.12]
  ]
  const plane=new T.PlaneGeometry(2,1)
  plane.setAttribute('shaft',new T.InstancedBufferAttribute(new Float32Array(spans.flatMap((p,i)=>[p[4],p[5],i*15.22])),3))
  const mat=new T.ShaderMaterial({...soft,...twoSided,uniforms:{time:clock},vertexShader:`
    attribute vec3 shaft;
    varying vec4 phase;
    void main(){
      vec3 axis=normalize(vec3(.75,.95,-.91));
      vec3 start=instanceMatrix[3].xyz;
      vec3 eye=cameraPosition-start;
      vec3 edge=cross(axis,eye);
      float radius=instanceMatrix[0].x, w=length(edge);
      vec3 span=edge/max(.01,w);
      float h=position.y+.5;
      vec3 p=start+axis*h*shaft.x+span*position.x*radius*(1.18-.49*h);
      float visible=smoothstep(.18,.48,w/max(.01,length(eye)))*smoothstep(.6,1.63,w/radius);
      phase=vec4(position.x,h,shaft.z,shaft.y*visible*(1.-smoothstep(20.,41.,length(eye))));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    uniform float time;
    varying vec4 phase;
    void main(){
      float u=phase.x,h=phase.y,a=phase.z+u*4.+sin(time*.37+phase.z)*.08;
      float field=.46+.26*cos(a*2.7)+.17*sin(a*5.08+time*.116)+.08*sin(a*11.32);
      float streaks=.52*exp(-3.*u*u)+.9*field*field;
      float fade=smoothstep(.0,.17,h)*(1.-smoothstep(.47,1.,h))*(1.-smoothstep(.48,1.,abs(u)));
      gl_FragColor=vec4(.398,.72,1.,phase.w*streaks*fade*1.69);
    }`})
  const rays=batch('竹隙月光',plane,mat,spans,2)
  return (_,c)=>{rays.visible=c.position.z>-75&&c.position.y<22}
}

// 花瓣与波纹共享落点、起始相位和周期。花瓣先翻飞，触水后贴水面顺流漂走。
function fallingBlossoms():Tick{
  const rand=sequence(431)
  const spots:number[][]=[],ph:number[]=[]
  for(let n=0;n<480&&spots.length<107;n++){
    const x=rand(-11.9,11.9),s=rand(16.9,28.35)
    const near=road(x,s)
    if(near.dist<.47||ground(x,s,near)>waterLevel-.3)continue
    spots.push([x,waterLevel+.012,-s,rand(.68,1.28)])
    ph.push(rand(0,12),rand(10,15),rand(0,TAU),rand(.53,.79))
  }
  const phase=new T.InstancedBufferAttribute(new Float32Array(ph),4)
  const orbit=`
    attribute vec4 fall;
    uniform float time;
    varying float alpha;
    varying vec2 tex;
    void main(){
      vec3 p=instanceMatrix[3].xyz;
      float k=instanceMatrix[0].x;
      float t=mod(time+fall.x,fall.y)-fall.y*fall.w;
      float a=fall.z;
      float distanceFade=1.-smoothstep(12.,32.,distance(p,cameraPosition));
      tex=2.*uv-1.;`
  const petal=new T.PlaneGeometry(.074,.107,2,3)
  petal.setAttribute('fall',phase)
  const m=new T.ShaderMaterial({...twoSided,uniforms:{time:clock},transparent:true,depthWrite:false,vertexShader:orbit+`
      float air=max(0.,-t),water=max(0.,t),drift=min(1.,air*.77);
      p+=vec3((1.23*sin(t+.3*a)+.23*sin(t*2.9+a))*drift+.196*water,air*(.57+.084*cos(a))+.006*sin(5.*t),drift*.62*cos(a+t)+.081*water);
      float turn=a-1.2*t+1.1*cos(a+t),roll=.91*cos(t*3.31+a)*drift;
      vec3 q=position*k;
      q.x*=.79-.29*tex.y;
      vec3 vert=vec3(q.x,q.y*sin(roll)+q.x*q.x*4.,q.y*cos(roll));
      p+=vec3(vert.x*cos(turn)-vert.z*sin(turn),vert.y,vert.z*cos(turn)+vert.x*sin(turn));
      alpha=distanceFade*smoothstep(.21,1.34,(1.-fall.w)*fall.y-t)*smoothstep(.0,.72,t+fall.w*fall.y)*(.76+.23*cos(turn));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    varying vec2 tex; varying float alpha;
    void main(){
      float fade=1.-smoothstep(.69,1.,dot(tex,tex));
      vec3 c=mix(vec3(.66,.21,.43),vec3(.99,.84,.86),.54-.45*tex.y);
      gl_FragColor=vec4(c,alpha*fade);
    }`})
  const ring=new T.PlaneGeometry(2,2)
  ring.setAttribute('fall',phase)
  const wave=new T.ShaderMaterial({...soft,...twoSided,uniforms:{time:clock},vertexShader:orbit+`
      alpha=distanceFade*smoothstep(.0,.11,t)*(1.-smoothstep(.31,2.2,t));
      float r=alpha>.001?(.045+t*.26)*k:0.;
      p.xz+=vec2(.13,.042)*t+vec2(position.x,position.y)*r;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    varying vec2 tex; varying float alpha;
    void main(){
      float r=length(tex),a=atan(tex.y,tex.x);
      float w=max(.023,fwidth(r));
      float edge=1.-smoothstep(.0,w,abs(r-.82));
      float echo=1.-smoothstep(.0,w,abs(r-.56));
      gl_FragColor=vec4(.6,.87,1.,alpha*(edge+.4*echo)*(.23+.11*cos(4.*a)));
    }`})
  const petals=batch('流花',petal,m,spots,2),waves=batch('落英水纹',ring,wave,spots,1)
  return (_,c)=>{petals.visible=waves.visible=c.position.z>-57&&c.position.y<25}
}

// 纸灯的收口、骨架和灯芯共用一张旋转曲面。近景用透光纸纹，远景靠小范围暖晕保留亮度。
function lanterns():Tick{
  const rand=sequence(7670)
  const spots:number[][]=[],params:number[]=[]
  for(let i=0;i<36;i++){
    const far=i>=18
    const angle=(i%18)*2.39996
    const x=far?34+Math.sin(angle)*rand(4,33):9+Math.sin(angle)*rand(6.3,15)
    const z=far?rand(-212,-185):-109+Math.cos(angle)*rand(6.3,16)
    spots.push([x,far?35:6.83,z,far?rand(.66,1.07):rand(.41,.68)])
    params.push((i%18+rand(0,.76))/18,rand(0,TAU),rand(21,35),far?1:0)
  }
  const phase=new T.InstancedBufferAttribute(new Float32Array(params),4)
  const shared={time:clock,releaseTime:{value:0},nearFade:{value:0}}
  const motion=`
    attribute vec4 phase;
    uniform float time,releaseTime,nearFade;
    varying vec2 tex;
    varying vec2 glow;
    void main(){
      vec3 p=instanceMatrix[3].xyz;
      float r=instanceMatrix[0].x;
      float sky=phase.w,a=phase.y;
      float h=fract(phase.x+time/phase.z);
      float s=time*.26;
      p+=vec3(sin(a+s)*1.48+2.6*h,h*(20.+8.*sky),cos(a+s*.67)*1.29);
      float d=distance(cameraPosition,p);
      float fade=smoothstep(0.,.18,h)*(1.-smoothstep(.78,1.,h))*smoothstep(1.5,6.,d)*(1.-smoothstep(42.,79.,d));
      fade*=mix(nearFade,smoothstep(phase.x*.8,.8+phase.x*.8,releaseTime),sky);
      glow=vec2(fade,.91+.06*sin(6.7*time+a)+.03*sin(18.*time+a));
      tex=uv;
      r=fade>.002?r:0.;`
  const paper=new T.LatheGeometry([[0,.091],[.22,.09],[.257,.037],[.288,.174],[.354,.59],[.355,.819],[.306,.915],[.203,.954],[0,.98]].map(([x,y])=>new T.Vector2(x,y)),16)
  paper.setAttribute('phase',phase)
  const shader=new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,vertexShader:motion+`
      vec3 q=(position-vec3(0,.51,0))*r;
      float sway=.103*sin(2.*s+a);
      q.xy=mat2(cos(sway),-sin(sway),sin(sway),cos(sway))*q.xy;
      gl_Position=projectionMatrix*viewMatrix*vec4(p+q,1.);
    }`,fragmentShader:`
    varying vec2 tex,glow;
    void main(){
      float base=smoothstep(.12,.84,tex.y);
      float flame=exp(-38.*pow(abs(tex.y-.23),2.));
      float rib=1.-smoothstep(.0,.05,abs(fract(tex.x*8.)-.5));
      float wire=1.-smoothstep(.0,.027,min(abs(tex.y-.25),abs(tex.y-.87)));
      vec3 c=mix(vec3(1.,.47,.09),vec3(.92,.13,.018),base)+vec3(.32,.37,.17)*flame;
      gl_FragColor=vec4(c*(1.-rib*.18-wire*.42)*glow.y,glow.x);
    }`})
  const glowPlane=new T.PlaneGeometry(4.15,4.15)
  glowPlane.setAttribute('phase',phase)
  const bloom=new T.ShaderMaterial({...soft,uniforms:shared,vertexShader:motion+`
      vec4 eye=viewMatrix*vec4(p,1.);
      eye.xy+=position.xy*r;
      gl_Position=projectionMatrix*eye;
    }`,fragmentShader:`
    varying vec2 tex,glow;
    void main(){
      vec2 st=tex-.5;
      float l=dot(st,st);
      gl_FragColor=vec4(1.,.49,.12,glow.x*glow.y*(.26*exp(-21.*l)+.54*exp(-104.*l)));
    }`})
  const paperSky=batch('祈愿天灯',paper,shader,spots,3),gleam=batch('灯晕',glowPlane,bloom,spots,4)
  return (_,c,state)=>{
    const village=c.position.z < -35&&c.position.z > -177
    shared.nearFade.value=T.MathUtils.smoothstep(-c.position.z,35,69)
    shared.releaseTime.value=state.stage===7&&!state.photo?state.age:0
    paperSky.visible=gleam.visible=village||shared.releaseTime.value>0
  }
}

// 灵力沿地面向外扩散，随后卷成螺旋上升。用任务计时驱动，暂停、读档、观景均不累积残影。
function offerings():Tick{
  const rand=sequence(9818)
  const events=[
    {id:1,origin:route(74.8).p,r:2.23,h:2.75,d:2.51,color:0xffb477},
    {id:2,origin:new T.Vector3(15.63,.76,-84.7),r:2.36,h:2.07,d:2.61,color:0x7feff9},
    {id:4,origin:new T.Vector3(9,M.ground,-108),r:4.49,h:7.27,d:4.14,color:0x98ffce},
    {id:6,origin:new T.Vector3(34,M.top,-168.15),r:4.06,h:7.46,d:3.66,color:0xffdb91}
  ]
  const uniforms={progress:{value:0},reach:{value:0},height:{value:0},tint:{value:new T.Color()}}
  const ring=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({...soft,...twoSided,uniforms,
    vertexShader:`
    varying vec2 st;
    uniform float reach;
    void main(){
      st=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*reach,.044,position.y*reach,1.);
    }`,fragmentShader:`
    varying vec2 st;
    uniform vec3 tint;
    uniform float progress;
    void main(){
      float d=length(st),a=atan(st.y,st.x);
      float s=1.-pow(1.-progress,4.);
      float flower=.71+.16*cos(a*5.-s*.75);
      float diff=(d-s*flower)*59.;
      float w=max(.004,fwidth(d));
      float edge=1.-smoothstep(.0,w*1.36,abs(d-s*.96));
      float echo=1.-smoothstep(.0,w*.94,abs(d-s*.88));
      float rim=(.21+.34*cos(20.*a)*cos(20.*a))*(edge+.54*echo);
      float energy=rim+.16*exp(-.0025*diff*diff)+.54*exp(-.83*diff*diff);
      float fade=smoothstep(.0,.12,progress)*(1.-smoothstep(.33,.77,progress));
      gl_FragColor=vec4(tint,energy*fade);
    }`}))
  const geo=new T.BufferGeometry(),params=[]
  for(let i=0;i<334;i++)params.push(rand(0,.36),rand(0,TAU),rand(.36,1),rand(.38,1))
  geo.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(params.length/4*3),3))
  geo.setAttribute('particle',new T.Float32BufferAttribute(params,4))
  const sparks=new T.Points(geo,new T.ShaderMaterial({...soft,uniforms,
    vertexShader:`
    attribute vec4 particle;
    uniform float progress,reach,height;
    varying vec2 phase;
    void main(){
      float t=clamp((progress-particle.x)/(1.-particle.x),0.,1.);
      float angle=particle.y+2.*t+particle.z*t*t;
      float radius=(.31+particle.z*.65)*reach*(1.-pow(1.-t,7.))*(1.-.42*t*t);
      vec3 p=vec3(sin(angle)*radius,t*height*particle.w+.077,cos(angle)*radius);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      float fade=smoothstep(.0,.12,t)*(1.-smoothstep(.41,1.,t))*smoothstep(.5,2.5,-eye.z);
      phase=vec2(fade,angle);
      gl_PointSize=clamp(124.*particle.z/max(.1,-eye.z),2.,27.);
    }`,fragmentShader:`
    varying vec2 phase;
    uniform vec3 tint;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float r=dot(p,p);
      float ray=exp(-31.*abs(p.x)-5.*abs(p.y));
      float k=exp(-140.*r)+.27*exp(-21.*r)+.46*ray;
      gl_FragColor=vec4(tint,k*phase.x*(.76+.24*sin(phase.y*29.)));
    }`}))
  const group=new T.Group()
  ring.frustumCulled=sparks.frustumCulled=false
  ring.layers.set(1);sparks.layers.set(1)
  ring.renderOrder=3;sparks.renderOrder=5
  group.name='五瓣灵印';group.add(ring,sparks);scene.add(group)
  return (_,camera,state)=>{
    const event=events.find(e=>e.id===state.stage)
    if(!event||state.age>event.d||state.photo||state.flight>=0||event.origin.distanceToSquared(camera.position)>1600){group.visible=false;return}
    group.visible=true;group.position.copy(event.origin)
    uniforms.progress.value=state.age/event.d
    uniforms.tint.value.set(event.color)
    uniforms.reach.value=event.r;uniforms.height.value=event.h
  }
}

// 同一批微粒模拟火星随热流螺旋上升和水车叶片抛出的水珠，水闸开启前只显示火星。
function villageDust():Tick{
  const rand=sequence(9267),profile=[],positions=[]
  const splash={value:0}
  for(let i=0;i<200;i++){
    const ember=i<60
    positions.push(ember?14.9:15.63,ember?M.ground+1.03:.79,ember?-98.1:-84.7)
    profile.push(rand(0,TAU),rand(0,1),rand(.33,1),ember?1:0)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('profile',new T.Float32BufferAttribute(profile,4))
  const mat=new T.ShaderMaterial({...soft,uniforms:{time:clock,splash},vertexShader:`
    uniform float time,splash;
    attribute vec4 profile;
    varying vec4 light;
    void main(){
      float a=profile.x,r=profile.z;
      vec3 p=position;
      if(profile.w>.5){
        float f=fract(profile.y+time*(.33+.26*r));
        float w=.13+.16*r+f*.24;
        float spin=a+2.2*f+.4*sin(13.*f+a);
        p+=vec3(cos(spin)*w+f*f*1.06,f*(1.4+2.12*r),sin(spin)*w);
        light=vec4(1.,.42+.33*(1.-f),.09,(1.-smoothstep(.11,.97,f))*smoothstep(0.,.1,f));
      }else{
        float f=fract(profile.y+time*(.96+.94*r));
        float surge=pow(.53+.46*sin(time*9.2+a*.16),2.);
        p+=vec3(sign(cos(a))*(1.13+f*r*1.23),4.*f*(1.-f)*(.19+.81*surge)*r,sin(a)*(.73+f*.63));
        light=vec4(.61,.86,1.,splash*sin(3.14159*f)*(.24+surge*.64));
      }
      vec4 eye=modelViewMatrix*vec4(p,1.);
      light.a*=smoothstep(.79,2.,-eye.z)*(1.-smoothstep(16.,34.,-eye.z));
      gl_PointSize=clamp(81.*r/max(.1,-eye.z),1.62,14.);
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`
    varying vec4 light;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float d=dot(p,p);
      gl_FragColor=vec4(light.rgb,light.a*(1.34*exp(-110.*d)+.45*exp(-16.*d)));
    }`})
  const dust=new T.Points(geo,mat)
  dust.renderOrder=5;dust.layers.set(1);dust.name='水车飞沫与篝火余烬';scene.add(dust)
  return (_,c,state)=>{
    dust.visible=c.position.z< -50&&c.position.z> -135
    splash.value=state.photo===4||state.stage>2?1:state.stage===2?T.MathUtils.smoothstep(state.age,0,.75):0
  }
}

// 临近崖边的水雾先向外散开，再被谷风卷到高处。沿下游衰减，避免遮住台阶。
function spray():Tick{
  const rand=sequence(7031)
  const origins:number[][]=[],offset:number[]=[]
  for(const [x,h,z,width] of [[10,31,-183,8.59],[-15,6,-139,5.31],[43,31,-161.9,3.37],[25.3,31,-162.3,2.64],[28,8,-130,1.87]]){
    for(let i=0;i<18;i++){
      origins.push([x+rand(-.47,.47)*width,h+rand(-4,1.8),z+rand(.28,1.3),rand(2.53,5.21)])
      offset.push(rand(0,TAU),rand(.12,.27))
    }
  }
  const geo=new T.PlaneGeometry(1,1)
  geo.setAttribute('offset',new T.InstancedBufferAttribute(new Float32Array(offset),2))
  const shader=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:clock},vertexShader:`
    attribute vec2 offset;
    uniform float time;
    varying vec3 mist;
    void main(){
      vec3 p=instanceMatrix[3].xyz;
      float t=fract(offset.x+time*offset.y);
      p+=vec3(1.45*t*sin(4.*offset.x),2.39*t*t,t*1.96);
      vec4 eye=viewMatrix*vec4(p,1.);
      float d=-eye.z;
      float alpha=sin(t*3.14159)*smoothstep(2.,8.,d)*(1.-smoothstep(45.,93.,d));
      mist=vec3(uv-.5,alpha);
      eye.xy+=position.xy*instanceMatrix[0].x*(.42+t);
      gl_Position=projectionMatrix*eye;
    }`,fragmentShader:`
    varying vec3 mist;
    void main(){
      float h=max(0.,1.-4.*dot(mist.xy,mist.xy));
      gl_FragColor=vec4(.69,.85,.99,.21*h*h*mist.z);
    }`})
  const foam=batch('飞瀑水雾',geo,shader,origins,2)
  return (_,c)=>{foam.visible=c.position.z< -42}
}

export function buildEffects():Tick{
  const systems=[moonlight(),fallingBlossoms(),lanterns(),offerings(),villageDust(),spray()]
  return (time,camera,state)=>{
    clock.value=time
    for(const update of systems)update(time,camera,state)
  }
}
