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
            return .303+.244*ease(.02,.97,u)+.039*sin(pi*u)-.031*s
        if gauze:
            return .603+.073*sin(pi*(u+.068))-.022*u*u-.018*s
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
            start=(-.654 if s<0 else .116)+(1.06 if s<0 else .524)*ease(.18,1,v)
            a=mix(start,1.48+.093*sweep,u)+scallop
            rx+=.015*free+.048*v*v
            ry+=(.039 if s<0 else .013)*free+.026*v*v
        else:
            if gauze:
                a=mix(1.01+.32*sweep,2.74-.40*sweep+.077*sin(pi*v),u)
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
        fold*=free*(.51 if front else .88 if gauze else 1)
        roll=ease(.82,1,v)*(.5+.5*sin(a*5.47+1.3*s))
        curl=roll*(.027 if gauze else .011)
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
    make_skirt(s,key,'Front','Blue' if s<0 else 'Velvet')
