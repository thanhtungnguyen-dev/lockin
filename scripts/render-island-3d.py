"""
Headless Blender 5.2.x script to model and render 9 Pixar/Vinyl 3D student props
for LockIn Dynamic Island Showtime reactions into electron/island-3d/*.webp
and generate a 3x3 dark-obsidian verification contact sheet.

Run via:
  blender --background --factory-startup --python-exit-code 1 -P scripts/render-island-3d.py
  python scripts/render-island-3d.py --pack-only
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

try:
    import bpy
    import bmesh
    from mathutils import Matrix, Vector
    IN_BLENDER = True
except ImportError:
    IN_BLENDER = False

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "electron" / "island-3d"
TMP_PNG_DIR = OUT_DIR / "_png_tmp"
CONTACT_SHEET_PATH = Path(
    r"C:\Users\ntung\.gemini\antigravity\brain\f7771036-dc91-4109-9ed0-8615c5290316\v1212-blender-island-props-sheet.png"
)


# ---------------------------------------------------------------------------
# Blender 5.x Safe Scene, Camera, Lighting & Material Helpers
# ---------------------------------------------------------------------------

def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def clear_props() -> None:
    for ob in list(bpy.data.objects):
        if ob.type not in {"CAMERA", "LIGHT"}:
            bpy.data.objects.remove(ob, do_unlink=True)
    for col in (bpy.data.meshes, bpy.data.materials, bpy.data.curves):
        for item in list(col):
            if item.users == 0:
                col.remove(item)


def setup_render_engine(samples: int = 28) -> bpy.types.Scene:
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

    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = -0.35

    world = bpy.data.worlds.new("IslandStudioWorld")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0.04, 0.05, 0.09, 1.0)
        bg.inputs["Strength"].default_value = 0.35

    return scene


def setup_studio_lights() -> None:
    for ob in list(bpy.data.objects):
        if ob.type == "LIGHT":
            bpy.data.objects.remove(ob, do_unlink=True)

    def add_area(name: str, loc: tuple[float, float, float], rot_deg: tuple[float, float, float],
                 energy: float, size: float, color=(1.0, 1.0, 1.0)) -> None:
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        ob.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        bpy.context.collection.objects.link(ob)

    # Balanced studio lighting that preserves rich AgX colors + crisp rim highlights
    add_area("Key", (-2.1, -4.2, 2.7), (58, 0, -26), energy=175, size=3.0, color=(1.0, 0.96, 0.92))
    add_area("Fill", (2.7, -3.5, -0.6), (96, 0, 38), energy=90, size=3.6, color=(0.86, 0.93, 1.0))
    add_area("Rim", (0.2, 2.4, 3.1), (132, 0, 178), energy=165, size=2.6, color=(0.98, 0.98, 1.0))


def setup_camera(res_x: int, res_y: int, ortho_scale: float) -> bpy.types.Object:
    scene = bpy.context.scene
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y

    cam_ob = bpy.data.objects.get("IslandCam")
    if cam_ob is None:
        cam_data = bpy.data.cameras.new("IslandCam")
        cam_ob = bpy.data.objects.new("IslandCam", cam_data)
        bpy.context.collection.objects.link(cam_ob)
    scene.camera = cam_ob
    cam = cam_ob.data
    cam.type = "ORTHO"
    cam.ortho_scale = ortho_scale
    cam_ob.location = (0.0, -5.0, 0.0)
    cam_ob.rotation_euler = (math.radians(90), 0.0, 0.0)
    return cam_ob


def make_mat(
    name: str,
    color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.35,
    coat: float = 0.0,
    subsurface: float = 0.0,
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
    if "Subsurface Weight" in bsdf.inputs and subsurface > 0:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
        if "Subsurface Scale" in bsdf.inputs:
            bsdf.inputs["Subsurface Scale"].default_value = 0.04
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["IOR"].default_value = ior
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat["managed"] = True
    return mat


def mat_skin() -> bpy.types.Material:
    return make_mat(
        "SkinVinyl",
        (0.95, 0.62, 0.42, 1.0),
        roughness=0.34,
        coat=0.22,
        subsurface=0.10,
    )


def mat_hoodie(accent_rgb: tuple[float, float, float]) -> tuple[bpy.types.Material, bpy.types.Material]:
    sleeve = make_mat("HoodieSleeve", (0.10, 0.13, 0.22, 1.0), roughness=0.68, coat=0.05)
    cuff = make_mat("HoodieCuff", (*accent_rgb, 1.0), roughness=0.36, coat=0.25)
    return sleeve, cuff


# ---------------------------------------------------------------------------
# Smooth Mesh & Sculpt Primitives (bmesh-based, Blender 5.2 safe)
# ---------------------------------------------------------------------------

def finish_mesh(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material,
                subsurf: int = 1, smooth: bool = True) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    ob = bpy.data.objects.new(name, mesh)
    ob["managed"] = True
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    if subsurf > 0:
        mod = ob.modifiers.new("SubSurf", type="SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
    return ob


def add_sphere(name: str, center: tuple[float, float, float], radius: float,
               scale: tuple[float, float, float], mat: bpy.types.Material,
               segs: int = 24, rings: int = 16, subsurf: int = 1) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co.x = v.co.x * scale[0] + center[0]
        v.co.y = v.co.y * scale[1] + center[1]
        v.co.z = v.co.z * scale[2] + center[2]
    return finish_mesh(name, bm, mat, subsurf=subsurf)


def add_capsule(name: str, p0: tuple[float, float, float], p1: tuple[float, float, float],
                r0: float, r1: float | None, mat: bpy.types.Material, segs: int = 22) -> list[bpy.types.Object]:
    r1 = r0 if r1 is None else r1
    v0, v1 = Vector(p0), Vector(p1)
    axis = v1 - v0
    length = axis.length
    if length < 1e-4:
        return [add_sphere(name, p0, r0, (1, 1, 1), mat)]
    mid = (v0 + v1) * 0.5
    rot = axis.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()

    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=length,
        matrix=Matrix.Translation(mid) @ rot,
    )
    shaft = finish_mesh(f"{name}_shaft", bm, mat, subsurf=1)
    cap0 = add_sphere(f"{name}_c0", p0, r0 * 0.995, (1, 1, 1), mat, segs=20, rings=14, subsurf=1)
    cap1 = add_sphere(f"{name}_c1", p1, r1 * 0.995, (1, 1, 1), mat, segs=20, rings=14, subsurf=1)
    return [shaft, cap0, cap1]


def add_cone_or_cyl(name: str, p0: tuple[float, float, float], p1: tuple[float, float, float],
                    r0: float, r1: float, mat: bpy.types.Material, segs: int = 32,
                    bevel: float = 0.0, subsurf: int = 0) -> bpy.types.Object:
    v0, v1 = Vector(p0), Vector(p1)
    axis = v1 - v0
    mid = (v0 + v1) * 0.5
    rot = axis.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=axis.length,
        matrix=Matrix.Translation(mid) @ rot,
    )
    ob = finish_mesh(name, bm, mat, subsurf=subsurf)
    if bevel > 0:
        bv = ob.modifiers.new("Bevel", type="BEVEL")
        bv.width = bevel
        bv.segments = 3
    return ob


def add_torus(name: str, center: tuple[float, float, float], rot_deg: tuple[float, float, float],
              major_r: float, minor_r: float, mat: bpy.types.Material,
              maj_segs: int = 44, min_segs: int = 20) -> bpy.types.Object:
    bm = bmesh.new()
    for i in range(maj_segs):
        a = 2.0 * math.pi * i / maj_segs
        ca, sa = math.cos(a), math.sin(a)
        for j in range(min_segs):
            b = 2.0 * math.pi * j / min_segs
            r = major_r + minor_r * math.cos(b)
            z = minor_r * math.sin(b)
            bm.verts.new((r * ca, r * sa, z))
    bm.verts.ensure_lookup_table()
    for i in range(maj_segs):
        ni = (i + 1) % maj_segs
        for j in range(min_segs):
            nj = (j + 1) % min_segs
            v00 = bm.verts[i * min_segs + j]
            v10 = bm.verts[ni * min_segs + j]
            v11 = bm.verts[ni * min_segs + nj]
            v01 = bm.verts[i * min_segs + nj]
            bm.faces.new((v00, v10, v11, v01))
    ob = finish_mesh(name, bm, mat, subsurf=1)
    ob.location = center
    ob.rotation_euler = tuple(math.radians(d) for d in rot_deg)
    return ob


def add_hollow_tube(name: str, center: tuple[float, float, float], rot_deg: tuple[float, float, float],
                    r_outer: float, r_inner: float, depth: float, mat: bpy.types.Material,
                    segs: int = 44, bevel: float = 0.018) -> bpy.types.Object:
    bm = bmesh.new()
    half = depth * 0.5
    rings = []
    for z in (-half, half):
        ring_out = []
        ring_in = []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            ring_out.append(bm.verts.new((r_outer * ca, r_outer * sa, z)))
            ring_in.append(bm.verts.new((r_inner * ca, r_inner * sa, z)))
        rings.append((ring_out, ring_in))
    (o0, i0), (o1, i1) = rings
    for idx in range(segs):
        n = (idx + 1) % segs
        bm.faces.new((o0[idx], o0[n], o1[n], o1[idx]))  # outer wall
        bm.faces.new((i0[n], i0[idx], i1[idx], i1[n]))  # inner bore
        bm.faces.new((o1[idx], o1[n], i1[n], i1[idx]))  # front annulus
        bm.faces.new((i0[idx], i0[n], o0[n], o0[idx]))  # back annulus
    ob = finish_mesh(name, bm, mat, subsurf=0)
    ob.location = center
    ob.rotation_euler = tuple(math.radians(d) for d in rot_deg)
    if bevel > 0:
        bv = ob.modifiers.new("Bevel", type="BEVEL")
        bv.width = bevel
        bv.segments = 3
    return ob


def add_extruded_poly(name: str, pts_xz: list[tuple[float, float]], depth_y: float,
                      mat: bpy.types.Material, bevel: float = 0.02, y_center: float = 0.0) -> bpy.types.Object:
    bm = bmesh.new()
    half = depth_y * 0.5
    front = [bm.verts.new((x, y_center - half, z)) for (x, z) in pts_xz]
    back = [bm.verts.new((x, y_center + half, z)) for (x, z) in pts_xz]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(pts_xz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    ob = finish_mesh(name, bm, mat, subsurf=0)
    if bevel > 0:
        bv = ob.modifiers.new("Bevel", type="BEVEL")
        bv.width = bevel
        bv.segments = 3
    return ob


def add_star_3d(name: str, center: tuple[float, float, float], radius: float,
                mat: bpy.types.Material, points: int = 4) -> bpy.types.Object:
    pts: list[tuple[float, float]] = []
    for i in range(points * 2):
        a = math.pi * 0.5 + i * math.pi / points
        r = radius if i % 2 == 0 else radius * 0.36
        pts.append((center[0] + r * math.cos(a), center[2] + r * math.sin(a)))
    return add_extruded_poly(name, pts, depth_y=radius * 0.38, mat=mat, bevel=radius * 0.09, y_center=center[1])


def build_fused_hand(name: str, capsules: list[tuple[tuple[float, float, float], tuple[float, float, float], float, float]],
                     spheres: list[tuple[tuple[float, float, float], float, tuple[float, float, float]]],
                     mat: bpy.types.Material, voxel_size: float = 0.015) -> bpy.types.Object:
    """Fuse palm, wrist, thumb & fingers into one seamless Pixar-smooth hand via Voxel Remesh + Smooth."""
    bm = bmesh.new()
    for p0, p1, r0, r1 in capsules:
        v0, v1 = Vector(p0), Vector(p1)
        axis = v1 - v0
        length = axis.length
        if length > 1e-4:
            mid = (v0 + v1) * 0.5
            rot = axis.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
            bmesh.ops.create_cone(
                bm, cap_ends=True, cap_tris=False, segments=20,
                radius1=r0, radius2=r1, depth=length,
                matrix=Matrix.Translation(mid) @ rot,
            )
        bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=r0, matrix=Matrix.Translation(v0))
        bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=r1, matrix=Matrix.Translation(v1))
    for center, rad, scale in spheres:
        sub = bmesh.new()
        bmesh.ops.create_uvsphere(sub, u_segments=22, v_segments=14, radius=rad)
        for v in sub.verts:
            v.co.x = v.co.x * scale[0] + center[0]
            v.co.y = v.co.y * scale[1] + center[1]
            v.co.z = v.co.z * scale[2] + center[2]
        # Copy sub into bm
        vmap = {v: bm.verts.new(v.co) for v in sub.verts}
        for f in sub.faces:
            bm.faces.new([vmap[v] for v in f.verts])
        sub.free()

    ob = finish_mesh(name, bm, mat, subsurf=0, smooth=True)
    remesh = ob.modifiers.new("VoxelWeld", type="REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = voxel_size
    remesh.use_smooth_shade = True
    smooth = ob.modifiers.new("PixarSmooth", type="SMOOTH")
    smooth.factor = 0.55
    smooth.iterations = 6
    return ob


def add_sleeve_flush_left(accent_rgb: tuple[float, float, float], z_center: float = -0.22,
                          x_cuff: float = -0.68, tilt_deg: float = 0.0) -> None:
    sleeve_mat, cuff_mat = mat_hoodie(accent_rgb)
    rad = math.radians(tilt_deg)
    # Sleeve extends past x = -1.45 so it plugs flush behind #island edge with ZERO gap
    p0 = (-1.45, 0.0, z_center - math.sin(rad) * 0.75)
    p1 = (x_cuff + 0.06, 0.0, z_center)
    add_cone_or_cyl("Sleeve", p0, p1, r0=0.28, r1=0.24, mat=sleeve_mat, segs=36, bevel=0.025, subsurf=1)
    # Thick overlapping ribbed cuff torus/band
    cuff_p0 = (x_cuff - 0.08, 0.0, z_center - math.sin(rad) * 0.04)
    cuff_p1 = (x_cuff + 0.09, 0.0, z_center + math.sin(rad) * 0.04)
    add_cone_or_cyl("CuffBand", cuff_p0, cuff_p1, r0=0.265, r1=0.255, mat=cuff_mat, segs=36, bevel=0.04, subsurf=1)


# ---------------------------------------------------------------------------
# 9 Student-Friendly 3D Dynamic Island Asset Builders
# ---------------------------------------------------------------------------

def build_arm_thumbs_up() -> None:
    z_wrist = -0.24
    add_sleeve_flush_left((0.96, 0.64, 0.06), z_center=z_wrist, x_cuff=-0.68, tilt_deg=3.0)
    skin = mat_skin()
    gold = make_mat("GoldStar", (1.0, 0.72, 0.04, 1.0), metallic=0.25, roughness=0.20,
                    emission=(1.0, 0.74, 0.08, 1.0), emission_strength=0.40)

    capsules = [
        # Wrist connecting right inside sleeve cuff into palm!
        ((-0.78, 0.0, z_wrist), (-0.28, 0.0, -0.22), 0.175, 0.21),
        # Thumb rising smoothly from palm
        ((-0.24, -0.02, -0.04), (-0.16, -0.06, 0.36), 0.145, 0.125),
        ((-0.16, -0.06, 0.36), (-0.07, -0.08, 0.68), 0.125, 0.105),
        # 4 curled stacked fingers
        ((0.02, -0.10, 0.05), (0.34, -0.18, 0.04), 0.11, 0.102),
        ((0.34, -0.18, 0.04), (0.36, 0.0, 0.02), 0.102, 0.092),
        ((0.02, -0.10, -0.13), (0.38, -0.19, -0.14), 0.114, 0.106),
        ((0.38, -0.19, -0.14), (0.38, 0.0, -0.16), 0.106, 0.095),
        ((0.0, -0.10, -0.31), (0.34, -0.18, -0.32), 0.108, 0.10),
        ((0.34, -0.18, -0.32), (0.34, 0.0, -0.33), 0.10, 0.09),
        ((-0.04, -0.10, -0.47), (0.26, -0.16, -0.48), 0.095, 0.088),
    ]
    spheres = [((-0.16, 0.0, -0.22), 0.31, (1.12, 0.78, 1.04))]
    build_fused_hand("ThumbsUpHand", capsules, spheres, skin)

    add_star_3d("SparkBig", (0.66, -0.16, 0.56), 0.17, gold, points=4)
    add_star_3d("SparkSmall", (-0.50, -0.18, 0.52), 0.10, gold, points=4)


def build_arm_bonk_stop() -> None:
    z_wrist = -0.38
    add_sleeve_flush_left((0.88, 0.10, 0.22), z_center=z_wrist, x_cuff=-0.72, tilt_deg=-2.0)
    skin = mat_skin()
    chrome = make_mat("ChromeStick", (0.76, 0.80, 0.88, 1.0), metallic=0.88, roughness=0.20)
    crimson = make_mat("StopRed", (0.82, 0.05, 0.14, 1.0), roughness=0.26, coat=0.45)
    white = make_mat("StopWhite", (0.96, 0.96, 0.98, 1.0), roughness=0.26, coat=0.25)

    add_cone_or_cyl("Handle", (-0.18, -0.10, -0.66), (-0.08, -0.10, 0.04), 0.055, 0.055, chrome, segs=24, bevel=0.01)

    capsules = [
        ((-0.78, 0.0, z_wrist), (-0.28, -0.02, z_wrist), 0.165, 0.18),
        ((-0.16, -0.16, -0.22), (-0.28, -0.22, -0.22), 0.075, 0.07),
        ((-0.14, -0.16, -0.34), (-0.28, -0.22, -0.34), 0.075, 0.07),
        ((-0.14, -0.16, -0.46), (-0.28, -0.22, -0.46), 0.075, 0.07),
        ((-0.16, -0.16, -0.57), (-0.26, -0.20, -0.57), 0.068, 0.064),
        ((-0.36, -0.14, -0.22), (-0.14, -0.22, -0.22), 0.085, 0.076),
    ]
    spheres = [((-0.24, -0.02, -0.38), 0.24, (1.05, 0.85, 1.0))]
    build_fused_hand("StopGripHand", capsules, spheres, skin)

    cx, cz = 0.06, 0.36
    outer_r = 0.54
    pts_outer = [(cx + outer_r * math.cos(math.pi / 8 + i * math.pi / 4),
                  cz + outer_r * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    add_extruded_poly("StopBoardRed", pts_outer, depth_y=0.14, mat=crimson, bevel=0.032, y_center=-0.10)

    ring_r = 0.45
    pts_ring = [(cx + ring_r * math.cos(math.pi / 8 + i * math.pi / 4),
                 cz + ring_r * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    add_extruded_poly("StopBoardWhiteRim", pts_ring, depth_y=0.155, mat=white, bevel=0.018, y_center=-0.105)

    inner_r = 0.39
    pts_in = [(cx + inner_r * math.cos(math.pi / 8 + i * math.pi / 4),
               cz + inner_r * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
    add_extruded_poly("StopBoardCenterRed", pts_in, depth_y=0.168, mat=crimson, bevel=0.016, y_center=-0.11)

    add_extruded_poly("StopBar", [(cx - 0.22, cz - 0.075), (cx + 0.22, cz - 0.075),
                                  (cx + 0.22, cz + 0.075), (cx - 0.22, cz + 0.075)],
                      depth_y=0.08, mat=white, bevel=0.022, y_center=-0.19)


def build_face_binoculars() -> None:
    """
    Front-facing 3D binoculars mounted DIRECTLY over the Island's two eyes.
    Both circular apertures (x = -0.56 and +0.56, z = 0) are 100% hollow/open
    so the SVG eyes behind them stay visible and visibly zoom!
    """
    navy_rubber = make_mat("BinoNavy", (0.07, 0.11, 0.22, 1.0), roughness=0.40, coat=0.30)
    cyan_ring = make_mat("BinoCyan", (0.06, 0.62, 0.96, 1.0), metallic=0.45, roughness=0.18, coat=0.5,
                         emission=(0.08, 0.56, 0.94, 1.0), emission_strength=0.35)
    chrome = make_mat("BinoChrome", (0.82, 0.88, 0.96, 1.0), metallic=0.90, roughness=0.15)

    for side, sx in (("L", -0.56), ("R", 0.56)):
        add_hollow_tube(f"BinoBody_{side}", (sx, 0.16, 0.0), (90, 0, 0),
                        r_outer=0.49, r_inner=0.35, depth=0.52, mat=navy_rubber, segs=48, bevel=0.028)
        add_torus(f"BinoBezel_{side}", (sx, -0.11, 0.0), (90, 0, 0),
                  major_r=0.415, minor_r=0.072, mat=cyan_ring, maj_segs=48, min_segs=20)
        add_torus(f"BinoInnerRim_{side}", (sx, -0.15, 0.0), (90, 0, 0),
                  major_r=0.365, minor_r=0.024, mat=chrome, maj_segs=48, min_segs=16)

    add_extruded_poly("BinoBridge", [(-0.24, -0.11), (0.24, -0.11), (0.24, 0.13), (-0.24, 0.13)],
                      depth_y=0.28, mat=navy_rubber, bevel=0.028, y_center=0.12)
    add_cone_or_cyl("FocusWheel", (0.0, -0.12, 0.04), (0.0, 0.26, 0.04),
                    r0=0.125, r1=0.125, mat=chrome, segs=28, bevel=0.022)
    add_torus("BridgeRing", (0.0, -0.10, 0.04), (90, 0, 0),
              major_r=0.125, minor_r=0.026, mat=cyan_ring, maj_segs=28, min_segs=12)


def build_arm_wave_hello() -> None:
    z_wrist = -0.32
    add_sleeve_flush_left((0.58, 0.28, 0.94), z_center=z_wrist, x_cuff=-0.70, tilt_deg=6.0)
    skin = mat_skin()
    purple = make_mat("QuestionPurple", (0.62, 0.30, 0.96, 1.0), roughness=0.22, coat=0.45,
                      emission=(0.56, 0.24, 0.92, 1.0), emission_strength=0.28)
    gold = make_mat("QuestionGold", (1.0, 0.72, 0.06, 1.0), metallic=0.25, roughness=0.20,
                    emission=(1.0, 0.70, 0.08, 1.0), emission_strength=0.35)

    capsules = [
        ((-0.78, 0.0, z_wrist), (-0.24, -0.02, -0.24), 0.155, 0.175),
        ((-0.34, -0.02, -0.14), (-0.52, -0.06, 0.16), 0.095, 0.085),
        ((-0.30, -0.02, 0.04), (-0.42, -0.06, 0.54), 0.09, 0.078),
        ((-0.16, -0.02, 0.08), (-0.16, -0.06, 0.64), 0.095, 0.082),
        ((-0.02, -0.02, 0.06), (0.08, -0.06, 0.58), 0.09, 0.078),
        ((0.10, -0.02, -0.01), (0.28, -0.06, 0.42), 0.084, 0.072),
    ]
    spheres = [((-0.16, -0.02, -0.18), 0.27, (1.05, 0.68, 1.12))]
    build_fused_hand("WaveHand", capsules, spheres, skin)

    arc_pts = []
    for i in range(13):
        a = math.radians(150 - i * 19.5)
        r = 0.16
        arc_pts.append((0.64 + r * math.cos(a), -0.08, 0.52 + r * math.sin(a)))
    arc_pts.append((0.64, -0.08, 0.26))
    for i in range(len(arc_pts) - 1):
        add_capsule(f"QMark_{i}", arc_pts[i], arc_pts[i + 1], 0.058, 0.058, purple, segs=16)
    add_sphere("QDot", (0.64, -0.08, 0.08), 0.065, (1, 1, 1), gold, subsurf=1)


def build_arm_trophy_cup() -> None:
    z_wrist = -0.38
    add_sleeve_flush_left((0.96, 0.66, 0.06), z_center=z_wrist, x_cuff=-0.72, tilt_deg=-2.0)
    skin = mat_skin()
    gold = make_mat("TrophyGold", (0.98, 0.70, 0.08, 1.0), metallic=0.88, roughness=0.18, coat=0.25)
    walnut = make_mat("TrophyWalnut", (0.22, 0.12, 0.07, 1.0), roughness=0.36, coat=0.25)
    star_mat = make_mat("TrophyStar", (1.0, 0.92, 0.52, 1.0), roughness=0.18,
                        emission=(1.0, 0.86, 0.35, 1.0), emission_strength=0.4)

    cx = 0.08
    add_cone_or_cyl("TrophyBase", (cx, -0.05, -0.62), (cx, -0.05, -0.44), 0.28, 0.24, walnut, segs=32, bevel=0.025)
    add_cone_or_cyl("TrophyStem", (cx, -0.05, -0.44), (cx, -0.05, -0.08), 0.085, 0.065, gold, segs=24, bevel=0.01)
    add_cone_or_cyl("TrophyBowl", (cx, -0.05, -0.08), (cx, -0.05, 0.56), 0.18, 0.44, gold, segs=36, bevel=0.035, subsurf=1)
    add_torus("TrophyRim", (cx, -0.05, 0.56), (0, 0, 0), major_r=0.43, minor_r=0.045, mat=gold, maj_segs=36, min_segs=16)

    for sign in (-1, 1):
        pts = [
            (cx + sign * 0.36, -0.05, 0.44),
            (cx + sign * 0.58, -0.05, 0.38),
            (cx + sign * 0.56, -0.05, 0.14),
            (cx + sign * 0.26, -0.05, 0.04),
        ]
        for i in range(len(pts) - 1):
            add_capsule(f"Handle_{sign}_{i}", pts[i], pts[i + 1], 0.048, 0.048, gold, segs=16)

    add_star_3d("TrophyStarBadge", (cx, -0.40, 0.24), 0.15, star_mat, points=5)

    capsules = [
        ((-0.78, 0.0, z_wrist), (-0.28, -0.02, -0.34), 0.16, 0.175),
        ((-0.14, -0.18, -0.22), (0.14, -0.22, -0.22), 0.072, 0.066),
        ((-0.14, -0.18, -0.34), (0.14, -0.22, -0.34), 0.072, 0.066),
        ((-0.14, -0.18, -0.45), (0.12, -0.20, -0.45), 0.068, 0.062),
    ]
    spheres = [((-0.24, -0.02, -0.34), 0.22, (1.05, 0.85, 1.0))]
    build_fused_hand("TrophyHand", capsules, spheres, skin)


def build_arm_boba_tea() -> None:
    z_wrist = -0.32
    add_sleeve_flush_left((0.10, 0.78, 0.52), z_center=z_wrist, x_cuff=-0.72, tilt_deg=-2.0)
    skin = mat_skin()
    matcha = make_mat("MatchaCream", (0.28, 0.78, 0.46, 1.0), roughness=0.26, coat=0.35, subsurface=0.12)
    cream_foam = make_mat("MilkFoam", (0.98, 0.94, 0.84, 1.0), roughness=0.28, coat=0.3)
    lid_mat = make_mat("CupLid", (0.86, 0.96, 0.92, 1.0), roughness=0.12, coat=0.6, transmission=0.55)
    pearl_mat = make_mat("BobaPearl", (0.08, 0.04, 0.03, 1.0), roughness=0.14, coat=0.7)
    straw_mat = make_mat("BobaStraw", (0.08, 0.68, 0.48, 1.0), roughness=0.22, coat=0.35)

    cx = 0.08
    add_cone_or_cyl("BobaBody", (cx, -0.04, -0.48), (cx, -0.04, 0.24), 0.29, 0.37, matcha, segs=36, bevel=0.025)
    add_cone_or_cyl("BobaFoam", (cx, -0.04, 0.16), (cx, -0.04, 0.30), 0.365, 0.378, cream_foam, segs=36, bevel=0.02)
    add_torus("CupRim", (cx, -0.04, 0.30), (0, 0, 0), major_r=0.375, minor_r=0.036, mat=cream_foam, maj_segs=36, min_segs=14)
    add_sphere("DomeLid", (cx, -0.04, 0.30), 0.36, (1.0, 1.0, 0.72), lid_mat, subsurf=1)
    add_cone_or_cyl("BobaStraw", (cx - 0.04, -0.05, -0.10), (cx + 0.22, -0.08, 0.84), 0.052, 0.052, straw_mat, segs=24, bevel=0.01)

    for i, (px, pz) in enumerate([
        (cx - 0.16, -0.40), (cx - 0.04, -0.42), (cx + 0.10, -0.41),
        (cx + 0.20, -0.37), (cx - 0.10, -0.31), (cx + 0.04, -0.32),
    ]):
        add_sphere(f"Pearl_{i}", (px, -0.31, pz), 0.068, (1, 1, 1), pearl_mat, subsurf=1)

    capsules = [
        ((-0.78, 0.0, z_wrist), (-0.32, -0.04, -0.26), 0.16, 0.175),
        ((-0.20, -0.24, -0.14), (0.04, -0.36, -0.14), 0.072, 0.064),
        ((-0.20, -0.24, -0.26), (0.04, -0.36, -0.26), 0.072, 0.064),
        ((-0.20, -0.24, -0.38), (0.02, -0.34, -0.38), 0.068, 0.060),
    ]
    spheres = [((-0.30, -0.04, -0.26), 0.22, (1.0, 0.85, 1.05))]
    build_fused_hand("BobaHand", capsules, spheres, skin)


def build_arm_alarm_bell() -> None:
    z_wrist = -0.36
    add_sleeve_flush_left((0.54, 0.36, 0.96), z_center=z_wrist, x_cuff=-0.72, tilt_deg=-2.0)
    skin = mat_skin()
    body_mat = make_mat("ClockViolet", (0.48, 0.30, 0.92, 1.0), roughness=0.22, coat=0.45)
    cream = make_mat("ClockFace", (0.98, 0.96, 0.92, 1.0), roughness=0.26, coat=0.25)
    gold = make_mat("ClockGold", (1.0, 0.72, 0.12, 1.0), metallic=0.86, roughness=0.18)
    dark = make_mat("ClockDark", (0.10, 0.11, 0.20, 1.0), roughness=0.25)

    cx, cz = 0.08, 0.12
    add_cone_or_cyl("ClockCase", (cx, 0.08, cz), (cx, -0.12, cz), 0.44, 0.44, body_mat, segs=40, bevel=0.04)
    add_cone_or_cyl("ClockDial", (cx, -0.10, cz), (cx, -0.16, cz), 0.35, 0.35, cream, segs=36, bevel=0.015)
    add_capsule("HandHour", (cx, -0.18, cz), (cx - 0.14, -0.18, cz + 0.12), 0.028, 0.022, dark, segs=12)
    add_capsule("HandMin", (cx, -0.18, cz), (cx + 0.18, -0.18, cz + 0.16), 0.025, 0.020, dark, segs=12)
    add_sphere("HandCenter", (cx, -0.19, cz), 0.04, (1, 1, 1), gold, subsurf=1)
    for sign in (-1, 1):
        add_sphere(f"Bell_{sign}", (cx + sign * 0.32, -0.02, cz + 0.44), 0.16, (1.0, 0.9, 0.9), gold, subsurf=1)
        add_capsule(f"Foot_{sign}", (cx + sign * 0.24, -0.02, cz - 0.38), (cx + sign * 0.32, -0.02, cz - 0.50), 0.05, 0.04, gold, segs=14)
    add_capsule("HammerStem", (cx, -0.02, cz + 0.42), (cx, -0.02, cz + 0.56), 0.026, 0.026, gold, segs=12)
    add_sphere("HammerHead", (cx, -0.02, cz + 0.58), 0.055, (1.3, 0.9, 0.9), gold, subsurf=1)

    capsules = [
        ((-0.78, 0.0, z_wrist), (-0.30, -0.06, -0.34), 0.16, 0.175),
        ((-0.18, -0.20, -0.26), (0.04, -0.26, -0.26), 0.072, 0.066),
        ((-0.18, -0.20, -0.38), (0.04, -0.26, -0.38), 0.072, 0.066),
    ]
    spheres = [((-0.28, -0.06, -0.34), 0.22, (1.05, 0.85, 1.0))]
    build_fused_hand("ClockHand", capsules, spheres, skin)


def build_arm_pencil_rocket() -> None:
    z_wrist = -0.36
    add_sleeve_flush_left((0.10, 0.62, 0.96), z_center=z_wrist, x_cuff=-0.72, tilt_deg=4.0)
    skin = mat_skin()
    yellow = make_mat("PencilYellow", (0.98, 0.66, 0.06, 1.0), roughness=0.28, coat=0.35)
    chrome = make_mat("PencilFerrule", (0.82, 0.86, 0.92, 1.0), metallic=0.88, roughness=0.16)
    pink = make_mat("PencilEraser", (0.96, 0.40, 0.58, 1.0), roughness=0.40, coat=0.15)
    wood = make_mat("PencilWood", (0.88, 0.68, 0.44, 1.0), roughness=0.52)
    graphite = make_mat("PencilLead", (0.12, 0.14, 0.20, 1.0), metallic=0.35, roughness=0.22)
    sky_star = make_mat("PencilSpark", (0.18, 0.78, 1.0, 1.0), roughness=0.18,
                        emission=(0.18, 0.74, 1.0, 1.0), emission_strength=0.45)

    p_era0 = (-0.30, -0.10, -0.44)
    p_era1 = (-0.20, -0.10, -0.32)
    p_fer1 = (-0.08, -0.10, -0.18)
    p_body1 = (0.38, -0.10, 0.36)
    p_wood1 = (0.52, -0.10, 0.52)
    p_tip = (0.62, -0.10, 0.64)

    add_cone_or_cyl("Eraser", p_era0, p_era1, 0.145, 0.145, pink, segs=24, bevel=0.03)
    add_cone_or_cyl("Ferrule", p_era1, p_fer1, 0.152, 0.152, chrome, segs=24, bevel=0.015)
    add_cone_or_cyl("Shaft", p_fer1, p_body1, 0.152, 0.152, yellow, segs=6, bevel=0.018)
    add_cone_or_cyl("WoodCone", p_body1, p_wood1, 0.150, 0.055, wood, segs=24)
    add_cone_or_cyl("LeadTip", p_wood1, p_tip, 0.055, 0.006, graphite, segs=24)

    capsules = [
        ((-0.78, 0.0, z_wrist), (-0.22, -0.02, -0.20), 0.16, 0.175),
        ((-0.14, -0.22, -0.18), (0.06, -0.26, -0.22), 0.072, 0.064),
        ((-0.09, -0.22, -0.06), (0.11, -0.26, -0.10), 0.072, 0.064),
        ((-0.04, -0.22, 0.06), (0.16, -0.26, 0.02), 0.072, 0.064),
    ]
    spheres = [((-0.18, -0.02, -0.16), 0.23, (1.05, 0.85, 1.0))]
    build_fused_hand("PencilHand", capsules, spheres, skin)
    add_star_3d("PencilStar", (0.72, -0.16, 0.68), 0.12, sky_star, points=4)


def build_arm_energy_bolt() -> None:
    z_wrist = -0.36
    add_sleeve_flush_left((0.96, 0.42, 0.06), z_center=z_wrist, x_cuff=-0.72, tilt_deg=3.0)
    skin = mat_skin()
    bolt_mat = make_mat("EnergyGold", (0.98, 0.50, 0.04, 1.0), roughness=0.18, coat=0.5,
                        emission=(0.98, 0.48, 0.04, 1.0), emission_strength=0.45)
    core_mat = make_mat("EnergyCore", (1.0, 0.84, 0.18, 1.0), roughness=0.15,
                        emission=(1.0, 0.82, 0.18, 1.0), emission_strength=0.60)

    bolt_pts = [
        (0.18, 0.72), (0.48, 0.72), (0.24, 0.28), (0.52, 0.28),
        (0.02, -0.34), (0.14, 0.12), (-0.12, 0.12),
    ]
    add_extruded_poly("EnergyBolt", bolt_pts, depth_y=0.18, mat=bolt_mat, bevel=0.032, y_center=-0.08)
    inner_pts = [
        (0.22, 0.62), (0.37, 0.62), (0.20, 0.22), (0.38, 0.22),
        (0.10, -0.16), (0.17, 0.14), (0.01, 0.14),
    ]
    add_extruded_poly("EnergyBoltCore", inner_pts, depth_y=0.205, mat=core_mat, bevel=0.015, y_center=-0.09)

    capsules = [
        ((-0.78, 0.0, z_wrist), (-0.24, -0.02, -0.34), 0.16, 0.175),
        ((-0.14, -0.20, -0.22), (0.10, -0.24, -0.22), 0.072, 0.064),
        ((-0.14, -0.20, -0.34), (0.10, -0.24, -0.34), 0.072, 0.064),
        ((-0.14, -0.20, -0.46), (0.08, -0.22, -0.46), 0.068, 0.060),
    ]
    spheres = [((-0.22, -0.02, -0.34), 0.23, (1.05, 0.85, 1.0))]
    build_fused_hand("BoltHand", capsules, spheres, skin)


# ---------------------------------------------------------------------------
# Pipeline Runner & WebP Pack + 3x3 Contact Sheet Verification
# ---------------------------------------------------------------------------

ASSETS = [
    # (stem, res_x, res_y, ortho_scale, builder)
    ("arm-thumbs-up", 512, 512, 2.55, build_arm_thumbs_up),
    ("arm-bonk-stop", 512, 512, 2.55, build_arm_bonk_stop),
    ("face-binoculars", 512, 360, 2.60, build_face_binoculars),
    ("arm-wave-hello", 512, 512, 2.55, build_arm_wave_hello),
    ("arm-trophy-cup", 512, 512, 2.55, build_arm_trophy_cup),
    ("arm-boba-tea", 512, 512, 2.55, build_arm_boba_tea),
    ("arm-alarm-bell", 512, 512, 2.55, build_arm_alarm_bell),
    ("arm-pencil-rocket", 512, 512, 2.55, build_arm_pencil_rocket),
    ("arm-energy-bolt", 512, 512, 2.55, build_arm_energy_bolt),
]


def convert_to_webp_and_sheet(rendered_pngs: list[tuple[str, int, int, Path]]) -> None:
    from PIL import Image, ImageDraw

    total_bytes = 0
    thumbs: list[tuple[str, Image.Image]] = []
    for stem, _, _, png_path in rendered_pngs:
        im = Image.open(png_path).convert("RGBA")
        webp_path = OUT_DIR / f"{stem}.webp"
        im.save(webp_path, format="WEBP", quality=90, method=6)
        total_bytes += webp_path.stat().st_size
        thumbs.append((stem, im))

    cols, rows = 3, 3
    cell = 280
    pad = 16
    sheet = Image.new("RGBA", (cols * cell + pad * 2, rows * cell + pad * 2), (12, 15, 24, 255))
    draw = ImageDraw.Draw(sheet)

    for idx, (stem, im) in enumerate(thumbs):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * cell
        y0 = pad + r * cell
        draw.rounded_rectangle(
            [x0 + 6, y0 + 6, x0 + cell - 6, y0 + cell - 6],
            radius=16,
            fill=(24, 29, 44, 255),
            outline=(56, 66, 92, 255),
            width=2,
        )
        # Draw mock curved Island wall on the left edge of side-arms (or mock eyes behind binoculars)
        if stem == "face-binoculars":
            w, h = 230, int(230 * 360 / 512)
            ox = x0 + (cell - w) // 2
            oy = y0 + (cell - h - 24) // 2
            # Mock bright living eyes behind the binocular lens apertures!
            for ex_ratio in (0.285, 0.715):
                ex = int(ox + w * ex_ratio)
                ey = int(oy + h * 0.5)
                draw.ellipse([ex - 26, ey - 26, ex + 26, ey + 26], fill=(240, 249, 255, 255))
                draw.ellipse([ex - 13, ey - 13, ex + 13, ey + 13], fill=(14, 116, 144, 255))
                draw.ellipse([ex - 5, ey - 8, ex + 2, ey - 1], fill=(255, 255, 255, 255))
            resized = im.resize((w, h), Image.Resampling.LANCZOS)
            sheet.alpha_composite(resized, (ox, oy))
        else:
            # Show subtle dashed reference line where #island wall sits at left cuff
            draw.line([(x0 + 36, y0 + 20), (x0 + 36, y0 + cell - 40)], fill=(99, 102, 241, 180), width=2)
            resized = im.resize((220, 220), Image.Resampling.LANCZOS)
            sheet.alpha_composite(resized, (x0 + 34, y0 + 16))
        draw.text((x0 + 18, y0 + cell - 30), stem, fill=(235, 240, 252, 255))

    CONTACT_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(CONTACT_SHEET_PATH, format="PNG")
    print(f"@@WEBP_TOTAL_KB@@={total_bytes / 1024:.1f}")


def main() -> None:
    if "--pack-only" in sys.argv or not IN_BLENDER:
        rendered = [
            (stem, rx, ry, TMP_PNG_DIR / f"{stem}.png")
            for stem, rx, ry, _, _ in ASSETS
            if (TMP_PNG_DIR / f"{stem}.png").exists()
        ]
        convert_to_webp_and_sheet(rendered)
        for _, _, _, p in rendered:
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
    scene = setup_render_engine(samples=28)
    setup_studio_lights()

    for stem, rx, ry, ortho_scale, builder in ASSETS:
        clear_props()
        setup_camera(rx, ry, ortho_scale)
        builder()

        out_png = TMP_PNG_DIR / f"{stem}.png"
        scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)
        print(f"Rendered {stem} -> {out_png.name}")


if __name__ == "__main__":
    main()
