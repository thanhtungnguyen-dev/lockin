"""
Headless Blender 5.2.x script to model and render 12 Cute Kawaii ANIMATED 3D
Ambient Soundscape symbols for LockIn (12 frames each @ 192x192 RGBA -> true looping
animated WebP + static reduced-motion WebP) and generate a 4x3 dark-glass contact sheet.

Run via:
  blender --background --factory-startup --python-exit-code 1 -P scripts/render-ambient-3d.py
  python scripts/render-ambient-3d.py --pack-only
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
OUT_DIR = REPO_ROOT / "public" / "ambient-3d"
TMP_PNG_DIR = OUT_DIR / "_png_tmp"
CONTACT_SHEET_PATH = Path(
    r"C:\Users\ntung\.gemini\antigravity\brain\f7771036-dc91-4109-9ed0-8615c5290316\v1214-ambient-3d-sheet.png"
)
FRAME_COUNT = 12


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


def setup_render_engine(samples: int = 14, res: int = 192) -> bpy.types.Scene:
    scene = bpy.context.scene
    avail = {e.identifier for e in scene.render.bl_rna.properties["engine"].enum_items}
    scene.render.engine = "CYCLES" if "CYCLES" in avail else "BLENDER_EEVEE"

    if scene.render.engine == "CYCLES":
        scene.cycles.samples = samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.03
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 5
        scene.cycles.diffuse_bounces = 2
        scene.cycles.glossy_bounces = 2
        scene.cycles.transmission_bounces = 4
        scene.cycles.transparent_max_bounces = 4

    scene.render.resolution_x = res
    scene.render.resolution_y = res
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
    scene.view_settings.exposure = -0.32

    world = bpy.data.worlds.new("AmbientStudioWorld")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0.05, 0.06, 0.10, 1.0)
        bg.inputs["Strength"].default_value = 0.42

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

    add_area("Key", (-2.2, -3.9, 2.8), (55, 0, -28), energy=185, size=3.0, color=(1.0, 0.96, 0.91))
    add_area("Fill", (2.8, -3.2, -0.5), (96, 0, 40), energy=105, size=3.6, color=(0.86, 0.93, 1.0))
    add_area("Rim", (0.2, 2.5, 3.0), (132, 0, 178), energy=180, size=2.6, color=(0.98, 0.98, 1.0))


def setup_camera(ortho_scale: float = 2.48) -> bpy.types.Object:
    cam_ob = bpy.data.objects.get("AmbientCam")
    if cam_ob is None:
        cam_data = bpy.data.cameras.new("AmbientCam")
        cam_ob = bpy.data.objects.new("AmbientCam", cam_data)
        bpy.context.collection.objects.link(cam_ob)
    bpy.context.scene.camera = cam_ob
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
    roughness: float = 0.30,
    coat: float = 0.18,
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
               subsurf: int = 1) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=radius)
    for v in bm.verts:
        v.co.x = v.co.x * scale[0] + center[0]
        v.co.y = v.co.y * scale[1] + center[1]
        v.co.z = v.co.z * scale[2] + center[2]
    return finish_mesh(name, bm, mat, subsurf=subsurf)


def add_capsule(name: str, p0: tuple[float, float, float], p1: tuple[float, float, float],
                r0: float, r1: float, mat: bpy.types.Material, segs: int = 20) -> bpy.types.Object:
    v0, v1 = Vector(p0), Vector(p1)
    axis = v1 - v0
    length = axis.length
    mid = (v0 + v1) * 0.5
    rot = axis.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    bm = bmesh.new()
    if length > 1e-4:
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=r0, radius2=r1, depth=length,
            matrix=Matrix.Translation(mid) @ rot,
        )
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r0, matrix=Matrix.Translation(v0))
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r1, matrix=Matrix.Translation(v1))
    ob = finish_mesh(name, bm, mat, subsurf=0, smooth=True)
    remesh = ob.modifiers.new("Weld", type="REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.02
    remesh.use_smooth_shade = True
    return ob


def add_cone_or_cyl(name: str, p0: tuple[float, float, float], p1: tuple[float, float, float],
                    r0: float, r1: float, mat: bpy.types.Material, segs: int = 28,
                    bevel: float = 0.0, subsurf: int = 0) -> bpy.types.Object:
    v0, v1 = Vector(p0), Vector(p1)
    axis = v1 - v0
    mid = (v0 + v1) * 0.5
    rot = axis.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=r0, radius2=r1, depth=axis.length,
        matrix=Matrix.Translation(mid) @ rot,
    )
    ob = finish_mesh(name, bm, mat, subsurf=subsurf)
    if bevel > 0:
        bv = ob.modifiers.new("Bevel", type="BEVEL")
        bv.width = bevel
        bv.segments = 2
    return ob


def add_torus(name: str, center: tuple[float, float, float], rot_deg: tuple[float, float, float],
              major_r: float, minor_r: float, mat: bpy.types.Material,
              maj_segs: int = 40, min_segs: int = 16) -> bpy.types.Object:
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
            bm.faces.new((
                bm.verts[i * min_segs + j],
                bm.verts[ni * min_segs + j],
                bm.verts[ni * min_segs + nj],
                bm.verts[i * min_segs + nj],
            ))
    ob = finish_mesh(name, bm, mat, subsurf=1)
    ob.location = center
    ob.rotation_euler = tuple(math.radians(d) for d in rot_deg)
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
        bv.segments = 2
    return ob


def add_kawaii_face(cx: float, cy: float, cz: float, eye_sep: float = 0.16,
                    eye_r: float = 0.055, cheek_r: float = 0.068, blink: bool = False) -> None:
    """Attach cute glossy espresso eyes, bright catchlights, rosy cheeks & smile."""
    eye_mat = make_mat("KawaiiEye", (0.04, 0.04, 0.07, 1.0), roughness=0.08, coat=0.75)
    glint_mat = make_mat("KawaiiGlint", (1.0, 1.0, 1.0, 1.0), roughness=0.05,
                         emission=(1.0, 1.0, 1.0, 1.0), emission_strength=0.9)
    cheek_mat = make_mat("KawaiiCheek", (0.98, 0.42, 0.54, 1.0), roughness=0.38, subsurface=0.15)
    smile_mat = make_mat("KawaiiSmile", (0.12, 0.06, 0.08, 1.0), roughness=0.22)

    for sign in (-1, 1):
        ex = cx + sign * eye_sep
        if blink:
            add_capsule(f"EyeBlink_{sign}", (ex - eye_r, cy, cz), (ex + eye_r, cy, cz),
                        eye_r * 0.35, eye_r * 0.35, eye_mat)
        else:
            add_sphere(f"Eye_{sign}", (ex, cy, cz), eye_r, (0.95, 0.55, 1.12), eye_mat, subsurf=1)
            add_sphere(f"Glint_{sign}", (ex + eye_r * 0.30, cy - eye_r * 0.42, cz + eye_r * 0.36),
                       eye_r * 0.36, (1, 1, 1), glint_mat, subsurf=0)
        add_sphere(f"Cheek_{sign}", (ex + sign * eye_r * 0.85, cy + 0.01, cz - eye_r * 1.15),
                   cheek_r, (1.25, 0.45, 0.72), cheek_mat, subsurf=1)

    # Cute U-smile arc centered between eyes
    sw = eye_sep * 0.52
    sz = cz - eye_r * 1.18
    sr = eye_r * 0.34
    add_capsule("SmileL", (cx - sw, cy, sz + sr), (cx, cy, sz - sr * 0.4), sr, sr, smile_mat)
    add_capsule("SmileR", (cx, cy, sz - sr * 0.4), (cx + sw, cy, sz + sr), sr, sr, smile_mat)


def add_cloud(mat: bpy.types.Material, z_off: float = 0.28, scale: float = 1.0) -> None:
    puffs = [
        (-0.46, 0.02, z_off - 0.08, 0.30),
        (-0.18, -0.02, z_off + 0.12, 0.42),
        (0.20, -0.01, z_off + 0.06, 0.36),
        (0.48, 0.02, z_off - 0.08, 0.28),
        (0.02, 0.0, z_off - 0.12, 0.34),
    ]
    for i, (px, py, pz, r) in enumerate(puffs):
        add_sphere(f"CloudPuff_{i}", (px * scale, py, pz), r * scale, (1.08, 0.72, 0.92), mat, subsurf=2)


def add_teardrop(name: str, cx: float, cy: float, cz: float, size: float, mat: bpy.types.Material) -> None:
    add_capsule(name, (cx, cy, cz - size * 0.65), (cx, cy, cz + size * 0.75), size * 0.72, size * 0.14, mat)


# ---------------------------------------------------------------------------
# 12 Cute Kawaii Animated Frame Builders (phase t in [0, 1))
# ---------------------------------------------------------------------------

def build_rain(t: float) -> None:
    ang = 2.0 * math.pi * t
    bob = 0.055 * math.sin(ang)
    cloud = make_mat("RainCloud", (0.82, 0.92, 1.0, 1.0), roughness=0.32, coat=0.22, subsurface=0.14)
    drop = make_mat("RainDrop", (0.14, 0.74, 0.99, 1.0), roughness=0.10, coat=0.65,
                    emission=(0.10, 0.62, 0.96, 1.0), emission_strength=0.24)
    add_cloud(cloud, z_off=0.28 + bob, scale=1.0)
    add_kawaii_face(0.0, -0.26, 0.24 + bob, eye_sep=0.16, eye_r=0.055, blink=(t > 0.88))

    for i, (dx, phase) in enumerate([(-0.40, 0.0), (0.0, 0.38), (0.40, 0.72)]):
        p = (t + phase) % 1.0
        dz = -0.20 - p * 0.62
        add_teardrop(f"Drop_{i}", dx, -0.08, dz, 0.16, drop)


def build_heavy_rain(t: float) -> None:
    ang = 2.0 * math.pi * t
    bob = 0.05 * math.sin(ang)
    cloud = make_mat("StormCloud", (0.38, 0.50, 0.72, 1.0), roughness=0.38, coat=0.18)
    streak = make_mat("HeavyStreak", (0.20, 0.80, 1.0, 1.0), roughness=0.12, coat=0.55,
                      emission=(0.14, 0.68, 0.98, 1.0), emission_strength=0.30)
    add_cloud(cloud, z_off=0.32 + bob, scale=1.02)
    add_kawaii_face(0.0, -0.27, 0.27 + bob, eye_sep=0.16, eye_r=0.052, blink=(t > 0.88))

    for i, (x0, phase) in enumerate([(-0.44, 0.0), (-0.14, 0.33), (0.16, 0.66), (0.44, 0.2)]):
        p = (t + phase) % 1.0
        z_top = -0.10 - p * 0.56
        add_capsule(f"Streak_{i}", (x0 - p * 0.12, -0.10, z_top), (x0 - p * 0.12 - 0.12, -0.10, z_top - 0.34),
                    0.068, 0.048, streak)


def build_thunder(t: float) -> None:
    ang = 2.0 * math.pi * t
    bob = 0.045 * math.sin(ang)
    pulse = 0.5 + 0.5 * math.sin(ang * 2.0)
    cloud = make_mat("ThunderCloud", (0.26, 0.32, 0.50, 1.0), roughness=0.40, coat=0.14)
    bolt = make_mat("ThunderBolt", (1.0, 0.74, 0.08, 1.0), roughness=0.16, coat=0.45,
                    emission=(1.0, 0.70, 0.10, 1.0), emission_strength=0.35 + 0.75 * pulse)
    add_cloud(cloud, z_off=0.34 + bob, scale=1.02)
    add_kawaii_face(0.0, -0.27, 0.29 + bob, eye_sep=0.16, eye_r=0.052)

    sc = 0.94 + 0.12 * pulse
    pts = [(-0.04 * sc, 0.18), (0.24 * sc, 0.18), (0.04 * sc, -0.18), (0.28 * sc, -0.18),
           (-0.16 * sc, -0.78 - 0.06 * pulse), (-0.02 * sc, -0.32), (-0.26 * sc, -0.32)]
    add_extruded_poly("ThunderBolt", pts, depth_y=0.16, mat=bolt, bevel=0.025, y_center=-0.10)


def build_forest(t: float) -> None:
    ang = 2.0 * math.pi * t
    moss = make_mat("MossMound", (0.24, 0.58, 0.30, 1.0), roughness=0.62)
    trunk = make_mat("TreeTrunk", (0.34, 0.20, 0.11, 1.0), roughness=0.62)
    pine1 = make_mat("PineBright", (0.16, 0.76, 0.40, 1.0), roughness=0.36, coat=0.15)
    pine2 = make_mat("PineDeep", (0.10, 0.56, 0.30, 1.0), roughness=0.38, coat=0.12)
    firefly = make_mat("Firefly", (1.0, 0.88, 0.30, 1.0), roughness=0.1,
                       emission=(1.0, 0.85, 0.24, 1.0), emission_strength=1.4)

    add_sphere("MossBase", (0.0, 0.02, -0.76), 0.78, (1.28, 0.75, 0.30), moss, subsurf=2)
    for idx, (cx, cy, base_z, sc, mat_p, ph) in enumerate([
        (-0.48, 0.06, -0.58, 0.78, pine2, 0.0),
        (0.48, 0.06, -0.58, 0.78, pine2, 1.8),
        (0.0, -0.08, -0.60, 1.04, pine1, 0.9),
    ]):
        sway = 0.06 * math.sin(ang + ph)
        add_cone_or_cyl(f"Trunk_{idx}", (cx, cy, base_z), (cx + sway * 0.25, cy, base_z + 0.34 * sc),
                        0.08 * sc, 0.06 * sc, trunk, segs=16)
        for tier, (tz, r0, h) in enumerate([(0.26, 0.38, 0.48), (0.54, 0.30, 0.44), (0.80, 0.21, 0.40)]):
            z0 = base_z + tz * sc
            sw = sway * (0.4 + 0.35 * tier)
            add_cone_or_cyl(f"Cone_{idx}_{tier}", (cx + sw * 0.5, cy, z0), (cx + sw, cy, z0 + h * sc),
                            r0 * sc, 0.02, mat_p, segs=24, bevel=0.022)

    # 2 orbiting golden fireflies
    add_sphere("Fly1", (-0.56 + 0.14 * math.cos(ang), -0.34, 0.26 + 0.10 * math.sin(ang * 2)),
               0.065, (1, 1, 1), firefly, subsurf=0)
    add_sphere("Fly2", (0.54 - 0.12 * math.cos(ang), -0.34, 0.12 + 0.12 * math.cos(ang * 2)),
               0.055, (1, 1, 1), firefly, subsurf=0)


def build_wind(t: float) -> None:
    ang = 2.0 * math.pi * t
    swirl = make_mat("WindRibbon", (0.76, 0.92, 1.0, 1.0), roughness=0.18, coat=0.45,
                     emission=(0.52, 0.82, 1.0, 1.0), emission_strength=0.22)
    leaf = make_mat("WindLeaf", (0.26, 0.84, 0.48, 1.0), roughness=0.26, coat=0.25)

    def add_ribbon(name: str, pts_xz: list[tuple[float, float]], rad: float, dx: float) -> None:
        bm = bmesh.new()
        for i in range(len(pts_xz) - 1):
            p0 = Vector((pts_xz[i][0] + dx, 0.0, pts_xz[i][1]))
            p1 = Vector((pts_xz[i + 1][0] + dx, 0.0, pts_xz[i + 1][1]))
            axis = p1 - p0
            if axis.length > 1e-4:
                rot = axis.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
                bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=14,
                                      radius1=rad, radius2=rad, depth=axis.length,
                                      matrix=Matrix.Translation((p0 + p1) * 0.5) @ rot)
            bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=rad, matrix=Matrix.Translation(p0))
        bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=rad,
                                  matrix=Matrix.Translation(Vector((pts_xz[-1][0] + dx, 0.0, pts_xz[-1][1]))))
        ob = finish_mesh(name, bm, swirl, subsurf=0, smooth=True)
        remesh = ob.modifiers.new("Weld", type="REMESH")
        remesh.mode = "VOXEL"
        remesh.voxel_size = 0.02
        remesh.use_smooth_shade = True

    add_ribbon("WindTop", [(-0.74, 0.28), (-0.10, 0.30), (0.40, 0.36), (0.60, 0.54), (0.40, 0.70)], 0.082,
               0.08 * math.sin(ang))
    add_ribbon("WindMid", [(-0.82, -0.02), (0.04, 0.0), (0.64, -0.04), (0.80, 0.14)], 0.092,
               0.10 * math.sin(ang + 1.4))
    add_ribbon("WindBot", [(-0.60, -0.34), (0.08, -0.36), (0.46, -0.44), (0.52, -0.66)], 0.078,
               0.08 * math.sin(ang + 2.8))

    l1 = add_sphere("Leaf1", (-0.42 + 0.18 * math.sin(ang), -0.14, 0.60 + 0.07 * math.cos(ang * 2)),
                    0.13, (1.4, 0.35, 0.75), leaf, subsurf=1)
    l1.rotation_euler = (0.0, 0.35 * math.sin(ang), 0.0)
    l2 = add_sphere("Leaf2", (0.62 + 0.16 * math.cos(ang), -0.14, -0.40 + 0.07 * math.sin(ang * 2)),
                    0.11, (1.35, 0.35, 0.72), leaf, subsurf=1)
    l2.rotation_euler = (0.0, -0.35 * math.cos(ang), 0.0)


def build_ocean(t: float) -> None:
    ang = 2.0 * math.pi * t
    roll = 0.07 * math.sin(ang)
    rise = 0.06 * math.cos(ang)
    water = make_mat("OceanBlue", (0.06, 0.58, 0.90, 1.0), roughness=0.14, coat=0.65,
                     emission=(0.04, 0.36, 0.64, 1.0), emission_strength=0.14)
    foam = make_mat("OceanFoam", (0.94, 0.98, 1.0, 1.0), roughness=0.25, coat=0.35, subsurface=0.15)

    wave_pts = [
        (-0.82, -0.58), (0.82, -0.58), (0.82, -0.28 + rise * 0.4),
        (0.40, -0.16 + rise * 0.6), (0.26 + roll, 0.18 + rise), (0.46 + roll, 0.44 + rise),
        (0.24 + roll, 0.66 + rise), (-0.18 + roll * 0.5, 0.62 + rise * 0.8),
        (-0.56, 0.36 + rise * 0.4), (-0.82, -0.12),
    ]
    add_extruded_poly("WaveBody", wave_pts, depth_y=0.58, mat=water, bevel=0.075, y_center=0.0)
    add_kawaii_face(-0.18 + roll * 0.4, -0.34, -0.06 + rise * 0.5, eye_sep=0.16, eye_r=0.052)

    for i, (fx, fz, fr) in enumerate([
        (0.24 + roll, 0.64 + rise, 0.18), (0.44 + roll, 0.48 + rise, 0.15),
        (0.04 + roll * 0.7, 0.68 + rise, 0.15), (-0.18 + roll * 0.5, 0.60 + rise * 0.8, 0.14),
        (0.58, -0.26 + rise * 0.4, 0.14), (0.76, -0.28 + rise * 0.4, 0.12),
    ]):
        add_sphere(f"Foam_{i}", (fx, -0.16, fz), fr, (1.1, 0.85, 1.0), foam, subsurf=2)


def build_hearth(t: float) -> None:
    ang = 2.0 * math.pi * t
    sway = 0.08 * math.sin(ang)
    stretch = 0.08 * math.cos(ang * 2.0)
    log_mat = make_mat("FireLog", (0.24, 0.13, 0.08, 1.0), roughness=0.68)
    flame_outer = make_mat("FlameOrange", (1.0, 0.34, 0.04, 1.0), roughness=0.20, coat=0.35,
                           emission=(1.0, 0.36, 0.04, 1.0), emission_strength=0.45)
    flame_inner = make_mat("FlameGold", (1.0, 0.84, 0.14, 1.0), roughness=0.16,
                           emission=(1.0, 0.82, 0.14, 1.0), emission_strength=0.65)

    add_cone_or_cyl("LogL", (-0.68, 0.06, -0.68), (0.64, -0.04, -0.34), 0.14, 0.14, log_mat, segs=20, bevel=0.025)
    add_cone_or_cyl("LogR", (0.68, 0.06, -0.68), (-0.64, -0.04, -0.34), 0.14, 0.14, log_mat, segs=20, bevel=0.025)

    add_capsule("FlameMain", (0.0, -0.04, -0.44), (sway, -0.04, 0.72 + stretch), 0.46, 0.04, flame_outer)
    add_capsule("FlameSideL", (-0.30, -0.02, -0.40), (-0.42 + sway * 0.6, -0.02, 0.28 - stretch * 0.5),
                0.25, 0.03, flame_outer)
    add_capsule("FlameSideR", (0.30, -0.02, -0.40), (0.40 + sway * 0.6, -0.02, 0.24 + stretch * 0.5),
                0.24, 0.03, flame_outer)
    add_capsule("FlameCore", (0.0, -0.22, -0.40), (sway * 0.4, -0.22, 0.26 + stretch * 0.6), 0.24, 0.03, flame_inner)
    # Cute Calcifer face on the cozy campfire!
    add_kawaii_face(sway * 0.2, -0.46, -0.14, eye_sep=0.14, eye_r=0.052, blink=(t > 0.88))

    # 3 wrapping rising ember sparks
    for i, (ex, ph) in enumerate([(-0.44, 0.1), (0.06, 0.45), (0.48, 0.78)]):
        p = (t + ph) % 1.0
        ez = -0.10 + p * 0.96
        add_sphere(f"Ember_{i}", (ex + 0.07 * math.sin(ang + i), -0.24, ez),
                   0.055 * (1.1 - p * 0.6), (1, 1, 1), flame_inner, subsurf=0)


def build_cafe(t: float) -> None:
    ang = 2.0 * math.pi * t
    bob = 0.035 * math.sin(ang)
    mug = make_mat("CafeMug", (0.88, 0.40, 0.26, 1.0), roughness=0.20, coat=0.48)
    saucer = make_mat("CafeSaucer", (0.94, 0.90, 0.84, 1.0), roughness=0.22, coat=0.35)
    coffee = make_mat("LatteFoam", (0.86, 0.64, 0.42, 1.0), roughness=0.34, subsurface=0.10)
    steam = make_mat("CafeSteam", (0.96, 0.98, 1.0, 1.0), roughness=0.35, transmission=0.25,
                     emission=(0.92, 0.95, 1.0, 1.0), emission_strength=0.22)

    add_cone_or_cyl("Saucer", (0.0, 0.0, -0.66 + bob), (0.0, 0.0, -0.54 + bob), 0.44, 0.68, saucer, segs=36, bevel=0.025)
    add_cone_or_cyl("MugBody", (-0.04, 0.0, -0.56 + bob), (-0.04, 0.0, 0.16 + bob), 0.38, 0.48, mug, segs=36, bevel=0.04)
    add_torus("MugHandle", (0.44, 0.0, -0.20 + bob), (90, 0, 0), major_r=0.22, minor_r=0.068, mat=mug)
    add_cone_or_cyl("CoffeeTop", (-0.04, 0.0, 0.08 + bob), (-0.04, 0.0, 0.18 + bob), 0.43, 0.43, coffee, segs=32, bevel=0.015)
    add_kawaii_face(-0.04, -0.46, -0.22 + bob, eye_sep=0.15, eye_r=0.052, blink=(t > 0.88))

    for i, (ox, ph) in enumerate([(-0.18, 0.0), (0.12, 0.5)]):
        p = (t + ph) % 1.0
        sz = 0.28 + p * 0.52
        sx = ox + 0.08 * math.sin(p * math.pi * 2.0)
        add_sphere(f"SteamOrb_{i}_a", (sx, -0.14, sz), 0.065 * (1.1 - p * 0.45), (1, 1, 1.15), steam, subsurf=1)
        add_sphere(f"SteamOrb_{i}_b", (sx - 0.04, -0.14, sz + 0.12), 0.048 * (1.1 - p * 0.45), (1, 1, 1.15), steam, subsurf=1)


def build_library(t: float) -> None:
    ang = 2.0 * math.pi * t
    glow = 0.5 + 0.5 * math.sin(ang)
    cover = make_mat("BookCover", (0.20, 0.40, 0.68, 1.0), roughness=0.38, coat=0.20)
    page = make_mat("BookPages", (0.98, 0.94, 0.84, 1.0), roughness=0.52)
    brass = make_mat("LampBrass", (0.96, 0.74, 0.18, 1.0), metallic=0.82, roughness=0.20)
    bulb = make_mat("LampWarm", (1.0, 0.88, 0.46, 1.0), roughness=0.14,
                    emission=(1.0, 0.84, 0.34, 1.0), emission_strength=0.55 + 0.65 * glow)

    add_extruded_poly("CoverL", [(-0.76, -0.58), (-0.02, -0.72), (-0.02, -0.54), (-0.76, -0.40)],
                      depth_y=0.68, mat=cover, bevel=0.022, y_center=0.0)
    add_extruded_poly("CoverR", [(0.02, -0.72), (0.76, -0.58), (0.76, -0.40), (0.02, -0.54)],
                      depth_y=0.68, mat=cover, bevel=0.022, y_center=0.0)
    add_extruded_poly("PageL", [(-0.70, -0.48), (-0.03, -0.60), (-0.03, -0.34), (-0.70, -0.20)],
                      depth_y=0.60, mat=page, bevel=0.025, y_center=-0.02)
    add_extruded_poly("PageR", [(0.03, -0.60), (0.70, -0.48), (0.70, -0.20), (0.03, -0.34)],
                      depth_y=0.60, mat=page, bevel=0.025, y_center=-0.02)

    # Turning animated luminous page flipping smoothly right-to-left
    flip_ang = math.pi * t
    fx = math.cos(flip_ang) * 0.52
    fz = -0.32 + math.sin(flip_ang) * 0.26
    add_capsule("FlipPage", (0.0, -0.28, -0.42), (fx, -0.28, fz), 0.035, 0.028, page)

    add_capsule("LampArm", (-0.40, 0.16, -0.36), (-0.36, 0.10, 0.36), 0.048, 0.042, brass)
    add_cone_or_cyl("LampShade", (-0.10, -0.02, 0.34), (-0.34, 0.08, 0.64), 0.32, 0.12, brass, segs=28, bevel=0.02)
    add_sphere("LampGlow", (-0.10, -0.04, 0.30), 0.14 + 0.02 * glow, (1, 1, 1), bulb, subsurf=1)


def build_brown(t: float) -> None:
    ang = 2.0 * math.pi * t
    pulse = 0.5 + 0.5 * math.sin(ang)
    core = make_mat("BrownCore", (0.62, 0.36, 0.20, 1.0), roughness=0.26, coat=0.38, subsurface=0.10)
    ring = make_mat("BrownRing", (0.98, 0.66, 0.30, 1.0), roughness=0.20, coat=0.45,
                    emission=(0.94, 0.58, 0.20, 1.0), emission_strength=0.24 + 0.22 * pulse)
    sc = 1.0 + 0.05 * math.sin(ang)
    add_sphere("BassOrb", (0.0, 0.0, 0.0), 0.50 * sc, (1.0, 0.85, 1.0), core, subsurf=2)
    add_kawaii_face(0.0, -0.44 * sc, 0.0, eye_sep=0.16, eye_r=0.054, blink=(t > 0.88))
    add_torus("BassRing1", (0.0, -0.10, 0.0), (90, 0, 0), major_r=0.69 + 0.05 * pulse, minor_r=0.072, mat=ring)
    add_torus("BassRing2", (0.0, -0.12, 0.0), (90, 0, 0), major_r=0.88 + 0.08 * (1.0 - pulse), minor_r=0.046, mat=ring)


def build_pink(t: float) -> None:
    ang = 2.0 * math.pi * t
    core = make_mat("PinkCore", (0.96, 0.46, 0.62, 1.0), roughness=0.22, coat=0.45, subsurface=0.14)
    ring = make_mat("PinkRing", (1.0, 0.80, 0.88, 1.0), roughness=0.18, coat=0.45,
                    emission=(0.98, 0.60, 0.74, 1.0), emission_strength=0.30)
    bob = 0.04 * math.sin(ang)
    add_sphere("PinkOrb", (0.0, 0.0, bob), 0.48, (1.0, 0.85, 1.0), core, subsurf=2)
    add_kawaii_face(0.0, -0.42, bob, eye_sep=0.16, eye_r=0.054, blink=(t > 0.88))
    add_torus("PinkRing1", (0.0, -0.06, bob), (72 + 16 * math.sin(ang), 24, 0), major_r=0.74, minor_r=0.058, mat=ring)
    add_torus("PinkRing2", (0.0, -0.06, bob), (108 - 16 * math.sin(ang), -24, 0), major_r=0.88, minor_r=0.044, mat=ring)


def build_fan(t: float) -> None:
    ang = 2.0 * math.pi * t
    cage = make_mat("FanCage", (0.28, 0.76, 0.68, 1.0), roughness=0.22, coat=0.45)
    blade = make_mat("FanBlade", (0.95, 0.97, 0.99, 1.0), roughness=0.24, coat=0.35)
    hub = make_mat("FanHub", (0.98, 0.78, 0.24, 1.0), metallic=0.80, roughness=0.20)

    add_cone_or_cyl("FanStand", (0.0, 0.08, -0.88), (0.0, 0.08, -0.58), 0.42, 0.14, cage, segs=28, bevel=0.025)
    add_torus("FanOuterRim", (0.0, -0.02, 0.04), (90, 0, 0), major_r=0.76, minor_r=0.095, mat=cage)
    add_sphere("FanHub", (0.0, -0.14, 0.04), 0.22, (1.0, 0.7, 1.0), hub, subsurf=1)
    add_kawaii_face(0.0, -0.30, 0.04, eye_sep=0.095, eye_r=0.036, cheek_r=0.044, blink=(t > 0.88))

    # Spin blades smoothly 90deg per loop (identical 4-fold symmetry = 100% seamless spin!)
    spin_offset = ang * 0.25
    for k in range(4):
        b_ang = k * (math.pi * 0.5) + spin_offset
        cx = math.cos(b_ang) * 0.42
        cz = 0.04 + math.sin(b_ang) * 0.42
        ob = add_sphere(f"Blade_{k}", (cx, 0.0, cz), 0.25, (1.15, 0.25, 0.72), blade, subsurf=1)
        ob.rotation_euler = (0.0, -b_ang + 0.35, 0.0)


# ---------------------------------------------------------------------------
# Multi-Frame Render + Animated WebP Pack Pipeline
# ---------------------------------------------------------------------------

ASSETS = [
    ("rain", build_rain),
    ("heavy_rain", build_heavy_rain),
    ("thunder", build_thunder),
    ("forest", build_forest),
    ("wind", build_wind),
    ("ocean", build_ocean),
    ("hearth", build_hearth),
    ("cafe", build_cafe),
    ("library", build_library),
    ("brown", build_brown),
    ("pink", build_pink),
    ("fan", build_fan),
]


def convert_to_animated_webp_and_sheet() -> None:
    from PIL import Image, ImageDraw

    total_bytes = 0
    thumbs: list[tuple[str, Image.Image]] = []
    for stem, _ in ASSETS:
        frames: list[Image.Image] = []
        for f_idx in range(FRAME_COUNT):
            png_path = TMP_PNG_DIR / f"{stem}_{f_idx:02d}.png"
            if png_path.exists():
                frames.append(Image.open(png_path).convert("RGBA"))
        if not frames:
            continue

        anim_path = OUT_DIR / f"{stem}.webp"
        static_path = OUT_DIR / f"{stem}-static.webp"
        frames[0].save(
            anim_path,
            format="WEBP",
            save_all=True,
            append_images=frames[1:],
            duration=90,
            loop=0,
            quality=82,
            method=4,
            minimize_size=True,
        )
        frames[0].save(static_path, format="WEBP", quality=90, method=6)
        total_bytes += anim_path.stat().st_size
        thumbs.append((stem, frames[0]))

    cols, rows = 4, 3
    cell = 220
    pad = 16
    sheet = Image.new("RGBA", (cols * cell + pad * 2, rows * cell + pad * 2), (14, 17, 26, 255))
    draw = ImageDraw.Draw(sheet)

    for idx, (stem, im) in enumerate(thumbs):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * cell
        y0 = pad + r * cell
        draw.rounded_rectangle(
            [x0 + 6, y0 + 6, x0 + cell - 6, y0 + cell - 6],
            radius=16,
            fill=(26, 31, 46, 255),
            outline=(56, 66, 92, 255),
            width=2,
        )
        resized = im.resize((164, 164), Image.Resampling.LANCZOS)
        sheet.alpha_composite(resized, (x0 + (cell - 164) // 2, y0 + 12))
        draw.text((x0 + 18, y0 + cell - 28), f"{stem} (12f)", fill=(235, 240, 252, 255))

    CONTACT_SHEET_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(CONTACT_SHEET_PATH, format="PNG")
    print(f"@@AMBIENT_ANIM_WEBP_TOTAL_KB@@={total_bytes / 1024:.1f}")


def main() -> None:
    if "--pack-only" in sys.argv or not IN_BLENDER:
        convert_to_animated_webp_and_sheet()
        for p in list(TMP_PNG_DIR.glob("*.png")):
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
    scene = setup_render_engine(samples=14, res=192)
    setup_studio_lights()

    for stem, builder in ASSETS:
        for f_idx in range(FRAME_COUNT):
            clear_props()
            setup_camera(ortho_scale=2.48)
            builder(f_idx / FRAME_COUNT)

            out_png = TMP_PNG_DIR / f"{stem}_{f_idx:02d}.png"
            scene.render.filepath = str(out_png)
            bpy.ops.render.render(write_still=True)
        print(f"Rendered {FRAME_COUNT} frames for {stem}")


if __name__ == "__main__":
    main()
