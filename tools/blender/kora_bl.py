"""Shared helpers for Kora's Blender scripts (run inside Blender's Python).

- MeshBuilder: collect low-poly primitives with per-face colors, then make one Blender mesh.
- Palette colors are sRGB hex (as in CLAUDE.md) and stored as linear floats.
- bake_ao(): Cycles AO baked into the face colors so corners and wall bases darken.
- export_glb(): GLB with vertex colors (COLOR_0) and two materials: kora, kora_gold.
- render_previews(): Eevee renders at dusk lighting.

Coordinates: Blender Z up, front facing +X (east). The glTF exporter maps Blender
(x, y, z) to glTF (x, z, -y), so +X stays +X in Three.js.
"""
import math
import os
import random

import bpy
import bmesh
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

PALETTE = {
    "whitewash": "#f2ede4",
    "maroon": "#7a2a22",
    "band": "#6a221c",
    "gold": "#d4a23a",
    "frame": "#1f1a17",
    "red": "#c0392b",
    "green": "#2f7d4b",
    "blue": "#1d4e89",
    "white": "#f4f1ea",
    "stone": "#8c8fae",
    "stoneDark": "#6f7396",
    "wood": "#5b3721",
    "woodDark": "#3a2216",
    "pane": "#17131c",
    "door": "#8e2a20",
    "column": "#a3301f",
    "ochre": "#b98b4e",
    "copper": "#b0643a",
    "saffron": "#e0a030",
    "teal": "#3f9e8a",
    "slate": "#5e6a8e",
}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def col(name_or_hex, light=0.0):
    h = PALETTE.get(name_or_hex, name_or_hex).lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    if light:
        rgb = [min(1.0, max(0.0, v * (1 + light))) for v in rgb]
    return tuple(srgb_to_linear(v) for v in rgb)


GOLD = 1  # material index


class MeshBuilder:
    def __init__(self, seed=1, vary=0.035):
        self.v = []
        self.f = []
        self.fc = []
        self.fm = []
        self.stack = [Matrix.Identity(4)]
        self.rng = random.Random(seed)
        self.vary = vary
        self.bev = set()  # indices of faces whose sharp edges get a small bevel

    # -- transforms
    def push(self, m):
        self.stack.append(self.stack[-1] @ m)

    def pop(self):
        self.stack.pop()

    def _add(self, verts, faces, color, mat=0, face_colors=None, bevel=False):
        M = self.stack[-1]
        base = len(self.v)
        if bevel:
            self.bev.update(range(len(self.f), len(self.f) + len(faces)))
        self.v.extend((M @ Vector(p)).to_tuple() for p in verts)
        for i, face in enumerate(faces):
            self.f.append(tuple(base + k for k in face))
            c = face_colors[i] if face_colors and face_colors[i] is not None else color
            if isinstance(c, str):
                c = col(c)
            j = 1 + (self.rng.random() - 0.5) * 2 * self.vary
            self.fc.append(tuple(min(1, x * j) for x in c))
            self.fm.append(mat)

    # -- primitives
    def box(self, x0, y0, z0, x1, y1, z1, color, mat=0, taper=(0.0, 0.0), top=None, skip=(), rough=0.0, bevel=False):
        """Axis-aligned box; `taper` pulls the top in on x and y (battered walls).
        `top` overrides the color of the top face. `skip` lists faces to omit: '-x','+x','-y','+y','-z','+z'."""
        tx, ty = taper
        v = [
            (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
            (x0 + tx, y0 + ty, z1), (x1 - tx, y0 + ty, z1), (x1 - tx, y1 - ty, z1), (x0 + tx, y1 - ty, z1),
        ]
        if rough:
            v = [self._rough(p, rough) for p in v]
        faces = {"-z": (0, 3, 2, 1), "+z": (4, 5, 6, 7), "-y": (0, 1, 5, 4), "+x": (1, 2, 6, 5), "+y": (2, 3, 7, 6), "-x": (3, 0, 4, 7)}
        fl, fcs = [], []
        for k, fc in faces.items():
            if k in skip:
                continue
            fl.append(fc)
            fcs.append(top if (k == "+z" and top) else None)
        self._add(v, fl, color, mat, fcs, bevel=bevel)

    def cbox(self, cx, cy, cz, sx, sy, sz, color, **kw):
        """Box by center (base at cz) and size."""
        self.box(cx - sx / 2, cy - sy / 2, cz, cx + sx / 2, cy + sy / 2, cz + sz, color, **kw)

    def cyl(self, r0, r1, z0, z1, n, color, mat=0, cx=0.0, cy=0.0, caps=True, rot=0.0, bottom=True):
        v = []
        for z, r in ((z0, r0), (z1, r1)):
            for i in range(n):
                a = rot + 2 * math.pi * i / n
                v.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
        faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        if caps:
            if r0 > 1e-4 and bottom:
                faces.append(tuple(reversed(range(n))))
            if r1 > 1e-4:
                faces.append(tuple(range(n, 2 * n)))
        self._add(v, faces, color, mat)

    def stack_profile(self, profile, n, color, mat=0, cx=0.0, cy=0.0, colors=None, rot=0.0):
        """Lathe a list of (radius, z) from bottom to top into a closed solid of n sides."""
        v = []
        for r, z in profile:
            for i in range(n):
                a = rot + 2 * math.pi * i / n
                v.append((cx + r * math.cos(a), cy + r * math.sin(a), z))
        faces, fcs = [], []
        for k in range(len(profile) - 1):
            for i in range(n):
                a, b = k * n + i, k * n + (i + 1) % n
                faces.append((a, b, b + n, a + n))
                fcs.append(colors[k] if colors else None)
        if profile[0][0] > 1e-4:
            faces.append(tuple(reversed(range(n))))
            fcs.append(colors[0] if colors else None)
        last = (len(profile) - 1) * n
        if profile[-1][0] > 1e-4:
            faces.append(tuple(range(last, last + n)))
            fcs.append(colors[-1] if colors else None)
        self._add(v, faces, color, mat, fcs)

    def prism(self, poly, z0, z1, color, mat=0, top_scale=1.0):
        """Extrude a 2D polygon (counter-clockwise, xy) from z0 to z1."""
        n = len(poly)
        cx = sum(p[0] for p in poly) / n
        cy = sum(p[1] for p in poly) / n
        v = [(x, y, z0) for x, y in poly] + [(cx + (x - cx) * top_scale, cy + (y - cy) * top_scale, z1) for x, y in poly]
        faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        faces.append(tuple(reversed(range(n))))
        faces.append(tuple(range(n, 2 * n)))
        self._add(v, faces, color, mat)

    def ring(self, r_out, r_in, depth, n, color, mat=0):
        """Flat annulus in the xz plane (axis along y), centered at the origin."""
        v = []
        for y in (-depth / 2, depth / 2):
            for r in (r_out, r_in):
                for i in range(n):
                    a = 2 * math.pi * i / n
                    v.append((r * math.cos(a), y, r * math.sin(a)))
        O0, I0, O1, I1 = 0, n, 2 * n, 3 * n
        faces = []
        for i in range(n):
            j = (i + 1) % n
            faces += [(O0 + i, O0 + j, O1 + j, O1 + i), (I0 + j, I0 + i, I1 + i, I1 + j),
                      (O0 + j, O0 + i, I0 + i, I0 + j), (O1 + i, O1 + j, I1 + j, I1 + i)]
        self._add(v, faces, color, mat)

    def _rough(self, p, amt):
        x, y, z = p
        if z < 0.01:
            amt *= 0.5
        h = math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
        h2 = math.sin(x * 93.989 + y * 67.345 + z * 11.135) * 24634.6345
        return (x + (h - math.floor(h) - 0.5) * amt, y + (h2 - math.floor(h2) - 0.5) * amt, z)

    # -- build
    def tri_count(self):
        return sum(len(f) - 2 for f in self.f)

    def build(self, name, collection=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        attr = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        for poly in me.polygons:
            c = self.fc[poly.index]
            for li in poly.loop_indices:
                attr.data[li].color = (c[0], c[1], c[2], 1.0)
            poly.material_index = self.fm[poly.index]
            poly.use_smooth = False
        me.color_attributes.active_color = attr
        if self.bev:
            bw = me.attributes.new("bevel_weight_edge", "FLOAT", "EDGE")
            key = {e.key: e.index for e in me.edges}
            for poly in me.polygons:
                if poly.index in self.bev:
                    for ek in poly.edge_keys:
                        bw.data[key[ek]].value = 1.0
        ob = bpy.data.objects.new(name, me)
        (collection or bpy.context.scene.collection).objects.link(ob)
        mats = materials()
        me.materials.append(mats[0])
        me.materials.append(mats[1])
        return ob


_MATS = {}


def materials():
    """Two materials that read the face colors: plain and gold (a little metallic)."""
    if _MATS.get("k") and _MATS["k"].name in bpy.data.materials:
        return _MATS["k"], _MATS["g"]
    out = []
    for name, metal, rough in (("kora", 0.0, 0.9), ("kora_gold", 0.35, 0.45)):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        ca = nt.nodes.new("ShaderNodeVertexColor")
        ca.layer_name = "Col"
        nt.links.new(ca.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Roughness"].default_value = rough
        out.append(m)
    _MATS["k"], _MATS["g"] = out
    return out


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _MATS.clear()


def bevel(ob, width=0.04, angle=35):
    if "bevel_weight_edge" not in ob.data.attributes:
        return  # only marked wall blocks get bevels; details stay crisp and cheap
    mod = ob.modifiers.new("bevel", "BEVEL")
    mod.width = width
    mod.segments = 1
    if "bevel_weight_edge" in ob.data.attributes:
        mod.limit_method = "WEIGHT"
    else:
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(angle)
    mod.harden_normals = False
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def bake_ao(objs, distance=2.5, samples=48, strength=0.55, ground=True):
    """Bake ambient occlusion into each object's 'Col' attribute (multiplied in)."""
    scene = bpy.context.scene
    prev_engine = scene.render.engine
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    if scene.world is None:
        scene.world = bpy.data.worlds.new("w")
    scene.world.light_settings.distance = distance
    plane = None
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
        plane = bpy.context.object
    for ob in objs:
        me = ob.data
        ao = me.color_attributes.new("AO", "FLOAT_COLOR", "CORNER")
        me.color_attributes.active_color = ao
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        scene.render.bake.target = "VERTEX_COLORS"
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        colr = me.color_attributes["Col"]
        ao = me.color_attributes["AO"]
        for i in range(len(colr.data)):
            a = ao.data[i].color[0]
            k = 1.0 - strength * (1.0 - a)
            c = colr.data[i].color
            colr.data[i].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)
        me.color_attributes.remove(me.color_attributes["AO"])
        me.color_attributes.active_color = me.color_attributes["Col"]
    if plane:
        bpy.data.objects.remove(plane, do_unlink=True)
    scene.render.engine = prev_engine


def export_glb(objs, path, animations=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
        for c in o.children_recursive:
            c.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_vertex_color="ACTIVE",
        export_normals=True,
        export_texcoords=False,
        export_animations=animations,
        export_extras=True,
    )
    return os.path.getsize(path)


def setup_dusk(scene, sun_dir=(-0.62, 0.74, 0.36)):
    """Eevee dusk lighting similar to the game: warm low sun, lavender sky."""
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    w = scene.world or bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*col("#aab1e2"), 1)
    bg.inputs["Strength"].default_value = 0.9
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3.2
    sun.color = col("#ffdcb4")
    sun.angle = math.radians(3)
    so = bpy.data.objects.new("sun", sun)
    scene.collection.objects.link(so)
    # Blender's sun shines along its local -Z; point -Z away from the sun direction.
    d = Vector(sun_dir).normalized()
    so.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Base Contrast"
    scene.eevee.taa_render_samples = 16
    try:
        scene.eevee.use_shadows = True
    except AttributeError:
        pass
    return so


def camera(scene, loc, target, lens=35):
    cd = bpy.data.cameras.new("cam")
    cd.lens = lens
    cd.clip_end = 2000
    c = bpy.data.objects.new("cam", cd)
    scene.collection.objects.link(c)
    c.location = loc
    c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = c
    return c


def render(scene, path, w=1280, h=720):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)
