import bpy
import math
import os
from mathutils import Vector, Euler

OUT_DIR = r"C:\Users\ntung\.gemini\antigravity\scratch\spaced-board\electron\island-3d"
PNG_DIR = os.path.join(OUT_DIR, "_v1223_png")
os.makedirs(PNG_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_render(exposure=-0.12, world_strength=0.48):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 32
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "Medium High Contrast"
    scene.view_settings.exposure = exposure

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.95, 0.96, 1.0, 1.0)
        bg.inputs["Strength"].default_value = world_strength

    # Camera looking along +Y
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 56
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -5.2, 0.08)
    cam_obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    scene.camera = cam_obj


def add_area_light(name, loc, target, energy, size, color=(1.0, 1.0, 1.0)):
    ldata = bpy.data.lights.new(name, type="AREA")
    ldata.energy = energy
    ldata.size = size
    ldata.color = color
    lobj = bpy.data.objects.new(name, ldata)
    bpy.context.scene.collection.objects.link(lobj)
    lobj.location = loc
    direction = Vector(target) - Vector(loc)
    lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return lobj


def setup_studio_lights(rim_color=(1.0, 0.95, 0.88), rim_energy=110):
    add_area_light("Key", (-2.2, -3.8, 2.8), (0, 0, 0), 140, 3.2, (1.0, 0.98, 0.95))
    add_area_light("Fill", (2.6, -3.2, 1.0), (0, 0, 0), 75, 3.6, (0.92, 0.96, 1.0))
    add_area_light("TopBounce", (0.0, -1.6, 3.8), (0, 0, 0), 55, 4.0, (1.0, 1.0, 1.0))
    add_area_light("Rim", (0.2, 2.6, 1.6), (0, 0, 0), rim_energy, 2.6, rim_color)
    add_area_light("BottomRim", (0.0, -1.8, -2.6), (0, 0, 0), 40, 3.0, rim_color)


def make_mat(name, base_color, roughness=0.25, metallic=0.0, coat=0.22, subsurface=0.35, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 0.99:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    return mat


def smooth_subsurf(obj, levels=2):
    for p in obj.data.polygons:
        p.use_smooth = True
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels


def add_sphere(name, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), mat=None, subsurf=2):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    if subsurf > 0:
        smooth_subsurf(obj, subsurf)
    return obj


def add_capsule(name, p1, p2, r1, r2=None, mat=None):
    if r2 is None:
        r2 = r1
    v1 = Vector(p1)
    v2 = Vector(p2)
    mid = (v1 + v2) * 0.5
    diff = v2 - v1
    length = diff.length
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1.0, depth=max(length, 0.001), location=mid)
    cyl = bpy.context.active_object
    cyl.name = name
    if length > 1e-5:
        cyl.rotation_euler = diff.to_track_quat("Z", "Y").to_euler()
    # Taper if r1 != r2 via bmesh or simple average
    r_mid = (r1 + r2) * 0.5
    cyl.scale = (r_mid, r_mid, 1.0)
    if mat:
        cyl.data.materials.append(mat)
    for p in cyl.data.polygons:
        p.use_smooth = True
    s1 = add_sphere(name + "_cap1", loc=p1, scale=(r_mid, r_mid, r_mid), mat=mat, subsurf=1)
    s2 = add_sphere(name + "_cap2", loc=p2, scale=(r_mid, r_mid, r_mid), mat=mat, subsurf=1)
    return cyl, s1, s2


def add_torus(name, loc, rot, major_r, minor_r, mat=None):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=48,
        minor_segments=20,
        major_radius=major_r,
        minor_radius=minor_r,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def render_to(name):
    out_png = os.path.join(PNG_DIR, f"{name}.png")
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"Rendered: {out_png}")


# 1. Mochi Clay Bases
def build_mochi_base(name, base_col, rim_col):
    clear_scene()
    setup_render(exposure=-0.05, world_strength=0.52)
    setup_studio_lights(rim_color=rim_col, rim_energy=115)
    mat = make_mat(f"Clay_{name}", base_col, roughness=0.26, coat=0.25, subsurface=0.40)
    add_sphere("MochiHead", loc=(0, 0, 0.04), scale=(1.22, 1.02, 1.08), mat=mat, subsurf=2)
    render_to(name)


def build_mochi_patrol_bino():
    clear_scene()
    setup_render(exposure=-0.05, world_strength=0.52)
    setup_studio_lights(rim_color=(0.25, 0.80, 1.0), rim_energy=125)
    head_mat = make_mat("Clay_Patrol", (0.94, 0.97, 1.0), roughness=0.26, coat=0.24, subsurface=0.40)
    hand_mat = make_mat("Clay_PatrolHand", (0.97, 0.98, 1.0), roughness=0.24, coat=0.28, subsurface=0.42)
    add_sphere("MochiHead", loc=(0, 0, 0.04), scale=(1.20, 1.0, 1.06), mat=head_mat, subsurf=2)
    # Cute stubby white-clay hands holding left & right sides
    add_sphere("HandL", loc=(-1.28, -0.35, -0.02), scale=(0.36, 0.30, 0.34), rot=(0, 0.25, 0), mat=hand_mat, subsurf=2)
    add_sphere("HandR", loc=(1.28, -0.35, -0.02), scale=(0.36, 0.30, 0.34), rot=(0, -0.25, 0), mat=hand_mat, subsurf=2)
    render_to("mochi-patrol-bino")


def build_face_binoculars():
    clear_scene()
    setup_render(exposure=-0.10, world_strength=0.45)
    setup_studio_lights(rim_color=(0.20, 0.82, 1.0), rim_energy=135)
    body_mat = make_mat("BinoBody", (0.04, 0.07, 0.12), roughness=0.26, metallic=0.25, coat=0.45, subsurface=0.0)
    ring_mat = make_mat("BinoCyan", (0.08, 0.72, 0.98), roughness=0.14, metallic=0.35, coat=0.70, subsurface=0.0, emission=(0.10, 0.76, 1.0), emission_strength=0.55)
    inner_mat = make_mat("BinoInner", (0.02, 0.04, 0.08), roughness=0.22, metallic=0.35, coat=0.5, subsurface=0.0)

    for side in (-1, 1):
        cx = side * 0.56
        cz = 0.08
        # Outer dark barrel rings (hollow so eyes show cleanly!)
        add_torus(f"BarrelOuter_{side}", (cx, -0.10, cz), (math.radians(90), 0, 0), 0.44, 0.13, body_mat)
        add_torus(f"BarrelBack_{side}", (cx, 0.12, cz), (math.radians(90), 0, 0), 0.41, 0.12, inner_mat)
        # Bright sky-cyan front rim
        add_torus(f"CyanRim_{side}", (cx, -0.22, cz), (math.radians(90), 0, 0), 0.43, 0.055, ring_mat)
    # Central bridge + focus wheel
    add_capsule("Bridge", (-0.25, -0.05, 0.10), (0.25, -0.05, 0.10), 0.12, 0.12, body_mat)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.10, depth=0.22, location=(0, -0.10, 0.24), rotation=(math.radians(90), 0, 0))
    wheel = bpy.context.active_object
    wheel.data.materials.append(ring_mat)
    for p in wheel.data.polygons:
        p.use_smooth = True
    render_to("face-binoculars")


def build_mochi_headphones():
    clear_scene()
    setup_render(exposure=-0.05, world_strength=0.52)
    setup_studio_lights(rim_color=(0.82, 0.45, 1.0), rim_energy=130)
    head_mat = make_mat("Clay_Music", (0.95, 0.95, 1.0), roughness=0.26, coat=0.25, subsurface=0.40)
    band_mat = make_mat("Headband", (0.42, 0.18, 0.96), roughness=0.16, metallic=0.18, coat=0.75, subsurface=0.0)
    cup_cyan = make_mat("CupCyan", (0.04, 0.78, 0.98), roughness=0.14, metallic=0.15, coat=0.80, subsurface=0.0, emission=(0.04, 0.78, 0.98), emission_strength=0.35)
    cup_pink = make_mat("CupPink", (0.98, 0.12, 0.68), roughness=0.14, metallic=0.15, coat=0.80, subsurface=0.0, emission=(0.98, 0.12, 0.68), emission_strength=0.35)
    cushion_mat = make_mat("Cushion", (0.92, 0.95, 1.0), roughness=0.32, coat=0.18, subsurface=0.15)

    add_sphere("MochiHead", loc=(0, 0, -0.02), scale=(1.16, 0.98, 1.04), mat=head_mat, subsurf=2)

    # Tightly-hugging headband arch over top of head
    bpy.ops.curve.primitive_bezier_curve_add(location=(0, 0, 0))
    curve_obj = bpy.context.active_object
    curve_obj.data.dimensions = "3D"
    curve_obj.data.bevel_depth = 0.115
    curve_obj.data.bevel_resolution = 8
    pts = curve_obj.data.splines[0].bezier_points
    pts.add(1)  # total 3 points
    pts[0].co = (-1.18, -0.02, 0.12)
    pts[0].handle_left = (-1.22, -0.02, -0.25)
    pts[0].handle_right = (-1.15, -0.02, 0.75)
    pts[1].co = (0.0, -0.02, 1.15)
    pts[1].handle_left = (-0.65, -0.02, 1.15)
    pts[1].handle_right = (0.65, -0.02, 1.15)
    pts[2].co = (1.18, -0.02, 0.12)
    pts[2].handle_left = (1.15, -0.02, 0.75)
    pts[2].handle_right = (1.22, -0.02, -0.25)
    curve_obj.data.materials.append(band_mat)

    # Left & Right ear-cups
    add_sphere("CushionL", loc=(-1.12, -0.02, 0.02), scale=(0.16, 0.38, 0.42), mat=cushion_mat, subsurf=2)
    add_sphere("CupL", loc=(-1.25, -0.02, 0.02), scale=(0.22, 0.36, 0.40), mat=cup_cyan, subsurf=2)
    add_torus("RingL", (-1.33, -0.02, 0.02), (0, math.radians(90), 0), 0.25, 0.045, cup_pink)

    add_sphere("CushionR", loc=(1.12, -0.02, 0.02), scale=(0.16, 0.38, 0.42), mat=cushion_mat, subsurf=2)
    add_sphere("CupR", loc=(1.25, -0.02, 0.02), scale=(0.22, 0.36, 0.40), mat=cup_pink, subsurf=2)
    add_torus("RingR", (1.33, -0.02, 0.02), (0, math.radians(90), 0), 0.25, 0.045, cup_cyan)

    render_to("mochi-headphones")


# Helper to create a 4-point star sparkle
def add_sparkle(name, loc, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=1.0, location=loc)
    s1 = bpy.context.active_object
    s1.name = name + "_v"
    s1.scale = (scale * 0.26, scale * 0.18, scale * 1.1)
    s1.data.materials.append(mat)
    smooth_subsurf(s1, 1)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=1.0, location=loc)
    s2 = bpy.context.active_object
    s2.name = name + "_h"
    s2.scale = (scale * 1.1, scale * 0.18, scale * 0.26)
    s2.data.materials.append(mat)
    smooth_subsurf(s2, 1)


def build_arm_thumbs_up():
    clear_scene()
    setup_render(exposure=-0.05, world_strength=0.52)
    setup_studio_lights(rim_color=(1.0, 0.82, 0.25), rim_energy=125)
    hand_mat = make_mat("WhiteClayHand", (0.98, 0.97, 0.95), roughness=0.22, coat=0.28, subsurface=0.42)
    spark_mat = make_mat("GoldSpark", (1.0, 0.72, 0.05), roughness=0.12, metallic=0.25, coat=0.6, emission=(1.0, 0.72, 0.05), emission_strength=2.2)

    # Plump rounded palm
    add_sphere("Palm", loc=(0.05, 0.0, -0.24), scale=(0.56, 0.42, 0.56), rot=(0, -0.1, 0), mat=hand_mat, subsurf=2)
    # 4 curled plump fingers stacked neatly on front-left
    for i, z in enumerate([0.08, -0.14, -0.36, -0.56]):
        w = 0.42 - abs(i - 1.2) * 0.03
        add_capsule(f"Finger_{i}", (-0.42, -0.30, z), (0.04, -0.34, z), w * 0.32, w * 0.28, hand_mat)
    # Upright plump thumb
    add_capsule("Thumb", (-0.06, -0.08, 0.16), (-0.14, -0.10, 0.92), 0.24, 0.20, hand_mat)
    # Golden 4-point sparkles
    add_sparkle("Spark1", (-0.64, -0.20, 0.96), 0.24, spark_mat)
    add_sparkle("Spark2", (0.56, -0.20, 0.78), 0.17, spark_mat)
    render_to("arm-thumbs-up")


def build_arm_magnifying_glass():
    clear_scene()
    setup_render(exposure=-0.06, world_strength=0.50)
    setup_studio_lights(rim_color=(0.30, 0.82, 1.0), rim_energy=120)
    hand_mat = make_mat("PeachClayHand", (0.98, 0.72, 0.58), roughness=0.24, coat=0.22, subsurface=0.45)
    silver_mat = make_mat("SilverRim", (0.82, 0.88, 0.95), roughness=0.14, metallic=0.88, coat=0.6)
    handle_mat = make_mat("DarkHandle", (0.14, 0.18, 0.24), roughness=0.28, metallic=0.2, coat=0.35)
    glass_mat = make_mat("LensGlass", (0.55, 0.86, 1.0), roughness=0.06, metallic=0.05, coat=0.95, subsurface=0.0, alpha=0.30, emission=(0.45, 0.82, 1.0), emission_strength=0.18)

    # Magnifying glass tilted slightly left
    piv = bpy.data.objects.new("MagPivot", None)
    bpy.context.scene.collection.objects.link(piv)
    piv.rotation_euler = (0, math.radians(-18), 0)

    rim = add_torus("MagRim", (-0.08, -0.05, 0.42), (math.radians(90), 0, 0), 0.62, 0.085, silver_mat)
    rim.parent = piv
    bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=0.56, depth=0.04, location=(-0.08, -0.05, 0.42), rotation=(math.radians(90), 0, 0))
    lens = bpy.context.active_object
    lens.data.materials.append(glass_mat)
    lens.parent = piv

    # Handle
    for obj in add_capsule("MagHandle", (-0.08, -0.05, -0.22), (-0.08, -0.05, -1.02), 0.11, 0.13, handle_mat):
        obj.parent = piv

    # Cute chubby hand gripping the handle
    h_palm = add_sphere("HandPalm", loc=(0.18, -0.02, -0.62), scale=(0.36, 0.34, 0.34), mat=hand_mat, subsurf=2)
    h_palm.parent = piv
    for i, z in enumerate([-0.42, -0.58, -0.74]):
        for obj in add_capsule(f"HFinger_{i}", (-0.18, -0.22, z), (0.10, -0.20, z), 0.10, 0.10, hand_mat):
            obj.parent = piv

    render_to("arm-magnifying-glass")


def build_arm_glowstick():
    clear_scene()
    setup_render(exposure=-0.10, world_strength=0.45)
    setup_studio_lights(rim_color=(0.95, 0.25, 0.95), rim_energy=125)
    hand_mat = make_mat("WhiteClayHand", (0.97, 0.96, 0.98), roughness=0.22, coat=0.28, subsurface=0.42)
    grip_mat = make_mat("StickGrip", (0.12, 0.15, 0.22), roughness=0.26, metallic=0.25, coat=0.45)
    mag_mat = make_mat("GlowMagenta", (1.0, 0.08, 0.78), roughness=0.12, coat=0.7, subsurface=0.1, emission=(1.0, 0.08, 0.78), emission_strength=2.6)
    cyn_mat = make_mat("GlowCyan", (0.04, 0.86, 1.0), roughness=0.12, coat=0.7, subsurface=0.1, emission=(0.04, 0.86, 1.0), emission_strength=2.6)

    piv = bpy.data.objects.new("GlowPivot", None)
    bpy.context.scene.collection.objects.link(piv)
    piv.rotation_euler = (0, math.radians(14), 0)

    # Top glowing magenta half
    for obj in add_capsule("GlowTop", (0.0, 0.0, 0.48), (0.0, 0.0, 1.02), 0.17, 0.17, mag_mat):
        obj.parent = piv
    # Bottom glowing cyan half
    for obj in add_capsule("GlowBot", (0.0, 0.0, -0.10), (0.0, 0.0, 0.44), 0.17, 0.17, cyn_mat):
        obj.parent = piv
    # Handle
    for obj in add_capsule("Grip", (0.0, 0.0, -0.96), (0.0, 0.0, -0.18), 0.15, 0.16, grip_mat):
        obj.parent = piv

    # White clay hand gripping handle
    palm = add_sphere("Palm", loc=(0.18, 0.02, -0.58), scale=(0.36, 0.34, 0.36), mat=hand_mat, subsurf=2)
    palm.parent = piv
    for i, z in enumerate([-0.34, -0.52, -0.70, -0.86]):
        for obj in add_capsule(f"GF_{i}", (-0.20, -0.22, z), (0.12, -0.20, z), 0.10, 0.10, hand_mat):
            obj.parent = piv

    render_to("arm-glowstick")


def build_arm_bonk_stop():
    clear_scene()
    setup_render(exposure=-0.08, world_strength=0.48)
    setup_studio_lights(rim_color=(1.0, 0.20, 0.20), rim_energy=115)
    hand_mat = make_mat("PeachClayHand", (0.98, 0.72, 0.58), roughness=0.24, coat=0.22, subsurface=0.45)
    red_mat = make_mat("StopRed", (0.85, 0.04, 0.08), roughness=0.18, coat=0.55, subsurface=0.0, emission=(0.75, 0.03, 0.06), emission_strength=0.35)
    white_mat = make_mat("StopWhite", (1.0, 1.0, 1.0), roughness=0.18, coat=0.35, subsurface=0.0, emission=(1.0, 1.0, 1.0), emission_strength=0.55)
    pole_mat = make_mat("SilverPole", (0.76, 0.80, 0.86), roughness=0.20, metallic=0.80, coat=0.5)

    piv = bpy.data.objects.new("StopPivot", None)
    bpy.context.scene.collection.objects.link(piv)
    piv.rotation_euler = (0, math.radians(-8), 0)

    # Red octagon board
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.78, depth=0.14, location=(0.0, 0.0, 0.44), rotation=(math.radians(90), math.radians(22.5), 0))
    sign = bpy.context.active_object
    sign.data.materials.append(red_mat)
    sign.parent = piv

    # Crisp white inner octagonal border
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.68, depth=0.15, location=(0.0, -0.006, 0.44), rotation=(math.radians(90), math.radians(22.5), 0))
    wboard = bpy.context.active_object
    wboard.data.materials.append(white_mat)
    wboard.parent = piv

    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.62, depth=0.16, location=(0.0, -0.012, 0.44), rotation=(math.radians(90), math.radians(22.5), 0))
    inner_red = bpy.context.active_object
    inner_red.data.materials.append(red_mat)
    inner_red.parent = piv

    # Real 3D white "STOP" text
    bpy.ops.object.text_add(location=(0.0, -0.095, 0.34), rotation=(math.radians(90), 0, 0))
    txt = bpy.context.active_object
    txt.data.body = "STOP"
    txt.data.align_x = "CENTER"
    txt.data.size = 0.42
    txt.data.extrude = 0.03
    txt.data.bevel_depth = 0.008
    txt.data.space_character = 0.94
    txt.data.materials.append(white_mat)
    txt.parent = piv

    # Silver pole
    for obj in add_capsule("Pole", (0.0, 0.04, -1.04), (0.0, 0.04, -0.22), 0.08, 0.08, pole_mat):
        obj.parent = piv

    # Cute chubby peach hand gripping pole
    palm = add_sphere("Palm", loc=(0.14, -0.02, -0.68), scale=(0.35, 0.33, 0.35), mat=hand_mat, subsurf=2)
    palm.parent = piv
    for i, z in enumerate([-0.48, -0.64, -0.80, -0.94]):
        for obj in add_capsule(f"SF_{i}", (-0.18, -0.20, z), (0.10, -0.18, z), 0.10, 0.10, hand_mat):
            obj.parent = piv

    render_to("arm-bonk-stop")


def build_arm_wave_hello():
    clear_scene()
    setup_render(exposure=-0.05, world_strength=0.52)
    setup_studio_lights(rim_color=(0.70, 0.42, 1.0), rim_energy=115)
    hand_mat = make_mat("WhiteClayHand", (0.98, 0.97, 0.99), roughness=0.22, coat=0.28, subsurface=0.42)

    piv = bpy.data.objects.new("WavePivot", None)
    bpy.context.scene.collection.objects.link(piv)
    piv.rotation_euler = (0, math.radians(12), 0)

    palm = add_sphere("Palm", loc=(0.0, 0.0, -0.32), scale=(0.50, 0.30, 0.54), mat=hand_mat, subsurf=2)
    palm.parent = piv

    fingers = [
        ((-0.34, 0, 0.06), (-0.54, 0, 0.62), 0.135),
        ((-0.12, 0, 0.16), (-0.18, 0, 0.88), 0.145),
        ((0.12, 0, 0.16), (0.18, 0, 0.92), 0.145),
        ((0.34, 0, 0.06), (0.50, 0, 0.68), 0.135),
        ((-0.44, -0.04, -0.30), (-0.82, -0.06, 0.08), 0.155),
    ]
    for i, (p1, p2, r) in enumerate(fingers):
        for obj in add_capsule(f"WF_{i}", p1, p2, r, r * 0.9, hand_mat):
            obj.parent = piv

    render_to("arm-wave-hello")


def build_arm_boba_tea():
    clear_scene()
    setup_render(exposure=-0.06, world_strength=0.50)
    setup_studio_lights(rim_color=(0.24, 0.90, 0.56), rim_energy=120)
    hand_mat = make_mat("WhiteClayHand", (0.98, 0.98, 0.97), roughness=0.22, coat=0.28, subsurface=0.42)
    tea_mat = make_mat("MilkTea", (0.68, 0.40, 0.18), roughness=0.22, coat=0.35, subsurface=0.30)
    cup_mat = make_mat("ClearCup", (0.92, 0.96, 1.0), roughness=0.08, coat=0.90, subsurface=0.0, alpha=0.24)
    pearl_mat = make_mat("BobaPearl", (0.04, 0.02, 0.01), roughness=0.14, coat=0.85, subsurface=0.0)
    straw_mat = make_mat("LavenderStraw", (0.62, 0.38, 0.96), roughness=0.18, coat=0.5, subsurface=0.1)

    piv = bpy.data.objects.new("BobaPivot", None)
    bpy.context.scene.collection.objects.link(piv)
    piv.rotation_euler = (0, math.radians(6), 0)

    # Creamy milk tea core
    bpy.ops.mesh.primitive_cone_add(vertices=36, radius1=0.38, radius2=0.52, depth=1.18, location=(0, 0, -0.14))
    tea = bpy.context.active_object
    tea.data.materials.append(tea_mat)
    for p in tea.data.polygons:
        p.use_smooth = True
    tea.parent = piv

    # Clear plastic cup + rim + dome lid
    bpy.ops.mesh.primitive_cone_add(vertices=36, radius1=0.41, radius2=0.56, depth=1.32, location=(0, 0, -0.08))
    cup = bpy.context.active_object
    cup.data.materials.append(cup_mat)
    for p in cup.data.polygons:
        p.use_smooth = True
    cup.parent = piv

    lid = add_torus("LidRim", (0, 0, 0.58), (0, 0, 0), 0.55, 0.045, cup_mat)
    lid.parent = piv

    # Tapioca pearls at bottom
    pearl_locs = [
        (-0.20, -0.26, -0.62), (0.0, -0.32, -0.64), (0.20, -0.24, -0.60),
        (-0.12, -0.28, -0.48), (0.14, -0.28, -0.46), (-0.24, -0.18, -0.52),
        (0.24, -0.16, -0.50), (0.02, -0.26, -0.55),
    ]
    for i, loc in enumerate(pearl_locs):
        b = add_sphere(f"Boba_{i}", loc=loc, scale=(0.095, 0.095, 0.095), mat=pearl_mat, subsurf=1)
        b.parent = piv

    # Lavender straw angled out top
    for obj in add_capsule("Straw", (0.06, -0.04, 0.25), (0.24, -0.04, 1.14), 0.065, 0.065, straw_mat):
        obj.parent = piv

    # White clay hand gripping right side of cup
    palm = add_sphere("Hand", loc=(0.56, -0.04, -0.16), scale=(0.28, 0.28, 0.34), mat=hand_mat, subsurf=2)
    palm.parent = piv
    for i, z in enumerate([0.04, -0.12, -0.28]):
        for obj in add_capsule(f"BF_{i}", (0.28, -0.42, z), (0.54, -0.28, z), 0.085, 0.085, hand_mat):
            obj.parent = piv

    render_to("arm-boba-tea")


if __name__ == "__main__":
    build_mochi_base("mochi-base-warm", (1.0, 0.95, 0.84), (1.0, 0.84, 0.42))
    build_mochi_base("mochi-base-angry", (1.0, 0.93, 0.90), (1.0, 0.34, 0.32))
    build_mochi_base("mochi-base-curious", (0.97, 0.95, 1.0), (0.72, 0.46, 1.0))
    build_mochi_base("mochi-base-mint", (0.95, 1.0, 0.96), (0.28, 0.95, 0.65))
    build_mochi_patrol_bino()
    build_face_binoculars()
    build_mochi_headphones()
    build_arm_thumbs_up()
    build_arm_magnifying_glass()
    build_arm_glowstick()
    build_arm_bonk_stop()
    build_arm_wave_hello()
    build_arm_boba_tea()
    print("ALL 13 V1.2.23 PIXAR-3D ASSETS RENDERED SUCCESSFULLY!")
