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
for tag,color in dict(Silk='f7eee1',Cloud='fff8ec',Blue='3d818b',Aqua='68a6a8',Petal='ee907f',Velvet='285563',Wrap='193947',Pants='192b3e',Sole='151822',Skin='f5c6aa',Stem='855046').items():mat(tag,color)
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
        data.from_pydata(self.verts,[],self.faces)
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
    bones.append((key,parent,p,q))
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
# 上衣用起伏胸背曲线收出腰身，叠襟沿椭圆曲面贴合。
b=Mesh('Robe')
body=[(.924,.149,.108),(.939,.149,.111),(.949,.139,.108),(.978,.136,.101),(1.029,.123,.096),(1.055,.135,.107),(1.071,.133,.108),(1.113,.143,.114),(1.165,.147,.118),(1.218,.156,.135),(1.254,.164,.144),(1.292,.168,.136),(1.334,.183,.112),(1.367,.199,.096),(1.39,.171,.084),(1.412,.088,.065),(1.426,.064,.061)]
def wrinkle(a,z):return (.012+.034*exp(-((z-1.09)/.07)**2))*(sin(a*11+z*6)+.58*cos(a*17-z*22))
def fabric(z,a,d=0):
    rx,ry=curve(body,z)
    k=1+wrinkle(a,z)
    return ((rx*k+d)*sin(a),(ry*k+d)*cos(a),z)
b.ring('Pants',[(.75,.144,.089),(.79,.16,.092),(.861,.156,.103),(.936,.128,.099)],'Hips',40)
b.ring('Silk',body,bodyweight,56,lambda a,z:wrinkle(pi/2-a,z))
# 领座从后颈收拢，内层压在交领之下，俯视时遮住颈肩之间的缝隙。
b.ring('Velvet',[(1.414,.073,.067),(1.428,.066,.063),(1.441,.054,.055),(1.442,.047,.049),(1.438,.035,.038)],'Chest',48)
b.tube('Aqua',[(.058*cos(tau*j/48),.056*sin(tau*j/48),1.439) for j in range(49)],.0028,'Chest',7)
for s in (-1,1):
    for j,(tag,width) in enumerate([('Velvet',.466),('Aqua',.417),('Blue',.366)]):
        rows=[]
        for k in range(33):
            u=k/32;z=1.437-u*(.432 if s==1 else .269)
            a=-s*(.871-2.17*u)
            rows.append([fabric(z,a+width*(i/10-.5)*2,.007+j*.0021+(s+1)*.0029) for i in range(11)])
        b.grid(tag,rows,bodyweight)
        if j==2:b.tube('Thread',[r[-1] for r in rows],.0013,bodyweight,5)
    for j in range(3):
        b.tube('Aqua' if j!=1 else 'Thread', [fabric(1.421-.054*sin(v)-j*.009,s*(1.09+v*.68),.008) for v in [i*pi/28 for i in range(29)]],.006 if j!=1 else .0014,'Chest')
# 后背浅绣和前肩一枝桃花
def flower(pos,r,w,sign=1):
    x,y,z=pos
    for i in range(5):
        a=tau*i/5+.4
        b.bead('Petal',(x+r*.58*cos(a),y,z+r*.58*sin(a)),r*.48,w,(1,.28,1),7)
    b.bead('Thread',(x,y+sign*.0024,z),r*.31,w,n=7)
for i in range(3):
    path=[fabric(1.286+.077*k/14,.89+.31*k/14+.105*i,.016) for k in range(15)]
    b.tube('Stem',path,.0011,'Chest',4)
    flower(path[4+i*4],.016,'Chest')
for i in range(3):
    b.tube('Thread',[fabric(1.225+.156*(1-k/31)**1.4+.012*sin(k*.3+i),pi+.59-.83*k/31+.09*i,.004) for k in range(32)],.001,'Chest',4)
flower(fabric(1.29,pi+.37,.007),.013,'Chest',-1)
# 腰封、叠缠带、环佩、流苏
sash=[(.907,.209,.164),(.914,.211,.165),(.948,.181,.148),(.971,.15,.119),(1.014,.14,.113),(1.043,.144,.118),(1.054,.138,.111)]
b.ring('Wrap',sash,'Hips',44)
b.tube('Velvet',[(.211*cos(tau*i/64),.165*sin(tau*i/64),.912) for i in range(65)],.006,'Hips',6)
b.tube('Thread',[(.216*cos(tau*i/64),.17*sin(tau*i/64),.913) for i in range(65)],.0015,'Hips',5)
for k in range(2):
    z=.986-.009*k
    b.tube('Thread',[(.156*cos(a),.132*sin(a),z+.023*cos(2*a)) for a in [tau*j/56 for j in range(57)]],.0011,'Hips',5)
for j,tag in enumerate(('Velvet','Lacquer','Velvet','Gold','Thread')):
    a=[k*tau/60 for k in range(61)]
    h=[.953,.992,1.025,.961,1.028][j]
    p=[]
    for t in a:
        z=h+.015*sin(t*2+j)
        x,y=curve(sash,z)
        d=.002 if j<3 else .013
        p.append(((x+d)*cos(t),(y+d)*sin(t),z))
    b.tube(tag,p,.009 if j<3 else .0019,'Hips',7)
jade=V((-.119,.132,.972))
b.tube('Jade',[jade+V((.039*cos(a),.032*cos(a),.05*sin(a))) for a in [tau*i/36 for i in range(37)]],.0105,'Hips',10)
b.bead('Gold',jade+V((0,0,.048)),.013,'Hips')
bob=(-.135,.156,.927)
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
        if z>1.233:return blend('Collar'+key,arm,(1.39-z)/.10)
        return blend(arm,fore,(1.155-z)/.118)
    armrows=[(1.401,.0001,.0001,.154,0),(1.398,.021,.033,.161,0),(1.384,.052,.059,.175,0),(1.362,.069,.076,.183,0),(1.342,.074,.081,.19,0),(1.309,.070,.078,.205,0),(1.273,.066,.075,.218,0),(1.24,.067,.074,.23,.001),(1.205,.068,.071,.239,.002),(1.17,.076,.075,.251,0),(1.146,.078,.079,.261,0),(1.135,.074,.075,.263,-.003),(1.121,.084,.084,.27,-.002),(1.096,.088,.079,.279,.003),(1.082,.08,.076,.286,.001),(1.073,.09,.081,.286,.002),(1.052,.087,.076,.29,.002),(1.037,.068,.07,.296,.008),(1.022,.051,.055,.299,.011),(1.009,.046,.049,.301,.015)]
    def creases(a,z):
        k=clamp((1.35-z)*3.7)
        return k*(.064*sin(7*a+z*11)+.048*cos(11*a+z*25)+.038*sin(a*3-z*42))
    b.ring('Silk',[(z,rx,ry,s*x,y) for z,rx,ry,x,y in armrows],arm_w,36,creases)
    bracer=[(.85,.032,.031,.345,.035),(.866,.036,.035,.343,.034),(.918,.038,.039,.329,.026),(.978,.046,.047,.309,.016),(1.024,.055,.056,.296,.013),(1.04,.059,.061,.291,.01)]
    b.ring('Wrap',[(z,rx,ry,x*s,y) for z,rx,ry,x,y in bracer],fore,28)
    b.ring('Velvet',[(1.011,.051,.054,.303*s,.014),(1.025,.061,.061,.297*s,.013),(1.038,.063,.061,.294*s,.012)],arm_w,26)
    if s==1:
        # 双面绣落在衣袖外侧，正背镜头都能看到肩部识别纹样。
        for sign in (1,-1):
            def shell(x,z):
                rx,ry,c,y=curve(sorted(armrows),z)
                k=(x-c)/rx
                return (x,y+sign*(.004+ry*sqrt(max(.05,1-k*k))),z)
            twig=[shell(.181+.084*u+.006*sin(7*u),1.362-.117*u) for u in [i/22 for i in range(23)]]
            b.tube('Stem',twig,.0011,arm_w,5)
            for j in [4,11,18]:
                x,y,z=twig[j]
                flower((x,y+sign*.001,z),.015 if j==11 else .0105,arm,sign)
                b.tube('Thread',[twig[j],shell(x-.023,z-.007)],.001,arm_w,4)
    for k in range(7):
        path=[]
        for j in range(40):
            a=tau*j/39
            h=.86+.0274*k+.014*sin(a+k*.87)
            rx,ry,x,y=curve(bracer,h)
            path.append((x*s+cos(a)*rx,y+sin(a)*ry,h))
        b.tube('Velvet',path,.0055,fore)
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
# 青色里片、月白外片、侧襟均为独立曲面。金线与同处面料共用骨权重。
for s,key in [(1,'R'),(-1,'L')]:
    for layer,name,tag in [(0,'Skirt','Blue'),(1,'Veil','Silk'),(2,'Front','Aqua')]:
        b=Mesh(name+key)
        def drape(u,v,d=0):
            if layer==0:
                a=mix(1.08+.24*v,3.32-.135*v,u)
                h=.699+.098*cos(3.1*u-.69)+.027*sin(u*6)
                vol=.093*v
            elif layer==1:
                a=mix(1.19+.18*v,3.19-.68*v,u)
                h=.337+.395*(1-u)**1.68+.05*sin(pi*u)
                vol=.139*v+.011*clamp(v*6)
            else:
                a=mix(-.66+.84*v if s==-1 else .047+.4*v,1.58,u)
                h=.311+.311*u-.055*s
                vol=.037*v+(.011 if s==-1 else -.011)
            z=.966-v*h
            crease=.012*sin(a*16+2.8*v+s)+.016*cos(a*9-v*1.41)+.007*cos(a*21+2*v)
            ease=1-exp(-9*v)
            if layer==2:
                # 交叠的短襟在腰封内共用褶向，下摆放开。
                crease*=.32+.68*clamp(v*1.4-.33)
                ease=1-exp(-5*(.966-z)/.33)
            f=.157+.04*ease+vol+crease*(v+.25)+d
            g=.119+.038*ease+vol*.66+crease*(v+.17)+d
            if layer==2 and s==-1:g+=.013*ease*(1-u)
            return (s*f*sin(a),g*cos(a)-v*v*(.028 if layer<2 else 0),z)
        bonebase=name+key
        n=5
        addchain(bonebase,'Hips',[drape(.49,k/n) for k in range(n+1)])
        def weights(p):
            x,y,z=p
            v=(.966-z)/[.72,.58,.445][layer]
            if v<.133:return blend('Hips',bonebase+'1',v/.133)
            return chain(bonebase,n,v)
        rows=32
        cols=33
        if layer==2:tag='Blue' if s==-1 else 'Silk'
        b.grid(tag,[[drape(k/cols,j/rows) for k in range(cols+1)] for j in range(rows+1)],weights,flip=s<0)
        for u in (0,1):
            b.tube('Cloud' if layer==1 else 'Velvet',[drape(u,k/rows,.0009) for k in range(rows+1)],.0025,weights,5)
        for v in [1,.984]:
            b.tube('Thread',[drape(k/cols,v,.0018) for k in range(cols+1)],.0015 if v==1 else .00092,weights,5)
        for j in range(3):
            path=[]
            for k in range(38):
                a=k/37
                u=.04+.88*a
                v=.927-.035*j-.039*sin(a*9+j*.55)-a**3*.164
                path.append(drape(u,v,.0029))
            b.tube('Thread',path,.0012,weights,4)
        if not layer:
            p=V(drape(.69,.803,.006))
            b.bead('Petal',p,.011,weights,(1,.44,1.28),9)
        b.finish()
# 青釉背剑与环形护手，独立蒙皮，飞行时切换可见性。
b=Mesh('BackSword')
a=V((-.255,-.314,.56));d=V((.246,-.144,1.443))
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
if model=='bodytest':sys.exit(0)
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
