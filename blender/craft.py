"""在 Blender 中生成桃源渡的可编辑源模型和浏览器资源。"""
import bpy, random, math, json
from pathlib import Path
from mathutils import Vector, noise
from math import pi, sin, cos, sqrt, atan2

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'models'
OUT.mkdir(exist_ok=True, parents=True)
random.seed(208)
noise.seed_set(34)
R = random.uniform
V = Vector
tau = pi*2
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.world = bpy.data.worlds.new('月夜')
scene.world.color = (.06,.12,.24)
mats = {}
for key,rgb in {
    'paving':(94,108,132),'ashlar':(89,101,122),'granite':(118,134,149),'roof':(55,72,89),
    'timber':(87,57,39),'bark':(69,45,38),'stone':(78,100,114),'gold':(178,134,72),
    'paper':(255,213,130),'charcoal':(24,24,36),'cloth':(38,87,114),'ivory':(199,221,222),
    'sash':(33,141,142),'skin':(224,166,140),'hair':(21,17,32),'ribbon':(152,35,45),
    'jade':(107,223,197),'shadow':(54,67,73)
}.items():
    mat = bpy.data.materials.new(key)
    mat.diffuse_color = tuple((j/255)**2.2 for j in rgb)+(1,)
    mat.roughness = .37 if key in ('paving','paper','gold') else .78
    mats[key] = mat

# 使用共享材质合批，保留可编辑的分组、独立顶点与展开坐标。
class Batch:
    def __init__(self, name):
        self.name, self.by = name, {}
    def item(self,m):
        if m not in self.by:
            self.by[m] = ([],[],[],[])
        return self.by[m]
    def patch(self, mat, rows, wrap=False, cap=False, smooth=False, uv=None, reverse=False):
        verts,faces,uvs,sm = self.item(mat)
        a = len(verts)
        n = len(rows[0])
        for row in rows:
            verts.extend(row)
        if uv is None:
            uv = [[(j/n,i/(len(rows)-1)) for j in range(n+1)] for i in range(len(rows))]
        for i in range(len(rows)-1):
            for j in range(n if wrap else n-1):
                k = (j+1)%n
                ix = a+i*n
                f = (ix+j,ix+k,ix+n+k,ix+n+j)
                t = (uv[i][j],uv[i][j+1],uv[i+1][j+1],uv[i+1][j])
                faces.append(f[::-1] if reverse else f)
                uvs.extend(t[::-1] if reverse else t)
                sm.append(smooth)
        if cap:
            for i in (0,len(rows)-1):
                f = list(range(n))
                if (i == 0) != reverse: f.reverse()
                faces.append([a+i*n+j for j in f])
                uvs.extend([(.5+.48*cos(tau*j/n),.5+.48*sin(tau*j/n)) for j in f])
                sm.append(False)
    def beam(self, mat, p, q, w, h, cut=0):
        p,q = V(p),V(q)
        d = q-p
        a = d.normalized().cross(V((0,0,1)))
        if a.length < .001: a=V((1,0,0))
        a.normalize()
        b = d.normalized().cross(a)
        w,h = w*.5,h*.5
        c = min(cut,w*.8,h*.8)
        profile = [(-w,-h),(w,-h),(w,h),(-w,h)] if not c else [
            (-w+c,-h),(w-c,-h),(w,-h+c),(w,h-c),(w-c,h),(-w+c,h),(-w,h-c),(-w,-h+c)]
        f=R(0,1)
        rows = [[k+a*x+b*y for x,y in profile] for k in (p,q)]
        self.patch(mat,rows,True,True,uv=[[(j/len(profile)+f,t) for j in range(len(profile)+1)] for t in (f,f+d.length*.65)])
    def loft(self,mat,center,prof,n=12,angle=0,smooth=False,square=1):
        x,y,z=center
        rows=[]
        for item in prof:
            dz,rx,*r = item
            ry,dx,dy = (r+[rx,0,0])[0:3] if not r else (r+[0,0])[:3]
            def sh(v):return math.copysign(abs(v)**square,v)
            rows.append([(x+dx+rx*sh(cos(tau*j/n+angle)),y+dy+ry*sh(sin(tau*j/n+angle)),z+dz) for j in range(n)])
        self.patch(mat,rows,True,True,smooth)
    def tube(self,mat,pts,radii,n=7,tex=1):
        pts=list(map(V,pts))
        axis=V((1,0,0))
        rows,uvs = [],[]
        t=R(0,1)
        for i,p in enumerate(pts):
            d=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
            if abs(d.dot(axis))>.985:axis=V((0,1,0)) if abs(d.y)<.95 else V((0,0,1))
            side=d.cross(axis).normalized()
            axis=side.cross(d).normalized()
            if i:t+=(p-pts[i-1]).length*tex
            rows.append([p+(axis*cos(tau*j/n)+side*sin(tau*j/n))*radii[i] for j in range(n)])
            uvs.append([(j/n,t) for j in range(n+1)])
        self.patch(mat,rows,True,False,True,uvs)
    def finish(self,loc=(0,0,0)):
        group=bpy.data.objects.new(self.name,None)
        scene.collection.objects.link(group)
        group.location=loc
        for mat,(v,f,uvs,smooth) in self.by.items():
            mesh=bpy.data.meshes.new(self.name+'_'+mat)
            mesh.from_pydata(v,[],f)
            mesh.materials.append(mats[mat])
            mesh.update()
            layer=mesh.uv_layers.new(name='UVMap')
            layer.data.foreach_set('uv',[a for item in uvs for a in item])
            mesh.polygons.foreach_set('use_smooth',smooth)
            obj=bpy.data.objects.new(mesh.name,mesh)
            scene.collection.objects.link(obj)
            obj.parent=group
        return group

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',export_yup=True,
        export_animations=False,export_extras=True,export_texcoords=True,export_normals=True,export_materials='EXPORT')

def save(name):
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'blender'/(name+'.blend')))

