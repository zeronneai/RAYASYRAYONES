import bpy, math, sys, bmesh
from mathutils import Vector
style = sys.argv[sys.argv.index('--')+1]
out = sys.argv[sys.argv.index('--')+2]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name, base, metal=0.0, rough=0.5, scratch=None, rust=None, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    if scratch or rust:
        tc = nt.nodes.new('ShaderNodeTexCoord')
        n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 60 if scratch else 6
        n.inputs['Detail'].default_value = 12; n.inputs['Roughness'].default_value = 0.7
        if scratch:
            mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 18, 1)
            nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], n.inputs['Vector'])
        else:
            nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.57 if scratch else 0.5; cr.color_ramp.elements[1].position = 0.6 if scratch else 0.68
        nt.links.new(n.outputs['Fac'], cr.inputs['Fac'])
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
        mix.inputs[6].default_value = (*base, 1)
        mix.inputs[7].default_value = (0.75, 0.75, 0.72, 1) if scratch else (0.32, 0.13, 0.05, 1)
        nt.links.new(cr.outputs['Color'], mix.inputs[0]); nt.links.new(mix.outputs[2], b.inputs['Base Color'])
        nt.links.new(cr.outputs['Color'], b.inputs['Metallic'] if scratch else b.inputs['Roughness'])
        bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25 if scratch else 0.6
        nt.links.new(cr.outputs['Color'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

S = {
 'diecast': dict(body=(0.16,0.2,0.06), metal=0.55, rough=0.32, scratch=True, coat=0.6, trim=(0.8,0.8,0.8), trimmetal=1.0),
 'plastico': dict(body=(0.22,0.42,0.12), metal=0.0, rough=0.28, scratch=False, coat=0.3, trim=(0.95,0.75,0.1), trimmetal=0.0),
 'hojalata': dict(body=(0.55,0.08,0.05), metal=0.8, rough=0.45, rust=True, coat=0.0, trim=(0.85,0.75,0.3), trimmetal=1.0),
}[style]
BODY = mat('body', S['body'], S['metal'], S['rough'], scratch=S.get('scratch'), rust=S.get('rust'), coat=S['coat'])
TRIM = mat('trim', S['trim'], S['trimmetal'], 0.25)
TIRE = mat('tire', (0.03,0.03,0.03), 0, 0.85)
GLASS = mat('glass', (0.9,0.95,1.0), 0, 0.05)
LIGHT = mat('light', (1,0.9,0.6), 0, 0.1); LIGHT.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 2; LIGHT.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1,0.85,0.5,1)
ARMY = mat('army', (0.18,0.38,0.08), 0, 0.4, coat=0.2)
SEAT = mat('seat', (0.12,0.07,0.04), 0, 0.7)
GUN = mat('gun', (0.08,0.08,0.09), 0.9, 0.35)

def box(loc, size, m, bev=0.04, name='b'):
    bpy.ops.mesh.primitive_cube_add(location=loc); o = bpy.context.object; o.scale = (size[0]/2, size[1]/2, size[2]/2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev: md = o.modifiers.new('bv','BEVEL'); md.width = bev; md.segments = 3
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def cyl(loc, r, d, m, rot=(0,0,0), v=32, bev=0.02):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=loc, rotation=rot, vertices=v); o = bpy.context.object
    if bev: md = o.modifiers.new('bv','BEVEL'); md.width = bev; md.segments = 2; md.limit_method='ANGLE'
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def sph(loc, r, m, sc=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=32, ring_count=16); o = bpy.context.object; o.scale = sc
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def tube(pts, r, m):
    cu = bpy.data.curves.new('t','CURVE'); cu.dimensions='3D'; cu.bevel_depth = r; cu.bevel_resolution = 4
    sp = cu.splines.new('POLY'); sp.points.add(len(pts)-1)
    for i,p in enumerate(pts): sp.points[i].co = (*p,1)
    o = bpy.data.objects.new('tube', cu); sc.collection.objects.link(o); cu.materials.append(m); return o

# x = largo (frente +x), y = ancho, z = alto
box((0,0,0.55), (2.6,1.5,0.45), BODY, 0.08)             # tina
box((1.0,0,0.82), (0.9,1.42,0.18), BODY, 0.06)           # cofre
box((1.48,0,0.62), (0.08,1.2,0.42), TRIM, 0.02)          # parrilla
for i in range(7): box((1.53,-0.45+i*0.15,0.62),(0.03,0.05,0.34), BODY, 0.01)
for y in (-0.55,0.55): cyl((1.53,y,0.78),0.09,0.06,LIGHT,(0,math.pi/2,0))
for x in (0.95,-0.95):
    for y in (-0.8,0.8): box((x,y,0.74),(0.85,0.22,0.08),BODY,0.04)  # salpicaderas
box((0.5,0,1.15),(0.06,1.4,0.5),TRIM,0.02)               # marco parabrisas
box((0.5,0,1.15),(0.03,1.28,0.4),GLASS,0)
box((1.62,0,0.42),(0.14,1.7,0.14),TRIM,0.04)             # defensa
box((-1.35,0,0.45),(0.1,1.6,0.12),TRIM,0.04)
for y in (-0.35,0.35): box((-0.1,y,0.85),(0.5,0.5,0.12),SEAT,0.05); box((-0.32,y,1.1),(0.1,0.5,0.45),SEAT,0.05)
tube([(-0.6,-0.7,0.75),(-0.6,-0.7,1.55),(-0.6,0.7,1.55),(-0.6,0.7,0.75)],0.045,TRIM)   # jaula
tube([(-0.6,-0.7,1.55),(-1.25,-0.7,0.78)],0.04,TRIM); tube([(-0.6,0.7,1.55),(-1.25,0.7,0.78)],0.04,TRIM)
# llantas
for x in (0.95,-0.95):
    for y in (-0.8,0.8):
        cyl((x,y,0.38),0.4,0.32,TIRE,(math.pi/2,0,0),48,0.05)
        for k in range(18):
            a = k/18*2*math.pi; box((x+math.cos(a)*0.4,y,0.38+math.sin(a)*0.4),(0.08,0.3,0.06),TIRE,0.01).rotation_euler=(0,-a,0)
        cyl((x,y+(0.17 if y>0 else -0.17),0.38),0.22,0.04,TRIM,(math.pi/2,0,0),32,0.01)
cyl((-1.48,0,0.8),0.33,0.22,TIRE,(0,math.pi/2,0),48,0.04)  # refacción
cyl((-1.6,0,0.8),0.18,0.03,TRIM,(0,math.pi/2,0))
# ametralladora en pedestal
cyl((-0.85,0,1.0),0.05,0.5,GUN); box((-0.85,0,1.28),(0.45,0.16,0.16),GUN,0.02)
cyl((-0.4,0,1.3),0.035,0.7,GUN,(0,math.pi/2,0)); box((-0.85,0.1,1.2),(0.12,0.08,0.25),GUN,0.02)
# soldadito de plástico verde
sph((-1.1,0,1.42),0.2,ARMY,(1,1.1,1.5)); sph((-1.1,0,1.83),0.14,ARMY); sph((-1.1,0,1.92),0.17,ARMY,(1,1,0.55))
tube([(-1.05,-0.18,1.55),(-0.9,-0.12,1.35)],0.05,ARMY); tube([(-1.05,0.18,1.55),(-0.9,0.12,1.35)],0.05,ARMY)
# piso / luces / cámara
bpy.ops.mesh.primitive_plane_add(size=40); fl = bpy.context.object
FL = mat('floor',(0.78,0.72,0.62),0,0.35); fl.data.materials.append(FL)
bpy.ops.object.light_add(type='AREA', location=(3,-3,5)); l = bpy.context.object; l.data.energy = 900; l.data.size = 4; l.rotation_euler=(0.6,0.3,0.8)
bpy.ops.object.light_add(type='AREA', location=(-4,3,3)); l = bpy.context.object; l.data.energy = 300; l.data.size = 3; l.data.color=(0.7,0.8,1); l.rotation_euler=(1.0,-0.6,-2.4)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.25,0.22,0.2,1)
bpy.ops.object.camera_add(location=(4.6,-3.9,2.4)); cam = bpy.context.object; sc.camera = cam; cam.data.lens = 50
tc = cam.constraints.new('TRACK_TO'); bpy.ops.object.empty_add(location=(0,0,0.75)); tc.target = bpy.context.object
cam.data.dof.use_dof = True; cam.data.dof.focus_object = bpy.context.object; cam.data.dof.aperture_fstop = 2.8
sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=True; sc.cycles.device='CPU'
sc.render.resolution_x=1000; sc.render.resolution_y=700; sc.render.filepath=out
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'
bpy.ops.render.render(write_still=True)
