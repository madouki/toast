# Titelbild-Villa neu gerendert (Remaster): dieselbe Villa wie in spukhaus.py (Szene 'Haus' in art/logo.blend), aber mit
# Holzverkleidung, Schieferschindeln, Backstein, leuchtenden Fenstern mit Vorhängen und Mondlicht – Cycles + Konturen.
#   python art/blender/villa_titel.py <repo> <ausgabe.png> [prozent]      (mit pip install bpy, oder blender -b --python)
import bpy, sys, json, math
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
REPO, AUS, PROZ = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 100
bpy.ops.wm.open_mainfile(filepath=REPO + '/art/logo.blend')
S = bpy.data.scenes['Haus']; bpy.context.window.scene = S
lin = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)) + (1,)


def neu(name, bau, rau=0.7):
    m = bpy.data.materials[name]; m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N, L = t.nodes, t.links
    aus = N.new('ShaderNodeOutputMaterial'); p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = rau; L.new(p.outputs[0], aus.inputs[0])
    geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])

    def rechne(op, a, b=None):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]

    def rausch(mass, detail=4, quelle=None):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = mass; n.inputs['Detail'].default_value = detail; L.new(quelle or geo.outputs['Position'], n.inputs['Vector']); return n.outputs[0]

    def rampe(f, *stufen):
        n = N.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
        while len(e) < len(stufen): e.new(0.5)
        for q, (pos, farbe) in zip(e, stufen): q.position = pos; q.color = lin(farbe)
        L.new(f, n.inputs[0]); return n.outputs[0]

    def misch(f, a, b, art='MIX'):
        n = N.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = art
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            elif isinstance(v, str): n.inputs[i].default_value = lin(v)
            else: L.new(v, n.inputs[i])
        return n.outputs[2]

    def hoehe(h, stark=0.5, weit=0.03):
        n = N.new('ShaderNodeBump'); n.inputs['Strength'].default_value = stark; n.inputs['Distance'].default_value = weit; L.new(h, n.inputs['Height']); L.new(n.outputs[0], p.inputs['Normal'])

    def flaeche(mx=1.0, mz=1.0):   # Wandkoordinaten: quer (x + y) und hoch (z)
        c = N.new('ShaderNodeCombineXYZ'); L.new(rechne('MULTIPLY', rechne('ADD', sep.outputs[0], sep.outputs[1]), mx), c.inputs[0]); L.new(rechne('MULTIPLY', sep.outputs[2], mz), c.inputs[1]); return c.outputs[0]
    bau(dict(N=N, L=L, p=p, sep=sep, r=rechne, rausch=rausch, rampe=rampe, misch=misch, hoehe=hoehe, flaeche=flaeche, aus=aus))
    return m


def ao(k, farbe, dunkel='#2c1850', weit=0.35):
    n = k['N'].new('ShaderNodeAmbientOcclusion'); n.inputs['Distance'].default_value = weit; n.samples = 8
    k['L'].new(k['misch'](k['rampe'](n.outputs[1], (0.25, '#000000'), (0.9, '#ffffff')), k['misch'](1.0, farbe, dunkel, 'MULTIPLY') if False else dunkel, farbe), k['p'].inputs['Base Color'])


def wand(k):   # waagrechte Bretter, leicht verwittert
    z = k['r']('FRACT', k['r']('MULTIPLY', k['sep'].outputs[2], 11.0)); k['hoehe'](z, 0.55, 0.025)
    f = k['misch'](k['rampe'](k['rausch'](3.5), (0.35, '#000000'), (0.75, '#ffffff')), '#c9b7dc', '#efe4f0')
    fuge = k['rampe'](z, (0.0, '#6a5488'), (0.13, '#ffffff')); ao(k, k['misch'](0.85, f, fuge, 'MULTIPLY'))
def weiss(k):
    k['hoehe'](k['rausch'](18), 0.08, 0.01); ao(k, k['misch'](k['rampe'](k['rausch'](5), (0.4, '#000000'), (0.8, '#ffffff')), '#dccfe8', '#fff8f2'), '#5a4080', 0.2)
def ziegelmuster(k, vec, a, b, fuge, mass, breit, hoch, fugeb):
    n = k['N'].new('ShaderNodeTexBrick'); k['L'].new(vec, n.inputs['Vector'])
    for key, v in (('Color1', lin(a)), ('Color2', lin(b)), ('Mortar', lin(fuge)), ('Scale', mass), ('Brick Width', breit), ('Row Height', hoch), ('Mortar Size', fugeb), ('Mortar Smooth', 0.3)): n.inputs[key].default_value = v
    return n
def dach(k):
    n = ziegelmuster(k, k['flaeche'](), '#46557e', '#66709c', '#1c1c38', 1.0, 0.13, 0.085, 0.009)
    f = k['misch'](0.5, n.outputs[0], k['rampe'](k['rausch'](2.6), (0.3, '#6a6490'), (0.8, '#d8e4ff')), 'MULTIPLY')
    zf = k['r']('FRACT', k['r']('DIVIDE', k['sep'].outputs[2], 0.085)); k['hoehe'](k['r']('SUBTRACT', k['r']('MULTIPLY', zf, -0.8), n.outputs[1]), 0.8, 0.03); ao(k, f, '#1c1440')
def backstein(k):
    n = ziegelmuster(k, k['flaeche'](), '#b04a34', '#8c3428', '#5c3a4a', 1.0, 0.16, 0.062, 0.008); k['hoehe'](n.outputs[1], -0.6, 0.02); ao(k, n.outputs[0], '#3c1430')
def laden(k):   # Lamellen
    z = k['r']('FRACT', k['r']('MULTIPLY', k['sep'].outputs[2], 22.0)); k['hoehe'](z, 0.7, 0.02); ao(k, k['misch'](1.0, '#2f7a70', k['rampe'](z, (0.0, '#606060'), (0.25, '#ffffff')), 'MULTIPLY'), '#10283a', 0.1)
def eisen(k): k['p'].inputs['Base Color'].default_value = lin('#2a2038'); k['p'].inputs['Metallic'].default_value = 0.6
def holz(k):
    c = k['N'].new('ShaderNodeCombineXYZ'); k['L'].new(k['r']('MULTIPLY', k['sep'].outputs[0], 26.0), c.inputs[0]); k['L'].new(k['sep'].outputs[2], c.inputs[2])
    k['L'].new(k['rampe'](k['rausch'](1.6, 5, c.outputs[0]), (0.3, '#7a3414'), (0.7, '#c46a2c')), k['p'].inputs['Base Color'])
def messing(k): k['p'].inputs['Base Color'].default_value = lin('#f0b840'); k['p'].inputs['Metallic'].default_value = 1.0
def fenster(a, b, c, stark):
    def bau(k):   # warmes Licht: unten hell, oben dunkler, Vorhänge an den Seiten
        g = k['N'].new('ShaderNodeTexCoord'); s = k['N'].new('ShaderNodeSeparateXYZ'); k['L'].new(g.outputs['Generated'], s.inputs[0])
        seit = k['r']('ABSOLUTE', k['r']('SUBTRACT', s.outputs[0], 0.5)); vor = k['r']('ADD', seit, k['r']('MULTIPLY', s.outputs[2], 0.22))
        f = k['misch'](k['rampe'](vor, (0.40, '#000000'), (0.44, '#ffffff')), k['rampe'](s.outputs[2], (0.0, c), (0.55, b), (1.0, a)), a)
        e = k['N'].new('ShaderNodeEmission'); k['L'].new(f, e.inputs[0]); e.inputs[1].default_value = stark; k['L'].new(e.outputs[0], k['aus'].inputs[0])
    return bau
for n, b, r in (('S_Wand', wand, .75), ('S_Weiss', weiss, .55), ('S_Dach', dach, .45), ('S_Ziegel', backstein, .85), ('S_Laden', laden, .5), ('S_Eisen', eisen, .4), ('HausTuer', holz, .45), ('HausMessing', messing, .25),
                ('HausFenster', fenster('#e8641c', '#ffb02e', '#ffe88a', 1.35), 1), ('S_FensterGruen', fenster('#1f9a5a', '#7af08a', '#e4ffc0', 1.3), 1), ('HausLampe', fenster('#ffc050', '#ffd880', '#fff4c8', 2.2), 1)): neu(n, b, r)

for o in list(S.objects):
    if o.type == 'LIGHT': bpy.data.objects.remove(o, do_unlink=True)
def licht(art, ort, farbe, stark, gross=0.1, ziel=None):
    d = bpy.data.lights.new('L', art); d.color = lin(farbe)[:3]; d.energy = stark
    if art == 'SUN': d.angle = gross
    elif art == 'AREA': d.size = gross
    else: d.shadow_soft_size = gross
    o = bpy.data.objects.new('L', d); S.collection.objects.link(o); o.location = ort
    if ziel is not None: o.rotation_euler = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y').to_euler()
licht('SUN', (7, -6, 9), '#c4d0ff', 4.4, 0.05, (0, 0, 1.6))      # Mond von rechts vorn
licht('SUN', (-8, 3, 5), '#d060ff', 2.4, 0.2, (0, 0, 2))         # violettes Randlicht von hinten links
licht('AREA', (0, -7, 0.3), '#7050c0', 60, 6, (0, 0, 1.6))       # weiches Fülllicht von unten vorn
for x in (-0.55, 0.5): licht('POINT', (x, -1.24, 0.8), '#ffa040', 7, 0.05)     # Laternen neben der Tür
for x in (-1.25, 0, 1.2): licht('POINT', (x, -1.28, 2.15), '#ff9a3c', 5, 0.12)   # Schein der Fenster auf dem Balkon
for x in (-1.25, 1.2): licht('POINT', (x, -1.3, 0.95), '#ffa24a', 4.5, 0.12)
w = S.world or bpy.data.worlds.new('W'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background')
if bg is None: bg = w.node_tree.nodes.new('ShaderNodeBackground'); w.node_tree.links.new(bg.outputs[0], (w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld')).inputs[0])
bg.inputs[0].default_value = lin('#5a3c96'); bg.inputs[1].default_value = 0.34

r = S.render; r.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 48; S.cycles.use_denoising = True; S.cycles.max_bounces = 4
r.film_transparent = True; r.resolution_x, r.resolution_y, r.resolution_percentage = 1400, 1540, PROZ
r.use_freestyle = True; r.line_thickness_mode = 'ABSOLUTE'; r.line_thickness = 1.0
vl = S.view_layers[0]; vl.use_freestyle = True; fs = vl.freestyle_settings; ls = fs.linesets[0] if fs.linesets else fs.linesets.new('Kontur')
ls.linestyle.color = (0.055, 0.02, 0.10); ls.linestyle.thickness = 2.6 * PROZ / 100
S.view_settings.view_transform = 'Standard'; S.view_settings.exposure = 0.0
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = AUS
bpy.ops.render.render(write_still=True, scene=S.name)
vl.update()
def bild(o):
    m = sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8; q = world_to_camera_view(S, S.camera, m); return [round(q.x, 4), round(1 - q.y, 4)]
O = {o.name: o for o in S.objects}
json.dump({'chimney': bild(O['SchornsteinKopf']), 'windows': [bild(o) for o in S.objects if (o.name.endswith('G') and o.name.startswith(('FensterU', 'FensterO'))) or o.name.startswith(('KuppelFenster', 'GaubeFenster'))], 'lamps': [bild(O[n]) for n in ('Laterne0', 'Laterne1')]}, open(AUS + '.json', 'w'))
