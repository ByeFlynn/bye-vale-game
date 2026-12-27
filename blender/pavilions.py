"""桃溪村、云台、天门及御剑的参数化构件。建筑正面朝本地负纵轴。"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from craft import *

for tag,color in {'lacquer':'783329','wall':'ab8b63','tile':'243a54','celadon':'357d84','moonstone':'deedf3','filigree':'f2bd5a','window':'ffb55b','lamp':'f96326','aqua':'72f2e4','jadeite':'71a294','linen':'556a7b','leaf':'69955b','copper':'946026','redsilk':'b82a2c'}.items():
    ma=bpy.data.materials.new(tag)
    ma.diffuse_color=tuple((n/255)**2.2 for n in bytes.fromhex(color))+(1,)
    if tag in ['lamp','window','aqua']:
        ma.use_nodes=True
        bs=ma.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Emission Color'].default_value=ma.diffuse_color
        bs.inputs['Emission Strength'].default_value=2.0
    mats[tag]=ma

def box(m,tag,x,y,z,w,d,h,c=0):
    m.beam(tag,(x-w/2,y,z),(x+w/2,y,z),d,h,c)
def pole(m,mat,x,y,z,h,r,n=10):
    m.loft(mat,(x,y,z),[(0,r),(h,r)],n,smooth=True)
def bead(m,mat,p,r,h=1):
    m.loft(mat,p,[(sin(q)*r*h,max(.001,cos(q)*r)) for q in [-1.55,-.91,-.32,.32,.91,1.55]],10,smooth=True)
def line(m,mat,p,w,k=6):
    m.tube(mat,p,[w]*len(p),k)
def lantern(m,x,y,z,k=1):
    p=(x,y,z)
    m.loft('lamp',p,[(h*k,r*k) for h,r in [(-.29,.117),(-.23,.208),(-.135,.244),(.135,.244),(.23,.208),(.29,.117)]],12,smooth=True)
    for sign in [-1,1]:
        pole(m,'filigree',x,y,z+sign*.27*k,.039*k,.169*k)
    pole(m,'redsilk',x,y,z-.56*k,.27*k,.036*k,6)
    pole(m,'copper',x,y,z+.29*k,.36*k,.014*k,6)
    for j in range(8):
        a=tau*j/8
        line(m,'copper',[(x+cos(a)*r*k,y+sin(a)*r*k,z+h*k) for h,r in [(-.25,.19),(-.135,.25),(.135,.25),(.25,.19)]],.008*k,4)

def roof(m,x,y,z,w,d,h,fine=False):
    # 以檐口到屋脊的连续曲面给出举折，四角逐渐抬升。
    def tile(t,b,off=0):
        return (x+t*(w-.43*d*b),y+d*b,z+h*(1-abs(b))**1.57+(.19+.31*abs(b))*h*abs(t)**6+off)
    steps=int(w*4.6)
    for sign in [-1,1]:
        rows=[[tile(j/steps,i/6*sign) for j in range(-steps,steps+1)] for i in range(7)]
        m.patch('tile',rows,reverse=sign==1)
        for j in range(-steps,steps+1):
            t=j/steps
            line(m,'roof',[tile(t,sign*i/6,.035) for i in range(7)],.041 if fine else .034,5)
            if fine:
                a=V(tile(t,sign))
                m.beam('filigree',a,a+V((0,.085*sign,0)),.064,.067,.02)
            if j%3==0:
                p=V(tile(t,sign,-.13))
                q=V(tile(t,sign*.6,-.31))
                m.beam('lacquer',p,q,.11,.14)
        for dz,r,mat in [(-.15,.111,'timber'),(-.047,.071,'celadon' if fine else 'tile'),(.031,.027,'filigree' if fine else 'roof')]:
            line(m,mat,[tile(j/steps,sign,dz) for j in range(-steps,steps+1)],r)
        for side in [-1,1]:
            pts=[tile(side,sign*i/6,.062) for i in range(7)]
            a=V(pts[-1])
            vec=V((side*.27,sign*.22,.28))
            pts.extend([a+vec,a+vec+V((side*.08,sign*.034,.25))])
            m.tube('roof',pts,[.112]*7+[.085,.012],7)
            if fine:line(m,'filigree',[V(p)+V((0,0,.092)) for p in pts],.024)
    line(m,'roof',[tile(i/12,0,.101) for i in range(-12,13)],.142,8)
    for sign in (-1,1):
        p=V(tile(sign,0,.065))
        line(m,'roof',[p+V((sign*.175*sin(t),0,.22*(1-cos(t)))) for t in [0,.55,1.1,1.68,2.2,2.78,3.3]],.079)
        bead(m,'filigree' if fine else 'roof',p+V((0,0,.47)),.095)
def bracket(m,x,y,z,k=1,mat='lacquer'):
    for i in range(3):
        box(m,mat,x,y,z+.19*i*k,(.46+i*.365)*k,.58*k,.17*k,.021)
        for s in [-1,1]:
            box(m,'copper',x+s*(.19+i*.155)*k,y,z+(.075+.19*i)*k,.125*k,(.68+.24*i)*k,.096*k,.018)

def dwelling(name,levels):
    m=Batch(name)
    box(m,'ashlar',0,0,.02,8.45,6.65,.67,.1)
    for i in range(3):
        box(m,'granite',0,-3.27-.29*i,.246-.105*i,2.99,.57,.205,.03)
    for k in range(levels):
        z=.36+3.36*k
        w,d=(3.75,2.58) if not k else (3.23,2.15)
        box(m,'wall',0,0,z+1.32,w*2,d*2,2.69)
        box(m,'timber',0,0,z+.34,w*2+.13,d*2+.1,.62)
        for s in [-1,1]:
            for i in range(-3,4):
                x=i*w/3
                box(m,'timber',x,d*s,z+1.3,.104,.24,2.74)
                if i%2:
                    pole(m,'lacquer',x,(d+.56)*s,z,2.88,.128)
                    pole(m,'granite',x,(d+.56)*s,z,.19,.19,8)
                    bracket(m,x,(d+.56)*s,z+2.41,.76)
            for j in [-2,0,2]:
                x=j*w/3
                door=j==0 and not k
                box(m,'timber',x,(d+.08)*s,z+1.37,2.16,.119,2.54,.026)
                for b in [-1,1]:
                    center=x+.475*b
                    box(m,'window',center,(d+.16)*s,z+1.48,.818,.062,1.27)
                    for i in [-1,0,1]:
                        box(m,'lacquer',center+i*.213,(d+.213)*s,z+1.5,.033,.033,1.33)
                        box(m,'timber',center,(d+.212)*s,z+1.49+i*.427,.85,.035,.036)
                    if door:bead(m,'gold',(x+b*.16,-d-.253,z+.7),.05)
            for i in [-1,1]:
                box(m,'window',w*s,i*1.12,z+1.47,.08,1.35,1.18)
                for j in range(-3,4):
                    box(m,'timber',(w+.054)*s,i*1.12+.21*j,z+1.47,.088,.068,1.28)
                box(m,'timber',w*s,i*1.12,z+1.47,.17,1.36,.068)
            for a in [2.32,2.57,2.9]:
                box(m,'lacquer',0,s*(d+.59),z+a,w*2+.59,.21,.125,.02)
            lantern(m,2.12*s,-d-.83,z+1.92)
        roof(m,0,0,z+3.02,w+1.06,d+1.32,1.53 if k==levels-1 else 1.2)
        if k:
            box(m,'timber',0,-d-.62,z+.05,7.73,1.52,.26,.017)
            for j in range(-10,11):pole(m,'lacquer',j*.362,-d-1.23,z,.81,.043,6)
            box(m,'lacquer',0,-d-1.23,z+.79,7.43,.113,.109,.019)
    m.finish()
dwelling('Lodge',1)
dwelling('Inn',2)
def stall():
    m=Batch('Market')
    for x in (-1.64,1.64):
        for y in (-.68,.68):
            pole(m,'timber',x,y,0,2.18+.32*y,.072,7)
        lantern(m,x,-.8,1.61,.57)
    for i in range(14):
        x=(i-6.5)*.278
        mat='redsilk' if i%4==0 else 'linen'
        m.beam(mat,(x,.99,2.52),(x,-.96,2.15),.285,.067)
        box(m,mat,x,-.946,2.04,.28,.035,.25)
    for x in (-1.36,1.36):
        box(m,'timber',x,0,.41,.12,1.21,.82)
    box(m,'timber',0,0,.813,3.58,1.28,.136,.022)
    for j in range(-2,3):
        x=j*.61
        m.loft('copper',(x,0,.89),[(0,.19),(.135,.273),(.156,.286)],10)
        for k in range(9):
            a=.79*k
            bead(m,['leaf','redsilk','gold'][j%3],(x+cos(a)*.16*(k!=8),sin(a)*.16*(k!=8),1.065+(k==8)*.12),.079)
    for j in range(3):
        x=2.02+j*.423
        m.loft('roof',(x,-.29,0),[(0,.14),(.12,.2),(.4,.216),(.54,.119),(.58,.135)],12,smooth=True)
        pole(m,'redsilk',x,-.29,.55,.044,.156)
    m.finish()
stall()
m=Batch('Kiosk')
for i in range(3):pole(m,'granite',0,0,-.16+i*.18,.24,3.26-i*.23,8)
for i in range(8):
    a=tau*i/8+pi/8
    pole(m,'lacquer',cos(a)*2.28,sin(a)*2.28,.41,3.54,.118)
    lantern(m,cos(a)*2.55,sin(a)*2.55,3.28,.8)
for i in range(8):
    a=tau*i/8+pi/8
    def rafter(t,u):
        r=3.58*t
        return (r*((1-u)*cos(a)+u*cos(a+pi/4)),r*((1-u)*sin(a)+u*sin(a+pi/4)),3.92+2.47*(1-t)**2+.47*t**3*(2*u-1)**2)
    m.patch('tile',[[rafter(i/8,j/12) for j in range(13)] for i in range(9)])
    for j in range(12):
        line(m,'roof',[rafter(i/8,j/12) for i in range(9)],.073 if j==0 else .023,5)
    line(m,'lacquer',[rafter(1,i/8) for i in range(9)],.094)
pole(m,'filigree',0,0,6.2,.71,.061)
bead(m,'gold',(0,0,6.53),.121,1.6)
m.finish()

# 水轮以轴心为局部原点，水斗、轮缘与辐条随同一个节点转动。
m=Batch('Waterwheel')
def ring(t,r,y):return V((r*sin(t),y,r*cos(t)))
for i in range(24):
    a=i*tau/24;b=(i+1)*tau/24
    for side in [-1,1]:
        y=side*.61
        for r in [3.13,3.54,.72]:
            m.beam('timber',ring(a,r,y),ring(b,r,y),.17,.17,.021)
        m.beam('timber',ring(a,.45,y),ring(a,3.52,y),.119,.15,.019)
        if i%2==0:m.beam('timber',ring(a,.76,y),ring(b,3.21,y),.087,.1)
        for r in [3.53,.73]:
            bead(m,'copper',ring(a,r,y+side*.09),.076)
    m.beam('timber',ring(a,3.53,-.78),ring(a,3.53,.78),.18,.38,.024)
    m.beam('timber',ring(a,3.43,-.755),ring(a,3.43,.755),.405,.096)
    if i%3==0:
        bead(m,'aqua' if i==0 else 'copper',ring(a,3.12,-.75),.14)
for r,d,mat in [(.52,1.74,'timber'),(.373,1.87,'copper'),(.17,2.32,'timber')]:
    m.tube(mat,[(0,-d/2,0),(0,d/2,0)],[r,r],20)
bead(m,'filigree',(0,-1.16,0),.199)
m.finish()
m=Batch('Stand')
for s in [-1,1]:
    for x in [-1.59,1.59]:
        m.beam('timber',(x,s*1.05,-4.5),(0,s*1.05,.29),.271,.28,.025)
    box(m,'timber',0,1.05*s,-.24,1.73,.38,.28,.028)
    box(m,'copper',0,1.05*s,.18,.63,.38,.16,.025)
m.finish()

# 低面数村民保留发髻、领襟、衣带、袖摆与鞋靴。
for j in range(3):
    m=Batch('Villager'+str(j))
    tag=['linen','redsilk','jadeite'][j]
    m.loft(tag,(0,0,0),[(.084,.32,.23),(.19,.317,.227),(.89,.16,.128),(1.04,.142,.128),(1.28,.226,.137),(1.364,.226,.131),(1.419,.08)],14,smooth=True)
    belt=['copper','jadeite','lacquer'][j]
    hair='ivory' if j==2 else 'hair'
    m.loft(belt,(0,0,.921),[(0,.171,.142),(.079,.164,.139)],16)
    for z in [.919,1]:
        m.loft('filigree',(0,0,z),[(0,.173,.144),(.009,.176,.144)],16)
    for z in [.106,.166]:
        m.loft('filigree',(0,0,z),[(0,.323,.234),(.012,.324,.236)],20)
    for k in range(8):
        a=tau*k/8+.12
        line(m,belt,[(.169*cos(a),.145*sin(a),.928),(.224*cos(a),.168*sin(a),.638),(.32*cos(a),.231*sin(a),.174)],.009)
    bead(m,'filigree',(0,-.152,.971),.034)
    bead(m,'aqua',(0,-.166,.97),.024)
    line(m,'filigree',[(.09,-.11,.942),(.113,-.141,.81),(.13,-.163,.706)],.009)
    bead(m,'jadeite',(.13,-.166,.7),.032,1.2)
    for s in [-1,1]:
        m.beam('charcoal',(s*.127,-.124,.072),(s*.127,.09,.072),.108,.127,.019)
        m.tube(tag,[(s*.218,0,1.326),(s*.27,-.058,1.06),(s*.195,-.208,.936)],[.085,.098,.143],10)
        bead(m,'skin',(s*.155,-.24,.94),.056)
        m.tube(belt,[(s*.218,-.176,.97),(s*.195,-.212,.936)],[.147,.146],12)
        m.tube('filigree',[(s*.202,-.202,.945),(s*.195,-.216,.936)],[.15,.15],12)
        line(m,'ivory',[(s*.081,-.056,1.433),(s*.069,-.141,1.345),(-s*.064,-.143,1.16)],.022)
        line(m,belt,[(s*.11,-.048,1.425),(s*.093,-.139,1.347),(-s*.092,-.127,1.093)],.013)
        if j==2:
            line(m,'filigree',[(s*.069,-.118,1.39),(s*.197,-.111,1.334),(s*.273,-.065,1.291)],.024)
            line(m,'ivory',[(s*.071,-.12,1.367),(s*.194,-.113,1.313),(s*.278,-.063,1.267)],.023)
    pole(m,'skin',0,0,1.33,.24,.069)
    bead(m,'skin',(0,0,1.541),.112,1.34)
    bead(m,hair,(0,.026,1.61),.122,.94)
    bead(m,hair,(0,.039,1.726),.069,1.12)
    pole(m,'filigree',0,.04,1.687,.026,.069,14)
    bead(m,'skin',(0,-.105,1.531),.016,1.26)
    for s in [-1,1]:
        bead(m,'skin',(.103*s,-.007,1.532),.026,1.42)
        line(m,'hair',[(.023*s,-.108,1.553),(.041*s,-.104,1.55),(.062*s,-.094,1.555)],.006)
        line(m,hair,[(.019*s,-.108,1.576),(.048*s,-.097,1.585),(.078*s,-.072,1.576)],.009)
        m.tube(hair,[(s*.066,-.055,1.657),(s*.097,-.061,1.558),(s*.101,-.046,1.47)],[.037,.019,.004],6)
    if j==1:
        bead(m,'redsilk',(.066,.031,1.724),.038)
        bead(m,'filigree',(.104,.028,1.723),.016)
    if j==0:
        m.loft('timber',(0,0,1.58),[(0,.367),(.024,.376),(.15,.092),(.17,.032)],20)
    if j==2:
        m.tube('ivory',[(0,-.078,1.498),(0,-.136,1.426),(0,-.18,1.293),(.008,-.206,1.21)],[.081,.074,.045,.003],10)
        for s in [-1,1]:
            m.tube('ivory',[(0,-.108,1.505),(.042*s,-.122,1.488),(.077*s,-.13,1.442)],[.011,.021,.003],8)
        pole(m,'filigree',-.32,-.252,1.46,.043,.033)
        pole(m,'timber',-.32,-.252,.02,1.53,.023)
        bead(m,'aqua',(-.32,-.252,1.62),.064)
    m.finish()
# 源文件中排开部件，导出库保留各个局部原点。
export('village')
for i,obj in enumerate(o for o in scene.objects if not o.parent):
    obj.location=V(((i%4)*12,(i//4)*12,4.5 if obj.name in ['Waterwheel','Stand'] else 0))
save('桃溪村')
for o in list(scene.objects):bpy.data.objects.remove(o,do_unlink=True)

# 三间石坊与浮台，柱基雕饰和牌匾均可在源模型中调整。
m=Batch('HeavenGate')
for x in [-8,-3.72,3.72,8]:
    h=9.8 if abs(x)<5 else 7.15
    p=(x,0,0)
    for z,w,d in [(0,1.21,.23),(.24,1.03,.17),(.42,.83,.88),(1.31,.915,.19),(1.51,.771,.13)]:
        box(m,'moonstone',x,0,z+d/2,w*2,w*2,d,.057)
    box(m,'moonstone',x,0,(h+1.06)/2,.971,1.02,h-.98,.091)
    for sign in [-1,1]:
        box(m,'filigree',x+sign*.347,-.516,(h+1.04)/2,.034,.032,h-1.56)
        for j in range(3):
            xx=x+sign*(.53+.215*j)
            box(m,'moonstone',xx,0,1.02,.31,1.38,2.4-.43*j,.081)
            bead(m,'moonstone',(xx,0,2.19-j*.217),.185)
    for z in [.42,1.27,1.51,h-1.38,h-.32]:
        w=1.718 if z<1.5 else 1.135
        box(m,'filigree',x,0,z,w,w,.066,.024)
    for s in [-1,1]:
        for j in range(5):
            a=j*2.39
            line(m,'filigree',[(x+.321*cos(a+i*.27)*(1-i/25),s*.534,1.81+.34*j+.31*sin(a+i*.27)*(1-i/25)) for i in range(25)],.022)
for x,w,z,h in [(0,4.02,9.89,2.11),(-5.931,2.318,7.37,1.42),(5.931,2.318,7.37,1.42)]:
    box(m,'celadon',x,0,z-.87,w*2,1.16,1.64,.055)
    for dz,mat,size in [(-1.66,'moonstone',.21),(-1.43,'filigree',.069),(-.61,'filigree',.085),(-.45,'moonstone',.18),(.28,'roof',.25)]:
        box(m,mat,x,0,z+dz,w*2+.39,1.43,size,.018)
    for i in range(-5,6):
        bracket(m,x+w*i/5,0,z-.265,.98,'celadon')
        a=x+i*w*.176
        line(m,'filigree',[(a+.32*cos(q*pi/12),-.604,z-1+.23*sin(q*pi/12)) for q in range(25)],.021)
    for sign in [-1,1]:
        a=x+sign*(w-.4)
        m.beam('celadon',(a,0,z-3),(a-1.48*sign,0,z-1.61),.633,.259,.05)
        for j in range(4):
            box(m,'filigree',a-.16*j*sign,-.35,z-2.54+.214*j,.38+.28*j,.046,.05)
    roof(m,x,0,z+.52,w+1.29,2.05,h,True)
box(m,'filigree',0,-.88,9.54,1.645,.22,3.34,.069)
box(m,'celadon',0,-1.021,9.54,1.453,.141,3.131,.045)
for s in [-1,1]:
    for z in [8.03,11.05]:bead(m,'filigree',(s*.714,-1.15,z),.097)
m.finish()
m=Batch('Terrace')
for h,r,tag in [(-.93,12.3,'granite'),(-.56,12.14,'moonstone'),(-.34,12.3,'moonstone'),(-.129,12,'moonstone')]:
    pole(m,tag,0,0,h,.13 if h>-.2 else .38,r,64)
for i in range(48):
    a=i*tau/48;b=(i+1)*tau/48
    if sin(a)<-.923 and sin(b)<-.923:continue
    def edge(t,z):return (11.5*cos(t),11.5*sin(t),z)
    m.loft('moonstone',edge(a,0),[(0,.23),(.19,.223),(.21,.154),(1,.155),(1.03,.201),(1.11,.201)],8,square=.56)
    bead(m,'moonstone',edge(a,1.26),.164,1.19)
    for height in [.31,.87]:
        m.beam('moonstone',edge(a,height),edge(b,height),.138,.216,.028)
for j in range(12):
    box(m,'moonstone',0,-11.35-j*.445,-.165-j*.185,7,.61,.325,.024)
for side in (-1,1):
    m.beam('granite',(side*3.61,-11.24,.14),(side*3.61,-16.81,-2.12),.445,.51,.075)
    m.beam('filigree',(side*3.61,-11.236,.42),(side*3.61,-16.79,-1.84),.046,.048)
box(m,'granite',0,-20.26,-2.53,7.94,7.69,.614,.062)
m.finish()
m=Batch('FlyingSword')
for s in (-1,1):
    m.patch('moonstone',[[(s*w,y,0),(0,y,.072),(-s*w,y,0),(0,y,-.049)] for w,y in [(.123,-1.15),(.118,.65),(.086,1.41),(.002,1.96)]],True,True)
    line(m,'aqua',[(s*w,y,.02) for w,y in [(.126,-1.15),(.121,.65),(.089,1.41),(.002,1.96)]],.024)
    line(m,'filigree',[(0,-1.13,0),(s*.24,-1.09,0),(s*.35,-.92,0)],.051)
m.beam('celadon',(0,-1.77,0),(0,-1.14,0),.091,.085,.02)
bead(m,'filigree',(0,-1.77,0),.095)
m.finish()
export('summit')
scene.objects['FlyingSword'].location=(0,-17,.7)
save('云海仙门')
