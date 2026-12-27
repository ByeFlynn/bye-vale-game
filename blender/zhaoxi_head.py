"""照溪头颈与发束的参数化网格。内部以毫米塑形，写入骨架前转换成米。"""
import bpy
import bisect
import math
from mathutils import Vector as V
from math import cos, sin, exp, sqrt, pi, tau

def sat(x):
    return min(1., max(0., x))

def ease(a,b,t):
    f=sat((t-a)/(b-a))
    return f*f*(3-2*f)

def mix(a,b,t):
    return a+(b-a)*t

def cubic(a,b,c,d,t):
    return b + .5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*b-3*c+d-a)))

def path(points,u):
    f=sat(u)*(len(points)-1)
    k=min(int(f),len(points)-2)
    return cubic(points[max(k-1,0)], points[k], points[k+1], points[min(k+2,len(points)-1)],f-k)

def linear(hexcode):
    return V(tuple((int(hexcode[i:i+2],16)/255)**2.2 for i in [0,2,4]))

def profile(nodes,z):
    k=min(len(nodes)-2,max(0,bisect.bisect_right([a[0] for a in nodes],z)-1))
    a,b,c,d=nodes[max(0,k-1)],nodes[k],nodes[k+1],nodes[min(len(nodes)-1,k+2)]
    t=sat((z-b[0])/(c[0]-b[0]))
    t2=t*t
    return [mix(b[i],c[i],t2*(3-2*t))+(c[0]-b[0])*(t*(1-t)**2*(c[i]-a[i])/(c[0]-a[0])-t2*(1-t)*(d[i]-b[i])/(d[0]-b[0])) for i in range(1,len(a))]

# 将可调材质参数保留在节点中，局部妆色和发丝深浅存到顶点色。
def material(name,rough=.58,metal=0):
    name="ZX_"+name
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=(1,1,1,1)
    bs.inputs["Roughness"].default_value=rough
    bs.inputs["Metallic"].default_value=metal
    col=m.node_tree.nodes.new("ShaderNodeVertexColor")
    col.layer_name="Color"
    col.location=(-420,260)
    m.node_tree.links.new(col.outputs["Color"],bs.inputs["Base Color"])
    return m

class Batch:
    def __init__(self,name,mat):
        self.name=name
        self.mat=mat
        self.verts=[]
        self.colors=[]
        self.faces=[]
        self.weights=[]
    def grid(self,n,k,fn,wrap=False,flip=False,cap=False):
        off=len(self.verts)
        for i in range(k+1):
            u=i/k
            for j in range(n):
                v=j/n if wrap else j/(n-1)
                p,c,w=fn(u,v)
                self.verts.append(V(p)*.001)
                self.colors.append(tuple(c)+(1,))
                self.weights.append(w)
                if i<k and (j<n-1 or wrap):
                    a=off+i*n+j
                    b=off+i*n+(j+1)%n
                    face=(a,b,b+n,a+n)
                    self.faces.append(face[::-1] if flip else face)
        if wrap and cap:
            for i in [0,k]:
                face=[off+n*i+j for j in range(n)]
                self.faces.append(face[::-1] if ((i==0)!=flip) else face)
    def ball(self,p,r,c,n=12,k=7,w='Head',turn=0):
        center=V(p)
        def sp(u,v):
            a,b=(u-.5)*3.10,v*tau
            x,y,z=r[0]*cos(a)*cos(b),r[1]*cos(a)*sin(b),r[2]*sin(a)
            q=V((cos(turn)*x+sin(turn)*z,y,cos(turn)*z-sin(turn)*x))
            return center+q,c,w
        self.grid(n,k,sp,True,False,True)
    def curve(self,points,widths,color,depth=1,n=6,k=20,axis=(1,0,0),binding='Head',variation=0):
        points=list(map(V,points))
        last=V(axis).normalized()
        centers=[]
        # 平行移动局部截面，避免发束在快速转向处翻面。
        for j in range(k+1):
            u=j/k
            p=path(points,u)
            tangent=(path(points,u+.0005)-path(points,u-.0005)).normalized()
            if abs(last.dot(tangent))>.995:
                last=V((0,1,0)) if abs(tangent.y)<.93 else V((0,0,1))
            up=tangent.cross(last).normalized()
            last=up.cross(tangent).normalized()
            size=max(.016,path(widths,u))
            centers.append((p,last*size,up*depth*size))
        def circ(u,v):
            p,w,h=centers[round(k*u)]
            q=p+w*cos(v*tau)+h*sin(v*tau)
            c=color*(1-variation*.6+variation*(.5+.5*sin(tau*v*3+.39*u)))
            return q,c,binding(u) if callable(binding) else binding
        self.grid(n,k,circ,True,False,True)
    def finish(self):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts,[],self.faces)
        mesh.update()
        mesh.materials.append(self.mat)
        color=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
        color.data.foreach_set('color',[j for c in self.colors for j in c])
        mesh.color_attributes.active_color=color
        mesh.polygons.foreach_set("use_smooth",[True]*len(mesh.polygons))
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        # 按权重分批写入，便于在权重绘制界面检查发尾和颈线。
        by={}
        for idx,w in enumerate(self.weights):
            if isinstance(w,str):w={w:1.}
            for bone,f in w.items():
                if f>0:by.setdefault(bone,{}).setdefault(round(f,6),[]).append(idx)
        for bone,table in by.items():
            group=obj.vertex_groups.new(name=bone)
            for f,index in table.items():group.add(index,f,'REPLACE')
        return obj

# 鼻翼、颧骨、眉骨、面颊和口轮匝肌在同一张连续面网格上塑形。
# 额头经颧弓缓缓过渡到下颌，鼻尖和下唇以下的起伏保持柔和。
FACE=[
 (1485,2,69,66),(1486.6,10.5,75,47),(1491,19.5,80,24),(1500,31.8,83.2,1),
 (1510,42.6,84,-21),(1521,50.8,84.8,-43),(1536,59.2,85.8,-64),
 (1553,65.6,86.5,-79),(1570,69.8,87.6,-89),(1584,72.2,87.9,-94),
 (1603,74.1,89.2,-96),(1622,74.9,89,-95),(1640,74,84.4,-91),
 (1658,68,76,-85),(1675,59,63,-72),(1691,43,41,-52),(1701,22,18,-29),(1705,1,-5,-7)]
def gauss(x,z,a,b,w,h):
    return exp(-((x-a)/w)**2-((z-b)/h)**2)

# 以内外眼角为支点。内侧逐渐打开，睑峰稍稍偏向瞳孔中心。
EYE_X=14.25
EYE_W=35.45
def lids(t):
    arch=max(.0005,sin(pi*t))**.88
    base=1585.67+2.28*t
    return base+arch*(7.51+1.66*(.5-t)),base-arch*(4.84+1.03*(t-.5))

def under_eye(x,z):
    # 以下睑的局部距离计算卧蚕，内眼角与外眼角都渐隐。
    t=sat((x-EYE_X)/EYE_W)
    weight=sin(pi*t)**.86
    h=lids(t)[1]-z
    ridge=weight*exp(-((h-2.78)/2.46)**2)
    hollow=weight*exp(-((h-5.95)/2.10)**2)
    return ridge,hollow

def front(x,z,pr=None):
    r,f,b=pr if pr is not None else profile(FACE,z)
    q=abs(x)
    t=sat(q/r)
    y=(f+b)*.5+(f-b)*.5*sqrt(max(0,1-t*t))*(1+.31*t*t)
    # 鼻背从眉心向下收窄，鼻翼在鼻尖两侧平缓退入面颊。
    y+=8.56*gauss(q,z,0,1574,10.8,28)
    y+=13.25*gauss(q,z,0,1552.2,9.5,9.2)
    y+=5.43*gauss(q,z,9.8,1549.1,5.45,5.92)
    y-=.55*gauss(q,z,14.5,1549,2.96,5.23)
    y+=2.21*gauss(q,z,0,1546.1,4.42,6.22)
    y-=1.31*gauss(q,z,6.78,1545.8,3.31,2.2)
    y+=.49*gauss(q,z,3.3,1539,2.02,5.26)
    # 眉弓略展平，眼窝浅收，眼轮匝肌与面颊共用连续网格。
    y-=4.22*gauss(q,z,31,1588,22.5,12.9)
    y+=2.11*gauss(q,z,32,1587,13.6,7.8)
    y+=1.21*gauss(q,z,33,1604,26,9)
    ridge,hollow=under_eye(q,z)
    y+=.54*ridge-.15*hollow
    y+=2.85*gauss(q,z,41,1562,22.8,20.9)
    y+=2.9*gauss(q,z,0,1529,19,12)
    y+=1.18*gauss(q,z,0,1502,17,9.7)
    y-=.4*gauss(q,z,1,1516,12.5,4.2)
    y-=.53*gauss(q,z,20.6,1529.4,4.8,3.6)
    return y

def complexion(x,z):
    base=linear('ffceb9')
    x=abs(x)
    # 腮红由颧骨向外上方晕染，鼻侧和下眼睑留出一圈干净的亮面。
    bloom=gauss(x,z-.22*(x-42),42,1563,22.5,15.1)
    base=base.lerp(linear('ff92a0'),.441*bloom+.068*gauss(x,z,44,1565,33,22))
    base=base.lerp(linear('fa989f'),.34*gauss(x,z,3,1549,12,10))
    hue=linear('b76371')
    base=base.lerp(hue,.47*gauss(x,z,32,1593,24,8.72)+.29*gauss(x,z,49,1588,12,7)+.22*gauss(x,z,31,1581,17,3.4))
    ridge,hollow=under_eye(x,z)
    base=base.lerp(linear('ffdfcc'),.205*ridge)
    base=base.lerp(linear('b96568'),.26*hollow)
    # 内外眦有些暖色，眼线与肤色之间以浅玫瑰色过渡。
    if EYE_X<x<EYE_X+EYE_W:
        t=(x-EYE_X)/EYE_W
        up,lo=lids(t)
        shadow=(.39*exp(-((z-lo+.86)/1.61)**2)+.34*exp(-((z-up-.61)/2.24)**2))*sin(pi*t)**.41
        base=base.lerp(linear('a05254'),shadow)
    base=base.lerp(linear('b87077'),.16*gauss(x,z,23,1598,20,11)+.14*gauss(x,z,11,1599,9,18))
    base=base.lerp(hue,.52*gauss(x,z,6.7,1546,6,1.68)+.19*gauss(x,z,1,1527,21,6))
    base=base.lerp(hue,.27*gauss(x,z,2,1518,14,3.52)+.25*gauss(x,z,20.5,1529,5,2.4)+.15*gauss(x,z,13,1577,6,17))
    base=base.lerp(linear('ffe8df'),.36*gauss(x,z,0,1567,5,18)+.165*gauss(x,z,27,1571,12,6))
    return base*(1-.085*gauss(x,z,51,1523,16,15)-.27*gauss(x,z,31,1651,59,18)-.126*gauss(x,z,58,1613,12,29))

def skull(skin):
    # 鼻底和眼窝细分，头部后侧减面。
    heights=list(range(1485,1517,2))+list(range(1517,1569))+[1569+j*.75 for j in range(50)]+list(range(1607,1630,2))+list(range(1630,1698,5))+[1701,1705]
    angles=[pi/2*math.copysign(abs(j/56)**1.24,j) for j in range(-56,57)]+[pi/2+pi*j/18 for j in range(1,18)]
    profiles=[profile(FACE,z) for z in heights]
    def face(u,v):
        i=round(u*(len(heights)-1))
        z=heights[i];a=angles[round(v*len(angles))]
        r,f,b=profiles[i]
        x=r*sin(a)
        if cos(a)>=0:
            y=front(x,z,profiles[i])
            tint=complexion(x,z)
        else:
            y=(f+b)*.5+(f-b)*.5*cos(a)*(1+.1*sin(a)**2)
            tint=linear('efbfa8')
        return (x,y,z),tint,'Head'
    skin.grid(len(angles),len(heights)-1,face,True,True,True)
    neck=[(1305,82,-58,104),(1330,79,-57,93),(1358,67,-54,79),(1374,58,-53,65),(1397,49,-49,54),(1424,41,-47,43),(1454,38,-45,44),(1483,39,-42,47),(1504,42,-45,54),(1531,51,-51,58)]
    def throat(u,v):
        z=mix(1305,1531,u)
        r,back,f=profile(neck,z)
        a=tau*v
        x=sin(a)*r
        y=(f+back)*.5+(f-back)*.5*cos(a)
        w=ease(1454,1522,z)
        chest=1-ease(1369,1419,z)
        return (x,y,z),linear('f6c6b3')*(1-.265*ease(1424,1491,z)-.13*chest),{'Chest':chest,'Neck':1-w-chest,'Head':w}
    skin.grid(36,27,throat,True,True,True)
    for s in [-1,1]:
        skin.ball((74*s,1,1564),(10,14,25),linear('ebae90'),14,11)
        skin.ball((76*s,5,1564),(9,12,18),linear('cd8276'),12,7)
        skin.ball((76*s,6,1547),(7,8,9),linear('f5b89f'),10,6)
        skin.curve([(s*x,y,z) for x,y,z in [(77,13,1559),(81,12,1572),(81,7,1581),(80,-1,1584),(81,-7,1576),(80,-10,1562),(79,0,1546)]],[1,2.5,3.2,2.6,1.4],linear('f2bd9f'),1,5,13)


def makeup(skin,eyes,pupil):
    skin.blink={}
    skin.lash={}
    skin.lid_target={}
    for s in [-1,1]:
        def socket(x,z,off=.55):
            return (s*x,front(x,z)+off,z)
        def cornea(t,h):
            x=EYE_X+t*EYE_W
            up,lo=lids(t)
            z=mix(lo,up,h)
            depth=.68+sin(pi*t)*(1.28+.76*sin(h*pi))
            return socket(x,z,depth)
        def white(u,t):
            tint=linear('f4e1dd').lerp(linear('b6676d'),.98*abs(2*t-1)**2.62)
            tint*=.919-.59*ease(.45,1,u)-.23*(1-ease(0,.22,u))
            return cornea(t,u),tint,'Head'
        eyes.grid(43,14,white,False,s>0)
        # 虹膜沿上下睑缘裁切，角膜上的主光和微小反射，共用一个主光方向。
        cx,cz=31.21,1588.87
        def iris(u,t):
            x=cx+13.99*(t-.5)
            f=(x-EYE_X)/EYE_W
            up,lo=lids(f)
            d=sqrt(max(.001,1-(t*2-1)**2))*7.01
            z=mix(max(lo,cz-d),min(up,cz+d),u)
            r=math.hypot(x-cx,z-cz)
            a=math.atan2(z-cz,x-cx)
            # 虹膜外沿压深，棕色辐射纹在瞳孔下缘接一小片角膜反光。
            tint=linear('ad644e').lerp(linear('241422'),ease(1583.3,1590.4,z))
            tint*=1+.137*sin(33*a+.5*r)+.087*sin(22*a-1.2*r)+.065*sin(47*a)
            tint=tint.lerp(linear('25151d'),ease(5.63,6.96,r))
            tint=tint.lerp(linear('140f1b'),1-ease(3.35,4.17,r))
            tint*=1-.42*ease(1590,1594,z)
            p=V(cornea(f,(z-lo)/(up-lo)))+V((0,.29,0))
            return p,tint,'Head'
        pupil.grid(57,25,iris,False,s>0)
        for x,z,r,color in [(cx+2.13*s,1591.16,1.14,'fffdf7'),(cx-3.43*s,1586.04,.49,'ffdfcb'),(cx+3.94*s,1590.61,.32,'ffeff8')]:
            f=(x-EYE_X)/EYE_W
            up,lo=lids(f)
            p=V(cornea(f,(z-lo)/(up-lo)))+V((0,.44,0))
            eyes.ball(p,(r,r*.16,r*.9),linear(color),12,6)
        # 眼睑在睁眼时贴合睑缘，闭眼时从两边滑过虹膜。睑缘在角膜前方相遇，避免把瞳孔压扁。
        for side in [0,1]:
            def lid(u,t):
                x=EYE_X+t*EYE_W
                up,lo=lids(t)
                edge=lo if side else up
                bow=sin(pi*t)
                margin=(-.18-.21*bow) if side else (.45+.86*bow)
                a=edge+margin*(1-u)
                b=mix(edge+margin,mix(lo,up,.176 if side else .164),u)
                dep=.69+1.24*bow
                if not side:
                    dep-=(.87+1.27*bow)*(1-u)**6
                skin.lid_target[len(skin.verts)]=V(socket(x,b,dep+(.05 if side else .54)*bow*sin(pi*u)+.14))*.001
                tint=complexion(x,edge+margin).lerp(complexion(x,edge+(-2.2 if side else 2.18)),ease(0,.28,u))
                tint=tint.lerp(linear('a24f52'),(.27 if side else .34)*u**3)
                return socket(x,a,dep),tint,'Head'
            skin.grid(49,10,lid,False,(s>0)==bool(side))
            pts=[]
            crease=[]
            roll=[]
            for j in range(21):
                t=j/20
                x=EYE_X+t*EYE_W
                z=lids(t)[side]
                pts.append(socket(x,z,.91+1.24*sin(pi*t)))
                crease.append(socket(x,z+1.72+1.65*sin(pi*t),.54))
                roll.append(socket(x,z-.75,.40+.58*sin(pi*t)))
            first=len(skin.verts)
            if side==0:
                pts+=[socket(51.43,1588.51,.92),socket(52.96,1589.66,.46)]
                skin.curve(pts,[.06,.43,.74,.86,1.09,1.13,.035],linear('2b141f'),.84,8,40,(0,0,1))
                # 睫毛从根部向前翻下，外眼角的睫毛保留较大的横向延展。
                for j in range(21):
                    t=.237+.036*j+.008*sin(1.8*j)
                    x=EYE_X+t*EYE_W
                    z=lids(t)[0]+.26
                    w=(.52+.57*sin(j*pi/24))*(1+.12*cos(j*2.33))
                    start=len(skin.verts)
                    drift=4.32*t**2-.17+.3*sin(j*2.3)
                    skin.curve([socket(x,z,.97+1.21*sin(pi*t)),socket(x+.28*drift,z+.47*w,2.89),socket(x+.63*drift,z+1.9*w,4.42),socket(x+drift,z+3.56*w,5.04)],[.32,.264,.173,.02],linear('28151f'),1,5,7,(0,0,1))
                    for i in range(start,len(skin.verts)):
                        skin.lash[i]=(w,((i-start)//5)/7)
                skin.blink.update(dict.fromkeys(range(first,len(skin.verts)),.83))
                first=len(skin.verts)
                skin.curve(crease,[.034,.19,.35,.28,.015],linear('a05759'),.8,5,24,(0,0,1))
                skin.blink.update(dict.fromkeys(range(first,len(skin.verts)),.164))
            else:
                skin.curve(pts,[.08,.19,.27,.29,.49,.08],linear('964b50'),1,6,30,(0,0,1))
                skin.curve(roll,[.02,.22,.28,.21,.02],linear('eaaa9f'),.77,5,22,(0,0,1))
                for j in range(12):
                    t=.338+j*.055+.006*cos(1.42*j)
                    x=EYE_X+t*EYE_W
                    z=lids(t)[1]
                    skin.curve([socket(x,z,1.13+sin(pi*t)),socket(x+.43*t,z-.64,1.92),socket(x+2.32*t*t-.23,z-1.64-.33*sin(j*2.9),2.12)],[.17,.136,.018],linear('ab6966'),1,4,3,(0,0,1))
                skin.blink.update(dict.fromkeys(range(first,len(skin.verts)),-.17))
        # 眉头散开，眉峰稍向外移，眉尾顺着颞部的体积落下。
        def brow(u,t):
            x=13.05+44.29*t
            base=1602.45+3.86*sin(pi*t*.96)-1.12*t-.56*sin(2*pi*t)
            w=2.68*(1-.28*t)*(.1+.9*ease(-.075,.16,t))*(1-ease(.48,1.034,t))
            z=base+w*(u*2-1)
            fade=.91*(1-ease(.0,.23,t))+.76*abs(2*u-1)**3+.32*ease(.805,1,t)
            c=linear('3c2129').lerp(linear('996864'),sat(fade))
            c=c.lerp(complexion(x,z),.60*abs(2*u-1)**8+.27*(1-ease(.0,.15,t)))
            return socket(x,z,.47+.27*sin(u*pi)),c,'Head'
        skin.grid(38,8,brow,False,s>0)
        for j in range(21):
            t=.007+.038*j+.005*sin(j*4.1)
            line=[V(brow(h,f)[0])+V((0,.29,0)) for h,f in [(0,t),(.52,t+.036+.028*t),(.95,t+.064+.081*t)]]
            skin.curve(line,[.025,.116,.016],linear('61403c'),.79,4,5,(0,0,1))
        skin.curve([socket(3.2,1545.7),socket(5.8,1546.52),socket(8.5,1546.51),socket(10.03,1545.77)],[.06,.34,.39,.03],linear('9c504d'),1,6,13,(0,0,1))
    def lips(u,v):
        x=42.30*(v-.5)
        k=abs(2*v-1)
        root=1526.45+.28*sin(k*2*pi)+2.06*k**3.36
        if u>.5:
            t=(u-.5)*2
            z=root+t*(1-k**1.72)*(4.22+1.54*exp(-((k-.3)/.235)**2))
            y=1.93+(1-k*k)*(1.54*sin(pi*t)-t*1.51)
            tint=linear('ca3a4e').lerp(linear('f18787'),t**1.77)
        else:
            t=(.5-u)*2
            z=root-t*(1-k**1.8)*6.87
            y=1.93+(1-k*k)*(2.58*sin(pi*t)-t*1.5)
            tint=linear('e94866').lerp(linear('f77588'),sin(pi*t))
            tint=tint.lerp(linear('ffe4e1'),(.51+.16*cos(3*x))*gauss(x,t,1.4,.54,7.9,.134))
        tint=tint.lerp(linear('802239'),1-ease(.0,.242,t))
        tint=tint.lerp(linear('f7b5ac'),.90*t**3.4+.25*k**5)
        return (x,front(x,z)+mix(.36,y,1-k**1.98),z),tint,'Head'
    skin.grid(61,26,lips,False,True)

# 上睑带动眼褶和睫毛向下。角膜只向内退让，保持虹膜和瞳孔的纵横比。
def make_blink(obj,part,skin):
    obj.shape_key_add(name='Basis')
    key=obj.shape_key_add(name='Blink')
    if part is skin:
        for i,p in skin.lid_target.items():
            key.data[i].co=p
    indices=skin.blink if part is skin else range(len(part.verts))
    for i in indices:
        x,y,z=part.verts[i]*1000
        t=sat((abs(x)-EYE_X)/EYE_W)
        up,lo=lids(t)
        if part is skin:
            nz=z-(up-lo)*skin.blink[i]
            if i in skin.lash:
                w,h=skin.lash[i]
                nz-=w*(4.68*h*h+1.96*h)
            # 眼褶稍微浮出上睑，睫毛根部随睑缘移动。
            lift=1.33 if skin.blink[i]==.164 else .19
            ny=front(x,nz)+y-front(x,z)+lift*sin(pi*t)
        else:
            nz=z
            ny=y-.52-2.38*sin(pi*t)
        key.data[i].co=V((x,ny,nz))*.001

def scalp(hair):
    base=linear('201e2b')
    # 收发方向使用头骨曲面上的弧线，额侧留出明显中分和两缕鬓发。
    line=[(0,1651),(12,1656),(21,1654),(40,1636),(55,1609),(68,1592),(79,1574),(89,1577),(99,1569),(115,1549),(140,1517),(180,1501)]
    radii=V((87,110,112))
    center=V((0,-7,1606))
    def norm(a):
        h=profile(line,abs(a)*180/pi)[0]
        z=(h-1606)/112
        return V((sin(a)*sqrt(1-z*z),cos(a)*sqrt(1-z*z),z))
    def cap(u,v):
        a=2*pi*(v-.5)
        f=math.acos(norm(a).z)*(.995*(1-u)+.005)
        d=V((sin(a)*sin(f),cos(a)*sin(f),cos(f)))
        shade=.83+.32*sin(a*18+.28*f)**2
        return center+d*radii,base*shade,'Head'
    hair.grid(72,17,cap,True,True,False)
    tones=[linear(c) for c in ('282533','24212c','2e2934','211e27','262330')]
    for s in [-1,1]:
        for j in range(15):
            a=(4.45+j*12.15)*pi/180
            ab=norm(s*a)
            end=V((s*(.08+.046*cos(4*a)),-.69,.721)).normalized()
            pts=[]
            for i in range(8):
                f=i/7
                t=ab.slerp(end,f)
                t.x+=s*sin(pi*f)*(.13+.04*sin(j))
                t.z-=sin(a)*sin(f*pi)*.09
                t.normalize()
                pts.append(center+t*radii+t*(1.14+sin(pi*f)*(3+3.58*cos(j*2.4))))
            pts.append(V((s*(5+3*cos(j)), -87,1705+5*sin(j))))
            shade=tones[(j+(s==1))%5]
            widths=[1.64,11.6,12.6,13.1,13,11.8,8.6,6,3.5]
            hair.curve(pts,widths,shade, .28,8,23,(cos(a),-s*sin(a),0),variation=.68)
            if j%2==1 or j<5:
                thin=[p+(p-center).normalized()*5 for p in pts]
                hair.curve(thin,[.12,.87,.69,.68,.48,.1],shade*1.28,.8,4,17)
            # 贴着发块的弧度铺分束细丝，让月光沿梳理方向掠过。
            if j<9:
                for sub in (-1,1):
                    strand=[]
                    for ix,p in enumerate(pts):
                        normal=(p-center).normalized()
                        side=normal.cross(V((0,-.74,.67))).normalized()
                        strand.append(p+normal*(4.15+.43*cos(j+ix*.7))+side*(sub*4.22*sin(ix*pi/8)))
                    hair.curve(strand,[.04,.36,.5,.36,.09],shade*(1.6+.24*sin(j)),.73,4,23)
        def locks(seq,radii,c):
            pts=[V((x*s,y,z)) for x,y,z in seq]
            hair.curve(pts,radii,tones[c],.54,7,19,axis=(.1,1,0),variation=.49)
            strand=[p+V((s*(1.6+.72*cos(2*j)),1.62,.15)) for j,p in enumerate(pts)]
            hair.curve(strand,[.22,.85,.9,.73,.28,.02],tones[c]*1.34,.75,4,17)
        locks([(0,91,1651),(21,93,1648),(48,79,1628),(62,64,1595),(75,42,1569),(72,42+4*s,1531),(68-3*s,59,1508)],[2.4,7.3,8.5,7.1,4.5,2,.025],2)
        locks([(22,87,1652),(52,71,1645),(77,51,1604),(81,22,1584),(77,3,1558),(76,9,1523),(84,24,1503),(83+5*s,35,1473+7*s)],[3.5,8.3,7.68,6.75,4.78,3,1,.04],0)
        locks([(72,1,1588),(78,-7,1568),(75,-19,1528),(66,-16,1513),(63,-6,1481),(74,18,1452+4*s)],[2.17,4.72,3.4,3.1,1.68,.026],3)
        hair.curve([(s*x,y,z) for x,y,z in [(4,92,1651),(26,99,1648),(46,93,1622),(59,69,1592),(77,42,1560),(68,36,1520)]],[.1,.98,.79,.66,.57,.018],tones[0],.7,5,16)
        hair.curve([(s*x,y,z) for x,y,z in [(27,91,1669),(54,75,1661),(78,52,1643),(88,29,1628),(94,0,1612),(88,-23,1619),(64,-69,1668)]],[.1,.41,.66,.72,.51,.2],tones[2],.7,5,15)
        # 额头两侧各添一缕朝外梳起的前发，藏住头皮底面边缘。
        locks([(1.5,89,1653),(9,91,1666),(23,82,1680),(41,63,1685),(50,42,1686),(55,26,1689),(55,0,1685)],[1.9,6.1,6.9,8.4,9.48,6.76,2.1],0)
        locks([(21,92,1656),(44,81,1650),(65,61,1640),(81,39,1631),(85,24,1622),(86,-1,1634),(79,-22,1648)],[.64,4.75,5.63,7.2,6.1,4.17,.17],1)
        # 耳前的轻长鬓发留出脸颊轮廓，末端向外回收。
        locks([(7,95,1652),(23,97,1649),(44,87,1634),(65,70,1613),(77,49,1590),(78,34,1571),(72,38,1540),(66,55,1510),(70,60,1498+5*s)],[1.1,6.3,8.6,8.3,7.9,4.1,1.98,.93,.05],2)
        locks([(59,71,1613),(72,55,1601),(82,38,1585),(83,23,1574),(79,22,1556),(76,33,1532),(78,35,1514)],[.97,6.7,7,4.71,2.9,1,.03],1)
        # 碎发循额角的发际线扫向鬓角，左右两侧留不同的散落长度。
        locks([(4,92,1653),(16,95,1654),(42,89,1642),(63,72,1620),(76,48,1596),(81,24,1589)],[.25,4.75,5.3,6.4,3.28,.09],3)
        locks([(13,92,1654),(31,95,1644),(45,89,1628),(54,80,1603),(59,71,1583),(67,59,1560+7*s)],[.1,1.7,2.1,1.12,.48,.02],1)
        for j in range(3):
            pts=[(43,81+j,1636),(60+j,72,1612),(70+j,54,1584),(72,44+j*2,1550),(67-j,53+j,1529),(65+2*s,64,1515-8*j)]
            hair.curve([(s*x,y,z) for x,y,z in pts],[.11,.67,.84,.67,.32,.02],tones[1+j],.75,4,21)
    hair.ball((0,-81,1702),(32,29,30),base,17,8)

PONY=[(0,-88,1711),(-5,-177,1655),(-22,-219,1530),(-48,-247,1370),(-87,-266,1230),(-103,-267,1088),(-86,-248,970)]
def tail(hair):
    # 根据沿发长的归一化参数分配前后两节权重，根部额外向头骨平滑过渡。
    def binding(t):
        k=6*t
        w=ease(.0,.49,k)
        f=max(0,min(5.,k-.46))
        i=min(4,int(f))
        part=f-i
        return {'Head':1-w,'Pony'+str(i+1):w*(1-part),'Pony'+str(i+2):w*part}
    def point(t):
        # 发结先向上松起，再自然下垂。
        p=path(list(map(V,PONY)),t)
        p.z+=33*sin(min(1.,t*5.25)*pi)
        return p
    def pitch(t):
        return path([17.,36.,48.,54.,57.,43.,10.4],t)
    def feature(t,theta):
        n=(point(min(t+.002,1))-point(max(0,t-.002))).normalized()
        a=V((1,0,0))
        b=n.cross(a).normalized()
        a=b.cross(n).normalized()
        return a*cos(theta)+b*.64*sin(theta)
    colors=[linear(c) for c in ('292635','22202c','2b2734','2a2430','211e29','302a33')]
    hair.curve([point(j/18) for j in range(19)],[17,27,37,40,38,23,8,.18],linear('181620'),.61,12,33,binding=binding)
    # 主发束的根部重合而尾尖分开，不同弯度使侧面和背面都有层次。
    for i in range(17):
        a=tau*i/17
        length=.911+.074*sin(i*2.47)
        def offsets(t):
            theta=a+.34*sin(8.91*t+2.2*i)+.19*t
            width=pitch(t)*(.81+.11*sin(10*t+i))+ease(.54,1,t)*18
            p=point(t)+feature(t,theta)*width
            p.x+=ease(.19,1,t)*(14*sin(t*14+i*.68)+16*cos(i*3+18*t))
            return p
        pts=[offsets(length*j/18) for j in range(19)]
        hair.curve(pts,[5.9,7.92,11.3,13.7,13,15,12.81,13,9.83,7.67,4,.08],colors[i%6],.58,7,31,axis=(-sin(a),0,cos(a)),binding=lambda u:binding(length*u),variation=.67)
    # 少量独立发丝保留剪影，不靠相机朝向贴片。
    for i in range(12):
        a=tau*i/12
        length=.77+.215*(.5+.5*sin(2.61*i))
        pts=[]
        for j in range(17):
            t=j/16
            f=t*length
            side=feature(f,a+.52*cos(6.24*t+.83*i))
            p=point(f)+side*(pitch(f)+6+16*ease(.48,1,t)+14*sin(17*t+i)*ease(.16,.7,t))
            p.x+=ease(.35,.93,t)*24*sin(i+7*t)
            pts.append(p)
        hair.curve(pts,[.2,.96,1.98,1.53,1.7,2.51,1.6,.07],colors[i%6]*1.35,.82,5,24,binding=lambda u:binding(u*length),variation=.37)

def pin(jade,peach,gold):
    # 簪心围绕发根，不跟随马尾摆动。
    silver=linear('ebc079')
    green=linear('a8e6de')
    jade.curve([(-89,-99,1707),(-64,-100,1707),(-11,-98,1708),(52,-106,1713),(88,-103,1720)],[2.91,5.96,5.6,4.76,.24],green,.75,8,13)
    gold.curve([(-58,-98,1706),(23,-99,1709),(68,-105,1717)],[3.2,4.41,3.05],silver,1,8,6)
    jade.curve([(-91,-97,1719),(-91,-99,1706),(-87,-102,1701),(-71,-103,1704)],[.47,3.19,3.8,1.3],green,1,7,9)
    jade.curve([(44,-103,1750),(61,-101,1740),(71,-102,1725),(72,-103,1704),(64,-108,1688),(49,-109,1678),(33,-108,1677)],[.37,5.72,9.55,10.44,7.4,4.91,.38],green,.55,9,18,(0,0,1))
    peach.curve([(0,-97,1713),(-1,-108,1714),(-2,-116,1715)],[23,25,23],linear('b05c53'),1,22,6)
    for j in range(5):
        theta=tau*j/5+.12
        a=V((cos(theta),0,sin(theta)))
        b=V((-sin(theta),0,cos(theta)))
        def petal(u,v):
            t=tau*v
            w=path([.44,5.11,8.16,9.47,8.1,.34],u)
            stem=23*u-.91*cos(2*t)*u**3
            p=V((51,-128,1706))+a*stem+b*(w*cos(t))+V((0,-5*u**3-2.94*sin(t)*sin(pi*u)-.68*cos(2*t),0))
            return p,linear('a9393b').lerp(linear('ffbca4'),u**.66),'Head'
        peach.grid(8,7,petal,True,False,True)
        gold.ball(V((51,-132,1706))+a*5,(1.3,1.51,1.26),silver,6,4)
    gold.ball((51,-132,1706),(4.6,3.31,4.57),linear('ffdb85'),9,5)
    gold.ball((-69,-101,1705),(4,5,5),silver,8,5)
    # 簪链从发结绕到发髻前缘，以一朵稍小的桃花收尾。
    gold.curve([(62,-104,1703),(48,-72,1698),(38,-32,1692),(54,-12,1689),(58,55,1682)],[1.34,2,2,.83],silver,1,5,8)
    for j in range(5):
        t=tau*j/5+.48
        peach.ball((58+9.96*sin(t),58,1682+9.96*cos(t)),(6.7,4.6,9.9),linear('ff9a90'),8,5,turn=t)
        gold.ball((58+3.84*sin(t),63.4,1682+3.84*cos(t)),(1.12,1.26,1.12),silver,5,3)
    gold.ball((58,64,1682),(3.87,2.9,3.88),linear('ffdd83'),8,4)

def build_head():
    skin=Batch("Zhaoxi_Face",material("FaceSkin",.61))
    eyes=Batch("Zhaoxi_Eyes",material("Eye",.36))
    pupil=Batch("Zhaoxi_Iris",material("Pupil",.35))
    hair_mat=material("Hair",.57)
    hair=Batch("Zhaoxi_Hair",hair_mat)
    long_hair=Batch("Zhaoxi_Pony",hair_mat)
    jade=Batch("Zhaoxi_JadePin",material("Celadon",.29,.15))
    blossom=Batch("Zhaoxi_Blossom",material("Peach",.46))
    gold=Batch("Zhaoxi_Pin",material("FaceGold",.29,.55))
    skull(skin)
    makeup(skin,eyes,pupil)
    scalp(hair)
    pin(jade,blossom,gold)
    tail(long_hair)
    for each in (skin,eyes,pupil,hair,long_hair,jade,blossom,gold):
        obj=each.finish()
        if each in (skin,eyes,pupil):make_blink(obj,each,skin)
    return [tuple(x*.001 for x in p) for p in PONY]
