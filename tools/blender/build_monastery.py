"""Procedural Tibetan monastery pieces for Kora.

Run:  blender --background --python tools/blender/build_monastery.py [-- --only temple,stupa] [--no-previews] [--no-bake]

Builds each piece from parametric functions, bakes AO into vertex colors, renders Eevee
previews to previews/, and exports GLBs to assets/blender/glb/ (compressed later into
public/models/ by tools/compress_models.sh).

Conventions: meters, origin at ground center, front facing +X (east), Z up in Blender.
Spinning parts (prayer wheels) are separate objects named wheel_*, so the game can rotate them.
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

BATTER = math.radians(7)  # walls lean in ~7° as they rise
OUT_GLB = os.path.join(K.ROOT, "assets", "blender", "glb")
PREVIEWS = os.path.join(K.ROOT, "previews")


# ------------------------------------------------------------------ wall faces


class Face:
    """One battered wall face of a block. frame(u) gives a matrix whose local axes are
    x = along the wall, y = out of the wall, z = up the (leaning) wall, origin on the wall base."""

    def __init__(self, base_center, outward, half_len, batter=BATTER):
        self.p0 = Vector(base_center)
        self.o = Vector(outward).normalized()
        self.t = Vector((-self.o.y, self.o.x, 0))
        s = math.tan(batter)
        self.V = (Vector((0, 0, 1)) - self.o * s).normalized()
        self.W = (self.o + Vector((0, 0, s))).normalized()
        self.half = half_len
        self.s = s

    def frame(self, u, lift=0.0):
        """Matrix for local coords at position u along the wall; lift = vertical height."""
        origin = self.p0 + self.t * u + self.V * (lift / math.cos(BATTER))
        m = Matrix.Identity(4)
        for i, axis in enumerate((self.t, self.W, self.V)):
            m[0][i], m[1][i], m[2][i] = axis
        m.translation = origin
        return m


def block(mb, cx, cy, hx, hy, z0, h, color, top=None, batter=BATTER, rough=0.04):
    """Battered block with base half-sizes hx, hy. Returns its four faces keyed +x,-x,+y,-y."""
    inset = h * math.tan(batter)
    mb.box(cx - hx, cy - hy, z0, cx + hx, cy + hy, z0 + h, color, taper=(inset, inset), top=top, rough=rough, bevel=True)
    return {
        "+x": Face((cx + hx, cy, z0), (1, 0, 0), hy, batter),
        "-x": Face((cx - hx, cy, z0), (-1, 0, 0), hy, batter),
        "+y": Face((cx, cy + hy, z0), (0, 1, 0), hx, batter),
        "-y": Face((cx, cy - hy, z0), (0, -1, 0), hx, batter),
    }


def story(mb, cx, cy, hx, hy, z0, h, band=0.9, lip=True, ornaments=0, roof_color="stoneDark"):
    """A whitewashed battered story topped by a maroon parapet band (and gold ornaments).
    Returns (faces, top_half_x, top_half_y, z_top)."""
    wall_h = h - band
    faces = block(mb, cx, cy, hx, hy, z0, wall_h, "whitewash")
    i1 = wall_h * math.tan(BATTER)
    bhx, bhy = hx - i1, hy - i1
    block(mb, cx, cy, bhx + 0.04, bhy + 0.04, z0 + wall_h, band, "band", top=roof_color, rough=0.02)
    i2 = band * math.tan(BATTER)
    thx, thy = bhx + 0.04 - i2, bhy + 0.04 - i2
    ztop = z0 + h
    if lip:
        # Thin dark cornice with a slight lip, and a low white coping on top.
        mb.box(cx - thx - 0.12, cy - thy - 0.12, ztop, cx + thx + 0.12, cy + thy + 0.12, ztop + 0.14, "woodDark", top=roof_color)
        ztop += 0.14
    if ornaments:
        band_faces = {
            k: Face(v.p0 + Vector((0, 0, wall_h)) + v.o * 0.04, v.o, v.half - i1) for k, v in faces.items()
        }
        for f in band_faces.values():
            n = ornaments
            span = (f.half - 0.6) * 2
            for i in range(n):
                u = -span / 2 + span * (i + 0.5) / n
                mb.push(f.frame(u, band * 0.5))
                mb.push(Matrix.Rotation(math.pi / 2, 4, "X"))
                mb.cyl(0.17, 0.17, 0.0, 0.07, 6, "gold", mat=GOLD, rot=math.pi / 6, bottom=False)
                mb.pop()
                mb.pop()
    return faces, thx, thy, ztop


def window(mb, face, u, z, w=0.8, h=1.0, beams=3):
    """Tibetan window on a wall face: black trapezoid surround (wider at the bottom),
    dark red window frame with dark pane, lintel with painted beam ends, striped valance."""
    mb.push(face.frame(u, z))
    hw = w / 2
    # Black trapezoid surround: wider at the bottom than the top.
    mb.box(-hw - 0.32, 0, -0.16, hw + 0.32, 0.035, h + 0.1, "frame", taper=(0.16, 0), skip=("-y",))
    mb.box(-hw, 0.03, 0, hw, 0.075, h, "door", skip=("-y",))
    mb.box(-hw + 0.09, 0.07, 0.09, hw - 0.09, 0.09, h - 0.09, "pane", skip=("-y", "-z"))
    # Lintel, beam ends, valance.
    top = h + 0.12
    mb.box(-hw - 0.42, 0, top, hw + 0.42, 0.3, top + 0.16, "woodDark", skip=("-y",))
    colors = ("red", "green", "blue")
    span = w + 0.6
    for i in range(beams):
        x = -span / 2 + span * (i + 0.5) / beams
        mb.box(x - 0.06, 0, top + 0.16, x + 0.06, 0.36, top + 0.27, colors[i % 3], skip=("-y",))
    mb.box(-hw - 0.36, 0.3, top - 0.08, hw + 0.36, 0.33, top + 0.02, "white", skip=("-y",))
    mb.box(-hw - 0.36, 0.31, top - 0.16, hw + 0.36, 0.34, top - 0.08, "red", skip=("-y",))
    mb.box(-hw - 0.36, 0.32, top - 0.24, hw + 0.36, 0.35, top - 0.16, "blue", skip=("-y",))
    mb.pop()


def windows_along(mb, face, n, z, w, h, margin=1.2, skip_center=0.0):
    span = (face.half - margin) * 2
    for i in range(n):
        u = -span / 2 + span * (i + 0.5) / n if n > 1 else 0.0
        if skip_center and abs(u) < skip_center:
            continue
        window(mb, face, u, z, w, h)


def door(mb, face, u, w=2.2, h=3.0):
    mb.push(face.frame(u, 0.0))
    hw = w / 2
    mb.box(-hw - 0.3, 0, 0, hw + 0.3, 0.05, h + 0.25, "frame", taper=(0.12, 0), skip=("-y",))
    mb.box(-hw, 0.04, 0, -0.02, 0.12, h, "door", skip=("-y",))
    mb.box(0.02, 0.04, 0, hw, 0.12, h, "door", skip=("-y",))
    for x in (-0.25, 0.25):  # brass ring handles
        mb.push(Matrix.Translation((x, 0.14, h * 0.48)))
        mb.ring(0.12, 0.08, 0.03, 8, "gold", mat=GOLD)
        mb.pop()
    # Lintel with beam ends and valance, as on windows
    top = h + 0.3
    mb.box(-hw - 0.5, 0, top, hw + 0.5, 0.35, top + 0.18, "woodDark", skip=("-y",))
    for i, c in enumerate(("red", "green", "blue", "red", "green", "blue")):
        x = -hw - 0.3 + (w + 0.6) * (i + 0.5) / 6
        mb.box(x - 0.07, 0, top + 0.18, x + 0.07, 0.42, top + 0.3, c, skip=("-y",))
    for k, c in enumerate(("white", "red", "blue")):
        mb.box(-hw - 0.4, 0.35 + k * 0.01, top - 0.09 * (k + 1), hw + 0.4, 0.38 + k * 0.01, top - 0.09 * k, c, skip=("-y",))
    mb.pop()


def column(mb, x, y, z0, h, r=0.22, color="column"):
    mb.cbox(x, y, z0, r * 2.4, r * 2.4, 0.18, "stoneDark")  # base
    mb.cyl(r, r * 0.92, z0 + 0.18, z0 + h - 0.45, 8, color, cx=x, cy=y, rot=math.pi / 8)
    # Simple bracket capital: stepped blocks, painted.
    mb.cbox(x, y, z0 + h - 0.45, r * 2.6, r * 2.6, 0.18, "green")
    mb.cbox(x, y, z0 + h - 0.27, r * 4.2, r * 2.2, 0.27, "red")


def gold_finial(mb, x, y, z, s=1.0):
    mb.push(Matrix.Translation((x, y, z)) @ Matrix.Scale(s, 4))
    mb.stack_profile([(0.35, 0), (0.35, 0.12), (0.22, 0.2), (0.3, 0.45), (0.18, 0.7), (0.24, 0.85), (0.08, 1.05), (0.12, 1.15),
                      (0.0, 1.45)], 8, "gold", mat=GOLD)
    mb.pop()


def banner_at(mb, x, y, z, h=1.1):
    """Gold cylindrical victory banner (gyaltsen) for roof corners."""
    mb.push(Matrix.Translation((x, y, z)))
    r = 0.24
    mb.stack_profile([(0.07, 0), (r, 0.25), (r * 1.15, 0.3 + h * 0.65), (r * 0.55, 0.32 + h * 0.85), (0.0, 0.5 + h)],
                     6, "gold", mat=GOLD)
    mb.pop()


def golden_roof(mb, cx, cy, z, half, rise=1.5, upturn=0.35, ridge=0.25):
    """Gilded hip roof with upturned corners (the small golden roof on the main temple)."""
    e = half
    # Eave ring: corners raised, edge midpoints lower.
    corners = [(cx + e, cy + e), (cx - e, cy + e), (cx - e, cy - e), (cx + e, cy - e)]
    pts = []
    for i in range(4):
        a, b = corners[i], corners[(i + 1) % 4]
        pts.append((a[0], a[1], z + upturn))
        pts.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z))
    top = [(cx + ridge, cy + ridge, z + rise), (cx - ridge, cy + ridge, z + rise), (cx - ridge, cy - ridge, z + rise),
           (cx + ridge, cy - ridge, z + rise)]
    verts = pts + top + [(x, y, zz - 0.14) for x, y, zz in pts]
    faces = []
    for i in range(4):
        c0, m, c1 = 2 * i, 2 * i + 1, (2 * i + 2) % 8
        t0, t1 = 8 + i, 8 + (i + 1) % 4
        faces += [(c0, m, t0), (m, t1, t0), (m, c1, t1)]
    faces.append((8, 9, 10, 11))
    # Eave thickness and underside.
    for i in range(8):
        j = (i + 1) % 8
        faces.append((12 + i, 12 + j, j, i))
    faces.append(tuple(12 + k for k in reversed(range(8))))
    mb._add(verts, faces, K.col("gold"), GOLD,
            [None] * 13 + [K.col("woodDark")] * 9)


def dharma_wheel_and_deer(mb, x, y, z, s=1.0):
    """Golden Dharma wheel flanked by two kneeling deer, facing +X."""
    mb.push(Matrix.Translation((x, y, z)) @ Matrix.Scale(s, 4))
    mb.cyl(0.42, 0.34, 0, 0.18, 8, "gold", mat=GOLD)  # lotus base
    mb.push(Matrix.Translation((0, 0, 0.95)) @ Matrix.Rotation(math.pi / 2, 4, "Z"))
    mb.ring(0.72, 0.58, 0.12, 12, "gold", mat=GOLD)
    mb.push(Matrix.Rotation(math.pi / 2, 4, "X"))
    mb.cyl(0.16, 0.16, -0.08, 0.08, 8, "gold", mat=GOLD)
    mb.pop()
    for i in range(8):
        a = i * math.pi / 4
        mb.push(Matrix.Rotation(-a, 4, "Y"))
        mb.box(-0.03, -0.03, 0.14, 0.03, 0.03, 0.6, "gold", mat=GOLD)
        mb.pop()
    mb.pop()
    mb.box(-0.05, -0.05, 0.18, 0.05, 0.05, 0.3, "gold", mat=GOLD)
    for side in (-1, 1):
        mb.push(Matrix.Translation((0, side * 1.05, 0)))
        # Kneeling deer, body along y, head turned toward the wheel (toward -side*y).
        d = -side
        mb.box(-0.22, -0.4, 0, 0.22, 0.4, 0.18, "gold", mat=GOLD)  # folded legs
        mb.box(-0.2, -0.35, 0.18, 0.2, 0.35, 0.55, "gold", mat=GOLD)  # body
        mb.push(Matrix.Translation((0, d * 0.28, 0.5)) @ Matrix.Rotation(d * -0.35, 4, "X"))
        mb.box(-0.09, -0.09, 0, 0.09, 0.09, 0.45, "gold", mat=GOLD)  # neck
        mb.box(-0.1, -0.1 + d * 0.06, 0.4, 0.1, 0.12 + d * 0.06, 0.6, "gold", mat=GOLD)  # head
        mb.box(-0.15, -0.02, 0.58, -0.07, 0.02, 0.72, "gold", mat=GOLD)  # ears
        mb.box(0.07, -0.02, 0.58, 0.15, 0.02, 0.72, "gold", mat=GOLD)
        mb.pop()
        mb.pop()
    mb.pop()


# ------------------------------------------------------------------ pieces


def build_temple():
    """Main temple (Mandala hall): ~20 m x 20 m, three stories stepping back, ~13 m to the flat roof."""
    mb = MeshBuilder(seed=11)
    # Stone plinth
    mb.box(-10.8, -10.8, 0, 10.8, 10.8, 0.6, "stone", taper=(0.15, 0.15), top="stoneDark", rough=0.06)
    z = 0.6
    # Story 1
    f1, t1x, t1y, z1 = story(mb, 0, 0, 10, 10, z, 5.0, band=0.95, ornaments=6)
    # Story 2, set back toward the rear (west) so the front gets a terrace.
    f2, t2x, t2y, z2 = story(mb, -1.2, 0, 7.2, 7.4, z1, 3.9, band=0.85, ornaments=5)
    # Story 3
    f3, t3x, t3y, z3 = story(mb, -1.8, 0, 4.9, 5.0, z2, 3.4, band=0.8, ornaments=3)

    # Windows: small on the ground floor, larger above.
    for k in ("+y", "-y"):
        windows_along(mb, f1[k], 3, 2.0, 0.7, 0.9, margin=2.2)
    windows_along(mb, f1["-x"], 2, 2.0, 0.7, 0.9, margin=3.0)
    for u in (-6.6, 6.6):
        window(mb, f1["+x"], u, 2.0, 0.7, 0.9)
    windows_along(mb, f2["+x"], 3, 1.0, 0.95, 1.2, margin=1.6)
    windows_along(mb, f2["-x"], 2, 1.0, 0.95, 1.2, margin=2.0)
    for k in ("+y", "-y"):
        windows_along(mb, f2[k], 3, 1.0, 0.95, 1.2, margin=1.6)
    for k in ("+x", "-x", "+y", "-y"):
        windows_along(mb, f3[k], 2, 0.8, 1.0, 1.3, margin=1.4)

    # Entrance portico on the east face: platform, steps, four red columns, roof, side walls.
    px0, px1 = 10.0, 13.4
    pw = 4.6
    mb.box(px0 - 0.6, -pw - 0.3, 0, px1, pw + 0.3, 0.6, "stone", top="stoneDark", rough=0.04)
    for i in range(3):
        mb.box(px1 + i * 0.38, -2.2, 0, px1 + 0.38 + i * 0.38, 2.2, 0.6 - (i + 1) * 0.2 + 0.2, "stone", top="stone")
    for y in (-3.3, -1.1, 1.1, 3.3):
        column(mb, px1 - 0.5, y, 0.6, 4.1)
    for s in (-1, 1):  # side walls framing the porch (mural space on the inside)
        mb.box(px0 - 0.2, s * pw - 0.35, 0.6, px1 - 0.1, s * pw + 0.35, 4.7, "whitewash", rough=0.03)
        mb.box(px0 + 0.4, s * (pw - 0.36) - 0.02, 1.2, px1 - 0.6, s * (pw - 0.36) + 0.02, 3.8, "ochre")
    mb.box(px0 - 0.4, -pw - 0.5, 4.7, px1 + 0.25, pw + 0.5, 5.5, "band", top="stoneDark")
    mb.box(px0 - 0.4, -pw - 0.6, 5.5, px1 + 0.35, pw + 0.6, 5.66, "woodDark", top="stoneDark")
    porch_face = Face((px1 + 0.25, 0, 4.7), (1, 0, 0), pw, batter=0)
    for i in range(4):
        u = -pw + 0.8 + (2 * pw - 1.6) * i / 3
        mb.push(porch_face.frame(u, 0.4))
        mb.push(Matrix.Rotation(math.pi / 2, 4, "X"))
        mb.cyl(0.16, 0.16, 0, 0.07, 6, "gold", mat=GOLD, rot=math.pi / 6, bottom=False)
        mb.pop()
        mb.pop()
    door(mb, f1["+x"], 0.0, 2.4, 3.2)

    # Roof details
    # Dharma wheel and deer on the porch roof, above the entrance.
    dharma_wheel_and_deer(mb, px1 - 1.0, 0, 5.66, s=0.95)
    # Victory banners at the corners of each roof.
    for (cx, hx, hy, zt) in ((0, t1x, t1y, z1), (-1.2, t2x, t2y, z2), (-1.8, t3x, t3y, z3)):
        for sx in (-1, 1):
            for sy in (-1, 1):
                banner_at(mb, cx + sx * (hx - 0.35), sy * (hy - 0.35), zt, h=1.0 if zt < z3 else 1.2)
    # Golden roof chamber and gilded roof on top.
    block(mb, -1.8, 0, 2.2, 2.2, z3, 1.7, "band", top="stoneDark", rough=0.0)
    golden_roof(mb, -1.8, 0, z3 + 1.7, 3.1, rise=1.6, upturn=0.4)
    gold_finial(mb, -1.8, 0, z3 + 1.7 + 1.6, s=1.1)

    ob = mb.build("temple")
    return [ob], mb


def build_stupa():
    """White stupa: square stepped base, dome (bumpa), harmika, 13-ring spire, gold top. Faces +X."""
    mb = MeshBuilder(seed=21)
    # Square stepped base (4 steps), whitewashed with a gold band on the top step.
    z = 0.0
    for i, (half, h) in enumerate(((3.0, 0.5), (2.6, 0.5), (2.25, 0.45), (1.9, 0.45))):
        mb.box(-half, -half, z, half, half, z + h, "whitewash" if i else "stone", top="whitewash", rough=0.02, bevel=True)
        z += h
    mb.box(-1.95, -1.95, z, 1.95, 1.95, z + 0.12, "gold", mat=GOLD)
    z += 0.12
    # Dome (bumpa)
    prof = [(1.45, 0), (1.75, 0.35), (1.85, 0.8), (1.75, 1.3), (1.45, 1.75), (1.0, 2.05), (0.55, 2.2)]
    mb.push(Matrix.Translation((0, 0, z)))
    mb.stack_profile(prof, 12, "whitewash", rot=math.pi / 12)
    mb.pop()
    # Small niche on the front of the dome (gold frame, dark inside)
    mb.box(1.66, -0.42, z + 0.45, 1.84, 0.42, z + 1.45, "gold", mat=GOLD, taper=(0, 0.08))
    mb.box(1.8, -0.3, z + 0.55, 1.9, 0.3, z + 1.3, "pane", taper=(0, 0.05))
    z += 2.2
    # Harmika (square box) with eyes area painted (left plain, gold trim)
    mb.box(-0.62, -0.62, z, 0.62, 0.62, z + 0.6, "whitewash", top="gold")
    mb.box(-0.72, -0.72, z + 0.6, 0.72, 0.72, z + 0.72, "gold", mat=GOLD)
    z += 0.72
    # 13-ring spire: stepped gold cone
    rings = 13
    prof = []
    for i in range(rings):
        r = 0.5 - 0.3 * i / rings
        zz = i * 0.22
        prof += [(r, zz), (r * 0.82, zz + 0.12)]
    prof += [(0.16, rings * 0.22)]
    mb.push(Matrix.Translation((0, 0, z)))
    mb.stack_profile(prof, 8, "gold", mat=GOLD)
    mb.pop()
    z += rings * 0.22
    # Parasol, moon, sun, jewel
    mb.cyl(0.6, 0.15, z, z + 0.3, 8, "gold", mat=GOLD)
    z += 0.3
    gold_finial(mb, 0, 0, z, s=0.7)
    return [mb.build("stupa")], mb


def wheel_mesh(name, r, h, n=10, axle=True):
    """A prayer wheel drum as its own object (so the game can spin it): red-gold cylinder
    with raised gold bands and a smooth middle band where the mantra goes."""
    mb = MeshBuilder(seed=hash(name) % 1000, vary=0.02)
    prof = [(r * 0.98, 0), (r * 1.06, 0.0), (r * 1.06, h * 0.1), (r, h * 0.12), (r, h * 0.88), (r * 1.06, h * 0.9),
            (r * 1.06, h), (r * 0.5, h * 1.06), (0.05, h * 1.14)]
    colors = ["gold", "gold", "gold", "copper", "gold", "gold", "gold", "gold"]
    mb.stack_profile(prof, n, "gold", mat=GOLD, colors=[K.col(c) for c in colors])
    if axle:
        mb.cyl(0.04, 0.04, -0.12, h + 0.25, 6, "woodDark")
    return mb.build(name)


def build_wheel_gallery(n=8, spacing=1.15):
    """Kora wall segment with a covered gallery of n prayer wheels. Wall runs along Y; the
    gallery and wheels sit on its +X side (facing the kora path)."""
    mb = MeshBuilder(seed=31)
    L = n * spacing + 1.2
    # Back wall: whitewashed, maroon band on top
    mb.box(-0.6, -L / 2, 0, 0.0, L / 2, 3.2, "whitewash", taper=(0.1, 0), rough=0.03, bevel=True)
    mb.box(-0.66, -L / 2, 3.2, 0.0, L / 2, 3.75, "band", top="stoneDark")
    # Stone sill
    mb.box(0.0, -L / 2, 0, 1.35, L / 2, 0.3, "stone", top="stoneDark")
    # Posts and roof beam
    posts = [(-L / 2 + 0.25) + i * (L - 0.5) / 4 for i in range(5)]
    for y in posts:
        mb.cyl(0.09, 0.08, 0.3, 2.65, 6, "column", cx=1.2, cy=y)
    mb.box(0.0, -L / 2, 2.65, 1.45, L / 2, 2.85, "woodDark")
    for i in range(int(L / 0.6)):  # rafter ends
        y = -L / 2 + 0.25 + i * 0.6
        mb.box(1.45, y - 0.06, 2.7, 1.6, y + 0.06, 2.82, ("red", "green", "blue")[i % 3])
    # Sloped roof
    mb._add([(0.0, -L / 2 - 0.2, 3.25), (0.0, L / 2 + 0.2, 3.25), (1.85, L / 2 + 0.2, 2.8), (1.85, -L / 2 - 0.2, 2.8),
             (0.0, -L / 2 - 0.2, 3.37), (0.0, L / 2 + 0.2, 3.37), (1.85, L / 2 + 0.2, 2.92), (1.85, -L / 2 - 0.2, 2.92)],
            [(4, 7, 6, 5), (0, 1, 2, 3), (3, 2, 6, 7), (0, 4, 5, 1), (0, 3, 7, 4), (1, 5, 6, 2)], K.col("maroon"))
    # Axle frames (top and bottom rails)
    mb.box(0.55, -L / 2 + 0.2, 0.3, 0.75, L / 2 - 0.2, 0.42, "woodDark")
    mb.box(0.55, -L / 2 + 0.2, 2.2, 0.75, L / 2 - 0.2, 2.32, "woodDark")
    shell = mb.build("gallery")
    wheels = []
    for i in range(n):
        y = -(n - 1) * spacing / 2 + i * spacing
        w = wheel_mesh(f"wheel_{i}", 0.4, 1.6)
        w.location = (0.65, y, 0.5)
        wheels.append(w)
    return [shell] + wheels, mb


def build_wheel_house():
    """Small square chapel with one big prayer wheel inside, open doorway on +X."""
    mb = MeshBuilder(seed=41)
    mb.box(-2.6, -2.6, 0, 2.6, 2.6, 0.4, "stone", top="stoneDark", rough=0.04)
    h = 3.6
    t = 0.45
    ins = h * math.tan(BATTER)
    # Four walls (front wall has a wide opening): built as separate battered slabs.
    mb.box(-2.3, -2.3, 0.4, -2.3 + t, 2.3, 0.4 + h, "whitewash", rough=0.03, bevel=True)  # back
    mb.box(-2.3, -2.3, 0.4, 2.3, -2.3 + t, 0.4 + h, "whitewash", rough=0.03, bevel=True)  # side
    mb.box(-2.3, 2.3 - t, 0.4, 2.3, 2.3, 0.4 + h, "whitewash", rough=0.03, bevel=True)  # side
    for s in (-1, 1):  # front pillars beside the opening
        mb.box(2.3 - t, s * 2.3 - (t if s > 0 else 0) - (0 if s > 0 else 0), 0.4, 2.3, s * 1.1, 0.4 + h, "whitewash", rough=0.03)
    mb.box(2.3 - t, -1.1, 0.4 + h - 0.9, 2.3, 1.1, 0.4 + h, "whitewash")  # over door
    mb.box(2.32, -1.25, 0.4 + h - 0.95, 2.42, 1.25, 0.4 + h - 0.8, "woodDark")
    for k, c in enumerate(("white", "red", "blue")):
        mb.box(2.36 + k * 0.01, -1.2, 0.4 + h - 1.05 - k * 0.09, 2.4 + k * 0.01, 1.2, 0.4 + h - 0.96 - k * 0.09, c)
    # Parapet band, roof, gold finial
    mb.box(-2.4, -2.4, 0.4 + h, 2.4, 2.4, 0.4 + h + 0.6, "band", top="stoneDark")
    mb.box(-2.55, -2.55, 0.4 + h + 0.6, 2.55, 2.55, 0.4 + h + 0.74, "woodDark", top="stoneDark")
    gold_finial(mb, 0, 0, 0.4 + h + 0.74, s=0.9)
    for sx in (-1, 1):
        for sy in (-1, 1):
            banner_at(mb, sx * 2.15, sy * 2.15, 0.4 + h + 0.74, h=0.45)
    # Floor inside and the wheel's top bearing beam
    mb.box(-1.6, -0.12, 0.4 + h - 0.5, 1.6, 0.12, 0.4 + h - 0.3, "woodDark")
    shell = mb.build("wheel_house")
    w = wheel_mesh("wheel_big", 1.0, 2.6, n=14)
    w.location = (0, 0, 0.55)
    return [shell, w], mb


def build_residence():
    """Two-story monks' residence, ~10 m wide x 7 m deep, long front (+X) with door and windows."""
    mb = MeshBuilder(seed=51)
    mb.box(-3.8, -5.3, 0, 3.8, 5.3, 0.35, "stone", top="stoneDark", rough=0.04)
    f1, t1x, t1y, z1 = story(mb, 0, 0, 3.5, 5.0, 0.35, 3.3, band=0.0001, lip=False)
    f2, t2x, t2y, z2 = story(mb, 0, 0, t1x, t1y, z1, 3.0, band=0.7, ornaments=0)
    door(mb, f1["+x"], 0.0, 1.5, 2.3)
    for u in (-3.0, 3.0):
        window(mb, f1["+x"], u, 1.0, 0.7, 0.9)
    windows_along(mb, f2["+x"], 4, 0.6, 0.8, 1.0, margin=0.9)
    windows_along(mb, f2["-x"], 3, 0.6, 0.8, 1.0, margin=1.2)
    for k in ("+y", "-y"):
        windows_along(mb, f2[k], 2, 0.6, 0.8, 1.0, margin=0.9)
    return [mb.build("residence")], mb


def build_hall(width=12.0, depth=9.0, height=5.2, name="hall"):
    """Single-story assembly hall (library / medicine hall): battered walls, maroon band,
    portico with two columns and a door on +X."""
    mb = MeshBuilder(seed=61)
    hx, hy = depth / 2, width / 2
    mb.box(-hx - 0.4, -hy - 0.4, 0, hx + 0.4, hy + 0.4, 0.45, "stone", top="stoneDark", rough=0.05)
    f, tx, ty, zt = story(mb, 0, 0, hx, hy, 0.45, height, band=0.9, ornaments=5)
    door(mb, f["+x"], 0.0, 2.0, 2.8)
    for u in (-3.6, 3.6):
        window(mb, f["+x"], u, 1.4, 0.8, 1.0)
    for k in ("+y", "-y"):
        windows_along(mb, f[k], 2, 1.4, 0.8, 1.0, margin=1.6)
    windows_along(mb, f["-x"], 2, 1.4, 0.8, 1.0, margin=2.0)
    # Small porch roof over the door on two columns
    for y in (-1.6, 1.6):
        column(mb, hx + 1.6, y, 0.45, 3.4, r=0.17)
    mb.box(hx - 0.1, -2.3, 3.85, hx + 2.1, 2.3, 4.35, "band", top="stoneDark")
    mb.box(hx - 0.1, -2.4, 4.35, hx + 2.2, 2.4, 4.45, "woodDark", top="stoneDark")
    mb.box(hx, -2.2, 0.0, hx + 2.3, 2.2, 0.45, "stone", top="stoneDark")
    gold_finial(mb, 0, 0, zt, s=1.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            banner_at(mb, sx * (tx - 0.3), sy * (ty - 0.3), zt, h=0.8)
    return [mb.build(name)], mb


def build_gate():
    """Main gate house in the outer wall: a passage through a two-level block, facing +X."""
    mb = MeshBuilder(seed=71)
    hx, hy = 3.4, 5.2
    # Two side towers with the passage between them, then an upper story spanning both.
    for s in (-1, 1):
        y0, y1 = (1.7, hy) if s > 0 else (-hy, -1.7)
        mb.box(-hx, y0, 0, hx, y1, 4.2, "whitewash", taper=(0.35, 0.0), rough=0.03, bevel=True)
    mb.box(-hx + 0.35, -hy, 4.2, hx - 0.35, hy, 6.6, "whitewash", taper=(0.25, 0.25), rough=0.03, bevel=True)
    mb.box(-hx + 0.3, -hy + 0.2, 6.6, hx - 0.3, hy - 0.2, 7.4, "band", top="stoneDark")
    mb.box(-hx + 0.15, -hy + 0.05, 7.4, hx - 0.15, hy - 0.05, 7.55, "woodDark", top="stoneDark")
    # Passage ceiling beam and painted lintel on both faces
    for sx in (-1, 1):
        x = sx * (hx - 0.18)
        mb.box(x - 0.2, -1.9, 3.9, x + 0.2, 1.9, 4.25, "woodDark")
        for i, c in enumerate(("red", "green", "blue", "red", "green", "blue", "red")):
            y = -1.6 + i * 3.2 / 6
            mb.box(x - 0.25, y - 0.08, 4.25, x + 0.25, y + 0.08, 4.4, c)
    # Windows on the upper story front and back
    f_front = Face((hx - 0.35, 0, 4.2), (1, 0, 0), hy, batter=math.atan(0.25 / 2.4))
    f_back = Face((-hx + 0.35, 0, 4.2), (-1, 0, 0), hy, batter=math.atan(0.25 / 2.4))
    for f in (f_front, f_back):
        for u in (-2.8, 0.0, 2.8):
            window(mb, f, u, 0.5, 0.8, 1.0, beams=3)
    # Gold ornaments on the band (front)
    for i in range(5):
        y = -hy + 1.2 + i * (2 * hy - 2.4) / 4
        mb.push(Matrix.Translation((hx - 0.28, y, 7.0)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
        mb.cyl(0.16, 0.16, 0, 0.07, 6, "gold", mat=GOLD, rot=math.pi / 6, bottom=False)
        mb.pop()
    for sx in (-1, 1):
        for sy in (-1, 1):
            banner_at(mb, sx * (hx - 0.6), sy * (hy - 0.4), 7.55, h=0.9)
    return [mb.build("gate")], mb


def build_wall_segment(length=10.0, height=3.4):
    """Plain outer wall segment along Y (kora side is +X): battered whitewash, maroon band."""
    mb = MeshBuilder(seed=81)
    mb.box(-0.5, -length / 2, 0, 0.5, length / 2, height, "whitewash", taper=(0.18, 0), rough=0.04)
    mb.box(-0.36, -length / 2, height, 0.36, length / 2, height + 0.5, "band", top="stoneDark")
    mb.box(-0.42, -length / 2, height + 0.5, 0.42, length / 2, height + 0.6, "woodDark", top="stoneDark")
    return [mb.build("wall_segment")], mb


PIECES = {
    "temple": (build_temple, 6000),
    "stupa": (build_stupa, 1000),
    "wheel_gallery": (build_wheel_gallery, 2000),
    "wheel_house": (build_wheel_house, 2000),
    "residence": (build_residence, 2000),
    "hall": (build_hall, 2000),
    "gate": (build_gate, 2000),
    "wall_segment": (build_wall_segment, 200),
}

VIEWS = {
    # name: (camera offset as multiples of the piece size, target height fraction, lens)
    "front": ((2.2, 0.0, 0.45), 0.4, 35),
    "three_quarter": ((1.6, 1.6, 0.9), 0.35, 35),
    "hero": ((1.25, -0.7, 0.08), 0.55, 24),
}


def piece_size(objs):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


def previews(name, objs, views=VIEWS, w=1280, h=720):
    scene = bpy.context.scene
    K.setup_dusk(scene)
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0))
    ground = bpy.context.object
    gm = bpy.data.materials.new("ground")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*K.col("#5aab59"), 1)
    gm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    ground.data.materials.append(gm)
    lo, hi = piece_size(objs)
    size = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
    c = (lo + hi) / 2
    out = []
    for v, ((ox, oy, oz), th, lens) in views.items():
        loc = Vector((c.x + ox * size, c.y + oy * size, max(0.6, oz * size)))
        target = Vector((c.x, c.y, lo.z + (hi.z - lo.z) * th))
        K.camera(scene, loc, target, lens)
        p = os.path.join(PREVIEWS, f"part4-{name}-{v}.png")
        K.render(scene, p, w, h)
        out.append(p)
    bpy.data.objects.remove(ground, do_unlink=True)
    for o in list(bpy.data.objects):
        if o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o, do_unlink=True)
    return out


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--no-previews", action="store_true")
    ap.add_argument("--no-bake", action="store_true")
    ap.add_argument("--views", default="front,three_quarter,hero")
    args = ap.parse_args(argv)
    names = [n for n in args.only.split(",") if n] or list(PIECES)
    report = []
    for name in names:
        K.reset_scene()
        fn, budget = PIECES[name]
        objs, _ = fn()
        bpy.context.view_layer.update()
        tris0 = sum(K.tri_count(o) for o in objs)
        main_obj = objs[0]
        if name not in ("wall_segment",):
            K.bevel(main_obj, width=0.03, angle=40)
        tris = sum(K.tri_count(o) for o in objs)
        if not args.no_bake:
            K.bake_ao(objs, distance=2.5 if name != "temple" else 3.5)
        size = K.export_glb(objs, os.path.join(OUT_GLB, f"{name}.glb"))
        views = {k: v for k, v in VIEWS.items() if k in args.views.split(",")}
        if not args.no_previews:
            previews(name, objs, views)
        report.append((name, tris, budget, size))
        print(f"PIECE {name}: {tris} tris ({tris0} before bevel) (budget {budget}), raw glb {size / 1024:.0f} KB")
    print("REPORT", report)


if __name__ == "__main__":
    main()
