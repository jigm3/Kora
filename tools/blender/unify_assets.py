"""Make downloaded / AI assets match Kora's look (Part 5).

Run:  blender --background --python tools/blender/unify_assets.py [-- --no-sheet]

For each source model: import -> recolor its materials to the Kora palette (by material
name per asset kind, falling back to the nearest palette color) -> flat shading ->
decimate to budget -> bake AO into vertex colors -> collect into one GLB
(assets/blender/glb/nature.glb, compressed later into public/models/).
Every model becomes a root node named after the asset with its origin at the base center,
so the game can instance them by name.

Also renders previews/contact-sheet.png: buildings, nature and characters side by side.
"""
import argparse
import math
import os
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kora_bl as K  # noqa: E402

RAW = os.path.join(K.ROOT, "assets", "raw")
UNP = os.path.join(RAW, "ultimate-nature-pack", "FBX")
OUT = os.path.join(K.ROOT, "assets", "blender", "glb")

# Palette overrides per asset kind, by source material name. Each entry is a list of
# colors; faces pick one at random so foliage reads as hand-painted facets.
OVERRIDES = {
    "tree": {
        "Green": ["#3f9e8a", "#46a890", "#389482"],
        "DarkGreen": ["#2f8a78", "#2a7f70", "#33907c"],
        "Wood": ["#6b4a3a", "#5b3721"],
        "White": ["#e8e4dc", "#f2ede4"],
        "Black": ["#2a2422"],
    },
    "bush": {"Green": ["#2f8a78", "#3f9e8a"], "Berry": ["#c0392b"]},
    "rock": {"Rock": ["#6f7396", "#7a80a8", "#8c8fae"], "Green": ["#3f8f72"]},
    "grass": {"Green": ["#4f9f56", "#3f9a6c", "#5fb05c"]},
    "flower": {"Green": ["#3f9a6c"], "Cyan": ["#8f9ae0"], "Yellow": ["#d4a23a"]},
    "wood": {"Wood": ["#6b4a3a", "#5b3721"], "Green": ["#3f8f72"]},
}

# (output name, source file, kind, triangle budget)
ASSETS = [
    ("juniper_1", "PineTree_1.fbx", "tree", 1100),
    ("juniper_2", "PineTree_2.fbx", "tree", 1100),
    ("juniper_3", "PineTree_3.fbx", "tree", 1100),
    ("juniper_4", "PineTree_4.fbx", "tree", 1100),
    ("poplar_1", "BirchTree_1.fbx", "tree", 1000),
    ("poplar_2", "BirchTree_2.fbx", "tree", 1000),
    ("poplar_3", "BirchTree_3.fbx", "tree", 1000),
    ("tree_round_1", "CommonTree_1.fbx", "tree", 1200),
    ("tree_round_2", "CommonTree_2.fbx", "tree", 1200),
    ("bush_1", "Bush_1.fbx", "bush", 400),
    ("bush_2", "Bush_2.fbx", "bush", 400),
    ("bush_berries", "BushBerries_1.fbx", "bush", 400),
    ("rock_1", "Rock_1.fbx", "rock", 200),
    ("rock_2", "Rock_2.fbx", "rock", 200),
    ("rock_3", "Rock_3.fbx", "rock", 200),
    ("rock_4", "Rock_4.fbx", "rock", 200),
    ("rock_5", "Rock_5.fbx", "rock", 200),
    ("rock_6", "Rock_6.fbx", "rock", 200),
    ("rock_moss_1", "Rock_Moss_1.fbx", "rock", 200),
    ("grass_1", "Grass.fbx", "grass", 200),
    ("grass_2", "Grass_2.fbx", "grass", 200),
    ("grass_short", "Grass_Short.fbx", "grass", 200),
    ("plant_1", "Plant_1.fbx", "grass", 300),
    ("flowers", "Flowers.fbx", "flower", 420),
    ("stump", "TreeStump.fbx", "wood", 300),
    ("log", "WoodLog.fbx", "wood", 300),
]

PALETTE_LIN = {k: K.col(v) for k, v in K.PALETTE.items()}


def nearest_palette(c):
    best = min(PALETTE_LIN.values(), key=lambda p: sum((a - b) ** 2 for a, b in zip(p, c)))
    return best


def import_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def process(name, src, kind, budget, rng):
    objs = import_fbx(os.path.join(UNP, src))
    meshes = [o for o in objs if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = meshes[0]
    for o in objs:
        if o is not ob and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)
    ob.name = name
    me = ob.data
    me.name = name

    # Decimate to budget (collapse keeps the faceted look at these ratios).
    tris = K.tri_count(ob)
    if tris > budget:
        mod = ob.modifiers.new("dec", "DECIMATE")
        mod.ratio = budget / tris
        bpy.ops.object.modifier_apply(modifier=mod.name)

    # Recolor: per face, by its source material name.
    over = OVERRIDES[kind]
    mats = [m.name.split(".")[0] if m else "" for m in me.materials]
    src_cols = [tuple(m.diffuse_color[:3]) if m else (0.5, 0.5, 0.5) for m in me.materials]
    attr = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    is_gold = []
    for poly in me.polygons:
        mi = poly.material_index
        mname = mats[mi] if mi < len(mats) else ""
        if mname in over:
            c = K.col(rng.choice(over[mname]))
        else:
            c = nearest_palette(src_cols[mi] if mi < len(src_cols) else (0.5, 0.5, 0.5))
        j = 1 + (rng.random() - 0.5) * 0.08
        c = tuple(min(1.0, x * j) for x in c)
        for li in poly.loop_indices:
            attr.data[li].color = (*c, 1.0)
        poly.use_smooth = False
        is_gold.append(False)
    me.color_attributes.active_color = attr
    me.materials.clear()
    k, g = K.materials()
    me.materials.append(k)
    for poly in me.polygons:
        poly.material_index = 0

    # Origin at the base center.
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for v in me.vertices:
        lo = Vector(map(min, lo, v.co))
        hi = Vector(map(max, hi, v.co))
    off = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    for v in me.vertices:
        v.co -= off
    ob.location = (0, 0, 0)
    return ob


def contact_sheet(path):
    """Everything side by side at dusk: buildings, characters, nature."""
    K.reset_scene()
    groups = []
    for f in ("temple", "hall", "residence", "gate", "stupa", "wheel_house", "wheel_gallery"):
        p = os.path.join(OUT, f + ".glb")
        if os.path.exists(p):
            groups.append(("b", p))
    for f in ("jigme", "monk"):
        p = os.path.join(OUT, f + ".glb")
        if os.path.exists(p):
            groups.append(("c", p))
    groups.append(("n", os.path.join(OUT, "nature.glb")))

    rows = {"b": [], "c": [], "n": []}
    for kind, p in groups:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=p)
        new = [o for o in bpy.data.objects if o not in before]
        roots = [o for o in new if o.parent is None]
        if kind == "n":
            for r in roots:
                rows["n"].append([r])
        else:
            rows[kind].append(roots)
    for o in bpy.data.objects:
        if o.type == "ARMATURE" and o.animation_data:
            o.animation_data.action = None
    bpy.context.view_layer.update()

    def bounds(objs):
        lo = Vector((1e9, 1e9, 1e9))
        hi = Vector((-1e9, -1e9, -1e9))
        for r in objs:
            for o in [r] + list(r.children_recursive):
                if o.type != "MESH":
                    continue
                for c in o.bound_box:
                    w = o.matrix_world @ Vector(c)
                    lo = Vector(map(min, lo, w))
                    hi = Vector(map(max, hi, w))
        return lo, hi

    # Lay out: buildings in the back row, nature (scaled to game size) in front.
    y = 0.0
    x_extent = 0
    for kind, scale, gap in (("b", 1.0, 4.0), ("c", 1.0, 1.0), ("n", 3.0, 0.8)):
        items = rows[kind]
        if not items:
            continue
        for objs in items:
            for r in objs:
                r.scale = (scale, scale, scale)
        bpy.context.view_layer.update()
        widths = []
        depth = 0
        for objs in items:
            lo, hi = bounds(objs)
            widths.append((lo, hi))
            depth = max(depth, hi.y - lo.y)
        total = sum(hi.x - lo.x for lo, hi in widths) + gap * (len(items) - 1)
        # Wrap nature into two rows if very wide
        x = -total / 2
        for objs, (lo, hi) in zip(items, widths):
            dx = x - lo.x
            dy = y - (lo.y + hi.y) / 2
            for r in objs:
                r.location.x += dx
                r.location.y += dy
            x += hi.x - lo.x + gap
        x_extent = max(x_extent, total)
        y -= depth / 2 + 6
    scene = bpy.context.scene
    K.setup_dusk(scene, sun_dir=(0.45, -0.7, 0.45))
    bpy.ops.mesh.primitive_plane_add(size=1000)
    g = bpy.context.object
    gm = bpy.data.materials.new("ground")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*K.col("#5aab59"), 1)
    g.data.materials.append(gm)
    lo, hi = bounds([o for o in bpy.data.objects if o.type == "MESH" and o is not g and o.parent is None] +
                    [o for o in bpy.data.objects if o.type == "ARMATURE"])
    c = (lo + hi) / 2
    span = max(hi.x - lo.x, (hi.y - lo.y) * 1.6)
    K.camera(scene, (c.x, lo.y - span * 0.55, span * 0.42), (c.x, c.y, 2.0), lens=32)
    K.render(scene, path, 1920, 1080)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-sheet", action="store_true")
    ap.add_argument("--sheet-only", action="store_true")
    args = ap.parse_args(argv)
    if not args.sheet_only:
        K.reset_scene()
        rng = random.Random(7)
        objs = []
        for name, src, kind, budget in ASSETS:
            ob = process(name, src, kind, budget, rng)
            objs.append(ob)
            print(f"ASSET {name}: {K.tri_count(ob)} tris")
        # Bake AO with each asset alone (move the others far away so they don't occlude).
        for i, ob in enumerate(objs):
            for j, other in enumerate(objs):
                other.location = (0, 0, 0) if i == j else (1000 + j * 50, 0, 0)
            K.bake_ao([ob], distance=0.8, samples=32, strength=0.45)
        for ob in objs:
            ob.location = (0, 0, 0)
        size = K.export_glb(objs, os.path.join(OUT, "nature.glb"))
        print(f"NATURE {len(objs)} assets, {sum(K.tri_count(o) for o in objs)} tris, {size / 1024:.0f} KB raw")
    if not args.no_sheet:
        contact_sheet(os.path.join(K.ROOT, "previews", "contact-sheet.png"))
        print("SHEET written")


if __name__ == "__main__":
    main()
