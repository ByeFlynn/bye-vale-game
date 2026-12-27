"""照溪角色。长度单位为米，正面朝正纵轴，右手位于正横轴一侧。"""
import bpy, sys, math, json
from pathlib import Path
from math import pi, tau, sin, cos, exp, sqrt
from mathutils import Vector as V, Quaternion, Matrix
from collections import defaultdict
base=Path(__file__).resolve().parent
sys.path.insert(0,str(base))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
scene.render.fps=30
mats={}
def mat(tag,col,rough=.55,metal=0):
    m=bpy.data.materials.new('ZX_'+tag)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    m.diffuse_color=tuple(pow(c/255,2.2) for c in bytes.fromhex(col))+(1,)
    bs.inputs['Base Color'].default_value=m.diffuse_color
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    mats[tag]=m
for tag,color in dict(Silk='f7eee1',Cloud='fff8ec',Blue='346e78',Aqua='68a6a8',Petal='ee907f',Velvet='285563',Wrap='193947',Pants='192b3e',Sole='151822',Skin='f5c6aa',Stem='855046').items():mat(tag,color)
mat('Jade','a3ebd3',.29)
mat('Thread','ebc38e',.46,.22)
mat('Gold','edbd79',.29,.58)
mat('Lacquer','18334b',.29,.22)
mat('Boot','172335',.43)
def clamp(t):return min(1,max(0,t))
def mix(a,b,t):return a+(b-a)*t
def blend(a,b,t):
    t=clamp(t)
    t=t*t*(3-2*t)
    return {a:1-t,b:t}
def chain(prefix,n,v):
    q=max(0,min(n-1,v*n-.5))
    k=min(n-2,int(q))
    return {prefix+str(k+1):1-(q-k),prefix+str(k+2):q-k}
def curve(tab,z):
    for a,b in zip(tab,tab[1:]):
        if z<=b[0]:
            k=clamp((z-a[0])/(b[0]-a[0]))
            return [mix(e,d,k) for e,d in zip(a[1:],b[1:])]
    return tab[-1][1:]
# 沿骨盆、肋骨和锁骨分段裁衣。人体和衣物共享量体坐标，按各自受力位置放量。
# 这里输入的是基础纸样坐标，输出为游戏内的米制坐标。足底与脚踝保持不动。
def fitted(part,p):
    x,y,z=p
    def scale(a,b):
        u=clamp((z-a)/(b-a))
        return u*u*(3-2*u)
    if part=='Head':
        # 眼睑、妆色、发簪与眨眼形态键一同变换，保留脸部原有的立体度。
        t=scale(1.425,1.487)
        return x*(.83+.143*t),y*(.875+.125*t),z+.134
    if part=='Pony':
        return x*.973,y,z+.134
    if part=='Leg':
        # 膝上加长六厘米，膝下加长五厘米，保持足与剑的接触点。
        height=z+max(0,min(1,(z-.087)/.410))*.05+max(0,min(1,(z-.497)/.429))*.06
        return x*.843,y*(.974-.076*scale(.17,.65)),height
    if part=='Sleeve':
        # 袖山同肩线，肘腕不做纵向拉伸；手指保留厚度。
        f=scale(1.14,1.33)
        hand=1-scale(.832,.91)
        u=abs(x)
        w=.753*f+.779*(1-f)
        return (x*w+math.copysign((u-.347)*.151*hand,x),y*(.83+.127*hand),z+.134)
    if part=='Sword':
        return x*.845,y*.91,z+.134
    if part=='Hem':
        # 前后衣片在腰封内贴合，在膝下逐渐释放幅宽。
        t=1-scale(.27,.957)
        return x*(.752+.134*t),y*(.821+.108*t),z+.176*clamp(z/.955)
    if part=='Knot':
        return x*.775,y*.825,z+.176
    # 上衣腰线高于髋部，领口为颈项单独留量。
    top=scale(1.015,1.36)
    collar=scale(1.375,1.43)
    pelvis=1-scale(.81,.951)
    return x*(.752+.093*pelvis+.109*collar),y*(.821+.068*pelvis+.109*collar),z+.176-.042*top-.066*pelvis

def section(name):
    if name.startswith(('Upper','Fore','Hand','Finger','Sleeve','Collar')):return 'Sleeve'
    if name.startswith(('Leg','Foot','Shin','Thigh')):return 'Leg'
    if name.startswith(('Skirt','Front','Veil')):return 'Hem'
    if name.startswith(('Charm','BackSword')):return 'Sword'
    if name.startswith('Pony'):return 'Pony'
    if name.startswith('Knot'):return 'Knot'
    if name in ('Neck','Head'):return 'Head'
    return 'Torso'

class Mesh:
    def __init__(self,name):
        self.name=name
        self.verts=[];self.faces=[];self.tags=[];self.weight=[]
    def grid(self,tag,rows,w,loop=False,flip=False):
        start=len(self.verts)
        n=len(rows[0])
        for j,row in enumerate(rows):
            for i,v in enumerate(row):
                self.verts.append(tuple(v))
                self.weight.append(w(v) if callable(w) else w)
                if j and (i or loop):
                    b=start+j*n+i
                    a=b-1 if i else b+n-1
                    f=(a-n,b-n,b,a)
                    self.faces.append(f[::-1] if flip else f)
                    self.tags.append(tag)
    def ring(self,tag,rows,w,n=24,wave=None):
        grid=[]
        for row in rows:
            z,rx,ry,x,y=(*row,*([0]*(5-len(row))))
            pts=[]
            for i in range(n):
                a=tau*i/n
                k=1+wave(a,z) if wave else 1
                pts.append((x+rx*k*cos(a),y+ry*k*sin(a),z))
            grid.append(pts)
        self.grid(tag,grid,w,True,rows[-1][0]<rows[0][0])
    def tube(self,tag,pts,r,w,n=6):
        p=list(map(V,pts))
        rows=[];normal=None
        for i,q in enumerate(p):
            d=(p[min(i+1,len(p)-1)]-p[max(i-1,0)]).normalized()
            if normal is None:normal=V((0,1,0)) if abs(d.y)<.9 else V((1,0,0))
            normal=(normal-d*normal.dot(d)).normalized()
            side=d.cross(normal)
            width=r if type(r) in (float,int) else r[i]
            rows.append([q+width*(normal*cos(tau*k/n)+side*sin(tau*k/n)) for k in range(n)])
        self.grid(tag,rows,w,True)
    def bead(self,tag,c,r,w,stretch=(1,1,1),n=10):
        x,y,z=c
        self.ring(tag,[(z+stretch[2]*r*sin(t),r*cos(t)*stretch[0],r*cos(t)*stretch[1],x,y) for t in (-1.563,-1.17,-.64,0,.64,1.17,1.563)],w,n)
    def finish(self):
        data=bpy.data.meshes.new(self.name)
        region=section(self.name)
        data.from_pydata([fitted(region,v) for v in self.verts],[],self.faces)
        tags=list(dict.fromkeys(self.tags))
        for k in tags:data.materials.append(mats[k])
        for p,t in zip(data.polygons,self.tags):
            p.material_index=tags.index(t);p.use_smooth=True
        data.update()
        ob=bpy.data.objects.new(self.name,data)
        scene.collection.objects.link(ob)
        groups=defaultdict(list)
        for i,w in enumerate(self.weight):
            if isinstance(w,str):w={w:1}
            for k,f in w.items():
                if f>.00001:groups[k,round(f,5)].append(i)
        for (k,f),idx in groups.items():
            g=ob.vertex_groups.get(k) or ob.vertex_groups.new(name=k)
            g.add(idx,f,'REPLACE')
        return ob
bones=[]
def bone(key,parent,p,q):
    region=section(key)
    if key=='Root':
        bones.append((key,parent,p,q))
        return
    first=fitted('Leg' if key=='Hips' else region,p)
    bones.append((key,parent,first,fitted(region,q)))
bone('Root','',(0,0,0),(0,0,.12))
bone('Hips','Root',(0,0,.926),(0,0,1.015))
bone('Spine','Hips',(0,0,1.015),(0,0,1.18))
bone('Chest','Spine',(0,0,1.18),(0,0,1.399))
bone('Neck','Chest',(0,0,1.399),(0,0,1.486))
bone('Head','Neck',(0,0,1.486),(0,0,1.70))
def addchain(name,parent,pts):
    for i,(p,q) in enumerate(zip(pts,pts[1:])):
        namepart=name+str(i+1)
        bone(namepart,parent,p,q)
        parent=namepart
def bodyweight(p):
    z=p[2]
    if z<=1.105:return blend('Hips','Spine',(z-.98)/.119)
    return blend('Spine','Chest',(z-1.105)/.13)
# 上衣与袖山用三次曲线连续收放。腰封、交领、肩袖与衣身共用权重场。
def soft_curve(rows,z):
    for i in range(len(rows)-1):
        a,c=rows[i],rows[i+1]
        if z<=c[0]:
            p=rows[max(i-1,0)]
            n=rows[min(i+2,len(rows)-1)]
            dz=c[0]-a[0]
            u=clamp((z-a[0])/dz)
            return [mix(a[j],c[j],u*u*(3-2*u))+dz*u*(1-u)*((1-u)*(c[j]-p[j])/(c[0]-p[0])-u*(n[j]-a[j])/(n[0]-a[0])) for j in range(1,len(a))]
    return rows[-1][1:]
def stripe(rows,div=3):
    return [(z,*soft_curve(rows,z)) for z in [mix(a[0],c[0],k/div) for a,c in zip(rows,rows[1:]) for k in range(div)]+[rows[-1][0]]]
def smth(a,c,z):
    t=clamp((z-a)/(c-a))
    return t*t*(3-2*t)
def shoulderweight(p):
    x,y,z=p
    key='R' if x>0 else 'L'
    ax=abs(x)
    shoulder=smth(.071,.177,ax)*smth(1.175,1.331,z)
    lift=smth(.122,.20,ax)*smth(1.396,1.276,z)
    if z<=1.145:return bodyweight(p)
    chest=smth(1.105,1.235,z)
    return {'Chest':chest*(1-shoulder)*(1-lift),'Spine':(1-chest)*(1-shoulder)*(1-lift),'Collar'+key:shoulder*(1-lift),'Upper'+key:lift}
b=Mesh('Robe')
# 同一高度分别给出半肩宽、前胸深度、肩胛至背脊深度。
body=[(.937,.145,.109,.106),(.971,.14,.102,.104),(1.013,.122,.092,.088),(1.044,.119,.092,.089),(1.079,.126,.102,.092),(1.135,.137,.111,.098),(1.178,.145,.127,.102),(1.215,.148,.143,.105),(1.249,.151,.147,.107),(1.289,.158,.137,.104),(1.332,.17,.114,.096),(1.36,.181,.09,.086),(1.379,.17,.078,.079),(1.397,.123,.069,.073),(1.415,.078,.060,.063),(1.427,.052,.051,.055)]
def fabric(z,a,d=0):
    rx,fr,bk=soft_curve(body,z)
    co,si=cos(a),sin(a)
    # 侧肋向束腰聚拢，胸口留出斜向折线。
    gather=exp(-((z-1.086)/.070)**2)
    fold=.0016*sin(8*a+4*z)+.0011*cos(12*a-7*z)
    fold+=gather*(.0063*sin(10*a+15*z)+.0036*cos(14*a-13*z))
    fold*=smth(.972,1.062,z)*smth(1.408,1.29,z)
    x=si*(rx+fold+d)
    y=co*((fr if co>0 else bk)+fold+d)
    if co>0:
        y+=.008*co*exp(-((abs(x)-.063)/.042)**2-((z-1.232)/.062)**2)
        y+=.0028*sin(z*133+x*52)*exp(-((z-1.101)/.058)**2)*co
    else:
        y+=.006*exp(-(x/.031)**2-((z-1.25)/.118)**2)
    return (x,y,z)
b.ring('Pants',[(.745,.145,.091),(.81,.157,.098),(.869,.15,.103),(.952,.135,.099)],'Hips',40)
def blouse(z,u):
    # 衣片边缘止于左右交领之下，颈部表面一直延伸至锁骨。
    edge=soft_curve([(1.32,0),(1.346,.208),(1.379,.405),(1.406,.65),(1.427,1.12)],z)[0]
    return fabric(z,mix(edge,tau-edge,u))
b.grid('Silk',[[blouse(row[0],i/70) for i in range(71)] for row in stripe(body)],shoulderweight,False,True)
# 后颈只留一层贴边，双襟从颈侧绕至前胸。
# 领缘朝后颈收拢。
def throat_edge(u,v):
    a=.86+u*(tau-1.72)
    return ((.072-.026*v)*sin(a),(.061-.018*v)*cos(a),1.404+.031*v-.012*max(0,cos(a)))
b.grid('Velvet',[[throat_edge(i/60,j/7) for i in range(61)] for j in range(8)],'Chest')
b.tube('Aqua',[throat_edge(j/60,.86) for j in range(61)],.0016,'Chest',6)
for s in (-1,1):
    def lapel(u,v,extra=0):
        z=1.436-u*(.432 if s==1 else .254)
        # 副襟只在两层交叠后藏入内襟。
        t=clamp((1.436-z)/.432)
        root=soft_curve([(0,1.22),(.071,.667),(.2,.293),(.35,-.018),(.54,-.323),(.76,-.658),(1,-1.045)],t)[0]
        rx,fr,bk=soft_curve(body,z)
        w=.030+.017*smth(.0,.17,t)+.012*smth(.18,.55,t)
        radius=sqrt((rx*cos(root))**2+(fr*sin(root))**2)
        a=-s*root+v*w/radius
        d=.0046+(.006 if s==1 else 0)+.0037*(1-v*v)+.0013*cos(6.1*v+u)+extra
        if s==-1:d-=.044*smth(.531,.811,u)
        else:d-=.018*smth(.87,1,u)
        # 两条前襟在后颈合上，避免露出直立端面。
        x,y,h=fabric(z,a,d)
        return x,y,h-.004*(1-smth(.0,.031,u))
    for tag,v0,v1 in [('Velvet',-1,-.88),('Aqua',-.88,-.54),('Blue',-.54,.9),('Velvet',.9,1)]:
        width=7 if tag=='Blue' else 3
        rows=[[lapel(k/48,mix(v0,v1,i/width)) for i in range(width+1)] for k in range(49)]
        b.grid(tag,rows,shoulderweight)
    b.tube('Thread',[lapel(k/48,.91,.0009) for k in range(49)],.00085,shoulderweight,5)
# 一条轻薄的斜襟从左后肩过肩胛，顺脊背收进腰封。
def back_lapel(u,v):
    z=1.403-.392*u
    a=pi+.828-1.41*u+.12*sin(pi*u)
    return fabric(z,a+v*(.32+.052*sin(pi*u)),.0045+.002*cos(v*pi*.5))
for material,lo,hi in [('Velvet',-1,-.93),('Blue',-.93,.55),('Aqua',.55,.90),('Velvet',.90,1)]:
    b.grid(material,[[back_lapel(k/44,mix(lo,hi,j/8)) for j in range(9)] for k in range(45)],shoulderweight)
# 后背浅绣和前肩一枝桃花
def flower(pos,r,w,sign=1):
    x,y,z=pos
    for i in range(5):
        a=tau*i/5+.4
        b.bead('Petal',(x+r*.58*cos(a),y,z+r*.58*sin(a)),r*.48,w,(1,.28,1),7)
    b.bead('Thread',(x,y+sign*.0024,z),r*.31,w,n=7)

for i in range(3):
    b.tube('Thread',[fabric(1.225+.156*(1-k/31)**1.4+.007*sin(k*.3+i),pi+.59-.83*k/31+.09*i,.004) for k in range(32)],.001,shoulderweight,4)
flower(fabric(1.29,pi+.37,.007),.013,shoulderweight,-1)
# 腰封贴着十字斜叠的衣片，向下只略放量以盖住裙根。
sash=[(.935,.164,.134),(.943,.163,.132),(.958,.159,.127),(.976,.151,.116),(.999,.14,.107),(1.026,.134,.103),(1.044,.133,.104),(1.055,.132,.103)]
b.ring('Wrap',stripe(sash),bodyweight,56)
for j,tag in enumerate(('Velvet','Lacquer','Velvet','Gold','Thread')):
    h=[.952,.991,1.036,.945,1.048][j]
    p=[]
    for i in range(65):
        a=tau*i/64
        z=h+(.009 if j<3 else .0038)*sin(a+j*.92)+.0023*cos(2*a+j)
        x,y=soft_curve(sash,z)
        d=.0009 if j<3 else .0025
        p.append(((x+d)*cos(a),(y+d)*sin(a),z))
    b.tube(tag,p,.0051 if j<3 else .0014,bodyweight,6)
for k in [-1,1]:
    p=[]
    for i in range(65):
        a=tau*i/64
        z=.99+.019*k*cos(a+.54)
        x,y=soft_curve(sash,z)
        p.append(((x+.006)*cos(a),(y+.006)*sin(a),z))
    b.tube('Thread',p,.0011,bodyweight,5)
jade=V((-.112,.103,.983))
b.tube('Jade',[jade+V((.032*cos(a),.027*cos(a),.044*sin(a))) for a in [tau*i/36 for i in range(37)]],.0084,bodyweight,10)
b.bead('Gold',jade+V((0,0,.041)),.011,bodyweight)
bob=(-.130,.125,.941)
addchain('Knot','Hips',[(-.135,.156+k*.036,.927-k*.077) for k in range(4)])
b.tube('Petal',[bob,(-.156,.173,.868),(-.175,.174,.829)],.004,'Knot1')
b.bead('Jade',(-.156,.175,.864),.016,'Knot1')
for i in range(13):
    a=tau*i/13
    b.tube('Petal' if i%4 else 'Thread',[(-.156-.026*u+.017*u*cos(a),.177+.033*u+.018*u*sin(a),.85-u*.143) for u in [k/8 for k in range(9)]],.0034,lambda v:chain('Knot',3,(.927-v[2])/.22),5)
b.finish()
# 袖口上方堆褶，前臂护腕独立随肘关节转动。手指保留两段关节。
for s,key in [(1,'R'),(-1,'L')]:
    b=Mesh('Sleeve'+key)
    arm='Upper'+key;fore='Fore'+key;hand='Hand'+key
    thigh='Thigh'+key;shin='Shin'+key;boot='Foot'+key
    shoulder=(s*.185,0,1.363)
    elbow=(s*.276,.002,1.104)
    wrist=(s*.342,.033,.867)
    bone('Collar'+key,'Chest',(s*.063,0,1.378),shoulder)
    bone(arm,'Collar'+key,shoulder,elbow)
    bone(fore,arm,elbow,wrist)
    bone(hand,fore,wrist,(s*.357,.05,.78))
    def arm_w(p):
        z=p[2]
        if z>1.18:
            w=shoulderweight(p)
            f=smth(1.353,1.244,z)*smth(.085,.218,abs(p[0]))+(1-smth(.085,.218,abs(p[0])))*smth(1.304,1.188,z)
            w={a:v*(1-f) for a,v in w.items()}
            w[arm]=w.get(arm,0)+f
            return w
        return blend(arm,fore,(1.166-z)/.129)
    # 把袖山的最高点移进肩线，褶皱沿肘窝斜向汇入护腕。
    armrows=[(1.009,.044,.045,.301,.015),(1.025,.051,.053,.299,.011),(1.039,.066,.062,.294,.008),(1.052,.074,.069,.291,.003),(1.071,.077,.073,.287,-.002),(1.104,.072,.071,.277,-.003),(1.144,.067,.068,.261,-.002),(1.196,.061,.065,.244,.002),(1.24,.058,.067,.230,.001),(1.273,.058,.068,.216,0),(1.309,.061,.069,.200,0),(1.340,.064,.070,.184,0),(1.363,.060,.066,.169,0),(1.38,.047,.056,.151,0),(1.392,.028,.036,.134,0),(1.397,.008,.012,.119,0)]
    def sleeve(z,a):
        rx,ry,c,y=soft_curve(armrows,z)
        pinch=exp(-((z-1.075)/.061)**2)
        fall=smth(1.337,1.089,z)
        k=1+fall*(.064*sin(5*a+12*z)+.037*cos(7*a-8*z+s*.26))
        k+=pinch*(.046*cos(6*a+13*z)+.091*sin(87*z+2*a+.44*s)+.057*sin(a*3-z*39))
        h=z+pinch*(.009*cos(a*2+s*.6)+.006*sin(3*a-16*z))
        return (s*(c+rx*k*cos(a)),y+ry*k*sin(a),h)
    b.grid('Silk',[[sleeve(row[0],tau*j/44) for j in range(44)] for row in stripe(armrows,2)],arm_w,True,s<0)
    bracer=[(.85,.032,.031,.345,.035),(.866,.036,.035,.343,.034),(.918,.038,.039,.329,.026),(.978,.046,.047,.309,.016),(1.024,.055,.056,.296,.013),(1.04,.059,.061,.291,.01)]
    b.ring('Wrap',[(z,rx,ry,x*s,y) for z,rx,ry,x,y in bracer],fore,28)
    b.ring('Velvet',[(1.011,.051,.054,.303*s,.014),(1.025,.061,.061,.297*s,.013),(1.038,.063,.061,.294*s,.012)],arm_w,26)
    if s==1:
        # 双面绣落在衣袖外侧，正背镜头都能看到肩部识别纹样。
        for sign in (1,-1):
            def shell(x,z):
                rx,ry,c,y=soft_curve(armrows,z)
                k=(x-c)/rx
                return (x,y+sign*(.004+ry*sqrt(max(.05,1-k*k))),z)
            twig=[shell(.181+.084*u+.006*sin(7*u),1.362-.117*u) for u in [i/22 for i in range(23)]]
            b.tube('Stem',twig,.0011,arm_w,5)
            for j in [4,11,18]:
                x,y,z=twig[j]
                flower((x,y+sign*.001,z),.012 if j==11 else .0088,arm_w,sign)
                b.tube('Thread',[twig[j],shell(x-.023,z-.007)],.001,arm_w,4)
    for k in range(7):
        path=[]
        for j in range(40):
            a=tau*j/39
            h=.86+.0274*k+.014*sin(a+k*.87)
            rx,ry,x,y=curve(bracer,h)
            path.append((x*s+cos(a)*rx,y+sin(a)*ry,h))
        b.tube('Velvet',path,.0035,fore)
        if k in (0,6):b.tube('Thread',[(x+.005*cos(tau*j/39),y+.005*sin(tau*j/39),z) for j,(x,y,z) in enumerate(path)],.0017,fore,5)
    b.ring('Skin',[(z,rx,ry,x*s,y) for z,rx,ry,x,y in [(.878,.026,.026,.34,.03),(.844,.022,.027,.347,.035),(.805,.019,.036,.354,.041),(.787,.015,.036,.356,.044),(.774,.012,.026,.355,.046)]],hand,20)
    for k in range(5):
        name='Finger'+key+str(k)
        if k==4:
            root=V((s*.347,.056,.829));end=V((s*.332,.099,.776))
        else:
            root=V((s*.356,.07-.0163*k,.792-.002*(1-k)))
            end=V((s*.342,.086-.020*k,.70+[.013,.007,.015,.031][k]))
        mid=root.lerp(end,.55);mid.x+=s*.007
        bone(name,hand,root,mid);bone(name+'b',name,mid,end)
        pts=[root,root.lerp(mid,.72),mid,mid.lerp(end,.69),end,end+V((-s*.002,0,-.004))]
        b.tube('Skin',pts,[.013,.009,.009,.0078,.006,.001],lambda p:blend(name,name+'b',(.011+mid.z-p[2])/.022),9)
    b.finish()
    # 裤腿沿膝关节布置多道边圈，靴筒和足底分组。
    bone(thigh,'Hips',(s*.093,0,.926),(s*.098,.016,.497))
    bone(shin,thigh,(s*.098,.016,.497),(s*.105,0,.087))
    bone(boot,shin,(s*.105,0,.087),(s*.105,.174,.043))
    b=Mesh('Leg'+key)
    trouser=[(.224,.048,.053),(.299,.056,.061),(.338,.058,.065),(.36,.069,.072),(.398,.068,.066),(.455,.068,.071),(.483,.065,.074),(.5,.066,.075),(.522,.069,.08),(.555,.074,.081),(.643,.082,.093),(.751,.087,.10),(.825,.092,.113),(.901,.076,.096),(.931,.059,.082)]
    def leg_w(p):
        z=p[2]
        if z>.78:return blend(thigh,'Hips',(z-.815)/.14)
        return blend(shin,thigh,(z-.429)/.14)
    b.ring('Pants',[(z,r,d,(.098+.01*(.6-z))*s,.012*sin((z-.14)*3.9)) for z,r,d in trouser],leg_w,30,lambda a,z:.028*sin(6*a-15*z)+.025*sin(4*a+36*z))
    b.ring('Boot',[(z,r,d,.105*s,0) for z,r,d in [(.073,.046,.051),(.107,.045,.051),(.128,.043,.053),(.14,.044,.049),(.161,.042,.05),(.176,.043,.046),(.241,.051,.058),(.309,.062,.065),(.349,.064,.069),(.36,.061,.066)]],shin,24)
    for h in (.322,.348):
        b.tube('Thread' if h>.33 else 'Wrap',[(.104*s+.064*cos(i*tau/26),.069*sin(i*tau/26),h+.014*sin(i*tau/26)) for i in range(27)],.0024 if h>.33 else .008,shin)
    for tag,tab in [('Sole',[(.001,.048,.121,.054),(.01,.051,.126,.054),(.025,.051,.124,.054)]),('Boot',[(.021,.05,.123,.054),(.042,.05,.122,.054),(.056,.049,.112,.051),(.066,.046,.096,.036),(.084,.045,.066,.012),(.112,.043,.05,.002),(.131,.034,.038,0)])]:
        b.ring(tag,[(z,r,d,.105*s,y) for z,r,d,y in tab],boot,30)
    b.ring('Sole',[(.001,.048,.121,.105*s,.054),(.0001,.001,.001,.105*s,.054)],boot,30)
    b.tube('Gold',[(.105*s+.052*cos(k*tau/32),.054+.124*sin(k*tau/32),.023) for k in range(33)],.0013,boot,5)
    b.tube('Thread',[(.105*s+j*.0037,.148-.022*abs(j)/10,.061-.013*(j/10)**2) for j in range(-10,11)],.0018,boot,5)
    b.finish()
# 青色里片分裁到后中线，月白纱仅覆侧缝，前襟在腹部交叠。
mat('Chiffon','f8f5ed',.4)

def make_skirt(s,key,layer,tag):
    name=layer+key
    cloth=Mesh(name)
    gauze=layer=='Veil'
    front=layer=='Front'

    def ease(a,b,t):
        w=clamp((t-a)/(b-a))
        return w*w*(3-2*w)

    # 各片下摆从整幅绸面上裁出。后中逐渐提起，左右留不同的拖尾长度。
    def length(u):
        if front:
            return .449+.247*ease(.05,.98,u)+.039*sin(pi*u)+.051*s
        if gauze:
            return .635+.079*sin(pi*(u+.127))-.073*u*u-.023*s
        return .699+.129*sin(pi*(u-.068))-.099*u**4-.021*s

    def drape(u,v,d=0):
        h=v*length(u)
        seat=1-exp(-9*h)
        free=ease(.026,.157,h)
        sweep=ease(.14,.97,v)
        # 根部不叠厚度，离开腰封后再放出臀围、活动量与两层之间的空隙。
        rx=.148+.069*seat-.0035*exp(-((h-.034)/.027)**2)
        ry=.113+.063*seat
        scallop=.044*sin(tau*v-.59*s)*v
        if front:
            start=(-.738 if s>0 else .042)+(.99 if s>0 else .479)*ease(.055,1,v)
            a=mix(start,1.48+.093*sweep,u)+scallop
            rx+=.015*free+.048*v*v
            ry+=(.057 if s>0 else .011)*free+.025*v*v
        else:
            if gauze:
                a=mix(1.02+.119*sweep+.13*sin(tau*v),2.74-.40*sweep+.077*sin(pi*v),u)
                rx+=free*.042+.095*v**1.64
                ry+=free*.053+.099*v**1.72
            else:
                split=ease(.43,1,v)
                inside=pi+(.112 if s>0 else -.016)*(1-split)-(.184+.04*s)*split
                a=mix(1.059+.275*sweep,inside,u)
                rx+=.10*v**1.81
                ry+=.085*v**1.81+.007*s*free*ease(.64,1,u)
            a+=scallop*sin(pi*u)+.16*v*sin(pi*v*1.31)

        # 大褶从腰侧向后偏转，窄褶在摆尾渐显，纱边末段向外翻卷。
        phase=a*8.1+.82*sin(4.7*v-.65)+.27*s
        fold=(.005+.017*v)*sin(phase)+.006*v*cos(phase*1.83-1.6*v)
        fold*=free*(.71 if front else .88 if gauze else 1)
        roll=ease(.82,1,v)*(.5+.5*sin(a*5.47+1.3*s))
        curl=roll*(.039 if gauze else .018)
        radial=fold+curl+d
        x=s*(rx+radial)*sin(a)
        y=(ry+.89*radial)*cos(a)
        if not front:
            y-=.083*sweep-.023*v*sin(tau*v)
        return (x,y,.966-h+curl*.69)

    addchain(name,'Hips',[drape(.50,j/5) for j in range(6)])

    # 二次样条分配给相邻三节；缝在腰封内的顶点保持固定，过渡区最多四个影响骨。
    def skin(u,v):
        h=v*length(u)
        release=ease(.029,.132,h)
        p=5*h/length(.5)
        k=math.floor(p)
        t=p-k
        result={'Hips':1-release}
        for j,f in ((k,.5*(1-t)**2),(k+1,.5+t*(1-t)),(k+2,.5*t*t)):
            bone_name=name+str(max(1,min(5,j)))
            result[bone_name]=result.get(bone_name,0)+release*f
        return result

    # 主面、织边和刺绣均按同一个裁片坐标取样，保留每个顶点对应的蒙皮权重。
    def patch(material,cols,rows,uv,offset=0,reverse=False):
        points=[]
        weights=[]
        for j in range(rows+1):
            row=[]
            for i in range(cols+1):
                u,v=uv(i/cols,j/rows)
                row.append(drape(u,v,offset))
                weights.append(skin(u,v))
            points.append(row)
        it=iter(weights)
        cloth.grid(material,points,lambda p:next(it),flip=(s<0)!=reverse)

    cols=40 if front else 48
    rows=44
    patch(tag,cols,rows,lambda u,v:(u,v))
    edge='Cloud' if gauze else 'Velvet'
    for start in (0,.989):
        patch(edge,1,rows,lambda u,v:(start+.011*u,v),.0012)
    patch(edge,cols,1,lambda u,v:(u,.989+.011*v),.0013)

    # 仅留一道金线。长摆的线尾沿弧线扬起，停在三枚错落的桃瓣下方。
    if not gauze:
        def gold(u,v):
            t=.024+.952*u
            lift=.099*ease(.39,.99,t) if not front else .018*t
            return (t,.971-lift+.013*sin(t*tau*1.27)+(.0036 if front else .0028)*(v-.5))
        patch('Thread',72,1,gold,.0027)
    if layer=='Skirt' or (front and s>0):
        # 顺下摆的水纹在中段收拢，线宽随落笔逐渐变细。
        for j in range(2):
            def stream(u,v):
                a=.21+.51*u+.024*j
                c=.918-.188*u+.055*sin(2*pi*u+.41*j)+.018*j
                return a,c+(v-.5)*(.001+.003*sin(pi*u))
            patch('Thread',68,1,stream,.0035)
    if layer=='Skirt':
        for a,c,dx,dy in ((.659,.846,.062,-.034),(.726,.801,-.021,-.044),(.772,.793,.049,-.019)):
            def petal(u,v):
                width=(u-.5)*(.001+.031*sin(pi*v)**.72*(.64+.69*v))
                return (a+dx*v+width,c+dy*v+width*dx*.69)
            patch('Petal',4,10,petal,.0032,True)
    cloth.finish()

for s,key in ((1,'R'),(-1,'L')):
    make_skirt(s,key,'Skirt','Blue')
    make_skirt(s,key,'Veil','Chiffon')
    make_skirt(s,key,'Front','Blue' if s>0 else 'Velvet')
# 青釉背剑与环形护手，独立蒙皮，飞行时切换可见性。
b=Mesh('BackSword')
a=V((-.281,-.387,.56));d=V((.246,-.144,1.443))
axis=(d-a).normalized()
bar=V((axis.z,0,-axis.x))
b.tube('Lacquer',[a,d],[.019,.027],'Chest',14)
b.tube('Wrap',[d,d+axis*.226],[.014,.013],'Chest',14)
for t in [.015,.045,.52,.541,.85,.87,.966,.982,1]:
    p=a.lerp(d,t)
    b.tube('Gold',[p-axis*.003,p+axis*.003],.021+t*.007,'Chest',12)
for j in range(8):
    p=d+axis*(j*.024+.021)
    b.tube('Gold' if j in (1,7) else 'Blue',[p,p+axis*.006],.015,'Chest',10)
for j in [-1,1]:
    b.tube('Gold',[d+bar*j*.091*k/12-axis*.024*(k/12)**2 for k in range(13)],[.018-.007*k/12 for k in range(13)],'Chest',10)
    b.bead('Gold',d+bar*j*.091-axis*.024,.013,'Chest')
b.bead('Gold',d,.033,'Chest')
b.bead('Jade',d+V((0,-.026,0)),.016,'Chest')
b.bead('Gold',a,.02,'Chest',(1,1,1.32))
end=d+axis*.224
b.bead('Gold',end,.019,'Chest')
b.bead('Jade',end+axis*.016,.015,'Chest')
cord=[end-V((0,.018*k/3,.227*k/3)) for k in range(4)]
addchain('Charm','Chest',cord)
def stringw(v):return chain('Charm',3,(end.z-v[2])/.227)
b.tube('Petal',cord,.0026,stringw)
flower(end-V((0,.012,.081)),.019,stringw,-1)
for i in range(12):
    a=i*tau/12
    b.tube('Petal' if i%4 else 'Thread',[end+V((.011*cos(a)*k,-.015+.012*k*sin(a),-.119-.108*k)) for k in [j/8 for j in range(9)]],.0029,stringw,5)
b.bead('Gold',cord[1],.008,stringw)
b.finish()
# 合并同材质几何体，保留背剑的独立可见性。
for ob in scene.objects:ob.select_set(ob.name!='BackSword')
bpy.context.view_layer.objects.active=scene.objects['Robe']
bpy.ops.object.join()
bpy.context.object.name='ZhaoxiDress'
if '--test-body' in sys.argv:
    pony=[(0,-.088,1.711),(-.005,-.177,1.655),(-.009,-.21,1.537),(-.007,-.238,1.411),(-.024,-.250,1.264),(-.051,-.251,1.138),(-.043,-.23,1.036)]
    test=Mesh('PreviewHead')
    test.bead('Skin',(0,0,1.591),.09,'Head',(1,1.11,1.24))
    test.finish()
else:
    from zhaoxi_head import build_head
    pony=build_head()
    for obj in scene.objects:
        if not obj.name.startswith('Zhaoxi_'):continue
        group='Pony' if obj.name=='Zhaoxi_Pony' else 'Head'
        mesh=obj.data
        # 形态键的基底与所有相对目标必须处于同一个空间。
        if mesh.shape_keys:
            for block in mesh.shape_keys.key_blocks:
                for pt in block.data:pt.co=fitted(group,pt.co)
            for v,pt in zip(mesh.vertices,mesh.shape_keys.key_blocks[0].data):v.co=pt.co
        else:
            for v in mesh.vertices:v.co=fitted(group,v.co)
        mesh.update()
addchain('Pony','Head',pony)
# 按真实关节方向建立骨架，所有顶点都需要有效蒙皮权重。
bpy.ops.object.select_all(action='DESELECT')
arm=bpy.data.armatures.new('Zhaoxi')
rig=bpy.data.objects.new('ZhaoxiRig',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,parent,p,q in bones:
    e=arm.edit_bones.new(name)
    e.head=p;e.tail=q
    if parent:e.parent=arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for ob in list(scene.objects):
    if ob.type!='MESH':continue
    valid={g.index for g in ob.vertex_groups if arm.bones.get(g.name)}
    for v in ob.data.vertices:
        assert abs(sum(i.weight for i in v.groups if i.group in valid)-1)<.001,(ob.name,v.index)
    ob.parent=rig
    mod=ob.modifiers.new('骨骼变形','ARMATURE')
    mod.object=rig
arm.display_type='OCTAHEDRAL'
bpy.context.view_layer.update()
model='zhaoxi' if '--test-body' not in sys.argv else 'bodytest'
out=base.parent/'public'/'models'/(model+'.glb')
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_skins=True,export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_attributes=False)
if model=='bodytest' or '--rest' in sys.argv:
    print('仅导出基础骨架，保留原有 Blender 时间轴文件')
    sys.exit(0)
# 运行时录制的逐骨世界空间增量可导回源文件，预览与浏览器一致的姿势。
record=base/'照溪动作.json'
if record.exists():
    clips=json.loads(record.read_text('utf-8'))
    scene.render.fps=clips['fps']
    for name,samples in clips['clips'].items():
        rig.animation_data_create()
        action=bpy.data.actions.new(name)
        action.use_fake_user=True
        rig.animation_data.action=action
        rest={b.name:b.matrix_local.to_quaternion() for b in arm.bones}
        prev={}
        for j,sample in enumerate(samples):
            delta={k:Quaternion((w,x,-z,y)).normalized() for k,(x,y,z,w) in zip(clips['names'],sample[1:])}
            for pb in rig.pose.bones:
                q=rest[pb.name]
                local=q.inverted() @ (delta[pb.parent.name].inverted() if pb.parent else Quaternion()) @ delta[pb.name] @ q
                if pb.name in prev and prev[pb.name].dot(local)<0:local.negate()
                prev[pb.name]=local
                pb.rotation_mode='QUATERNION'
                pb.rotation_quaternion=local
                pb.keyframe_insert(data_path='rotation_quaternion',frame=j+1,group=pb.name)
            x,y,z=sample[0]
            root=rig.pose.bones['Root']
            root.location=rest['Root'].inverted() @ V((x,-z,y))
            root.keyframe_insert(data_path='location',frame=j+1,group='Root')
        scene.frame_end=len(samples)
    scene.frame_set(1)
    # 同一套骨架动作保存在交换文件，游戏另行实时计算风和转弯。
    bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_skins=True,
        export_animations=True,export_animation_mode='ACTIONS',export_frame_range=False,export_force_sampling=True,
        export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_attributes=False)
    # 只有源场景需要脚下的演示剑。浏览器复用云海场景中的同一资源。
    with bpy.data.libraries.load(str(base/'云海仙门.blend'),link=False) as (src,dst):
        dst.objects=[n for n in src.objects if n.startswith('FlyingSword')]
    for o in dst.objects:
        scene.collection.objects.link(o)
    blade=scene.objects['FlyingSword']
    blade.location=(0,0,-.058)
    scabbard=scene.objects['BackSword']
    for frame in (1,18,19,21,22,24,26,28,340,347,349,350,352,354,356,357,358,360,363,373):
        t=(frame-1)/24-.54
        ratio=clamp(min((t-.21)/.40,(14.2-t-.16)/.39))
        blade.scale=(.90*ratio,.665*ratio,.83*ratio)
        blade.keyframe_insert(data_path='scale',frame=frame)
        scabbard.hide_viewport=scabbard.hide_render=(.21<t<14.04)
        scabbard.keyframe_insert(data_path='hide_viewport',frame=frame)
        scabbard.keyframe_insert(data_path='hide_render',frame=frame)
    for f,key in [(1,'灵树前'),(18,'起势'),(37,'踏剑'),(88,'巡航'),(154,'转向'),(246,'穿云'),(331,'收势'),(348,'屈膝'),(366,'归剑')]:
        scene.timeline_markers.new(key,frame=f)
    for frame in [55,130,205,255,316]:
        scene.frame_set(frame)
        for k in ('FootL','FootR'):
            assert abs(rig.pose.bones[k].head.z-.087)<.001,(frame,k,rig.pose.bones[k].head.z)
    scene.frame_set(1)
    print('动作与脚底高度验证通过')
scene.unit_settings.system='METRIC'
for scr in bpy.data.screens:
    for ar in scr.areas:
        if ar.type=='VIEW_3D':
            space=ar.spaces.active
            space.overlay.show_overlays=False
            space.shading.type='MATERIAL'
            space.shading.color_type='MATERIAL'
            space.region_3d.view_distance=2.61
            space.region_3d.view_location=V((0,0,.885))
            space.region_3d.view_rotation=Quaternion((0,0,1),pi-.35) @ Quaternion((1,0,0),1.48)
            space.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=str(base/'照溪.blend'))
print('骨骼数量',len(bones))
