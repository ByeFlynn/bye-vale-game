import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from craft import *

# 少侠面朝本地正纵轴，关节原点与运行时走姿对应。
torso=Batch('Torso')
origin=(0,0,0)
def jewel(m,p,r,mat='gold',k=1):
    m.loft(mat,p,[(r*k*sin(a),r*cos(a)) for a in [-1.54,-1.05,-.64,0,.64,1.05,1.54]],10,smooth=True)
def braid(m,mat,pts,w=.006):
    m.tube(mat,pts,[w]*len(pts),6)

torso.loft('ivory',origin,[(.79,.186,.134),(.94,.146,.106),(1.06,.138,.117),(1.23,.191,.122),(1.345,.234,.117),(1.399,.166,.091),(1.43,.075,.072)],24,smooth=True)
torso.loft('skin',origin,[(1.39,.058),(1.53,.068)],16,smooth=True)
torso.loft('skin',origin,[(1.46,.029,.036,0,.042),(1.482,.061,.065,0,.023),(1.519,.082,.087,0,.011),(1.568,.096,.098),(1.63,.1,.104),(1.699,.078,.087),(1.726,.031)],24,smooth=True)
torso.loft('hair',origin,[(1.461,.074,.071,0,-.039),(1.542,.104,.075,0,-.037),(1.632,.114,.116,0,-.011),(1.703,.094,.103),(1.755,.044,.047),(1.76,.009)],24,smooth=True)
jewel(torso,(0,-.056,1.759),.074,'hair',1.06)
torso.loft('gold',(0,-.055,1.78),[(-.038,.074),(-.02,.081),(.005,.077),(.014,.065)],18)
jewel(torso,(0,-.132,1.773),.019,'jade')
braid(torso,'gold',[(-.138,-.051,1.761),(.124,-.053,1.79)],.006)
jewel(torso,(.125,-.053,1.79),.017)
for s in (-1,1):
    jewel(torso,(s*.094,-.002,1.532),.016,'skin',1.85)
    braid(torso,'hair',[(s*.095,.004,1.657),(s*.098,.047,1.584),(s*.09,.043,1.508),(s*.084,.067,1.394)],.011)
    braid(torso,'hair',[(s*.017,.096,1.573),(s*.041,.097,1.577),(s*.065,.083,1.58)],.0034)
    braid(torso,'hair',[(s*.021,.098,1.604),(s*.049,.096,1.61),(s*.069,.083,1.615)],.004)
    braid(torso,'cloth',[(s*.061,-.06,1.439),(s*.081,.042,1.427),(-s*.068,.115,1.192)],.023)
    braid(torso,'gold',[(s*.06,-.087,1.435),(s*.202,-.069,1.373),(s*.167,-.094,1.276),(s*.122,-.095,1.15),(s*.07,-.111,1.06)],.007)
    braid(torso,'sash',[(s*.066,-.072,1.44),(s*.146,-.083,1.366),(s*.097,-.116,1.27),(s*.057,-.129,1.209)],.016)
torso.loft('cloth',origin,[(.908,.169,.136),(.956,.165,.129),(1.014,.158,.13),(1.04,.153,.129)],28,smooth=True)
for h in [.923,1.014,1.036]:
    torso.loft('gold',origin,[(h,.166,.138),(h+.007,.166,.138)],28,smooth=True)
torso.loft('sash',origin,[(.942,.169,.14),(.989,.169,.14)],28,smooth=True)
jewel(torso,(0,-.138,.97),.044)
jewel(torso,(0,-.157,.97),.034,'jade')
# 背负长剑，剑鞘附以斜缠丝金扣。
p=V((-.348,-.215,.392));q=V((.292,-.198,1.544))
torso.beam('cloth',p,q,.055,.039,.006)
unit=(q-p).normalized()
for f in [0,.018,.52,.55,.58,.6,.89,.94,.99]:
    a=p.lerp(q,f)
    torso.beam('gold',a,a+unit*.018,.065,.048,.009)
torso.beam('gold',q+V((-.091,0,.051)),q+V((.091,0,-.051)),.032,.022,.005)
torso.tube('sash',[q,q+unit*.217],[.018,.015],10)
for f in range(7):braid(torso,'gold',[q+unit*(.032*f),q+unit*(.032*f+.006)],.018)
jewel(torso,q+unit*.221,.025)
# 云肩、大襟和双层护肩。
for sign in [-1,1]:
    for idx in range(3):
        rad=.071+.011*idx
        x=.183*sign
        torso.loft('cloth' if idx!=1 else 'sash',(x,0,1.377-.032*idx),[(-.024,rad,.129),(.013,rad,.124),(.051,.052,.077)],16,smooth=True)
        braid(torso,'gold',[(x+rad*cos(j*pi/12),.129*sin(j*pi/12),1.354-.032*idx) for j in range(25)],.005)
    for i in range(4):
        braid(torso,'gold',[(sign*(.056+.028*i+.036*sin(j*.22)),-.139,1.339-.011*j+.012*i) for j in range(12)],.0023)
    # 耳坠、簪花与发丝
    braid(torso,'gold',[(sign*.106,-.013,1.529),(sign*.111,-.019,1.449)],.003)
    jewel(torso,(sign*.111,-.019,1.449),.01,'jade',1.86)
    for j in range(6):
        angle=tau*j/6
        jewel(torso,(.11*sign+.026*cos(angle),-.067,1.773+.026*sin(angle)),.012,'ivory',1.35)
    for j in range(6):
        x=sign*(.032+j*.011)
        braid(torso,'hair',[(x,-.113,1.587),(x*.84,-.113,1.714),(x*.19,-.109,1.77)],.006)
    braid(torso,'skin',[(.002, .097,1.57),(0,.109,1.542),(0,.113,1.535)],.006)
    braid(torso,'ribbon',[(.019*sign,.1005,1.506),(0,.106,1.505)],.0028)
    jewel(torso,(.041*sign,.098,1.576),.0048,'hair')
for a in [-.24,0,.24]:
    braid(torso,'sash',[(.401,-.207,1.731),(.455+a*.06,-.224,1.66),(.421+a*.11,-.233,1.534)],.004)
    jewel(torso,(.421+a*.11,-.233,1.537),.009,'jade')
torso.finish()
for s,k in [(-1,'L'),(1,'R')]:
    a=Batch('Sleeve'+k)
    a.loft('ivory',origin,[(-.56,.117,.125,s*.09,.07),(-.411,.092,.133,s*.066,.034),(-.25,.072,.092,s*.044,.017),(-.156,.077,.084,s*.027,0),(-.038,.086,.093),(0,.078,.083),(.03,.036)],16,smooth=True)
    a.loft('cloth',origin,[(-.58,.124,.129,s*.093,.07),(-.51,.116,.136,s*.085,.065)],16,smooth=True)
    for v in (-.579,-.532,-.515):
        a.loft('gold',origin,[(v,.124,.137,s*.092,.067),(v+.006,.124,.137,s*.092,.067)],16)
    a.loft('skin',(s*.094,.102,-.57),[(-.107,.014,.025),(-.071,.032,.044),(0,.026,.038),(.04,.03)],10,smooth=True)
    a.finish((s*.207,0,1.343))
    leg=Batch('Leg'+k)
    leg.loft('charcoal',origin,[(-.827,.051,.062),(-.671,.056,.063),(-.39,.069,.07),(-.29,.08,.084),(0,.088,.102)],14,smooth=True)
    leg.loft('hair',origin,[(-.887,.056,.115,0,.049),(-.846,.06,.123,0,.051),(-.81,.061,.102,0,.043),(-.78,.053,.059)],16,smooth=True)
    leg.finish((s*.098,0,.9))
# 多层下摆采用褶皱网格，裙缘金线与衣褶共用形变。
robe=Batch('Coat')
def pleat(r,a,h,s):
    wave=1+.049*cos(a*14+s)+.022*sin(25*a)
    return (r*wave*cos(a),r*wave*1.02*sin(a)-.053*(1-h),h+.059*sin(a)*(1-h)+.022*sin(6*a)*(1-h))
def panel(mat,lo,hi,rows):
    robe.patch(mat,[[pleat(r,lo+(hi-lo)*j/90,h,k) for j in range(91)] for k,(r,h) in enumerate(rows)],smooth=True)
panel('cloth',0,tau,[(.338,.174),(.334,.24),(.29,.446),(.217,.76),(.158,.928)])
panel('ivory',1.86,7.19,[(.374,.211),(.361,.318),(.284,.57),(.224,.786),(.167,.924)])
panel('sash',4.15,5.28,[(.391,.191),(.368,.321),(.298,.56),(.229,.79),(.179,.933)])
for h in [.225,.248,.278]:
    panel('gold',1.86,7.19,[(.385,h),(.385,h+.008)])
# 金线沿裙摆实际褶皱展开，枝蔓之间错落点缀梅花。
for j in range(22):
    a=1.98+j*.232
    def lace(theta,h):
        return pleat(.385-(h-.215)*.227+(.016 if 4.15<theta<5.28 else 0),theta,h,(h-.21)*7.3)
    pts=[lace(a+.117*sin(t*.24),.279+.0064*t) for t in range(20)]
    braid(robe,'gold',pts,.0038)
    for t in range(5):
        v=t*tau/5
        jewel(robe,lace(a-.113+.032*cos(v),.394+.014*sin(v)),.008,'jade' if j%3==0 else 'gold')
    braid(robe,'gold',[lace(a+.068+.066*cos(t*.22),.296+.047*sin(t*.22)) for t in range(22)],.003)
for s in [-1,1]:
    braid(robe,'gold',[pleat(.401-.221*t,4.712+s*.564,.195+t*.74,t*5) for t in [i/29 for i in range(30)]],.007)
    pts=[(.126*s,-.108,.949),(.164*s,-.174,.745),(.178*s,-.247,.633),(.243*s,-.258,.506),(.253*s,-.301,.332)]
    braid(robe,'sash',pts,.027)
    braid(robe,'gold',[(x,y-.028,z) for x,y,z in pts],.004)
    jewel(robe,pts[2],.039,'gold',1.21)
    jewel(robe,(.178*s,-.283,.634),.025,'jade',1.32)
    for t in range(4):
        braid(robe,'gold',[pts[-1],(.247*s+.008*t,-.341,.245+.011*t)],.003)
robe.finish()
tail=Batch('Tail')
for i in range(12):
    o=(i-5.5)*.006
    tail.tube('hair',[(o,.006,0),(o*1.3,-.05,-.056),(o*1.34,-.084,-.195),(o*1.56,-.105,-.294),(o*1.29,-.115,-.462),(o*1.46,-.105,-.61+R(-.04,.08))],[.024,.027,.022,.022,.016,.001],7)
for s in (-1,1):
    braid(tail,'ribbon',[(0,0,0),(.089*s,-.017,-.04),(.105*s,-.087,-.193),(.088*s,-.14,-.336),(.122*s,-.18,-.491)],.012)
tail.finish((0,-.114,1.746))
save('游侠')
export('wanderer')
