"""
Headless Blender 5.2.x script to model and render 17 Discord-style 3D Shop assets
for LockIn (5 Avatar Decorations, 1 Mochi Chest, 2 Supplies, 9 Mochi Accessories),
export transparent 512x512 WebP assets into public/shop-3d/, and generate a 5x4
verification contact sheet.

Run via:
  blender --background --factory-startup --python-exit-code 1 -P scripts/render-shop-3d.py
"""

from __future__ import annotations

import math
import os
import sys
from pathlib import Path

try:
    import bpy
    import bmesh
    from mathutils import Vector
    IN_BLENDER = True
except ImportError:
    IN_BLENDER = False

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "public" / "shop-3d"
TMP_PNG_DIR = OUT_DIR / "_png_tmp"
CONTACT_SHEET_PATH = Path(
    r"C:\Users\ntung\.gemini\antigravity\brain\f7771036-dc91-4109-9ed0-8615c5290316\dot2-blender-contact-sheet.png"
)


# ---------------------------------------------------------------------------
# Blender 5.x Safe Scene & Material Utilities
# ---------------------------------------------------------------------------

def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_render_engine(samples: int = 24, res: int = 512) -> bpy.types.Scene:
    scene = bpy.context.scene
    avail = {e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "CYCLES" if "CYCLES" in avail else "BLENDER_EEVEE"

    if scene.render.engine == "CYCLES":
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.02
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 6
        scene.cycles.diffuse_bounces = 3
        scene.cycles.glossy_bounces = 3
        scene.cycles.transmission_bounces = 6
        scene.cycles.transparent_max_bounces = 6

    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    # AgX lookdev
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.15

    # Clean dark-neutral studio world (only lights contribute speculars, film is transparent)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.05, 0.08, 1.0)
        bg.inputs["Strength"].default_value = 0.45

    return scene


def setup_studio_lights(is_ortho_front: bool) -> None:
    for ob in list(bpy.data.objects):
        if ob.type == "LIGHT":
            bpy.data.objects.remove(ob, do_unlink=True)

    def add_area(name: str, loc: tuple[float, float, float], rot_deg: tuple[float, float, float],
                 energy: float, size: float, color=(1.0, 1.0, 1.0)):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        ob.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        bpy.context.collection.objects.link(ob)

    if is_ortho_front:
        # Crisp front-top studio key + cool rim + gentle lower fill
        add_area("Key", (-2.2, -4.0, 2.6), (56, 0, -28), energy=260, size=2.8, color=(1.0, 0.97, 0.93))
        add_area("Fill", (2.6, -3.4, -0.8), (98, 0, 36), energy=125, size=3.5, color=(0.86, 0.92, 1.0))
        add_area("Rim", (0.0, 2.2, 3.0), (132, 0, 180), energy=190, size=2.6, color=(0.95, 0.97, 1.0))
    else:
        add_area("Key", (-2.8, -3.2, 3.4), (50, 0, -40), energy=300, size=2.6, color=(1.0, 0.96, 0.91))
        add_area("Fill", (3.1, -2.5, 1.2), (76, 0, 52), energy=130, size=3.4, color=(0.84, 0.91, 1.0))
        add_area("Rim", (0.5, 3.0, 2.8), (125, 0, 170), energy=210, size=2.4, color=(1.0, 0.96, 0.9))


def setup_camera(is_ortho_front: bool, ortho_scale: float = 2.42) -> bpy.types.Object:
    cam_ob = bpy.data.objects.get("StudioCam")
    if cam_ob is None:
        cam_data = bpy.data.cameras.new("StudioCam")
        cam_ob = bpy.data.objects.new("StudioCam", cam_data)
        bpy.context.collection.objects.link(cam_ob)
    bpy.context.scene.camera = cam_ob
    cam = cam_ob.data

    if is_ortho_front:
        cam.type = "ORTHO"
        cam.ortho_scale = ortho_scale
        cam_ob.location = (0.0, -5.0, 0.0)
        cam_ob.rotation_euler = (math.radians(90), 0.0, 0.0)
    else:
        cam.type = "PERSP"
        cam.lens = 48.0
        cam_ob.location = (0.0, -3.55, 1.35)
        direction = Vector((0.0, 0.0, 0.12)) - cam_ob.location
        cam_ob.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam_ob


def make_mat(
    name: str,
    color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.35,
    coat: float = 0.0,
    emission: tuple[float, float, float, float] | None = None,
    emission_strength: float = 0.0,
    transmission: float = 0.0,
    ior: float = 1.45,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["IOR"].default_value = ior
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def clear_props() -> None:
    for ob in list(bpy.data.objects):
        if ob.type in {"MESH", "CURVE", "EMPTY"}:
            data = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            if data and data.users == 0:
                if isinstance(data, bpy.types.Mesh):
                    bpy.data.meshes.remove(data)
                elif isinstance(data, bpy.types.Curve):
                    bpy.data.curves.remove(data)
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)


def finalize_mesh(bm: bmesh.types.BMesh, name: str, mat: bpy.types.Material,
                  bevel_width: float = 0.0, bevel_segs: int = 2,
                  subsurf: int = 0) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    if hasattr(ob.data, "set_sharp_from_angle"):
        ob.data.set_sharp_from_angle(angle=math.radians(42))

    if bevel_width > 0:
        bev = ob.modifiers.new("Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = bevel_segs
        bev.limit_method = "ANGLE"

    if subsurf > 0:
        sub = ob.modifiers.new("Subsurf", type="SUBSURF")
        sub.levels = subsurf
        sub.render_levels = subsurf

    return ob


def add_torus(name: str, major_r: float, minor_r: float, mat: bpy.types.Material,
              major_seg: int = 64, minor_seg: int = 24,
              loc=(0, 0, 0), rot_deg=(90, 0, 0)) -> bpy.types.Object:
    bm = bmesh.new()
    for i in range(major_seg):
        theta = 2 * math.pi * i / major_seg
        cx, cy = major_r * math.cos(theta), major_r * math.sin(theta)
        for j in range(minor_seg):
            phi = 2 * math.pi * j / minor_seg
            r = major_r + minor_r * math.cos(phi)
            x = r * math.cos(theta)
            y = r * math.sin(theta)
            z = minor_r * math.sin(phi)
            bm.verts.new((x, y, z))
    bm.verts.ensure_lookup_table()
    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            v0 = bm.verts[i * minor_seg + j]
            v1 = bm.verts[ni * minor_seg + j]
            v2 = bm.verts[ni * minor_seg + nj]
            v3 = bm.verts[i * minor_seg + nj]
            bm.faces.new((v0, v1, v2, v3))
    ob = finalize_mesh(bm, name, mat)
    ob.location = loc
    ob.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    return ob


def add_arc_tube(name: str, radius: float, tube_r: float, start_deg: float, end_deg: float,
                 mat: bpy.types.Material, steps: int = 40) -> bpy.types.Object:
    curve = bpy.data.curves.new(name, type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = tube_r
    curve.bevel_resolution = 6
    curve.use_fill_caps = True
    spline = curve.splines.new("POLY")
    spline.points.add(steps)
    for k in range(steps + 1):
        t = k / steps
        ang = math.radians(start_deg + (end_deg - start_deg) * t)
        spline.points[k].co = (radius * math.cos(ang), 0.0, radius * math.sin(ang), 1.0)
    ob = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


# ---------------------------------------------------------------------------
# 1. Discord-Style Avatar Decorations (Front Ortho, clean r=0.78 cutout)
# ---------------------------------------------------------------------------

def build_frame_ears() -> None:
    m_ring = make_mat("ObsidianRing", (0.11, 0.10, 0.20, 1), metallic=0.55, roughness=0.26, coat=0.6)
    m_neon = make_mat("NeonCyanViolet", (0.45, 0.85, 1.0, 1), metallic=0.2, roughness=0.2,
                      emission=(0.38, 0.82, 1.0, 1), emission_strength=2.4)
    m_pink = make_mat("NeonPink", (1.0, 0.42, 0.78, 1), metallic=0.1, roughness=0.24,
                      emission=(1.0, 0.38, 0.76, 1), emission_strength=1.9)

    add_torus("RingBase", 0.835, 0.052, m_ring)
    add_torus("RingTrim", 0.865, 0.016, m_neon, loc=(0, -0.04, 0))

    for side in (-1, 1):
        # Outer ear shell
        bm = bmesh.new()
        pts = [
            Vector((side * 0.42, -0.02, 0.68)),
            Vector((side * 0.86, 0.0, 1.06)),
            Vector((side * 0.74, 0.0, 0.42)),
        ]
        front = [bm.verts.new(p + Vector((0, -0.055, 0))) for p in pts]
        back = [bm.verts.new(p + Vector((0, 0.055, 0))) for p in pts]
        bm.faces.new(front if side > 0 else list(reversed(front)))
        bm.faces.new(list(reversed(back)) if side > 0 else back)
        for k in range(3):
            nk = (k + 1) % 3
            bm.faces.new((front[k], front[nk], back[nk], back[k]))
        finalize_mesh(bm, f"EarOuter_{side}", m_ring, bevel_width=0.022, bevel_segs=3)

        # Inner glowing ear insert
        bm_in = bmesh.new()
        pts_in = [
            Vector((side * 0.49, -0.06, 0.67)),
            Vector((side * 0.78, -0.05, 0.96)),
            Vector((side * 0.71, -0.05, 0.49)),
        ]
        f2 = [bm_in.verts.new(p + Vector((0, -0.018, 0))) for p in pts_in]
        b2 = [bm_in.verts.new(p + Vector((0, 0.025, 0))) for p in pts_in]
        bm_in.faces.new(f2 if side > 0 else list(reversed(f2)))
        bm_in.faces.new(list(reversed(b2)) if side > 0 else b2)
        for k in range(3):
            nk = (k + 1) % 3
            bm_in.faces.new((f2[k], f2[nk], b2[nk], b2[k]))
        finalize_mesh(bm_in, f"EarInner_{side}", m_pink if side > 0 else m_neon, bevel_width=0.014, bevel_segs=2)


def build_frame_solar() -> None:
    m_gold = make_mat("SolarGold", (0.98, 0.76, 0.28, 1), metallic=0.95, roughness=0.22, coat=0.35)
    m_sun = make_mat("SolarCore", (1.0, 0.88, 0.52, 1), metallic=0.3, roughness=0.15,
                     emission=(1.0, 0.78, 0.30, 1), emission_strength=2.6)
    m_warm = make_mat("SolarAmber", (1.0, 0.52, 0.16, 1), metallic=0.8, roughness=0.25,
                      emission=(1.0, 0.48, 0.14, 1), emission_strength=1.2)

    add_torus("SolarMain", 0.84, 0.056, m_gold)
    add_torus("SolarInnerRim", 0.79, 0.014, m_sun, loc=(0, -0.04, 0))

    # Sculpted top solar 4-point star crest
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=4, radius1=0.17, radius2=0.01, depth=0.12)
    for v in bm.verts:
        v.co.y *= 0.45
    crest = finalize_mesh(bm, "SolarCrest", m_sun, bevel_width=0.01)
    crest.location = (0, -0.06, 0.87)
    crest.rotation_euler = (math.radians(90), 0, 0)

    # Subtle 12 sculpted sun rays around outer rim
    for i in range(12):
        ang = math.radians(i * 30)
        bm_r = bmesh.new()
        bmesh.ops.create_cone(bm_r, cap_ends=True, cap_tris=False, segments=8,
                              radius1=0.045 if i % 2 == 0 else 0.03, radius2=0.004,
                              depth=0.18 if i % 2 == 0 else 0.12)
        ray = finalize_mesh(bm_r, f"Ray_{i}", m_warm if i % 2 else m_gold)
        r_pos = 0.93
        ray.location = (r_pos * math.cos(ang), 0.02, r_pos * math.sin(ang))
        ray.rotation_euler = (0.0, -(ang - math.pi / 2), 0.0)


def build_frame_cyber() -> None:
    m_ti = make_mat("Titanium", (0.64, 0.72, 0.82, 1), metallic=0.92, roughness=0.24)
    m_dark = make_mat("CyberDark", (0.09, 0.13, 0.20, 1), metallic=0.6, roughness=0.35)
    m_cyan = make_mat("CyberCyan", (0.28, 0.92, 1.0, 1), metallic=0.1, roughness=0.18,
                      emission=(0.24, 0.90, 1.0, 1), emission_strength=3.0)

    add_torus("CyberBase", 0.84, 0.050, m_ti)
    add_torus("CyberGroove", 0.84, 0.028, m_dark, loc=(0, -0.032, 0))

    # 2 tilted glowing orbital arcs
    arc1 = add_arc_tube("Orbital1", 0.98, 0.018, -35, 165, m_cyan)
    arc1.rotation_euler = (math.radians(18), math.radians(-24), 0)
    arc2 = add_arc_tube("Orbital2", 0.98, 0.015, 145, 335, m_cyan)
    arc2.rotation_euler = (math.radians(-18), math.radians(24), 0)

    # 4 corner hex nodes
    for deg in (45, 135, 225, 315):
        ang = math.radians(deg)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.068, radius2=0.068, depth=0.06)
        node = finalize_mesh(bm, f"Hex_{deg}", m_dark, bevel_width=0.008)
        node.location = (0.85 * math.cos(ang), -0.05, 0.85 * math.sin(ang))
        node.rotation_euler = (math.radians(90), 0, 0)

        bm_dot = bmesh.new()
        bmesh.ops.create_uvsphere(bm_dot, u_segments=12, v_segments=8, radius=0.028)
        dot = finalize_mesh(bm_dot, f"HexCore_{deg}", m_cyan)
        dot.location = (0.85 * math.cos(ang), -0.085, 0.85 * math.sin(ang))


def build_frame_grad() -> None:
    m_gold = make_mat("GradGold", (0.96, 0.74, 0.25, 1), metallic=0.92, roughness=0.25)
    m_cap = make_mat("GradSatin", (0.14, 0.15, 0.22, 1), metallic=0.1, roughness=0.45, coat=0.25)

    add_torus("GradRing", 0.835, 0.042, m_gold)

    # Laurel leaves along bottom arc
    for side in (-1, 1):
        for k in range(5):
            ang = math.radians(-90 + side * (22 + k * 14))
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.055)
            for v in bm.verts:
                v.co.x *= 0.55
                v.co.y *= 0.35
                v.co.z *= 1.45
            leaf = finalize_mesh(bm, f"Laurel_{side}_{k}", m_gold)
            leaf.location = (0.84 * math.cos(ang), -0.055, 0.84 * math.sin(ang))
            leaf.rotation_euler = (0, -(ang + side * 0.45), 0)

    # Mortarboard cap at top
    bm_base = bmesh.new()
    bmesh.ops.create_cone(bm_base, cap_ends=True, cap_tris=False, segments=24, radius1=0.24, radius2=0.22, depth=0.15)
    cap_base = finalize_mesh(bm_base, "CapBase", m_cap, bevel_width=0.01)
    cap_base.location = (0, -0.02, 0.85)

    bm_board = bmesh.new()
    bmesh.ops.create_cube(bm_board, size=1.0)
    for v in bm_board.verts:
        v.co.x *= 0.54
        v.co.y *= 0.54
        v.co.z *= 0.045
    board = finalize_mesh(bm_board, "CapBoard", m_cap, bevel_width=0.012, bevel_segs=3)
    board.location = (0, -0.04, 0.94)
    board.rotation_euler = (math.radians(14), math.radians(-8), math.radians(42))

    # Gold button & tassel
    bm_btn = bmesh.new()
    bmesh.ops.create_uvsphere(bm_btn, u_segments=14, v_segments=10, radius=0.036)
    btn = finalize_mesh(bm_btn, "CapBtn", m_gold)
    btn.location = (0, -0.04, 0.965)

    tassel = add_arc_tube("TasselCord", 0.28, 0.012, 0, 55, m_gold, steps=16)
    tassel.location = (0.14, -0.08, 0.72)
    bm_drop = bmesh.new()
    bmesh.ops.create_cone(bm_drop, cap_ends=True, cap_tris=False, segments=12, radius1=0.036, radius2=0.018, depth=0.13)
    drop = finalize_mesh(bm_drop, "TasselDrop", m_gold)
    drop.location = (0.40, -0.10, 0.74)


def build_frame_sakura() -> None:
    m_rose = make_mat("RoseGold", (0.94, 0.66, 0.70, 1), metallic=0.88, roughness=0.24)
    m_petal = make_mat("SakuraPetal", (1.0, 0.76, 0.85, 1), metallic=0.0, roughness=0.35, coat=0.4)
    m_gold = make_mat("SakuraPollen", (1.0, 0.82, 0.34, 1), metallic=0.4, roughness=0.3,
                      emission=(1.0, 0.8, 0.3, 1), emission_strength=0.6)
    m_leaf = make_mat("MintLeaf", (0.42, 0.82, 0.60, 1), metallic=0.0, roughness=0.42)

    add_torus("SakuraRing", 0.835, 0.036, m_rose)

    blossoms = [(-125, 1.08), (-62, 0.85), (14, 1.02), (76, 0.86), (142, 1.06), (205, 0.88)]
    for idx, (deg, sc) in enumerate(blossoms):
        ang = math.radians(deg)
        cx, cz = 0.85 * math.cos(ang), 0.85 * math.sin(ang)
        if idx % 2 == 0:
            bm_l = bmesh.new()
            bmesh.ops.create_uvsphere(bm_l, u_segments=10, v_segments=8, radius=0.075 * sc)
            for v in bm_l.verts:
                v.co.x *= 1.5
                v.co.y *= 0.25
                v.co.z *= 0.65
            lf = finalize_mesh(bm_l, f"Leaf_{idx}", m_leaf)
            lf.location = (cx + 0.09 * math.cos(ang + 0.5), -0.02, cz + 0.09 * math.sin(ang + 0.5))
            lf.rotation_euler = (0, -(ang + 0.4), 0)

        for p in range(5):
            pa = math.radians(p * 72 + idx * 17)
            bm_p = bmesh.new()
            bmesh.ops.create_uvsphere(bm_p, u_segments=12, v_segments=8, radius=0.068 * sc)
            for v in bm_p.verts:
                v.co.z *= 1.38
                v.co.y *= 0.32
            pt = finalize_mesh(bm_p, f"Petal_{idx}_{p}", m_petal)
            pt.location = (cx + 0.075 * sc * math.cos(pa), -0.06, cz + 0.075 * sc * math.sin(pa))
            pt.rotation_euler = (math.radians(-12), -(pa - math.pi / 2), 0)

        bm_c = bmesh.new()
        bmesh.ops.create_uvsphere(bm_c, u_segments=10, v_segments=8, radius=0.036 * sc)
        ct = finalize_mesh(bm_c, f"Center_{idx}", m_gold)
        ct.location = (cx, -0.085, cz)


# ---------------------------------------------------------------------------
# 2. Shop Hero Props (3/4 studio)
# ---------------------------------------------------------------------------

def build_mochi_chest() -> None:
    m_obs = make_mat("ChestObsidian", (0.07, 0.08, 0.12, 1), metallic=0.25, roughness=0.34, coat=0.45)
    m_gold = make_mat("ChestGold", (0.98, 0.76, 0.28, 1), metallic=0.95, roughness=0.20, coat=0.3)
    m_glow = make_mat("ChestGlow", (1.0, 0.84, 0.42, 1), metallic=0.0, roughness=0.2,
                      emission=(1.0, 0.78, 0.28, 1), emission_strength=9.5)

    yaw = math.radians(-22)
    pivot = bpy.data.objects.new("ChestPivot", None)
    bpy.context.collection.objects.link(pivot)
    pivot.rotation_euler = (0, 0, yaw)

    # Lower box
    bm_b = bmesh.new()
    bmesh.ops.create_cube(bm_b, size=1.0)
    for v in bm_b.verts:
        v.co.x *= 1.36
        v.co.y *= 0.92
        v.co.z *= 0.62
    base = finalize_mesh(bm_b, "ChestBase", m_obs, bevel_width=0.055, bevel_segs=3)
    base.parent = pivot
    base.location = (0, 0, -0.22)

    # Gold rim + vertical straps on base
    for sx in (-0.48, 0.48):
        bm_band = bmesh.new()
        bmesh.ops.create_cube(bm_band, size=1.0)
        for v in bm_band.verts:
            v.co.x *= 0.12
            v.co.y *= 0.96
            v.co.z *= 0.64
        band = finalize_mesh(bm_band, f"Band_{sx}", m_gold, bevel_width=0.015)
        band.parent = pivot
        band.location = (sx, 0, -0.22)

    bm_rim = bmesh.new()
    bmesh.ops.create_cube(bm_rim, size=1.0)
    for v in bm_rim.verts:
        v.co.x *= 1.40
        v.co.y *= 0.96
        v.co.z *= 0.08
    rim = finalize_mesh(bm_rim, "ChestRim", m_gold, bevel_width=0.018)
    rim.parent = pivot
    rim.location = (0, 0, 0.08)

    # Warm golden interior glow
    bm_g = bmesh.new()
    bmesh.ops.create_cube(bm_g, size=1.0)
    for v in bm_g.verts:
        v.co.x *= 1.22
        v.co.y *= 0.78
        v.co.z *= 0.12
    glow = finalize_mesh(bm_g, "ChestInnerGlow", m_glow)
    glow.parent = pivot
    glow.location = (0, 0, 0.12)

    # Hinged curved barrel lid (half-cylinder along X, hinged open at +Y back edge)
    hinge = bpy.data.objects.new("LidHinge", None)
    bpy.context.collection.objects.link(hinge)
    hinge.parent = pivot
    hinge.location = (0, 0.46, 0.11)
    hinge.rotation_euler = (math.radians(-22), 0, 0)

    bm_lid = bmesh.new()
    bmesh.ops.create_cone(bm_lid, cap_ends=True, cap_tris=False, segments=28, radius1=0.46, radius2=0.46, depth=1.36)
    for v in bm_lid.verts:
        # Rotate cylinder axis from Z to X, keep upper arch (z >= 0)
        ox, oy, oz = v.co.x, v.co.y, v.co.z
        nx, ny, nz = oz, oy, ox
        if nz < 0:
            nz = 0.0
        v.co = Vector((nx, ny, nz))
    lid = finalize_mesh(bm_lid, "ChestLid", m_obs, bevel_width=0.025)
    lid.parent = hinge
    lid.location = (0, -0.46, 0.02)

    for sx in (-0.48, 0.48):
        bm_lb = bmesh.new()
        bmesh.ops.create_cone(bm_lb, cap_ends=True, cap_tris=False, segments=28, radius1=0.48, radius2=0.48, depth=0.12)
        for v in bm_lb.verts:
            ox, oy, oz = v.co.x, v.co.y, v.co.z
            nx, ny, nz = oz, oy, ox
            if nz < 0:
                nz = 0.0
            v.co = Vector((nx, ny, nz))
        lband = finalize_mesh(bm_lb, f"LidBand_{sx}", m_gold, bevel_width=0.012)
        lband.parent = hinge
        lband.location = (sx, -0.46, 0.02)

    # Gold front lock clasp
    bm_cl = bmesh.new()
    bmesh.ops.create_cube(bm_cl, size=1.0)
    for v in bm_cl.verts:
        v.co.x *= 0.22
        v.co.y *= 0.09
        v.co.z *= 0.24
    clasp = finalize_mesh(bm_cl, "ChestClasp", m_gold, bevel_width=0.02)
    clasp.parent = pivot
    clasp.location = (0, -0.48, 0.04)


def build_supply_freeze() -> None:
    m_ice = make_mat("IceCrystal", (0.28, 0.80, 1.0, 1), metallic=0.12, roughness=0.10,
                     coat=0.95, transmission=0.55, ior=1.35,
                     emission=(0.14, 0.62, 0.98, 1), emission_strength=0.95)
    m_rim = make_mat("IceRim", (0.72, 0.95, 1.0, 1), metallic=0.2, roughness=0.12,
                     emission=(0.42, 0.88, 1.0, 1), emission_strength=2.1)

    bm = bmesh.new()
    outline = [
        (0.0, 0.78), (0.58, 0.58), (0.54, 0.02), (0.34, -0.48), (0.0, -0.82),
        (-0.34, -0.48), (-0.54, 0.02), (-0.58, 0.58),
    ]
    front = [bm.verts.new((x, -0.09, z)) for x, z in outline]
    back = [bm.verts.new((x * 0.90, 0.14, z * 0.92)) for x, z in outline]
    cf = bm.verts.new((0.0, -0.28, 0.04))
    cb = bm.verts.new((0.0, 0.18, 0.04))
    n = len(outline)
    for k in range(n):
        nk = (k + 1) % n
        bm.faces.new((front[k], front[nk], cf))
        bm.faces.new((back[nk], back[k], cb))
        bm.faces.new((front[nk], front[k], back[k], back[nk]))
    # Keep faceted crystal look (flat shading + sharp bevel)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new("FreezeShield")
    bm.to_mesh(mesh)
    bm.free()
    shield = bpy.data.objects.new("FreezeShield", mesh)
    bpy.context.collection.objects.link(shield)
    shield.data.materials.append(m_ice)
    bev = shield.modifiers.new("Bevel", type="BEVEL")
    bev.width = 0.022
    bev.segments = 1
    shield.rotation_euler = (math.radians(-6), math.radians(-12), math.radians(10))

    # Crisp glowing inner snowflake emblem
    for deg in (0, 60, 120):
        bm_s = bmesh.new()
        bmesh.ops.create_cube(bm_s, size=1.0)
        for v in bm_s.verts:
            v.co.x *= 0.055
            v.co.y *= 0.05
            v.co.z *= 0.46
        bar = finalize_mesh(bm_s, f"Snow_{deg}", m_rim, bevel_width=0.01)
        bar.parent = shield
        bar.location = (0, -0.22, 0.04)
        bar.rotation_euler = (0, math.radians(deg), 0)


def build_supply_boost() -> None:
    m_gold = make_mat("TicketGold", (0.98, 0.76, 0.28, 1), metallic=0.94, roughness=0.24, coat=0.35)
    m_dark = make_mat("TicketInk", (0.16, 0.12, 0.06, 1), metallic=0.4, roughness=0.4)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= 1.48
        v.co.y *= 0.10
        v.co.z *= 0.88
    ticket = finalize_mesh(bm, "BoostTicket", m_gold, bevel_width=0.035, bevel_segs=3)
    ticket.rotation_euler = (math.radians(-10), math.radians(14), math.radians(18))

    # Embossed "×2" front bars
    parts = [
        ((-0.24, -0.06, 0.0), (0.06, 0.04, 0.34), (0, 45, 0)),
        ((-0.24, -0.06, 0.0), (0.06, 0.04, 0.34), (0, -45, 0)),
        ((0.20, -0.06, 0.14), (0.28, 0.04, 0.065), (0, 0, 0)),
        ((0.31, -0.06, 0.07), (0.065, 0.04, 0.18), (0, 0, 0)),
        ((0.20, -0.06, 0.0), (0.28, 0.04, 0.065), (0, 0, 0)),
        ((0.09, -0.06, -0.07), (0.065, 0.04, 0.18), (0, 0, 0)),
        ((0.20, -0.06, -0.14), (0.28, 0.04, 0.065), (0, 0, 0)),
    ]
    for idx, (loc, scale, rot) in enumerate(parts):
        bm_p = bmesh.new()
        bmesh.ops.create_cube(bm_p, size=1.0)
        for v in bm_p.verts:
            v.co.x *= scale[0]
            v.co.y *= scale[1]
            v.co.z *= scale[2]
        ob = finalize_mesh(bm_p, f"BoostGlyph_{idx}", m_dark, bevel_width=0.008)
        ob.parent = ticket
        ob.location = loc
        ob.rotation_euler = tuple(math.radians(a) for a in rot)


# ---------------------------------------------------------------------------
# 3. Mochi 3D Shop Accessories (3/4 studio)
# ---------------------------------------------------------------------------

def build_pet_crown() -> None:
    m_gold = make_mat("CrownGold", (0.98, 0.77, 0.28, 1), metallic=0.95, roughness=0.20, coat=0.35)
    m_ruby = make_mat("CrownRuby", (0.96, 0.16, 0.32, 1), metallic=0.1, roughness=0.08, transmission=0.45, ior=1.76,
                      emission=(0.9, 0.12, 0.28, 1), emission_strength=0.9)
    m_pearl = make_mat("CrownPearl", (1.0, 0.96, 0.90, 1), metallic=0.1, roughness=0.18, coat=0.6)

    # Ring base
    add_torus("CrownBase", 0.56, 0.085, m_gold, loc=(0, 0, -0.22), rot_deg=(0, 0, 0))
    # 5 crown points
    for i in range(5):
        ang = math.radians(i * 72 - 90)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=0.17, radius2=0.04, depth=0.46)
        pt = finalize_mesh(bm, f"Point_{i}", m_gold, bevel_width=0.015)
        pt.location = (0.54 * math.cos(ang), 0.54 * math.sin(ang), 0.02)
        pt.rotation_euler = (math.sin(ang) * -0.18, math.cos(ang) * 0.18, 0)

        bm_p = bmesh.new()
        bmesh.ops.create_uvsphere(bm_p, u_segments=14, v_segments=10, radius=0.068)
        pearl = finalize_mesh(bm_p, f"Pearl_{i}", m_pearl)
        pearl.location = (0.60 * math.cos(ang), 0.60 * math.sin(ang), 0.26)

    # Front ruby gem
    bm_g = bmesh.new()
    bmesh.ops.create_icosphere(bm_g, subdivisions=1, radius=0.11)
    gem = finalize_mesh(bm_g, "RubyCenter", m_ruby)
    gem.location = (0.0, -0.64, -0.18)


def build_pet_phones() -> None:
    m_band = make_mat("PhoneGraphite", (0.18, 0.20, 0.26, 1), metallic=0.25, roughness=0.35, coat=0.4)
    m_coral = make_mat("PhoneCoral", (0.96, 0.44, 0.34, 1), metallic=0.1, roughness=0.32, coat=0.5)
    m_steel = make_mat("PhoneSteel", (0.78, 0.82, 0.88, 1), metallic=0.92, roughness=0.22)

    band = add_arc_tube("Headband", 0.66, 0.075, -10, 190, m_band, steps=36)
    band.location = (0, 0, 0.02)
    band.rotation_euler = (0, 0, math.radians(-16))

    for side in (-1, 1):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=24, radius1=0.24, radius2=0.22, depth=0.16)
        cup = finalize_mesh(bm, f"Cup_{side}", m_coral, bevel_width=0.03)
        cup.parent = band
        cup.location = (side * 0.66, 0, -0.08)
        cup.rotation_euler = (0, math.radians(side * 90), 0)

        bm_ring = bmesh.new()
        bmesh.ops.create_cone(bm_ring, cap_ends=True, cap_tris=False, segments=24, radius1=0.26, radius2=0.26, depth=0.06)
        trim = finalize_mesh(bm_ring, f"CupTrim_{side}", m_steel, bevel_width=0.015)
        trim.parent = band
        trim.location = (side * 0.72, 0, -0.08)
        trim.rotation_euler = (0, math.radians(side * 90), 0)


def build_pet_shades() -> None:
    m_frame = make_mat("ShadesObsidian", (0.08, 0.09, 0.12, 1), metallic=0.35, roughness=0.20, coat=0.7)
    m_lens = make_mat("ShadesLens", (0.04, 0.16, 0.28, 1), metallic=0.85, roughness=0.08, coat=0.9)

    for side in (-1, 1):
        bm_l = bmesh.new()
        bmesh.ops.create_cube(bm_l, size=1.0)
        for v in bm_l.verts:
            v.co.x *= 0.56
            v.co.y *= 0.07
            v.co.z *= 0.42
        frame = finalize_mesh(bm_l, f"ShadeFrame_{side}", m_frame, bevel_width=0.04, bevel_segs=3)
        frame.location = (side * 0.34, -0.25, 0.0)
        frame.rotation_euler = (0, 0, math.radians(-12))

        bm_g = bmesh.new()
        bmesh.ops.create_cube(bm_g, size=1.0)
        for v in bm_g.verts:
            v.co.x *= 0.48
            v.co.y *= 0.04
            v.co.z *= 0.34
        lens = finalize_mesh(bm_g, f"ShadeLens_{side}", m_lens, bevel_width=0.025)
        lens.location = (side * 0.34, -0.27, 0.0)
        lens.rotation_euler = (0, 0, math.radians(-12))

        bm_arm = bmesh.new()
        bmesh.ops.create_cube(bm_arm, size=1.0)
        for v in bm_arm.verts:
            v.co.x *= 0.06
            v.co.y *= 0.85
            v.co.z *= 0.06
        arm = finalize_mesh(bm_arm, f"ShadeArm_{side}", m_frame, bevel_width=0.015)
        arm.location = (side * 0.58, 0.15, 0.06)
        arm.rotation_euler = (0, 0, math.radians(-12))

    bm_br = bmesh.new()
    bmesh.ops.create_cube(bm_br, size=1.0)
    for v in bm_br.verts:
        v.co.x *= 0.24
        v.co.y *= 0.06
        v.co.z *= 0.07
    bridge = finalize_mesh(bm_br, "ShadeBridge", m_frame, bevel_width=0.015)
    bridge.location = (0, -0.25, 0.12)
    bridge.rotation_euler = (0, 0, math.radians(-12))


def build_pet_glasses() -> None:
    m_gold = make_mat("WireGold", (0.96, 0.76, 0.32, 1), metallic=0.95, roughness=0.20)
    m_glass = make_mat("ClearLens", (0.85, 0.94, 1.0, 1), metallic=0.0, roughness=0.06, transmission=0.88, ior=1.5)

    for side in (-1, 1):
        rim = add_torus(f"GlassRim_{side}", 0.28, 0.024, m_gold, loc=(side * 0.36, -0.20, 0.0), rot_deg=(90, 0, 12))
        bm_d = bmesh.new()
        bmesh.ops.create_cone(bm_d, cap_ends=True, cap_tris=False, segments=24, radius1=0.265, radius2=0.265, depth=0.02)
        lens = finalize_mesh(bm_d, f"GlassLens_{side}", m_glass)
        lens.parent = rim
        lens.location = (0, 0, 0)

    bridge = add_arc_tube("GlassBridge", 0.11, 0.018, 20, 160, m_gold, steps=16)
    bridge.location = (0, -0.20, 0.02)


def build_pet_flower() -> None:
    m_petal = make_mat("FlowerPetal", (1.0, 0.74, 0.84, 1), metallic=0.0, roughness=0.36, coat=0.35)
    m_gold = make_mat("FlowerCore", (1.0, 0.80, 0.26, 1), metallic=0.3, roughness=0.3)
    m_leaf = make_mat("FlowerLeaf", (0.36, 0.80, 0.54, 1), metallic=0.0, roughness=0.42)

    for p in range(5):
        ang = math.radians(p * 72)
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.26)
        for v in bm.verts:
            v.co.z *= 1.45
            v.co.y *= 0.34
        pt = finalize_mesh(bm, f"FlPetal_{p}", m_petal)
        pt.location = (0.30 * math.cos(ang), -0.08, 0.30 * math.sin(ang))
        pt.rotation_euler = (math.radians(-18), -(ang - math.pi / 2), 0)

    bm_c = bmesh.new()
    bmesh.ops.create_uvsphere(bm_c, u_segments=16, v_segments=12, radius=0.14)
    core = finalize_mesh(bm_c, "FlCenter", m_gold)
    core.location = (0, -0.14, 0)

    bm_l = bmesh.new()
    bmesh.ops.create_uvsphere(bm_l, u_segments=12, v_segments=8, radius=0.20)
    for v in bm_l.verts:
        v.co.x *= 1.5
        v.co.y *= 0.25
        v.co.z *= 0.65
    lf = finalize_mesh(bm_l, "FlLeaf", m_leaf)
    lf.location = (-0.42, 0.05, -0.28)
    lf.rotation_euler = (0, math.radians(-30), 0)


def build_pet_partyhat() -> None:
    m_coral = make_mat("PartyCoral", (0.98, 0.42, 0.56, 1), metallic=0.05, roughness=0.30, coat=0.45)
    m_gold = make_mat("PartyGold", (1.0, 0.80, 0.30, 1), metallic=0.85, roughness=0.25)
    m_pom = make_mat("PartyPom", (0.48, 0.86, 1.0, 1), metallic=0.0, roughness=0.45)

    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=28, radius1=0.48, radius2=0.06, depth=1.02)
    cone = finalize_mesh(bm, "PartyCone", m_coral, bevel_width=0.015)
    cone.rotation_euler = (math.radians(-10), math.radians(-14), 0)

    rim = add_torus("PartyRim", 0.48, 0.055, m_gold, loc=(0, 0, -0.49), rot_deg=(0, 0, 0))
    rim.parent = cone

    bm_p = bmesh.new()
    bmesh.ops.create_uvsphere(bm_p, u_segments=18, v_segments=14, radius=0.15)
    pom = finalize_mesh(bm_p, "PartyPom", m_pom)
    pom.parent = cone
    pom.location = (0, 0, 0.56)


def build_pet_scarf() -> None:
    m_knit = make_mat("ScarfRose", (0.90, 0.22, 0.34, 1), metallic=0.0, roughness=0.70)
    m_stripe = make_mat("ScarfCream", (1.0, 0.90, 0.88, 1), metallic=0.0, roughness=0.68)

    add_torus("ScarfLoop", 0.50, 0.18, m_knit, loc=(0, 0, 0.12), rot_deg=(18, -12, 0))
    add_torus("ScarfAccent", 0.50, 0.055, m_stripe, loc=(0.0, -0.15, 0.08), rot_deg=(18, -12, 0))

    bm_t = bmesh.new()
    bmesh.ops.create_cube(bm_t, size=1.0)
    for v in bm_t.verts:
        v.co.x *= 0.26
        v.co.y *= 0.11
        v.co.z *= 0.64
    tail = finalize_mesh(bm_t, "ScarfTail", m_knit, bevel_width=0.04, bevel_segs=3)
    tail.location = (0.26, -0.40, -0.26)
    tail.rotation_euler = (math.radians(-14), math.radians(16), math.radians(-12))


def build_pet_hoodie() -> None:
    m_indigo = make_mat("HoodieIndigo", (0.44, 0.50, 0.95, 1), metallic=0.0, roughness=0.62)
    m_pocket = make_mat("HoodiePocket", (0.34, 0.39, 0.82, 1), metallic=0.0, roughness=0.64)
    m_cord = make_mat("HoodieCord", (0.96, 0.97, 1.0, 1), metallic=0.0, roughness=0.40)

    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=28, radius1=0.58, radius2=0.40, depth=0.76)
    body = finalize_mesh(bm, "HoodieBody", m_indigo, bevel_width=0.04)
    body.location = (0, 0, -0.14)
    body.rotation_euler = (0, 0, math.radians(-16))

    # Front kangaroo pocket
    bm_pk = bmesh.new()
    bmesh.ops.create_cube(bm_pk, size=1.0)
    for v in bm_pk.verts:
        v.co.x *= 0.62
        v.co.y *= 0.16
        v.co.z *= 0.28
    pocket = finalize_mesh(bm_pk, "HoodiePocket", m_pocket, bevel_width=0.035)
    pocket.parent = body
    pocket.location = (0, -0.46, -0.18)

    # Sleeves
    for side in (-1, 1):
        bm_sl = bmesh.new()
        bmesh.ops.create_cone(bm_sl, cap_ends=True, cap_tris=False, segments=16, radius1=0.16, radius2=0.13, depth=0.52)
        sl = finalize_mesh(bm_sl, f"Sleeve_{side}", m_indigo, bevel_width=0.02)
        sl.parent = body
        sl.location = (side * 0.52, -0.02, -0.05)
        sl.rotation_euler = (0, math.radians(side * 38), 0)

    add_torus("HoodieCollar", 0.38, 0.12, m_indigo, loc=(0, 0.04, 0.26), rot_deg=(16, 0, 0))
    for side in (-1, 1):
        bm_s = bmesh.new()
        bmesh.ops.create_cone(bm_s, cap_ends=True, cap_tris=False, segments=10, radius1=0.026, radius2=0.026, depth=0.34)
        cord = finalize_mesh(bm_s, f"Cord_{side}", m_cord)
        cord.location = (side * 0.14, -0.44, 0.08)


def build_pet_cape() -> None:
    m_velvet = make_mat("CapeViolet", (0.42, 0.18, 0.78, 1), metallic=0.05, roughness=0.56, coat=0.18)
    m_gold = make_mat("CapeGold", (0.98, 0.78, 0.30, 1), metallic=0.94, roughness=0.22)

    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32, radius1=0.72, radius2=0.34, depth=0.96)
    for v in bm.verts:
        if v.co.y < -0.12:
            v.co.y = -0.12
    cape = finalize_mesh(bm, "CapeBody", m_velvet, bevel_width=0.03)
    cape.location = (0, 0.05, -0.06)
    cape.rotation_euler = (math.radians(8), 0, math.radians(-18))

    add_torus("CapeCollar", 0.36, 0.06, m_gold, loc=(0, -0.02, 0.40), rot_deg=(12, 0, 0))
    bm_star = bmesh.new()
    bmesh.ops.create_cone(bm_star, cap_ends=True, cap_tris=False, segments=5, radius1=0.12, radius2=0.02, depth=0.08)
    star = finalize_mesh(bm_star, "CapeStar", m_gold)
    star.location = (0.10, -0.36, 0.36)
    star.rotation_euler = (math.radians(90), 0, 0)


# ---------------------------------------------------------------------------
# Main Render Pipeline
# ---------------------------------------------------------------------------

ASSETS = [
    # (filename_stem, is_ortho_front, builder_fn)
    ("frame-ears", True, build_frame_ears),
    ("frame-solar", True, build_frame_solar),
    ("frame-cyber", True, build_frame_cyber),
    ("frame-grad", True, build_frame_grad),
    ("frame-sakura", True, build_frame_sakura),
    ("mochi-chest", False, build_mochi_chest),
    ("supply-freeze", False, build_supply_freeze),
    ("supply-boost", False, build_supply_boost),
    ("pet-crown", False, build_pet_crown),
    ("pet-phones", False, build_pet_phones),
    ("pet-shades", False, build_pet_shades),
    ("pet-glasses", False, build_pet_glasses),
    ("pet-flower", False, build_pet_flower),
    ("pet-partyhat", False, build_pet_partyhat),
    ("pet-scarf", False, build_pet_scarf),
    ("pet-hoodie", False, build_pet_hoodie),
    ("pet-cape", False, build_pet_cape),
]


def convert_to_webp_and_sheet(rendered_pngs: list[tuple[str, bool, Path]]) -> None:
    from PIL import Image, ImageDraw

    total_bytes = 0
    thumbs: list[tuple[str, bool, Image.Image]] = []
    for stem, is_frame, png_path in rendered_pngs:
        im = Image.open(png_path).convert("RGBA")
        webp_path = OUT_DIR / f"{stem}.webp"
        im.save(webp_path, format="WEBP", quality=92, method=6)
        total_bytes += webp_path.stat().st_size
        thumbs.append((stem, is_frame, im))

    # Build 5x4 contact sheet on Discord #181b24 dark background
    cols, rows = 5, 4
    cell = 260
    pad = 16
    sheet = Image.new("RGBA", (cols * cell + pad * 2, rows * cell + pad * 2), (24, 27, 36, 255))
    draw = ImageDraw.Draw(sheet)

    for idx, (stem, is_frame, im) in enumerate(thumbs):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * cell
        y0 = pad + r * cell
        draw.rounded_rectangle([x0 + 6, y0 + 6, x0 + cell - 6, y0 + cell - 6], radius=16,
                               fill=(32, 36, 48, 255), outline=(58, 64, 84, 255), width=2)
        if is_frame:
            # Draw mock Discord avatar disc behind decoration to prove 1.2x cutout
            cx, cy = x0 + cell // 2, y0 + cell // 2 - 10
            rad = 70
            draw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(64, 78, 108, 255))
        resized = im.resize((210, 210), Image.Resampling.LANCZOS)
        sheet.alpha_composite(resized, (x0 + (cell - 210) // 2, y0 + 14))
        draw.text((x0 + 18, y0 + cell - 30), stem, fill=(230, 234, 245, 255))

    CONTACT_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(CONTACT_SHEET_PATH, format="PNG")
    print(f"@@WEBP_TOTAL_KB@@={total_bytes / 1024:.1f}")


def main() -> None:
    if "--pack-only" in sys.argv or not IN_BLENDER:
        rendered = [
            (stem, is_ortho, TMP_PNG_DIR / f"{stem}.png")
            for stem, is_ortho, _ in ASSETS
            if (TMP_PNG_DIR / f"{stem}.png").exists()
        ]
        convert_to_webp_and_sheet(rendered)
        for _, _, p in rendered:
            try:
                p.unlink()
            except OSError:
                pass
        try:
            TMP_PNG_DIR.rmdir()
        except OSError:
            pass
        return

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TMP_PNG_DIR.mkdir(parents=True, exist_ok=True)

    clear_scene()
    scene = setup_render_engine(samples=20, res=512)
    rendered: list[tuple[str, bool, Path]] = []

    for stem, is_ortho, builder in ASSETS:
        clear_props()
        setup_camera(is_ortho_front=is_ortho, ortho_scale=2.42)
        setup_studio_lights(is_ortho_front=is_ortho)
        builder()

        out_png = TMP_PNG_DIR / f"{stem}.png"
        scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)
        rendered.append((stem, is_ortho, out_png))
        print(f"Rendered {stem} -> {out_png.name}")


if __name__ == "__main__":
    main()
