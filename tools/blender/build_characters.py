"""Kora characters on the Quaternius Universal Animation Library (CC0) skeleton.

Run:  blender --background --python tools/blender/build_characters.py [-- --no-previews]

Builds smooth-shaded, stylized figures out of simple parts fitted to the UAL rig in its
T-pose, weights every part to the bones by rule (the robe skirt blends between hips and legs
so it swings without tearing), and exports:

  assets/blender/glb/jigme.glb   Jigme's avatar: hooded maroon robe, saffron scarf, glowing eyes
  assets/blender/glb/monk.glb    monk: maroon shamthab and zen, saffron vest with blue piping
  assets/blender/glb/novice.glb  young monk: the monk's robes with child proportions (scaled down in the game)
  assets/blender/glb/anims.glb   the shared skeleton with the animation clips the game uses
  assets/blender/glb/props.glb   hand prayer wheel, butter lamp, mani stone, small Lhasa Apso dog

Finger bones are removed (hands are mittens). The figures face -Y in Blender, which is +Z in
glTF / Three.js.
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kora_bl as K  # noqa: E402
from kora_bl import GOLD, MeshBuilder  # noqa: E402

UAL = os.path.join(K.ROOT, "assets", "raw", "ual", "gltf-universal-animation-library", "glTF",
                   "AnimationLibrary_Godot_Standard.gltf")
OUT = os.path.join(K.ROOT, "assets", "blender", "glb")
PREVIEWS = os.path.join(K.ROOT, "previews")

CLIPS = ["Idle_Loop", "Walk_Loop", "Walk_Formal_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Idle_Torch_Loop", "Interact",
         "Sitting_Idle_Loop", "Idle_Talking_Loop", "Jump_Start", "Jump_Loop", "Jump_Land", "Fixing_Kneeling"]
# Authored here on the same rig (see make_clap).
EXTRA_CLIPS = ["Debate_Clap"]
GLOW = 2  # material index for glowing eyes


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ geometry helpers


def loft(mb, rings, n, color, mat=0, colors=None, cap_bottom=True, cap_top=True):
    """Rings of (cx, cy, z, rx, ry) from bottom to top -> closed smooth solid."""
    v = []
    for cx, cy, z, rx, ry in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            v.append((cx + rx * math.cos(a), cy + ry * math.sin(a), z))
    faces, fcs = [], []
    for k in range(len(rings) - 1):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
            fcs.append(colors[k] if colors else None)
    if cap_bottom:
        faces.append(tuple(reversed(range(n))))
        fcs.append(None)
    if cap_top:
        last = (len(rings) - 1) * n
        faces.append(tuple(range(last, last + n)))
        fcs.append(colors[-1] if colors else None)
    mb._add(v, faces, K.col(color) if isinstance(color, str) else color, mat,
            [K.col(c) if isinstance(c, str) else c for c in fcs])


def ellipsoid(mb, c, r, color, mat=0, nu=14, nv=9, drop=None, deform=None):
    """UV ellipsoid; `drop(dir)` removes faces (e.g. a hood opening), `deform(p, dir)` shapes it."""
    cx, cy, cz = c
    rx, ry, rz = r
    v = []
    dirs = []
    for j in range(nv + 1):
        th = math.pi * j / nv - math.pi / 2
        for i in range(nu):
            ph = 2 * math.pi * i / nu
            d = Vector((math.cos(th) * math.cos(ph), math.cos(th) * math.sin(ph), math.sin(th)))
            p = Vector((cx + rx * d.x, cy + ry * d.y, cz + rz * d.z))
            if deform:
                p = deform(p, d)
            v.append(p.to_tuple())
            dirs.append(d)
    faces = []
    for j in range(nv):
        for i in range(nu):
            a = j * nu + i
            b = j * nu + (i + 1) % nu
            f = (a, b, b + nu, a + nu)
            if drop:
                dc = (dirs[a] + dirs[b] + dirs[b + nu] + dirs[a + nu]) / 4
                if drop(dc):
                    continue
            faces.append(f)
    mb._add(v, faces, K.col(color) if isinstance(color, str) else color, mat)


def tube_x(mb, x0, x1, y, z, r0, r1, color, n=10, flare=0.0, side=1):
    """Tube along the X axis (arms in T-pose); side=-1 mirrors to the right arm."""
    rings = [(x0, r0), (x1 - 0.06, r1), (x1, r1 + flare)]
    v = []
    for x, r in rings:
        for i in range(n):
            a = 2 * math.pi * i / n
            v.append((side * x, y + r * math.cos(a), z + r * math.sin(a)))
    faces = []
    for k in range(len(rings) - 1):
        for i in range(n):
            a, b = k * n + i, k * n + (i + 1) % n
            faces.append((a, b, b + n, a + n) if side > 0 else (a + n, b + n, b, a))
    faces.append(tuple(range(n)) if side > 0 else tuple(reversed(range(n))))
    last = (len(rings) - 1) * n
    faces.append(tuple(reversed(range(last, last + n))) if side > 0 else tuple(range(last, last + n)))
    mb._add(v, faces, K.col(color), 0)


# ------------------------------------------------------------------ weights (rest T-pose)


def w_torso(p):
    """Spine chain by height; shoulders blend into the upper arm."""
    x, y, z = p
    chain = [("DEF-hips", 0.95), ("DEF-spine.001", 1.11), ("DEF-spine.002", 1.245), ("DEF-spine.003", 1.4),
             ("DEF-neck", 1.53), ("DEF-head", 1.62)]
    w = {}
    if z <= chain[0][1]:
        w[chain[0][0]] = 1.0
    elif z >= chain[-1][1]:
        w[chain[-1][0]] = 1.0
    else:
        for (b0, z0), (b1, z1) in zip(chain, chain[1:]):
            if z0 <= z <= z1:
                t = (z - z0) / (z1 - z0)
                w[b0] = 1 - t
                w[b1] = t
                break
    a = smoothstep(0.15, 0.26, abs(x)) * smoothstep(1.25, 1.38, z)
    if a > 0:
        side = "L" if x > 0 else "R"
        w = {k: v * (1 - a) for k, v in w.items()}
        w[f"DEF-shoulder.{side}"] = w.get(f"DEF-shoulder.{side}", 0) + a * 0.4
        w[f"DEF-upper_arm.{side}"] = w.get(f"DEF-upper_arm.{side}", 0) + a * 0.6
    return w


def w_arm(p):
    x = abs(p[0])
    side = "L" if p[0] > 0 else "R"
    joints = [(f"DEF-shoulder.{side}", 0.12), (f"DEF-upper_arm.{side}", 0.33), (f"DEF-forearm.{side}", 0.6),
              (f"DEF-hand.{side}", 0.78)]
    if x <= joints[0][1]:
        return {joints[0][0]: 1.0}
    if x >= joints[-1][1]:
        return {joints[-1][0]: 1.0}
    for (b0, x0), (b1, x1) in zip(joints, joints[1:]):
        if x0 <= x <= x1:
            # Keep each segment rigid near its middle; blend only around the joint.
            t = smoothstep(x1 - (x1 - x0) * 0.35, x1 + 0.0001, x) if b1.startswith("DEF-hand") else \
                smoothstep(x0 + (x1 - x0) * 0.55, x1 + (x1 - x0) * 0.05, x)
            return {b0: 1 - t, b1: t}
    return {joints[-1][0]: 1.0}


def w_skirt(p):
    """Robe skirt: hips at the waist, following the legs more toward the hem, blended across
    the middle so the cloth stretches instead of tearing."""
    x, y, z = p
    leg = smoothstep(0.98, 0.55, z) * 0.8
    shin = smoothstep(0.5, 0.15, z)
    sl = smoothstep(-0.07, 0.07, x)
    w = {"DEF-hips": 1 - leg}
    for side, s in (("L", sl), ("R", 1 - sl)):
        if s * leg > 0:
            w[f"DEF-thigh.{side}"] = leg * s * (1 - shin * 0.6)
            w[f"DEF-shin.{side}"] = leg * s * shin * 0.6
    return w


def w_head(p):
    return {"DEF-head": 1.0} if p[2] > 1.56 else {"DEF-head": 0.6, "DEF-neck": 0.4}


def w_leg(p):
    x, y, z = p
    side = "L" if x > 0 else "R"
    if z < 0.12:
        return {f"DEF-foot.{side}": 1.0} if y > -0.12 else {f"DEF-toe.{side}": 0.6, f"DEF-foot.{side}": 0.4}
    if z < 0.53:
        return {f"DEF-shin.{side}": 1.0}
    return {f"DEF-thigh.{side}": 1.0}


def part(mb_builder, name, weight_fn, smooth=True):
    """Build one MeshBuilder into an object and store per-vertex weights from weight_fn."""
    ob = mb_builder.build(name)
    me = ob.data
    for poly in me.polygons:
        poly.use_smooth = smooth
    glow = bpy.data.materials.get("kora_glow")
    if glow is None:
        glow = bpy.data.materials.new("kora_glow")
        glow.use_nodes = True
        nt = glow.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.97, 0.88, 1)
        bsdf.inputs["Emission Strength"].default_value = 6.0
    me.materials.append(glow)
    for i, poly in enumerate(me.polygons):
        poly.material_index = mb_builder.fm[i]
    groups = {}
    for v in me.vertices:
        for bone, wt in weight_fn(tuple(v.co)).items():
            if wt <= 1e-4:
                continue
            if bone not in groups:
                groups[bone] = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
            groups[bone].add([v.index], wt, "REPLACE")
    return ob


# ------------------------------------------------------------------ characters

MAROON = "#7a2a22"
MAROON_DK = "#5e1f19"
SAFFRON = "#e0a030"
BLUE = "#1d4e89"
SKIN = "#9a6648"
SKIN_DK = "#7c4e36"
FACE_DARK = "#24161a"


def jigme_parts():
    parts = []
    # Robe body: one loft from hem to neck (skirt weights below the waist, torso above).
    mb = MeshBuilder(seed=3, vary=0.0)
    loft(mb, [(0, 0.01, 0.1, 0.34, 0.3), (0, 0.01, 0.35, 0.31, 0.27), (0, 0.01, 0.62, 0.26, 0.22),
              (0, 0.01, 0.9, 0.2, 0.16)], 18, MAROON)
    parts.append(part(mb, "robe_skirt", w_skirt))
    mb = MeshBuilder(seed=4, vary=0.0)
    loft(mb, [(0, 0.01, 0.88, 0.2, 0.16), (0, 0.01, 1.05, 0.2, 0.155), (0, 0.0, 1.22, 0.23, 0.165),
              (0, 0.0, 1.38, 0.24, 0.16), (0, 0.0, 1.46, 0.17, 0.12), (0, 0.0, 1.52, 0.09, 0.08)], 18, MAROON)
    # Sash at the waist
    loft(mb, [(0, 0.01, 0.9, 0.215, 0.175), (0, 0.01, 1.0, 0.212, 0.172)], 18, MAROON_DK)
    parts.append(part(mb, "robe_top", w_torso))
    # Mantle over the shoulders, part of the hood
    mb = MeshBuilder(seed=5, vary=0.0)
    loft(mb, [(0, 0.0, 1.3, 0.27, 0.19), (0, 0.0, 1.42, 0.25, 0.18), (0, 0.0, 1.52, 0.15, 0.13),
              (0, 0.01, 1.58, 0.12, 0.11)], 18, MAROON, cap_bottom=False)
    parts.append(part(mb, "mantle", w_torso))
    # Sleeves and mitten hands
    for side in (1, -1):
        mb = MeshBuilder(seed=6, vary=0.0)
        tube_x(mb, 0.14, 0.72, 0.065, 1.44, 0.085, 0.072, MAROON, n=12, flare=0.03, side=side)
        parts.append(part(mb, f"sleeve_{side}", w_arm))
        mb = MeshBuilder(seed=7, vary=0.0)
        ellipsoid(mb, (side * 0.79, 0.06, 1.43), (0.06, 0.045, 0.05), SKIN_DK, nu=10, nv=6)
        parts.append(part(mb, f"hand_{side}", w_arm))
    # Hood: big, with a face opening, a soft point at the top-back.
    mb = MeshBuilder(seed=8, vary=0.0)

    def hood_deform(p, d):
        k = max(0.0, d.z) ** 3
        b = max(0.0, d.y) * max(0.0, d.z)
        return Vector((p.x * (1 - 0.15 * k), p.y + 0.08 * b + 0.04 * k, p.z + 0.11 * k))

    ellipsoid(mb, (0, 0.0, 1.69), (0.2, 0.21, 0.21), MAROON, nu=18, nv=12,
              drop=lambda d: d.y < -0.62 and -0.55 < d.z < 0.5, deform=hood_deform)
    # Tip of the hood, leaning back
    mb.push(Matrix.Translation((0, 0.06, 1.86)) @ Matrix.Rotation(-0.55, 4, "X"))
    mb.cyl(0.075, 0.0, 0.0, 0.17, 10, MAROON)
    mb.pop()
    # Dark face inside the hood, and glowing eyes.
    ellipsoid(mb, (0, -0.02, 1.67), (0.16, 0.15, 0.165), FACE_DARK, nu=14, nv=9)
    for sx in (-1, 1):
        ellipsoid(mb, (sx * 0.055, -0.165, 1.685), (0.022, 0.012, 0.03), (1, 1, 1), mat=GLOW, nu=8, nv=5)
    parts.append(part(mb, "hood", w_head))
    # Saffron scarf around the neck, with a loose tail over the right chest.
    mb = MeshBuilder(seed=9, vary=0.0)
    n = 16
    v = []
    for i in range(n):
        a = 2 * math.pi * i / n
        for (dr, dz) in ((0.0, -0.05), (0.05, 0.0), (0.0, 0.05), (-0.03, 0.0)):
            r = 0.15 + dr
            v.append((r * math.cos(a), 0.005 + r * 0.9 * math.sin(a), 1.5 + dz))
    faces = []
    for i in range(n):
        for k in range(4):
            a = i * 4 + k
            b = i * 4 + (k + 1) % 4
            c = ((i + 1) % n) * 4 + (k + 1) % 4
            d = ((i + 1) % n) * 4 + k
            faces.append((a, d, c, b))
    mb._add(v, faces, K.col(SAFFRON), 0)
    mb._add([(-0.04, -0.15, 1.47), (-0.12, -0.15, 1.47), (-0.13, -0.2, 1.2), (-0.05, -0.21, 1.18),
             (-0.04, -0.12, 1.47), (-0.12, -0.12, 1.47), (-0.13, -0.17, 1.2), (-0.05, -0.18, 1.18)],
            [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], K.col(SAFFRON), 0)
    parts.append(part(mb, "scarf", w_torso))
    # Legs and boots under the hem
    for side in (1, -1):
        mb = MeshBuilder(seed=10, vary=0.0)
        mb.cyl(0.05, 0.055, 0.1, 0.4, 10, "#4a2b24", cx=side * 0.09, cy=0.03)
        ellipsoid(mb, (side * 0.09, -0.04, 0.06), (0.065, 0.13, 0.065), "#3a2216", nu=10, nv=6)
        parts.append(part(mb, f"leg_{side}", w_leg))
    return parts


def monk_parts(head=1.0):
    """Monk robes on the rig. `head` > 1 enlarges the head about the neck (novices)."""
    parts = []

    def hc(c):  # head-space point scaled about the neck
        return (c[0] * head, c[1] * head, 1.56 + (c[2] - 1.56) * head)

    def hr(r):
        return tuple(x * head for x in r)
    # Shamthab: deep maroon skirt, ankle length
    mb = MeshBuilder(seed=13, vary=0.0)
    loft(mb, [(0, 0.01, 0.08, 0.3, 0.27), (0, 0.01, 0.4, 0.28, 0.24), (0, 0.01, 0.7, 0.23, 0.19),
              (0, 0.01, 0.98, 0.19, 0.155)], 18, MAROON_DK)
    parts.append(part(mb, "shamthab", w_skirt))
    # Dhonka: saffron sleeveless vest, blue piping at the armholes
    mb = MeshBuilder(seed=14, vary=0.0)
    loft(mb, [(0, 0.01, 0.92, 0.228, 0.19), (0, 0.01, 0.98, 0.21, 0.172), (0, 0.0, 1.15, 0.21, 0.155),
              (0, 0.0, 1.32, 0.23, 0.155), (0, 0.0, 1.44, 0.21, 0.135), (0, 0.0, 1.5, 0.08, 0.075)], 18, SAFFRON)
    for sx in (-1, 1):
        mb.push(Matrix.Translation((sx * 0.19, 0.0, 1.38)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
        mb.cyl(0.075, 0.075, -0.015, 0.015, 10, BLUE, caps=False)
        mb.pop()
    parts.append(part(mb, "dhonka", w_torso))
    # Zen: maroon shawl wrapped diagonally from the left shoulder to the right hip.
    mb = MeshBuilder(seed=15, vary=0.0)
    n = 20
    v = []
    for i in range(n):
        a = 2 * math.pi * i / n
        cx, cy = math.cos(a), math.sin(a)
        zc = 1.2 + 0.2 * cx  # high on the left (+x), low on the right
        for (dr, dz) in ((0.0, -0.11), (0.035, 0.0), (0.0, 0.11), (-0.01, 0.0)):
            r = 0.225 + dr
            v.append((r * cx, 0.005 + r * 0.72 * cy, zc + dz))
    faces = []
    for i in range(n):
        for k in range(4):
            a = i * 4 + k
            b = i * 4 + (k + 1) % 4
            c = ((i + 1) % n) * 4 + (k + 1) % 4
            d = ((i + 1) % n) * 4 + k
            faces.append((a, d, c, b))
    mb._add(v, faces, K.col(MAROON), 0)
    # Shawl drape over the left shoulder and upper arm
    tube_x(mb, 0.12, 0.42, 0.02, 1.43, 0.1, 0.09, MAROON, n=12, flare=0.015, side=1)
    parts.append(part(mb, "zen", lambda p: w_arm(p) if p[0] > 0.2 and p[2] > 1.33 else w_torso(p)))
    # Bare arms (skin): right arm fully, left forearm
    for side in (1, -1):
        mb = MeshBuilder(seed=16, vary=0.0)
        x0 = 0.4 if side > 0 else 0.15
        tube_x(mb, x0, 0.75, 0.065, 1.44, 0.058 if side < 0 else 0.052, 0.045, SKIN, n=10, side=side)
        ellipsoid(mb, (side * 0.79, 0.06, 1.43), (0.055, 0.04, 0.045), SKIN, nu=10, nv=6)
        parts.append(part(mb, f"arm_{side}", w_arm))
    # Head: shaved, stylized slightly large, simple closed eyes, small ears
    mb = MeshBuilder(seed=17, vary=0.0)
    ellipsoid(mb, hc((0, -0.005, 1.68)), hr((0.14, 0.145, 0.16)), SKIN, nu=18, nv=11)
    ellipsoid(mb, hc((0, -0.0, 1.755)), hr((0.134, 0.138, 0.095)), "#6e4a38", nu=18, nv=6,
              drop=lambda d: d.z < 0.15)  # very short hair shadow on top
    for sx in (-1, 1):
        ellipsoid(mb, hc((sx * 0.14, 0.0, 1.67)), hr((0.022, 0.032, 0.045)), SKIN, nu=8, nv=5)
        a = hc((sx * 0.05 - 0.028, -0.148, 1.69))
        b = hc((sx * 0.05 + 0.028, -0.138, 1.698))
        mb.box(*a, *b, "#2a1a14")
    ellipsoid(mb, hc((0, -0.15, 1.645)), hr((0.02, 0.016, 0.024)), SKIN_DK, nu=8, nv=5)
    mb.cyl(0.055, 0.06, 1.5, 1.58, 10, SKIN)  # neck
    parts.append(part(mb, "head", w_head))
    # Legs and sandals
    for side in (1, -1):
        mb = MeshBuilder(seed=18, vary=0.0)
        mb.cyl(0.045, 0.05, 0.06, 0.25, 10, SKIN, cx=side * 0.09, cy=0.03)
        ellipsoid(mb, (side * 0.09, -0.04, 0.05), (0.06, 0.12, 0.05), "#5b3721", nu=10, nv=6)
        parts.append(part(mb, f"leg_{side}", w_leg))
    return parts


# ------------------------------------------------------------------ props


def build_props():
    objs = []
    # Hand prayer wheel: wooden handle along +Z, gold drum, cap and finial, weight on a chain.
    mb = MeshBuilder(seed=31, vary=0.01)
    mb.cyl(0.018, 0.022, -0.16, 0.06, 8, "#5b3721")
    mb.cyl(0.03, 0.03, -0.18, -0.16, 8, "gold", mat=GOLD)
    handle = mb.build("prayer_wheel_hand")
    mb = MeshBuilder(seed=32, vary=0.01)
    mb.stack_profile([(0.0, 0.0), (0.055, 0.0), (0.06, 0.012), (0.055, 0.02), (0.055, 0.095), (0.06, 0.103),
                      (0.055, 0.115), (0.03, 0.14), (0.01, 0.17), (0.016, 0.18), (0.0, 0.2)], 12, "gold", mat=GOLD,
                     colors=[K.col(c) for c in ("gold", "gold", "gold", "copper", "gold", "gold", "gold", "gold", "gold",
                                                "gold")])
    mb.push(Matrix.Translation((0.075, 0, 0.06)))
    mb.cyl(0.004, 0.004, 0.0, 0.03, 4, "gold", mat=GOLD)
    mb.pop()
    ellipsoid(mb, (0.075, 0, 0.045), (0.016, 0.016, 0.016), "gold", mat=GOLD, nu=8, nv=5)
    drum = mb.build("prayer_wheel_hand_drum")
    drum.parent = handle
    drum.location = (0, 0, 0.06)
    objs.append(handle)
    # Butter lamp: gold chalice with butter and a wick; the flame is added in the game.
    mb = MeshBuilder(seed=33, vary=0.01)
    mb.stack_profile([(0.0, 0.0), (0.06, 0.0), (0.06, 0.012), (0.035, 0.02), (0.018, 0.05), (0.016, 0.075),
                      (0.03, 0.085), (0.07, 0.1), (0.078, 0.125), (0.07, 0.128)], 12, "gold", mat=GOLD)
    mb.cyl(0.068, 0.068, 0.11, 0.118, 12, "#f3e3a6")
    mb.cyl(0.004, 0.003, 0.118, 0.135, 4, "#f4f1ea")
    lamp = mb.build("butter_lamp")
    lamp.location = (1, 0, 0)
    objs.append(lamp)
    # Mani stone: flat slate slab with a smooth panel for the mantra (added in the game).
    mb = MeshBuilder(seed=34, vary=0.03)
    poly = [(-0.2, -0.04), (0.18, -0.045), (0.22, -0.02), (0.21, 0.04), (-0.19, 0.045), (-0.23, 0.0)]
    mb.push(Matrix.Rotation(math.pi / 2, 4, "X"))
    mb.prism([(x, y * 4) for x, y in poly], -0.04, 0.04, "#5e6a8e")
    mb.box(-0.15, -0.12, -0.046, 0.15, 0.12, -0.04, "#6f7396")
    mb.pop()
    stone = mb.build("mani_stone")
    stone.location = (2, 0, 0)
    objs.append(stone)
    # A small Lhasa Apso (a Tibetan temple dog): honey coat, long ears, plumed tail over the back.
    # Faces -Y like the characters; head and tail are separate nodes the game can animate.
    coat, dark, nose = "#c99a5b", "#8a5a32", "#2a1a14"
    mb = MeshBuilder(seed=35, vary=0.02)
    ellipsoid(mb, (0, 0.02, 0.24), (0.11, 0.21, 0.11), coat, nu=12, nv=8)
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.cyl(0.035, 0.03, 0.0, 0.2, 7, coat, cx=sx * 0.06, cy=sy * 0.12)
            ellipsoid(mb, (sx * 0.06, sy * 0.12 - 0.015, 0.02), (0.035, 0.045, 0.025), dark, nu=7, nv=4)
    dog = mb.build("dog")
    mb = MeshBuilder(seed=36, vary=0.02)
    ellipsoid(mb, (0, -0.06, 0.06), (0.085, 0.085, 0.08), coat, nu=12, nv=8)
    ellipsoid(mb, (0, -0.135, 0.04), (0.04, 0.045, 0.035), dark, nu=8, nv=5)
    ellipsoid(mb, (0, -0.178, 0.05), (0.014, 0.01, 0.012), nose, nu=6, nv=4)
    for sx in (-1, 1):
        ellipsoid(mb, (sx * 0.075, -0.04, 0.0), (0.03, 0.035, 0.08), dark, nu=8, nv=5)
        ellipsoid(mb, (sx * 0.032, -0.128, 0.085), (0.012, 0.006, 0.012), nose, nu=6, nv=4)
    head = mb.build("dog_head")
    head.parent = dog
    head.location = (0, -0.17, 0.3)
    mb = MeshBuilder(seed=37, vary=0.02)
    for i in range(5):  # plume curling up and forward over the back
        a = i / 4 * 2.2
        ellipsoid(mb, (0, 0.02 - math.sin(a) * 0.08, math.sin(a * 0.5) * 0.12 + 0.02), (0.05 - i * 0.004, 0.05, 0.045),
                  coat if i % 2 else "#d9ad6e", nu=8, nv=5)
    tail = mb.build("dog_tail")
    tail.parent = dog
    tail.location = (0, 0.2, 0.3)
    dog.location = (3, 0, 0)
    objs.append(dog)
    for o in objs + [drum, head, tail]:
        for p in o.data.polygons:
            p.use_smooth = o.name.startswith(("prayer", "dog")) or o.name == "butter_lamp"
    return objs


# ------------------------------------------------------------------ pipeline


def load_rig():
    bpy.ops.import_scene.gltf(filepath=UAL)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    # Remove finger bones (mitten hands) and unused actions.
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in list(arm.data.edit_bones):
        if eb.name.startswith(("DEF-f_", "DEF-thumb")):
            arm.data.edit_bones.remove(eb)
    bpy.ops.object.mode_set(mode="OBJECT")
    for a in list(bpy.data.actions):
        if a.name not in CLIPS:
            bpy.data.actions.remove(a)
    # Strip finger channels from the remaining clips.
    for a in bpy.data.actions:
        curves = _fcurves(a)
        for fc in list(curves):
            if "DEF-f_" in fc.data_path or "DEF-thumb" in fc.data_path:
                curves.remove(fc)
    make_clap(arm)
    arm.animation_data_create()
    arm.animation_data.action = None
    # Every clip as its own NLA track so the exporter writes them all.
    for a in bpy.data.actions:
        tr = arm.animation_data.nla_tracks.new()
        tr.name = a.name
        st = tr.strips.new(a.name, int(a.frame_range[0]), a)
        st.name = a.name
        tr.mute = True
    return arm


def make_clap(arm):
    """Author the debate clap on the rig: the questioner raises the right hand high, then brings
    it down to strike the left palm held out in front, and draws it back up. Two IK chains follow
    animated targets over the idle pose; the result is baked to a plain action (2 s loop)."""
    sc = bpy.context.scene
    arm.animation_data_create()
    arm.animation_data.action = bpy.data.actions["Idle_Loop"]
    # Rig faces -Y; its right side is -X. Positions in meters, rig at the origin.
    keys = {
        "R": [(1, (-0.2, -0.08, 1.86)), (12, (-0.18, -0.02, 1.93)), (21, (0.02, -0.42, 1.2)),
              (26, (-0.06, -0.38, 1.06)), (37, (-0.2, -0.16, 1.62)), (49, (-0.2, -0.08, 1.86))],
        "L": [(1, (0.15, -0.36, 1.1)), (19, (0.08, -0.4, 1.16)), (22, (0.06, -0.41, 1.18)),
              (31, (0.17, -0.3, 1.06)), (49, (0.15, -0.36, 1.1))],
    }
    empties = []
    for side, frames in keys.items():
        e = bpy.data.objects.new(f"ik_{side}", None)
        sc.collection.objects.link(e)
        for f, loc in frames:
            e.location = loc
            e.keyframe_insert("location", frame=f)
        c = arm.pose.bones[f"DEF-forearm.{side}"].constraints.new("IK")
        c.target = e
        c.chain_count = 2
        empties.append(e)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.nla.bake(frame_start=1, frame_end=49, only_selected=True, visual_keying=True, clear_constraints=True,
                     use_current_action=False, bake_types={"POSE"})
    bpy.ops.object.mode_set(mode="OBJECT")
    act = arm.animation_data.action
    act.name = "Debate_Clap"
    arm.animation_data.action = None
    for e in empties:
        helper = e.animation_data.action if e.animation_data else None
        bpy.data.objects.remove(e, do_unlink=True)
        if helper:
            bpy.data.actions.remove(helper)
    return act


def _fcurves(action):
    """F-curves of an action (Blender 4.4+ layered actions keep them in channelbags)."""
    if hasattr(action, "layers") and len(action.layers):
        out = []
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    out.append(bag.fcurves)

        class Multi:
            def __iter__(self):
                for fcs in out:
                    yield from list(fcs)

            def remove(self, fc):
                for fcs in out:
                    try:
                        fcs.remove(fc)
                        return
                    except (RuntimeError, ValueError, ReferenceError):
                        continue

        return Multi()
    return action.fcurves


def skin(parts, arm, name):
    ob = K.join(parts, name)
    ob.parent = arm
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    # Normalize weights per vertex.
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="WEIGHT_PAINT")
    bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    bpy.ops.object.vertex_group_limit_total(limit=4)
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


def export(objs, path, animations):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    kw = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=False,
              export_vertex_color="ACTIVE", export_texcoords=False, export_skins=True,
              export_animations=animations)
    if animations:
        kw.update(export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_optimize_animation_size=True,
                  export_anim_single_armature=True)
    bpy.ops.export_scene.gltf(**kw)
    return os.path.getsize(path)


def pose_preview(arm, figures, path, clips):
    """Render the figures in a few poses side by side (Eevee, dusk)."""
    scene = bpy.context.scene
    K.setup_dusk(scene, sun_dir=(0.5, -0.8, 0.5))
    bpy.ops.mesh.primitive_plane_add(size=200)
    g = bpy.context.object
    gm = bpy.data.materials.new("ground")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*K.col("#5aab59"), 1)
    g.data.materials.append(gm)
    K.camera(scene, (0.9, -4.6, 1.5), (0.0, 0, 1.0), lens=50)
    tmp = []
    for i, (clip, frac) in enumerate(clips):
        act = bpy.data.actions[clip]
        for tr in arm.animation_data.nla_tracks:
            tr.mute = True
        arm.animation_data.action = act
        s, e = act.frame_range
        scene.frame_set(int(s + (e - s) * frac))
        p = os.path.join(PREVIEWS, f"_tmp_{i}.png")
        K.render(scene, p, 520, 720)
        tmp.append(p)
    arm.animation_data.action = None
    W, H = 520, 720
    sheet = bpy.data.images.new("sheet", W * len(tmp), H)
    px = [0.0] * (W * len(tmp) * H * 4)
    for i, p in enumerate(tmp):
        img = bpy.data.images.load(p)
        src = list(img.pixels)
        for y in range(H):
            start = (y * W * len(tmp) + i * W) * 4
            px[start:start + W * 4] = src[y * W * 4:(y + 1) * W * 4]
        os.remove(p)
    sheet.pixels = px
    sheet.filepath_raw = path
    sheet.file_format = "PNG"
    sheet.save()
    bpy.data.objects.remove(g, do_unlink=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-previews", action="store_true")
    args = ap.parse_args(argv)
    os.makedirs(OUT, exist_ok=True)
    poses = [("Idle_Loop", 0.3), ("Walk_Loop", 0.25), ("Jog_Fwd_Loop", 0.3), ("Jump_Loop", 0.4),
             ("Debate_Clap", 0.05), ("Debate_Clap", 0.43), ("Fixing_Kneeling", 0.3)]

    for name, builder in (("jigme", jigme_parts), ("monk", monk_parts), ("novice", lambda: monk_parts(head=1.32))):
        K.reset_scene()
        arm = load_rig()
        arm.name = "Rig"
        body = skin(builder(), arm, name)
        tris = K.tri_count(body)
        size = export([arm, body], os.path.join(OUT, f"{name}.glb"), animations=False)
        print(f"CHAR {name}: {tris} tris, {size / 1024:.0f} KB raw")
        if not args.no_previews:
            pose_preview(arm, [body], os.path.join(PREVIEWS, f"chars-{name}-poses.png"), poses)

    # Shared animation clips on the bare skeleton.
    K.reset_scene()
    arm = load_rig()
    arm.name = "Rig"
    size = export([arm], os.path.join(OUT, "anims.glb"), animations=True)
    print(f"ANIMS {len(bpy.data.actions)} clips, {size / 1024:.0f} KB raw")

    K.reset_scene()
    props = build_props()
    size = K.export_glb(props, os.path.join(OUT, "props.glb"))
    print(f"PROPS {size / 1024:.0f} KB raw")


if __name__ == "__main__":
    main()
