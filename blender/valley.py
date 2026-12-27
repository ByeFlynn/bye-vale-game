import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from craft import *

# 对道路按弧长等距采样，弯道内外侧共享中心高程。
keys=[(0,-14),(0,-4),(0,5),(.02,10.6),(.48,13.1),(2.05,16.5),(2.66,18.8),(1.86,21.1),(-.38,22.97),(-4.3,24.8),(-6.75,26.4),(-7.8,29),(-7.4,32.3),(-5.25,35.5),(-2,38),(1.6,41.1),(2.4,44.9),(2.1,49),(1,55),(3,62)]
pts = list(map(V,keys))
line=[]
length=[0.]
knots=[]
for i,(p,q) in enumerate(zip(pts,pts[1:])):
    knots.append(length[-1])
    a,b = pts[max(0,i-1)],pts[min(len(pts)-1,i+2)]
    for j in range(100):
        t=j/100
        v=(2*p+(q-a)*t+(2*a-5*p+4*q-b)*t*t+(-a+3*p-3*q+b)*t**3)/2
        if line:length.append(length[-1]+(v-line[-1]).length)
        line.append(v)
import bisect
# 主拱位于转弯之后，留出面向入口的拱洞。
peak=knots[8]+1.25
def path(u,x=0,z=0):
    i=max(1,min(len(line)-2,bisect.bisect_left(length,u)))
    d=(line[i+1]-line[i-1]).normalized()
    p=line[i]+d*(u-length[i])+V((d.y,-d.x))*x
    t=(u-peak)/9.55
    h=1.66*cos(min(abs(t),1)*pi/2)**2
    h+=max(0,u-peak-12)*.035
    return V((p.x,p.y,h+z))
def width(u):return 1.62+.95*min(1,max(0,(abs(u-peak)-8)/5))
total=length[-1]-.1
steps=round(total*8)
U=[total*i/steps for i in range(steps+1)]
data={'points':[list(path(u))+[width(u)] for u in U],'peak':peak,'length':total,'trees':[]}
floor=Batch('Way')
floor.patch('paving',[[path(u,x*width(u)) for x in (-1,0,1)] for u in U],smooth=True,
    uv=[[(x,u/3.4) for x in (-.27,.5,1.27)] for u in U])
floor.finish()
bridge=Batch('MoonBridge')
def arch(u):
    t=(u-peak)/4.55
    return -1.42+2.54*sqrt(max(0,1-t*t))
def base(u):return arch(u)-path(u).z
A=[peak-12+i*.2 for i in range(121)]
# 拱腹、侧墙和拱石
bridge.patch('shadow',[[path(u,x,base(u)) for x in (-width(u),width(u))] for u in A],reverse=True)
for sign in [-1,1]:
    rows=[]
    for u in A:
        rows.append([path(u,width(u)*sign,base(u)),path(u,width(u)*sign,-.006)])
    bridge.patch('ashlar',rows,uv=[[(u/1.5,arch(u)),(u/1.5,path(u).z)] for u in A],reverse=sign>0)
    for j in range(33):
        t=pi*j/33+.002
        z=pi*(j+1)/33-.002
        def wedge(a,b,o):
            v=path(peak+(4.55+b)*cos(a),sign*(1.62+o))
            v.z=-1.42+(2.54+b)*sin(a)
            return v
        bridge.patch('granite',[[wedge(k,b,o) for b,o in [(0,-.035),(.32,-.035),(.32,.095),(.295,.115),(.018,.115),(0,.09)]] for k in [t,(t+z)*.5,z]],True,True,reverse=sign<0)
    for row in range(8):
        l=peak-9.5+.38*(row%2)
        while l < peak+9:
            r=l+R(.56,.88)
            z=-1.28+row*.295
            if z>=arch((l+r)*.5)+.23 and z<path((l+r)*.5).z-.12:
                h=min(.28,path((l+r)*.5).z-.06-z)
                p,q=path(l,sign*width(l)),path(r-.012,sign*width(r))
                p.z=q.z=z+h/2
                bridge.beam('ashlar',p,q,.071,h,.016)
            l=r
    for j in range(60):
        a=peak-11.1+22.2*j/60
        b=a+22.2/60-.006
        bridge.beam('granite',path(a,sign*(width(a)-.065),-.033),path(b,sign*(width(b)-.065),-.033),.24,.19,.018)
    for i in range(17):
        u=peak-10.4+1.3*i
        def rail(k,h):return path(k,sign*(width(k)-.107),h)
        bridge.loft('granite',rail(u,0),[(0,.162),(.12,.161),(.15,.125),(.6,.116),(.623,.14),(.669,.14),(.68,.09),(.725,.092),(.778,.06),(.8,.018)],8,angle=pi/8,square=.43)
        if i<16:
            for j in range(3):
                a=u+1.3*j/3
                for z,w,h,mat in [(.215,.135,.265,'ashlar'),(.504,.135,.118,'granite')]:
                    bridge.beam(mat,rail(a,z),rail(a+1.3/3,z),w,h,.018)
            bridge.beam('ashlar',rail(u+.65,.26),rail(u+.65,.49),.088,.09,.008)
bridge.finish()
# 六角石灯，逐层叠出灯座、束腰、铜饰、窗棂、檐瓦与宝顶。
def lantern(name,center):
    m=Batch(name)
    m.loft('granite',center,[(-.18,.37),(.07,.37),(.1,.345),(.12,.316),(.18,.307),(.22,.258),(.25,.23),(.28,.233),(.31,.2),(.4,.162),(.56,.136),(.68,.138),(.75,.168),(.8,.245),(.84,.267),(.87,.29),(.92,.29),(.955,.26)],8,pi/8)
    for z,w in [(.238,.253),(.81,.26),(.956,.265),(1.297,.274)]:
        m.loft('gold',center,[(z-.018,w-.01),(z,w),(z+.018,w-.008)],8,pi/8)
    m.loft('paper',center,[(.968,.211),(1.296,.212)],6)
    for j in range(6):
        a=j*tau/6
        f=V((cos(a),sin(a),0))
        p=V(center)+f*.22
        m.beam('roof',p+V((0,0,.95)),p+V((0,0,1.32)),.04,.039,.006)
        for r in (1.01,1.25):
            q=V(center)+V((0,0,r))
            m.beam('gold',q+.216*f,q+.216*V((cos(a+pi/3),sin(a+pi/3),0)),.009,.009)
    m.loft('roof',center,[(1.29,.26),(1.32,.31),(1.35,.394),(1.39,.405),(1.397,.357),(1.441,.22),(1.515,.112),(1.54,.079)],12)
    for j in range(12):
        d=V((cos(j*pi/6),sin(j*pi/6),0))
        m.tube('gold' if j%2==0 else 'roof',[V(center)+r*d+V((0,0,z)) for r,z in [(.075,1.53),(.215,1.45),(.34,1.406),(.41,1.42)]],[.014,.013,.011,.008],5)
    m.loft('gold',center,[(1.51,.072),(1.56,.072),(1.6,.042),(1.62,.057),(1.68,.015),(1.704,.004)],10,smooth=True)
    return m.finish()
lamps=[[-2.78,11.5,0],[2.78,11.5,0]]
for u in (peak+11.65,total-10):
    for side in [-1,1]:lamps.append(list(path(u,side*(width(u)+.16))))
data['lamps']=lamps
for i,p in enumerate(lamps):lantern('Lamp'+str(i),p)
# 路边旧木篱笆，保留轻微的手工高差。
fence=Batch('Fence')
for sign in [-1,1]:
    for start,stop in ((1,24.8),(peak+12.55,total-10.7)):
        n=round((stop-start)/1.08)
        prev=None
        for i in range(n+1):
            u=start+(stop-start)*i/n
            p=path(u,sign*(width(u)+.19+R(-.045,.045)),-.12)
            top=p+V((R(-.05,.05),R(-.055,.055),R(.85,1.03)))
            fence.beam('timber',p,top,.135,.135,.014)
            for f in (.35,.78):
                q=p.lerp(top,f)
                if prev:
                    fence.beam('timber',prev[0].lerp(prev[1],f),q,.083,.103,.014)
                for dh in (-.026,0,.026):
                    fence.loft('bark',q,[(dh,.098),(dh+.018,.098)],8,smooth=True)
            prev=(p,top)
fence.finish()
export('crossing')
save('渡口')
def clear():
    for obj in list(scene.objects):bpy.data.objects.remove(obj,do_unlink=True)
clear()

# 老桃树的枝干分叉离散生成，末梢位置供实时花簇挂接。
def peach(index):
    m=Batch('Peach'+str(index))
    tips=[]
    def stem(p,d,length,radius,level):
        count=7 if level>2 else 4 if level>0 else 3
        pts=[V(p)]
        rad=[radius]
        curl=V((R(-1,1),R(-1,1),.1))*.24
        for i in range(count):
            rand=V((R(-1,1),R(-1,1),R(-.6,.7)))
            d=(d+rand*(.35 if level>=2 else .39)+V((0,0,.032)) +curl*.24).normalized()
            if level<4 and d.z<-.23:d.z=-.23
            pts.append(pts[-1]+d*length/count)
            rad.append(radius*(1-.48*(i+1)/count))
        m.tube('bark',pts,rad,11 if level>2 else 6 if level>0 else 4,.56)
        if level==0:
            tips.append([*pts[-1],*d,R(.59,1.09)])
            return
        n=[0,3,3,4,4][level]
        angle=R(0,tau)
        for j in range(n):
            a=angle+j*2.399+R(-.22,.22)
            k=round(count*(.42+.58*j/(n-1)))
            c=V((cos(a),sin(a),R(-.26,.68) if level>1 else R(-.29,.63)))
            direct=(pts[k]-pts[k-1]).normalized()
            nd=(direct*(.35 if level==4 else .77)+c*(1.21 if level>=3 else .89)).normalized()
            if level==4:nd.z=R(.35,.95)
            stem(pts[k],nd.normalized(),length*R(.65,.88),radius*R(.40,.56),level-1)
    stem((0,0,-.16),V((R(-.43,.43),R(-.35,.35),1)).normalized(),2.72,.36,4)
    for k in range(8):
        a=k*.785
        d=V((cos(a),sin(a),0))
        m.tube('bark',[V((0,0,.57)),d*.23+V((0,0,.21)),d*.54+V((0,0,.052)),d*R(.82,1.36)-V((0,0,.11))],[.16,.19,.102,.013],7)
    m.finish()
    data['trees'].append([[round(x,4) for x in tip] for tip in tips])
for i in range(3):peach(i)

# 风化太湖石由带扭曲的多层椭球合成，再以布尔减去孔洞并重建表皮。
def rock(name,points,holes,step):
    def ball(loc,sc):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,location=loc)
        b=bpy.context.object
        b.scale=sc
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        return b
    obs=[ball(loc,sc) for loc,sc in points]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:o.select_set(True)
    bpy.context.view_layer.objects.active=o=obs[0]
    bpy.ops.object.join()
    scene=bpy.context.scene
    scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    def resample(res):
        o.data.remesh_voxel_size=res
        bpy.ops.object.voxel_remesh()
    resample(step*1.9)
    for p,scale in holes:
        tool=ball(p,scale)
        bpy.context.view_layer.objects.active=o
        md=o.modifiers.new('蚀洞','BOOLEAN')
        md.operation='DIFFERENCE'
        md.object=tool
        md.solver='FAST'
        bpy.ops.object.modifier_apply(modifier=md.name)
        bpy.data.objects.remove(tool,do_unlink=True)
    resample(step)
    for v in o.data.vertices:
        c=v.co.copy()
        v.co+=noise.noise_vector(c*1.65+V((5,13,8)))*.124+noise.noise_vector(c*4.8)*.041+noise.noise_vector(c*11)*.016
    md=o.modifiers.new('简化表皮','DECIMATE')
    md.ratio=.28
    bpy.ops.object.modifier_apply(modifier=md.name)
    o.name=name
    o.data.materials.append(mats['stone'])
    for poly in o.data.polygons:poly.use_smooth=True
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.004)
    bpy.ops.object.mode_set(mode='OBJECT')
rock('ScholarRock',[
    ((0,0,.09),(1.14,.97,.63)),((.14,0,1.18),(.87,.67,1.38)),((-.23,.06,2.12),(.87,.64,1.1)),
    ((-.04,-.04,3.1),(1.05,.67,1.05)),((.14,.05,3.76),(.65,.64,.64)),((.63,.02,2.48),(.31,.35,1.15))
], [((.32,0,2.07),(.36,1,.54)),((-.33,-.59,1.39),(.43,.48,.37)),((-.57,0,3.12),(.39,1,.39)),((.12,-.67,3.33),(.33,.34,.24)),((.54,-.45,1.17),(.38,.42,.23))],.063)
rock('Boulder',[((0,0,.18),(1,.82,.86)),((.37,.12,.39),(.6,.62,.48))],[],.153)
export('grove')
save('桃林与湖石')
(OUT/'valley.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf-8')
print('渡口中心线',total,peak)
