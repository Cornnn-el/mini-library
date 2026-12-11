"""
MODULAR TOWN KIT v2.1  --  German island  --  Blender 5.x
Run in Blender's Scripting tab. Builds roots, lays out a preview grid + demo lane,
exports kit_shared.glb and kit_german.glb and writes kit_report.txt.
Front of every object = -Y in Blender = +Z in the exported glTF.
"""
import bpy
import bmesh
import math
import os
import re
import json
import struct
import contextlib
from math import pi, sin, cos, radians, floor
from mathutils import Vector, Matrix

# =====================================================================
# CONFIG
# =====================================================================
STAGE = 'german'            # one of ALLOWED_STAGES (defined from STAGE_KITS below): 'german' | 'asia' | 'mediterranean' | 'all'
PREVIEW = True              # arrange everything in a labeled grid (never leaks into the GLB)
ASSEMBLY_DEMO = True        # curved-lane demo beside the grid (never exported)
OUTPUT_DIR = ''             # '' = next to the .blend (home folder if unsaved)
BEVEL_WIDTH = 0.04          # buildings; props use PROP_BEVEL_SCALE * this
PROP_BEVEL_SCALE = 0.5
BEVEL_SEGMENTS = 1
SHARP_ANGLE = 30.0          # degrees; edges sharper than this stay hard
BUDGET = {'house': 4500, 'entrance': 9000, 'prop': 800, 'tree': 1200,
          'landmark': 6000, 'pier': 800, 'boat': 800}
KIT_LIMIT = {'shared': 40000, 'german': 45000, 'german_rows': 45000,
             'asia_props': 45000, 'asia': 45000, 'asia_rows': 45000,
             'med_props': 45000, 'med': 45000, 'med_rows': 45000}
TILE_COURSE = 0.25         # roof tile band spacing (m, measured along the slope)
TILE_STEP = 0.05           # how far each tile lip stands proud
FLAG = 'kit_generated'      # custom prop on everything this script creates

# name: (sRGB hex, roughness, metallic)
PALETTE = {
    'wall': ('#e8d3a3', 0.9, 0.0), 'roof': ('#8a3b2e', 0.9, 0.0),
    'timber': ('#4a2f22', 0.9, 0.0), 'trim': ('#cdb88a', 0.9, 0.0),
    'door': ('#6b3f2a', 0.85, 0.0), 'glass_glow': ('#ffd27a', 0.9, 0.0),
    'stone': ('#9b9486', 0.95, 0.0), 'brick': ('#a4573f', 0.95, 0.0),
    'foliage': ('#5d8a3c', 0.9, 0.0), 'flower_a': ('#cf3b3b', 0.9, 0.0),
    'flower_b': ('#ec8fb0', 0.9, 0.0), 'flower_c': ('#8a5cc4', 0.9, 0.0),
    'wood_light': ('#c8a26a', 0.9, 0.0), 'metal': ('#2d2d33', 0.6, 0.6),
    'cloth': ('#c9503c', 0.95, 0.0), 'sign': ('#efe2c0', 0.9, 0.0),
    'frontage': ('#1f3a33', 0.85, 0.0), 'gilt': ('#c9a24a', 0.85, 0.0),
    'water': ('#4a8fa8', 0.8, 0.0),
    'lantern': ('#c93a2c', 0.8, 0.0), 'moss': ('#6f9440', 0.95, 0.0),
    'shutter': ('#3f7d5a', 0.9, 0.0), 'terracotta': ('#c4693f', 0.9, 0.0), 'majolica': ('#2f6fa3', 0.8, 0.0),
    'lemon': ('#f2c94c', 0.85, 0.0), 'flag_a': ('#d94141', 0.9, 0.0), 'flag_b': ('#f2c94c', 0.9, 0.0),
    'flag_c': ('#3b78c4', 0.9, 0.0), 'hull_a': ('#c93a3a', 0.85, 0.0), 'hull_b': ('#2f6fa3', 0.85, 0.0),
    'hull_c': ('#e8b830', 0.85, 0.0),
}
# default colours for the East-Asian kits (applied while exporting / previewing them; the app recolours by name)
ASIA_COLORS = {'wall': '#e6dcc6', 'roof': '#5b6470', 'timber': '#3b2a22', 'brick': '#6d7178', 'stone': '#8a8d8f',
               'foliage': '#4f8a3a', 'lantern': '#c93a2c', 'trim': '#a4573f', 'door': '#4a3326',
               'wood_light': '#a8794a', 'moss': '#6b8f3e'}
# default colours for the coastal-Italy kits (the app varies wall colour per house)
MED_COLORS = {'wall': '#f0d28a', 'roof': '#b8643c', 'trim': '#f1ebdc', 'stone': '#a39a8c',
              'flower_a': '#c2185b', 'flower_b': '#ec8fb0', 'flower_c': '#f4f1ea'}
COLOR_SETS = {'german': {}, 'asia': ASIA_COLORS, 'med': MED_COLORS}

# ---- ONE place that defines the stages: stage -> kit files, and the colour set each kit is exported with
STAGE_KITS = {'german': ('german', 'german_rows'),
              'asia': ('asia_props', 'asia', 'asia_rows'),
              'mediterranean': ('med_props', 'med', 'med_rows')}
STAGE_PALETTE = {'german': 'german', 'asia': 'asia', 'mediterranean': 'med'}
PLANNED_STAGES = ('japan',)                                   # accepted, nothing built yet
ALLOWED_STAGES = tuple(STAGE_KITS) + ('all',) + PLANNED_STAGES
KIT_PALETTE = {k: STAGE_PALETTE[st] for st, ks in STAGE_KITS.items() for k in ks}
ROLE_BUDGET = {'plant': 'prop', 'rock': 'prop'}              # extra roles that share the prop triangle budget
MAT_NAMES = list(PALETTE)
IDX = {n: i for i, n in enumerate(MAT_NAMES)}
MATS, COLL, BUILT, BUILDERS = {}, {}, [], []


# =====================================================================
# CLEANUP / MATERIALS / COLLECTIONS
# =====================================================================
def cleanup():
    """Delete everything a previous run created (tagged with FLAG)."""
    for ob in list(bpy.data.objects):
        if ob.get(FLAG):
            bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.collections, bpy.data.meshes, bpy.data.curves, bpy.data.materials):
        for idb in list(coll):
            if idb.get(FLAG):
                coll.remove(idb)


def hex_lin(h):
    h = h.lstrip('#')
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda x: x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    return (f(v[0]), f(v[1]), f(v[2]), 1.0)


def _set(node, name, val):
    try:
        node.inputs[name].default_value = val
        return True
    except Exception:
        return False


def make_materials():
    """One Principled BSDF per palette name (exact names, flat colours)."""
    for name, (hx, rough, met) in PALETTE.items():
        m = bpy.data.materials.new(name)
        m[FLAG] = True
        try:                      # deprecated in 5.x (node tree always exists); harmless if it fails
            m.use_nodes = True
        except Exception:
            pass
        rgba = hex_lin(hx)
        m.diffuse_color = rgba
        nt = m.node_tree
        MATS[name] = m
        if nt is None:
            print('WARN: no node tree for material', name)
            continue
        b = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None)
        if b is None:
            b = nt.nodes.new('ShaderNodeBsdfPrincipled')
            out = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial'), None) \
                or nt.nodes.new('ShaderNodeOutputMaterial')
            nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
        _set(b, 'Base Color', rgba)
        _set(b, 'Roughness', rough)
        _set(b, 'Metallic', met)
        if name in ('glass_glow', 'lantern'):
            _set(b, 'Emission Color', rgba)
            _set(b, 'Emission Strength', 1.0 if name == 'glass_glow' else 0.6)


def set_palette(kind):
    """Switch the shared materials to a default colour set from COLOR_SETS (names never change)."""
    ovr = COLOR_SETS[kind]
    for name, (hx, _r, _m) in PALETTE.items():
        rgba = hex_lin(ovr.get(name, hx))
        m = MATS[name]
        m.diffuse_color = rgba
        if m.node_tree:
            b = next((n for n in m.node_tree.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None)
            if b:
                _set(b, 'Base Color', rgba)
                if name in ('glass_glow', 'lantern'):
                    _set(b, 'Emission Color', rgba)


def make_collection(name):
    coll = bpy.data.collections.new(name)
    coll[FLAG] = True
    bpy.context.scene.collection.children.link(coll)
    COLL[name] = coll
    return coll


# =====================================================================
# BUILD CONTEXT + low-level piece emitter
# =====================================================================
class Ctx:
    """Collects geometry for one root. bm[True] gets the Bevel modifier, bm[False] stays crisp."""
    def __init__(s, spec, bevel=True, lod=0):
        s.spec, s.name, s.kit, s.role, s.fp = spec, spec['name'], spec['kit'], spec['role'], spec['fp']
        s.bevel, s.lod = bevel, lod
        s.bm = {True: bmesh.new(), False: bmesh.new()}
        s.sp, s.cur = {}, None          # special meshes (Sign, Door) and the one being written
        s.cols, s.empties, s.extras = [], [], {}
        s.xf = Matrix.Identity(4)

    def target(s, bev):
        if s.cur:
            return s.sp.setdefault(s.cur, bmesh.new())
        return s.bm[bool(bev and s.bevel)]


def kit(k, name, role='prop', fp=(1.0, 1.0), budget=None, attach=False, skirt=False):
    """Register a builder function for kit `k`."""
    def deco(fn):
        BUILDERS.append(dict(kit=k, name=name, role=role, fp=fp, fn=fn, attach=attach, skirt=skirt,
                             budget=budget or ROLE_BUDGET.get(role, role)))
        return fn
    return deco


@contextlib.contextmanager
def at(c, pos=(0, 0, 0), rot=0.0):
    """Push a local frame (translate, then rotate about Z by `rot` degrees)."""
    old = c.xf
    c.xf = old @ Matrix.Translation(Vector(pos)) @ Matrix.Rotation(radians(rot), 4, 'Z')
    try:
        yield
    finally:
        c.xf = old


def on(c, face, u=0.0, z=0.0, W=0.0, D=0.0, off=0.0):
    """Wall frame for a W x D box: origin on the wall surface, local +X = viewer's right,
    local -Y = outward normal. face: F(-Y) B(+Y) L(-X) R(+X). `off` pushes the plane outward."""
    hw, hd = W / 2, D / 2
    base = {'F': (0, -hd), 'B': (0, hd), 'L': (-hw, 0), 'R': (hw, 0)}[face]
    nx, ny = {'F': (0, -1), 'B': (0, 1), 'L': (-1, 0), 'R': (1, 0)}[face]
    rot = {'F': 0, 'B': 180, 'L': -90, 'R': 90}[face]
    px = base[0] + u * cos(radians(rot)) + nx * off
    py = base[1] + u * sin(radians(rot)) + ny * off
    return at(c, (px, py, z), rot)


@contextlib.contextmanager
def special(c, name):
    old = c.cur
    c.cur = name
    try:
        yield
    finally:
        c.cur = old


def col(c, w, d, h, cx=0.0, cy=0.0, z0=0.0):
    """Collider box (full size) in root-local Blender axes."""
    c.cols.append(((cx, cy, z0 + h / 2), (w, d, h)))


def piece(c, V, F, m, bev=False):
    """Add vertices V (local frame) and faces F; m = material name or per-face list."""
    bm = c.target(bev)
    X = c.xf
    vs = [bm.verts.new(X @ Vector(v)) for v in V]
    fs = []
    for i, f in enumerate(F):
        if len(set(f)) < 3:
            continue
        try:
            fc = bm.faces.new([vs[k] for k in f])
        except ValueError:
            continue
        fc.material_index = IDX[m[i] if isinstance(m, (list, tuple)) else m]
        fs.append(fc)
    if fs:
        bmesh.ops.recalc_face_normals(bm, faces=fs)


# =====================================================================
# PRIMITIVES (all closed solids; winding fixed by recalc)
# =====================================================================
def bx(c, x0, x1, y0, y1, z0, z1, m, bev=False, skip=()):
    """Axis-aligned box. skip: face ids to omit (0 bottom, 5 back/+Y: hidden against walls)."""
    V = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    F = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (2, 3, 7, 6)]
    piece(c, V, [f for i, f in enumerate(F) if i not in skip], m, bev)


def cyl(c, x, y, z0, z1, r, m, seg=8, r2=None, bev=False, rot=0.0):
    """Vertical cylinder / cone (r2=0 -> pointed)."""
    r2 = r if r2 is None else r2
    V = [(x + r * cos(rot + 2 * pi * i / seg), y + r * sin(rot + 2 * pi * i / seg), z0) for i in range(seg)]
    F = [tuple(range(seg - 1, -1, -1))]
    if r2 > 1e-6:
        V += [(x + r2 * cos(rot + 2 * pi * i / seg), y + r2 * sin(rot + 2 * pi * i / seg), z1) for i in range(seg)]
        F += [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
        F.append(tuple(range(seg, 2 * seg)))
    else:
        V.append((x, y, z1))
        F += [(i, (i + 1) % seg, seg) for i in range(seg)]
    piece(c, V, F, m, bev)


def _ax(p, axis):
    return {'z': (p[0], p[1], p[2]), 'x': (p[2], p[0], p[1]), 'y': (p[0], p[2], p[1])}[axis]


def tube(c, x, y, z, ro, ri, h, m, seg=12, axis='z', bev=False, rot=0.0):
    """Annulus (ring/wall) centred at x,y,z, `h` long along `axis`."""
    V = []
    for rad, w in ((ro, -h / 2), (ro, h / 2), (ri, -h / 2), (ri, h / 2)):
        for i in range(seg):
            a = rot + 2 * pi * i / seg
            p = _ax((rad * cos(a), rad * sin(a), w), axis)
            V.append((x + p[0], y + p[1], z + p[2]))
    F = []
    for i in range(seg):
        j = (i + 1) % seg
        F += [(i, j, seg + j, seg + i), (2 * seg + j, 2 * seg + i, 3 * seg + i, 3 * seg + j),
              (seg + i, seg + j, 3 * seg + j, 3 * seg + i), (j, i, 2 * seg + i, 2 * seg + j)]
    piece(c, V, F, m, bev)


def poly(c, pts, y0, y1, m, bev=False):
    """Polygon given in (x,z), extruded along Y from y0 to y1 (concave ok)."""
    n = len(pts)
    V = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
    F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    F += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    piece(c, V, F, m, bev)


def polyz(c, pts, z0, z1, m, bev=False):
    """Polygon given in (x,y), extruded along Z."""
    n = len(pts)
    V = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]
    F = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    F += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    piece(c, V, F, m, bev)


def obox(c, p0, p1, a, b, m, bev=False, up=(0, 0, 1)):
    """Oriented box between two points; cross-section a (along d x up) by b."""
    p0, p1 = Vector(p0), Vector(p1)
    d = (p1 - p0)
    d.normalize()
    s = d.cross(Vector(up))
    if s.length < 1e-4:
        s = d.cross(Vector((1, 0, 0)))
    s.normalize()
    t = d.cross(s).normalized()
    cs = [(s * a / 2 + t * b / 2), (-s * a / 2 + t * b / 2), (-s * a / 2 - t * b / 2), (s * a / 2 - t * b / 2)]
    V = [tuple(p0 + k) for k in cs] + [tuple(p1 + k) for k in cs]
    F = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    piece(c, V, F, m, bev)


def _h(a, b, s):
    v = sin(a * 12.9898 + b * 78.233 + s * 37.719) * 43758.5453
    return v - floor(v)


def sphere(c, x, y, z, rx, ry, rz, m, seg=8, rings=4, jit=0.0, seed=0, bev=False):
    """Low-poly ellipsoid (seg=4, rings=2 -> octahedron blob)."""
    V = [(x, y, z - rz)]
    for k in range(1, rings):
        lat = -pi / 2 + pi * k / rings
        for i in range(seg):
            a = 2 * pi * i / seg
            j = 1 + jit * (_h(i, k, seed) - 0.5) * 2
            V.append((x + rx * j * cos(lat) * cos(a), y + ry * j * cos(lat) * sin(a), z + rz * j * sin(lat)))
    V.append((x, y, z + rz))
    top = len(V) - 1
    F = [(0, 1 + (i + 1) % seg, 1 + i) for i in range(seg)]
    for k in range(rings - 2):
        b = 1 + k * seg
        F += [(b + i, b + (i + 1) % seg, b + seg + (i + 1) % seg, b + seg + i) for i in range(seg)]
    b = 1 + (rings - 2) * seg
    F += [(top, b + i, b + (i + 1) % seg) for i in range(seg)]
    piece(c, V, F, m, bev)


def blob(c, x, y, z, r, m):
    sphere(c, x, y, z, r, r * 0.8, r, m, seg=4, rings=2)


def rock(c, x, y, r, seed, m='stone'):
    sphere(c, x, y, r * 0.45, r, r * 0.9, r * 0.7, m, seg=7, rings=4, jit=0.25, seed=seed)


def arcpts(r, cx, cz, a0, a1, n):
    return [(cx + r * cos(a0 + (a1 - a0) * k / n), cz + r * sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]


def circle(r, cx, cz, n=12):
    return arcpts(r, cx, cz, 0, 2 * pi, n)[:-1]


def archframe(c, r, fw, hs, y0, y1, m, n=6, bev=False):
    """Jambs + semicircular arch ring around an opening of radius r springing at height hs."""
    ro = r + fw
    pts = [(-ro, 0)] + arcpts(ro, 0, hs, pi, 0, n) + [(ro, 0), (r, 0)] + arcpts(r, 0, hs, 0, pi, n) + [(-r, 0)]
    poly(c, pts, y0, y1, m, bev)


def ringprism(c, outer, inner, z0, z1, mo, mi, mt):
    """Hollow wall between two equal-length (x,y) loops (boat hull)."""
    n = len(outer)
    V = [(x, y, z0) for x, y in outer] + [(x, y, z1) for x, y in outer] + \
        [(x, y, z0) for x, y in inner] + [(x, y, z1) for x, y in inner]
    F, M = [], []
    for i in range(n):
        j = (i + 1) % n
        F += [(i, j, n + j, n + i), (2 * n + j, 2 * n + i, 3 * n + i, 3 * n + j),
              (n + i, n + j, 3 * n + j, 3 * n + i), (j, i, 2 * n + i, 2 * n + j)]
        M += [mo, mi, mt, mo]
    piece(c, V, F, M, False)


def gable(c, x0, x1, y0, y1, zb, rise, axis, ov, oe, mr='roof', me='wall', mu='timber', ridge=True, cap='timber'):
    """Gable roof over the rectangle x0..x1,y0..y1 whose walls end at height zb, built as ONE extruded
    stepped profile (tile bands every TILE_COURSE m, each lip proud by TILE_STEP) + a ridge cap.
    axis 'y': ridge runs along Y; 'x': ridge runs along X.
    ov = eave overhang on the slope sides, oe = overhang at the gable ends."""
    sw = axis == 'x'
    a0, a1, b0, b1 = (y0, y1, x0, x1) if sw else (x0, x1, y0, y1)
    hs, am = (a1 - a0) / 2, (a0 + a1) / 2
    drop = ov * rise / hs
    xa, xb, ya, yb, zl, zr = a0 - ov, a1 + ov, b0 - oe, b1 + oe, zb - drop, zb + rise
    course = TILE_COURSE * getattr(c, 'tile', 1.0) * (1.5 if c.lod >= 1 else 1.0)
    n = max(2, int(round(math.hypot(am - xa, zr - zl) / course)))
    dx, dz = (am - xa) / n, (zr - zl) / n
    left = []
    for k in range(n):
        left += [(xa + k * dx, zl + k * dz), (xa + k * dx, zl + k * dz + TILE_STEP)]
    left.append((am, zr))
    prof = left + [(xa + xb - x, z) for x, z in reversed(left[:-1])]   # bottom closes (xb,zl)->(xa,zl)
    m = len(prof)
    V = [(p[0], ya, p[1]) for p in prof] + [(p[0], yb, p[1]) for p in prof]
    if sw:
        V = [(v[1], v[0], v[2]) for v in V]
    F = [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))]
    M = [me, me]
    for i in range(m):
        j = (i + 1) % m
        F.append((i, j, m + j, m + i))
        M.append(mu if i == m - 1 else mr)
    piece(c, V, F, M, False)                                     # never bevelled: keeps the steps crisp
    if ridge:
        if sw:
            bx(c, ya, yb, am - 0.1, am + 0.1, zr - 0.02, zr + 0.1, cap)
        else:
            bx(c, am - 0.1, am + 0.1, ya, yb, zr - 0.02, zr + 0.1, cap)


def tiled_cone(c, x, y, z0, z1, r0, seg, rot, mat):
    """Pointed roof (tower / turret) as stacked frusta: stepped tile courses + tip."""
    n = max(4, int(round((z1 - z0) / (TILE_COURSE * (1.5 if c.lod >= 1 else 1.0)))))
    hh = (z1 - z0) / n
    for k in range(n):
        rb = r0 * (1 - (k + 1) / n)
        cyl(c, x, y, z0 + k * hh, z0 + (k + 1) * hh, r0 * (1 - k / n) + 0.06, mat, seg,
            r2=(rb if k < n - 1 else 0.0), rot=rot)


# =====================================================================
# FINALIZE: bevel -> sharp edges -> objects (root, body, specials, colliders)
# =====================================================================
def append_bm(dst, src):
    vm = {v: dst.verts.new(v.co) for v in src.verts}
    for f in src.faces:
        try:
            nf = dst.faces.new([vm[v] for v in f.verts])
            nf.material_index = f.material_index
        except ValueError:
            pass


def bake_bevel(bm, width):
    me = bpy.data.meshes.new('_t')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('_t', me)
    bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('Bevel', 'BEVEL')
    md.width, md.segments = width, BEVEL_SEGMENTS
    md.limit_method, md.angle_limit = 'ANGLE', radians(SHARP_ANGLE)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    out = bmesh.new()
    out.from_mesh(me2)
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.meshes.remove(me)
    bpy.data.meshes.remove(me2)
    return out


def smooth_by_angle(bm):
    """Replacement for the removed 'auto smooth': smooth faces, hard edges above SHARP_ANGLE."""
    bm.normal_update()
    lim = radians(SHARP_ANGLE)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            try:
                e.smooth = e.calc_face_angle() <= lim
            except ValueError:
                e.smooth = True
        else:
            e.smooth = True
    for f in bm.faces:
        f.smooth = True


def uv_front_board(bm):
    """Sign board: map the -Y face to the full 0..1 UV range."""
    bm.normal_update()
    xs = [v.co.x for v in bm.verts]
    zs = [v.co.z for v in bm.verts]
    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        if f.normal.y < -0.9:
            for lp in f.loops:
                lp[uv].uv = ((lp.vert.co.x - x0) / (x1 - x0), (lp.vert.co.z - z0) / (z1 - z0))


def mk_mesh_obj(name, bm, parent, coll):
    me = bpy.data.meshes.new(name)
    me[FLAG] = True
    bm.to_mesh(me)
    bm.free()
    for n in MAT_NAMES:
        me.materials.append(MATS[n])
    ob = bpy.data.objects.new(name, me)
    ob[FLAG] = True
    ob.parent = parent
    coll.objects.link(ob)
    return ob


def delete_tree(root):
    for ob in list(root.children):
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if me is not None and me.users == 0:
            bpy.data.meshes.remove(me)
    bpy.data.objects.remove(root, do_unlink=True)


def finalize(c):
    bb = c.bm[True]
    if len(bb.verts):
        big = c.role in ('house', 'entrance', 'landmark')
        bb = bake_bevel(bb, BEVEL_WIDTH * (1.0 if big else PROP_BEVEL_SCALE))
    out = bmesh.new()
    append_bm(out, bb)
    append_bm(out, c.bm[False])
    bb.free()
    c.bm[False].free()
    if not out.faces:
        raise RuntimeError('%s: builder produced no geometry' % c.name)
    smooth_by_angle(out)
    tris = sum(len(f.verts) - 2 for f in out.faces)
    height = max(v.co.z for v in out.verts)
    coll = COLL['KIT_' + c.kit]
    root = bpy.data.objects.new('%s@@%s' % (c.name, c.kit), None)   # '@@kit' is stripped from the GLB node names
    root[FLAG] = True
    root.empty_display_type, root.empty_display_size = 'PLAIN_AXES', 0.4
    coll.objects.link(root)
    mk_mesh_obj('%s_body@@%s' % (c.name, c.kit), out, root, coll)
    for nm, sbm in c.sp.items():
        smooth_by_angle(sbm)
        if nm == 'Sign':
            uv_front_board(sbm)
        tris += sum(len(f.verts) - 2 for f in sbm.faces)
        mk_mesh_obj('%s@@%s' % (nm, c.kit), sbm, root, coll)
    for nm, pos in c.empties:
        e = bpy.data.objects.new('%s@@%s' % (nm, c.kit), None)
        e[FLAG] = True
        e.empty_display_type, e.empty_display_size = 'PLAIN_AXES', 0.5
        e.parent, e.location = root, pos
        coll.objects.link(e)
    for i, (ctr, size) in enumerate(c.cols):
        e = bpy.data.objects.new('Collider_%d@@%s@@%s' % (i, c.name, c.kit), None)   # '@@root' is stripped after export
        e[FLAG] = True
        e.empty_display_type, e.empty_display_size = 'CUBE', 0.5
        e.parent, e.location, e.scale = root, ctr, size
        coll.objects.link(e)
    root['role'] = c.role
    root['footprint'] = [float(c.fp[0]), float(c.fp[1])]
    root['height'] = round(height, 2)
    if c.spec['attach']:
        root['attach'] = True
    if c.spec.get('skirt'):
        root['skirt'] = 1.6
    for k, v in c.extras.items():
        root[k] = v
    return dict(root=root, tris=tris, height=height, lod=c.lod, bevel=c.bevel, spec=c.spec)


def build_one(spec):
    """Build one root; if over its triangle budget, retry with reduced detail / no bevel."""
    budget = BUDGET[spec['budget']]
    res = None
    for lod, bev in ((0, True), (1, True), (2, False)):
        if res:
            delete_tree(res['root'])
        c = Ctx(spec, bev, lod)
        spec['fn'](c)
        res = finalize(c)
        if res['tris'] <= budget:
            break
    BUILT.append(res)
    return res


# =====================================================================
# REUSABLE HELPERS  (wall frame: surface at y=0, outward = -Y, +X = right)
# =====================================================================
def lantern_box(c, x, y, z, s=0.32, h=0.5):
    """Iron lantern with a glowing core. Returns top z."""
    q = s / 2
    bx(c, x - q * 0.8, x + q * 0.8, y - q * 0.8, y + q * 0.8, z + 0.04, z + h - 0.05, 'glass_glow')
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx(c, x + sx * q - 0.02, x + sx * q + 0.02, y + sy * q - 0.02, y + sy * q + 0.02, z, z + h - 0.05, 'metal')
    bx(c, x - q - 0.02, x + q + 0.02, y - q - 0.02, y + q + 0.02, z, z + 0.04, 'metal')
    cyl(c, x, y, z + h - 0.05, z + h + 0.16, q * 1.5, 'metal', 4, r2=0.0, rot=pi / 4)
    return z + h + 0.16


def bracket_lantern(c, x, z):
    """Wrought-iron wall bracket with a hanging lantern (attach point at wall, base z)."""
    with at(c, (x, 0, z)):
        bx(c, -0.07, 0.07, -0.04, 0, -0.1, 0.4, 'metal', skip=(5,))
        obox(c, (0, -0.02, 0.3), (0, -0.52, 0.3), 0.04, 0.04, 'metal')
        obox(c, (0, -0.08, 0.05), (0, -0.46, 0.27), 0.03, 0.03, 'metal')
        bx(c, -0.012, 0.012, -0.512, -0.488, 0.22, 0.3, 'metal')
        lantern_box(c, 0, -0.5, -0.2, 0.26, 0.42)


def flower_box(c, x, z, w=1.0):
    """Wooden box with foliage and flowers (wall frame, hangs on the wall)."""
    bx(c, x - w / 2, x + w / 2, -0.38, -0.04, z, z + 0.28, 'wood_light', skip=(5,))
    n = 3 if c.lod >= 1 else max(3, int(w / 0.22))
    for i in range(n):
        xx = x - w / 2 + w * (i + 0.5) / n
        blob(c, xx, -0.21, z + 0.34, 0.15, 'foliage')
        blob(c, xx + 0.03, -0.24, z + 0.5, 0.1, ('flower_a', 'flower_b', 'flower_c')[i % 3])


def basket_geo(c, x, z):
    """Hanging basket on a small iron arm (wall frame)."""
    with at(c, (x, 0, z)):
        obox(c, (0, -0.02, 0.35), (0, -0.5, 0.35), 0.035, 0.035, 'metal')
        for sx in (-0.12, 0.12):
            obox(c, (sx, -0.5, 0.35), (sx * 0.4, -0.5, 0.05), 0.012, 0.012, 'metal')
        cyl(c, 0, -0.5, 0.0, 0.14, 0.12, 'wood_light', 6, r2=0.2)
        blob(c, 0, -0.5, 0.2, 0.2, 'foliage')
        for k, mm in enumerate(('flower_a', 'flower_b', 'flower_c')):
            blob(c, -0.12 + 0.12 * k, -0.52, 0.3, 0.07, mm)


def drainpipe_geo(c, h):
    """Vertical pipe with brackets, offset slightly from the wall (wall frame)."""
    cyl(c, 0, -0.09, 0.15, h, 0.055, 'metal', 6)
    cyl(c, 0, -0.09, 0.0, 0.2, 0.075, 'metal', 6)
    for z in [h * 0.25, h * 0.6, h * 0.95]:
        bx(c, -0.06, 0.06, -0.09, 0, z, z + 0.05, 'metal', skip=(5,))
    obox(c, (0, -0.09, h - 0.05), (0, -0.4, h + 0.1), 0.06, 0.06, 'metal')


def vine_geo(c, w, h, nx=5, ny=6):
    """Climbing vine with purple flowers over a wall (wall frame)."""
    bx(c, -w / 2, w / 2, -0.07, 0, 0, h, 'foliage', skip=(0, 5))
    for j in range(ny):
        for i in range(nx):
            x = -w / 2 + w * (i + 0.5) / nx + (_h(i, j, 1) - 0.5) * 0.3
            z = h * (j + 0.5) / ny + (_h(i, j, 2) - 0.5) * 0.3
            blob(c, x, -0.1 - _h(i, j, 3) * 0.08, z, 0.22 + _h(i, j, 4) * 0.12, 'foliage')
            if (i + 2 * j) % 3 == 0:
                blob(c, x + 0.1, -0.3, z + 0.08, 0.08, 'flower_c')


def window(c, u, z, w=0.95, h=1.25, lit=False, shut=True, box=False, fm='trim', cross=True):
    """Framed window with sill, optional shutters / flower box / mullions."""
    t = 0.08
    with at(c, (u, 0, z)):
        bx(c, -w / 2, w / 2, -0.04, 0, 0, h, 'glass_glow' if lit else 'timber', skip=(0, 5))
        bx(c, -w / 2 - t, -w / 2, -0.11, 0, -t, h + t, fm, skip=(5,))
        bx(c, w / 2, w / 2 + t, -0.11, 0, -t, h + t, fm, skip=(5,))
        bx(c, -w / 2, w / 2, -0.11, 0, h, h + t, fm, skip=(5,))
        bx(c, -w / 2 - t - 0.05, w / 2 + t + 0.05, -0.2, 0, -t - 0.06, -t + 0.02, 'stone', skip=(5,))
        if cross and c.lod < 1:
            bx(c, -0.022, 0.022, -0.09, 0, 0, h, fm, skip=(5,))
            bx(c, -w / 2, w / 2, -0.09, 0, h * 0.55, h * 0.55 + 0.045, fm, skip=(5,))
        if shut:
            for s in (-1, 1):
                x0 = s * (w / 2 + t)
                bx(c, min(x0, x0 + s * 0.42), max(x0, x0 + s * 0.42), -0.08, 0, 0, h, 'door', skip=(5,))
        if box:
            flower_box(c, 0, -t - 0.38, w + 0.1)


def awning(c, u, z, w, d=1.1, drop=0.45):
    """Striped sloped awning (wall frame): alternating cloth / trim strips."""
    n = max(4, int(w / 0.4))
    for i in range(n):
        x = u - w / 2 + w * (i + 0.5) / n
        obox(c, (x, -0.05, z + drop), (x, -d, z), w / n, 0.06, 'cloth' if i % 2 == 0 else 'trim', up=(1, 0, 0))
    bx(c, u - w / 2, u + w / 2, -d - 0.05, -d + 0.02, z - 0.1, z, 'cloth')


def door_geo(c, u, w=1.2, h=2.2, arched=True, fmat='trim', dmat='door'):
    """Door in a wall frame with arched/rect frame, seam and handle."""
    r = w / 2
    hs = h - r if arched else h
    with at(c, (u, 0, 0)):
        pts = [(-r, 0), (r, 0)] + arcpts(r, 0, hs, 0, pi, 6) if arched else [(-r, 0), (r, 0), (r, h), (-r, h)]
        poly(c, pts, -0.08, 0, dmat)
        bx(c, -0.02, 0.02, -0.1, 0, 0.1, hs, 'timber', skip=(5,))
        for zz in (0.5, 1.1, 1.7):
            if zz < hs:
                bx(c, -r + 0.1, r - 0.1, -0.1, 0, zz, zz + 0.06, 'timber', skip=(5,))
        if arched:
            archframe(c, r, 0.2, hs, -0.18, 0, fmat, bev=True)
        else:
            bx(c, -r - 0.2, -r, -0.18, 0, 0, h + 0.2, fmat, skip=(5,))
            bx(c, r, r + 0.2, -0.18, 0, 0, h + 0.2, fmat, skip=(5,))
            bx(c, -r - 0.2, r + 0.2, -0.18, 0, h, h + 0.2, fmat, skip=(5,))
        bx(c, r - 0.3, r - 0.2, -0.13, -0.08, 1.0, 1.12, 'gilt')
        bx(c, -r - 0.25, r + 0.25, -0.45, 0, 0, 0.06, 'stone', skip=(5,))


def htimber(c, w, h, posts=3, brace=True, d=0.1, t=0.14):
    """Half-timber frame on a wall panel of width w, height h (wall frame, origin centre-bottom)."""
    xs = [-w / 2 + t / 2 + (w - t) * i / (posts - 1) for i in range(posts)]
    bx(c, -w / 2, w / 2, -d, 0, 0, t, 'timber', skip=(5,))
    bx(c, -w / 2, w / 2, -d, 0, h - t, h, 'timber', skip=(5,))
    for x in xs:
        bx(c, x - t / 2, x + t / 2, -d, 0, t, h - t, 'timber', skip=(5,))
    if brace:
        for i in range(posts - 1):
            a, b = xs[i] + t / 2, xs[i + 1] - t / 2
            p0, p1 = ((a, -d / 2, t), (b, -d / 2, h - t)) if i % 2 == 0 else ((b, -d / 2, t), (a, -d / 2, h - t))
            obox(c, p0, p1, t * 0.8, d, 'timber', up=(0, 1, 0))


def chimney(c, x, y, z0, z1, w=0.7):
    bx(c, x - w / 2, x + w / 2, y - w / 2, y + w / 2, z0, z1, 'brick', bev=True)
    bx(c, x - w / 2 - 0.08, x + w / 2 + 0.08, y - w / 2 - 0.08, y + w / 2 + 0.08, z1, z1 + 0.14, 'stone', bev=True)
    for dx in (-0.14, 0.14):
        cyl(c, x + dx, y, z1 + 0.14, z1 + 0.42, 0.09, 'stone', 6)


def dormer(c, face, u, zb, rise, hs, W, D, e=0.9, wd=1.4, depth=1.6):
    """Dormer on a roof slope. hs = half-span (eave wall to ridge plane); e = inset from the eave wall."""
    zs_ = zb + rise * e / hs
    with on(c, face, u, 0, W, D):
        with at(c, (0, e, 0)):
            bx(c, -wd / 2, wd / 2, 0, depth, zs_ - 0.25, zs_ + 1.15, 'wall', bev=True, skip=(0,))
            window(c, 0, zs_ + 0.15, w=0.7, h=0.85, shut=False, cross=False)
            gable(c, -wd / 2, wd / 2, 0, depth, zs_ + 1.15, 0.75, 'y', 0.12, 0.16, ridge=False)


def rafters(c, face, W, D, zb, rise, ov, n):
    """Exposed rafter ends under the eaves of a ridge-along-X roof."""
    hs = D / 2
    drop = ov * rise / hs
    sl = rise / hs
    with on(c, face, 0, 0, W, D):                 # y=0 is the eave wall, -y outward
        for i in range(n):
            x = -W / 2 + 0.4 + (W - 0.8) * i / (n - 1)
            obox(c, (x, -ov + 0.06, zb - drop - 0.1), (x, 0.15, zb + 0.15 * sl - 0.1 + 0.0), 0.11, 0.13, 'timber')


def gable_deco(c, hw, rise, lite):
    """Timber decoration + small window on a front gable triangle (frame at the triangle plane, z=0 at eave line)."""
    bx(c, -0.07, 0.07, -0.1, 0, 0, rise * 0.9, 'timber', skip=(5,))
    bx(c, -hw * 0.9, hw * 0.9, -0.1, 0, 0, 0.16, 'timber', skip=(5,))
    for s in (-1, 1):
        obox(c, (s * hw * 0.85, -0.05, 0.1), (s * 0.1, -0.05, rise * 0.86), 0.12, 0.1, 'timber', up=(0, 1, 0))
    if rise >= 2.0:
        window(c, 0, 0.35, w=0.7, h=0.85, shut=False, cross=False)


# =====================================================================
# SHARED KIT  (kit_shared.glb) -- props
# =====================================================================
@kit('shared', 'lamp_post_plain', fp=(0.5, 0.5))
def _lamp_plain(c):
    cyl(c, 0, 0, 0, 0.3, 0.22, 'stone', 8, r2=0.15, bev=True)
    cyl(c, 0, 0, 0.3, 3.1, 0.065, 'metal', 8)
    cyl(c, 0, 0, 3.1, 3.16, 0.15, 'metal', 8)
    lantern_box(c, 0, 0, 3.16, 0.34, 0.55)
    col(c, 0.4, 0.4, 3.2)


@kit('shared', 'lamp_post_ornate', fp=(0.6, 0.6))
def _lamp_orn(c):
    cyl(c, 0, 0, 0, 0.25, 0.3, 'metal', 8, r2=0.22, bev=True)
    cyl(c, 0, 0, 0.25, 0.6, 0.2, 'gilt', 8, r2=0.12)
    for i in range(10):                                   # twisted pole: stacked hexagons, each turned
        cyl(c, 0, 0, 0.6 + i * 0.27, 0.6 + (i + 1) * 0.27 + 0.02, 0.075, 'metal', 6, rot=i * pi / 9)
    cyl(c, 0, 0, 3.3, 3.4, 0.17, 'gilt', 8)
    for s in (-1, 1):
        obox(c, (0, 0, 2.9), (s * 0.5, 0, 3.2), 0.04, 0.04, 'metal')
        blob(c, s * 0.5, 0, 3.22, 0.07, 'gilt')
    lantern_box(c, 0, 0, 3.4, 0.4, 0.7)
    col(c, 0.5, 0.5, 3.4)


@kit('shared', 'wall_lantern_bracket', fp=(0.6, 0.6), attach=True)
def _wall_lantern(c):
    bracket_lantern(c, 0, 0.2)


@kit('shared', 'tree_round', fp=(5, 5), budget='tree')
def _tree_round(c):
    cyl(c, 0, 0, 0, 3.6, 0.3, 'timber', 8, r2=0.2)
    obox(c, (0, 0, 3.0), (0.9, 0.3, 4.4), 0.2, 0.2, 'timber')
    obox(c, (0, 0, 3.2), (-0.8, -0.4, 4.4), 0.2, 0.2, 'timber')
    for i, (x, y, z, r) in enumerate([(0, 0, 5.4, 2.3), (1.7, 0.6, 4.9, 1.7), (-1.6, -0.5, 5.0, 1.8),
                                      (0.4, -1.6, 4.7, 1.5), (-0.5, 1.6, 5.1, 1.6), (0.1, 0.1, 6.8, 1.5)]):
        sphere(c, x, y, z, r, r, r * 0.85, 'foliage', seg=9, rings=4, jit=0.1, seed=i)
    col(c, 0.6, 0.6, 3.2)


@kit('shared', 'tree_pine', fp=(3, 3), budget='tree')
def _tree_pine(c):
    cyl(c, 0, 0, 0, 1.6, 0.25, 'timber', 7, r2=0.18)
    for z0, z1, r in ((1.0, 3.2, 1.7), (2.3, 4.6, 1.4), (3.7, 5.9, 1.05), (4.9, 7.2, 0.7)):
        cyl(c, 0, 0, z0, z1, r, 'foliage', 7, r2=0.0)
    col(c, 0.5, 0.5, 3.0)


@kit('shared', 'bush', role='plant', fp=(1.4, 1.4))
def _bush(c):
    for i, (x, y, z, r) in enumerate([(0, 0, 0.45, 0.55), (0.45, 0.1, 0.38, 0.4), (-0.4, -0.1, 0.4, 0.42), (0.05, -0.4, 0.35, 0.35)]):
        sphere(c, x, y, z, r, r, r * 0.85, 'foliage', seg=7, rings=4, jit=0.12, seed=i)
    for i in range(4):
        blob(c, -0.4 + 0.27 * i, -0.45 + 0.2 * (i % 2), 0.78, 0.07, ('flower_b', 'flower_a')[i % 2])
    col(c, 1.3, 1.3, 0.9)


@kit('shared', 'hedge_section', fp=(2.0, 0.8))
def _hedge(c):
    bx(c, -1, 1, -0.35, 0.35, 0, 0.85, 'foliage')
    for i in range(4):
        sphere(c, -0.75 + 0.5 * i, 0, 0.9, 0.24, 0.3, 0.2, 'foliage', seg=6, rings=3)
    col(c, 2.0, 0.7, 1.0)


@kit('shared', 'flower_pot', fp=(0.6, 0.6))
def _pot(c):
    cyl(c, 0, 0, 0, 0.4, 0.2, 'brick', 8, r2=0.27, bev=True)
    cyl(c, 0, 0, 0.4, 0.45, 0.3, 'brick', 8)
    sphere(c, 0, 0, 0.62, 0.3, 0.3, 0.22, 'foliage', seg=7, rings=3)
    for k, mm in enumerate(('flower_a', 'flower_b', 'flower_c', 'flower_a')):
        a = k * pi / 2
        blob(c, 0.14 * cos(a), 0.14 * sin(a), 0.82, 0.07, mm)
    col(c, 0.55, 0.55, 0.6)


@kit('shared', 'planter_box', fp=(1.3, 0.5))
def _planter(c):
    bx(c, -0.6, 0.6, -0.22, 0.22, 0, 0.4, 'wood_light', bev=True)
    bx(c, -0.62, 0.62, -0.24, 0.24, 0.32, 0.38, 'timber')
    for i in range(5):
        blob(c, -0.48 + 0.24 * i, 0, 0.55, 0.15, 'foliage')
        blob(c, -0.48 + 0.24 * i, -0.04, 0.7, 0.09, ('flower_a', 'flower_b', 'flower_c')[i % 3])
    col(c, 1.25, 0.45, 0.6)


@kit('shared', 'hanging_basket', fp=(0.5, 0.9), attach=True)
def _hbasket(c):
    bx(c, -0.07, 0.07, -0.04, 0, 0, 0.55, 'metal', skip=(5,))
    basket_geo(c, 0, 0.05)


@kit('shared', 'window_flower_box', fp=(1.1, 0.4), attach=True)
def _wfb(c):
    flower_box(c, 0, 0, 1.0)


@kit('shared', 'vine_panel', fp=(2.0, 0.4), attach=True)
def _vine(c):
    vine_geo(c, 2.0, 2.5, 6, 7)


@kit('shared', 'drainpipe', fp=(0.2, 0.5), attach=True)
def _drain(c):
    drainpipe_geo(c, 3.0)


@kit('shared', 'barrel', fp=(0.9, 0.9))
def _barrel(c):
    cyl(c, 0, 0, 0, 0.3, 0.34, 'wood_light', 8, r2=0.42)
    cyl(c, 0, 0, 0.3, 0.6, 0.42, 'wood_light', 8, r2=0.42)
    cyl(c, 0, 0, 0.6, 0.9, 0.42, 'wood_light', 8, r2=0.34)
    for z in (0.12, 0.45, 0.78):
        cyl(c, 0, 0, z, z + 0.06, 0.44 if z == 0.45 else 0.4, 'metal', 8)
    col(c, 0.9, 0.9, 0.9)


@kit('shared', 'crate_stack', fp=(1.4, 1.2))
def _crates(c):
    bx(c, -0.7, 0.1, -0.5, 0.3, 0, 0.7, 'wood_light', bev=True)
    bx(c, 0.0, 0.7, -0.1, 0.55, 0, 0.55, 'wood_light', bev=True)
    bx(c, -0.55, 0.0, -0.35, 0.15, 0.7, 1.15, 'wood_light', bev=True)
    for (a, b, d, e, h) in ((-0.7, 0.1, -0.5, 0.3, 0.7), (0.0, 0.7, -0.1, 0.55, 0.55)):
        bx(c, a - 0.02, b + 0.02, d - 0.02, e + 0.02, h * 0.45, h * 0.55, 'timber')
    blob(c, 0.35, 0.2, 0.7, 0.18, 'flower_a')
    col(c, 1.4, 1.0, 1.15)


@kit('shared', 'bench_iron', fp=(1.9, 0.6))
def _bench(c):
    for i in range(4):
        bx(c, -0.9, 0.9, -0.25 + i * 0.13, -0.25 + i * 0.13 + 0.1, 0.45, 0.5, 'wood_light')
    for i in range(3):
        bx(c, -0.9, 0.9, 0.27, 0.31, 0.65 + i * 0.14, 0.75 + i * 0.14, 'wood_light')
    for s in (-0.82, 0.82):
        obox(c, (s, -0.22, 0), (s, -0.22, 0.45), 0.05, 0.05, 'metal')
        obox(c, (s, 0.26, 0), (s, 0.3, 0.95), 0.05, 0.05, 'metal')
        obox(c, (s, -0.25, 0.55), (s, 0.3, 0.7), 0.04, 0.04, 'metal')
        bx(c, s - 0.03, s + 0.03, -0.3, 0.3, 0.42, 0.45, 'metal')
    col(c, 1.9, 0.6, 0.95)


@kit('shared', 'cafe_table', fp=(0.9, 0.9))
def _ctable(c):
    cyl(c, 0, 0, 0.7, 0.75, 0.45, 'wood_light', 10, bev=True)
    cyl(c, 0, 0, 0.05, 0.7, 0.04, 'metal', 6)
    for k in range(3):
        a = k * 2 * pi / 3
        obox(c, (0, 0, 0.08), (0.32 * cos(a), 0.32 * sin(a), 0.0), 0.05, 0.04, 'metal')
    col(c, 0.9, 0.9, 0.78)


@kit('shared', 'cafe_chair', fp=(0.5, 0.5))
def _cchair(c):
    bx(c, -0.22, 0.22, -0.22, 0.22, 0.44, 0.48, 'wood_light')
    for sx in (-0.2, 0.2):
        obox(c, (sx, -0.2, 0.0), (sx, -0.2, 0.44), 0.04, 0.04, 'metal')
        obox(c, (sx, 0.2, 0.0), (sx, 0.24, 0.9), 0.04, 0.04, 'metal')
    for i in range(3):
        bx(c, -0.22, 0.22, 0.2, 0.24, 0.58 + i * 0.12, 0.64 + i * 0.12, 'wood_light')
    col(c, 0.5, 0.5, 0.9)


@kit('shared', 'bicycle', fp=(0.5, 1.8))
def _bike(c):
    for y in (-0.6, 0.6):
        tube(c, 0, y, 0.34, 0.34, 0.3, 0.05, 'metal', seg=10, axis='x')
        obox(c, (0, y, 0.0), (0, y, 0.68), 0.015, 0.015, 'metal')
    obox(c, (0, 0.6, 0.34), (0, 0.05, 0.62), 0.04, 0.04, 'metal')
    obox(c, (0, 0.05, 0.62), (0, -0.45, 0.72), 0.04, 0.04, 'metal')
    obox(c, (0, 0.6, 0.34), (0, 0.15, 0.2), 0.04, 0.04, 'metal')
    obox(c, (0, 0.15, 0.2), (0, 0.05, 0.62), 0.04, 0.04, 'metal')
    obox(c, (0, -0.45, 0.72), (0, -0.6, 0.34), 0.04, 0.04, 'metal')
    bx(c, -0.3, 0.3, -0.5, -0.46, 0.76, 0.8, 'metal')
    bx(c, -0.07, 0.07, 0.0, 0.3, 0.64, 0.7, 'cloth')
    bx(c, -0.15, 0.15, -0.95, -0.7, 0.55, 0.8, 'wood_light')
    col(c, 0.5, 1.8, 0.95)


@kit('shared', 'market_stall', fp=(3.0, 2.0))
def _stall(c):
    for sx in (-1.4, 1.4):
        for sy in (-0.85, 0.85):
            bx(c, sx - 0.06, sx + 0.06, sy - 0.06, sy + 0.06, 0, 2.3, 'timber')
    bx(c, -1.5, 1.5, -0.95, -0.35, 0, 0.95, 'wood_light', bev=True)
    bx(c, -1.45, 1.45, 0.8, 0.9, 0.3, 2.2, 'wood_light')
    for i in range(8):
        x = -1.5 + 3.0 * (i + 0.5) / 8
        obox(c, (x, 0.95, 2.45), (x, -1.15, 2.15), 3.0 / 8, 0.07, 'cloth' if i % 2 == 0 else 'trim', up=(1, 0, 0))
    for i in range(4):
        blob(c, -1.0 + 0.65 * i, -0.65, 1.1, 0.17, ('flower_a', 'foliage', 'flower_b', 'flower_a')[i])
    col(c, 3.0, 0.7, 1.0, cy=-0.65)
    col(c, 3.0, 0.2, 2.4, cy=0.85)


@kit('shared', 'cart', fp=(1.2, 2.4))
def _cart(c):
    bx(c, -0.55, 0.55, -0.7, 0.7, 0.4, 0.5, 'wood_light', bev=True)
    for s in (-0.55, 0.55):
        bx(c, s - 0.04, s + 0.04, -0.7, 0.7, 0.5, 0.95, 'wood_light')
    for s in (-0.7, 0.7):
        bx(c, -0.55, 0.55, s - 0.04, s + 0.04, 0.5, 0.95, 'wood_light')
    for x in (-0.62, 0.62):
        tube(c, x, 0.1, 0.38, 0.38, 0.3, 0.07, 'timber', seg=10, axis='x')
    for s in (-0.4, 0.4):
        obox(c, (s, -0.7, 0.45), (s * 0.9, -1.2, 0.3), 0.06, 0.06, 'wood_light')
    sphere(c, 0, 0, 0.72, 0.5, 0.6, 0.3, 'wood_light', seg=6, rings=3)
    col(c, 1.3, 1.5, 0.95, cy=0.1)


@kit('shared', 'well', fp=(2.0, 2.0))
def _well(c):
    tube(c, 0, 0, 0.45, 0.95, 0.65, 0.9, 'stone', seg=10, bev=True)
    for s in (-0.8, 0.8):
        bx(c, s - 0.07, s + 0.07, -0.07, 0.07, 0.9, 2.5, 'timber')
    obox(c, (-0.9, 0, 2.2), (0.9, 0, 2.2), 0.1, 0.1, 'timber')
    gable(c, -1.0, 1.0, -0.5, 0.5, 2.5, 0.6, 'x', 0.15, 0.25, ridge=False)
    cyl(c, 0.2, 0, 1.6, 1.9, 0.12, 'wood_light', 6)
    col(c, 1.9, 1.9, 1.0)


@kit('shared', 'fountain', fp=(4.0, 4.0))
def _fountain(c):
    tube(c, 0, 0, 0.35, 2.0, 1.72, 0.7, 'stone', seg=16, bev=True)
    tube(c, 0, 0, 0.74, 2.1, 1.65, 0.08, 'stone', seg=16)
    cyl(c, 0, 0, 0.0, 0.08, 1.75, 'stone', 16)
    cyl(c, 0, 0, 0.08, 0.52, 1.72, 'water', 16)
    cyl(c, 0, 0, 0.08, 1.05, 0.4, 'stone', 8, r2=0.3)
    cyl(c, 0, 0, 1.05, 1.3, 0.8, 'stone', 12, r2=0.3)
    cyl(c, 0, 0, 1.3, 1.34, 0.72, 'water', 12)
    cyl(c, 0, 0, 1.3, 2.1, 0.16, 'stone', 8)
    cyl(c, 0, 0, 2.1, 2.3, 0.5, 'stone', 10, r2=0.2)
    cyl(c, 0, 0, 2.3, 2.34, 0.44, 'water', 10)
    cyl(c, 0, 0, 2.3, 2.75, 0.1, 'stone', 6)
    blob(c, 0, 0, 2.85, 0.18, 'gilt')
    for k in range(4):
        a = k * pi / 2 + pi / 4
        blob(c, 1.78 * cos(a), 1.78 * sin(a), 0.84, 0.14, 'gilt')
    col(c, 3.9, 3.9, 1.0)


@kit('shared', 'signpost', fp=(0.5, 0.5))
def _signpost(c):
    cyl(c, 0, 0, 0, 2.6, 0.07, 'timber', 6)
    blob(c, 0, 0, 2.7, 0.12, 'gilt')
    for z, rot in ((2.25, 8), (1.8, -10)):
        with at(c, (0, 0, z), rot):
            poly(c, [(0.05, 0), (0.95, 0), (1.15, 0.17), (0.95, 0.34), (0.05, 0.34)], -0.04, 0.04, 'sign')
    col(c, 0.3, 0.3, 2.6)


@kit('shared', 'stone_wall_section', fp=(2.0, 0.55))
def _swall(c):
    bx(c, -1, 1, -0.25, 0.25, 0, 1.0, 'stone')
    bx(c, -1, 1, -0.31, 0.31, 1.0, 1.12, 'stone')
    for i in range(3):
        for s in (-1, 1):
            bx(c, -0.85 + i * 0.6, -0.4 + i * 0.6, s * 0.25 - (0.03 if s < 0 else 0), s * 0.25 + (0.03 if s > 0 else 0),
               0.15 + (i % 2) * 0.35, 0.5 + (i % 2) * 0.35, 'stone')
    col(c, 2.0, 0.6, 1.12)


@kit('shared', 'iron_railing_section', fp=(2.0, 0.15))
def _rail(c):
    for s in (-1, 1):
        bx(c, s * 1.0 - (0.06 if s > 0 else 0.0), s * 1.0 + (0.0 if s > 0 else 0.06), -0.05, 0.05, 0, 1.05, 'metal')
        blob(c, s * 0.92, 0, 1.1, 0.07, 'metal')
    bx(c, -1, 1, -0.03, 0.03, 0.95, 1.01, 'metal')
    bx(c, -1, 1, -0.03, 0.03, 0.12, 0.17, 'metal')
    for i in range(7):
        bx(c, -0.8 + i * 0.267 - 0.015, -0.8 + i * 0.267 + 0.015, -0.015, 0.015, 0.17, 0.95, 'metal')
    col(c, 2.0, 0.15, 1.05)


@kit('shared', 'stoop_steps', fp=(1.6, 1.05))
def _stoop(c):
    for i in range(3):                       # highest step against the wall (+Y), lowest at the front (-Y)
        h = 0.15 * (3 - i)
        y0 = -0.525 + i * 0.35
        bx(c, -0.8, 0.8, y0, 0.525, 0, h, 'stone', bev=True)
        col(c, 1.6, 0.525 - y0, h, cy=(y0 + 0.525) / 2)


@kit('shared', 'fence_section', fp=(2.0, 0.15))
def _fence(c):
    for s in (-1, 1):
        bx(c, s * 1.0 - (0.05 if s > 0 else 0.0), s * 1.0 + (0.0 if s > 0 else 0.05), -0.05, 0.05, 0, 1.1, 'timber')
    for z in (0.3, 0.75):
        bx(c, -1, 1, 0.04, 0.09, z, z + 0.08, 'timber')
    for i in range(8):
        x = -0.875 + i * 0.25
        poly(c, [(x - 0.07, 0), (x + 0.07, 0), (x + 0.07, 0.9), (x, 1.0), (x - 0.07, 0.9)], -0.04, 0.0, 'wood_light')
    col(c, 2.0, 0.15, 1.1)


@kit('shared', 'rock_a', role='rock', fp=(1.2, 1.2))
def _rock_a(c):
    rock(c, 0, 0, 0.6, 1)
    col(c, 1.1, 1.0, 0.5)


@kit('shared', 'rock_b', role='rock', fp=(1.8, 1.6))
def _rock_b(c):
    rock(c, 0, 0, 0.8, 2)
    rock(c, 0.6, 0.5, 0.45, 3)
    col(c, 1.8, 1.6, 0.8)


@kit('shared', 'rock_c', role='rock', fp=(0.7, 0.7))
def _rock_c(c):
    rock(c, 0, 0, 0.35, 4)
    col(c, 0.6, 0.55, 0.3)


@kit('shared', 'grass_tuft', role='plant', fp=(0.5, 0.5))
def _tuft(c):
    for i in range(7):
        a = i * 2 * pi / 7
        x, y = 0.12 * cos(a), 0.12 * sin(a)
        with at(c, (x, y, 0), math.degrees(a)):
            poly(c, [(-0.04, 0), (0.04, 0), (0.0, 0.3 + 0.1 * (i % 3))], -0.01, 0.01, 'foliage')


@kit('shared', 'quay_wall_section', fp=(2.0, 0.9))
def _quay(c):
    bx(c, -1, 1, -0.35, 0.35, 0, 0.75, 'stone')
    bx(c, -1, 1, -0.45, 0.45, 0.75, 0.9, 'stone')
    for i in range(2):
        bx(c, -0.8 + i * 0.9, -0.2 + i * 0.9, -0.38, -0.35, 0.1, 0.5, 'stone')
    cyl(c, 0.0, -0.4, 0.5, 0.52, 0.1, 'metal', 6)
    col(c, 2.0, 0.9, 0.9)


@kit('shared', 'bridge_flat', fp=(4.0, 2.4))
def _bridge(c):                                  # length along X, width along Y
    c.extras['walkable'] = 1                     # flat walkable deck: colliders only on the parapets
    bx(c, -2, 2, -1.2, 1.2, 0, 0.12, 'stone')
    for s in (-1, 1):
        y = s * 1.0
        bx(c, -2, 2, y - 0.2, y + 0.2, 0.12, 0.62, 'stone', bev=True)
        bx(c, -2, 2, y - 0.26, y + 0.26, 0.62, 0.74, 'stone')
        poly(c, arcpts(0.8, 0, 0.12, 0, pi, 6), y + s * 0.205 - 0.005, y + s * 0.205 + 0.005, 'timber')
        col(c, 4.0, 0.52, 0.74, cy=y)


@kit('shared', 'pier_section', role='pier', fp=(1.6, 2.0))
def _pier(c):                                    # length along Y (tile at y = +-1), width along X
    for i in range(8):
        y0 = -1.0 + i * 0.25
        bx(c, -0.8, 0.8, y0, y0 + 0.23, 0.42, 0.5, 'wood_light')
    for x in (-0.6, 0.6):
        bx(c, x - 0.06, x + 0.06, -1.0, 1.0, 0.34, 0.42, 'timber')
    for x in (-0.7, 0.7):
        cyl(c, x, 0, 0.0, 0.62, 0.09, 'timber', 6)


@kit('shared', 'pier_end', role='pier', fp=(1.6, 2.0))
def _pier_end(c):
    for i in range(8):
        y0 = -1.0 + i * 0.25
        bx(c, -0.8, 0.8, y0, y0 + 0.23, 0.42, 0.5, 'wood_light')
    bx(c, -0.8, 0.8, -1.04, -0.98, 0.34, 0.5, 'timber')
    for x in (-0.6, 0.6):
        bx(c, x - 0.06, x + 0.06, -1.0, 1.0, 0.34, 0.42, 'timber')
    for x in (-0.7, 0.7):
        cyl(c, x, -0.8, 0.0, 0.62, 0.09, 'timber', 6)
        cyl(c, x, 0.8, 0.0, 0.62, 0.09, 'timber', 6)
        cyl(c, x, -0.85, 0.5, 0.82, 0.12, 'metal', 6)
        col(c, 0.3, 0.3, 0.82, cx=x, cy=-0.85)


@kit('shared', 'bollard', fp=(0.4, 0.4))
def _bollard(c):
    cyl(c, 0, 0, 0, 0.55, 0.14, 'metal', 8, r2=0.12)
    cyl(c, 0, 0, 0.55, 0.62, 0.18, 'metal', 8)
    col(c, 0.3, 0.3, 0.62)


@kit('shared', 'rowboat', role='boat', fp=(1.1, 2.4))
def _boat(c):
    outer = [(0, -1.2), (0.36, -0.85), (0.52, -0.3), (0.52, 0.45), (0.38, 0.95), (0.28, 1.2),
             (-0.28, 1.2), (-0.38, 0.95), (-0.52, 0.45), (-0.52, -0.3), (-0.36, -0.85)]
    inner = [(x * 0.82, y * 0.86) for x, y in outer]
    ringprism(c, outer, inner, 0.0, 0.5, 'door', 'wood_light', 'trim')
    polyz(c, inner, 0.0, 0.12, 'wood_light')
    for y in (-0.35, 0.4):
        bx(c, -0.45, 0.45, y, y + 0.22, 0.28, 0.34, 'wood_light')
    for s in (-1, 1):
        obox(c, (s * 0.35, 0.1, 0.5), (s * 0.9, -0.1, 0.36), 0.04, 0.04, 'metal')
        obox(c, (s * 0.5, 0.0, 0.52), (s * 1.0, -0.85, 0.38), 0.05, 0.05, 'wood_light')
        bx(c, s * 0.95 - 0.07, s * 0.95 + 0.07, -1.25, -0.7, 0.3, 0.4, 'wood_light')
    col(c, 1.1, 2.4, 0.5)


# =====================================================================
# GERMAN KIT  (kit_german.glb)  +  ROW TWINS (kit_german_rows.glb)
# =====================================================================
def side_skin(c, hw, yf, hd, z0, z1, timber, SK=0.06, belt='timber'):
    """Row houses: a 6 cm relief skin on each side wall (timber frame + plaster panels, or plaster + belt),
    ending exactly at x = +-hw so neighbours touch with no overlap and the bounding width is exact."""
    t = 0.14
    for s in (-1, 1):
        x0, x1 = sorted((s * (hw - SK), s * hw))
        sk = (0, 1, 4) if s > 0 else (0, 1, 3)           # bottom, top and the inner face are hidden
        if timber:
            bx(c, x0, x1, yf, hd, z0, z0 + t, 'timber', skip=sk)
            bx(c, x0, x1, yf, hd, z1 - t, z1, belt, skip=sk)
            ys = [yf, (yf + hd) / 2 - t / 2, hd - t]
            for y in ys:
                bx(c, x0, x1, y, y + t, z0 + t, z1 - t, 'timber', skip=sk)
            for a, b in ((ys[0] + t, ys[1]), (ys[1] + t, ys[2])):
                bx(c, x0, x1, a, b, z0 + t, z1 - t, 'wall', skip=sk)
        else:
            bx(c, x0, x1, yf, hd, z0, z1 - t, 'wall', skip=sk)
            bx(c, x0, x1, yf, hd, z1 - t, z1, belt, skip=sk)


def std_house(c, W, D, floors, jetty=0.0, roof='y', rise=2.4, ov=0.7, oe=0.35, mats=None, tim=None,
              door_u=0.0, door_arch=False, door_frame='trim', fw=None, shut=True, boxes=True,
              fm='trim', gmat='wall', raf=False, PL=0.45, passage=False, row=False):
    """Generic storybook house: plinth, floors (optional jetty), half-timber/plaster facades, windows,
    door, tiled gable roof, optional exposed rafters. row=True makes a terrace-ready twin: flush sides
    (no side roof/jetty overhang), plain side walls, one footprint collider.
    fw = per-floor window positions (u) on the FRONT; [] = none; None = default pair."""
    hw, hd = W / 2, D / 2
    if row:
        if roof == 'y':
            ov = 0.0          # slopes face the sides -> no side eaves
        else:
            oe = 0.0          # ridge along X -> no overhang at the X ends
    SK = 0.06 if row else 0.0
    n = len(floors)
    mats = mats or ['wall'] * n
    tim = tim or [True] * n
    zs = [PL]
    for h in floors:
        zs.append(zs[-1] + h)
    zb = zs[-1]
    lite = c.lod >= 1
    if PL > 0:
        px = 0.0 if row else 0.06
        bx(c, -hw - px, hw + px, -hd - 0.06, hd + 0.06, 0, PL, 'stone', bev=True)
    for i, h in enumerate(floors):
        if i == 0 and passage:
            continue
        yf = -hd - (jetty if i >= 1 else 0.0)
        bx(c, -hw + SK, hw - SK, yf, hd, zs[i], zs[i + 1], mats[i], bev=True)
        if row:
            side_skin(c, hw, yf, hd, zs[i], zs[i + 1], tim[i])
    if jetty > 0 and n > 1:
        bx(c, -hw, hw, -hd - jetty, -hd, zs[1] - 0.22, zs[1], 'timber')
        for x in (-hw + 0.3, -hw / 3, hw / 3, hw - 0.3):
            obox(c, (x, -hd, zs[1] - 0.9), (x, -hd - jetty + 0.05, zs[1] - 0.22), 0.16, 0.16, 'timber')
    for face, wd in (('F', W), ('B', W), ('L', D), ('R', D)):
        if row and face in 'LR':
            continue
        for i, h in enumerate(floors):
            off = jetty if (face == 'F' and i >= 1) else 0.0
            wz = (h - 1.25) / 2 + 0.1
            if face == 'F':
                us = fw[i] if (fw and i < len(fw) and fw[i] is not None) else [-0.3 * W, 0.3 * W]
            elif face == 'B':
                us = [-0.25 * wd, 0.25 * wd]
            else:
                us = [0.0] if lite else [-0.22 * wd, 0.22 * wd]
            with on(c, face, 0, zs[i], W, D, off):
                if passage and i == 0:
                    pass
                elif tim[i]:
                    htimber(c, wd, h, posts=max(3, int(wd / 1.8) + 1) if face in 'FB' else 3,
                            brace=(face == 'F' or not lite))
                else:
                    bx(c, -wd / 2 - (0.0 if row else 0.04), wd / 2 + (0.0 if row else 0.04), -0.08, 0, h - 0.14, h - 0.02,
                       'trim', skip=(5,))
                for u in us:
                    if face == 'F':
                        window(c, u, wz, shut=shut, box=(boxes and i < 2 and not lite), fm=fm)
                    else:
                        window(c, u, wz, w=0.9, h=1.2, shut=False, fm=fm, cross=False)
    with on(c, 'F', door_u, PL, W, D):
        door_geo(c, 0, 1.2, 2.2, door_arch, door_frame)
    yf0 = -hd - (jetty if n >= 2 else 0.0)
    gable(c, -hw, hw, yf0, hd, zb, rise, roof, ov, oe, 'roof', gmat, 'timber')
    if roof == 'y':
        with at(c, (0, yf0 - oe, zb)):
            gable_deco(c, hw, rise, lite)
    elif raf and jetty == 0:
        for fc in ('F', 'B'):
            rafters(c, fc, W, D, zb, rise, ov, max(5, int(W / 0.8)))
    if row:
        col(c, W, D, zb + rise)                                       # exactly the footprint
    else:
        col(c, W, D + jetty, zb + rise, cy=-jetty / 2)
    return dict(zs=zs, zb=zb, rise=rise, W=W, D=D, PL=PL)


def front_dress(c, r, du, row=False):
    """Bracket lantern + hanging basket (+ drainpipe on detached houses)."""
    W, D = r['W'], r['D']
    lx, bxx = du + 1.45, du - 1.45
    if row:                                   # keep everything inside the footprint width
        lx, bxx = min(lx, W / 2 - 0.25), max(bxx, -W / 2 + 0.25)
    with on(c, 'F', 0, 0, W, D):
        bracket_lantern(c, lx, 2.55)
        basket_geo(c, bxx, 2.4)
    if not row:
        with on(c, 'R', -D / 2 + 0.3, 0, W, D):
            drainpipe_geo(c, r['zb'] - 0.2)


def _ha(c, row):
    r = std_house(c, 7, 6, [2.6, 2.4], jetty=0.5, roof='y', rise=2.4, row=row)
    front_dress(c, r, 0.0, row)
    chimney(c, 2.0, 1.2, r['zb'], r['zb'] + r['rise'] + 0.7)


def _hb(c, row):
    r = std_house(c, 6, 6, [2.2, 2.0, 1.9], jetty=0.35, roof='y', rise=1.8, ov=0.6,
                  tim=[False, True, True], row=row)
    if not row:                                # a dormer on a side slope would touch the neighbour
        dormer(c, 'R', 0.0, r['zb'], r['rise'], 3.0, 6, 6, e=0.8)
    front_dress(c, r, 0.0, row)
    chimney(c, -1.5, -0.5, r['zb'], r['zb'] + r['rise'] + 0.8)


def _hc(c, row):
    r = std_house(c, 8, 6, [3.0, 2.6], roof='x', rise=2.4, ov=1.0, raf=True, door_u=2.9,
                  fw=[[], [-2.4, 0.0, 2.4]], row=row)
    with on(c, 'F', 0, r['PL'], 8, 6):
        window(c, -1.2, 0.45, w=2.6, h=1.6, lit=True, shut=False, cross=True)
        awning(c, -1.2, r['PL'] + 2.35, 3.4)
    for u in (-2.4, 2.4):
        dormer(c, 'F', u, r['zb'], r['rise'], 3.0, 8, 6)
    front_dress(c, r, 2.9, row)
    chimney(c, -2.6, 1.0, r['zb'], r['zb'] + r['rise'] + 0.6)


def oriel(c, u, z0, W, D, h=1.9):
    """Projecting three-sided bay window on the front (wall frame)."""
    with on(c, 'F', u, 0, W, D):
        polyz(c, [(-1.0, 0), (1.0, 0), (0.7, -0.75), (-0.7, -0.75)], z0, z0 + h, 'wall', True)
        for s in (-0.8, 0.8):
            obox(c, (s, 0, z0 - 0.6), (s * 0.8, -0.65, z0), 0.14, 0.14, 'timber')
        with at(c, (0, -0.75, z0)):
            window(c, 0, 0.45, w=0.8, h=1.0, shut=False, cross=True)
        polyz(c, [(-1.1, 0.05), (1.1, 0.05), (0.8, -0.85), (-0.8, -0.85)], z0 + h, z0 + h + 0.16, 'roof', True)
        blob(c, 0, -0.4, z0 + h + 0.3, 0.14, 'gilt')


def _hd(c, row):
    r = std_house(c, 7, 6, [2.9, 2.5], roof='y', rise=2.8, mats=['stone', 'wall'], tim=[False, True],
                  door_u=-1.3, door_arch=True, door_frame='stone', fw=[[1.9], [-1.9]], row=row)
    oriel(c, 1.8, r['zs'][1] + 0.35, 7, 6)
    front_dress(c, r, -1.3, row)
    chimney(c, -2.0, 1.0, r['zb'], r['zb'] + r['rise'] + 0.7)


def _he(c, row):
    r = std_house(c, 7, 6, [2.8, 2.5], roof='x', rise=2.2, ov=0.9, raf=True, tim=[False, False],
                  door_arch=True, fw=[[-2.2, 2.2], [-2.2, 0.0, 2.2]], row=row)
    if not row:
        with on(c, 'R', 0, 0.5, 7, 6):                                # climbing vine on a side wall
            vine_geo(c, 4.0, 5.0, 5, 6)
    front_dress(c, r, 0.0, row)
    chimney(c, 2.2, 0.8, r['zb'], r['zb'] + r['rise'] + 0.6)


def _hf(c, row):
    r = std_house(c, 5, 6, [3.0, 2.6], roof='y', rise=3.2, ov=0.5, oe=0.3, mats=['brick', 'brick'],
                  tim=[False, False], gmat='brick', fw=[[], [0.0]], door_u=1.2, row=row)
    with on(c, 'F', -1.0, r['PL'] + 0.5, 5, 6):                       # lit arched shop window
        poly(c, [(-0.6, 0), (0.6, 0)] + arcpts(0.6, 0, 1.1, 0, pi, 6), -0.05, 0, 'glass_glow')
        archframe(c, 0.6, 0.16, 1.1, -0.13, 0, 'trim', bev=True)
        bx(c, -0.02, 0.02, -0.09, 0, 0, 1.7, 'trim', skip=(5,))
        bx(c, -0.85, 0.85, -0.2, 0, -0.1, 0.0, 'stone', skip=(5,))
    front_dress(c, r, 1.2, row)
    chimney(c, 1.0, 1.5, r['zb'], r['zb'] + r['rise'] + 0.5)


def reg_house(name, fp, fn):
    """Register the detached house (kit_german) and its terrace twin (kit_german_rows)."""
    kit('german', name, 'house', fp)(lambda c: fn(c, False))
    kit('german_rows', name + '_row', 'house', fp)(lambda c: fn(c, True))


for _n, _fp, _fn in (('house_fachwerk_a', (7, 6), _ha), ('house_fachwerk_b', (6, 6), _hb),
                     ('house_fachwerk_c', (8, 6), _hc), ('house_stone_d', (7, 6), _hd),
                     ('house_pastel_e', (7, 6), _he), ('house_brick_f', (5, 6), _hf)):
    reg_house(_n, _fp, _fn)


@kit('german_rows', 'house_cottage_row', 'house', (6, 5))
def _cottage_row(c):
    """Low cottage: about 1.5 floors, 5 m to the eaves, two roof dormers."""
    r = std_house(c, 6, 5, [2.6, 1.95], roof='x', rise=2.0, ov=0.9, raf=True, door_u=1.3, tim=[False, True],
                  fw=[[-1.5], [-1.9, 1.9]], row=True)
    for u in (-1.6, 1.6):
        dormer(c, 'F', u, r['zb'], r['rise'], 2.5, 6, 5, e=0.7, wd=1.3)
    front_dress(c, r, 1.3, True)
    chimney(c, -1.8, 0.8, r['zb'], r['zb'] + r['rise'] + 0.6)


@kit('german_rows', 'house_arch_row', 'house', (5, 6))
def _arch_row(c):
    """Narrow three-storey row house with an arched stone doorway and a small stoop."""
    r = std_house(c, 5, 6, [2.8, 2.5, 2.2], roof='y', rise=2.6, ov=0.0, mats=['stone', 'wall', 'wall'],
                  tim=[False, True, True], door_arch=True, door_frame='stone', fw=[[-1.5, 1.5], [-1.4, 1.4], [0.0]],
                  row=True)
    with on(c, 'F', 0, 0, 5, 6):                                      # three-step stoop (rise 0.45)
        for i in range(3):
            bx(c, -0.9, 0.9, -0.3 * (3 - i), 0, 0, 0.15 * (i + 1), 'stone', bev=True, skip=(5,))
    front_dress(c, r, 0.0, True)
    chimney(c, 1.2, 1.0, r['zb'], r['zb'] + r['rise'] + 0.7)


@kit('german', 'house_corner_g', 'house', (8, 8))
def _house_g(c):
    c.tile = 1.4                                                     # slightly coarser tile courses keep this one inside budget at full detail
    PL, fl = 0.45, [2.8, 2.5]
    zs = [PL, PL + fl[0], PL + fl[0] + fl[1]]
    zb, rise = zs[2], 2.0
    lite = c.lod >= 1
    bx(c, -3.06, 3.66, -3.06, 0.66, 0, PL, 'stone', bev=True)
    bx(c, -3.06, 0.66, 0.54, 3.66, 0, PL, 'stone', bev=True)
    for i, h in enumerate(fl):                                       # two wings forming an L
        bx(c, -3.0, 3.6, -3.0, 0.6, zs[i], zs[i + 1], 'wall', bev=True)
        bx(c, -3.0, 0.6, 0.5, 3.6, zs[i], zs[i + 1], 'wall', bev=True)
    # (frame origin, rotation, wall width, window u per floor, door u or None)
    walls = [((0.3, -3.0), 0, 6.6, [[-1.2, 0.6], [-1.2, 0.6, 2.2]], 2.1),        # front facade (-Y)
             ((-3.0, 0.3), -90, 6.6, [[-0.4, 1.3], [-2.0, -0.4, 1.3]], -2.2)]    # left facade (-X)
    for (ox, oy), rot, wd, wl, du in walls:
        for i, h in enumerate(fl):
            with at(c, (ox, oy, zs[i]), rot):
                htimber(c, wd, h, posts=6, brace=True)
                for u in wl[i]:
                    window(c, u, (h - 1.25) / 2 + 0.1, box=(not lite and rot == 0), fm='trim')
        with at(c, (ox, oy, PL), rot):
            door_geo(c, du, 1.2, 2.2, True, 'stone')
        if rot == 0:                                                 # lantern + basket on the main facade only
            with at(c, (ox, oy, 0), rot):
                bracket_lantern(c, du + 1.4, 2.55)
                basket_geo(c, du - 1.4, 2.4)
        else:
            with at(c, (ox, oy, 0), rot):
                bracket_lantern(c, du + 1.4, 2.55)
    for ox, oy, rot in ((3.6, -1.2, 90), (-1.2, 3.6, 180), (2.1, 0.6, 180), (0.6, 2.1, 90)):
        for i, h in enumerate(fl):                                   # simpler back / inner walls
            with at(c, (ox, oy, zs[i]), rot):
                bx(c, -1.8, 1.8, -0.08, 0, h - 0.14, h - 0.02, 'timber', skip=(5,))
                window(c, 0, (h - 1.25) / 2 + 0.1, w=0.9, h=1.2, shut=False, cross=False)
    cyl(c, -3.0, -3.0, PL, zb + 0.3, 0.8, 'wall', 8, bev=True)       # corner turret
    cyl(c, -3.0, -3.0, zs[1] - 0.1, zs[1] + 0.08, 0.86, 'timber', 8)
    tiled_cone(c, -3.0, -3.0, zb + 0.3, zb + 2.9, 0.98, 8, 0.0, 'roof')
    blob(c, -3.0, -3.0, zb + 3.0, 0.15, 'gilt')
    for z in (PL + 0.5, zs[1] + 0.35):
        with at(c, (-3.0 - 0.8 * 0.7071, -3.0 - 0.8 * 0.7071, z), -45):
            window(c, 0, 0.3, w=0.55, h=1.0, shut=False, cross=False)
    gable(c, -3.0, 3.6, -3.0, 0.6, zb, rise, 'x', 0.6, 0.3)          # ridge along X over the front wing
    gable(c, -3.0, 0.6, -1.2 + 0.3, 3.6, zb, rise, 'y', 0.6, 0.3)    # side wing; front end hides in the main roof
    chimney(c, 1.8, -1.2, zb, zb + rise + 0.8)
    H = zb + rise
    col(c, 6.6, 3.6, H, cx=0.3, cy=-1.2)
    col(c, 3.6, 3.0, H, cx=-1.2, cy=2.1)
    col(c, 1.6, 1.6, zb + 0.3, cx=-3.0, cy=-3.0)


@kit('german', 'house_passage_h', 'house', (8, 6))
def _house_h(c):
    hw, hd, zg = 4.0, 3.0, 3.0
    for a, b in ((-hw, -1.2), (1.2, hw)):                            # blocks beside the passage
        bx(c, a, b, -hd, hd, 0, zg, 'wall', bev=True)
    poly(c, arcpts(1.2, 0, 1.4, pi, 0, 8) + [(1.2, zg), (-1.2, zg)], -hd, hd, 'wall')   # vault + spandrel
    bx(c, -1.2, 1.2, -hd, hd, 0, 0.03, 'stone')
    for y, rot in ((-hd, 0), (hd, 180)):
        with at(c, (0, y, 0), rot):
            archframe(c, 1.2, 0.28, 1.4, -0.15, 0, 'stone', bev=True)
            blob(c, 0, -0.12, 2.75, 0.17, 'gilt')
    r = std_house(c, 8, 6, [zg, 2.4], jetty=0.4, roof='x', rise=2.4, ov=0.9, PL=0.0, passage=True,
                  door_u=-2.9, fw=[[2.8], [-2.6, 0.0, 2.6]], tim=[False, True])
    front_dress(c, r, -2.9)
    chimney(c, 2.6, 1.0, r['zb'], r['zb'] + r['rise'] + 0.6)
    H = r['zb'] + r['rise']
    c.cols = []                                                      # replace the full box: keep the passage open
    col(c, 2.8, 6.0, H, cx=-2.6)
    col(c, 2.8, 6.0, H, cx=2.6)
    col(c, 2.4, 6.4, H - 2.6, cy=-0.2, z0=2.6)


@kit('german', 'gate_tower', 'landmark', (3.3, 3.3))
def _tower(c):
    bx(c, -1.5, 1.5, -1.5, 1.5, 0, 4.8, 'stone', bev=True)
    for z in (0.8, 1.9, 3.0, 4.1):                                   # quoins
        for sx in (-1, 1):
            for sy in (-1, 1):
                bx(c, sx * 1.5 - (0.0 if sx < 0 else 0.3) + (0.0 if sx > 0 else 0.0), sx * 1.5 + (0.3 if sx < 0 else 0.0),
                   sy * 1.5 - (0.0 if sy < 0 else 0.3), sy * 1.5 + (0.3 if sy < 0 else 0.0), z, z + 0.5, 'wall')
    bx(c, -1.65, 1.65, -1.65, 1.65, 4.8, 6.4, 'wall', bev=True)       # projecting upper storey
    bx(c, -1.7, 1.7, -1.7, 1.7, 4.65, 4.85, 'timber')
    for face in 'FBLR':
        with on(c, face, 0, 4.8, 3.3, 3.3, 0.15):
            htimber(c, 3.3, 1.6, posts=3, brace=(face == 'F' or c.lod < 1))
    with on(c, 'F', 0, 4.8, 3.3, 3.3, 0.15):                         # clock face
        poly(c, circle(0.62, 0, 0.8, 14), -0.1, 0, 'trim')
        poly(c, circle(0.5, 0, 0.8, 14), -0.14, -0.1, 'sign')
        obox(c, (0, -0.15, 0.8), (0.0, -0.15, 1.2), 0.06, 0.04, 'gilt', up=(0, 1, 0))
        obox(c, (0, -0.15, 0.8), (0.3, -0.15, 0.7), 0.06, 0.04, 'gilt', up=(0, 1, 0))
    with on(c, 'F', 0, 0, 3.0, 3.0):
        door_geo(c, 0, 1.4, 2.4, True, 'stone')
        for u in (-1.0, 1.0):
            bx(c, u - 0.05, u + 0.05, -0.05, 0, 2.6, 3.6, 'timber', skip=(5,))
        bracket_lantern(c, 1.2, 2.7)
    tiled_cone(c, 0, 0, 6.35, 9.0, 2.45, 4, pi / 4, 'roof')
    blob(c, 0, 0, 9.15, 0.17, 'gilt')
    col(c, 3.0, 3.0, 9.0)


@kit('german', 'entrance_german', 'entrance', (11, 8))
def _entrance(c):
    hw, hd, zg, zb, rise = 5.5, 4.0, 4.5, 6.2, 2.6
    lite = c.lod >= 1
    bx(c, -hw, hw, -hd, hd, 0, zg, 'wall', bev=True)
    bx(c, -hw, hw, -hd, hd, zg, zb, 'wall', bev=True)
    FY = -hd - 0.25                                                  # frontage face plane
    with at(c, (0, -hd, 0)):
        bx(c, -hw, hw, -0.25, 0, 0, zg, 'frontage', bev=True)
    with at(c, (0, FY, 0)):                                          # ---- ornate ground-floor frontage
        bx(c, -hw, hw, -0.08, 0, 0, 0.18, 'gilt', skip=(5,))
        for s in (-1, 1):
            with at(c, (s * 3.2, 0, 0)):                             # side arch: big glowing window
                bx(c, -1.4, 1.4, -0.1, 0, 0.18, 1.0, 'wood_light', skip=(5,))
                bx(c, -1.1, 1.1, -0.14, -0.1, 0.35, 0.85, 'timber', skip=(5,))
                poly(c, [(-1.25, 1.0), (1.25, 1.0)] + arcpts(1.25, 0, 2.1, 0, pi, 8), -0.05, 0, 'glass_glow')
                bx(c, -0.02, 0.02, -0.08, 0, 1.0, 3.3, 'gilt', skip=(5,))
                bx(c, -1.25, 1.25, -0.08, 0, 1.9, 1.96, 'gilt', skip=(5,))
                archframe(c, 1.25, 0.15, 2.1, -0.13, 0, 'gilt', bev=True)
            cx = s * 1.5                                             # pilaster column
            cyl(c, cx, -0.22, 0.3, 3.3, 0.2, 'gilt', 8)
            bx(c, cx - 0.28, cx + 0.28, -0.5, 0, 0.1, 0.3, 'gilt', skip=(5,))
            bx(c, cx - 0.3, cx + 0.3, -0.52, 0, 3.3, 3.5, 'gilt', skip=(5,))
            bx(c, min(s * 4.5, s * 5.5), max(s * 4.5, s * 5.5), -0.4, 0, 0, 3.6, 'frontage', bev=True)   # outer pier
            bx(c, min(s * 4.45, s * 5.55), max(s * 4.45, s * 5.55), -0.45, 0, 3.6, 3.75, 'gilt', skip=(5,))
            blob(c, s * 3.2, -0.12, 3.65, 0.16, 'gilt')
        archframe(c, 0.9, 0.16, 2.02, -0.16, 0, 'gilt', bev=True)    # centre arch around the door
        bx(c, -1.05, 1.05, -0.3, 0, 0, 0.12, 'stone', skip=(5,))
        for s in (-1, 1):
            blob(c, s * 0.55, -0.16, 3.3, 0.14, 'gilt')
        bx(c, -hw, hw, -0.3, 0, 3.6, 4.5, 'frontage', bev=True)      # fascia
        with special(c, 'Sign'):                                     # sign board 3.2 x 0.7, front face UV 0..1
            bx(c, -1.6, 1.6, -0.4, -0.3, 3.78, 4.48, 'sign')
        for (x0, x1, z0, z1) in ((-1.7, -1.6, 3.68, 4.58), (1.6, 1.7, 3.68, 4.58),
                                 (-1.7, 1.7, 4.48, 4.58), (-1.7, 1.7, 3.68, 3.78)):
            bx(c, x0, x1, -0.42, -0.3, z0, z1, 'gilt', skip=(5,))
        for x in (-3.2, 3.2, -4.6, 4.6):
            blob(c, x, -0.34, 4.05, 0.17, 'gilt')
        bx(c, -hw - 0.15, hw + 0.15, -0.62, 0, 4.5, 4.72, 'frontage', bev=True)    # cornice
        bx(c, -hw - 0.15, hw + 0.15, -0.64, -0.5, 4.72, 4.8, 'gilt')
        for s in (-1, 1):                                            # planters on the cornice
            bx(c, s * 4.0 - 0.65, s * 4.0 + 0.65, -0.55, -0.15, 4.8, 5.15, 'wood_light')
            for i in range(4):
                x = s * 4.0 - 0.45 + 0.3 * i
                blob(c, x, -0.35, 5.3, 0.17, 'foliage')
                blob(c, x, -0.37, 5.5, 0.09, ('flower_a', 'flower_b', 'flower_c', 'flower_b')[i])
            with at(c, (s * 5.0, -0.4, 0)):
                bracket_lantern(c, 0, 2.3)
        blob(c, 0, -0.35, 5.0, 0.3, 'gilt')
        for s in (-1, 1):
            blob(c, s * 0.45, -0.35, 4.95, 0.16, 'gilt')
        with special(c, 'Door'):                                     # double door 1.8 x 2.8, centred at x=0
            poly(c, [(-0.9, 0.12), (0.9, 0.12)] + arcpts(0.9, 0, 2.02, 0, pi, 8), -0.12, -0.02, 'door')
            bx(c, -0.02, 0.02, -0.15, -0.02, 0.12, 2.9, 'timber')
            for s in (-1, 1):
                x0, x1 = (0.1, 0.8) if s > 0 else (-0.8, -0.1)
                bx(c, x0, x1, -0.15, -0.12, 0.35, 1.3, 'wood_light')
                bx(c, x0, x1, -0.15, -0.12, 1.55, 2.1, 'glass_glow')
                bx(c, s * 0.13 - 0.02, s * 0.13 + 0.02, -0.18, -0.12, 0.95, 1.4, 'gilt')
    c.empties.append(('DoorMarker', (0.0, FY - 0.15 - 2.6, 0.0)))
    with at(c, (0, -hd, zg)):                                        # ---- upper floor facade (half-timbered)
        htimber(c, 11, zb - zg, posts=7, brace=True)
        for u in (-4.0, -2.0, 2.0, 4.0):
            window(c, u, 0.38, w=0.9, h=0.95, shut=True, box=(not lite))
    for face, wd in (('L', 8), ('R', 8), ('B', 11)):                 # sides + back: simpler but finished
        with on(c, face, 0, zg, 11, 8):
            htimber(c, wd, zb - zg, posts=4, brace=False)
        for u in ([-3.5, 0, 3.5] if wd > 9 else [-2.2, 2.2]):
            with on(c, face, u, 0, 11, 8):
                window(c, 0, 0.9, w=1.0, h=1.6, shut=False, cross=False)
            with on(c, face, u, zg, 11, 8):
                window(c, 0, 0.38, w=0.9, h=0.95, shut=False, cross=False)
    gable(c, -hw, hw, -hd, hd, zb, rise, 'x', 0.8, 0.4)              # main roof, ridge along X
    for s, rot in ((1, 90), (-1, -90)):
        with at(c, (s * (hw + 0.4), 0, zb), rot):
            gable_deco(c, hd, rise, lite)
    gable(c, -2.0, 2.0, -hd, -2.0, zb, 1.3, 'y', 0.5, 1.0)           # centre cross-gable
    with at(c, (0, -hd - 1.0, zb)):
        poly(c, circle(0.36, 0, 0.62, 12), -0.06, 0, 'glass_glow')   # round gable window
        tube(c, 0, -0.04, 0.62, 0.48, 0.35, 0.12, 'gilt', seg=12, axis='y')
        bx(c, -0.35, 0.35, -0.08, 0, 0.59, 0.65, 'timber', skip=(5,))
        bx(c, -0.03, 0.03, -0.08, 0, 0.27, 0.97, 'timber', skip=(5,))
        bx(c, -2.2, 2.2, -0.1, 0, 0, 0.16, 'timber', skip=(5,))
    dormer(c, 'F', 3.9, zb, rise, hd, 11, 8, e=0.8)
    chimney(c, -3.7, 1.0, zb, zb + rise * 0.75 + 1.0)
    chimney(c, 3.9, 1.8, zb, zb + rise * 0.55 + 1.0)
    bx(c, -4.64, -4.56, -hd - 1.05, -hd, 5.8, 5.86, 'metal')         # hanging book-shaped bracket sign
    obox(c, (-4.6, -hd, 5.35), (-4.6, -hd - 0.75, 5.83), 0.04, 0.04, 'metal')
    for y in (-hd - 0.45, -hd - 0.92):
        bx(c, -4.62, -4.58, y - 0.01, y + 0.01, 5.5, 5.83, 'metal')
    bx(c, -4.82, -4.38, -hd - 0.95, -hd - 0.35, 4.85, 5.5, 'door')    # cover
    bx(c, -4.78, -4.42, -hd - 0.98, -hd - 0.35, 4.89, 5.46, 'trim')   # page edge
    bx(c, -4.83, -4.37, -hd - 0.72, -hd - 0.66, 4.84, 5.51, 'gilt')   # spine band
    col(c, 11.0, 8.0, zb + rise)


# =====================================================================
# EAST ASIAN HILLSIDE KIT  --  helpers
# =====================================================================
def polyx(c, pts, x0, x1, m, bev=False):
    """Polygon given in (y, z), extruded along X from x0 to x1."""
    n = len(pts)
    V = [(x0, y, z) for y, z in pts] + [(x1, y, z) for y, z in pts]
    F = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    F += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    piece(c, V, F, m, bev)


def leaf(c, x, y, z, ang, length, wid, lean, mat):
    """Arching leaf blade (flat prism); `ang` turns it about Z so +X (the lean) points outward."""
    with at(c, (x, y, z), ang):
        poly(c, [(-wid / 2, 0), (wid / 2, 0), (wid * 0.4 + lean, length * 0.55), (lean, length),
                 (-wid * 0.4 + lean, length * 0.55)], -0.012, 0.012, mat)


def kgable(c, x0, x1, y0, y1, zb, rise, axis, ov, oe, me='wall', mu='timber', bow=0.10, up=0.18, S=3):
    """Gray-tile gable roof: stepped tile courses, slightly CURVED ridge (ends rise by `bow`), upturned eave
    corners (`up`), thick ridge cap with end tiles. Built as S lofted profile slices along the ridge."""
    sw = axis == 'x'
    a0, a1, b0, b1 = (y0, y1, x0, x1) if sw else (x0, x1, y0, y1)
    hs, am = (a1 - a0) / 2, (a0 + a1) / 2
    drop = ov * rise / hs
    xa, xb, ya, yb, zl, zr = a0 - ov, a1 + ov, b0 - oe, b1 + oe, zb - drop, zb + rise
    n = max(2, int(round(math.hypot(am - xa, zr - zl) / (0.35 * (1.5 if c.lod >= 1 else 1.0)))))
    dx, dz = (am - xa) / n, (zr - zl) / n
    left, us = [], []
    for k in range(n):
        left += [(xa + k * dx, zl + k * dz), (xa + k * dx, zl + k * dz + 0.06)]
        us += [1 - k / n, 1 - k / n]
    left.append((am, zr))
    us.append(0.0)
    prof = left + [(xa + xb - x, z) for x, z in reversed(left[:-1])]
    uu = us + list(reversed(us[:-1]))
    m = len(prof)
    P = (lambda a, b, z: (b, a, z)) if sw else (lambda a, b, z: (a, b, z))
    V, ridge_pts = [], []
    for s in range(S):
        t = s / (S - 1)
        e = (2 * t - 1) ** 2
        y = ya + (yb - ya) * t
        for (x, z), u in zip(prof, uu):
            V.append(P(x, y, z + bow * e * (1 - u) + up * e * u))
        ridge_pts.append((y, zr + bow * e))
    F = [tuple(range(m)), tuple(range((S - 1) * m + m - 1, (S - 1) * m - 1, -1))]
    M = [me, me]
    for s in range(S - 1):
        for i in range(m):
            j = (i + 1) % m
            F.append((s * m + i, s * m + j, (s + 1) * m + j, (s + 1) * m + i))
            M.append(mu if i == m - 1 else 'roof')
    piece(c, V, F, M, False)
    for k in range(S - 1):                                        # thick two-layer ridge cap
        p0, p1 = ridge_pts[k], ridge_pts[k + 1]
        obox(c, P(am, p0[0], p0[1] + 0.06), P(am, p1[0], p1[1] + 0.06), 0.38, 0.2, 'roof')
        obox(c, P(am, p0[0], p0[1] + 0.2), P(am, p1[0], p1[1] + 0.2), 0.24, 0.12, 'roof')
    for k, sgn in ((0, 1), (S - 1, -1)):                          # end tiles
        y, z = ridge_pts[k]
        a, b = P(am - 0.22, y, z - 0.06), P(am + 0.22, y + sgn * 0.4, z + 0.55)
        bx(c, min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]), a[2], b[2], 'roof')


def khip(c, x0, x1, y0, y1, zb, rise, ov, up=0.3, mat='roof'):
    """Hip roof as stacked frusta (stepped tile courses) with upturned corner tips and a ridge cap."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    hx0, hy0 = (x1 - x0) / 2 + ov, (y1 - y0) / 2 + ov
    hm = min(hx0, hy0)
    drop = ov * rise / hm
    z0, H = zb - drop, rise + drop
    n = max(3, int(round(math.hypot(hm, H) / (0.35 * (1.5 if c.lod >= 1 else 1.0)))))
    for k in range(n):
        d0, d1 = hm * k / n, hm * (k + 1) / n
        za, zt = z0 + H * k / n, z0 + H * (k + 1) / n
        ax, ay, bx_, by_ = hx0 - d0 + 0.05, hy0 - d0 + 0.05, hx0 - d1, hy0 - d1
        V = [(cx - ax, cy - ay, za), (cx + ax, cy - ay, za), (cx + ax, cy + ay, za), (cx - ax, cy + ay, za),
             (cx - bx_, cy - by_, zt), (cx + bx_, cy - by_, zt), (cx + bx_, cy + by_, zt), (cx - bx_, cy + by_, zt)]
        F = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        M = [mat] * 4
        if k == 0:
            F.append((0, 3, 2, 1))
            M.append('timber')
        piece(c, V, F, M, False)
    for sx, sy in ((-1, -1), (-1, 1), (1, -1), (1, 1)) if up > 0 else ():   # upturned eave corners
        if True:
            obox(c, (cx + sx * (hx0 - 0.1), cy + sy * (hy0 - 0.1), z0 + 0.04),
                 (cx + sx * (hx0 + 0.3), cy + sy * (hy0 + 0.3), z0 + up), 0.2, 0.09, mat)
    zr = zb + rise
    if hx0 > hy0 + 0.3:
        obox(c, (cx - (hx0 - hy0), cy, zr + 0.08), (cx + (hx0 - hy0), cy, zr + 0.08), 0.34, 0.2, mat)
    elif hy0 > hx0 + 0.3:
        obox(c, (cx, cy - (hy0 - hx0), zr + 0.08), (cx, cy + (hy0 - hx0), zr + 0.08), 0.34, 0.2, mat)
    else:
        cyl(c, cx, cy, zr, zr + 0.35, 0.14, mat, 6, r2=0.04)
    if abs(hx0 - hy0) < 0.3 and up > 0:
        blob(c, cx, cy, zr + 0.35, 0.1, 'gilt')


def hisashi(c, w, dep, z, rise=0.55, mat='roof'):
    """Lower lean-to eave roof between floors (wall frame, outward = -Y). Stepped tiles, eave at height z."""
    n = max(2, int(round(math.hypot(dep, rise) / 0.35)))
    pts = [(0.0, z + rise)]
    for k in range(1, n + 1):
        d, zz = dep * k / n, z + rise * (1 - k / n)
        pts += [(-d, zz + 0.06), (-d, zz)]
    pts += [(-dep, z - 0.1), (0.0, z - 0.1)]
    polyx(c, pts, -w / 2, w / 2, mat)
    bx(c, -w / 2, w / 2, -dep - 0.02, -dep + 0.1, z - 0.2, z - 0.02, 'timber', skip=(5,))


def boards(c, w, h, step=0.5, z0=0.0):
    """Vertical-board battens on a wall panel (wall frame)."""
    n = max(2, int(w / step))
    for i in range(n):
        x = -w / 2 + w * (i + 0.5) / n
        bx(c, x - 0.03, x + 0.03, -0.035, 0, z0, z0 + h, 'timber', skip=(0, 5))


def lattice_window(c, u, z, w, h, nv=5, nh=2, lit=False):
    """Wooden lattice window: pale paper behind a dark grid of bars."""
    t = 0.07
    with at(c, (u, 0, z)):
        bx(c, -w / 2, w / 2, -0.04, 0, 0, h, 'glass_glow' if lit else 'wall', skip=(0, 5))
        for x0, x1, z0, z1 in ((-w / 2 - t, -w / 2, -t, h + t), (w / 2, w / 2 + t, -t, h + t),
                               (-w / 2, w / 2, h, h + t), (-w / 2, w / 2, -t, 0)):
            bx(c, x0, x1, -0.1, 0, z0, z1, 'timber', skip=(5,))
        if c.lod < 2:
            for i in range(1, nv + 1):
                x = -w / 2 + w * i / (nv + 1)
                bx(c, x - 0.014, x + 0.014, -0.08, 0, 0, h, 'timber', skip=(0, 5))
            for j in range(1, nh + 1):
                zz = h * j / (nh + 1)
                bx(c, -w / 2, w / 2, -0.08, 0, zz - 0.014, zz + 0.014, 'timber', skip=(5,))
        bx(c, -w / 2 - 0.1, w / 2 + 0.1, -0.2, 0, -t - 0.06, -t, 'timber', skip=(5,))


def arch_window(c, u, z, w, h, lit=False):
    """Arched window with a red-brick (`trim`) arch ring and stone sill."""
    r = w / 2
    with at(c, (u, 0, z)):
        poly(c, [(-r, 0), (r, 0)] + arcpts(r, 0, h - r, 0, pi, 6), -0.05, 0, 'glass_glow' if lit else 'timber')
        archframe(c, r, 0.14, h - r, -0.12, 0, 'trim', bev=True)
        bx(c, -r - 0.18, r + 0.18, -0.2, 0, -0.08, 0.0, 'stone', skip=(5,))
        bx(c, -0.012, 0.012, -0.08, 0, 0, h, 'timber', skip=(0, 5))


def iron_balcony(c, u, z, w, d=0.9):
    """Iron balcony: slab, rail bars, brackets (wall frame)."""
    with at(c, (u, 0, z)):
        bx(c, -w / 2, w / 2, -d, 0, 0, 0.07, 'metal', skip=(5,))
        for i in range(int(w / 0.24) + 1):
            x = -w / 2 + 0.03 + (w - 0.06) * i / int(w / 0.24)
            bx(c, x - 0.012, x + 0.012, -d + 0.03, -d + 0.05, 0.07, 0.95, 'metal')
        for s in (-1, 1):
            bx(c, s * (w / 2 - 0.03) - 0.012, s * (w / 2 - 0.03) + 0.012, -d + 0.03, 0, 0.07, 0.95, 'metal')
        bx(c, -w / 2, w / 2, -d + 0.02, -d + 0.07, 0.95, 1.02, 'metal')
        for s in (-0.7, 0.7):
            obox(c, (s * w / 2, 0, -0.5), (s * w / 2, -d + 0.1, 0.0), 0.05, 0.05, 'metal')


def veranda(c, u, w, z, dep=1.1, ground=0.0):
    """Wooden veranda with railing on posts (wall frame)."""
    with at(c, (u, 0, z)):
        bx(c, -w / 2, w / 2, -dep, 0, 0, 0.1, 'wood_light', skip=(5,))
        for s in (-1, 1):
            bx(c, s * (w / 2 - 0.08) - 0.06, s * (w / 2 - 0.08) + 0.06, -dep + 0.06, -dep + 0.18, ground - z, 0.0, 'timber')
        for i in range(int(w / 0.5) + 1):
            x = -w / 2 + 0.05 + (w - 0.1) * i / int(w / 0.5)
            bx(c, x - 0.025, x + 0.025, -dep + 0.04, -dep + 0.09, 0.1, 0.95, 'timber')
        bx(c, -w / 2, w / 2, -dep + 0.02, -dep + 0.12, 0.95, 1.03, 'timber')
        bx(c, -w / 2, w / 2, -dep + 0.04, -dep + 0.09, 0.5, 0.56, 'timber')
        for s in (-1, 1):
            bx(c, s * w / 2 - (0.0 if s < 0 else 0.05), s * w / 2 + (0.05 if s < 0 else 0.0), -dep + 0.02, 0, 0.1, 1.03, 'timber')


def moss_on_slope(c, pts):
    """Moss patches lying on a roof slope: list of (x, y, z) centres, flat slabs."""
    for (x, y, z) in pts:
        bx(c, x - 0.35, x + 0.35, y - 0.25, y + 0.25, z, z + 0.05, 'moss')


def ivy_geo(c, w, h, nx=5, ny=6):
    """Leafy ivy panel over a wall (wall frame), no flowers."""
    bx(c, -w / 2, w / 2, -0.07, 0, 0, h, 'foliage', skip=(0, 5))
    for j in range(ny):
        for i in range(nx):
            x = -w / 2 + w * (i + 0.5) / nx + (_h(i, j, 5) - 0.5) * 0.3
            z = h * (j + 0.5) / ny + (_h(i, j, 6) - 0.5) * 0.3
            blob(c, x, -0.1 - _h(i, j, 7) * 0.08, z, 0.22 + _h(i, j, 8) * 0.12, 'moss' if (i + j) % 4 == 0 else 'foliage')


def masonry(c, h, x0=-1.0, x1=1.0, th=0.3, seed=0, moss_n=4, cap=True):
    """Rough masonry face (front = -Y), flush ends at x0/x1, moss patches and a stone cap."""
    bx(c, x0, x1, -th, th, 0, h, 'stone')
    courses = max(1, int(h / 0.5))
    ch = h / courses
    for j in range(courses):
        off = 0.35 if j % 2 else 0.0
        xs = [x0 + off + k * 0.7 for k in range(-1, 4)]
        for a, b in zip(xs[:-1], xs[1:]):
            a, b = max(a + 0.03, x0), min(b - 0.03, x1)
            if b - a > 0.15:
                bx(c, a, b, -th - 0.04, -th, j * ch + 0.03, (j + 1) * ch - 0.03, 'stone', skip=(5,))
    for k in range(moss_n):
        xm = x0 + 0.2 + (x1 - x0 - 0.5) * _h(k, seed, 1)
        zm = 0.1 + (h - 0.5) * _h(k, seed, 2)
        bx(c, xm, xm + 0.3, -th - 0.05, -th - 0.03, zm, zm + 0.18, 'moss')
    if cap:
        bx(c, x0, x1, -th - 0.06, th + 0.06, h, h + 0.12, 'stone')


# =====================================================================
# kit_asia_props.glb  --  stairs
# =====================================================================
def stairs(c, n, width=3.0, R=0.18, T=0.35, tread='stone', wall='stone', cap='stone', edge=None, moss=True):
    """Stone flight. LOW end at the root origin (y=0), the flight climbs toward +Y in Blender = -Z in glTF.
    Colliders: one box per step band + side-wall boxes per 4 steps (an app slope can be laid over them)."""
    run, rise, hw = n * T, n * R, width / 2
    pts = [(0.0, 0.0), (run, 0.0)]
    for i in range(n, 0, -1):
        pts += [(i * T, i * R), ((i - 1) * T, i * R)]
    polyx(c, pts, -hw + 0.3, hw - 0.3, tread)
    if edge:                                                        # light edge line on every tread
        for i in range(n):
            bx(c, -hw + 0.3, hw - 0.3, i * T, i * T + 0.05, (i + 1) * R, (i + 1) * R + 0.012, edge)
    for i in range(0, n, 2) if moss else ():                        # moss on a few treads
        bx(c, -0.9 + 0.5 * (i % 3), -0.3 + 0.5 * (i % 3), i * T + 0.05, i * T + 0.2, (i + 1) * R, (i + 1) * R + 0.012, 'moss')
    for s in (-1, 1):
        x0, x1 = (hw - 0.3, hw) if s > 0 else (-hw, -hw + 0.3)
        polyx(c, [(0, 0), (run, 0), (run, 0.6 + rise), (0, 0.6)], x0, x1, wall)
        cx0, cx1 = (hw - 0.35, hw + 0.05) if s > 0 else (-hw - 0.05, -hw + 0.35)
        polyx(c, [(0, 0.6), (run, 0.6 + rise), (run, 0.72 + rise), (0, 0.72)], cx0, cx1, cap)
    for i in range(n):
        col(c, width - 0.6, T, (i + 1) * R, cy=i * T + T / 2)
    for b in range(0, n, 4):
        e = min(n, b + 4)
        top = 0.72 + e * R
        for s in (-1, 1):
            col(c, 0.4, (e - b) * T, top, cx=s * (hw - 0.15), cy=(b + e) * T / 2)
    c.extras.update(rise=round(rise, 3), run=round(run, 3), width=width, steps=n,
                    step_rise=R, step_tread=T, climb='toward -Z (glTF)')


@kit('asia_props', 'stone_stairs_s', fp=(3.0, 1.75))
def _st_s(c):
    stairs(c, 5)


@kit('asia_props', 'stone_stairs_m', fp=(3.0, 3.5))
def _st_m(c):
    stairs(c, 10)


@kit('asia_props', 'stone_stairs_l', fp=(3.0, 5.6))
def _st_l(c):
    stairs(c, 16)


@kit('asia_props', 'stone_landing', fp=(3.0, 3.0))
def _landing(c):
    bx(c, -1.2, 1.2, 0, 3, 0, 0.2, 'stone', bev=True)
    for s in (-1, 1):
        x0, x1 = (1.2, 1.5) if s > 0 else (-1.5, -1.2)
        bx(c, x0, x1, 0, 3, 0, 0.6, 'stone')
        bx(c, x0 - 0.04, x1 + 0.04, -0.02, 3.02, 0.6, 0.72, 'stone')
        col(c, 0.4, 3.0, 0.72, cx=s * 1.3, cy=1.5)
    bx(c, -0.8, -0.2, 1.0, 1.3, 0.2, 0.212, 'moss')
    col(c, 2.4, 3.0, 0.2, cy=1.5)
    c.extras.update(rise=0.0, run=3.0, width=3.0, steps=0, climb='flat')


# =====================================================================
# walls and fences (all tile along X with flush ends at +-1)
# =====================================================================
@kit('asia_props', 'retaining_wall_section', fp=(2.0, 0.7))
def _rw(c):
    masonry(c, 1.5, seed=1)
    col(c, 2.0, 0.7, 1.62)


@kit('asia_props', 'retaining_wall_tall', fp=(2.0, 0.9))
def _rwt(c):
    masonry(c, 3.0, th=0.4, seed=2, moss_n=7)
    col(c, 2.0, 0.9, 3.12)


@kit('asia_props', 'retaining_wall_corner', fp=(2.0, 2.0))
def _rwc(c):
    bx(c, -0.3, 0.3, -0.3, 0.3, 0, 1.5, 'stone')
    bx(c, 0.3, 1.0, -0.3, 0.3, 0, 1.5, 'stone')
    bx(c, -0.3, 0.3, 0.3, 1.0, 0, 1.5, 'stone')
    for a, b, d, e in ((-0.36, 0.36, -0.36, 0.36), (0.3, 1.0, -0.36, 0.36), (-0.36, 0.36, 0.3, 1.0)):
        bx(c, a, b, d, e, 1.5, 1.62, 'stone')
    for z in (0.5, 1.0):
        bx(c, -0.34, 0.8, -0.34, -0.3, z - 0.2, z + 0.2, 'stone')
        bx(c, -0.34, -0.3, -0.34, 0.8, z - 0.2, z + 0.2, 'stone')
    bx(c, 0.4, 0.8, -0.34, -0.31, 0.2, 0.5, 'moss')
    col(c, 1.3, 0.72, 1.62, cx=0.35)
    col(c, 0.72, 0.7, 1.62, cy=0.65)


@kit('asia_props', 'stone_wall_low', fp=(2.0, 0.5))
def _swl(c):
    masonry(c, 1.0, th=0.22, seed=3, moss_n=3)
    col(c, 2.0, 0.55, 1.12)


@kit('asia_props', 'balustrade_section', fp=(2.0, 0.3))
def _bal(c):
    for s in (-1, 1):
        x0, x1 = (0.9, 1.0) if s > 0 else (-1.0, -0.9)
        bx(c, x0, x1, -0.11, 0.11, 0, 0.95, 'stone')
        bx(c, x0 - (0.0 if s > 0 else 0.0), x1, -0.13, 0.13, 0.95, 1.0, 'stone')
    bx(c, -1, 1, -0.1, 0.1, 0, 0.14, 'stone')
    bx(c, -1, 1, -0.12, 0.12, 0.78, 0.92, 'stone')
    for i in range(6):
        cyl(c, -0.75 + i * 0.3, 0, 0.14, 0.78, 0.055, 'stone', 6)
    bx(c, -0.3, 0.3, -0.12, -0.1, 0.8, 0.85, 'moss')
    col(c, 2.0, 0.26, 0.95)


@kit('asia_props', 'fence_slats', fp=(2.0, 0.1))
def _fslat(c):
    for s in (-1, 1):
        bx(c, 0.94 if s > 0 else -1.0, 1.0 if s > 0 else -0.94, -0.05, 0.05, 0, 1.3, 'timber')
    for z in (0.28, 0.85):
        bx(c, -1, 1, 0.04, 0.09, z, z + 0.08, 'timber')
    for i in range(12):
        x = -0.92 + 0.16 * i
        bx(c, x, x + 0.12, -0.03, 0.03, 0.0, 1.2 + 0.0, 'wood_light', skip=(0,))
    col(c, 2.0, 0.12, 1.3)


@kit('asia_props', 'fence_bamboo', fp=(2.0, 0.12))
def _fbam(c):
    for i in range(19):
        x = -0.95 + 0.1 * i
        cyl(c, x, 0, 0, 1.1 + 0.07 * (i % 3), 0.045, 'wood_light', 6)
    for z in (0.3, 0.8):
        obox(c, (-1, -0.06, z), (1, -0.06, z), 0.05, 0.05, 'foliage')
    bx(c, -1, -0.95, -0.05, 0.05, 0, 1.25, 'timber')
    bx(c, 0.95, 1, -0.05, 0.05, 0, 1.25, 'timber')
    col(c, 2.0, 0.14, 1.2)


# =====================================================================
# lights and wall details
# =====================================================================
def paper_lantern(c, x, y, z, r=0.2, h=0.42):
    cyl(c, x, y, z, z + h, r, 'lantern', 8, r2=r)
    for zz in (z + 0.1, z + 0.2, z + 0.3):
        cyl(c, x, y, zz - 0.012, zz + 0.012, r * 1.03, 'trim', 8)
    cyl(c, x, y, z + h, z + h + 0.05, r * 0.6, 'timber', 8)
    cyl(c, x, y, z - 0.05, z, r * 0.6, 'timber', 8)
    obox(c, (x, y, z - 0.05), (x, y, z - 0.25), 0.03, 0.03, 'lantern')


@kit('asia_props', 'paper_lantern_hanging', fp=(0.5, 0.5), attach=True)
def _plh(c):
    obox(c, (0, 0, 0.0), (0, 0, -0.18), 0.015, 0.015, 'timber')
    paper_lantern(c, 0, 0, -0.65)


@kit('asia_props', 'lantern_string', fp=(3.0, 0.4), attach=True)
def _lstr(c):
    pts = [(-1.5 + 0.25 * k, 0, -0.18 * (1 - ((k - 6) / 6.0) ** 2)) for k in range(13)]
    for a, b in zip(pts[:-1], pts[1:]):
        obox(c, a, b, 0.018, 0.018, 'timber')
    for x in (-0.8, 0.0, 0.8):
        z = -0.18 * (1 - (x / 1.5) ** 2)
        paper_lantern(c, x, 0, z - 0.52, 0.17, 0.34)


@kit('asia_props', 'stone_lantern', fp=(0.9, 0.9))
def _slant(c):
    cyl(c, 0, 0, 0, 0.15, 0.4, 'stone', 6, bev=True)
    cyl(c, 0, 0, 0.15, 0.7, 0.1, 'stone', 6)
    cyl(c, 0, 0, 0.7, 0.8, 0.28, 'stone', 6)
    cyl(c, 0, 0, 0.8, 1.05, 0.2, 'glass_glow', 6)
    cyl(c, 0, 0, 1.05, 1.12, 0.3, 'stone', 6)
    cyl(c, 0, 0, 1.12, 1.4, 0.4, 'stone', 6, r2=0.0)
    blob(c, 0, 0, 1.42, 0.07, 'stone')
    bx(c, 0.1, 0.35, -0.1, 0.1, 0.15, 0.2, 'moss')
    col(c, 0.7, 0.7, 1.4)


@kit('asia_props', 'wall_lamp_small', fp=(0.4, 0.5), attach=True)
def _wlamp(c):
    bx(c, -0.06, 0.06, -0.03, 0, 0, 0.3, 'metal', skip=(5,))
    obox(c, (0, -0.02, 0.22), (0, -0.28, 0.22), 0.03, 0.03, 'metal')
    lantern_box(c, 0, -0.28, 0.0, 0.18, 0.26)


@kit('asia_props', 'utility_pole', fp=(1.8, 0.3))
def _pole(c):
    cyl(c, 0, 0, 0, 7.0, 0.14, 'timber', 8, r2=0.09)
    bx(c, -0.9, 0.9, -0.05, 0.05, 6.2, 6.32, 'timber')
    obox(c, (0, 0, 5.7), (-0.6, 0, 6.2), 0.05, 0.05, 'timber')
    obox(c, (0, 0, 5.7), (0.6, 0, 6.2), 0.05, 0.05, 'timber')
    for x in (-0.7, 0.7):
        cyl(c, x, 0, 6.32, 6.62, 0.05, 'stone', 6, r2=0.035)
    bx(c, -0.15, 0.15, -0.18, 0.18, 4.8, 5.4, 'metal')
    col(c, 0.3, 0.3, 7.0)


@kit('asia_props', 'wire_span_10m', fp=(10.0, 0.1), attach=True)
def _wire(c):
    pts = [(-5.0 + k, 0, -0.45 * (1 - (-5.0 + k) ** 2 / 25.0)) for k in range(11)]
    for a, b in zip(pts[:-1], pts[1:]):
        obox(c, a, b, 0.035, 0.035, 'metal', up=(0, 1, 0))


@kit('asia_props', 'noren_curtain', fp=(1.3, 0.1), attach=True)
def _noren(c):
    bx(c, -0.7, 0.7, -0.03, 0.03, -0.04, 0.0, 'timber')
    for i, x in enumerate((-0.45, 0.0, 0.45)):
        bx(c, x - 0.21, x + 0.21, -0.02, 0.02, -0.8, -0.04, 'cloth')
    bx(c, -0.1, 0.1, -0.03, -0.02, -0.5, -0.3, 'sign')


@kit('asia_props', 'ac_unit', fp=(0.9, 0.3), attach=True)
def _ac(c):
    bx(c, -0.45, 0.45, -0.3, 0, 0, 0.32, 'wall', skip=(5,), bev=True)
    poly(c, circle(0.12, 0, 0.16, 10), -0.31, -0.3, 'metal')
    for z in (0.06, 0.26):
        bx(c, -0.4, 0.4, -0.31, -0.3, z - 0.01, z + 0.01, 'metal')
    obox(c, (-0.3, 0, -0.1), (-0.3, -0.25, 0.0), 0.04, 0.04, 'metal')
    obox(c, (0.3, 0, -0.1), (0.3, -0.25, 0.0), 0.04, 0.04, 'metal')


@kit('asia_props', 'shop_awning_green', fp=(2.4, 1.0), attach=True)
def _gaw(c):
    awning(c, 0, 0.0, 2.4, d=0.95, drop=0.4)


@kit('asia_props', 'sign_board_a', fp=(0.6, 0.2), attach=True)
def _sba(c):                                                      # vertical blank board
    bx(c, -0.22, 0.22, -0.1, -0.06, 0.0, 1.1, 'sign')
    for x0, x1, z0, z1 in ((-0.26, -0.22, -0.04, 1.14), (0.22, 0.26, -0.04, 1.14), (-0.22, 0.22, 1.1, 1.14), (-0.22, 0.22, -0.04, 0.0)):
        bx(c, x0, x1, -0.11, -0.05, z0, z1, 'timber')
    obox(c, (0, 0, 0.9), (0, -0.07, 0.9), 0.05, 0.05, 'metal')


@kit('asia_props', 'sign_board_b', fp=(1.4, 0.2), attach=True)
def _sbb(c):                                                      # horizontal blank board
    bx(c, -0.6, 0.6, -0.1, -0.06, 0.0, 0.45, 'sign')
    for x0, x1, z0, z1 in ((-0.64, -0.6, -0.04, 0.49), (0.6, 0.64, -0.04, 0.49), (-0.6, 0.6, 0.45, 0.49), (-0.6, 0.6, -0.04, 0.0)):
        bx(c, x0, x1, -0.11, -0.05, z0, z1, 'timber')
    for x in (-0.4, 0.4):
        obox(c, (x, 0, 0.2), (x, -0.07, 0.2), 0.04, 0.04, 'metal')


@kit('asia_props', 'mailbox', fp=(0.5, 0.4))
def _mail(c):
    cyl(c, 0, 0, 0, 1.1, 0.045, 'timber', 6)
    bx(c, -0.17, 0.17, -0.11, 0.11, 1.1, 1.4, 'cloth', bev=True)
    bx(c, -0.1, 0.1, -0.12, -0.11, 1.28, 1.31, 'timber')
    col(c, 0.4, 0.3, 1.4)


@kit('asia_props', 'vending_machine', fp=(0.9, 0.7))
def _vend(c):
    bx(c, -0.4, 0.4, -0.3, 0.3, 0, 1.8, 'metal', bev=True)
    bx(c, -0.32, 0.32, -0.31, -0.3, 0.85, 1.65, 'glass_glow')
    for i in range(6):
        blob(c, -0.2 + 0.08 * (i % 3) * 2, -0.33, 1.0 + 0.3 * (i // 3) + 0.15, 0.05, ('flower_a', 'flower_b', 'foliage')[i % 3])
    bx(c, -0.32, 0.32, -0.31, -0.3, 1.66, 1.76, 'cloth')
    bx(c, -0.28, 0.28, -0.32, -0.3, 0.4, 0.8, 'wall')
    for k in range(4):
        bx(c, -0.25 + 0.12 * k, -0.19 + 0.12 * k, -0.33, -0.3, 0.7, 0.76, 'gilt')
    bx(c, -0.2, 0.2, -0.32, -0.3, 0.12, 0.3, 'timber')
    col(c, 0.8, 0.6, 1.8)


# =====================================================================
# plants
# =====================================================================
@kit('asia_props', 'bonsai_pot', fp=(0.7, 0.7))
def _bonsai(c):
    cyl(c, 0, 0, 0, 0.32, 0.2, 'stone', 8, r2=0.28, bev=True)
    cyl(c, 0, 0, 0.32, 0.36, 0.3, 'stone', 8)
    cyl(c, 0, 0, 0.36, 0.38, 0.26, 'timber', 8)
    pts = [(0, 0, 0.36), (0.1, 0, 0.6), (-0.05, 0.05, 0.85), (0.15, 0, 1.05)]
    for a, b in zip(pts[:-1], pts[1:]):
        obox(c, a, b, 0.07, 0.07, 'timber')
    for (x, y, z, r) in ((0.28, 0.0, 0.8, 0.26), (-0.22, 0.05, 0.95, 0.22), (0.12, 0.0, 1.15, 0.26)):
        sphere(c, x, y, z, r, r, r * 0.4, 'foliage', seg=7, rings=3)
    col(c, 0.6, 0.6, 0.45)


def pot(c, h=0.4):
    cyl(c, 0, 0, 0, h, 0.2, 'trim', 8, r2=0.27)
    cyl(c, 0, 0, h, h + 0.05, 0.29, 'trim', 8)


@kit('asia_props', 'potted_plant_a', fp=(0.7, 0.7))
def _pa(c):
    pot(c)
    for k in range(9):
        a = k * 40
        leaf(c, 0.05 * cos(radians(a)), 0.05 * sin(radians(a)), 0.42, a, 0.8 + 0.3 * (k % 3) / 2, 0.2, 0.3, 'foliage')
    col(c, 0.55, 0.55, 0.9)


@kit('asia_props', 'potted_plant_b', fp=(0.8, 0.8))
def _pb(c):
    pot(c, 0.45)
    cyl(c, 0, 0, 0.45, 1.0, 0.035, 'foliage', 5)
    for k in range(7):
        a = k * 51
        leaf(c, 0, 0, 0.75 + 0.05 * (k % 3), a, 0.55, 0.36, 0.3, 'foliage')
    col(c, 0.6, 0.6, 1.1)


@kit('asia_props', 'hydrangea_bush', role='plant', fp=(1.4, 1.4))
def _hyd(c):
    for i, (x, y, z, r) in enumerate([(0, 0, 0.45, 0.6), (0.5, 0.1, 0.4, 0.42), (-0.45, -0.1, 0.42, 0.44)]):
        sphere(c, x, y, z, r, r, r * 0.85, 'foliage', seg=7, rings=3, jit=0.1, seed=i)
    for k in range(14):
        a = k * 2.399
        r = 0.2 + 0.5 * _h(k, 1, 3)
        blob(c, r * cos(a), r * sin(a), 0.75 + 0.18 * _h(k, 2, 3), 0.15, ('flower_a', 'flower_b', 'flower_c')[k % 3])
    col(c, 1.3, 1.3, 0.95)


@kit('asia_props', 'fern_cluster', role='plant', fp=(1.2, 1.2))
def _fern(c):
    for k in range(11):
        a = k * 33 + 10
        leaf(c, 0.05 * cos(radians(a)), 0.05 * sin(radians(a)), 0.0, a, 0.45 + 0.08 * (k % 3), 0.16, 0.45, 'foliage')
    leaf(c, 0, 0, 0.0, 15, 0.5, 0.12, 0.2, 'moss')


@kit('asia_props', 'bamboo_clump', fp=(0.9, 0.9))
def _bamboo(c):
    for k in range(6):
        a = k * 2.4
        r = 0.12 + 0.2 * _h(k, 4, 4)
        x, y, h = r * cos(a), r * sin(a), 4.0 + 1.5 * _h(k, 5, 4)
        cyl(c, x, y, 0, h, 0.045, 'foliage', 6)
        for z in (1.2, 2.6):
            cyl(c, x, y, z, z + 0.04, 0.058, 'moss', 6)
        for j in range(2):
            leaf(c, x, y, h - 0.5 - 0.4 * j, a * 57 + 120 * j, 0.75, 0.14, 0.35, 'foliage')
    col(c, 0.7, 0.7, 4.0)


@kit('asia_props', 'ivy_panel', fp=(2.0, 0.3), attach=True)
def _ivy(c):
    ivy_geo(c, 2.0, 2.5, 6, 7)


# =====================================================================
# trees (role prop, trunk collider only)
# =====================================================================
def limb(c, pts, w0, w1, mat='timber'):
    for i, (a, b) in enumerate(zip(pts[:-1], pts[1:])):
        w = w0 + (w1 - w0) * i / max(1, len(pts) - 2)
        obox(c, a, b, w, w, mat)


@kit('asia_props', 'tree_pine_niwaki', fp=(4.0, 4.0), budget='tree')
def _niwaki(c):
    limb(c, [(0, 0, 0), (0.1, 0.05, 1.0), (0.5, 0, 2.0), (0.2, 0.15, 3.0), (0.4, 0, 3.9)], 0.45, 0.22)
    for (x, y, z, r) in ((1.0, 0.1, 2.5, 1.4), (-1.0, 0.0, 3.2, 1.2), (0.5, 0.1, 4.3, 1.5), (1.5, -0.4, 3.7, 1.0), (-0.3, 0.3, 5.1, 1.1)):
        limb(c, [(0.3, 0.1, z - 0.8), (x, y, z - 0.15)], 0.16, 0.12)
        sphere(c, x, y, z, r, r, r * 0.34, 'foliage', seg=8, rings=3, jit=0.1, seed=int(x * 7))
        sphere(c, x * 0.9, y, z + 0.2, r * 0.7, r * 0.7, r * 0.22, 'foliage', seg=7, rings=3)
    col(c, 0.6, 0.6, 3.0)


@kit('asia_props', 'tree_maple', fp=(5.0, 5.0), budget='tree')
def _maple(c):
    cyl(c, 0, 0, 0, 2.6, 0.26, 'timber', 8, r2=0.17)
    obox(c, (0, 0, 2.2), (0.8, 0.2, 3.4), 0.18, 0.18, 'timber')
    obox(c, (0, 0, 2.3), (-0.8, -0.2, 3.5), 0.18, 0.18, 'timber')
    for i, (x, y, z, r) in enumerate([(0, 0, 4.4, 1.9), (1.4, 0.4, 3.9, 1.4), (-1.4, -0.3, 4.0, 1.5), (0.3, -1.4, 3.8, 1.2), (-0.3, 1.4, 4.1, 1.3), (0.1, 0.1, 5.6, 1.2)]):
        sphere(c, x, y, z, r, r, r * 0.85, 'foliage', seg=9, rings=4, jit=0.1, seed=i + 9)
    col(c, 0.5, 0.5, 2.6)


@kit('asia_props', 'tree_plane_tall', fp=(10.0, 10.0), budget='tree')
def _plane(c):
    cyl(c, 0, 0, 0, 9.0, 0.42, 'wood_light', 8, r2=0.3)
    bx(c, 0.2, 0.5, -0.1, 0.1, 0.4, 1.2, 'moss')
    for s in range(3):
        a = s * 2.1
        limb(c, [(0, 0, 8.0), (1.6 * cos(a), 1.6 * sin(a), 9.6), (3.0 * cos(a), 3.0 * sin(a), 10.8)], 0.3, 0.16)
    for i, (x, y, z, r) in enumerate([(0, 0, 11.2, 3.2), (3.4, 0.6, 10.4, 2.5), (-3.3, -0.8, 10.6, 2.6), (0.6, -3.4, 10.2, 2.4),
                                      (-0.6, 3.4, 10.5, 2.5), (2.2, 2.6, 11.8, 2.1), (-2.4, -2.4, 11.6, 2.1), (0, 0, 13.0, 1.7)]):
        sphere(c, x, y, z, r, r, r * 0.8, 'foliage', seg=9, rings=4, jit=0.1, seed=i + 20)
    col(c, 0.8, 0.8, 8.0)


@kit('asia_props', 'tree_blossom', fp=(5.0, 5.0), budget='tree')
def _blossom(c):
    cyl(c, 0, 0, 0, 2.3, 0.24, 'timber', 8, r2=0.16)
    obox(c, (0, 0, 2.0), (1.0, 0.3, 3.2), 0.16, 0.16, 'timber')
    obox(c, (0, 0, 2.1), (-1.0, -0.3, 3.3), 0.16, 0.16, 'timber')
    for i, (x, y, z, r) in enumerate([(0, 0, 4.1, 1.8), (1.5, 0.3, 3.7, 1.3), (-1.5, -0.2, 3.8, 1.4), (0.2, -1.4, 3.6, 1.2), (-0.2, 1.4, 3.9, 1.2), (0, 0, 5.2, 1.1), (0.9, 0.9, 4.8, 1.0)]):
        sphere(c, x, y, z, r, r, r * 0.85, 'flower_b', seg=8, rings=4, jit=0.12, seed=i + 40)
    col(c, 0.5, 0.5, 2.4)


# =====================================================================
# flavor props
# =====================================================================
@kit('asia_props', 'torii_small', fp=(3.0, 0.6))
def _torii(c):
    for s in (-1, 1):
        cyl(c, s * 1.2, 0, 0, 3.0, 0.17, 'cloth', 8, r2=0.15)
        cyl(c, s * 1.2, 0, 0, 0.18, 0.24, 'stone', 8)
        col(c, 0.4, 0.4, 3.0, cx=s * 1.2)
    bx(c, -1.5, 1.5, -0.2, 0.2, 3.0, 3.2, 'timber')
    bx(c, -1.45, 1.45, -0.16, 0.16, 3.2, 3.32, 'timber')
    bx(c, -1.35, 1.35, -0.1, 0.1, 2.55, 2.7, 'cloth')
    bx(c, -0.15, 0.15, -0.12, 0.12, 2.7, 3.0, 'sign')


@kit('asia_props', 'pavilion_small', role='landmark', fp=(5.8, 5.8))
def _pavilion(c):
    c.extras['facing_exempt'] = 1                                    # open structure: no door/glass to verify facing
    bx(c, -2.1, 2.1, -2.1, 2.1, 0, 0.3, 'stone', bev=True)
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx(c, sx * 1.6 - 0.11, sx * 1.6 + 0.11, sy * 1.6 - 0.11, sy * 1.6 + 0.11, 0.3, 2.8, 'timber')
            col(c, 0.3, 0.3, 2.8, cx=sx * 1.6, cy=sy * 1.6)
    for a, b in (((-1.6, -1.6), (1.6, -1.6)), ((-1.6, 1.6), (1.6, 1.6)), ((-1.6, -1.6), (-1.6, 1.6)), ((1.6, -1.6), (1.6, 1.6))):
        obox(c, (a[0], a[1], 2.55), (b[0], b[1], 2.55), 0.2, 0.22, 'timber')
    bx(c, -1.0, 1.0, 0.9, 1.3, 0.3, 0.75, 'wood_light')
    bx(c, -1.0, 1.0, 1.2, 1.3, 0.75, 1.2, 'wood_light')
    khip(c, -2.0, 2.0, -2.0, 2.0, 2.8, 1.7, 0.9)
    moss_on_slope(c, [(-1.2, -2.2, 2.9), (1.3, 1.8, 3.15)])


@kit('asia_props', 'fishing_boat_small', role='boat', fp=(1.8, 4.2))
def _fboat(c):
    outer = [(0, -2.1), (0.5, -1.5), (0.78, -0.5), (0.85, 0.7), (0.65, 1.6), (0.45, 2.1),
             (-0.45, 2.1), (-0.65, 1.6), (-0.85, 0.7), (-0.78, -0.5), (-0.5, -1.5)]
    inner = [(x * 0.86, y * 0.9) for x, y in outer]
    ringprism(c, outer, inner, 0.0, 0.75, 'door', 'wood_light', 'trim')
    polyx(c, [(-1.9, 0.0), (1.95, 0.0), (1.95, 0.14), (-1.9, 0.14)], -0.7, 0.7, 'wood_light')
    bx(c, -0.55, 0.55, 0.8, 1.7, 0.14, 1.2, 'wall', bev=True)
    bx(c, -0.45, 0.45, 0.79, 0.8, 0.5, 1.0, 'glass_glow')
    khip(c, -0.55, 0.55, 0.8, 1.7, 1.2, 0.35, 0.18)
    cyl(c, 0, -0.9, 0.14, 1.9, 0.05, 'timber', 6)
    bx(c, -0.5, 0.5, -1.2, -0.8, 0.45, 0.5, 'wood_light')
    col(c, 1.7, 4.2, 0.9)


# =====================================================================
# kit_asia.glb / kit_asia_rows.glb  --  houses (every house has the 1.6 m foundation skirt)
# =====================================================================
def a_shell(c, W, D, floors, mats, row, tim=None, belt='timber'):
    """Skirt (down to y=-1.6) + floor volumes; rows get flush side skins and a flush skirt."""
    hw, hd = W / 2, D / 2
    SK = 0.06 if row else 0.0
    px = 0.0 if row else 0.08
    zs = [0.0]
    for h in floors:
        zs.append(zs[-1] + h)
    bx(c, -hw - px, hw + px, -hd - 0.08, hd + 0.08, -1.6, 0.0, 'stone', bev=True)
    for i, h in enumerate(floors):
        bx(c, -hw + SK, hw - SK, -hd, hd, zs[i], zs[i + 1], mats[i], bev=True)
        if row:
            side_skin(c, hw, -hd, hd, zs[i], zs[i + 1], (tim or [True] * len(floors))[i], belt=belt)
    return zs


def a_backsides(c, W, D, zs, fl, row, step=0.9):
    """Finished back (and sides on detached houses): battens + small lattice windows."""
    for face, wd in (('B', W), ('L', D), ('R', D)):
        if row and face in 'LR':
            continue
        for i, h in enumerate(fl):
            with on(c, face, 0, zs[i], W, D):
                boards(c, wd, h, step)
                for u in ([-wd * 0.25, wd * 0.25] if face == 'B' else [0.0]):
                    lattice_window(c, u, (h - 1.0) / 2 + 0.2, 0.9, 1.0, 3, 1)


def a_roof(c, W, D, zb, rise, axis, row, ov=1.1, oe=0.5, me='wall'):
    """Curved-ridge tile roof. Rows: no overhang at the shared sides, gentler corner lift."""
    hw, hd = W / 2, D / 2
    bow, up = 0.10, 0.18
    if row:
        if axis == 'y':
            ov, bow, up = 0.0, 0.08, 0.08
        else:
            oe, bow, up = 0.0, 0.0, 0.0                  # straight ridge so neighbours join smoothly
    kgable(c, -hw, hw, -hd, hd, zb, rise, axis, ov, oe, me, 'timber', bow, up)


def gable_window(c, hd, oe, zb, rise):
    if rise >= 2.0:
        with at(c, (0, -hd - oe, zb)):
            lattice_window(c, 0, 0.45, 0.9, 0.9, 3, 1)


def _w_a(c, row):
    W, D, fl = 7, 6, [2.8, 2.5]
    zs = a_shell(c, W, D, fl, ['timber', 'timber'], row)
    with on(c, 'F', 0, 0, W, D):
        boards(c, W, fl[0], 0.5)
        lattice_window(c, -1.9, 0.75, 1.9, 1.4, 6, 2)
        door_geo(c, 2.0, 1.2, 2.2, False, 'timber')
        hisashi(c, W if row else W + 0.8, 1.15, zs[1] - 0.2)           # lower eave roof between floors
    with on(c, 'F', 0, zs[1], W, D):
        boards(c, W, fl[1], 0.5)
        for u in (-2.2, 0.0, 2.2):
            lattice_window(c, u, 0.65, 1.1, 1.1, 4, 1)
    a_backsides(c, W, D, zs, fl, row)
    a_roof(c, W, D, zs[-1], 2.2, 'x', row, ov=1.2, oe=0.6)
    col(c, W, D, zs[-1] + 2.2)


def _w_b(c, row):
    W, D, fl = 7, 6, [2.8, 2.5]
    zs = a_shell(c, W, D, fl, ['wall', 'timber'], row, tim=[False, True])
    with on(c, 'F', 0, 0, W, D):
        lattice_window(c, -2.0, 0.8, 1.6, 1.3, 5, 2)
        door_geo(c, 1.9, 1.2, 2.2, False, 'timber')
        bx(c, -W / 2, W / 2, -0.08, 0, zs[1] - 0.16, zs[1] - 0.02, 'timber', skip=(5,))
        veranda(c, 0, W - 0.2, zs[1], 1.2, 0.0)                       # upper veranda with railing
    with on(c, 'F', 0, zs[1], W, D):
        boards(c, W, fl[1], 0.5)
        for u in (-1.7, 1.7):
            lattice_window(c, u, 0.3, 1.5, 1.7, 5, 2)
    a_backsides(c, W, D, zs, fl, row)
    a_roof(c, W, D, zs[-1], 2.6, 'y', row, ov=1.0, oe=0.9)
    gable_window(c, D / 2, 0.9, zs[-1], 2.6)
    col(c, W, D, zs[-1] + 2.6)


def _b_c(c, row):
    W, D, fl = 6, 6, [2.8, 2.5, 2.3]
    zs = a_shell(c, W, D, fl, ['brick'] * 3, row, tim=[False] * 3)
    hw = W / 2
    for i in range(3):
        with on(c, 'F', 0, zs[i], W, D):
            if i == 0:
                door_geo(c, 0, 1.3, 2.3, True, 'trim')
                for u in (-1.9, 1.9):
                    arch_window(c, u, 0.8, 0.9, 1.5)
            elif i == 1:
                arch_window(c, -1.9, 0.5, 0.9, 1.6)
                arch_window(c, 1.9, 0.5, 0.9, 1.6)
                arch_window(c, 0, 0.0, 1.0, 2.1, lit=True)
            else:
                for u in (-1.9, 0.0, 1.9):
                    arch_window(c, u, 0.5, 0.9, 1.4)
            bx(c, -hw, hw, -0.1, 0, -0.12, 0.12, 'trim', skip=(5,))
            for s in (-1, 1):
                bx(c, s * hw - (0.25 if s > 0 else 0.0), s * hw + (0.0 if s > 0 else 0.25), -0.07, 0, 0, fl[i], 'trim', skip=(5,))
    with on(c, 'F', 0, zs[1], W, D):
        iron_balcony(c, 0, 0.0, 2.3)
    a_backsides(c, W, D, zs, fl, row, step=1.2)
    a_roof(c, W, D, zs[-1], 2.8, 'y', row, ov=0.7, oe=0.5)
    gable_window(c, D / 2, 0.5, zs[-1], 2.8)
    col(c, W, D, zs[-1] + 2.8)


def _s_d(c, row):
    W, D, fl = 7, 6, [3.0, 2.5]
    zs = a_shell(c, W, D, fl, ['wall', 'wall'], row, tim=[False, False])
    with on(c, 'F', 0, 0, W, D):
        lattice_window(c, -1.5, 0.5, 3.4, 2.0, 10, 3, lit=True)         # lattice shopfront
        door_geo(c, 2.1, 1.4, 2.3, False, 'timber')
        awning(c, -1.5, 2.55, 3.8)                                       # cloth awning
    with on(c, 'F', 0, zs[1], W, D):
        bx(c, -W / 2, W / 2, -0.1, 0, -0.1, 0.1, 'timber', skip=(5,))
        for u in (-2.2, 0.0, 2.2):
            lattice_window(c, u, 0.6, 1.2, 1.2, 4, 1)
    a_backsides(c, W, D, zs, fl, row)
    a_roof(c, W, D, zs[-1], 2.1, 'x', row, ov=1.2, oe=0.6)
    col(c, W, D, zs[-1] + 2.1)


def _c_e(c, row):
    W, D, fl = 6, 5, [2.6, 1.9]
    hd = D / 2
    zs = a_shell(c, W, D, fl, ['timber', 'timber'], row)
    zb, rise = zs[-1], 2.0
    with on(c, 'F', 0, 0, W, D):
        boards(c, W, fl[0], 0.5)
        lattice_window(c, -1.6, 0.75, 1.6, 1.3, 5, 2)
        door_geo(c, 1.5, 1.1, 2.1, False, 'timber')
    with on(c, 'F', 0, zs[1], W, D):
        boards(c, W, fl[1], 0.5)
        for u in (-1.6, 1.6):
            lattice_window(c, u, 0.4, 0.9, 0.9, 3, 1)
    a_backsides(c, W, D, zs, fl, row)
    a_roof(c, W, D, zb, rise, 'x', row, ov=1.2, oe=0.6)
    sz = lambda y: zb + rise * (1 - abs(y) / hd)
    for x, y in ((-1.8, -1.4), (0.9, -1.8), (2.0, -0.9), (-0.6, 1.2), (1.5, 1.4)):    # mossy roof
        obox(c, (x, y - 0.3, sz(y - 0.3) + 0.05), (x, y + 0.3, sz(y + 0.3) + 0.05), 0.7, 0.05, 'moss')
    col(c, W, D, zb + rise)


def _s_f(c, row):
    W, D, fl = 7, 6, [2.8, 2.4]
    hw, hd = W / 2, D / 2
    zs = a_shell(c, W, D, fl, ['stone', 'wall'], row, tim=[False, True])
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, -1.6, 1.2, 2.2, False, 'timber')
        lattice_window(c, 1.5, 0.8, 1.8, 1.3, 5, 2)
        for k in range(3):                                               # a few door steps (descending from the sill)
            bx(c, -2.5, -0.7, -0.32 * (k + 1), -0.32 * k, -0.6, -0.15 * (k + 1), 'stone', bev=True, skip=(5,))
        bx(c, -0.45, hw, -0.5, 0, -1.6, -0.18, 'stone', bev=True, skip=(5,))   # retaining wall under the house
        bx(c, -0.5, hw, -0.55, 0.0, -0.18, -0.06, 'stone', skip=(5,))
        bx(c, 0.6, 1.4, -0.52, -0.5, -1.0, -0.4, 'moss')
    with on(c, 'F', 0, zs[1], W, D):
        boards(c, W, fl[1], 0.5)
        for u in (-1.8, 1.8):
            lattice_window(c, u, 0.6, 1.3, 1.1, 4, 1)
    a_backsides(c, W, D, zs, fl, row, step=1.2)
    a_roof(c, W, D, zs[-1], 2.6, 'y', row, ov=0.9, oe=0.7)
    gable_window(c, hd, 0.7, zs[-1], 2.6)
    col(c, W, D, zs[-1] + 2.6)


def reg_asia(name, fp, fn):
    kit('asia', name, 'house', fp, skirt=True)(lambda c: fn(c, False))
    kit('asia_rows', name + '_row', 'house', fp, skirt=True)(lambda c: fn(c, True))


for _n, _fp, _fn in (('house_wood_a', (7, 6), _w_a), ('house_wood_b', (7, 6), _w_b), ('house_brick_c', (6, 6), _b_c),
                     ('house_shop_d', (7, 6), _s_d), ('house_cottage_e', (6, 5), _c_e), ('house_stone_f', (7, 6), _s_f)):
    reg_asia(_n, _fp, _fn)


@kit('asia_rows', 'house_cottage_row', 'house', (6, 5), skirt=True)
def _cottage_row(c):
    """Low plaster-and-timber cottage, about 1.5 floors, eaves at ~5 m, with a lean-to porch roof."""
    W, D, fl = 6, 5, [2.7, 1.9]
    zs = a_shell(c, W, D, fl, ['wall', 'timber'], True, tim=[False, True])
    with on(c, 'F', 0, 0, W, D):
        lattice_window(c, -1.7, 0.75, 1.5, 1.3, 4, 2)
        door_geo(c, 1.4, 1.1, 2.1, False, 'timber')
        hisashi(c, W, 1.0, zs[1] - 0.25)
    with on(c, 'F', 0, zs[1], W, D):
        boards(c, W, fl[1], 0.5)
        for u in (-1.5, 0.0, 1.5):
            lattice_window(c, u, 0.45, 0.8, 0.85, 3, 1)
    a_backsides(c, W, D, zs, fl, True)
    a_roof(c, W, D, zs[-1], 1.9, 'x', True, ov=1.1, oe=0.0)
    col(c, W, D, zs[-1] + 1.9)


@kit('asia_rows', 'house_arch_row', 'house', (5, 6), skirt=True)
def _arch_row(c):
    """Narrow three-storey row house: arched stone doorway, small stoop, battened upper floors."""
    W, D, fl = 5, 6, [2.8, 2.4, 2.2]
    zs = a_shell(c, W, D, fl, ['stone', 'timber', 'timber'], True, tim=[False, True, True])
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, 0, 1.3, 2.4, True, 'stone')
        for k in range(3):                                               # stoop descending from the sill
            bx(c, -0.95, 0.95, -0.3 * (k + 1), -0.3 * k, -0.6, -0.15 * (k + 1), 'stone', bev=True, skip=(5,))
        for u in (-1.6, 1.6):
            lattice_window(c, u, 0.9, 0.9, 1.3, 3, 2)
    for i in (1, 2):
        with on(c, 'F', 0, zs[i], W, D):
            boards(c, W, fl[i], 0.5)
            for u in ((-1.3, 1.3) if i == 1 else (0.0,)):
                lattice_window(c, u, 0.55, 1.0, 1.1, 3, 1)
    a_backsides(c, W, D, zs, fl, True)
    a_roof(c, W, D, zs[-1], 2.6, 'y', True, ov=0.0, oe=0.6)
    gable_window(c, D / 2, 0.6, zs[-1], 2.6)
    col(c, W, D, zs[-1] + 2.6)


@kit('asia', 'house_corner_g', 'house', (8, 8), skirt=True)
def _a_corner(c):
    """L-shaped corner house: two decorated facades at 90 degrees, a tiered corner oriel, three colliders."""
    fl = [2.8, 2.5]
    zs = [0.0, 2.8, 5.3]
    zb, rise = zs[2], 2.0
    lite = c.lod >= 1
    bx(c, -3.08, 3.68, -3.08, 0.68, -1.6, 0.0, 'stone', bev=True)
    bx(c, -3.08, 0.68, 0.52, 3.68, -1.6, 0.0, 'stone', bev=True)
    for i in range(2):
        m = 'wall' if i == 0 else 'timber'
        bx(c, -3.0, 3.6, -3.0, 0.6, zs[i], zs[i + 1], m, bev=True)
        bx(c, -3.0, 0.6, 0.5, 3.6, zs[i], zs[i + 1], m, bev=True)
    for (ox, oy), rot, wd, wl, du in (((0.3, -3.0), 0, 6.6, [[-1.4, 0.4], [-1.4, 0.4, 2.2]], 2.1),
                                      ((-3.0, 0.3), -90, 6.6, [[-0.4, 1.3], [-2.0, -0.4, 1.3]], -2.2)):
        for i, h in enumerate(fl):
            with at(c, (ox, oy, zs[i]), rot):
                if i == 1:
                    boards(c, wd, h, 0.6)
                for u in wl[i]:
                    lattice_window(c, u, (h - 1.1) / 2 + 0.15, 1.1, 1.1, 4 if not lite else 2, 1)
        with at(c, (ox, oy, 0), rot):
            door_geo(c, du, 1.2, 2.2, False, 'timber')
        with at(c, (ox, oy, zs[1] - 0.2), rot):
            hisashi(c, wd - 1.4, 1.0, 0.0)
    for ox, oy, rot in ((3.6, -1.2, 90), (-1.2, 3.6, 180), (2.1, 0.6, 180), (0.6, 2.1, 90)):
        for i, h in enumerate(fl):
            with at(c, (ox, oy, zs[i]), rot):
                boards(c, 3.0, h, 1.0)
                lattice_window(c, 0, (h - 1.0) / 2 + 0.2, 0.9, 1.0, 3, 1)
    bx(c, -3.9, -2.1, -3.9, -2.1, 3.0, 5.2, 'timber', bev=True)           # corner oriel on corbels
    for k in range(4):
        a = k * pi / 2 + pi / 4
        obox(c, (-3.0, -3.0, 2.5), (-3.0 + 0.8 * cos(a), -3.0 + 0.8 * sin(a), 3.0), 0.16, 0.16, 'timber')
    with at(c, (-3.0 - 0.9 * 0.7071, -3.0 - 0.9 * 0.7071, 3.0), -45):
        lattice_window(c, 0, 0.5, 0.8, 1.2, 3, 1)
    khip(c, -3.9, -2.1, -3.9, -2.1, 5.2, 1.0, 0.25)
    kgable(c, -3.0, 3.6, -3.0, 0.6, zb, rise, 'x', 0.8, 0.3, 'wall', 'timber', 0.1, 0.18)
    kgable(c, -3.0, 0.6, -1.2 + 0.3, 3.6, zb, rise, 'y', 0.8, 0.3, 'wall', 'timber', 0.1, 0.18)
    H = zb + rise
    col(c, 6.6, 3.6, H, cx=0.3, cy=-1.2)
    col(c, 3.6, 3.0, H, cx=-1.2, cy=2.1)
    col(c, 1.8, 1.8, 5.2, cx=-3.0, cy=-3.0)


@kit('asia', 'house_passage_h', 'house', (8, 6), skirt=True)
def _a_passage(c):
    """House with a walk-through arched passage (2.4 wide, 2.6 high); colliders leave it open."""
    hw, hd, zg = 4.0, 3.0, 3.0
    for a, b in ((-hw, -1.2), (1.2, hw)):
        bx(c, a, b, -hd, hd, 0, zg, 'wall', bev=True)
        bx(c, a - (0.08 if a < 0 else 0.0), b + (0.0 if a < 0 else 0.08), -hd - 0.08, hd + 0.08, -1.6, 0.0, 'stone', bev=True)
    poly(c, arcpts(1.2, 0, 1.4, pi, 0, 8) + [(1.2, zg), (-1.2, zg)], -hd, hd, 'wall')
    bx(c, -1.2, 1.2, -hd, hd, -0.05, 0.03, 'stone')
    for y, rot in ((-hd, 0), (hd, 180)):
        with at(c, (0, y, 0), rot):
            archframe(c, 1.2, 0.3, 1.4, -0.16, 0, 'stone', bev=True)
    bx(c, -hw, hw, -hd, hd, zg, zg + 2.5, 'timber', bev=True)
    for face, wd in (('F', 8), ('B', 8), ('L', 6), ('R', 6)):
        with on(c, face, 0, 0, 8, 6):
            if face == 'F':
                door_geo(c, -2.9, 1.2, 2.2, False, 'timber')
                lattice_window(c, 2.8, 0.8, 1.6, 1.3, 5, 2)
            elif face == 'B':
                lattice_window(c, -2.8, 0.8, 1.2, 1.2, 3, 1)
                lattice_window(c, 2.8, 0.8, 1.2, 1.2, 3, 1)
            else:
                lattice_window(c, 0, 0.8, 1.2, 1.2, 3, 1)
        with on(c, face, 0, zg, 8, 6):
            boards(c, wd, 2.5, 0.6 if face == 'F' else 0.9)
            for u in ((-2.6, 0.0, 2.6) if face in 'FB' else (-1.2, 1.2)):
                lattice_window(c, u, 0.6, 1.2, 1.2, 4 if face == 'F' else 2, 1)
    with on(c, 'F', 0, 0, 8, 6):
        hisashi(c, 8.8, 1.1, zg - 0.2)
    kgable(c, -hw, hw, -hd, hd, zg + 2.5, 2.2, 'x', 1.2, 0.6, 'wall', 'timber', 0.1, 0.18)
    H = zg + 2.5 + 2.2
    col(c, 2.8, 6.0, H, cx=-2.6)
    col(c, 2.8, 6.0, H, cx=2.6)
    col(c, 2.4, 6.4, H - 2.6, cy=-0.2, z0=2.6)


@kit('asia', 'watch_pavilion', 'landmark', (5.0, 5.0))
def _watch(c):
    """Tiered watch pavilion (~8.5 m): stone base, three timber stages, three stacked hip roofs."""
    bx(c, -2.5, 2.5, -2.5, 2.5, 0, 0.5, 'stone', bev=True)
    for k in range(2):
        bx(c, -1.2, 1.2, -2.5 - 0.3 * (k + 1), -2.5 - 0.3 * k, 0, 0.5 - 0.2 * (k + 1), 'stone', skip=(5,))
    stages = ((1.8, 0.5, 2.9, 1.0, 1.2), (1.2, 3.9, 5.4, 0.9, 1.1), (0.7, 6.4, 7.2, 0.7, 0.9))
    for hx, z0, z1, ov, rise in stages:
        bx(c, -hx, hx, -hx, hx, z0, z1, 'wall' if z0 < 1 else 'timber', bev=True)
        for face in 'FBLR':
            with on(c, face, 0, z0, 2 * hx, 2 * hx):
                lattice_window(c, 0, 0.45 if z0 < 1 else 0.25, min(1.2, hx), 0.85 if z0 > 1 else 1.4, 3, 1)
        khip(c, -hx, hx, -hx, hx, z1, rise, ov)
    with on(c, 'F', 0, 0.5, 3.6, 3.6):
        door_geo(c, 0, 1.0, 2.0, False, 'timber')
    blob(c, 0, 0, 8.7, 0.16, 'gilt')
    col(c, 5.0, 5.0, 0.5)
    col(c, 3.8, 3.8, 8.2)


@kit('asia', 'entrance_asia', 'entrance', (11, 8), skirt=True)
def _entrance_asia(c):
    """The library: stone podium + three wide steps, dark columns, lattice double door and windows,
    two-tier hip roof with upturned corners, plaque `Sign` on the lower fascia, hanging lanterns."""
    hw, hd = 5.5, 4.0
    lite = c.lod >= 1
    bx(c, -hw - 0.1, hw + 0.1, -hd - 0.1, hd + 0.1, -1.6, -0.9, 'stone', bev=True)       # foundation skirt
    bx(c, -hw, hw, -hd, hd, -0.9, 0.0, 'stone', bev=True)                                 # podium
    for k in range(3):
        bx(c, -3.0, 3.0, -hd - 0.35 * (k + 1), -hd - 0.35 * k, -0.9, -0.3 * (k + 1), 'stone', bev=True, skip=(5,))
    bx(c, -4.8, 4.8, -3.4, 3.4, 0, 3.6, 'wall', bev=True)                                 # hall
    for x in (-4.5, -2.7, -0.9, 0.9, 2.7, 4.5):                                           # dark columns
        cyl(c, x, -3.85, 0.0, 3.6, 0.21, 'timber', 8)
        cyl(c, x, -3.85, 0.0, 0.2, 0.3, 'stone', 8)
    bx(c, -5.0, 5.0, -4.1, -3.5, 3.35, 3.7, 'timber')
    with on(c, 'F', 0, 0, 9.6, 6.8):                                                      # hall front wall, y = -3.4
        for u in (-3.3, 3.3):
            lattice_window(c, u, 0.9, 2.0, 1.8, 8, 3, lit=True)
        bx(c, -1.1, 1.1, -0.1, 0, 0, 3.0, 'timber', skip=(5,))
        with special(c, 'Door'):                                                          # double door 1.8 x 2.8
            bx(c, -0.9, 0.9, -0.16, -0.08, 0.0, 2.8, 'door')
            bx(c, -0.02, 0.02, -0.18, -0.16, 0.0, 2.8, 'timber')
            for s in (-1, 1):
                x0, x1 = (0.08, 0.85) if s > 0 else (-0.85, -0.08)
                for i in range(1, 5):
                    xx = x0 + (x1 - x0) * i / 5
                    bx(c, xx - 0.012, xx + 0.012, -0.18, -0.16, 0.5, 2.5, 'timber')
                for z in (0.9, 1.5, 2.1):
                    bx(c, x0, x1, -0.18, -0.16, z - 0.012, z + 0.012, 'timber')
                bx(c, s * 0.14 - 0.02, s * 0.14 + 0.02, -0.21, -0.16, 1.0, 1.4, 'gilt')
    c.empties.append(('DoorMarker', (0.0, -3.4 - 0.18 - 2.6, 0.0)))               # on the sill level, 2.6 m in front of the door face
    bx(c, -4.8, 4.8, -3.4, 3.4, 3.6, 3.8, 'timber')
    bx(c, -3.4, 3.4, -2.2, 2.2, 3.8, 6.5, 'timber', bev=True)                             # upper stage
    for face, wd in (('F', 6.8), ('B', 6.8), ('L', 4.4), ('R', 4.4)):
        with on(c, face, 0, 3.8, 6.8, 4.4):
            for u in ((-2.0, 0.0, 2.0) if wd > 5 else (-1.0, 1.0)):
                lattice_window(c, u, 0.8, 1.0, 1.2, 4, 1, lit=(face == 'F'))
    for face, wd in (('B', 9.6), ('L', 6.8), ('R', 6.8)):                                 # finished hall sides
        with on(c, face, 0, 0, 9.6, 6.8):
            boards(c, wd, 3.6, 0.7)
            for u in ((-2.5, 2.5) if wd > 8 else (-1.8, 1.8)):
                lattice_window(c, u, 0.9, 1.4, 1.8, 5, 2)
    khip(c, -hw, hw, -hd, hd, 3.7, 1.35, 1.3)                                              # lower roof
    khip(c, -3.4, 3.4, -2.2, 2.2, 6.5, 2.2, 1.1)                                           # upper roof
    with special(c, 'Sign'):                                                              # plaque on the lower fascia
        bx(c, -1.6, 1.6, -5.46, -5.38, 2.95, 3.65, 'sign')
    for x0, x1, z0, z1 in ((-1.7, -1.6, 2.9, 3.7), (1.6, 1.7, 2.9, 3.7), (-1.7, 1.7, 3.65, 3.72), (-1.7, 1.7, 2.9, 2.97)):
        bx(c, x0, x1, -5.5, -5.38, z0, z1, 'timber')
    bx(c, -hw - 0.1, hw + 0.1, -5.4, -5.3, 2.75, 3.4, 'timber')
    for x in (-2.6, 2.6):                                                                  # hanging red lanterns
        obox(c, (x, -4.6, 3.35), (x, -4.6, 2.6), 0.03, 0.03, 'timber')
        paper_lantern(c, x, -4.6, 1.9, 0.26, 0.55)
    col(c, 11.0, 8.0, 9.0)


# =====================================================================
# COASTAL ITALY KIT  --  helpers and kit_med_props.glb
# =====================================================================
def mwin(c, u, z, w=0.95, h=1.45, arch=False, shut=True, lit=False, box=False, lintel=True, slats=True):
    """Stucco window: off-white frame, dark pane, green shutters, sill (wall frame; arch = arched top)."""
    r = w / 2
    t = 0.08
    with at(c, (u, 0, z)):
        if arch:
            poly(c, [(-r, 0), (r, 0)] + arcpts(r, 0, h - r, 0, pi, 6), -0.05, 0, 'glass_glow' if lit else 'timber')
            archframe(c, r, 0.1, h - r, -0.1, 0, 'trim')
        else:
            bx(c, -r, r, -0.05, 0, 0, h, 'glass_glow' if lit else 'timber', skip=(0, 5))
            for x0, x1, z0, z1 in ((-r - t, -r, -t, h + t), (r, r + t, -t, h + t), (-r, r, h, h + t), (-r, r, -t, 0)):
                bx(c, x0, x1, -0.1, 0, z0, z1, 'trim', skip=(5,))
            if lintel:
                bx(c, -r - 0.14, r + 0.14, -0.14, 0, h + t, h + t + 0.1, 'trim', skip=(5,))
        bx(c, -r - 0.1, r + 0.1, -0.2, 0, -0.14, -0.04, 'trim', skip=(5,))
        if shut:
            for s in (-1, 1):
                x0 = s * (r + (0.0 if arch else t))
                bx(c, min(x0, x0 + s * 0.46), max(x0, x0 + s * 0.46), -0.07, 0, 0, h, 'shutter', skip=(5,))
                if slats and c.lod < 1:
                    for zz in (h * 0.35, h * 0.7):
                        bx(c, min(x0, x0 + s * 0.46) + 0.04, max(x0, x0 + s * 0.46) - 0.04, -0.09, -0.07, zz, zz + 0.03, 'shutter')
        if box:
            bx(c, -r - 0.05, r + 0.05, -0.4, -0.08, -0.4, -0.12, 'terracotta', skip=(5,))
            for i in range(3):
                blob(c, -r + (2 * r) * (i + 0.5) / 3, -0.24, -0.06, 0.14, 'foliage')
                blob(c, -r + (2 * r) * (i + 0.5) / 3, -0.26, 0.08, 0.09, ('flower_a', 'flower_c', 'flower_b')[i])


def mbalcony(c, u, z, w, d=0.85, pots=True):
    """Wrought-iron balcony with terracotta flower boxes (wall frame)."""
    iron_balcony(c, u, z, w, d)
    if pots:
        with at(c, (u, 0, z + 0.07)):
            n = max(2, int(w / 0.6))
            for i in range(n):
                x = -w / 2 + w * (i + 0.5) / n
                cyl(c, x, -d + 0.2, 0.0, 0.22, 0.12, 'terracotta', 6, r2=0.15)
                blob(c, x, -d + 0.2, 0.34, 0.15, 'foliage')
                blob(c, x + 0.03, -d + 0.18, 0.5, 0.08, ('flower_a', 'flower_c', 'flower_b')[i % 3])


def mcornice(c, w, z, ext=0.0, d=0.28):
    """Cornice band at wall top (wall frame). `ext` extra width each side (0 for flush row houses)."""
    bx(c, -w / 2 - ext, w / 2 + ext, -d, 0, z - 0.1, z + 0.12, 'trim', skip=(5,))
    bx(c, -w / 2 - ext, w / 2 + ext, -d * 0.6, 0, z - 0.25, z - 0.1, 'trim', skip=(5,))


def lemon_pot(c, x, y, z=0.0, s=1.0):
    """Potted lemon tree (terracotta pot, trunk, canopy, lemon fruits)."""
    cyl(c, x, y, z, z + 0.4 * s, 0.2 * s, 'terracotta', 8, r2=0.28 * s)
    cyl(c, x, y, z + 0.4 * s, z + 0.45 * s, 0.3 * s, 'terracotta', 8)
    cyl(c, x, y, z + 0.45 * s, z + 1.0 * s, 0.04 * s, 'timber', 5)
    sphere(c, x, y, z + 1.25 * s, 0.42 * s, 0.42 * s, 0.4 * s, 'foliage', seg=7, rings=3, jit=0.12, seed=3)
    for k in range(5):
        a = k * 1.3
        blob(c, x + 0.36 * s * cos(a), y + 0.36 * s * sin(a), z + (1.1 + 0.15 * (k % 3)) * s, 0.065 * s, 'lemon')


def parasol(c, x, y, z, r, h, mats=('cloth', 'trim')):
    """Umbrella canopy: 8 alternating wedges."""
    V = [(x, y, z + h)] + [(x + r * cos(2 * pi * i / 8), y + r * sin(2 * pi * i / 8), z) for i in range(8)]
    F = [(0, 1 + i, 1 + (i + 1) % 8) for i in range(8)]
    piece(c, V, F + [tuple(range(1, 9))], [mats[i % 2] for i in range(8)] + ['timber'], False)
    cyl(c, x, y, z + h, z + h + 0.12, 0.03, 'metal', 5)


def bougain_geo(c, w, h, nx=5, ny=6, seed=0):
    """Bougainvillea over a wall: leaf base + dense magenta / pink flower clusters (wall frame)."""
    bx(c, -w / 2, w / 2, -0.07, 0, 0, h, 'foliage', skip=(0, 5))
    for j in range(ny):
        for i in range(nx):
            x = -w / 2 + w * (i + 0.5) / nx + (_h(i, j, seed + 1) - 0.5) * 0.3
            z = h * (j + 0.5) / ny + (_h(i, j, seed + 2) - 0.5) * 0.3
            blob(c, x, -0.1 - _h(i, j, seed + 3) * 0.08, z, 0.2 + _h(i, j, seed + 4) * 0.1, 'foliage')
            blob(c, x + 0.05, -0.27, z + 0.05, 0.16 + 0.05 * _h(i, j, seed + 5), 'flower_a' if (i + j) % 3 else 'flower_b')


def bougain_arch(c, r=1.3, spring=1.4, n=13):
    """Garland of bougainvillea following an arch (wall frame, centred on the arch)."""
    for k, (x, z) in enumerate(arcpts(r, 0, spring, 0, pi, n - 1)):
        blob(c, x, -0.12, z, 0.2, 'foliage')
        blob(c, x, -0.26, z + 0.04, 0.15 + 0.03 * (k % 2), 'flower_a' if k % 3 else 'flower_b')
    for s in (-1, 1):
        for j in range(3):
            blob(c, s * (r + 0.05), -0.2, spring - 0.3 - 0.35 * j, 0.14, 'flower_a')
            blob(c, s * (r + 0.1), -0.14, spring - 0.45 - 0.35 * j, 0.14, 'foliage')


def stucco_wall(c, h, x0=-1.0, x1=1.0, th=0.3, band=True):
    """Stucco wall with coping, flush ends, a few exposed-stone patches (front = -Y)."""
    bx(c, x0, x1, -th, th, 0, h, 'wall')
    if band:
        bx(c, x0, x1, -th - 0.03, -th, 0, 0.18, 'trim', skip=(5,))
    for k in range(2):
        xm = x0 + 0.3 + (x1 - x0 - 0.9) * _h(k, int(h * 3), 9)
        bx(c, xm, xm + 0.5, -th - 0.02, -th, h * 0.35, h * 0.35 + 0.35, 'stone', skip=(5,))
    bx(c, x0, x1, -th - 0.07, th + 0.07, h, h + 0.12, 'trim')


# ---- stairs: terracotta treads, stone edge lines, stucco side walls with coping
for _n, _steps, _fp in (('med_stairs_s', 5, (3.0, 1.75)), ('med_stairs_m', 10, (3.0, 3.5)), ('med_stairs_l', 16, (3.0, 5.6))):
    kit('med_props', _n, fp=_fp)(lambda c, n=_steps: stairs(c, n, tread='terracotta', wall='wall', cap='trim', edge='stone', moss=False))


@kit('med_props', 'med_landing', fp=(3.0, 3.0))
def _mlanding(c):
    bx(c, -1.2, 1.2, 0, 3, 0, 0.2, 'terracotta', bev=True)
    for k in range(3):
        bx(c, -1.2, 1.2, k + 0.95, k + 1.0, 0.2, 0.212, 'stone')
    for s in (-1, 1):
        x0, x1 = (1.2, 1.5) if s > 0 else (-1.5, -1.2)
        bx(c, x0, x1, 0, 3, 0, 0.6, 'wall')
        bx(c, x0 - 0.04, x1 + 0.04, -0.02, 3.02, 0.6, 0.72, 'trim')
        col(c, 0.4, 3.0, 0.72, cx=s * 1.3, cy=1.5)
    col(c, 2.4, 3.0, 0.2, cy=1.5)
    c.extras.update(rise=0.0, run=3.0, width=3.0, steps=0, step_rise=0.0, step_tread=0.0, climb='flat')


# ---- walls and fences (tile along X, flush ends at +-1)
@kit('med_props', 'terrace_wall_section', fp=(2.0, 0.7))
def _tws(c):
    stucco_wall(c, 1.5)
    col(c, 2.0, 0.74, 1.62)


@kit('med_props', 'terrace_wall_tall', fp=(2.0, 0.9))
def _twt(c):
    stucco_wall(c, 3.0, th=0.4)
    col(c, 2.0, 0.94, 3.12)


@kit('med_props', 'terrace_wall_corner', fp=(2.0, 2.0))
def _twc(c):
    bx(c, -0.3, 0.3, -0.3, 0.3, 0, 1.5, 'wall')
    bx(c, 0.3, 1.0, -0.3, 0.3, 0, 1.5, 'wall')
    bx(c, -0.3, 0.3, 0.3, 1.0, 0, 1.5, 'wall')
    for a, b, d, e in ((-0.37, 0.37, -0.37, 0.37), (0.3, 1.0, -0.37, 0.37), (-0.37, 0.37, 0.3, 1.0)):
        bx(c, a, b, d, e, 1.5, 1.62, 'trim')
    bx(c, -0.33, 1.0, -0.33, -0.3, 0, 0.18, 'trim', skip=(5,))
    bx(c, -0.33, -0.3, -0.33, 1.0, 0, 0.18, 'trim', skip=(5,))
    col(c, 1.3, 0.74, 1.62, cx=0.35)
    col(c, 0.74, 0.7, 1.62, cy=0.65)


@kit('med_props', 'parapet_wall_section', fp=(2.0, 0.6))
def _parapet(c):
    masonry(c, 1.0, th=0.25, seed=6, moss_n=0)
    for i in range(3):                                          # thin iron handrail on slim posts
        x = -0.85 + 0.85 * i
        bx(c, x - 0.015, x + 0.015, -0.015, 0.015, 1.12, 1.5, 'metal')
    obox(c, (-1.0, 0, 1.5), (1.0, 0, 1.5), 0.03, 0.03, 'metal')
    obox(c, (-1.0, 0, 1.3), (1.0, 0, 1.3), 0.02, 0.02, 'metal')
    col(c, 2.0, 0.62, 1.12)


@kit('med_props', 'garden_wall_low', fp=(2.0, 0.5))
def _gwl(c):
    stucco_wall(c, 1.0, th=0.22)
    col(c, 2.0, 0.5, 1.12)


@kit('med_props', 'picket_fence_section', fp=(2.0, 0.1))
def _picket(c):
    for s in (-1, 1):
        bx(c, 0.94 if s > 0 else -1.0, 1.0 if s > 0 else -0.94, -0.04, 0.04, 0, 1.1, 'shutter')
    for z in (0.25, 0.75):
        bx(c, -1, 1, 0.03, 0.08, z, z + 0.08, 'shutter')
    for i in range(10):
        x = -0.9 + 0.2 * i
        poly(c, [(x, 0), (x + 0.14, 0), (x + 0.14, 0.95), (x + 0.07, 1.05), (x, 0.95)], -0.03, 0.03, 'shutter')
    col(c, 2.0, 0.12, 1.1)


# ---- attachables (role prop, extras attach 1, no collider)
@kit('med_props', 'balcony_iron_small', fp=(1.4, 0.9), attach=True)
def _bis(c):
    mbalcony(c, 0, 0, 1.3)


@kit('med_props', 'balcony_iron_wide', fp=(3.0, 0.9), attach=True)
def _biw(c):
    mbalcony(c, 0, 0, 2.8)


@kit('med_props', 'awning_striped', fp=(2.4, 1.1), attach=True)
def _awn_s(c):
    awning(c, 0, 0.0, 2.4, d=1.0, drop=0.4)


@kit('med_props', 'awning_white', fp=(2.4, 1.1), attach=True)
def _awn_w(c):
    n = 6
    for i in range(n):
        x = -1.2 + 2.4 * (i + 0.5) / n
        obox(c, (x, -0.05, 0.4), (x, -1.0, 0.0), 2.4 / n, 0.06, 'trim', up=(1, 0, 0))
    bx(c, -1.2, 1.2, -1.05, -0.98, -0.1, 0.0, 'trim')
    obox(c, (-1.15, 0, -0.2), (-1.15, -0.95, 0.0), 0.03, 0.03, 'metal')
    obox(c, (1.15, 0, -0.2), (1.15, -0.95, 0.0), 0.03, 0.03, 'metal')


@kit('med_props', 'bougainvillea_panel', fp=(2.0, 0.4), attach=True)
def _bpanel(c):
    bougain_geo(c, 2.0, 2.5, 5, 6)


@kit('med_props', 'bougainvillea_arch', fp=(3.0, 0.4), attach=True)
def _barch(c):
    bougain_arch(c)


@kit('med_props', 'hanging_sign_iron', fp=(1.4, 0.8), attach=True)
def _hsign(c):
    bx(c, -0.06, 0.06, -0.04, 0, -0.1, 0.9, 'metal', skip=(5,))
    pts = [(0, -0.02, 0.8), (0, -0.25, 0.95), (0, -0.55, 0.92), (0, -0.85, 0.82)]
    for a, b in zip(pts[:-1], pts[1:]):
        obox(c, a, b, 0.035, 0.035, 'metal')
    for z, y in ((0.55, -0.12), (0.4, -0.2)):
        obox(c, (0, -0.02, z + 0.3), (0, y - 0.3, z), 0.025, 0.025, 'metal')
    for x in (-0.3, 0.3):
        obox(c, (x, -0.6, 0.93), (x, -0.6, 0.62), 0.012, 0.012, 'metal')
    bx(c, -0.4, 0.4, -0.64, -0.58, 0.18, 0.62, 'sign')              # blank board
    for x0, x1, z0, z1 in ((-0.43, -0.4, 0.15, 0.65), (0.4, 0.43, 0.15, 0.65), (-0.43, 0.43, 0.62, 0.65), (-0.43, 0.43, 0.15, 0.18)):
        bx(c, x0, x1, -0.66, -0.56, z0, z1, 'timber')
    lantern_box(c, 0, -0.85, 0.2, 0.2, 0.3)


def ornate_lantern_geo(c):
    bx(c, -0.07, 0.07, -0.04, 0, -0.1, 0.5, 'metal', skip=(5,))
    pts = [(0, -0.02, 0.35), (0, -0.2, 0.5), (0, -0.4, 0.5), (0, -0.55, 0.38)]
    for a, b in zip(pts[:-1], pts[1:]):
        obox(c, a, b, 0.035, 0.035, 'metal')
    blob(c, 0, -0.2, 0.55, 0.05, 'gilt')
    lantern_box(c, 0, -0.55, -0.15, 0.3, 0.5)


@kit('med_props', 'wall_lantern_ornate', fp=(0.6, 0.7), attach=True)
def _wlo(c):
    ornate_lantern_geo(c)


@kit('med_props', 'seahorse_plaque', fp=(1.0, 0.15), attach=True)
def _seahorse(c):
    bx(c, -0.45, 0.45, -0.05, 0, 0, 1.4, 'majolica', skip=(5,))
    for x0, x1, z0, z1 in ((-0.5, -0.45, -0.05, 1.45), (0.45, 0.5, -0.05, 1.45), (-0.5, 0.5, 1.4, 1.45), (-0.5, 0.5, -0.05, 0.0)):
        bx(c, x0, x1, -0.08, 0, z0, z1, 'trim', skip=(5,))
    sh = [(-0.05, 1.15), (0.1, 1.2), (0.22, 1.1), (0.15, 0.98), (0.2, 0.85), (0.12, 0.65), (0.18, 0.45), (0.08, 0.3),
          (-0.08, 0.3), (-0.14, 0.4), (-0.04, 0.5), (-0.1, 0.7), (-0.18, 0.85), (-0.14, 1.0), (-0.2, 1.1)]
    poly(c, sh, -0.08, -0.05, 'water')


@kit('med_props', 'shrine_niche', fp=(0.8, 0.5), attach=True)
def _niche(c):
    bx(c, -0.35, 0.35, -0.2, 0, 0, 0.95, 'trim', skip=(5,), bev=True)
    poly(c, [(-0.22, 0.1), (0.22, 0.1)] + arcpts(0.22, 0, 0.55, 0, pi, 5), -0.23, -0.2, 'timber')
    blob(c, 0, -0.26, 0.35, 0.09, 'wall')
    bx(c, -0.05, 0.05, -0.28, -0.24, 0.12, 0.2, 'glass_glow')
    gable(c, -0.4, 0.4, -0.3, 0.0, 0.95, 0.25, 'y', 0.06, 0.08, ridge=False)


@kit('med_props', 'laundry_line', fp=(3.0, 0.1), attach=True)
def _laundry(c):
    pts = [(-1.5 + 0.25 * k, 0, -0.15 * (1 - ((k - 6) / 6.0) ** 2)) for k in range(13)]
    for a, b in zip(pts[:-1], pts[1:]):
        obox(c, a, b, 0.015, 0.015, 'timber')
    for x, m, w, h in ((-0.8, 'cloth', 0.45, 0.55), (0.0, 'flag_c', 0.5, 0.7), (0.8, 'flag_a', 0.4, 0.5)):
        z = -0.15 * (1 - (x / 1.5) ** 2)
        bx(c, x - w / 2, x + w / 2, -0.015, 0.015, z - h, z - 0.02, m)
        bx(c, x - w / 2 - 0.01, x - w / 2 + 0.03, -0.02, 0.02, z - 0.1, z + 0.0, 'wood_light')


@kit('med_props', 'bunting_string', fp=(4.0, 0.1), attach=True)
def _bunting(c):
    f = lambda x: -0.35 * (1 - (x / 2.0) ** 2)
    xs = [-2.0 + 4.0 * k / 12 for k in range(13)]
    for a, b in zip(xs[:-1], xs[1:]):
        obox(c, (a, 0, f(a)), (b, 0, f(b)), 0.015, 0.015, 'timber')
    for i in range(12):
        x = -1.83 + (3.66 * i) / 11
        poly(c, [(x - 0.11, f(x)), (x + 0.11, f(x)), (x, f(x) - 0.28)], -0.008, 0.008, ('flag_a', 'flag_b', 'flag_c')[i % 3])


# ---- ground props
@kit('med_props', 'amphora_big', fp=(0.8, 0.8))
def _amphora(c):
    prof = [(0.15, 0.0), (0.3, 0.2), (0.38, 0.5), (0.3, 0.75), (0.13, 0.95), (0.13, 1.02), (0.2, 1.1)]
    for (r0, z0), (r1, z1) in zip(prof[:-1], prof[1:]):
        cyl(c, 0, 0, z0, z1, r0, 'terracotta', 8, r2=r1)
    for s in (-1, 1):
        obox(c, (s * 0.15, 0, 0.98), (s * 0.34, 0, 0.7), 0.05, 0.05, 'terracotta')
    col(c, 0.7, 0.7, 1.1)


@kit('med_props', 'flower_pot_big', fp=(0.9, 0.9))
def _fpb(c):
    cyl(c, 0, 0, 0, 0.5, 0.25, 'terracotta', 8, r2=0.36)
    cyl(c, 0, 0, 0.5, 0.58, 0.39, 'terracotta', 8)
    for i, (x, y) in enumerate(((0, 0), (0.22, 0.05), (-0.2, 0.08), (0.05, -0.22), (0.05, 0.25))):
        sphere(c, x, y, 0.72, 0.2, 0.2, 0.16, 'foliage', seg=6, rings=3)
        blob(c, x, y, 0.9, 0.11, ('flower_a', 'flower_b', 'flower_c', 'flower_a', 'flower_b')[i])
    col(c, 0.75, 0.75, 0.95)


@kit('med_props', 'lemon_tree_pot', fp=(1.0, 1.0))
def _ltp(c):
    lemon_pot(c, 0, 0, 0.0, 1.0)
    col(c, 0.7, 0.7, 1.8)


@kit('med_props', 'herb_planter', fp=(1.1, 0.5))
def _herb(c):
    bx(c, -0.5, 0.5, -0.2, 0.2, 0, 0.35, 'terracotta', bev=True)
    for i in range(5):
        sphere(c, -0.4 + 0.2 * i, 0, 0.45, 0.13, 0.13, 0.12, 'foliage', seg=5, rings=3)
    blob(c, 0.1, 0.0, 0.58, 0.05, 'flower_c')
    col(c, 1.0, 0.4, 0.6)


@kit('med_props', 'cafe_table_umbrella', fp=(2.6, 2.6))
def _ctu(c):
    cyl(c, 0, 0, 0.7, 0.75, 0.45, 'wood_light', 10)
    cyl(c, 0, 0, 0.0, 0.7, 0.04, 'metal', 6)
    cyl(c, 0, 0, 0.0, 0.06, 0.25, 'metal', 6)
    for a in (0.0, pi):
        x, y = 0.85 * cos(a), 0.85 * sin(a)
        bx(c, x - 0.22, x + 0.22, y - 0.22, y + 0.22, 0.44, 0.48, 'wood_light')
        for sx in (-0.2, 0.2):
            for sy in (-0.2, 0.2):
                bx(c, x + sx - 0.015, x + sx + 0.015, y + sy - 0.015, y + sy + 0.015, 0.0, 0.44, 'metal')
        bx(c, x + 0.2 * cos(a) - 0.2 * abs(sin(a)) - 0.02, x + 0.2 * cos(a) + 0.2 * abs(sin(a)) + 0.02,
           y + 0.2 * sin(a) - 0.2 * abs(cos(a)) - 0.02, y + 0.2 * sin(a) + 0.2 * abs(cos(a)) + 0.02, 0.5, 0.95, 'wood_light')
    cyl(c, 0.0, 0.0, 0.75, 2.2, 0.025, 'metal', 5)
    parasol(c, 0, 0, 2.2, 1.25, 0.4)
    col(c, 2.2, 1.0, 0.95)


@kit('med_props', 'parasol_big', fp=(3.2, 3.2))
def _pbig(c):
    cyl(c, 0, 0, 0, 0.12, 0.3, 'stone', 8)
    cyl(c, 0, 0, 0.12, 2.6, 0.04, 'wood_light', 6)
    parasol(c, 0, 0, 2.5, 1.6, 0.55, ('cloth', 'trim'))
    col(c, 0.5, 0.5, 2.5)


@kit('med_props', 'fruit_stand', fp=(2.0, 1.0))
def _fruit(c):
    for sx in (-0.9, 0.9):
        bx(c, sx - 0.04, sx + 0.04, -0.4, -0.32, 0, 1.0, 'wood_light')
        bx(c, sx - 0.04, sx + 0.04, 0.32, 0.4, 0, 1.6, 'wood_light')
    bx(c, -1.0, 1.0, -0.45, 0.35, 0.6, 0.7, 'wood_light')
    bx(c, -1.0, 1.0, -0.5, 0.4, 0.0, 0.1, 'wood_light')
    for i, m in enumerate(('lemon', 'terracotta', 'lemon', 'flower_a')):
        x = -0.75 + 0.5 * i
        bx(c, x - 0.22, x + 0.22, -0.35, 0.05, 0.7, 0.84, 'wood_light')
        for k in range(4):
            blob(c, x - 0.12 + 0.08 * k, -0.15 + 0.05 * (k % 2), 0.9, 0.07, m)
    obox(c, (0, 0.38, 1.6), (0, -0.55, 1.35), 2.0, 0.05, 'cloth', up=(1, 0, 0))
    col(c, 2.0, 0.9, 1.0)


@kit('med_props', 'fish_crate_stack', fp=(1.3, 0.9))
def _fish(c):
    bx(c, -0.6, 0.05, -0.4, 0.1, 0, 0.35, 'wood_light', bev=True)
    bx(c, -0.05, 0.6, -0.3, 0.3, 0, 0.35, 'wood_light', bev=True)
    bx(c, -0.4, 0.2, -0.3, 0.1, 0.35, 0.7, 'wood_light', bev=True)
    for k in range(5):
        sphere(c, -0.45 + 0.17 * k, -0.15, 0.4 if k < 3 else 0.74, 0.1, 0.045, 0.045, 'trim', seg=5, rings=3)
    col(c, 1.3, 0.9, 0.7)


@kit('med_props', 'bench_stone', fp=(1.8, 0.6))
def _bstone(c):
    for sx in (-0.7, 0.7):
        bx(c, sx - 0.12, sx + 0.12, -0.25, 0.25, 0, 0.4, 'stone', bev=True)
    bx(c, -0.9, 0.9, -0.28, 0.28, 0.4, 0.52, 'stone', bev=True)
    col(c, 1.8, 0.56, 0.52)


@kit('med_props', 'lamp_post_med', fp=(0.7, 0.7))
def _lpm(c):
    cyl(c, 0, 0, 0, 0.3, 0.2, 'metal', 8, r2=0.14, bev=True)
    cyl(c, 0, 0, 0.3, 3.3, 0.06, 'metal', 8)
    cyl(c, 0, 0, 1.0, 1.1, 0.1, 'metal', 8)
    for s in (-1, 1):
        obox(c, (0, 0, 3.0), (s * 0.4, 0, 3.35), 0.035, 0.035, 'metal')
    cyl(c, 0, 0, 3.3, 3.38, 0.14, 'metal', 8)
    lantern_box(c, 0, 0, 3.38, 0.4, 0.6)
    col(c, 0.4, 0.4, 3.4)


@kit('med_props', 'fountain_wall', fp=(1.4, 0.9), attach=True)
def _fwall(c):
    bx(c, -0.6, 0.6, -0.12, 0, 0, 1.8, 'stone', bev=True, skip=(5,))
    poly(c, [(-0.3, 1.2), (0.3, 1.2)] + arcpts(0.3, 0, 1.2, 0, pi, 5), -0.16, -0.12, 'wall')
    cyl(c, 0, -0.2, 1.0, 1.05, 0.05, 'gilt', 6)
    tube(c, 0, -0.5, 0.25, 0.55, 0.42, 0.5, 'stone', seg=10, bev=True)
    cyl(c, 0, -0.5, 0.05, 0.38, 0.45, 'water', 10)
    blob(c, 0, -0.14, 1.45, 0.08, 'gilt')


# ---- plants and trees
@kit('med_props', 'olive_tree', fp=(4.0, 4.0), budget='tree')
def _olive(c):
    limb(c, [(0, 0, 0), (-0.15, 0.1, 0.8), (0.2, 0.0, 1.5), (-0.1, -0.1, 2.3)], 0.5, 0.28)
    limb(c, [(-0.1, -0.1, 2.1), (-0.8, 0.2, 3.0)], 0.2, 0.12)
    limb(c, [(0.1, 0.0, 2.2), (0.9, -0.1, 3.1)], 0.2, 0.12)
    for i, (x, y, z, r) in enumerate([(0, 0, 3.8, 1.5), (1.2, -0.2, 3.5, 1.1), (-1.2, 0.3, 3.4, 1.2), (0.1, 0.1, 4.7, 1.0), (0.3, -1.0, 3.3, 0.9)]):
        sphere(c, x, y, z, r, r, r * 0.65, 'foliage', seg=8, rings=3, jit=0.15, seed=i + 60)
    col(c, 0.6, 0.6, 2.4)


@kit('med_props', 'cypress_tall', fp=(1.8, 1.8), budget='tree')
def _cypress(c):
    cyl(c, 0, 0, 0, 1.0, 0.16, 'timber', 6, r2=0.12)
    prof = [(0.55, 0.8), (0.8, 2.0), (0.88, 3.6), (0.8, 5.2), (0.55, 6.7), (0.28, 7.6), (0.0, 8.2)]
    for (r0, z0), (r1, z1) in zip(prof[:-1], prof[1:]):
        cyl(c, 0, 0, z0, z1, r0, 'foliage', 7, r2=r1)
    col(c, 0.4, 0.4, 2.0)


@kit('med_props', 'umbrella_pine', fp=(7.0, 7.0), budget='tree')
def _upine(c):
    limb(c, [(0, 0, 0), (0.15, 0.1, 2.0), (-0.1, 0.0, 4.5), (0.2, -0.1, 6.5), (0.0, 0.0, 7.8)], 0.55, 0.3)
    for s in range(3):
        a = s * 2.1
        limb(c, [(0, 0, 7.4), (1.5 * cos(a), 1.5 * sin(a), 8.3), (2.6 * cos(a), 2.6 * sin(a), 8.7)], 0.22, 0.14)
    for i, (x, y, z, r) in enumerate([(0, 0, 8.8, 3.4), (2.4, 0.8, 8.5, 2.2), (-2.4, -0.8, 8.5, 2.3), (0.4, -2.4, 8.4, 2.0), (-0.4, 2.4, 8.5, 2.0)]):
        sphere(c, x, y, z, r, r, r * 0.3, 'foliage', seg=9, rings=3, jit=0.1, seed=i + 70)
    col(c, 0.7, 0.7, 7.5)


@kit('med_props', 'agave_cluster', role='plant', fp=(1.4, 1.4))
def _agave(c):
    for k in range(12):
        a = k * 30 + 7
        leaf(c, 0.04 * cos(radians(a)), 0.04 * sin(radians(a)), 0.0, a, 0.45 + 0.08 * (k % 3), 0.2, 0.28, 'foliage')
    blob(c, 0, 0, 0.12, 0.08, 'moss')


@kit('med_props', 'prickly_pear', role='plant', fp=(1.4, 1.4))
def _pear(c):
    pads = [(0, 0, 0.3, 0.3), (0.35, 0.0, 0.65, 0.26), (-0.3, 0.1, 0.7, 0.25), (0.45, 0.0, 1.0, 0.22), (-0.1, -0.1, 1.0, 0.24)]
    for i, (x, y, z, r) in enumerate(pads):
        sphere(c, x, y, z, r, r * 0.3, r * 1.1, 'foliage', seg=6, rings=3, jit=0.08, seed=i + 80)
    for x, z in ((0.45, 1.25), (-0.1, 1.28), (0.35, 0.9)):
        blob(c, x, -0.08, z, 0.07, 'flower_a')
    col(c, 1.0, 0.5, 1.2)


@kit('med_props', 'oleander_bush', role='plant', fp=(1.6, 1.6))
def _oleander(c):
    for i, (x, y, z, r) in enumerate([(0, 0, 0.7, 0.7), (0.5, 0.1, 0.6, 0.5), (-0.5, -0.1, 0.65, 0.52)]):
        sphere(c, x, y, z, r, r, r * 1.0, 'foliage', seg=7, rings=3, jit=0.12, seed=i + 90)
    for k in range(10):
        a = k * 2.4
        blob(c, 0.55 * cos(a), 0.55 * sin(a), 1.0 + 0.25 * _h(k, 1, 9), 0.1, ('flower_b', 'flower_c')[k % 2])
    col(c, 1.4, 1.4, 1.5)


@kit('med_props', 'bougainvillea_bush', role='plant', fp=(1.8, 1.8))
def _bbush(c):
    for i, (x, y, z, r) in enumerate([(0, 0, 0.6, 0.7), (0.55, 0.1, 0.55, 0.5), (-0.5, 0.0, 0.6, 0.5)]):
        sphere(c, x, y, z, r, r, r * 0.9, 'foliage', seg=7, rings=3, jit=0.12, seed=i + 100)
    for k in range(16):
        a = k * 2.4
        blob(c, 0.6 * cos(a), 0.6 * sin(a), 0.7 + 0.45 * _h(k, 2, 9), 0.13, 'flower_a' if k % 4 else 'flower_b')
    col(c, 1.5, 1.5, 1.4)


# ---- boats and rocks
def gozzo(c, hull):
    """Wooden fishing boat ~4.5 m: coloured hull, bench, engine box, oar."""
    outer = [(0, -2.25), (0.45, -1.7), (0.72, -0.6), (0.78, 0.7), (0.66, 1.7), (0.5, 2.25),
             (-0.5, 2.25), (-0.66, 1.7), (-0.78, 0.7), (-0.72, -0.6), (-0.45, -1.7)]
    inner = [(x * 0.86, y * 0.9) for x, y in outer]
    ringprism(c, outer, inner, 0.0, 0.65, hull, 'wood_light', 'trim')
    polyx(c, [(-2.1, 0.0), (2.1, 0.0), (2.1, 0.12), (-2.1, 0.12)], -0.65, 0.65, 'wood_light')
    bx(c, -0.05, 0.05, -2.3, -1.7, 0.4, 0.85, hull)                 # raised stem
    for y in (-0.7, 0.3, 1.2):
        bx(c, -0.62, 0.62, y, y + 0.22, 0.32, 0.38, 'wood_light')
    bx(c, -0.3, 0.3, 1.5, 2.0, 0.12, 0.55, 'metal', bev=True)
    obox(c, (0.4, 0.8, 0.7), (1.1, -1.2, 0.55), 0.05, 0.05, 'wood_light')
    bx(c, 0.9, 1.15, -1.45, -1.0, 0.5, 0.6, 'wood_light')
    col(c, 1.6, 4.5, 0.65)


for _n, _h_ in (('gozzo_a', 'hull_a'), ('gozzo_b', 'hull_b'), ('gozzo_c', 'hull_c')):
    kit('med_props', _n, role='boat', fp=(1.6, 4.5))(lambda c, hh=_h_: gozzo(c, hh))


@kit('med_props', 'sea_stack', fp=(3.0, 3.0))
def _stack(c):
    sphere(c, 0, 0, 3.5, 1.3, 1.2, 3.5, 'stone', seg=8, rings=6, jit=0.18, seed=11)
    sphere(c, 0.3, 0.1, 1.0, 1.8, 1.6, 1.0, 'stone', seg=8, rings=4, jit=0.2, seed=12)
    sphere(c, -0.2, 0.0, 6.7, 0.6, 0.55, 0.5, 'foliage', seg=6, rings=3, jit=0.2, seed=13)
    col(c, 2.4, 2.4, 7.0)


@kit('med_props', 'cliff_chunk_a', role='rock', fp=(11.0, 9.0))
def _cliff_a(c):
    sphere(c, 0, 0, 3.0, 5.4, 4.4, 3.2, 'stone', seg=10, rings=6, jit=0.3, seed=21)
    sphere(c, 2.0, 1.0, 5.4, 2.6, 2.2, 1.4, 'foliage', seg=7, rings=3, jit=0.25, seed=22)
    col(c, 9.0, 7.5, 5.0, z0=0.0)


@kit('med_props', 'cliff_chunk_b', role='rock', fp=(7.0, 6.0))
def _cliff_b(c):
    sphere(c, 0, 0, 2.6, 3.4, 3.0, 2.8, 'stone', seg=9, rings=6, jit=0.3, seed=31)
    sphere(c, -1.0, 0.4, 4.6, 1.6, 1.4, 1.0, 'moss', seg=6, rings=3, jit=0.25, seed=32)
    col(c, 5.8, 5.0, 4.4, z0=0.0)


@kit('med_props', 'cliff_chunk_c', role='rock', fp=(5.0, 4.4))
def _cliff_c(c):                                                          # about 5 m wide, 3.5 m tall
    sphere(c, 0, 0, 1.5, 2.2, 1.9, 1.6, 'stone', seg=9, rings=5, jit=0.3, seed=41)
    sphere(c, -0.5, 0.3, 2.8, 0.9, 0.8, 0.4, 'moss', seg=6, rings=3, jit=0.25, seed=42)
    col(c, 4.2, 3.7, 3.2)


@kit('med_props', 'cliff_chunk_d', role='rock', fp=(3.5, 3.0))
def _cliff_d(c):                                                          # about 3.5 m wide, 2.5 m tall
    sphere(c, 0, 0, 1.0, 1.7, 1.4, 1.2, 'stone', seg=8, rings=5, jit=0.3, seed=51)
    sphere(c, 0.4, -0.2, 1.95, 0.55, 0.45, 0.25, 'foliage', seg=5, rings=3, jit=0.2, seed=52)
    col(c, 3.0, 2.6, 2.2)


# =====================================================================
# kit_med.glb / kit_med_rows.glb  --  pastel stucco houses (skirt to y=-1.6), landmarks, library
# =====================================================================
TAN20 = 0.364                                            # tan(20 deg): low roof pitch


def m_roof(c, W, D, zb, axis, row, hip=False, ov=0.4, oe=0.3):
    """Terracotta barrel-tile roof, ~20 deg pitch. Rows: gable only, flush shared sides (no overhang there)."""
    hw, hd = W / 2, D / 2
    if row:
        if axis == 'y':
            ov = 0.0
        else:
            oe = 0.0
    if hip and not row:
        rise = (min(hw, hd) + ov) * TAN20
        khip(c, -hw, hw, -hd, hd, zb, rise, ov, up=0.0)
        return rise
    hs = (D if axis == 'x' else W) / 2
    rise = hs * TAN20
    gable(c, -hw, hw, -hd, hd, zb, rise, axis, ov, oe, 'roof', 'wall', 'trim', True, 'roof')
    return rise


def m_belts(c, W, D, zs, row):
    """Floor-line belts, top cornice (flush at the sides for rows)."""
    with on(c, 'F', 0, 0, W, D):
        for z in zs[1:-1]:
            bx(c, -W / 2, W / 2, -0.08, 0, z - 0.08, z + 0.08, 'trim', skip=(5,))
        mcornice(c, W, zs[-1], 0.0, 0.3)
    with on(c, 'B', 0, 0, W, D):
        mcornice(c, W, zs[-1], 0.0, 0.3)


def m_backsides(c, W, D, zs, fl, row):
    for face, wd in (('B', W), ('L', D), ('R', D)):
        if row and face in 'LR':
            continue
        for i, h in enumerate(fl):
            with on(c, face, 0, zs[i], W, D):
                for u in ([-wd * 0.25, wd * 0.25] if face == 'B' else [0.0]):
                    mwin(c, u, (h - 1.4) / 2 + 0.25, 0.9, 1.4, shut=False, lintel=False, slats=False)
        if not row and face != 'B':
            with on(c, face, 0, 0, W, D):
                mcornice(c, wd, zs[-1], 0.0, 0.3)


def _m_a(c, row):
    W, D, fl = 6, 6, [2.8, 2.7, 2.6, 2.5]
    zs = a_shell(c, W, D, fl, ['wall'] * 4, row, tim=[False] * 4, belt='trim')
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, 0, 1.3, 2.3, True, 'trim')
        for u in (-1.9, 1.9):
            mwin(c, u, 0.9, 0.9, 1.5, arch=True)
    for i in (1, 2, 3):
        with on(c, 'F', 0, zs[i], W, D):
            for u in (-1.7, 1.7):
                mwin(c, u, 0.55, 0.9, 1.5)
                if i < 3:
                    mbalcony(c, u, 0.4, 1.3)
    m_belts(c, W, D, zs, row)
    m_backsides(c, W, D, zs, fl, row)
    rise = m_roof(c, W, D, zs[-1], 'x', row, hip=True)
    col(c, W, D, zs[-1] + rise)


def _m_b(c, row):
    W, D, fl = 7, 6, [3.0, 2.8, 2.6]
    zs = a_shell(c, W, D, fl, ['wall'] * 3, row, tim=[False] * 3, belt='trim')
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, 2.3, 1.3, 2.4, True, 'trim')
        mwin(c, -1.3, 0.5, 2.3, 2.3, arch=True, lit=True, shut=False)       # arched shop window
        awning(c, -1.3, 2.75, 2.9)
    for i in (1, 2):
        with on(c, 'F', 0, zs[i], W, D):
            for u in (-2.2, 0.0, 2.2):
                mwin(c, u, 0.5, 0.95, 1.5)
    m_belts(c, W, D, zs, row)
    m_backsides(c, W, D, zs, fl, row)
    rise = m_roof(c, W, D, zs[-1], 'x', row, hip=True)
    col(c, W, D, zs[-1] + rise)


def _m_c(c, row):
    W, D, fl = 7, 6, [2.8, 2.7, 2.6]
    hw, hd = W / 2, D / 2
    zs = a_shell(c, W, D, fl, ['wall'] * 3, row, tim=[False] * 3, belt='trim')
    zb = zs[-1]
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, -1.8, 1.2, 2.3, True, 'trim')
        mwin(c, 1.8, 0.7, 1.1, 1.6, arch=True)
    for i in (1, 2):
        with on(c, 'F', 0, zs[i], W, D):
            for u in (-2.0, 0.0, 2.0):
                mwin(c, u, 0.5, 0.95, 1.5)
            if i == 1:
                mbalcony(c, 0, 0.35, 2.2)
    m_belts(c, W, D, zs, row)
    m_backsides(c, W, D, zs, fl, row)
    sx = 0.0 if row else 0.1                                              # roof terrace with parapet, pergola, lemon tree
    bx(c, -hw, hw, -hd, hd, zb, zb + 0.1, 'terracotta')
    for a, b, d, e in ((-hw, hw, -hd, -hd + 0.25), (-hw, hw, hd - 0.25, hd), (-hw, -hw + 0.25, -hd, hd), (hw - 0.25, hw, -hd, hd)):
        bx(c, a, b, d, e, zb + 0.1, zb + 1.0, 'wall')
        bx(c, a, b, d, e, zb + 1.0, zb + 1.1, 'trim')
    for px in (-2.4, 0.4):
        for py in (-1.2, 1.4):
            bx(c, px - 0.1, px + 0.1, py - 0.1, py + 0.1, zb + 0.1, zb + 2.5, 'timber')
    for py in (-1.2, 1.4):
        bx(c, -2.6, 0.6, py - 0.1, py + 0.1, zb + 2.5, zb + 2.65, 'wood_light')
    for i in range(7):
        x = -2.5 + 0.5 * i
        bx(c, x - 0.04, x + 0.04, -1.3, 1.5, zb + 2.65, zb + 2.72, 'wood_light')
    blob(c, -1.0, 0.1, zb + 2.8, 0.3, 'foliage')
    blob(c, 0.0, 0.3, zb + 2.8, 0.2, 'flower_a')
    lemon_pot(c, 2.3, 1.6, zb + 0.1, 0.9)
    col(c, W, D, zb + 1.1)


def _m_d(c, row):
    W, D, fl = 5, 6, [2.8, 2.6, 2.5, 2.4]
    zs = a_shell(c, W, D, fl, ['wall'] * 4, row, tim=[False] * 4, belt='trim')
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, -1.0, 1.2, 2.3, True, 'trim')
        mwin(c, 1.3, 0.8, 0.9, 1.6, arch=True)
    for i in (1, 2, 3):
        with on(c, 'F', 0, zs[i], W, D):
            for u in (-1.2, 1.2):
                mwin(c, u, 0.5, 0.85, 1.6, arch=True)
    with on(c, 'F', 0, zs[1], W, D):
        mbalcony(c, 0, 0.3, 3.2)                                           # one wide iron balcony
    m_belts(c, W, D, zs, row)
    m_backsides(c, W, D, zs, fl, row)
    rise = m_roof(c, W, D, zs[-1], 'y', row)
    col(c, W, D, zs[-1] + rise)


def _m_e(c, row):
    W, D, fl = 7, 6, [2.6, 2.4]
    hw, hd = W / 2, D / 2
    zs = a_shell(c, W, D, fl, ['wall', 'wall'], row, tim=[False, False], belt='trim')
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, 0.6, 1.2, 2.2, True, 'trim')
        mwin(c, 2.3, 0.8, 0.9, 1.4)
        for i in range(8):                                                  # external stone stair to the upper door
            bx(c, -3.3 + 0.2 * i, -3.1 + 0.2 * i, -0.85, 0, 0, 0.325 * (i + 1), 'stone', bev=True, skip=(5,))
        bx(c, -1.7, -0.7, -0.85, 0, 2.45, 2.6, 'stone', skip=(5,))
        obox(c, (-3.3, -0.85, 1.05), (-1.7, -0.85, 3.2), 0.04, 0.04, 'metal')
        obox(c, (-1.7, -0.85, 3.2), (-0.7, -0.85, 3.2), 0.04, 0.04, 'metal')
    with on(c, 'F', 0, zs[1], W, D):
        door_geo(c, -1.2, 1.0, 2.0, True, 'trim')
        mwin(c, 1.2, 0.5, 0.9, 1.4)
        if not row:
            mwin(c, 2.7, 0.5, 0.8, 1.4)
    with on(c, 'F', 0, 0, W, D):
        for px in (1.0, 3.2):
            bx(c, px - 0.08, px + 0.08, -1.7, -1.54, 0, 2.5, 'timber')
        bx(c, 0.9, 3.3, -1.7, 0.0, 2.5, 2.62, 'wood_light', skip=(5,))
        for k in range(6):
            bx(c, 0.95 + 0.4 * k, 1.03 + 0.4 * k, -1.7, 0.0, 2.62, 2.68, 'wood_light', skip=(5,))
        for k in range(5):
            blob(c, 1.2 + 0.5 * k, -0.9, 2.82, 0.22, 'foliage')
            blob(c, 1.3 + 0.5 * k, -0.9, 2.98, 0.1, 'flower_c')
    m_belts(c, W, D, zs, row)
    m_backsides(c, W, D, zs, fl, row)
    rise = m_roof(c, W, D, zs[-1], 'x', row, hip=True)
    col(c, W, D, zs[-1] + rise)


def _m_f(c, row):
    W, D, fl = 7, 6, [2.8, 2.7]
    hw, hd = W / 2, D / 2
    zs = a_shell(c, W, D, fl, ['wall', 'wall'], row, tim=[False, False], belt='trim')
    z0 = zs[2]
    z1 = z0 + 3.0
    SK = 0.06 if row else 0.0
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, 0, 1.3, 2.3, True, 'trim')
        for u in (-2.2, 2.2):
            mwin(c, u, 0.8, 0.95, 1.6, arch=True)
    with on(c, 'F', 0, zs[1], W, D):
        for u in (-2.2, 0.0, 2.2):
            mwin(c, u, 0.5, 0.95, 1.5)
        mbalcony(c, 0, 0.3, 1.2)
    # open arched loggia on the top floor: slab, back wall, side walls, lintel band, three arches on slim piers
    bx(c, -hw + SK, hw - SK, -hd, hd, z0, z0 + 0.2, 'trim', bev=True)
    bx(c, -hw + SK, hw - SK, hd - 0.5, hd, z0 + 0.2, z1, 'wall', bev=True)
    for s_ in (-1, 1):
        bx(c, min(s_ * hw, s_ * (hw - 0.5)), max(s_ * hw, s_ * (hw - 0.5)), -hd, hd, z0 + 0.2, z1, 'wall', bev=True)
    bx(c, -hw, hw, -hd, -hd + 0.5, z1 - 0.5, z1, 'wall', bev=True)
    with on(c, 'F', 0, z0, W, D):
        for u in (-1.9, 0.0, 1.9):
            with at(c, (u, 0, 0.2)):
                archframe(c, 0.8, 0.18, 1.4, -0.3, 0, 'trim', bev=True)
        for u in (-0.95, 0.95):
            bx(c, u - 0.1, u + 0.1, -0.3, 0, 0.2, 2.5, 'trim', skip=(5,))
        bx(c, -hw, hw, -0.1, 0, z1 - z0 - 0.1, z1 - z0 + 0.12, 'trim', skip=(5,))
    bx(c, -hw + 0.6, hw - 0.6, hd - 0.52, hd - 0.5, z0 + 0.3, z0 + 2.4, 'timber')
    zs2 = zs + [z1]
    m_belts(c, W, D, zs2, row)
    m_backsides(c, W, D, zs[:3], fl, row)
    rise = m_roof(c, W, D, z1, 'x', row, hip=True)
    col(c, W, D, z1 + rise)


def reg_med(name, fp, fn):
    kit('med', name, 'house', fp, skirt=True)(lambda c: fn(c, False))
    kit('med_rows', name + '_row', 'house', fp, skirt=True)(lambda c: fn(c, True))


for _n, _fp, _fn in (('house_med_a', (6, 6), _m_a), ('house_med_b', (7, 6), _m_b), ('house_med_c', (7, 6), _m_c),
                     ('house_med_d', (5, 6), _m_d), ('house_med_e', (7, 6), _m_e), ('house_med_f', (7, 6), _m_f)):
    reg_med(_n, _fp, _fn)


@kit('med_rows', 'house_cottage_row', 'house', (6, 5), skirt=True)
def _m_cottage_row(c):
    """Low cream cottage (about 1.5 floors) with a lean pergola porch."""
    W, D, fl = 6, 5, [2.7, 2.1]
    zs = a_shell(c, W, D, fl, ['wall', 'wall'], True, tim=[False, False], belt='trim')
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, 1.3, 1.1, 2.1, True, 'trim')
        mwin(c, -1.6, 0.8, 0.9, 1.4)
        bx(c, -2.9, -0.3, -1.3, 0.0, 2.4, 2.5, 'wood_light', skip=(5,))
        for px in (-2.8, -0.4):
            bx(c, px - 0.07, px + 0.07, -1.3, -1.16, 0, 2.4, 'timber')
        for k in range(4):
            blob(c, -2.5 + 0.6 * k, -0.7, 2.62, 0.2, 'foliage')
    with on(c, 'F', 0, zs[1], W, D):
        for u in (-1.5, 0.0, 1.5):
            mwin(c, u, 0.4, 0.8, 1.2)
    m_belts(c, W, D, zs, True)
    m_backsides(c, W, D, zs, fl, True)
    rise = m_roof(c, W, D, zs[-1], 'x', True)
    col(c, W, D, zs[-1] + rise)


@kit('med_rows', 'house_arch_row', 'house', (5, 6), skirt=True)
def _m_arch_row(c):
    """Narrow stucco row house: arched stone doorway, small stoop, arched windows above."""
    W, D, fl = 5, 6, [2.9, 2.7, 2.5]
    zs = a_shell(c, W, D, fl, ['wall'] * 3, True, tim=[False] * 3, belt='trim')
    with on(c, 'F', 0, 0, W, D):
        door_geo(c, 0, 1.3, 2.4, True, 'stone')
        for k in range(3):
            bx(c, -0.95, 0.95, -0.3 * (k + 1), -0.3 * k, -0.6, -0.15 * (k + 1), 'stone', bev=True, skip=(5,))
        for u in (-1.6, 1.6):
            mwin(c, u, 0.8, 0.8, 1.5, arch=True)
    for i in (1, 2):
        with on(c, 'F', 0, zs[i], W, D):
            for u in (-1.3, 1.3):
                mwin(c, u, 0.5, 0.85, 1.5, arch=(i == 2))
    with on(c, 'F', 0, zs[1], W, D):
        mbalcony(c, 0, 0.3, 1.6)
    m_belts(c, W, D, zs, True)
    m_backsides(c, W, D, zs, fl, True)
    rise = m_roof(c, W, D, zs[-1], 'y', True)
    col(c, W, D, zs[-1] + rise)


@kit('med', 'house_corner_g', 'house', (8, 8), skirt=True)
def _m_corner(c):
    """L-shaped corner house, two decorated facades, rounded corner balcony, three colliders."""
    fl = [2.9, 2.8, 2.7]
    zs = [0.0, 2.9, 5.7, 8.4]
    zb = zs[3]
    bx(c, -3.08, 3.68, -3.08, 0.68, -1.6, 0.0, 'stone', bev=True)
    bx(c, -3.08, 0.68, 0.52, 3.68, -1.6, 0.0, 'stone', bev=True)
    for i in range(3):
        bx(c, -3.0, 3.6, -3.0, 0.6, zs[i], zs[i + 1], 'wall', bev=True)
        bx(c, -3.0, 0.6, 0.5, 3.6, zs[i], zs[i + 1], 'wall', bev=True)
    for (ox, oy), rot, wl, du in (((0.3, -3.0), 0, [[-1.4, 0.4], [-1.4, 0.4, 2.2], [-1.0, 1.0]], 2.1),
                                  ((-3.0, 0.3), -90, [[-0.4, 1.3], [-2.0, 0.4], [-1.0, 1.0]], -2.2)):
        for i in range(3):
            with at(c, (ox, oy, zs[i]), rot):
                for u in wl[i]:
                    mwin(c, u, 0.55 if i else 0.8, 0.9, 1.5, arch=(i == 0), lintel=True)
                bx(c, -3.3, 3.3, -0.08, 0, fl[i] - 0.08 + 0.0, fl[i] + 0.08, 'trim', skip=(5,))
        with at(c, (ox, oy, 0), rot):
            door_geo(c, du, 1.2, 2.3, True, 'trim')
        with at(c, (ox, oy, zs[1]), rot):
            if rot == 0:
                mbalcony(c, wl[1][1], 0.4, 1.3)
    for ox, oy, rot in ((3.6, -1.2, 90), (-1.2, 3.6, 180), (2.1, 0.6, 180), (0.6, 2.1, 90)):
        for i in range(3):
            with at(c, (ox, oy, zs[i]), rot):
                mwin(c, 0, 0.7, 0.9, 1.4, shut=False, lintel=False, slats=False)
    z1 = zs[1]                                                             # rounded corner balcony
    cyl(c, -3.0, -3.0, z1 - 0.05, z1 + 0.05, 1.05, 'metal', 10)
    for k in range(7):
        a = pi + k * (pi / 2) / 6
        bx(c, -3.0 + 0.98 * cos(a) - 0.012, -3.0 + 0.98 * cos(a) + 0.012, -3.0 + 0.98 * sin(a) - 0.012, -3.0 + 0.98 * sin(a) + 0.012, z1 + 0.05, z1 + 1.0, 'metal')
    for k in range(6):
        a0, a1 = pi + k * (pi / 2) / 6, pi + (k + 1) * (pi / 2) / 6
        obox(c, (-3.0 + 0.98 * cos(a0), -3.0 + 0.98 * sin(a0), z1 + 1.0), (-3.0 + 0.98 * cos(a1), -3.0 + 0.98 * sin(a1), z1 + 1.0), 0.03, 0.03, 'metal')
    lemon_pot(c, -3.5, -3.5, z1 + 0.05, 0.6)
    for z in zs[1:3]:
        bx(c, -3.1, 3.7, -3.12, -3.0, z - 0.08, z + 0.08, 'trim', skip=(5,))
    gable(c, -3.0, 3.6, -3.0, 0.6, zb, 1.8 * TAN20, 'x', 0.4, 0.3, 'roof', 'wall', 'trim', True, 'roof')
    gable(c, -3.0, 0.6, -1.2 + 0.3, 3.6, zb, 1.8 * TAN20, 'y', 0.4, 0.3, 'roof', 'wall', 'trim', True, 'roof')
    H = zb + 1.8 * TAN20
    col(c, 6.6, 3.6, H, cx=0.3, cy=-1.2)
    col(c, 3.6, 3.0, H, cx=-1.2, cy=2.1)
    col(c, 2.1, 2.1, zs[1] + 0.2, cx=-3.0, cy=-3.0)


@kit('med', 'house_passage_h', 'house', (8, 6), skirt=True)
def _m_passage(c):
    """Pastel house over a walk-through arched passage (2.4 x 2.6), bougainvillea over the arch."""
    hw, hd, zg = 4.0, 3.0, 3.0
    for a, b in ((-hw, -1.2), (1.2, hw)):
        bx(c, a, b, -hd, hd, 0, zg, 'wall', bev=True)
        bx(c, a - (0.08 if a < 0 else 0.0), b + (0.0 if a < 0 else 0.08), -hd - 0.08, hd + 0.08, -1.6, 0.0, 'stone', bev=True)
    poly(c, arcpts(1.2, 0, 1.4, pi, 0, 8) + [(1.2, zg), (-1.2, zg)], -hd, hd, 'wall')
    bx(c, -1.2, 1.2, -hd, hd, -0.05, 0.03, 'stone')
    for y, rot in ((-hd, 0), (hd, 180)):
        with at(c, (0, y, 0), rot):
            archframe(c, 1.2, 0.28, 1.4, -0.16, 0, 'trim', bev=True)
    with at(c, (0, -hd - 0.1, 0)):
        bougain_arch(c, 1.35, 1.4)
    fl = [2.8, 2.6]
    zs = [zg, zg + 2.8, zg + 5.4]
    for i in range(2):
        bx(c, -hw, hw, -hd, hd, zs[i], zs[i + 1], 'wall', bev=True)
    for face, wd in (('F', 8), ('B', 8), ('L', 6), ('R', 6)):
        with on(c, face, 0, 0, 8, 6):
            if face == 'F':
                door_geo(c, -2.9, 1.2, 2.2, True, 'trim')
                mwin(c, 2.8, 0.8, 1.0, 1.5, arch=True)
            elif face == 'B':
                mwin(c, -2.8, 0.8, 0.9, 1.4, shut=False, lintel=False, slats=False)
                mwin(c, 2.8, 0.8, 0.9, 1.4, shut=False, lintel=False, slats=False)
            else:
                mwin(c, 0, 0.8, 0.9, 1.4, shut=False, lintel=False, slats=False)
        for i in range(2):
            with on(c, face, 0, zs[i], 8, 6):
                if face == 'F':
                    for u in (-2.6, 0.0, 2.6):
                        mwin(c, u, 0.6, 0.95, 1.5)
                else:
                    for u in ((-2.2, 2.2) if face == 'B' else (0.0,)):
                        mwin(c, u, 0.6, 0.9, 1.4, shut=False, lintel=False, slats=False)
    with on(c, 'F', 0, zs[1], 8, 6):
        mbalcony(c, 0, 0.35, 2.4)
    with on(c, 'F', 0, 0, 8, 6):
        for z in zs:
            bx(c, -hw, hw, -0.08, 0, z - 0.08, z + 0.08, 'trim', skip=(5,))
        mcornice(c, 8, zs[-1], 0.0, 0.3)
    rise = hd * TAN20
    gable(c, -hw, hw, -hd, hd, zs[-1], rise, 'x', 0.4, 0.3, 'roof', 'wall', 'trim', True, 'roof')
    H = zs[-1] + rise
    col(c, 2.8, 6.0, H, cx=-2.6)
    col(c, 2.8, 6.0, H, cx=2.6)
    col(c, 2.4, 6.4, H - 2.6, cy=-0.2, z0=2.6)


@kit('med', 'church_dome', 'landmark', (7, 9))
def _church(c):
    """Church with a majolica-tiled dome and a bell tower beside it (~16 m)."""
    bx(c, -3.5, 0.9, -4.5, 2.5, 0, 7.5, 'wall', bev=True)
    with at(c, (-1.3, -4.5, 0)):
        door_geo(c, 0, 1.6, 3.0, True, 'trim')
        bx(c, -2.2, 2.2, -0.15, 0, 5.4, 5.55, 'trim', skip=(5,))
        poly(c, circle(0.55, 0, 6.3, 12), -0.1, 0.0, 'glass_glow')
        for u in (-1.5, 1.5):
            mwin(c, u, 1.4, 0.7, 1.8, arch=True, shut=False)
    gable(c, -3.5, 0.9, -4.5, 2.5, 7.5, 2.2 * 0.5, 'y', 0.3, 0.3, 'roof', 'wall', 'trim', True, 'roof')
    cyl(c, -1.3, 0.0, 7.6, 9.8, 1.7, 'wall', 8, bev=True)                   # drum
    for k in range(4):
        a = k * pi / 2 + pi / 4
        with at(c, (-1.3 + 1.66 * cos(a), 0.0 + 1.66 * sin(a), 8.0), math.degrees(a) + 90):
            mwin(c, 0, 0, 0.6, 1.4, arch=True, shut=False, lit=True)
    sphere(c, -1.3, 0.0, 9.8, 1.85, 1.85, 1.7, 'majolica', seg=8, rings=4)   # majolica-tiled dome
    for k in range(8):
        a = k * pi / 4
        blob(c, -1.3 + 1.2 * cos(a), 0.0 + 1.2 * sin(a), 10.9, 0.12, 'lemon')
    cyl(c, -1.3, 0.0, 11.4, 12.4, 0.45, 'wall', 8)
    sphere(c, -1.3, 0.0, 12.4, 0.55, 0.55, 0.5, 'majolica', seg=6, rings=3)
    obox(c, (-1.3, 0, 12.9), (-1.3, 0, 13.7), 0.08, 0.08, 'gilt')
    obox(c, (-1.55, 0, 13.4), (-1.05, 0, 13.4), 0.08, 0.08, 'gilt')
    bx(c, 1.0, 3.5, -3.0, -0.5, 0, 13.0, 'wall', bev=True)                   # bell tower
    for z in (4.0, 9.6, 13.0):
        bx(c, 0.9, 3.6, -3.1, -0.4, z - 0.1, z + 0.1, 'trim')
    for px, py, rot in ((2.25, -3.0, 0), (2.25, -0.5, 180), (1.0, -1.75, -90), (3.5, -1.75, 90)):   # belfry openings
        with at(c, (px, py, 10.0), rot):
            mwin(c, 0, 0, 1.0, 2.4, arch=True, shut=False)
    with at(c, (2.25, -3.0, 0)):
        mwin(c, 0, 5.5, 0.6, 1.4, arch=True, shut=False)
    sphere(c, 2.25, -1.75, 13.0, 1.6, 1.6, 1.4, 'majolica', seg=8, rings=4)
    obox(c, (2.25, -1.75, 14.3), (2.25, -1.75, 15.9), 0.09, 0.09, 'gilt')
    obox(c, (1.9, -1.75, 15.4), (2.6, -1.75, 15.4), 0.09, 0.09, 'gilt')
    col(c, 4.4, 7.0, 8.6, cx=-1.3, cy=-1.0)
    col(c, 2.5, 2.5, 14.0, cx=2.25, cy=-1.75)


@kit('med', 'lookout_pergola', 'landmark', (6, 4))
def _lookout(c):
    c.extras['facing_exempt'] = 1                                          # open structure: no door/glass
    bx(c, -3.0, 3.0, -2.0, 2.0, 0, 0.45, 'stone', bev=True)
    for a, b, d, e in ((-3.0, 3.0, 1.75, 2.0), (-3.0, -2.75, -2.0, 2.0), (2.75, 3.0, -2.0, 2.0)):
        bx(c, a, b, d, e, 0.45, 1.45, 'wall')
        bx(c, a - 0.05, b + 0.05, d - 0.05, e + 0.05, 1.45, 1.57, 'trim')
        col(c, b - a + 0.1, e - d + 0.1, 1.57, cx=(a + b) / 2, cy=(d + e) / 2)
    for px in (-2.3, 2.3):
        for py in (-1.3, 1.1):
            bx(c, px - 0.1, px + 0.1, py - 0.1, py + 0.1, 0.45, 2.9, 'timber')
            col(c, 0.2, 0.2, 2.9, cx=px, cy=py)
    for py in (-1.3, 1.1):
        bx(c, -2.5, 2.5, py - 0.1, py + 0.1, 2.9, 3.05, 'wood_light')
    for i in range(9):
        x = -2.4 + 0.6 * i
        bx(c, x - 0.05, x + 0.05, -1.4, 1.2, 3.05, 3.12, 'wood_light')
    for i in range(10):
        blob(c, -2.4 + 0.5 * i, -1.3 + 0.5 * (i % 3), 3.28, 0.2, 'foliage')
        blob(c, -2.3 + 0.5 * i, -1.2 + 0.4 * (i % 3), 3.42, 0.1, 'flower_a')
    bx(c, -1.0, 1.0, 1.0, 1.4, 0.45, 0.95, 'stone', bev=True)
    col(c, 2.0, 0.4, 0.95, cy=1.2, z0=0.0)


@kit('med', 'entrance_med', 'entrance', (11, 8), skirt=True)
def _entrance_med(c):
    """Grand three-floor palazzo: arched ground floor, plaque, balcony with lemon pots, shutters,
    terracotta hip roof, corner cupola with a majolica dome, wide steps."""
    hw, hd = 5.5, 4.0
    zs = [0.0, 4.0, 7.0, 9.8]
    zb = zs[3]
    lite = c.lod >= 1
    bx(c, -hw - 0.1, hw + 0.1, -hd - 0.1, hd + 0.1, -1.6, -0.6, 'stone', bev=True)
    bx(c, -hw, hw, -hd, hd, -0.6, 0.0, 'stone', bev=True)
    for k in range(3):
        bx(c, -3.0, 3.0, -hd - 0.4 * (k + 1), -hd - 0.4 * k, -0.6, -0.2 * (k + 1), 'stone', bev=True, skip=(5,))
    for i in range(3):
        bx(c, -hw, hw, -hd, hd, zs[i], zs[i + 1], 'wall', bev=True)
    with at(c, (0, -hd, 0)):                                                # ---- ground-floor arcade
        archframe(c, 0.9, 0.25, 1.9, -0.2, 0, 'trim', bev=True)
        bx(c, -1.15, 1.15, -0.3, 0, 0, 0.1, 'stone', skip=(5,))
        for s in (-1, 1):
            with at(c, (s * 3.3, 0, 0)):
                bx(c, -1.4, 1.4, -0.1, 0, 0, 0.9, 'trim', skip=(5,))
                poly(c, [(-1.3, 0.9), (1.3, 0.9)] + arcpts(1.3, 0, 2.3, 0, pi, 8), -0.06, 0, 'glass_glow')
                bx(c, -0.02, 0.02, -0.08, 0, 0.9, 3.6, 'trim', skip=(5,))
                bx(c, -1.3, 1.3, -0.08, 0, 2.0, 2.06, 'trim', skip=(5,))
                archframe(c, 1.3, 0.2, 2.3, -0.15, 0, 'trim', bev=True)
            bx(c, s * 1.55 - 0.25, s * 1.55 + 0.25, -0.28, 0, 0, 3.7, 'trim', skip=(5,))
            bx(c, s * 1.55 - 0.32, s * 1.55 + 0.32, -0.32, 0, 3.55, 3.7, 'trim', skip=(5,))
            bx(c, min(s * 4.85, s * 5.5), max(s * 4.85, s * 5.5), -0.25, 0, 0, 3.7, 'trim', skip=(5,))
        with special(c, 'Sign'):                                            # plaque 3.2 x 0.7 above the central arch
            bx(c, -1.6, 1.6, -0.34, -0.26, 3.2, 3.9, 'sign')
        for x0, x1, z0, z1 in ((-1.7, -1.6, 3.15, 3.95), (1.6, 1.7, 3.15, 3.95), (-1.7, 1.7, 3.9, 3.95), (-1.7, 1.7, 3.15, 3.2)):
            bx(c, x0, x1, -0.36, -0.24, z0, z1, 'gilt')
        mcornice(c, 11, 4.0, 0.12, 0.45)
        with special(c, 'Door'):                                            # arched double door 1.8 x 2.8, centred
            poly(c, [(-0.9, 0.0), (0.9, 0.0)] + arcpts(0.9, 0, 1.9, 0, pi, 8), -0.12, -0.04, 'door')
            bx(c, -0.02, 0.02, -0.14, -0.04, 0.0, 2.8, 'timber')
            for s in (-1, 1):
                x0, x1 = (0.1, 0.8) if s > 0 else (-0.8, -0.1)
                bx(c, x0, x1, -0.14, -0.12, 0.3, 1.4, 'wood_light')
                bx(c, x0, x1, -0.14, -0.12, 1.6, 2.0, 'glass_glow')
                bx(c, s * 0.14 - 0.02, s * 0.14 + 0.02, -0.17, -0.12, 0.95, 1.4, 'gilt')
        for s in (-1, 1):
            with at(c, (s * 5.15, -0.28, 0)):
                with at(c, (0, 0, 1.9)):
                    ornate_lantern_geo(c)
    c.empties.append(('DoorMarker', (0.0, -hd - 0.12 - 2.6, 0.0)))
    with at(c, (0, -hd, zs[1])):                                            # ---- balcony over the door
        mbalcony(c, 0, 0.0, 3.4, d=1.1, pots=False)
        for s in (-1, 1):
            lemon_pot(c, s * 1.3, -0.75, 0.07, 0.9)
        poly(c, [(-0.55, 0), (0.55, 0)] + arcpts(0.55, 0, 1.6, 0, pi, 6), -0.05, 0, 'glass_glow')
        archframe(c, 0.55, 0.12, 1.6, -0.1, 0, 'trim')
        for u in (-4.0, -2.0, 2.0, 4.0):
            mwin(c, u, 0.3, 1.0, 1.9, shut=True)
    with at(c, (0, -hd, zs[2])):
        for u in (-4.0, -2.0, 0.0, 2.0, 4.0):
            mwin(c, u, 0.3, 0.95, 1.5, shut=True)
    with on(c, 'F', 0, 0, 11, 8):
        for z in zs[1:3]:
            bx(c, -hw, hw, -0.1, 0, z - 0.1, z + 0.1, 'trim', skip=(5,))
        mcornice(c, 11, zb, 0.12, 0.45)
    for face, wd in (('B', 11), ('L', 8), ('R', 8)):                        # finished back and sides
        for i in range(3):
            with on(c, face, 0, zs[i], 11, 8):
                for u in ([-3.5, 0.0, 3.5] if wd > 9 else [-2.2, 2.2]):
                    mwin(c, u, 0.8 if i == 0 else 0.5, 0.95, 1.6 if i == 0 else 1.5, shut=not lite, slats=False)
        with on(c, face, 0, 0, 11, 8):
            mcornice(c, wd, zb, 0.0, 0.3)
    rise = (min(hw, hd) + 0.5) * TAN20
    khip(c, -hw, hw, -hd, hd, zb, rise, 0.5, up=0.0)
    bx(c, -4.9, -3.7, -3.7, -2.5, zb - 0.1, zb + 1.2, 'wall', bev=True)     # corner cupola
    for k in range(4):
        a = k * pi / 2
        with at(c, (-4.3 + 0.6 * cos(a), -3.1 + 0.6 * sin(a), zb + 0.2), math.degrees(a) - 90):
            mwin(c, 0, 0, 0.4, 0.8, arch=True, shut=False, lit=(k == 3))
    sphere(c, -4.3, -3.1, zb + 1.2, 0.8, 0.8, 0.7, 'majolica', seg=8, rings=4)
    blob(c, -4.3, -3.1, zb + 1.95, 0.1, 'gilt')
    col(c, 11.0, 8.0, zb + rise)


# =====================================================================
# ASSEMBLY DEMO (mediterranean): a 4 m lane descending to the harbour in terraces joined by stairs
# =====================================================================
DEMO_WATER_Z = -0.5            # the demo sea plane; boats float here, rocks and the sea stack sink below it
ROCK_DEPTH = 0.5               # lowest point of the big rocks sits at least this far BELOW the water plane
LANE_HALF, CLEAR_STRIP = 2.0, 2.4   # facade plane |y| = LANE_HALF; keep |y| < CLEAR_STRIP/2 free of ground props


def build_demo_med(x0, y0):
    coll = make_collection('DEMO_MED')
    kits = ('shared', 'med_props', 'med', 'med_rows')
    by = {r['spec']['name']: r['root'] for r in BUILT if r['spec']['kit'] in kits}
    SP = {r['spec']['name']: r['spec'] for r in BUILT if r['spec']['kit'] in kits}
    FP = {n: s['fp'] for n, s in SP.items()}
    gm, sm, lm = (demo_mat('demo_m_ground', '#8a9a5b'), demo_mat('demo_m_rock', '#9c8f80'),
                  demo_mat('demo_m_lane', '#b5a48e'))
    wm = demo_mat('demo_m_sea', '#2f78b8', alpha=0.6)                 # semi-transparent: submerged parts stay visible
    RISE, RUN, TL, OFFS = 1.8, 3.5, 13.0, LANE_HALF
    xs = [k * (TL + RUN) for k in range(4)]
    zt = [5.4 - RISE * k for k in range(4)]
    xe = xs[3] + TL
    warnings = []

    def half(name):                                                # half the footprint of a prop's collider(s)
        r = by.get(name)
        hs = [max(ch.scale.x, ch.scale.y) / 2 for ch in (r.children if r else []) if ch.name.startswith('Collider_')]
        return max(hs) if hs else 0.0

    def low(name):                                                 # lowest local Z of a root's meshes
        r = by.get(name)
        zs_ = [v.co.z for ch in (r.children if r else []) if ch.type == 'MESH' for v in ch.data.vertices]
        return min(zs_) if zs_ else 0.0

    def put(name, x, y, z, rot=0.0):
        if name not in by:
            return None
        sp = SP[name]
        ground = not sp['attach'] and sp['role'] not in ('house', 'entrance', 'landmark', 'boat') \
            and not name.startswith('med_stairs') and x <= xe
        if ground and abs(y) - half(name) < CLEAR_STRIP / 2 - 1e-6 and abs(y) < 5.0:
            warnings.append('%s at y=%.2f intrudes into the %.1f m clear lane strip' % (name, y, CLEAR_STRIP))
        if sp['attach'] and name != 'bunting_string' and abs(abs(y) - LANE_HALF) > 0.01 and abs(y) < 5.0 and x <= xe:
            warnings.append('attachable %s at |y|=%.2f is not on the facade plane (|y|=%.1f)' % (name, abs(y), LANE_HALF))
        return clone_root(by[name], (x0 + x, y0 + y, z), rot, coll)

    for k in range(4):
        xa, xb = (xs[k] - 10.0) if k == 0 else xs[k], xs[k] + TL
        yy = 24.0 if k == 0 else 11.0
        z = zt[k]
        quad3('m_top%d' % k, [(x0 + xa, y0 - yy, z), (x0 + xb, y0 - yy, z), (x0 + xb, y0 + yy, z), (x0 + xa, y0 + yy, z)], gm, coll)
        quad3('m_face%d' % k, [(x0 + xb, y0 - yy, z - 7), (x0 + xb, y0 + yy, z - 7), (x0 + xb, y0 + yy, z), (x0 + xb, y0 - yy, z)], sm, coll)
        quad3('m_lane%d' % k, [(x0 + xa, y0 - 2.0, z + 0.02), (x0 + xb, y0 - 2.0, z + 0.02), (x0 + xb, y0 + 2.0, z + 0.02), (x0 + xa, y0 + 2.0, z + 0.02)], lm, coll)
        if k < 3:
            xt, xl = xs[k] + TL, xs[k] + TL + RUN
            for ya, yb in ((1.6, 11.0), (-11.0, -1.6)):
                quad3('m_bank%d_%s' % (k, ya), [(x0 + xt, y0 + ya, zt[k]), (x0 + xl, y0 + ya, zt[k + 1]),
                                                (x0 + xl, y0 + yb, zt[k + 1]), (x0 + xt, y0 + yb, zt[k])], gm, coll)
            put('med_stairs_m', xl, 0.0, zt[k + 1], pi / 2)       # low end at the lower terrace, climbs toward -X
            side = 1 if k % 2 == 0 else -1                        # ONE pot per flight, beside the stair wall, alternating sides
            put('lemon_tree_pot', xl + 0.4, side * 2.0, zt[k + 1])
    # sea (semi-transparent) and the ground below
    quad3('m_sea', [(x0 + xe, y0 - 60, DEMO_WATER_Z), (x0 + xe + 80, y0 - 60, DEMO_WATER_Z),
                    (x0 + xe + 80, y0 + 60, DEMO_WATER_Z), (x0 + xe, y0 + 60, DEMO_WATER_Z)], wm, coll)
    quad3('m_seabed', [(x0 + xe, y0 - 60, DEMO_WATER_Z - 9), (x0 + xe + 80, y0 - 60, DEMO_WATER_Z - 9),
                       (x0 + xe + 80, y0 + 60, DEMO_WATER_Z - 9), (x0 + xe, y0 + 60, DEMO_WATER_Z - 9)], sm, coll)
    quad3('m_below', [(x0 - 20, y0 - 60, -7), (x0 + xe, y0 - 60, -7), (x0 + xe, y0 + 60, -7), (x0 - 20, y0 + 60, -7)], gm, coll)
    put('entrance_med', -5.2, 0.0, zt[0] + 0.6, pi / 2)          # library at the top
    rows = [(['house_med_a_row', 'house_med_b_row'], ['house_med_d_row', 'house_med_c_row']),
            (['house_med_f_row', 'house_arch_row'], ['house_med_e_row', 'house_cottage_row']),
            (['house_med_c_row', 'house_med_d_row'], ['house_med_b_row', 'house_med_a_row']),
            (['house_cottage_row', 'house_med_e_row'], ['house_med_f_row', 'house_arch_row'])]
    for k, (left, right) in enumerate(rows):
        for side, names in ((1, left), (-1, right)):
            x = xs[k] + 0.4
            for n_, nm in enumerate(names):
                w, d = FP.get(nm, (6, 6))
                cx = x + w / 2
                rot = 0.0 if side > 0 else pi
                put(nm, cx, side * (OFFS + d / 2), zt[k], rot)
                fy = side * OFFS                                      # facade plane: attachables mount here
                if n_ % 2 == 0:
                    put('lemon_tree_pot', cx + w / 2 - 0.8, fy - side * 0.4, zt[k], rot)
                    put('hanging_sign_iron', cx - 1.4, fy, zt[k] + 2.5, rot)
                else:
                    put('flower_pot_big', cx - w / 2 + 0.7, fy - side * 0.4, zt[k], rot)
                    put('wall_lantern_ornate', cx + 1.0, fy, zt[k] + 2.2, rot)
                    put('bougainvillea_panel', cx + w / 2 - 1.1, fy, zt[k], rot)     # on the facade, not in the lane
                x += w
        put('bunting_string', xs[k] + 6.5, 0.0, zt[k] + 4.2, pi / 2)         # strung between the facades, 4 m
        put('bunting_string', xs[k] + 10.0, 0.0, zt[k] + 3.6, pi / 2)
    # viewpoint with a stone parapet on the second terrace, dome tower behind the houses
    for i in range(5):
        put('parapet_wall_section', xs[1] + 2.0 + 2.0 * i, -10.4, zt[1])
    put('bench_stone', xs[1] + 6.0, -9.2, zt[1], 0.0)
    put('lemon_tree_pot', xs[1] + 3.0, -9.3, zt[1])
    put('cafe_table_umbrella', xs[1] + 9.0, -8.6, zt[1])
    put('church_dome', xs[0] + 6.0, 16.0, zt[0], 0.0)
    put('lookout_pergola', xs[2] + 6.0, 9.5, zt[2], pi)
    # harbour plaza: stands and cafe tables to the sides, centre line left open
    for yy in (-6.0, 6.0):
        put('fruit_stand', xe - 4.0, yy, zt[3], pi / 2)
    for yy in (-4.6, 4.6, 7.4):
        put('cafe_table_umbrella', xe - 7.5, yy, zt[3])
    put('lamp_post_med', xe - 1.0, -4.0, zt[3])
    put('lamp_post_med', xe - 1.0, 4.0, zt[3])
    for yq in range(-8, 9, 2):
        put('quay_wall_section', xe, yq + 1.0, DEMO_WATER_Z - 0.4, pi / 2)
        if yq % 4 == 0 and abs(yq + 1.0) > 2.6:
            put('flower_pot_big', xe - 0.9, yq + 1.0, zt[3])
    # boats float AT the water plane (small draught so the waterline shows through the transparent sea)
    boat_z = DEMO_WATER_Z - 0.12
    for nm, bx_, by_, ang in (('gozzo_a', 4.0, -4.0, pi / 2), ('gozzo_b', 5.0, 1.5, pi / 2 + 0.2), ('gozzo_c', 3.5, 6.0, pi / 2 - 0.1)):
        put(nm, xe + bx_, by_, boat_z, ang)
        DEMO_CHECKS.append('%s hull bottom %.2f m %s the water plane (draught %.2f m)' % (
            nm, abs(boat_z + low(nm) - DEMO_WATER_Z), 'below' if boat_z + low(nm) < DEMO_WATER_Z else 'above', DEMO_WATER_Z - (boat_z + low(nm))))
    # rocks and the sea stack: lowest point >= ROCK_DEPTH below the water plane
    low_world = {}
    for nm, rx, ry in (('sea_stack', 22.0, -12.0), ('cliff_chunk_a', 3.0, -22.0), ('cliff_chunk_b', 8.0, 20.0),
                       ('cliff_chunk_c', 12.0, -17.0), ('cliff_chunk_d', 15.0, 14.0)):
        zr = DEMO_WATER_Z - ROCK_DEPTH - low(nm)
        put(nm, xe + rx, ry, zr)
        low_world[nm] = zr + low(nm)
        top = zr + max([v.co.z for ch in by[nm].children if ch.type == 'MESH' for v in ch.data.vertices] or [0])
        DEMO_CHECKS.append('%s lowest point %.2f m below the water plane (>= %.1f required), %.2f m of it stands above the water' % (
            nm, DEMO_WATER_Z - low_world[nm], ROCK_DEPTH, top - DEMO_WATER_Z))
        if DEMO_WATER_Z - low_world[nm] < ROCK_DEPTH - 1e-6:
            warnings.append('%s is not embedded far enough' % nm)
    # a camera at water level looking along the shore, to judge the embedding by eye (never exported)
    cam = bpy.data.objects.new('DEMO_CAM_water_level', bpy.data.cameras.new('DEMO_CAM_water_level'))
    cam[FLAG] = True
    cam.data[FLAG] = True
    cam.data.lens, cam.data.clip_end = 28.0, 400.0
    cam.location = (x0 + xe + 9.0, y0 - 52.0, DEMO_WATER_Z + 0.25)
    cam.rotation_euler = (pi / 2, 0.0, 0.0)                         # looks along +Y, parallel to the shore
    coll.objects.link(cam)
    # trees and planting
    put('cypress_tall', xs[0] + 3.0, -12.0, zt[0])
    put('cypress_tall', xs[1] + 11.0, 11.5, zt[1])
    put('cypress_tall', xs[2] + 2.0, -11.0, zt[2])
    put('umbrella_pine', xs[1] + 4.0, 9.8, zt[1])
    put('umbrella_pine', xs[3] + 4.0, -9.0, zt[3])
    put('olive_tree', xs[2] + 11.0, -10.0, zt[2])
    put('agave_cluster', xs[2] + 8.0, 11.0, zt[2])
    put('bougainvillea_bush', xs[3] + 2.0, 10.0, zt[3])
    for w_ in warnings:
        print('DEMO WARNING:', w_)
        DEMO_CHECKS.append('WARNING: ' + w_)
    if not warnings:
        DEMO_CHECKS.append('clear lane strip (%.1f m) and facade mounting: no violations' % CLEAR_STRIP)
    return coll


# =====================================================================
# PREVIEW GRID (never exported: roots are reset to the origin before export)
# =====================================================================
KITS = ('shared',) + tuple(k for ks in STAGE_KITS.values() for k in ks)
TILEABLE = {   # name: (glTF axis index, nominal length); ends must be flush at +-length/2
    'hedge_section': (0, 2.0), 'stone_wall_section': (0, 2.0), 'iron_railing_section': (0, 2.0),
    'fence_section': (0, 2.0), 'quay_wall_section': (0, 2.0), 'pier_section': (2, 2.0),
    'retaining_wall_section': (0, 2.0), 'retaining_wall_tall': (0, 2.0), 'stone_wall_low': (0, 2.0),
    'balustrade_section': (0, 2.0), 'fence_slats': (0, 2.0), 'fence_bamboo': (0, 2.0), 'wire_span_10m': (0, 10.0),
    'terrace_wall_section': (0, 2.0), 'terrace_wall_tall': (0, 2.0), 'parapet_wall_section': (0, 2.0),
    'garden_wall_low': (0, 2.0), 'picket_fence_section': (0, 2.0), 'bunting_string': (0, 4.0)}
LOW_PLANT_H = 0.7          # decorative plants lower than this need no collider
SINK_OK = 0.25             # roles 'plant' and 'rock' may sink this far below the ground
SINK_BY_PREFIX = {'cliff_chunk': 0.6}   # shoreline chunks are meant to sit deeper (name prefix -> allowance)
DEMO_CHECKS = []           # lines produced by the demos (placement / embedding checks), appended to the report


def make_label(text, pos, coll, size=0.6):
    cu = bpy.data.curves.new('lbl_' + text, 'FONT')
    cu[FLAG] = True
    cu.body, cu.size, cu.align_x = text, size, 'CENTER'
    ob = bpy.data.objects.new('lbl_' + text, cu)
    ob[FLAG] = True
    ob.location = pos
    coll.objects.link(ob)


def layout_preview():
    """Labeled grid, one band per kit. Returns the max X used."""
    coll = make_collection('PREVIEW_LABELS')
    y, max_x = 0.0, 0.0
    for kitname in KITS:
        items = [r for r in BUILT if r['spec']['kit'] == kitname]
        if not items:
            continue
        x, rowd = 0.0, 0.0
        y -= 6.0
        for r in items:
            w, d = r['spec']['fp']
            span = max(w, 2.0) + 4.0
            if x + span > 90.0:
                x, y, rowd = 0.0, y - rowd - 10.0, 0.0
            r['root'].location = (x + span / 2, y, 0.0)
            make_label(r['spec']['name'], (x + span / 2, y - max(d, 1.0) / 2 - 1.6, 0.02), coll)
            x += span
            max_x = max(max_x, x)
            rowd = max(rowd, d)
        y -= rowd + 12.0
    return max_x


# =====================================================================
# ASSEMBLY DEMO v2.1: a tight, curved 4 m lane between touching terraces (never exported)
# =====================================================================
def demo_mat(name, hx, alpha=1.0):
    m = bpy.data.materials.new(name)
    m[FLAG] = True
    rgba = hex_lin(hx)
    m.diffuse_color = (rgba[0], rgba[1], rgba[2], alpha)
    try:
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        _set(b, 'Base Color', rgba)
        if alpha < 1.0:
            _set(b, 'Alpha', alpha)
            for attr, val in (('surface_render_method', 'BLENDED'), ('blend_method', 'BLEND')):   # name differs per version
                try:
                    setattr(m, attr, val)
                except Exception:
                    pass
    except Exception:
        pass
    return m


def clone_root(root, loc, rotz, coll):
    """Linked-data copy of a root hierarchy (meshes shared, colliders visible)."""
    nr = bpy.data.objects.new(root.name + '_demo', None)
    nr[FLAG] = True
    nr.empty_display_type, nr.empty_display_size = root.empty_display_type, root.empty_display_size
    nr.location, nr.rotation_euler = loc, (0, 0, rotz)
    coll.objects.link(nr)
    for ch in root.children:
        o = bpy.data.objects.new(ch.name + '_demo', ch.data)
        o[FLAG] = True
        o.parent = nr
        o.location, o.scale = ch.location.copy(), ch.scale.copy()
        if ch.type == 'EMPTY':
            o.empty_display_type, o.empty_display_size = ch.empty_display_type, ch.empty_display_size
        coll.objects.link(o)
    return nr


def flat_mesh(name, polys, z, mat, coll):
    """Flat ground-colour polygons (lists of (x, y), counter-clockwise)."""
    bm = bmesh.new()
    for pts in polys:
        try:
            bm.faces.new([bm.verts.new((x, y, z)) for x, y in pts])
        except ValueError:
            pass
    me = bpy.data.meshes.new(name)
    me[FLAG] = True
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    ob[FLAG] = True
    coll.objects.link(ob)


def build_demo(x0, y0):
    coll = make_collection('DEMO')
    by = {r['spec']['name']: r['root'] for r in BUILT if r['spec']['kit'] in ('shared', 'german', 'german_rows')}
    ground_m, lane_m = demo_mat('demo_ground', '#6f8a4d'), demo_mat('demo_lane', '#a79c8a')
    A, RR, L, OFF = 3.0, 13.0, 50.0, 2.4        # wiggle amplitude, wiggle length factor, lane length, house-front offset
    ss = [-10.0 + i * 0.02 for i in range(int((L + 20) / 0.02))]

    def C(s):
        return (x0 + s, y0 + A * sin(s / RR))

    def T(s):
        dy = A / RR * cos(s / RR)
        n = math.hypot(1.0, dy)
        return 1.0 / n, dy / n

    def Q(s, sd, off):                          # offset curve: sd=+1 left of travel, -1 right
        (cx, cy), (tx, ty) = C(s), T(s)
        return cx - sd * ty * off, cy + sd * tx * off

    QL = {sd: [Q(s, sd, OFF) for s in ss] for sd in (1, -1)}

    def chord(sd, i0, w):                       # first sample whose chord from i0 reaches length w
        p0 = QL[sd][i0]
        for i in range(i0, len(ss)):
            p1 = QL[sd][i]
            if math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= w:
                return p0, p1, i
        return p0, QL[sd][-1], len(ss) - 1

    # ---- ground, 4 m lane, plaza
    flat_mesh('demo_ground', [[(x0 - 25, y0 - 45), (x0 + 110, y0 - 45), (x0 + 110, y0 + 45), (x0 - 25, y0 + 45)]],
              -0.04, ground_m, coll)
    edges = [(Q(ss[i], 1, 2.0), Q(ss[i], -1, 2.0)) for i in range(0, len(ss), 25)]
    flat_mesh('demo_lane', [[edges[k][1], edges[k + 1][1], edges[k + 1][0], edges[k][0]] for k in range(len(edges) - 1)],
              -0.02, lane_m, coll)
    tL = T(L)
    px, py = C(L)[0] + tL[0] * 8.0, C(L)[1] + tL[1] * 8.0
    flat_mesh('demo_plaza', [[(px + 6.5 * cos(a * pi / 12), py + 6.5 * sin(a * pi / 12)) for a in range(24)]],
              -0.02, lane_m, coll)

    def put_local(name, org, rot, lx, ly, lz=0.0, extra=0.0):
        """Place a clone at local (lx, ly) of a frame (org, rot); local -Y is the 'front'."""
        if name not in by:
            return
        c_, s_ = cos(rot), sin(rot)
        clone_root(by[name], (org[0] + lx * c_ - ly * s_, org[1] + lx * s_ + ly * c_, lz), rot + extra, coll)

    def place(sd, i0, name, xl, xr, yf):
        """Put a root so its FRONT PLANE spans a chord of the offset curve (neighbours share corners)."""
        p0, p1, i1 = chord(sd, i0, xr - xl)
        d = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) or 1.0
        tx, ty = (p1[0] - p0[0]) / d, (p1[1] - p0[1]) / d
        f = (sd * ty, -sd * tx)                 # front direction (towards the lane)
        ex = (sd * tx, sd * ty)                 # local +X in world
        pl = p0 if sd > 0 else p1               # chord end that sits at local x = xl
        org = (pl[0] - ex[0] * xl - f[0] * yf, pl[1] - ex[1] * xl - f[1] * yf)
        rot = math.atan2(f[0], -f[1])
        clone_root(by[name], (org[0], org[1], 0.0), rot, coll)
        return i1, org, rot

    SIZE = {'a': (7, 6), 'b': (6, 6), 'c': (8, 6), 'd': (7, 6), 'e': (7, 6), 'f': (5, 6), 'cottage': (6, 5), 'arch': (5, 6)}
    DOOR = {'a': 0.0, 'b': 0.0, 'c': 2.9, 'd': -1.3, 'e': 0.0, 'f': 1.2, 'cottage': 1.3, 'arch': 0.0}

    ROWNAME = {'a': 'house_fachwerk_a_row', 'b': 'house_fachwerk_b_row', 'c': 'house_fachwerk_c_row',
               'd': 'house_stone_d_row', 'e': 'house_pastel_e_row', 'f': 'house_brick_f_row',
               'cottage': 'house_cottage_row', 'arch': 'house_arch_row'}

    def nm(k):
        return ROWNAME[k]

    def dress(k, org, rot, n):
        """Dense props at the base of a row house: lantern, basket, planters, pots, drainpipe, stoop, bush."""
        W, D = SIZE[k]
        du, yf, hw = DOOR[k], D / 2, W / 2
        put_local('wall_lantern_bracket', org, rot, max(min(du + 1.45, hw - 0.25), -hw + 0.25), -yf, 2.3)
        put_local('hanging_basket', org, rot, min(max(du - 1.45, -hw + 0.25), hw - 0.25), -yf, 2.2)
        put_local('drainpipe', org, rot, hw - 0.15, -yf)
        for x in (-0.3 * W, 0.3 * W):
            if abs(x - du) > 1.5:
                put_local('planter_box', org, rot, x, -(yf + 0.3))
        if k != 'arch' and n % 2:
            for sx in (-1.0, 1.0):
                if abs(du + sx) < hw - 0.4:
                    put_local('flower_pot', org, rot, du + sx, -(yf + 0.35))
        if k != 'arch' and n % 2 == 0:
            put_local('stoop_steps', org, rot, du, -(yf + 0.525))
        if n % 3 == 0:
            put_local('bush', org, rot, hw - 0.9, -(yf + 0.6))

    # ---- left row (sd=+1): vine-covered stone wall, houses, a tree pocket at the bend
    i = int((2.0 + 10.0) / 0.02)
    n = 0
    for w in range(3):
        i, org, rot = place(1, i, 'stone_wall_section', -1.0, 1.0, 0.31)
        if w == 1:
            put_local('vine_panel', org, rot, 0.0, -0.25)
            put_local('bush', org, rot, 0.9, -0.9)
        if w == 0:
            put_local('bicycle', org, rot, 0.2, -0.8, 0.0, pi / 2)
    for step in ('a', 'c', 'pocket', 'b', 'd', 'cottage'):
        if step == 'pocket':
            p0, p1, i1 = chord(1, i, 5.0)
            d = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) or 1.0
            tx, ty = (p1[0] - p0[0]) / d, (p1[1] - p0[1]) / d
            rot = math.atan2(ty, tx)                              # front direction (ty, -tx)
            mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
            put_local('tree_round', mid, rot, 0.0, 3.2)
            put_local('bench_iron', mid, rot, 0.0, 0.0)
            put_local('hedge_section', mid, rot, -1.5, 1.4)
            put_local('hedge_section', mid, rot, 1.5, 1.4)
            i = i1
            continue
        i, org, rot = place(1, i, nm(step), -SIZE[step][0] / 2, SIZE[step][0] / 2, SIZE[step][1] / 2)
        n += 1
        dress(step, org, rot, n)

    # ---- right row (sd=-1): houses, the corner house at the fork, the side-lane mouth
    i = int((2.0 + 10.0) / 0.02)
    n = 0
    for step in ('e', 'f', 'corner', 'gap', 'arch', 'a', 'b'):
        if step == 'corner':
            i, org, rot = place(-1, i, 'house_corner_g', -3.0, 3.6, 3.0)
            put_local('flower_pot', org, rot, 0.0, -3.4)
            put_local('planter_box', org, rot, -1.6, -3.3)
            put_local('stoop_steps', org, rot, 2.1, -(3.0 + 0.525))
            continue
        if step == 'gap':
            p0, p1, i1 = chord(-1, i, 5.0)
            s = ss[(i + i1) // 2]
            (cx, cy), (tx, ty) = C(s), T(s)
            ox, oy = ty, -tx                                      # away from the lane on the right
            a = (cx - oy * 2.0, cy + ox * 2.0)
            b = (cx + oy * 2.0, cy - ox * 2.0)
            flat_mesh('demo_branch', [[a, (a[0] + ox * 14, a[1] + oy * 14), (b[0] + ox * 14, b[1] + oy * 14), b]],
                      -0.02, lane_m, coll)
            end = (cx + ox * 15.0, cy + oy * 15.0)
            ang = math.atan2(ox, -oy)
            put_local('tree_pine', end, ang, 0.0, 1.5)
            put_local('hedge_section', end, ang, -1.2, 0.0)
            put_local('hedge_section', end, ang, 1.2, 0.0)
            i = i1
            continue
        i, org, rot = place(-1, i, nm(step), -SIZE[step][0] / 2, SIZE[step][0] / 2, SIZE[step][1] / 2)
        n += 1
        dress(step, org, rot, n)

    # ---- one lamp at the bend, bench-side tree is in the left pocket; plaza + library at the two ends
    bs = RR * pi / 2
    lx, ly = Q(bs, -1, 1.7)
    if 'lamp_post_ornate' in by:
        clone_root(by['lamp_post_ornate'], (lx, ly, 0.0), 0.0, coll)
    if 'fountain' in by:
        clone_root(by['fountain'], (px, py, 0.0), 0.0, coll)
    for k in range(6):                                            # planters and bushes ring the plaza
        a = k * pi / 3 + pi / 6
        put_local('bush' if k % 2 else 'planter_box', (px, py), a - pi / 2, 5.6 * cos(a), 5.6 * sin(a))
    t0 = T(0.0)
    c0 = C(0.4)
    if 'entrance_german' in by:                                   # library closes the lane; front faces +t
        org = (c0[0] - t0[0] * 4.62, c0[1] - t0[1] * 4.62)
        clone_root(by['entrance_german'], (org[0], org[1], 0.0), math.atan2(t0[0], -t0[1]), coll)
    return coll



# =====================================================================
# ASSEMBLY DEMO (asia): a lane descending to the harbour in flights of steps (never exported)
# =====================================================================
def quad3(name, verts, mat, coll):
    bm = bmesh.new()
    try:
        bm.faces.new([bm.verts.new(v) for v in verts])
    except ValueError:
        pass
    me = bpy.data.meshes.new(name)
    me[FLAG] = True
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    ob[FLAG] = True
    coll.objects.link(ob)


def build_demo_asia(x0, y0):
    coll = make_collection('DEMO_ASIA')
    by = {r['spec']['name']: r['root'] for r in BUILT if r['spec']['kit'] in ('shared', 'asia_props', 'asia', 'asia_rows')}
    gm, sm, lm, wm = (demo_mat('demo_a_ground', '#5f8148'), demo_mat('demo_a_stone', '#7b7d80'),
                      demo_mat('demo_a_lane', '#8d8f91'), demo_mat('demo_a_water', '#7fa6b4'))
    RISE, RUN, TL, OFFS = 1.8, 3.5, 13.0, 2.6
    xs = [k * (TL + RUN) for k in range(4)]
    zt = [5.4 - RISE * k for k in range(4)]

    def put(name, x, y, z, rot=0.0):
        if name in by:
            clone_root(by[name], (x0 + x, y0 + y, z), rot, coll)

    # terraces (solid blocks so the foundation skirts disappear), flights banks, lane strips, harbour
    for k in range(4):
        xa, xb = (xs[k] - 10.0) if k == 0 else xs[k], xs[k] + TL
        z = zt[k]
        quad3('a_top%d' % k, [(x0 + xa, y0 - 11, z), (x0 + xb, y0 - 11, z), (x0 + xb, y0 + 11, z), (x0 + xa, y0 + 11, z)], gm, coll)
        quad3('a_face%d' % k, [(x0 + xb, y0 - 11, z - 6), (x0 + xb, y0 + 11, z - 6), (x0 + xb, y0 + 11, z), (x0 + xb, y0 - 11, z)], sm, coll)
        quad3('a_lane%d' % k, [(x0 + xa, y0 - 2.0, z + 0.02), (x0 + xb, y0 - 2.0, z + 0.02), (x0 + xb, y0 + 2.0, z + 0.02), (x0 + xa, y0 + 2.0, z + 0.02)], lm, coll)
        if k < 3:
            xt, xl = xs[k] + TL, xs[k] + TL + RUN
            for ya, yb in ((1.6, 11.0), (-11.0, -1.6)):
                quad3('a_bank%d%s' % (k, ya), [(x0 + xt, y0 + ya, zt[k]), (x0 + xl, y0 + ya, zt[k + 1]),
                                               (x0 + xl, y0 + yb, zt[k + 1]), (x0 + xt, y0 + yb, zt[k])], gm, coll)
            put('stone_stairs_m', xl, 0.0, zt[k + 1], pi / 2)               # low end at the lower terrace, climbs toward -X
            for sgn in (-1, 1):
                put('stone_lantern', xt + 0.2, sgn * 2.1, zt[k])
                put('fern_cluster', xl - 0.4, sgn * 2.3, zt[k + 1])
    xe = xs[3] + TL
    quad3('a_water', [(x0 + xe, y0 - 45, -0.5), (x0 + xe + 60, y0 - 45, -0.5), (x0 + xe + 60, y0 + 45, -0.5), (x0 + xe, y0 + 45, -0.5)], wm, coll)
    quad3('a_below', [(x0 - 20, y0 - 45, -6), (x0 + xe, y0 - 45, -6), (x0 + xe, y0 + 45, -6), (x0 - 20, y0 + 45, -6)], gm, coll)
    for yq in range(-8, 9, 2):                                            # quay + pier + boats at the water
        put('quay_wall_section', xe, yq + 1.0, -0.9, pi / 2)
    for k in range(3):
        put('pier_section', xe + 1.0 + 2.0 * k + 0.0, 0.0, -0.5, pi / 2)
    put('pier_end', xe + 7.0, 0.0, -0.5, pi / 2)
    put('fishing_boat_small', xe + 6.0, 2.6, -0.5, pi / 2)
    put('rowboat', xe + 5.0, -2.6, -0.5, pi / 2)
    # library at the top, front steps meeting the lane at x = 0
    put('entrance_asia', -5.05, 0.0, zt[0] + 0.9, pi / 2)
    # row houses on both sides of every terrace, stepping down
    rows = [(['house_wood_a_row', 'house_cottage_e_row'], ['house_brick_c_row', 'house_wood_b_row']),
            (['house_shop_d_row', 'house_arch_row'], ['house_stone_f_row', 'house_cottage_row']),
            (['house_wood_b_row', 'house_brick_c_row'], ['house_wood_a_row', 'house_arch_row']),
            (['house_cottage_e_row', 'house_wood_a_row'], ['house_shop_d_row', 'house_cottage_row'])]
    FP = {r['spec']['name']: r['spec']['fp'] for r in BUILT}
    for k, (left, right) in enumerate(rows):
        for side, names in ((1, left), (-1, right)):
            x = xs[k] + 0.4
            for nm in names:
                w, d = FP.get(nm, (6, 6))
                cx = x + w / 2
                oy = side * (OFFS + d / 2)
                rot = 0.0 if side > 0 else pi
                put(nm, cx, oy, zt[k], rot)
                fy = side * OFFS                                          # front plane
                put('paper_lantern_hanging', cx - 1.0, fy - side * 0.6, zt[k] + 2.9, rot)
                put('hydrangea_bush', cx + w / 2 - 0.9, fy - side * 0.9, zt[k], rot)
                put('bonsai_pot', cx - w / 2 + 0.9, fy - side * 0.5, zt[k], rot)
                if nm.endswith('shop_d_row'):
                    put('potted_plant_a', cx + 1.2, fy - side * 0.5, zt[k], rot)
                if nm.endswith('wood_a_row'):
                    put('ac_unit', cx + 1.0, fy, zt[k] + 3.4, rot)
                if nm.endswith('brick_c_row'):
                    put('wall_lamp_small', cx - 1.8, fy, zt[k] + 2.6, rot)
                x += w
            if k < 3:
                put('fence_slats', xs[k] + TL - 0.8, side * 2.7, zt[k], pi / 2)
        put('utility_pole', xs[k] + 1.5, -2.3, zt[k])
        put('utility_pole', xs[k] + 11.5, -2.3, zt[k])
        put('wire_span_10m', xs[k] + 6.5, -2.3, zt[k] + 6.2)
    # pavilion on a landing at the first terrace, framing trees, big plane tree, bamboo, ivy
    put('stone_landing', xs[1] + 12.0, -2.6, zt[1], pi / 2)
    put('pavilion_small', xs[1] + 13.8, -6.6, zt[1], 0.0)
    put('tree_pine_niwaki', xs[3] + 9.0, 6.5, zt[3], 0.5)
    put('tree_pine_niwaki', xs[3] + 9.5, -6.8, zt[3], 2.0)
    put('tree_plane_tall', xs[0] + 2.0, 10.0, zt[0])
    put('tree_maple', xs[2] + 3.0, -9.5, zt[2])
    put('tree_blossom', xs[1] + 4.0, 9.5, zt[1])
    put('bamboo_clump', xs[2] + 10.0, 9.0, zt[2])
    put('ivy_panel', xs[3] + 3.0, 2.9, zt[3] + 0.4, 0.0)
    put('lantern_string', xs[2] + 5.0, 2.6, zt[2] + 3.6)
    return coll


# =====================================================================
# EXPORT (roots reset to origin, restored afterwards) + GLB post-processing
# =====================================================================
def out_dir():
    d = OUTPUT_DIR or (os.path.dirname(bpy.data.filepath) if bpy.data.filepath else os.path.expanduser('~'))
    os.makedirs(d, exist_ok=True)
    return d


def postprocess_glb(path):
    """Strip the '@@root' suffix that keeps Collider_N names unique inside Blender."""
    with open(path, 'rb') as f:
        data = f.read()
    _magic, ver, _total = struct.unpack_from('<4sII', data, 0)
    clen, _ctype = struct.unpack_from('<II', data, 12)
    js = json.loads(data[20:20 + clen].decode('utf-8'))
    rest = data[20 + clen:]
    for n in js.get('nodes', []):
        if 'name' in n:
            n['name'] = re.sub(r'@@.*$', '', n['name'])
    nj = json.dumps(js, separators=(',', ':')).encode('utf-8')
    nj += b' ' * ((4 - len(nj) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', ver, 12 + 8 + len(nj) + len(rest)))
        f.write(struct.pack('<II', len(nj), 0x4E4F534A))
        f.write(nj)
        f.write(rest)
    return js


def export_kit(kitname, path):
    roots = [r['root'] for r in BUILT if r['spec']['kit'] == kitname]
    if not roots:
        return None
    saved = {r: (r.location.copy(), r.rotation_euler.copy()) for r in roots}
    set_palette(KIT_PALETTE.get(kitname, 'german'))                   # default colours of this kit
    for r in roots:
        r.location, r.rotation_euler = (0, 0, 0), (0, 0, 0)       # preview layout must not leak
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for r in roots:
        r.select_set(True)
        for ch in r.children:
            ch.select_set(True)
    bpy.context.view_layer.objects.active = roots[0]
    want = dict(filepath=path, export_format='GLB', use_selection=True, export_extras=True,
                export_yup=True, export_apply=True, export_materials='EXPORT',
                export_image_format='NONE', export_texcoords=True, export_normals=True,
                export_cameras=False, export_lights=False, export_animations=False, export_skins=False)
    valid = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    kw = {k: v for k, v in want.items() if k in valid}
    skipped = sorted(set(want) - set(kw))
    if skipped:
        print('glTF exporter: options not available in this version, skipped:', skipped)
    try:
        bpy.ops.export_scene.gltf(**kw)
    finally:
        set_palette(STAGE_PALETTE.get(STAGE, 'german'))
        for r, (loc, rot) in saved.items():
            r.location, r.rotation_euler = loc, rot
        bpy.context.view_layer.update()
    return postprocess_glb(path)


# =====================================================================
# VERIFICATION REPORT
# =====================================================================
def glb_door_z(js):
    """Read the Door mesh POSITION bounds straight from the exported file (glTF axes)."""
    for n in js.get('nodes', []):
        if n.get('name') == 'Door' and 'mesh' in n:
            acc = js['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION']
            a = js['accessors'][acc]
            return a['min'][2], a['max'][2]
    return None


def report(js_by_kit, paths):
    lines, errors = [], []
    rocks = []
    totals = {k: 0 for k in KITS}
    lines.append('KIT REPORT v2.1  (glTF axes: X right, Y up, Z front)')
    lines.append('Front check: Blender -Y == glTF +Z (exporter maps (x,y,z)->(x,z,-y)); '
                 'door/glass centroid must sit at +Z; Door mesh bounds are re-read from the GLB.')
    for res in BUILT:
        spec, root = res['spec'], res['root']
        meshes = [o for o in root.children if o.type == 'MESH']
        mats, pts, front = set(), [], []
        for o in meshes:
            me = o.data
            for p in me.polygons:
                mn = me.materials[p.material_index].name
                mats.add(mn)
                if mn in ('door', 'glass_glow'):
                    front += [(me.vertices[i].co.x, me.vertices[i].co.z, -me.vertices[i].co.y) for i in p.vertices]
            pts += [(v.co.x, v.co.z, -v.co.y) for v in me.vertices]
        lo = [min(p[k] for p in pts) for k in range(3)]
        hi = [max(p[k] for p in pts) for k in range(3)]
        cols = [e for e in root.children if e.type == 'EMPTY' and e.name.startswith('Collider_')]
        problems = []
        budget = BUDGET[spec['budget']]
        totals[spec['kit']] += res['tris']
        if res['tris'] > budget:
            problems.append('BUDGET %d > %d' % (res['tris'], budget))
        bad = sorted(m for m in mats if m not in PALETTE)
        if bad:
            problems.append('UNKNOWN MATERIALS %s' % bad)
        name = spec['name']
        if spec['role'] in ('plant', 'rock'):              # low plants and rocks may sink (cliff_chunk*: 0.6 m)
            sink = next((v for p, v in SINK_BY_PREFIX.items() if name.startswith(p)), SINK_OK)
            if lo[1] < -sink - 1e-3 or lo[1] > 0.03:
                problems.append('NOT GROUNDED (%s min Y %.3f, allowed %.2f..0.03)' % (spec['role'], lo[1], -sink))
        elif spec.get('skirt'):                            # slope skirt: min Y must be -1.6
            if abs(lo[1] + 1.6) > 0.05:
                problems.append('SKIRT min Y %.3f != -1.6' % lo[1])
            if abs(root.get('skirt', 0) - 1.6) > 1e-6:
                problems.append("missing extras 'skirt: 1.6'")
        elif name != 'vine_panel' and not spec['attach']:  # vine_panel + wall-attached props skip this test
            if abs(lo[1]) > 0.03:
                problems.append('NOT GROUNDED (min Y %.3f)' % lo[1])
        if name in TILEABLE:                               # tileable pieces: flush ends
            ax, L = TILEABLE[name]
            if abs((hi[ax] - lo[ax]) - L) > 0.02 or abs(hi[ax] + lo[ax]) > 0.02:
                problems.append('TILE ENDS not flush: extent %.3f (want %.1f), centre %.3f' % (hi[ax] - lo[ax], L, (hi[ax] + lo[ax]) / 2))
        if 'steps' in root.keys() and root.get('steps', 0) > 0:   # stairs: climbing direction = -Z in glTF
            top = [p for p in pts if p[1] >= root['rise'] - 0.02 and p[1] <= root['rise'] + 0.02]
            zc = sum(p[2] for p in top) / len(top) if top else 0.0
            lines.append('  STAIRS rise=%.2f run=%.2f width=%.2f steps=%d  climbs toward %s (top-tread z=%.2f)' % (
                root['rise'], root['run'], root['width'], root['steps'], '-Z' if zc < 0 else '+Z', zc))
            if zc >= 0:
                problems.append('STAIRS do not climb toward -Z')
        if spec['role'] in ('house', 'entrance', 'landmark') and not root.get('facing_exempt'):
            if not front:
                problems.append('NO DOOR/GLASS to verify facing (open structures must set extras facing_exempt = 1)')
            elif sum(p[2] for p in front) / len(front) < 0.0:
                problems.append('FRONT NOT +Z (door centroid z=%.2f, must be > 0)' % (sum(p[2] for p in front) / len(front)))
        if spec['role'] != 'pier' and not spec['attach'] and spec['name'] not in ('grass_tuft', 'bridge_flat') and not cols:
            problems.append('NO COLLIDER')
        for e in cols:
            if any(abs(a) > 1e-6 for a in e.rotation_euler):
                problems.append('COLLIDER ROTATED')
        if spec['kit'].endswith('_rows'):                  # terrace contract
            if abs((hi[0] - lo[0]) - spec['fp'][0]) > 0.01:
                problems.append('ROW WIDTH %.3f != footprint %.3f' % (hi[0] - lo[0], spec['fp'][0]))
            if len(cols) != 1 or abs(cols[0].scale.x - spec['fp'][0]) > 1e-3 or abs(cols[0].scale.y - spec['fp'][1]) > 1e-3:
                problems.append('ROW COLLIDER must be exactly one footprint box')
        if name.startswith('cliff_chunk'):
            rocks.append('  %-16s [%s] size %.2f x %.2f x %.2f  min Y %.2f  tris %d  colliders %d' % (
                name, spec['kit'], hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], lo[1], res['tris'], len(cols)))
        lines.append('')
        lines.append('%s  [%s]  tris=%d/%d  lod=%d bevel=%s%s' % (
            spec['name'], spec['role'], res['tris'], budget, res['lod'], res['bevel'], '  attach' if spec['attach'] else ''))
        lines.append('  bbox min (%.2f, %.2f, %.2f) max (%.2f, %.2f, %.2f)  size (%.2f, %.2f, %.2f)' % (
            *lo, *hi, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]))
        lines.append('  grounded=%s  front=+Z %s  materials=%s' % (
            abs(lo[1]) <= 0.03, 'ok' if front else 'n/a', sorted(mats)))
        for i, e in enumerate(cols):
            nm = e.name.split('@@')[0]
            lines.append('  %s center (%.2f, %.2f, %.2f) size (%.2f, %.2f, %.2f)' % (
                nm, e.location.x, e.location.z, -e.location.y, e.scale.x, e.scale.z, e.scale.y))
        for p in problems:
            lines.append('  !! ' + p)
            errors.append('%s: %s' % (spec['name'], p))
    for kitname, js in js_by_kit.items():
        lines.append('')
        top = [js['nodes'][i] for i in js['scenes'][js.get('scene', 0)]['nodes']]
        miss = [r['spec']['name'] for r in BUILT if r['spec']['kit'] == kitname
                and r['spec']['name'] not in [n.get('name') for n in top]]
        noext = [n['name'] for n in top if not all(k in n.get('extras', {}) for k in ('role', 'footprint', 'height'))]
        lines.append('GLB %s: %d root nodes, missing=%s, without extras=%s' % (kitname, len(top), miss, noext))
        if miss:
            errors.append('%s.glb missing roots %s' % (kitname, miss))
        if noext:
            errors.append('%s.glb roots without extras %s' % (kitname, noext))
        dz = glb_door_z(js)
        if dz:
            lines.append('  Door POSITION z range in file: %.2f .. %.2f (must be > 0 => faces +Z)' % dz)
            if dz[0] <= 0:
                errors.append('Door is not on +Z in the GLB')
        lines.append('  file: %s (%d bytes)' % (paths[kitname], os.path.getsize(paths[kitname])))
    for k, v in totals.items():
        if k in js_by_kit:
            ok = v <= KIT_LIMIT[k]
            lines.append('TOTAL kit_%s: %d tris (limit %d) %s' % (k, v, KIT_LIMIT[k], 'ok' if ok else 'OVER'))
            if not ok:
                errors.append('kit_%s total triangles %d > %d' % (k, v, KIT_LIMIT[k]))
    if rocks:
        lines.append('')
        lines.append('SHORELINE ROCKS (cliff_chunk*, sink allowance %.1f m):' % SINK_BY_PREFIX['cliff_chunk'])
        lines += rocks
    if DEMO_CHECKS:
        lines.append('')
        lines.append('DEMO CHECKS:')
        lines += ['  ' + d for d in DEMO_CHECKS]
    lowered = [r['spec']['name'] for r in BUILT if r['lod'] > 0]
    lines.append('')
    lines.append('Roots that needed reduced detail to meet their budget: %s' % (lowered or 'none'))
    if errors:
        lines.append('')
        lines.append('FAILED CHECKS:')
        lines += ['  - ' + e for e in errors]
    text = '\n'.join(lines)
    with open(os.path.join(out_dir(), 'kit_report.txt'), 'w') as f:
        f.write(text)
    print(text)
    if errors:
        raise RuntimeError('KIT CONTRACT BROKEN:\n' + '\n'.join(errors))


# =====================================================================
# MAIN
# =====================================================================
def main():
    if STAGE not in ALLOWED_STAGES:
        raise ValueError('STAGE must be one of %s (got %r)' % (list(ALLOWED_STAGES), STAGE))
    cleanup()
    make_materials()
    for k in KITS:
        make_collection('KIT_' + k)
    stages = list(STAGE_KITS) if STAGE == 'all' else ([STAGE] if STAGE in STAGE_KITS else [])
    if not stages:
        print('STAGE %s is not built yet: only the shared kit is produced.' % STAGE)
    wanted = {'shared'} | {k for st in stages for k in STAGE_KITS[st]}
    set_palette(STAGE_PALETTE.get(STAGE, 'german'))
    for spec in BUILDERS:
        if spec['kit'] in wanted:
            build_one(spec)
    max_x = layout_preview() if PREVIEW else 0.0
    if ASSEMBLY_DEMO:
        demos = {'german': build_demo, 'asia': build_demo_asia, 'mediterranean': build_demo_med}
        for i, st in enumerate(stages):
            demos[st](max_x + 40.0, 120.0 * i)
    paths, js_by_kit = {}, {}
    for kitname in KITS:
        if any(r['spec']['kit'] == kitname for r in BUILT):
            p = os.path.join(out_dir(), 'kit_%s.glb' % kitname)
            js_by_kit[kitname] = export_kit(kitname, p)
            paths[kitname] = p
    report(js_by_kit, paths)


main()
