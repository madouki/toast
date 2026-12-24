# Titel-Logo neu (Remaster): jeder Buchstabe eine dicke Toastscheibe (helle Krume, dunkle Kruste), im Bogen tanzend,
# dahinter ein plastischer lila Tentakel mit Saugnäpfen. Schrift: Slackey (Apache 2.0, fonts/) als TTF.
#   python art/blender/logo_titel.py <TitanOne.ttf> <ausgabe.png> [prozent]
import bpy, sys, math, random
from mathutils import Vector
TTF, AUS, PROZ = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 100
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; K = S.collection
lin = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)) + (1,)
def mat(name, bau, rau=0.5, sss=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = t.nodes.get('Principled BSDF'); p.inputs['Roughness'].default_value = rau
    if sss: p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (0.3, 0.12, 0.05)
    bau(t.nodes, t.links, p); return m
def rampe(N, L, f, *st):
    n = N.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    while len(e) < len(st): e.new(0.5)
    for q, (a, b) in zip(e, st): q.position = a; q.color = lin(b)
    L.new(f, n.inputs[0]); return n.outputs[0]
def rausch(N, L, s, d=4):
    c = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = s; n.inputs['Detail'].default_value = d; L.new(c.outputs['Object'], n.inputs['Vector']); return n.outputs[0]
def buckel(N, L, p, h, s, w=0.02):
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = s; b.inputs['Distance'].default_value = w; L.new(h, b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
def krume(N, L, p):   # goldgelb, unten röster, mit Poren
    g = N.new('ShaderNodeNewGeometry'); s = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], s.inputs[0])
    m = N.new('ShaderNodeMapRange'); m.inputs[1].default_value = -0.55; m.inputs[2].default_value = 0.95; L.new(s.outputs[1], m.inputs[0])
    f = rampe(N, L, m.outputs[0], (0.0, '#ff9a1e'), (0.42, '#ffcb3a'), (1.0, '#fff2a0')); r = rausch(N, L, 9)
    x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 0.26; L.new(f, x.inputs[6]); L.new(rampe(N, L, r, (0.32, '#e08a30'), (0.5, '#ffffff')), x.inputs[7]); L.new(x.outputs[2], p.inputs['Base Color'])
    buckel(N, L, p, r, 0.35, 0.03)
    p.inputs['Emission Strength'].default_value = 0.42; L.new(x.outputs[2], p.inputs['Emission Color'])
def kruste(N, L, p):
    r = rausch(N, L, 6); L.new(rampe(N, L, r, (0.3, '#a8480f'), (0.7, '#e88a2a')), p.inputs['Base Color']); buckel(N, L, p, rausch(N, L, 22), 0.3, 0.02)
def haut(N, L, p):
    L.new(rampe(N, L, rausch(N, L, 2.2, 2), (0.35, '#7a28d8'), (0.7, '#b060ff')), p.inputs['Base Color']); p.inputs['Coat Weight'].default_value = 0.7; p.inputs['Coat Roughness'].default_value = 0.15
KRUME, KRUSTE = mat('Krume', krume, 0.55), mat('Kruste', kruste, 0.4); HAUT = mat('Haut', haut, 0.35, 0.15)
NAPF = mat('Napf', lambda N, L, p: p.inputs['Base Color'].__setattr__('default_value', lin('#f0b8ff')), 0.3)
font = bpy.data.fonts.load(TTF); rnd = random.Random(7); WORT = 'TENTAKEL-TOAST'
def buchstabe(ch, inset=0.0, tief=0.16):
    c = bpy.data.curves.new('B', 'FONT'); c.body = ch; c.font = font; c.size = 1.45; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = tief; c.bevel_depth = 0.055; c.bevel_resolution = 5; c.offset = inset; c.resolution_u = 10
    o = bpy.data.objects.new('B', c); K.objects.link(o); return o
br = []
for ch in WORT:
    o = buchstabe(ch); bpy.context.view_layer.update(); br.append(max(0.42, o.dimensions.x)); bpy.data.objects.remove(o)
luft = -0.015; ges = sum(br) + luft * (len(br) - 1); x = -ges / 2
for i, (ch, b) in enumerate(zip(WORT, br)):
    mx = x + b / 2; u = mx / (ges / 2); x += b + luft
    y = 0.42 * (1 - u * u) + (0.075 if i % 2 else -0.06); gr = 1.10 + 0.16 * abs(u) ** 1.5 + (0.05 if i % 3 == 0 else 0); dreh = -0.17 * u + rnd.uniform(-0.055, 0.055)
    if ch == '-': gr = 1.0
    a = buchstabe(ch); a.data.materials.append(KRUSTE)
    v = buchstabe(ch, -0.05, 0.02); v.data.bevel_depth = 0.03; v.data.materials.append(KRUME)
    for o, z in ((a, 0.0), (v, 0.2)):
        o.location = (mx, y, z + (0.03 if i % 2 else 0)); o.scale = (gr * 0.985, gr * (1 + 0.05 * math.sin(i * 2.3)), 1); o.rotation_euler = (0.0, 0.10 * u, dreh)
# Tentakel: wächst hinter dem S hervor und rollt sich über dem Schluss ein
c = bpy.data.curves.new('Tentakel', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 1.0; c.bevel_resolution = 14; c.use_fill_caps = True; sp = c.splines.new('POLY')
pts = []; ANZ = 150; mitte = Vector((ges / 2 - 1.18, 2.02, -0.42))
for i in range(ANZ):
    k = i / (ANZ - 1)
    if k < 0.24:
        q = k / 0.24; p = Vector((ges / 2 - 0.55 + 0.42 * math.sin(q * math.pi * 0.5), 0.1 + 1.9 * q, -0.5 + 0.08 * q))
    else:
        q = (k - 0.24) / 0.76; w = q * math.pi * 2.75; rr = 1.05 * (1 - q) ** 0.85 + 0.12; p = mitte + Vector((math.cos(w) * rr, math.sin(w) * rr * 0.92, 0.22 * q))
    pts.append((p, 0.37 * (1 - k) ** 0.72 + 0.035))
for _ in range(14): pts = [pts[0]] + [((pts[i - 1][0] + pts[i][0] * 2 + pts[i + 1][0]) / 4, pts[i][1]) for i in range(1, ANZ - 1)] + [pts[-1]]
sp.points.add(ANZ - 1)
for q, (p, r_) in zip(sp.points, pts): q.co = (*p, 1); q.radius = r_
t = bpy.data.objects.new('Tentakel', c); K.objects.link(t); c.materials.append(HAUT)
strecke = 0.0
for i in range(30, ANZ - 6):   # Saugnäpfe an der Innenseite, dem Betrachter zugewandt
    p, r_ = pts[i]; strecke += (p - pts[i - 1][0]).length
    if strecke < r_ * 1.02: continue
    strecke = 0; tang = (pts[i + 1][0] - pts[i - 1][0]).normalized(); innen = Vector((-tang.y, tang.x, 0)); n = (innen * 0.62 + Vector((0, 0, 0.8))).normalized()
    bpy.ops.mesh.primitive_torus_add(major_radius=r_ * 0.33, minor_radius=r_ * 0.13, major_segments=28, minor_segments=12, location=p + n * r_ * 0.97); o = bpy.context.object; o.rotation_euler = n.to_track_quat('Z', 'Y').to_euler(); o.data.materials.append(NAPF)
    for f in o.data.polygons: f.use_smooth = True
def licht(art, ort, farbe, stark, gross, ziel=(0, 0.4, 0)):
    d = bpy.data.lights.new('L', art); d.color = lin(farbe)[:3]; d.energy = stark
    if art == 'AREA': d.size = gross
    else: d.angle = gross
    o = bpy.data.objects.new('L', d); K.objects.link(o); o.location = ort; o.rotation_euler = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y').to_euler()
licht('AREA', (-4, 6, 8), '#fff2dc', 900, 5); licht('AREA', (7, 3, 4), '#c8b0ff', 260, 3); licht('AREA', (0, -6, 3), '#ff7ac0', 120, 6); licht('AREA', (3, 6, -3), '#8a60ff', 400, 4)
w = bpy.data.worlds.new('W'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = lin('#7a5ab8'); w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('C')); K.objects.link(cam); S.camera = cam; cam.location = (0, -2.6, 17); cam.data.lens = 50
cam.rotation_euler = (Vector((0.0, 1.0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 36 / ((ges + 1.5) / 17.4)
r = S.render; r.engine = 'CYCLES'; S.cycles.samples = 64; S.cycles.use_denoising = True; S.cycles.max_bounces = 4; r.film_transparent = True; r.resolution_x, r.resolution_y, r.resolution_percentage = 1800, 760, PROZ
S.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = AUS; bpy.ops.render.render(write_still=True)
