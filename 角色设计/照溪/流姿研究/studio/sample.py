"""按存档纸样还原第二版试衣样。新版女侠由正式角色脚本导出。"""
import sys
from pathlib import Path
from types import ModuleType

here=Path(__file__).resolve().parent
base=here.parents[3]/'blender'
def read(p):
    return p.read_text(encoding='utf-8')
def part(src,a,b):
    return src[src.index(a):src.index(b,src.index(a)+len(a))]

# 发束中后段稍加长度与厚度，末梢留出弯回的空间。
hair=read(here/'initial_zhaoxi_head.py')
hair=hair.replace('(-9,-210,1537),(-7,-238,1411),(-24,-250,1264),(-51,-251,1138),(-43,-230,1036)',
                  '(-26,-236,1527),(-58,-266,1364),(-99,-276,1218),(-116,-268,1069),(-98,-264,952)')
hair=hair.replace('33.,41.,49.,49.,38.,10.4','36.,47.,56.,58.,44.,13.4')
module=ModuleType('zhaoxi_head')
sys.modules[module.__name__]=module
exec(compile(hair,'zhaoxi_head.py','exec'),vars(module))
# 只复用建模代码，不执行正式版导出、录制或保存流程。
src=read(here/'initial_zhaoxi.py')
build='\n'.join([src[:src.index('# 上衣用起伏')],read(here/'upper.py'),
    part(src,'    # 裤腿沿膝','# 青色里片'),read(here/'skirt.py'),
    part(src,'# 青釉背剑',"model='zhaoxi'")])
build=build.replace('(-.255,-.314,.56)','(-.281,-.387,.56)')
ctx={'__file__':str(base/'zhaoxi.py'),'__name__':'__main__'}
exec(compile(build,'照溪试衣.py','exec'),ctx)
import bpy
assert len(ctx['bones'])==82
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def export(path):
    bpy.ops.export_scene.gltf(filepath=str(here/path),export_format='GLB',export_yup=True,
        export_skins=True,export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_attributes=False)
export('sample.glb')
bpy.ops.wm.save_as_mainfile(filepath=str(here.parent/'照溪·试衣样.blend'))
# 从现有场景中只抽取一把飞剑，两边完全相同。
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(str(base/'云海仙门.blend'),link=False) as (src,dst):
    dst.objects=[n for n in src.objects if n.startswith('FlyingSword')]
for ob in dst.objects:
    bpy.context.scene.collection.objects.link(ob)
export('blade.glb')
