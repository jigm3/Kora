"""Render a contact sheet of model files (FBX / glTF / GLB / OBJ) laid out in a grid.

Usage:
  blender -b -P tools/blender/preview_pack.py -- --out previews/sheet.png [--cols 8] [--size 1600x900] FILE...

Objects keep their real relative size so trees, rocks and grass compare honestly.
Uses the Workbench engine (fast, no GPU needed) with flat lighting and material colors.
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--cols", type=int, default=8)
ap.add_argument("--size", default="1600x900")
ap.add_argument("--labels", action="store_true", help="add text labels under each model")
ap.add_argument("files", nargs="+")
args = ap.parse_args(argv)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def import_file(path):
    before = set(bpy.data.objects)
    ext = os.path.splitext(path)[1].lower()
    if ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        raise ValueError(path)
    return [o for o in bpy.data.objects if o not in before]


def world_bounds(objs):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        if o.type != "MESH":
            continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


items = []
for f in args.files:
    objs = import_file(f)
    roots = [o for o in objs if o.parent is None]
    bpy.context.view_layer.update()
    lo, hi = world_bounds(objs)
    items.append((os.path.splitext(os.path.basename(f))[0], roots, lo, hi))

# Grid layout, each cell as wide as the widest item in its row.
cols = args.cols
gap = 0.4
y = 0.0
rows = [items[i:i + cols] for i in range(0, len(items), cols)]
all_lo = Vector((1e9, 1e9, 1e9))
all_hi = Vector((-1e9, -1e9, -1e9))
for row in rows:
    depth = max(hi.y - lo.y for _, _, lo, hi in row)
    x = 0.0
    for name, roots, lo, hi in row:
        w = hi.x - lo.x
        off = Vector((x - lo.x, y - (lo.y + hi.y) / 2, -lo.z))
        for r in roots:
            r.location += off
        if args.labels:
            bpy.ops.object.text_add(location=(x + w / 2, y - depth / 2 - 0.3, 0))
            t = bpy.context.object
            t.data.body = name
            t.data.align_x = "CENTER"
            t.data.size = max(0.18, depth * 0.08)
            t.rotation_euler = (math.radians(60), 0, 0)
        x += w + gap
    y -= depth + gap * 2
bpy.context.view_layer.update()
mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
all_lo, all_hi = world_bounds(mesh_objs)

# Ground plane
bpy.ops.mesh.primitive_plane_add(size=1, location=((all_lo.x + all_hi.x) / 2, (all_lo.y + all_hi.y) / 2, 0))
g = bpy.context.object
g.scale = ((all_hi.x - all_lo.x) * 1.6 + 4, (all_hi.y - all_lo.y) * 1.6 + 4, 1)
mat = bpy.data.materials.new("ground")
mat.diffuse_color = (0.55, 0.58, 0.75, 1)
g.data.materials.append(mat)

# Camera framing the whole grid from the front, looking slightly down.
w, h = (int(v) for v in args.size.split("x"))
scene.render.resolution_x, scene.render.resolution_y = w, h
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
center = (all_lo + all_hi) / 2
size = all_hi - all_lo
pitch = math.radians(62)
cam.rotation_euler = (pitch, 0, 0)
d = max(size.x, size.y, size.z) * 3 + 10
cam.location = center + Vector((0, -math.sin(pitch) * d, math.cos(pitch) * d)) * 1.0
cam.location.z += 0
# Ortho scale: fit width, or projected height of the grid
proj_h = size.y * math.cos(pitch) + size.z * math.sin(pitch)
cam_data.ortho_scale = max(size.x, proj_h * w / h) * 1.06
cam_data.clip_end = d * 4

scene.render.engine = "BLENDER_WORKBENCH"
shading = scene.display.shading
shading.light = "STUDIO"
shading.color_type = "MATERIAL"
shading.show_shadows = True
shading.show_cavity = True
shading.cavity_type = "WORLD"
scene.display.shading.background_type = "VIEWPORT" if hasattr(shading, "background_type") else None
scene.world = bpy.data.worlds.new("w")
scene.world.color = (0.62, 0.65, 0.85)
scene.render.film_transparent = False
scene.view_settings.view_transform = "Standard"
scene.render.filepath = os.path.abspath(args.out)
bpy.ops.render.render(write_still=True)
print("WROTE", args.out, len(items), "items")
