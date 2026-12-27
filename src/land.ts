import * as T from 'three'
import {data,scene,V,TAU,rand,sin,cos,materials,grove,meshByName,Scatter,coord,uniformTime,textures} from './world'
import {Field,wind} from './garden'
import {halo} from './night'

export function piece(group:T.Group,lib:T.Group,name:string,x:number,h:number,s:number,yaw=0,k=1) {
  const model=lib.getObjectByName(name)
  if(!model)throw Error('缺少 '+name)
  const child=model.clone()
  child.position.set(x,h,-s);child.rotation.y=yaw;child.scale.setScalar(k)
  group.add(child)
  return child
}
// 同一类建筑合并绘制，保留活动部件的独立局部轴。
export function copies(group:T.Group,lib:T.Group,name:string,places:number[][],shadow=true){
  const src=lib.getObjectByName(name)!
  for(const child of src.children){
    if(!(child instanceof T.Mesh))continue
    const inst=new T.InstancedMesh(child.geometry,child.material,places.length)
    const o=new T.Object3D()
    places.forEach(([x,h,s,angle=0,k=1],i)=>{
      o.position.set(x,h,-s);o.rotation.y=angle;o.scale.setScalar(k);o.updateMatrix()
      inst.setMatrixAt(i,o.matrix)
    })
    inst.castShadow=shadow&&child.castShadow
    inst.receiveShadow=true
    group.add(inst)
  }
}
export function grid(group:T.Group,n:number,m:number,mat:T.Material,sample:(a:number,b:number)=>number[],color=false) {
  const v=[],uv=[],i=[],c=[]
  for(let j=0;j<=m;j++)for(let k=0;k<=n;k++){
    const [x,y,z,u,w,t=1]=sample(k/n,j/m)
    v.push(x,y,z);uv.push(u,w);c.push(t,t,t)
    const a=j*(n+1)+k
    if(j<m&&k<n)i.push(a,a+1,a+n+1,a+n+1,a+1,a+n+2)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(color)g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.setIndex(i);g.computeVertexNormals()
  const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;group.add(mesh)
  return mesh
}
const cube=new T.BoxGeometry()
export function block(group:T.Group,mat:T.Material,x:number,y:number,s:number,w:number,h:number,d:number,turn=0){
  const obj=new T.Mesh(cube,mat)
  obj.position.set(x,y,-s);obj.scale.set(w,h,d);obj.rotation.y=turn
  obj.castShadow=true;obj.receiveShadow=true;group.add(obj)
  return obj
}
export function tube(group:T.Group,mat:T.Material,points:T.Vector3[],radius:number,sides=6){
  const curve=new T.CatmullRomCurve3(points)
  const mesh=new T.Mesh(new T.TubeGeometry(curve,Math.max(10,points.length*2),radius,sides,false),mat)
  group.add(mesh);return mesh
}
export function addScatter(parent:T.Group,batch:Scatter,shadow=false){
  const inst=batch.add(shadow)
  parent.add(inst)
  return inst
}
export function rocks(){return new Scatter(meshByName(grove,'Boulder').geometry,materials.stone)}
export function aura(group:T.Group,x:number,y:number,s:number,size:number,tint:number,intensity:number){
  const obj=halo(new V(x,y,-s),size,tint,intensity)
  group.add(obj)
  return obj
}
export function pollen(group:T.Group,sites:number[][],amount:number,tint:number,size:number){
  const coords=[],freq=[]
  for(let i=0;i<amount;i++){
    const [x,h,s,w,dy]=sites[i%sites.length]
    coords.push(x+rand(-w,w),h+rand(0,dy),-s+rand(-w,w))
    freq.push(rand(0,6.28),rand(.67,1.47))
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setAttribute('phase',new T.Float32BufferAttribute(freq,2))
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:uniformTime,tint:{value:new T.Color(tint)},size:{value:size}},
    vertexShader:`attribute vec2 phase;uniform float time,size;varying float v;
      void main(){
        float a=phase.x+phase.y*time*.77;
        vec4 p=modelViewMatrix*vec4(position+vec3(sin(a),sin(a*.93+phase.x),cos(a*1.21))*.48,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(size*phase.y/-p.z,2.,27.);
        v=pow(.51+.49*sin(1.9*a+phase.x*13.),2.)*smoothstep(.8,3.,-p.z);
      }`,
    fragmentShader:`varying float v;uniform vec3 tint;void main(){
      float r=length(gl_PointCoord-.5);
      gl_FragColor=vec4(tint*(.58*exp(-22.*r*r)+2.7*exp(-191.*r*r)),v);
    }`})
  const mesh=new T.Points(geo,m);mesh.renderOrder=5;group.add(mesh)
  return mesh
}

// 叶脉与叶片两侧分开计算法线，弯曲的主茎带出对生细叶和穗尖。
export function reeds(parent:T.Group,spots:number[][],pale=false){
  const leaves=new Field()
  for(let j=0;j<8;j++){
    const a=j*2.4, r=rand(.18,.41)
    const axis=new V(sin(a),0,cos(a)),side=new V(cos(a),0,-sin(a))
    const height=rand(.38,.81)
    const pos=(f:number)=>axis.clone().multiplyScalar(f*r).setY(height*(1.6*f-.81*f*f))
    for(let k=1;k<=7;k++){
      const u=k/8,v=pos(u),d=side.clone().multiplyScalar(.13*(1-.64*u))
      for(const s of [-1,1]){
        const tip=d.clone().multiplyScalar(s).addScaledVector(axis,.083).setY(.056-u*.036)
        leaves.leaf(v,tip,.015*(1.32-u*.61),new T.Color(.058+.038*u,.21+.14*u,.12+.044*u))
      }
    }
    leaves.leaf(new V(),pos(1),.012,new T.Color(.17,.35,.108))
  }
  const geo=leaves.geo();geo.computeVertexNormals()
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  wind(mat,.014)
  const plants=new Scatter(geo,mat)
  const buds=new Scatter(new T.SphereGeometry(.018,5,4),new T.MeshBasicMaterial({color:pale?0xe2ffff:0xe4bef4}))
  for(const [x,h,s,k] of spots){
    plants.push(x,h,-s,k,k,k,rand(0,TAU))
    if(rand()>.6)for(let j=0;j<6;j++)buds.push(x+rand(-.107,.107),h+k*rand(.24,.48),-s+rand(-.11,.11),k,k*1.4,k)
  }
  for(const obj of [addScatter(parent,plants),addScatter(parent,buds)]){
    obj.layers.set(1);obj.userData.range=26
  }
}
export function pine(group:T.Group,sites:number[][]) {
  const bark=new Scatter(meshByName(grove,'Peach2_bark').geometry,materials.bark)
  const c=new Field()
  for(const tip of data.trees[2]){
    const base=coord(tip)
    for(let j=0;j<15;j++){
      const a=rand(0,TAU)
      const start=base.clone().add(new V(rand(-.58,.58),rand(-.42,.36),rand(-.62,.62)))
      const color=new T.Color(.052,.186,.091).multiplyScalar(rand(.47,1.28))
      c.leaf(start,new V(cos(a)*.51,rand(-.45,.44),sin(a)*.51),rand(.046,.154),color)
    }
  }
  const g=c.geo();g.computeVertexNormals()
  const f=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  wind(f,.031)
  const crown=new Scatter(g,f)
  for(const [x,y,s,k] of sites){
    const a=rand(0,TAU)
    bark.push(x,y,-s,k,k,k,a);crown.push(x,y,-s,k,k,k,a)
  }
  addScatter(group,bark,true);addScatter(group,crown).userData.range=118
  return crown
}


// 叠加旋转的阵纹，每一笔都在同一透明面上绘制，避免透明排序闪烁。
export function glyph(parent:T.Group,radius:number,tint:number){
  const tex=document.createElement('canvas')
  tex.width=tex.height=512
  const ctx=tex.getContext('2d')!
  ctx.translate(256,256);ctx.strokeStyle='#fff';ctx.lineWidth=2.3
  const circle=(r:number)=>{ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke()}
  for(const r of [55,63,136,164,175,206,210,237])circle(r)
  for(let i=0;i<48;i++){
    ctx.rotate(TAU/48)
    ctx.beginPath();ctx.moveTo(0,212);ctx.lineTo(0,i%4===0?247:226);ctx.stroke()
    if(i%6===0){
      ctx.beginPath();ctx.moveTo(0,58);ctx.quadraticCurveTo(62,87,0,163)
      ctx.quadraticCurveTo(-62,87,0,58);ctx.stroke()
      for(let j=0;j<3;j++){
        ctx.beginPath();ctx.moveTo(-26,181+8*j);ctx.lineTo((i+j)%3===0?26:-4,181+8*j)
        ctx.moveTo(4,181+8*j);ctx.lineTo(26,181+8*j);ctx.stroke()
      }
    }
  }
  const m=new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),color:tint,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  const ring=new T.Mesh(new T.PlaneGeometry(radius*2,radius*2),m)
  ring.renderOrder=3
  parent.add(ring)
  return ring
}
export function signboard(parent:T.Group,text:string,p:T.Vector3,w:number,h:number){
  const canvas=document.createElement('canvas')
  const vertical=h>w
  canvas.width=vertical?256:768;canvas.height=vertical?768:256
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#183642';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.lineWidth=5;ctx.strokeStyle='#dab073';ctx.strokeRect(7,7,canvas.width-14,canvas.height-14)
  ctx.lineWidth=2;ctx.strokeRect(17,17,canvas.width-34,canvas.height-34)
  ctx.font='bold 153px KaiTi,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffe2a3'
  Array.from(text).forEach((c,i)=>ctx.fillText(c,vertical?128:60+648*(i+.5)/text.length,vertical?62+648*(i+.5)/text.length:128))
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
  plane.position.copy(p);parent.add(plane)
  return plane
}
export function stream(parent:T.Group,x:number,h:number,s:number,w:number,length:number,vertical:boolean){
  const mat=new T.ShaderMaterial({transparent:vertical,side:T.DoubleSide,depthWrite:!vertical,
    uniforms:{t:uniformTime,flow:{value:0},fall:{value:vertical},detail:{value:textures.rockN}},
    vertexShader:`varying vec2 v;varying float depth;void main(){v=uv;vec4 p=modelViewMatrix*vec4(position,1.);depth=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform sampler2D detail;uniform float t,flow;uniform bool fall;varying vec2 v;varying float depth;
    void main(){
      vec2 p=v*vec2(2.,fall?1.4:4.);
      float m=texture2D(detail,vec2(p.x,p.y*.43+t*.36)).r;
      float n=texture2D(detail,vec2(p.x*2.5+m*.039,p.y*.57+t*.47)).g;
      float w=texture2D(detail,v*vec2(.43,.8)+vec2(.02*t,.12*t)).b;
      float a=.5+.5*sin(v.x*143.+m*2.1+t);
      float edge=smoothstep(.0,.15,min(v.x,1.-v.x));
      vec3 col;
      if(fall){
        float current=clamp((m+n-.88)*1.23+.26*a+.17*pow(1.-v.y,4.),0.,1.);
        edge*=smoothstep(0.,.084,1.-v.y+.029*n)*smoothstep(.0,.27,v.y);
        col=mix(vec3(.045,.17,.34),vec3(.66,.9,1.),current);
      }else{
        float rip=sin(v.y*216.+t*2.65+flow*17.+12.*m+sin(55.*v.x-t));
        col=mix(vec3(.005,.039,.071),vec3(.039,.18,.32),.35+.25*rip+.25*w);
        col+=vec3(.26,.56,.75)*smoothstep(.47,.62,n*m)*edge;
        vec2 moon=(v-vec2(.5,.57))*vec2(1.,3.85);
        moon.x+=.027*rip+.03*(n-.5);
        col+=vec3(.83,.86,.62)*exp(-135.*dot(moon,moon))*(.52+.5*rip);
        col+=vec3(.07,.26,.29)*smoothstep(.54,.86,a)*(1.-edge);
      }
      col=mix(col,vec3(.063,.181,.33),smoothstep(35.,108.,depth));
      gl_FragColor=vec4(col,fall?edge*(.48+.5*w):1.);
      #include <colorspace_fragment>
    }`})
  const sheet=new T.PlaneGeometry(w,length,vertical?24:1,vertical?44:1)
  if(vertical){
    const p=sheet.attributes.position
    for(let i=0;i<p.count;i++){
      const f=.5+p.getY(i)/length
      p.setZ(i,.25*sin(2.5*f+p.getX(i)*1.25)+.51*(1-f)-1.09*f**24)
      p.setX(i,p.getX(i)*(1+.17*(1-f)**3))
    }
  }
  const plane=new T.Mesh(sheet,mat)
  if(!vertical)plane.rotation.x=-Math.PI/2
  plane.position.set(x,h,-s)
  parent.add(plane);return plane
}
