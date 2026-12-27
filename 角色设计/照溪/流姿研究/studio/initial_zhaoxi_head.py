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
FACE=[
 (1485,2,69,66),(1487,12,76,47),(1492,21,81,24),(1502,34,83,0),
 (1511,41,82,-23),(1521,49,84,-43),(1536,57,85.2,-64),
 (1553,64,85.9,-79),(1570,69,87,-89),(1584,72.5,87.4,-94),
 (1603,76,89.1,-96),(1622,76,89,-95),(1640,74,84.4,-91),
 (1658,68,76,-85),(1675,59,63,-72),(1691,43,41,-52),(1701,22,18,-29),(1705,1,-5,-7)]
def gauss(x,z,a,b,w,h):
    return exp(-((x-a)/w)**2-((z-b)/h)**2)
def front(x,z,pr=None):
    r,f,b=pr if pr is not None else profile(FACE,z)
    q=abs(x)
    # 面中部稍平，保留侧脸弧度，轮廓从耳前收向下颌。
    t=sat(q/r)
    height=(f+b)*.5+(f-b)*.5*sqrt(max(0,1-t*t))*(1+.31*t*t)
    y=height
    y+=8.64*gauss(q,z,0,1572,10.8,26)
    y+=13.52*gauss(q,z,0,1553.4,8.0,7.75)
    y+=5.4*gauss(q,z,8.6,1549,5.5,5.2)
    y+=2.7*gauss(q,z,0,1546.4,3.05,6.5)
    y-=2.0*gauss(q,z,5,1546.1,2.0,1.5)
    y+=.68*gauss(q,z,3.3,1539,1.8,5.3)
    y-=4.6*gauss(q,z,31,1588,21.5,12)
    y+=1.1*gauss(q,z,33,1604,26,6)
    y+=1.6*gauss(q,z,41,1564,19.5,15)
    y+=3.7*gauss(q,z,0,1528,17,10)
    y+=1.15*gauss(q,z,0,1502,14,8)
    return y

def complexion(x,z):
    base=linear('f5c6aa')
    blush=linear('ee8b87')
    hue=linear('ab5660')
    x=abs(x)
    base=base.lerp(blush,.56*gauss(x,z,40,1566,21,12)+.31*gauss(x,z,2,1550,8,9))
    base=base.lerp(hue,.49*gauss(x,z,34,1591,22,8)+.35*gauss(x,z,49,1584,10,6)+.25*gauss(x,z,30,1580,16,6))
    base=base.lerp(hue,.46*gauss(x,z,6.5,1546.3,6,1.44)+.2*gauss(x,z,1,1527,20,6))
    return base*(1-.13*gauss(x,z,51,1523,16,14)-.2*gauss(x,z,36,1651,60,17))

def skull(skin):
    # 鼻底和眼窝细分，头部后侧减面。
    heights=list(range(1485,1513,2))+list(range(1513,1541,2))+list(range(1541,1559))+list(range(1559,1611,2))+list(range(1611,1698,5))+[1701,1705]
    angles=[pi/2*math.copysign(abs(j/27)**1.36,j) for j in range(-27,28)]+[pi/2+pi*j/16 for j in range(1,16)]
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
    neck=[(1359,61,-54,61),(1374,58,-53,55),(1397,49,-49,46),(1424,41,-47,43),(1454,38,-45,44),(1483,39,-42,47),(1504,42,-45,54),(1531,51,-51,58)]
    def throat(u,v):
        z=mix(1359,1531,u)
        r,back,f=profile(neck,z)
        a=tau*v
        x=sin(a)*r
        y=(f+back)*.5+(f-back)*.5*cos(a)
        w=ease(1454,1522,z)
        return (x,y,z),linear('f5c6aa')*(1-.25*ease(1424,1491,z)),{'Neck':1-w,'Head':w}
    skin.grid(24,13,throat,True,True,True)
    for s in [-1,1]:
        skin.ball((74*s,1,1564),(10,14,25),linear('ebae90'),14,11)
        skin.ball((76*s,5,1564),(9,12,18),linear('cd8276'),12,7)
        skin.ball((76*s,6,1547),(7,8,9),linear('f5b89f'),10,6)
        skin.curve([(s*x,y,z) for x,y,z in [(77,13,1559),(81,12,1572),(81,7,1581),(80,-1,1584),(81,-7,1576),(80,-10,1562),(79,0,1546)]],[1,2.5,3.2,2.6,1.4],linear('f2bd9f'),1,5,13)

def makeup(skin,eyes,pupil):
    skin.upper=[]
    for s in [-1,1]:
        def socket(x,z,off=.55):
            return (s*x,front(x,z)+off,z)
        def lids(t):
            arch=max(.0005,sin(pi*t))**.81
            return 1585.15+3.62*t+arch*7.38,1585.15+3.62*t-arch*5.14
        def cornea(t,h):
            x=13.1+t*37.9
            up,lo=lids(t)
            z=mix(lo,up,h)
            y=front(x,z)+.78+3.42*sin(h*pi)*sin(t*pi)+1.18*sin(t*pi)
            return (s*x,y,z)
        def white(u,t):
            tint=linear('fff4e8').lerp(linear('b88180'),.63*(2*t-1)**4)
            tint*=.78+.22*sin(u*pi)
            return cornea(t,u),tint,'Head'
        eyes.grid(25,7,white,False,s>0)
        # 用一排局部经线裁出虹膜边缘，瞳孔高光与眼睑上缘保持分离。
        def iris(u,t):
            x=32.55+15.05*(t-.5)
            f=(x-13.1)/37.9
            up,lo=lids(f)
            d=sqrt(max(.001,1-(t*2-1)**2))*7.68
            z=mix(max(lo,1589-d),min(up,1589+d),u)
            radius=math.hypot(x-32.55,z-1589)
            tint=linear('6f4330').lerp(linear('231d20'),ease(1584,1593,z))
            tint=tint.lerp(linear('18151d'),max(ease(6.3,7.5,radius),1-ease(4.1,5.25,radius)))
            p=V(cornea(f,(z-lo)/(up-lo)))+V((0,.30,0))
            return p,tint,'Head'
        pupil.grid(27,10,iris,False,s>0)
        for x,z,r in [(32.55+2.65*s,1591.55,1.44),(32.55-3.6*s,1586.4,.66)]:
            f=(x-13.1)/37.9
            up,lo=lids(f)
            p=V(cornea(f,(z-lo)/(up-lo)))+V((0,.59,0))
            eyes.ball(p,(r,r*.65,r),linear('fff9da'),8,5)
        for side in [0,1]:
            pts=[]
            crease=[]
            roll=[]
            for j in range(15):
                t=j/14
                x=13.1+t*37.9
                z=lids(t)[side]
                pts.append(socket(x,z,.91+1.15*sin(pi*t)))
                crease.append(socket(x,z+3.15+1.66*sin(pi*t),.51))
                roll.append(socket(x,z-1.15,.69+sin(pi*t)))
            if side==0:
                first=len(skin.verts)
                pts+=[socket(53,1590.27,1),socket(56,1592.02,.88)]
                skin.curve(pts,[.12,.92,1.35,1.63,1.95,.1],linear('24171d'),.78,6,24,(0,0,1))
                skin.curve(crease,[.04,.392,.55,.47,.02],linear('a3655e'),.85,4,18,(0,0,1))
                for j in range(4):
                    a=46+j*1.72
                    z=lids(min(1,(a-13.1)/37.9))[0]-.31
                    skin.curve([socket(a,z,1.2),socket(a+1.8,z+.65,2.08),socket(a+3.6,z+2.29,3.21)],[.59,.38,.04],linear('20161d'),1,4,4)
                skin.upper.extend(range(first,len(skin.verts)))
            else:
                skin.curve(pts,[.04,.25,.32,.52,.82,.12],linear('6e3d3b'),1,5,20,(0,0,1))
                skin.curve(roll,[.1,.68,.77,.52,.14],linear('fac7ad'),.79,5,18,(0,0,1))
        # 眉弓由眉头、眉峰和尖梢连续过渡。
        def brow(u,t):
            x=12+45.5*t
            base=1603.38+4.27*sin(pi*t*.96)-1.06*t
            w=3.14*(1-.47*t)*(.14+.86*ease(-.056,.13,t))*(1-ease(.69,1.025,t))
            z=base+w*(u*2-1)
            return socket(x,z,.79+.35*sin(u*pi)),linear('321f20').lerp(linear('87504c'),.74*(1-ease(.0,.14,t))+.22*u),'Head'
        skin.grid(22,4,brow,False,s>0)
        skin.curve([socket(3.3,1545.6),socket(5.4,1546.1),socket(7.9,1546.62),socket(10.16,1546.43)],[.21,.58,.69,.1],linear('9a5850'),1,6,11,(0,0,1))
    def lips(u,v):
        x=44*(v-.5)
        root=1526.0+.51*sin(abs(v-.5)*pi*3)+1.58*(2*v-1)**4
        k=abs(x)/22
        if u>.5:
            t=(u-.5)*2
            z=root+t*(1-k**1.61)*(4.91+2.16*exp(-((k-.31)/.21)**2))
            y=1.92+(1-k*k)*(1.83*sin(pi*t)-t)
            tint=linear('b2414c').lerp(linear('d57370'),t**3)
        else:
            t=(.5-u)*2
            z=root-t*(1-k**1.8)*7.2
            y=1.92+(1-k*k)*(2.84*sin(pi*t)-t*1.22)
            tint=linear('da6870').lerp(linear('ed9189'),sin(pi*t))
        tint=tint.lerp(linear('752c37'),1-ease(0,.32,t))
        return (x,front(x,z)+mix(.42,y,1-k**1.98),z),tint,'Head'
    skin.grid(31,12,lips,False,True)

# 上睑沿眼窝弧面收拢。虹膜、眼白及高光缩入下睑附近，保留原有的眼线和睫毛厚度。
def make_blink(obj,part,skin):
    obj.shape_key_add(name='Basis')
    key=obj.shape_key_add(name='Blink')
    indices=part.upper if part is skin else range(len(part.verts))
    for i in indices:
        x,y,z=part.verts[i]*1000
        t=sat((abs(x)-13.1)/37.9)
        arch=max(.0005,sin(pi*t))**.81
        low=1585.15+3.62*t-arch*5.14
        if part is skin:
            nz=z-11.92*arch
            ny=front(x,nz)+y-front(x,z)
        else:
            nz=low+.39*arch+(z-low)*.008
            ny=front(x,nz)-.45
        key.data[i].co=V((x,ny,nz))*.001

def scalp(hair):
    base=linear('201e2b')
    # 收发方向使用头骨曲面上的弧线，额侧留出明显中分和两缕鬓发。
    line=[(0,1651),(12,1656),(21,1654),(40,1642),(55,1623),(68,1610),(79,1576),(89,1583),(99,1569),(115,1549),(140,1517),(180,1501)]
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
    hair.grid(48,16,cap,True,True,False)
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
            widths=[1.64,11.1,12.6,13.1,13,11.8,8.6,6,3.5]
            hair.curve(pts,widths,shade, .35,7,14,(cos(a),-s*sin(a),0),variation=.57)
            if j%2==1 or j<5:
                thin=[p+(p-center).normalized()*5 for p in pts]
                hair.curve(thin,[.12,.93,.72,.8,.55,.1],shade*1.33,.8,4,10)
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
        locks([(1.5,89,1653),(9,93,1669),(23,84,1684),(41,66,1688),(50,42,1687),(55,26,1689),(55,0,1685)],[1.9,7.5,8.2,10,9.48,6.76,2.1],0)
        locks([(21,92,1656),(44,81,1650),(65,61,1640),(81,39,1631),(85,24,1622),(86,-1,1634),(79,-22,1648)],[.64,4.75,5.63,7.2,6.1,4.17,.17],1)
    hair.ball((0,-81,1702),(32,29,30),base,17,8)

PONY=[(0,-88,1711),(-5,-177,1655),(-9,-210,1537),(-7,-238,1411),(-24,-250,1264),(-51,-251,1138),(-43,-230,1036)]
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
        return path([17.,33.,41.,49.,49.,38.,10.4],t)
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
