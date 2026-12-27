import * as T from 'three'
import {V,player,summitKit,sin,cos,smooth} from './world'
import {aura,piece} from './land'

// 每次模拟采样剑首的真实空间位置，以免丝带在弯道内外错位。
const history:{p:T.Vector3,right:T.Vector3,t:number}[]=[]
const hilt=new V(),right=new V()
let bladeScale=0
export function traceSword(time:number,age:number,duration:number){
  if(age<0){history.length=0;bladeScale=0;return}
  bladeScale=smooth(age,.21,.61)*smooth(duration-age,.16,.55)
  hilt.set(0,-.062,1.178*bladeScale).applyQuaternion(player.quaternion).add(player.position)
  right.set(1,0,0).applyQuaternion(player.quaternion)
  if(age<.235||duration-age<.18)history.length=0
  else{
    if(!history.length||time-history[0].t>1/80)history.unshift({p:hilt.clone(),right:right.clone(),t:time})
    while(history.length>56||time-history[history.length-1].t>.83)history.pop()
  }
}
export function buildSword(parent:T.Group){
  const sword=piece(parent,summitKit,'FlyingSword',0,0,0)
  const flame=aura(parent,0,0,0,1.31,0x85ffd8,.59)
  const lift=aura(parent,0,0,0,2.4,0x8beaff,.56)
  const geometry=new T.BufferGeometry()
  const v=new T.BufferAttribute(new Float32Array(56*3*2*3),3)
  const uv=new T.BufferAttribute(new Float32Array(v.count*2),2)
  const index=[]
  for(let row=0;row<55;row++)for(let lane=0;lane<3;lane++){
    const a=6*row+2*lane
    index.push(a,a+1,a+6,a+1,a+7,a+6)
  }
  geometry.setIndex(index)
  geometry.setAttribute('position',v);geometry.setAttribute('uv',uv)
  const mat=new T.ShaderMaterial({depthWrite:false,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{strength:{value:0}},
    vertexShader:`varying vec2 st;
    void main(){st=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform float strength;
    void main(){
      float x=abs(2.*st.x-1.);
      float a=(.52*exp(-8.*x*x)+.85*exp(-238.*x*x))*pow(max(0.,1.-st.y),1.47);
      gl_FragColor=vec4(mix(vec3(.24,1.,.84),vec3(.17,.48,1.),st.y),a*strength);
    }`})
  const trails=new T.Mesh(geometry,mat)
  trails.frustumCulled=false;trails.renderOrder=4;parent.add(trails)
  return (t:number,visible:boolean)=>{
    sword.visible=flame.visible=lift.visible=visible&&bladeScale>0
    trails.visible=visible&&history.length>=2
    if(!visible)return
    sword.position.set(0,-.058,0).applyQuaternion(player.quaternion).add(player.position)
    sword.quaternion.copy(player.quaternion)
    sword.scale.set(.9*bladeScale,.83*bladeScale,.665*bladeScale)
    flame.position.copy(hilt)
    lift.position.copy(sword.position)
    lift.material.opacity=bladeScale*(.20+.42*sin(bladeScale*Math.PI))
    flame.material.opacity=bladeScale*(.66+.13*sin(t*7))
    if(!trails.visible)return
    mat.uniforms.strength.value=bladeScale
    for(let j=0;j<history.length;j++){
      const sample=history[j]
      const f=(t-sample.t)/.84
      for(let k=0;k<3;k++){
        const amp=k===1?.108:.059
        for(const edge of [0,1]){
          const i=j*6+k*2+edge
          const off=(k-1)*(.039+.223*f)+.17*f*sin(f*9+t*3+k*2.42)+(edge-.5)*amp*(2.7+2*f)
          const pos=j===0?hilt:sample.p
          v.setXYZ(i,pos.x+sample.right.x*off,pos.y+sample.right.y*off+f*.14*cos(k*2.6+t*4+f*11),pos.z+sample.right.z*off)
          uv.setXY(i,edge,f)
        }
      }
    }
    geometry.setDrawRange(0,(history.length-1)*18)
    v.needsUpdate=true;uv.needsUpdate=true
  }
}
