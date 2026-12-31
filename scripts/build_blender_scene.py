import bpy
import bmesh
import math
import os
import random
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_PATH = os.path.join(ROOT, 'assets', 'blender', 'astral-sanctum.blend')
GLB_PATH = os.path.join(ROOT, 'public', 'models', 'astral-sanctum.glb')
random.seed(23)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for material in list(bpy.data.materials):
    bpy.data.materials.remove(material)

scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version = 0


def linear(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def material(name, color, roughness=0.8, metallic=0.0, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = [linear(int(color[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission:
        socket = bsdf.inputs.get('Emission Color') or bsdf.inputs.get('Emission')
        socket.default_value = (*rgb, 1)
        bsdf.inputs['Emission Strength'].default_value = emission
    mat.diffuse_color = (*rgb, 1)
    mat.use_backface_culling = name != 'Banner cloth'
    return mat


stone = [material(f'Sandstone {i + 1}', c) for i, c in enumerate(['9B886F', 'A18E74', '8F7D68', 'AA9476', '96836D'])]
trim = material('Ivory limestone', 'CBB28B', 0.72)
dark = material('Basalt foundation', '3D4149', 0.92)
bronze = material('Aged bronze', '9D6A35', 0.34, 0.82)
gold = material('Celestial gold', 'E2B96C', 0.25, 0.78)
iron = material('Forged iron', '292D34', 0.44, 0.82)
carpet = material('Wine velvet', '581F34', 0.96)
cloth = material('Banner cloth', '762B43', 0.92)
coal = material('Living embers', 'FF6A24', 0.65, 0.0, 1.2)
cyan = material('Astral cyan', '66E7DD', 0.22, 0.12, 1.65)
core_mat = material('Astral heart', 'FFE6A0', 0.18, 0.1, 2.8)


def xyz(p):
    return (p[0], -p[2], p[1])


def assign(obj, mat):
    obj.data.materials.append(mat)
    return obj


def bevel(obj, amount=0.035, segments=2):
    if amount:
        mod = obj.modifiers.new('Hand-worn edges', 'BEVEL')
        mod.width = amount
        mod.segments = segments
        mod = obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
    return obj


def box(name, pos, size, mat, edge=0.035, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(pos))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (size[0], size[2], size[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.z = rot_z
    assign(obj, mat)
    return bevel(obj, edge)


def cylinder(name, pos, radius, height, mat, vertices=16, edge=0.02, radius_top=None):
    if radius_top is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=xyz(pos))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=radius, radius2=radius_top, depth=height, location=xyz(pos))
    obj = bpy.context.object
    obj.name = name
    assign(obj, mat)
    return bevel(obj, edge)


def torus(name, pos, radius, tube, mat, rotation=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=tube, major_segments=48, minor_segments=8, location=xyz(pos))
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = rotation
    assign(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def ico(name, pos, radius, mat, scale=(1, 1, 1), parent=None, subdivisions=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=radius, location=xyz(pos))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (scale[0], scale[2], scale[1])
    assign(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def mesh_object(name, vertices, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([xyz(v) for v in vertices], [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    assign(obj, mat)
    return obj


def fluted_column(name, x, z, height, broken=False):
    segments = 24
    vertices = []
    for row in range(2):
        for i in range(segments):
            angle = i / segments * math.tau
            radius = 0.46 if i % 2 else 0.53
            chip = random.uniform(-0.34, 0.12) if broken and row else 0
            vertices.append((x + math.cos(angle) * radius, 0.42 + row * (height - 0.42) + chip, z + math.sin(angle) * radius))
    faces = [(i, (i + 1) % segments, (i + 1) % segments + segments, i + segments) for i in range(segments)]
    faces.extend([tuple(reversed(range(segments))), tuple(range(segments, segments * 2))])
    obj = mesh_object(name, vertices, faces, random.choice(stone))
    bevel(obj, 0.018, 1)
    box(f'{name} plinth', (x, 0.2, z), (1.4, 0.4, 1.4), trim, 0.06)
    box(f'{name} foot', (x, 0.48, z), (1.12, 0.18, 1.12), stone[1], 0.035)
    cylinder(f'{name} bronze foot ring', (x, 0.67, z), 0.565, 0.08, bronze, 24, 0.01)
    if not broken:
        box(f'{name} capital', (x, height + 0.18, z), (1.45, 0.36, 1.45), trim, 0.055)
        box(f'{name} abacus', (x, height + 0.43, z), (1.65, 0.16, 1.65), stone[1], 0.025)
        cylinder(f'{name} neck ring', (x, height - 0.05, z), 0.57, 0.12, bronze, 24, 0.01)


def arch_wedge(name, a0, a1, center_y, z, mat):
    inner = 1.88
    outer = 2.67
    vertices = []
    for depth in (-0.58, 0.58):
        for radius, angle in ((inner, a0), (inner, a1), (outer, a1), (outer, a0)):
            vertices.append((math.cos(angle) * radius, center_y + math.sin(angle) * radius, z + depth))
    faces = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    return bevel(mesh_object(name, vertices, faces, mat), 0.035, 2)


def lathe(name, pos, profile, mat, segments=16):
    vertices = []
    for radius, height in profile:
        for i in range(segments):
            a = i / segments * math.tau
            vertices.append((pos[0] + math.cos(a) * radius, pos[1] + height, pos[2] + math.sin(a) * radius))
    faces = []
    for row in range(len(profile) - 1):
        for i in range(segments):
            n = (i + 1) % segments
            faces.append((row * segments + i, row * segments + n, (row + 1) * segments + n, (row + 1) * segments + i))
    return mesh_object(name, vertices, faces, mat)


def banner(index, x, y, z, width=1.18, height=2.45):
    cols = 6
    rows = 14
    vertices = []
    for row in range(rows + 1):
        v = row / rows
        for col in range(cols + 1):
            u = col / cols
            rag = (0.12 + 0.15 * math.sin(col * 2.7)) * v ** 10
            vertices.append((x + (u - 0.5) * width, y + (0.5 - v) * height + rag, z + 0.07 * math.sin(u * math.pi * 2) * v))
    faces = []
    for row in range(rows):
        for col in range(cols):
            a = row * (cols + 1) + col
            faces.append((a, a + 1, a + cols + 2, a + cols + 1))
    obj = mesh_object(f'BannerCloth_{index}', vertices, faces, cloth)
    obj.data.materials.append(gold)
    for poly in obj.data.polygons:
        row = poly.index // cols
        col = poly.index % cols
        border = col in (0, cols - 1) or row == 1
        emblem = 4 <= row <= 9 and abs(col - 2.5) + abs(row - 6.5) * 0.55 < 2.0
        if border or emblem:
            poly.material_index = 1
    return obj


box('Floating basalt foundation', (0, -3.25, -1), (14.6, 4.9, 14.6), dark, 0.14)
box('Lower sanctuary step', (0, -0.9, -1), (13.8, 0.65, 13.6), stone[2], 0.09)
box('Upper sanctuary step', (0, -0.39, -1), (12.8, 0.5, 12.8), trim, 0.055)
for i in range(4):
    box(f'Front stair {i}', (0, -0.72 - i * 0.26, 5.55 + i * 0.52), (7.4 + i * 0.55, 0.26, 0.75), stone[(i + 1) % len(stone)], 0.04)
for ix in range(-6, 6):
    for iz in range(-7, 6):
        x = ix + 0.5
        z = iz + 0.5
        box(f'Hand-cut floor tile {ix}:{iz}', (x, -0.035 + random.uniform(-0.008, 0.008), z), (0.965, 0.12, 0.965), random.choice(stone), 0.025)
for side in (-1, 1):
    box('Long bronze floor inlay', (side * 5.72, 0.045, -1), (0.075, 0.025, 11.8), bronze, 0.005)
    box('Sanctuary edge stone', (side * 6.15, 0.08, -1), (0.32, 0.22, 12.15), trim, 0.035)

box('Velvet ceremonial runner', (0, 0.042, -0.35), (9.6, 0.035, 2.65), carpet, 0.012)
for z in (-1.58, 0.88):
    box('Runner gold border', (0, 0.066, z), (9.45, 0.018, 0.07), gold, 0.003)
for x in (-4.45, 4.45):
    box('Runner end border', (x, 0.066, -0.35), (0.07, 0.018, 2.48), gold, 0.003)
for i in range(28):
    for z in (-1.72, 1.02):
        cylinder('Runner tassel', (-4.35 + i * 0.32, 0.065, z), 0.014, 0.18, gold, 6, 0)
for radius in (1.18, 1.52):
    torus('Bronze astral compass', (0, 0.09, -0.35), radius, 0.027, bronze)
for i in range(8):
    a = i / 8 * math.tau
    box('Compass ray', (math.cos(a) * 0.72, 0.087, -0.35 + math.sin(a) * 0.72), (1.25, 0.022, 0.055), gold, 0.003, -a)
ico('Compass center crystal', (0, 0.105, -0.35), 0.28, bronze, (1, 0.08, 1), subdivisions=1)

for side in (-1, 1):
    box('Great arch pier', (side * 2.28, 1.68, -8.2), (0.88, 3.36, 1.18), stone[1], 0.065)
    box('Great arch pier foot', (side * 2.28, 0.18, -8.2), (1.32, 0.36, 1.52), trim, 0.055)
    box('Great arch impost', (side * 2.28, 3.36, -8.2), (1.28, 0.28, 1.48), trim, 0.04)
    box('Arch bronze upright', (side * 1.89, 1.73, -7.57), (0.065, 2.82, 0.035), bronze, 0.008)
for i in range(13):
    if i in (2, 3, 6):
        continue
    a0 = i / 13 * math.pi + 0.008
    a1 = (i + 1) / 13 * math.pi - 0.008
    arch_wedge(f'Individual arch voussoir {i}', a0, a1, 3.42, -8.2, trim if i % 3 == 0 else stone[i % len(stone)])
arch_wedge('Crowned keystone', math.pi * 0.465, math.pi * 0.535, 3.42, -8.2, gold)

column_specs = [(-6.35, -8.25, 7.5, False), (6.35, -8.25, 7.5, False), (-6.7, -3.25, 7.5, False), (6.7, -3.25, 3.5, True), (-7.0, 2.0, 3.3, True), (7.0, 2.0, 7.5, False)]
for i, (x, z, height, broken) in enumerate(column_specs):
    fluted_column(f'Fluted column {i}', x, z, height, broken)
for side in (-1, 1):
    box('Rear colonnade lintel', (side * 6.35, 8.22, -8.25), (1.6, 0.62, 5.7), stone[2], 0.075)
    for i in range(4):
        x = side * (3.45 + i * 0.82)
        cylinder('Rear stone baluster', (x, 0.48, -7.15), 0.13, 0.84, trim, 10, 0.02)
    box('Rear stone handrail', (side * 4.65, 0.94, -7.15), (3.65, 0.18, 0.38), trim, 0.035)

brazier_positions = [(-5.35, -4.6), (5.35, -4.6), (-5.65, 1.8), (5.65, 1.8)]
for i, (x, z) in enumerate(brazier_positions):
    box(f'Brazier {i} plinth', (x, 0.44, z), (0.9, 0.88, 0.9), stone[(i + 1) % len(stone)], 0.065)
    box(f'Brazier {i} cap', (x, 0.96, z), (1.08, 0.16, 1.08), trim, 0.035)
    cylinder(f'Brazier {i} stem', (x, 1.15, z), 0.17, 0.36, bronze, 12, 0.015)
    lathe(f'Brazier {i} hammered bowl', (x, 1.12, z), [(0.16, 0), (0.27, 0.12), (0.47, 0.34), (0.46, 0.42), (0.38, 0.42), (0.31, 0.2)], iron)
    torus(f'Brazier {i} gilded lip', (x, 1.53, z), 0.445, 0.035, bronze)
    for j in range(7):
        a = j / 7 * math.tau
        ico('Glowing coal', (x + math.cos(a) * 0.23, 1.47 + random.uniform(-0.025, 0.025), z + math.sin(a) * 0.23), 0.11, coal, subdivisions=1)

for i, (x, y, z) in enumerate([(-3.55, 4.0, -7.61), (3.55, 4.0, -7.61), (-6.28, 3.6, -3.0), (6.28, 3.6, -3.0)]):
    rod = cylinder(f'Banner {i} crossbar', (x, y + 1.32, z), 0.035, 1.42, bronze, 10, 0.008)
    rod.rotation_euler.y = math.pi / 2
    for side in (-1, 1):
        ico('Banner finial', (x + side * 0.74, y + 1.32, z), 0.09, gold, subdivisions=1)
    banner(i, x, y, z)

for side in (-1, 1):
    box('Sentinel pedestal', (side * 4.35, 0.52, -6.65), (0.9, 1.04, 0.9), dark, 0.06)
    box('Sentinel pedestal cap', (side * 4.35, 1.08, -6.65), (1.08, 0.14, 1.08), bronze, 0.025)
    ico('Sentinel floating crystal', (side * 4.35, 1.82, -6.65), 0.43, cyan, (0.68, 1.6, 0.68), subdivisions=1)
    torus('Sentinel bronze orbit', (side * 4.35, 1.82, -6.65), 0.63, 0.026, bronze, (math.pi / 2, 0, 0))

for i in range(22):
    side = -1 if i % 2 else 1
    x = side * random.uniform(5.6, 7.6)
    z = random.uniform(-7.8, 4.5)
    ico('Fallen masonry', (x, random.uniform(0.08, 0.25), z), random.uniform(0.18, 0.46), random.choice(stone), (1.3, 0.65, 0.9), subdivisions=1)
for x, z in [(-5.8, 3.8), (5.55, -6.05)]:
    drum = cylinder('Fallen fluted drum', (x, 0.45, z), 0.46, 1.4, stone[2], 12, 0.04)
    drum.rotation_euler.x = math.pi / 2

armillary = bpy.data.objects.new('AstralArmillary', None)
bpy.context.collection.objects.link(armillary)
armillary.location = xyz((0, 4.75, -8.1))
ring_a = torus('AstralRingA', (0, 0, 0), 1.05, 0.048, gold, (math.pi / 2, 0, 0), armillary)
ring_b = torus('AstralRingB', (0, 0, 0), 0.82, 0.035, bronze, (math.pi / 2, 0.75, 0.25), armillary)
ring_c = torus('AstralRingC', (0, 0, 0), 0.63, 0.022, cyan, (0.35, 0.25, 0.8), armillary)
ico('AstralCore', (0, 0, 0), 0.29, core_mat, (0.8, 1.35, 0.8), armillary, 2)
for i in range(8):
    a = i / 8 * math.tau
    ico('AstralRingStar', (math.cos(a) * 1.05, math.sin(a) * 1.05, 0), 0.075, cyan, parent=armillary, subdivisions=1)

for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH' or obj.parent is not None or obj.name.startswith('BannerCloth_'):
        continue
    bpy.context.view_layer.objects.active = obj
    for modifier in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=modifier.name)
static = [obj for obj in scene.objects if obj.type == 'MESH' and obj.parent is None and not obj.name.startswith('BannerCloth_')]
bpy.ops.object.select_all(action='DESELECT')
for obj in static:
    obj.select_set(True)
bpy.context.view_layer.objects.active = static[0]
bpy.ops.object.join()
bpy.context.object.name = 'TempleArchitecture'

bpy.ops.object.camera_add(location=xyz((8.8, 7.1, 16.8)))
camera = bpy.context.object
camera.name = 'Sanctum preview camera'
target = bpy.data.objects.new('Camera focus', None)
bpy.context.collection.objects.link(target)
target.location = xyz((0, 1.2, -1.8))
constraint = camera.constraints.new('TRACK_TO')
constraint.target = target
constraint.track_axis = 'TRACK_NEGATIVE_Z'
constraint.up_axis = 'UP_Y'
scene.camera = camera
bpy.ops.object.light_add(type='AREA', location=xyz((-6, 10, 3)))
key = bpy.context.object
key.name = 'Preview golden key'
key.data.energy = 1700
key.data.shape = 'DISK'
key.data.size = 8
key.rotation_euler = (Vector(xyz((0, 0, -2))) - key.location).to_track_quat('-Z', 'Y').to_euler()
scene.world.color = (0.12, 0.15, 0.22)
scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'

bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.object.select_all(action='DESELECT')
for obj in scene.objects:
    if obj.type == 'MESH' or obj == armillary:
        obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=GLB_PATH, export_format='GLB', use_selection=True, export_apply=True, export_animations=False, export_cameras=False, export_lights=False)
print(f'BLENDER_SCENE={BLEND_PATH}')
print(f'GLB_MODEL={GLB_PATH}')
print(f'STATIC_MESHES={len(static)}')
