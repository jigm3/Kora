"""Render one frame of several animations from a rigged glTF into a labelled strip.

Usage:
  blender -b -P tools/blender/preview_anims.py -- --file X.gltf --out previews/anims.png ANIM[@fraction] ...
"""
import argparse
import os
import sys
import tempfile

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("--file", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("anims", nargs="+")
args = ap.parse_args(argv)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=args.file)
scene = bpy.context.scene
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
if arm.animation_data is None:
    arm.animation_data_create()
# Glance at the whole set of actions so the console shows what exists.
print("ACTIONS", sorted(a.name for a in bpy.data.actions))

mat = bpy.data.materials.new("m")
mat.diffuse_color = (0.85, 0.8, 0.78, 1)
for o in bpy.data.objects:
    if o.type == "MESH":
        o.data.materials.clear()
        o.data.materials.append(mat)

cam_data = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
cam.location = Vector((2.6, -3.6, 1.6))
cam.rotation_euler = (1.45, 0, 0.62)
cam_data.lens = 50
scene.render.resolution_x, scene.render.resolution_y = 420, 560
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "MATERIAL"
scene.display.shading.show_shadows = True
scene.world = bpy.data.worlds.new("w")
scene.world.color = (0.62, 0.65, 0.85)
scene.view_settings.view_transform = "Standard"

tmp = tempfile.mkdtemp()
frames = []
for spec in args.anims:
    name, _, frac = spec.partition("@")
    act = next((a for a in bpy.data.actions if a.name == name or a.name.startswith(name + "|") or a.name.endswith("|" + name)), None)
    if act is None:
        print("MISSING", name)
        continue
    arm.animation_data.action = act
    if hasattr(arm.animation_data, "action_slot") and act.slots:
        arm.animation_data.action_slot = act.slots[0]
    s, e = act.frame_range
    scene.frame_set(int(s + (e - s) * float(frac or 0.3)))
    p = os.path.join(tmp, f"{len(frames)}.png")
    scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    frames.append((name, p))

# Compose with Blender's own image API (no PIL in Blender's Python).
W, H = 420, 560
sheet = bpy.data.images.new("sheet", W * len(frames), H)
px = [0.0] * (W * len(frames) * H * 4)
for i, (_, p) in enumerate(frames):
    img = bpy.data.images.load(p)
    src = list(img.pixels)
    for y in range(H):
        row = src[y * W * 4:(y + 1) * W * 4]
        start = (y * W * len(frames) + i * W) * 4
        px[start:start + W * 4] = row
sheet.pixels = px
sheet.filepath_raw = os.path.abspath(args.out)
sheet.file_format = "PNG"
sheet.save()
print("WROTE", args.out, [n for n, _ in frames])
