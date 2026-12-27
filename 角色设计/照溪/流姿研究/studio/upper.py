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
b.grid('Silk',[[fabric(row[0],tau*i/64) for i in range(64)] for row in stripe(body)],shoulderweight,True,True)
# 后颈只留一层贴边，双襟从颈侧绕至前胸。
b.ring('Velvet',[(1.408,.077,.060),(1.425,.064,.059),(1.431,.053,.054),(1.43,.042,.041)],'Chest',48)
b.tube('Aqua',[(.054*cos(tau*j/48),.054*sin(tau*j/48),1.429) for j in range(49)],.0018,'Chest',6)
for s in (-1,1):
    def lapel(u,v,extra=0):
        z=1.426-u*(.422 if s==1 else .244)
        # 副襟只在两层交叠后藏入内襟。
        t=clamp((1.426-z)/.422)
        root=soft_curve([(0,.974),(.071,.656),(.20,.409),(.37,.025),(.54,-.323),(.76,-.663),(1,-1.095)],t)[0]
        rx,fr,bk=soft_curve(body,z)
        w=.03+.015*smth(.0,.18,t)+.003*smth(.60,1,t)
        radius=sqrt((rx*cos(root))**2+(fr*sin(root))**2)
        a=-s*root+v*w/radius
        d=.0046+(.006 if s==1 else 0)+.0029*(1-v*v)+extra
        if s==-1:d-=.044*smth(.594,.886,u)
        else:d-=.018*smth(.87,1,u)
        return fabric(z,a,d)
    for tag,v0,v1 in [('Velvet',-1,-.88),('Aqua',-.88,-.54),('Blue',-.54,.9),('Velvet',.9,1)]:
        width=7 if tag=='Blue' else 3
        rows=[[lapel(k/48,mix(v0,v1,i/width)) for i in range(width+1)] for k in range(49)]
        b.grid(tag,rows,shoulderweight)
    b.tube('Thread',[lapel(k/48,.91,.0009) for k in range(49)],.00085,shoulderweight,5)
# 后背浅绣和前肩一枝桃花
def flower(pos,r,w,sign=1):
    x,y,z=pos
    for i in range(5):
        a=tau*i/5+.4
        b.bead('Petal',(x+r*.58*cos(a),y,z+r*.58*sin(a)),r*.48,w,(1,.28,1),7)
    b.bead('Thread',(x,y+sign*.0024,z),r*.31,w,n=7)

for i in range(3):
    b.tube('Thread',[fabric(1.225+.156*(1-k/31)**1.4+.012*sin(k*.3+i),pi+.59-.83*k/31+.09*i,.004) for k in range(32)],.001,shoulderweight,4)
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
        k=1+fall*(.028*sin(5*a+11*z)+.026*cos(7*a-8*z+s*.26))
        k+=pinch*(.046*cos(6*a+13*z)+.052*sin(87*z+2*a+.44*s)+.027*sin(a*3-z*39))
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
