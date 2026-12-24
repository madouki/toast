# Titelbild- und Abspannfiguren neu gerendert (Remaster): die Rigs aus art/logo.blend mit weichem Licht, Hautton,
# glänzendem Haar und Stoffstruktur (Cycles) statt flacher Toon-Farben; Tusche-Kontur kommt danach (figuren_kontur).
#   python art/blender/figuren_titel.py <repo> <ausgabeordner> [prozent] [namen …]
import bpy, sys, os, re, json
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
REPO, AUS, PROZ, WER = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 100, sys.argv[4:]
bpy.ops.wm.open_mainfile(filepath=REPO + '/art/logo.blend')
SZ = {'held_bernard': 'Rig3D', 'held_hoagie': 'Rig3D_Hoagie', 'held_laverne': 'Rig3D_Laverne', 'tent_gruen': 'Rig3D_T_green', 'tent_lila': 'Rig3D_T_lila', 'tent_nett': 'Rig3D_T_nett',
      'npc_drfred': 'Rig3D_DrFred', 'npc_gertrude': 'Rig3D_Gertrude', 'npc_hancock': 'Rig3D_Hancock', 'npc_wache': 'Rig3D_T_guard'}
lin = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)) + (1,)
fertig = set()
def stoff(m):
    if not m or m.name in fertig or not m.node_tree: return
    fertig.add(m.name); t = m.node_tree; p = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    n0 = m.name; mul = t.nodes.get('ToonMul'); em = next((n for n in t.nodes if n.type == 'EMISSION'), None)   # Farbe der Toon-Materialien
    f = tuple(mul.inputs[6].default_value) if mul and not mul.inputs[6].is_linked else tuple(em.inputs[0].default_value) if em and not p and not em.inputs[0].is_linked else tuple(p.inputs['Base Color'].default_value) if p else tuple(m.diffuse_color)
    bild = next((n for n in t.nodes if n.type == 'TEX_IMAGE' and n.image), None); bild = bild.image if bild else None
    t.nodes.clear(); N, L = t.nodes, t.links; aus = N.new('ShaderNodeOutputMaterial'); p = N.new('ShaderNodeBsdfPrincipled'); L.new(p.outputs[0], aus.inputs[0])
    haut, haar = bool(re.search('Haut|Nase|Wange|Hand', n0)), bool(re.search('Haar|Braue|Bart|Zopf', n0)); glanz = bool(re.search('Auge|Pupille|Brille|Schuh|Knopf|Gold|Stahl|Glas', n0)); tent = bool(re.search('^T_|Tent|W_', n0))
    if bild:
        b = N.new('ShaderNodeTexImage'); b.image = bild; L.new(b.outputs[0], p.inputs['Base Color'])
    elif 'Ringel' in n0:   # Ringelstrümpfe
        g = N.new('ShaderNodeNewGeometry'); z = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], z.inputs[0]); a = N.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; a.inputs[1].default_value = 9.0; L.new(z.outputs[2], a.inputs[0])
        b = N.new('ShaderNodeMath'); b.operation = 'FRACT'; L.new(a.outputs[0], b.inputs[0]); q = N.new('ShaderNodeValToRGB'); q.color_ramp.interpolation = 'CONSTANT'; q.color_ramp.elements[0].color = lin('#e02a3a'); q.color_ramp.elements[1].position = 0.5; q.color_ramp.elements[1].color = lin('#fff4f0'); L.new(b.outputs[0], q.inputs[0]); L.new(q.outputs[0], p.inputs['Base Color'])
    else:   # leicht lebendige Farbe statt einer einzigen
        c = N.new('ShaderNodeTexCoord'); r = N.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = 7; L.new(c.outputs['Object'], r.inputs['Vector'])
        g = N.new('ShaderNodeValToRGB'); g.color_ramp.elements[0].position = 0.3; g.color_ramp.elements[1].position = 0.7
        g.color_ramp.elements[0].color = ((f[0] * 0.94, f[1] * 0.88, f[2] * 0.88, 1) if haut else (f[0] * 0.84, f[1] * 0.81, f[2] * 0.92, 1)); g.color_ramp.elements[1].color = tuple(min(1, x * 1.10) for x in f[:3]) + (1,)
        L.new(r.outputs[0], g.inputs[0]); L.new(g.outputs[0], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.45 if haut else 0.38 if haar else 0.15 if glanz else 0.35 if tent else 0.8
    if haut: p.inputs['Subsurface Weight'].default_value = 0.25; p.inputs['Subsurface Radius'].default_value = (0.08, 0.03, 0.015)
    if tent: p.inputs['Coat Weight'].default_value = 0.6; p.inputs['Coat Roughness'].default_value = 0.18
    if not (haut or haar or glanz or tent): p.inputs['Sheen Weight'].default_value = 0.35
out = {}
for name in WER or SZ:
    S = bpy.data.scenes[SZ[name]]; bpy.context.window.scene = S
    for o in list(S.objects):
        if o.type == 'LIGHT': S.collection.objects.unlink(o) if o.name in S.collection.objects else None
        elif hasattr(o.data, 'materials'):
            for m in [x.material for x in o.material_slots] + list(o.data.materials): stoff(m)
            if o.type == 'MESH' and max(o.dimensions) > 4 or 'Holdout' in o.name: o.hide_render = True
    cam = S.camera; q = cam.matrix_world.to_quaternion(); mitte = Vector((0, 0, 1.1))
    def licht(kam, farbe, stark, gross):   # Richtung im Kamerasystem
        d = bpy.data.lights.new('L', 'AREA'); d.color = lin(farbe)[:3]; d.energy = stark; d.size = gross; o = bpy.data.objects.new('L', d); S.collection.objects.link(o); o.location = mitte + q @ Vector(kam); o.rotation_euler = (mitte - o.location).to_track_quat('-Z', 'Y').to_euler()
    licht((3.0, 3.0, 3.6), '#fff0dc', 330, 2.0); licht((-3.4, 1.0, 2.6), '#a08cff', 120, 3.0); licht((-2.4, 2.4, -3.2), '#c86cff', 380, 1.6); licht((3.0, 1.0, -3.0), '#8fb4ff', 260, 1.6); licht((0, -2.6, 3), '#ff9a5a', 45, 3)
    w = bpy.data.worlds.new('W'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = lin('#7a68b8'); w.node_tree.nodes['Background'].inputs[1].default_value = 0.42
    r = S.render; r.engine = 'CYCLES'; S.cycles.samples = 48; S.cycles.use_denoising = True; S.cycles.max_bounces = 4; r.use_freestyle = True; r.film_transparent = True
    vl = S.view_layers[0]; vl.use_freestyle = True; fs = vl.freestyle_settings; ls = fs.linesets[0] if fs.linesets else fs.linesets.new('K')
    ls.linestyle.color = (0.05, 0.02, 0.09); ls.linestyle.thickness = 1.7 * PROZ / 100; r.line_thickness_mode = 'ABSOLUTE'; r.line_thickness = 1
    r.resolution_percentage = PROZ; S.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = f'{AUS}/{name}.png'
    bpy.ops.render.render(write_still=True, scene=S.name); f = world_to_camera_view(S, cam, Vector((0, 0, 0))); out[name] = [f.x, 1 - f.y]; print('FERTIG', name, r.resolution_x, r.resolution_y, flush=True)
json.dump(out, open(AUS + '/fuss.json', 'w'))
