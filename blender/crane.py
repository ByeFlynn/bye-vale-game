"""丹顶鹤的飞羽、头颈、身体与可独立操控的左右翼骨架。"""
from pathlib import Path
from math import pi, cos, sin, sqrt
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
root = Path(__file__).resolve().parents[1]
scene.world = bpy.data.worlds.new('天光')
scene.world.color = (.15, .26, .38)

# 采用米制。局部前向沿纵轴正向，导出后与游戏内的负纵深一致。
arm = bpy.data.armatures.new('丹顶鹤骨架')
skeleton = bpy.data.objects.new('CraneRig', arm)
scene.collection.objects.link(skeleton)
bpy.context.view_layer.objects.active = skeleton
skeleton.select_set(True)
arm.display_type = 'STICK'
bpy.ops.object.mode_set(mode='EDIT')

def bone(name, a, b, parent='Body'):
    joint = arm.edit_bones.new(name)
    joint.head = a
    joint.tail = b
    joint.align_roll((0, 0, 1))
    if parent:
        joint.parent = arm.edit_bones[parent]
        joint.use_connect = (joint.head - joint.parent.tail).length < .0001

bone('Body', (0, -.20, 0), (0, .19, 0), None)
bone('Neck', (0, .19, 0), (0, .54, 0))
bone('Head', (0, .54, 0), (0, .94, 0), 'Neck')
bone('Tail', (0, -.115, 0), (0, -.53, 0))
bone('Legs', (0, -.145, -.065), (0, -1.09, -.065))
for side, suffix in ((1, 'R'), (-1, 'L')):
    parent = 'Body'
    for name, a, b in [('Shoulder', .071, .32), ('Elbow', .32, .647), ('Wrist', .647, .92), ('Tips', .92, 1.341)]:
        bone(name+suffix, (a*side, .075, .066), (b*side, .075, .066), parent)
        parent = name+suffix
bpy.ops.object.mode_set(mode='OBJECT')

positions, faces, colors, weights = [], [], [], []
def color(hexstr):
    return Vector(tuple((n/255.)**2.2 for n in bytes.fromhex(hexstr)))

white = color('F4F5E9')
blue = color('BCCCD8')
ink = color('182333')
silver = color('506176')
black = color('10121E')
red = color('ED3B2B')
gold = color('DAA24E')

def smooth(x, a, b):
    t = min(max((x-a)/(b-a), 0), 1)
    return t*t*(3-2*t)

def lerp(weights_a, weights_b, f):
    return {weights_a:1-f, weights_b:f}

def point(position, tint, influences):
    positions.append(position)
    colors.append((*tint, 1))
    weights.append(influences if isinstance(influences, dict) else {influences:1})
    return len(positions)-1

def stitch(rows, close=False, reverse=False):
    for u, v in zip(rows, rows[1:]):
        for i in range(len(u) if close else len(u)-1):
            j = (i+1)%len(u)
            f = [u[i],u[j],v[j],v[i]]
            faces.append(f[::-1] if reverse else f)

def tube(profile, n, weight, tint):
    rings = []
    for x,y,z,w,h in profile:
        row=[]
        for i in range(n):
            a=i*2*pi/n
            pos = (x+w*cos(a),y,z-h*sin(a))
            c = tint(y, -sin(a)) if callable(tint) else tint
            row.append(point(pos,c,weight(y) if callable(weight) else weight))
        rings.append(row)
    stitch(rings, True)
    faces.extend([rings[0][::-1],rings[-1]])

def bead(p, scale, tint, part, segments=10):
    a,b,c = p
    dx,dy,dz=scale
    tube([(a,b+dy*sin(v),c,dx*cos(v),dz*cos(v)) for v in (-1.54,-1.0,-.5,0,.5,1.0,1.54)],segments,part,tint)

def axis(parts, n, weight, tint):
    tube([(0,y,z,w,h) for y,z,w,h in parts], n, weight, tint)

def spine(y):
    if y < -.19:
        return lerp('Body','Tail',smooth(-y,.19,.425))
    if y <= .44:
        return lerp('Body','Neck',smooth(y,.126,.34))
    return lerp('Neck','Head',smooth(y,.45,.65))

# 细长喙、绛红冠和白色颈侧。用顶点色画出胸腹的蓬松阴影。
def down(y, elevation):
    value = blue.lerp(white,smooth(elevation,-1,.65))
    if y>.17:
        value=value.lerp(ink,smooth(y,.17,.306))
    return value

axis([(-.495,.058,.008,.004),(-.41,.047,.052,.017),(-.29,.02,.079,.052),
      (-.18,.006,.099,.084),(-.084,.003,.124,.107),(.03,0,.142,.122),(.143,.005,.121,.112),
      (.199,.02,.085,.076),(.244,.027,.055,.053),(.312,.028,.041,.041),
      (.375,.018,.034,.034),(.455,.011,.030,.029),(.56,.017,.026,.026),(.672,.045,.025,.023),
      (.733,.06,.026,.026),(.789,.068,.039,.038),(.821,.072,.041,.042),(.856,.074,.036,.035),
      (.884,.068,.024,.025),(.896,.067,.012,.015)],18,spine,down)
axis([(.263,.070,.018,.009),(.309,.064,.029,.015),(.39,.044,.024,.012),
      (.466,.035,.021,.009),(.56,.036,.019,.01),(.674,.061,.019,.011),(.72,.075,.021,.012),
      (.782,.091,.030,.018),(.819,.09,.039,.021),(.846,.091,.033,.019),(.864,.091,.017,.01)],12,spine,white)
bead((0,.833,.106),(.032,.049,.014),red,'Head',16)
bead((0,.836,.114),(.022,.036,.007),color('FF6449'),'Head',12)
for s in [-1,1]:
    bead((.035*s,.849,.083),(.006,.011,.011),gold,'Head')
    bead((.040*s,.849,.083),(.004,.008,.008),black,'Head')
    bead((.043*s,.852,.086),(.0016,.002,.002),white,'Head',6)
axis([(.857,.077,.022,.014),(.875,.075,.023,.015),(.916,.074,.013,.009),(.996,.071,.005,.004),
      (1.047,.070,.0013,.0013)],9,'Head',lambda y,t:color('D5BB80').lerp(color('9A7C5C'),smooth(y,.873,1)))
axis([(.866,.058,.02,.008),(.909,.063,.013,.006),(1.041,.069,.001,.001)],8,'Head',color('77634D'))

# 腿向后自然伸直，膝上有白羽，跗关节与三趾分叉可从背后辨认。
for s in [-1,1]:
    tube([(s*x,y,z,r,r*.86) for x,y,z,r in [
        (.035,-.391,-.058,.013),(.045,-.352,-.066,.022),(.054,-.277,-.073,.038),
        (.067,-.173,-.064,.051),(.05,-.103,-.052,.042),(.046,-.072,-.051,.021)]],9,
        lambda y:lerp('Body','Legs',smooth(-y,.109,.31)),blue)
    tube([(s*x,y,z,r,r) for x,y,z,r in [
        (.032,-1.09,-.063,.006),(.033,-1.036,-.067,.011),(.035,-.987,-.066,.008),
        (.04,-.758,-.048,.0085),(.04,-.676,-.045,.012),(.043,-.648,-.045,.012),
        (.041,-.619,-.045,.009),(.035,-.362,-.06,.013)]],8,'Legs',ink)
    for f in [-1,0,1]:
        tube([(.032*s+.034*f,-1.187+.025*abs(f),-.076,.001,.001),
              (.032*s+.023*f,-1.145+.018*abs(f),-.07,.005,.005),
              (.033*s,-1.049,-.066,.0057,.006)],6,'Legs',ink)

# 以羽轴为脊梁生成弯曲的羽面，每片都有根部阴影、亮脊和深色羽缘。
def feather(a,b,w,c,weight,bend=.009,curl=.023,detail=1):
    a,b=Vector(a),Vector(b)
    across=Vector((a.y-b.y,b.x-a.x,0)).normalized()
    along=([0,.28,.53,.78,.91,.975,.999] if detail else [0,.47,.81,.95,.999])
    rows=[]
    for f in along:
        r=w*(max(0,sin(pi*(.12+.88*f)))**.47)
        m=a.lerp(b,f)
        m.z+=sin(f*pi)*bend+curl*f*f
        row=[]
        for k in (-1, 0, 1):
            p=m+across*(k*r)
            p.z+=(-abs(k)*.005+.002*k)*sin(pi*f)
            tint = c*(.54+.5*smooth(f,.1,.82))*(1-.16*abs(k))
            if c[0] < .12:
                tint=tint.lerp(silver,(.13+.17*f) if not k else .025)
            row.append(point(p,tint,weight(p.x) if callable(weight) else weight))
        rows.append(row)
    stitch(rows, reverse=True)

for i in range(-5,6):
    f=i/5
    feather((.093*f,-.154,.033),(.136*f,-.546+.053*f*f,.036),.027,white,'Tail',.024,.018-.022*f*f,0)

# 前缘分为肱骨、尺骨与掌骨，腕关节外侧的初级飞羽加一节柔性骨。
def wing_weight(x):
    side='L' if x<0 else 'R'
    s=abs(x)
    if s<.182:
        return lerp('Body','Shoulder'+side,smooth(s,.065,.159))
    for lo,hi,left,right in [(.218,.421,'Shoulder','Elbow'),(.511,.745,'Elbow','Wrist'),(.806,1.108,'Wrist','Tips')]:
        if s<=hi:
            return lerp(left+side,right+side,smooth(s,lo,hi))
    return 'Tips'+side

for s in [-1,1]:
    rings=[]
    for x,cy,z,ry,rz in [(.035,.018,.046,.115,.061),(.108,.033,.059,.148,.049),(.21,.018,.078,.15,.047),
                          (.318,.022,.092,.135,.044),(.455,.067,.102,.129,.039),(.56,.082,.109,.123,.032),
                          (.65,.099,.108,.124,.026),(.733,.094,.101,.120,.022),(.829,.081,.091,.11,.019),
                          (.912,.075,.079,.09,.016),(.979,.074,.076,.077,.013),(1.052,.082,.079,.059,.011),(1.087,.114,.091,.004,.002)]:
        ring=[]
        for j in range(14):
            a=j*2*pi/14
            p=(s*x,cy+ry*cos(a),z+rz*sin(a)+.03*cos(a))
            ring.append(point(p,blue.lerp(white,.68+.32*sin(a)),wing_weight(p[0])))
        rings.append(ring)
    stitch(rings,True,s<0)
    # 向后舒展的黑色次级羽，与翼端分开的指状初级羽。
    for j in range(17):
        f=j/16
        x=.092+.635*f
        y=.067+.027*f
        z=.075+.023*sin(f*pi)
        tone=ink.lerp(black,.5+.5*sin(j*2.32))
        feather((s*x,y,z),(s*(x-.069+.071*f),-.362+.128*f,.042),.042,tone,wing_weight,.012,-.026+.031*f)
    for j,(tx,ty) in enumerate([(1.04,.194),(1.18,.168),(1.30,.107),(1.36,.024),(1.34,-.067),
                                (1.291,-.133),(1.188,-.19),(1.099,-.225),(1.003,-.242),
                                (.93,-.256),(.851,-.266),(.79,-.261),(.736,-.255)]):
        f=j/12
        feather((s*(.799-.169*f),.144-.131*f,.104-.036*f),
                (s*tx,ty,.084-.053*f),.032+.019*f,ink,wing_weight,.018,.046-.071*f)
    # 翼上、翼下覆羽错层排列，外侧白羽向黑羽逐级收窄。
    for face in (-1,1):
        for tier,n in enumerate([22,16]):
            for j in range(n):
                f=(j+.25*tier)/(n-.5)
                x=.089+.789*f
                z=.068+.039*sin(pi*f)
                extent=.218-.146*f-.086*tier
                start=(s*x,.076+.059*f,z+face*(.034+.006*tier))
                end=(s*(x-.032+.193*f**3),-extent+.143*f**4,z-.038+face*.025)
                tint=white.lerp(blue,.14+.23*(.5+.5*sin(j*2.39+face)))
                feather(start,end,.037+.006*tier,tint,wing_weight,.024*face,.002*face,0)

mesh=bpy.data.meshes.new('飞羽')
mesh.from_pydata(positions, [], faces)
mesh.update()
mesh.polygons.foreach_set('use_smooth',[True]*len(faces))
paint=mesh.color_attributes.new(name='Plumage',type='FLOAT_COLOR',domain='POINT')
paint.data.foreach_set('color',[v for c in colors for v in c])
mesh.color_attributes.active_color=paint
mesh.color_attributes.render_color_index=0
mat=bpy.data.materials.new('Plumage')
mat.use_nodes=True
nodes=mat.node_tree.nodes
colors_node=nodes.new('ShaderNodeVertexColor')
colors_node.layer_name='Plumage'
colors_node.location=(-350,220)
shader=nodes.get('Principled BSDF')
mat.node_tree.links.new(colors_node.outputs['Color'],shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value=.78
mat.use_backface_culling=False
mesh.materials.append(mat)
obj=bpy.data.objects.new('Crane',mesh)
scene.collection.objects.link(obj)
obj.parent=skeleton
groups={b.name:obj.vertex_groups.new(name=b.name) for b in arm.bones}
for i,influences in enumerate(weights):
    for name,value in influences.items():
        if value>0:
            groups[name].add([i],value,'REPLACE')
mod=obj.modifiers.new('飞翔','ARMATURE')
mod.object=skeleton
assert len(positions)==len(weights) and all(abs(sum(q.values())-1)<.001 for q in weights)
out=root/'public'/'models'/'crane.glb'
out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,
    export_animations=False,export_normals=True,export_skins=True,export_materials='EXPORT',
    export_vertex_color='MATERIAL',export_apply=False)
# 打开源文件时直接显示羽色与骨架。
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='VERTEX'
        space.region_3d.view_distance=3.7
skeleton.show_in_front=True
bpy.ops.wm.save_as_mainfile(filepath=str(root/'blender'/'丹顶鹤.blend'))
print('顶点数', len(positions),'三角形数',sum(len(f)-2 for f in faces),'骨骼数',len(groups))
