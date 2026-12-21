"""Read the authored Blender 2.79 gate studies, with auto-execution disabled.

Write native-scale mesh assets and frame-sampled positions into the Web project.
Run with Blender --background --factory-startup --disable-autoexec --python
scripts/vendor-blender-gates.py -- [--check].
"""
import argparse
import hashlib
import json
import math
import os
import re
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def web(value):
    return [float(value.x), float(value.z), float(-value.y)]


def canonical(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':')) + '\n').encode('utf8')


def hash_file(path):
    with open(path, 'rb') as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def publish(relative, value, check):
    path = os.path.join(ROOT, relative)
    data = canonical(value)
    if check:
        with open(path, 'rb') as handle:
            assert handle.read().replace(b'\r\n', b'\n') == data, relative
    else:
        with open(path, 'wb') as handle:
            handle.write(data)


def material_record(material):
    if material is None:
        return {'name': 'Unassigned', 'color': [.8, .8, .8, 1]}
    assert not any(slot and slot.texture and slot.use_map_color_diffuse
                   for slot in material.texture_slots), material.name + ' needs its original texture'
    return {
        'name': material.name,
        'color': list(material.diffuse_color) + [float(material.alpha if material.use_transparency else 1)],
        'sourceDiffuseIntensity': float(material.diffuse_intensity),
        'sourceSpecular': list(material.specular_color),
        'sourceHardness': int(material.specular_hardness),
    }


def export_mesh(obj, scene, check):
    # Bake only the authored rotation/scale into the asset. Keep the source
    # pivot translation separate so animation and Studio edits share it.
    basis = obj.matrix_world.to_3x3()
    normal_basis = basis.inverted().transposed()
    evaluated = obj.to_mesh(scene, True, 'RENDER')
    evaluated.calc_normals_split()
    materials = [material_record(material) for material in evaluated.materials] or [material_record(None)]
    positions, normals, indices, groups = [], [], [], []
    vertices = {}
    for material_index in range(len(materials)):
        start = len(indices)
        for polygon in evaluated.polygons:
            if min(polygon.material_index, len(materials) - 1) != material_index:
                continue
            loops = list(polygon.loop_indices)
            for i in range(1, len(loops) - 1):
                triangle = [loops[0], loops[i], loops[i + 1]]
                if basis.determinant() < 0:
                    triangle[1], triangle[2] = triangle[2], triangle[1]
                for loop_index in triangle:
                    loop = evaluated.loops[loop_index]
                    position = web(basis * evaluated.vertices[loop.vertex_index].co)
                    normal = web((normal_basis * loop.normal).normalized())
                    key = tuple(position + normal)
                    if key not in vertices:
                        vertices[key] = len(positions) // 3
                        positions.extend(position)
                        normals.extend(normal)
                    indices.append(vertices[key])
        if len(indices) > start:
            groups.append({'start': start, 'count': len(indices) - start, 'materialIndex': material_index})
    bpy.data.meshes.remove(evaluated)
    # No fit bounds: coordinates are already Web-native around the actual pivot.
    payload = {'meshes': [{
        'name': obj.name, 'positions': positions, 'normals': normals,
        'indices': indices, 'groups': groups, 'materials': materials,
    }]}
    digest = hashlib.sha256(canonical(payload)).hexdigest()
    url = '/assets/ports/blender-gate-' + re.sub(r'[^a-z0-9]+', '-', obj.name.lower()) + '-' + digest[:12] + '.json'
    publish('public' + url, payload, check)
    return {
        'name': obj.name, 'url': url, 'sha256': digest,
        'position': web(obj.matrix_world.to_translation()),
        'sourceVertices': len(obj.data.vertices), 'sourcePolygons': len(obj.data.polygons),
        'vertices': len(positions) // 3, 'triangles': len(indices) // 3,
        'materials': materials,
        'matrixWorld': [[float(v) for v in row] for row in obj.matrix_world],
    }


def action_info(action):
    return {'name': action.name, 'frameRange': list(action.frame_range), 'curves': [
        {'path': curve.data_path, 'index': curve.array_index,
         'keys': [{'position': list(key.co), 'left': list(key.handle_left),
                   'right': list(key.handle_right), 'interpolation': key.interpolation}
                  for key in curve.keyframe_points]}
        for curve in action.fcurves]}


def export_study(id, label, path, evidence, expected, check, x_vertices):
    assert hash_file(path) == expected, 'Unexpected source revision: ' + path
    bpy.ops.wm.open_mainfile(filepath=path, load_ui=False)
    scene = bpy.context.scene
    gate = scene.objects['GateBlock']
    distances = [min((point - vertex.co).length for vertex in gate.data.vertices) for point in x_vertices]
    assert len(x_vertices) == 96 and max(distances) < .000002, label + ' differs from the X source lineage'
    actor = gate if gate.animation_data and gate.animation_data.action else gate.parent
    assert actor and actor.animation_data and actor.animation_data.action
    action = actor.animation_data.action
    first = min(scene.frame_start, int(action.frame_range[0]))
    last = max(scene.frame_end, int(action.frame_range[1]))
    fps = scene.render.fps / scene.render.fps_base
    scene.frame_set(first)
    scene.update()
    basis = gate.matrix_world.to_3x3().copy()
    objects = [export_mesh(obj, scene, check) for obj in sorted(scene.objects, key=lambda o: o.name) if obj.type == 'MESH']
    positions = []
    for frame in range(first, last + 1):
        scene.frame_set(frame)
        scene.update()
        assert all(abs(basis[r][c] - gate.matrix_world[r][c]) < .00001 for r in range(3) for c in range(3))
        positions.append([(frame - first) / fps] + web(gate.matrix_world.to_translation()))
    scene.frame_set(first)
    scene.update()
    camera = scene.camera
    aspect = scene.render.resolution_x * scene.render.pixel_aspect_x / (scene.render.resolution_y * scene.render.pixel_aspect_y)
    quat = camera.matrix_world.to_quaternion()
    forward = quat * Vector((0, 0, -1))
    angle = camera.data.angle_y if camera.data.sensor_fit == 'VERTICAL' else 2 * math.atan(math.tan(camera.data.angle_x / 2) / aspect)
    lamp = next(obj for obj in scene.objects if obj.type == 'LAMP')
    curve = scene.objects.get('NurbsPath')
    path_info = None
    if curve:
        spline = curve.data.splines[0]
        path_info = {'name': curve.name, 'type': spline.type, 'order': spline.order_u,
                     'cyclic': spline.use_cyclic_u, 'weights': [float(p.co.w) for p in spline.points],
                     'points': [web(curve.matrix_world * p.co.to_3d()) for p in spline.points]}
    return {
        'id': id, 'label': label, 'source': evidence, 'sha256': expected,
        'fps': fps, 'firstFrame': first, 'lastFrame': last, 'objects': objects,
        'xVertexCorrespondence': {'matched': len(distances), 'maxDistance': max(distances)},
        'animation': {'owner': actor.name, 'sourceAction': action_info(action), 'positions': positions},
        'camera': {'position': web(camera.matrix_world.to_translation()), 'forward': web(forward),
                   'up': web(quat * Vector((0, 1, 0))), 'fov': math.degrees(angle),
                   'near': float(camera.data.clip_start), 'far': float(camera.data.clip_end)},
        'lamp': {'position': web(lamp.matrix_world.to_translation()), 'color': list(lamp.data.color),
                 'energy': float(lamp.data.energy), 'distance': float(lamp.data.distance)},
        'curve': path_info,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--archive', default='C:/Users/Yanik/codes/GraphysX')
    parser.add_argument('--models', default='E:/Media/Datalake/blenderModel')
    parser.add_argument('--stockroom', default='E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    backup = 'Archive/bckup/BallZ2015.bckup/Media/Blender/Scene1.blend1'
    sources = [
        ('scene1-early', 'Scene1 · premier essai', os.path.join(args.archive, backup), backup,
         'c2f1b8ab84415bdbf96df674e98a9fae8d8b37088e57d9346b58187524731be3'),
        ('scene1', 'Scene1 · GateBlock', os.path.join(args.models, 'Scene1.blend'), 'Datalake/blenderModel/Scene1.blend',
         '1b4dd6180bd89805e64be8540cb4456c4e2c31524fb1d8ae99e953b07e74b9e1'),
        ('scene2', 'Scene2 · Armature', os.path.join(args.models, 'Scene2.blend'), 'Datalake/blenderModel/Scene2.blend',
         'a3b373fa5fc4627417b334274fa9bcfd81c87dd07db4fc5e05e81d45e486aa14'),
    ]
    boned = os.path.join(args.stockroom, 'BonedGate.x')
    body = os.path.join(args.stockroom, 'BonedGateBody.x')
    with open(boned, 'r') as handle:
        boned_text = handle.read()
    with open(body, 'r') as handle:
        body_text = handle.read()
    mesh_pattern = r'Mesh \{ // GateBlock mesh\s+(\d+);([\s\S]+?)\n\s*MeshNormals'
    frame_pattern = r'Frame GateBlock \{\s*FrameTransformMatrix \{\s*([\s\S]*?);;\s*\}'
    boned_match = re.search(mesh_pattern, boned_text)
    body_match = re.search(mesh_pattern, body_text)
    assert re.sub(r'\s', '', boned_match.group(0)) == re.sub(r'\s', '', body_match.group(0))
    assert re.sub(r'\s', '', re.search(frame_pattern, boned_text).group(1)) == re.sub(r'\s', '', re.search(frame_pattern, body_text).group(1))
    assert 'AnimationSet Global' in boned_text and 'AnimationSet' not in body_text
    x_vertices = []
    for line in boned_match.group(2).strip().splitlines()[:int(boned_match.group(1))]:
        x_vertices.append(Vector([float(value) for value in line.strip().split(';')[:3]]))
    studies = [export_study(*(row + (args.check, x_vertices))) for row in sources]
    publish('src/content/blender-gate-studies.json', {
        'schema': 'graphysx.blender-gate-studies/v1', 'coordinates': 'Blender (x,y,z) to Web (x,z,-y)',
        'xLineage': {'animatedSha256': hash_file(boned), 'bodySha256': hash_file(body),
                     'sameLocalMeshAndFrame': True, 'bodyAnimation': False},
        'studies': studies,
    }, args.check)
    for study in studies:
        print(study['id'], len(study['objects']), 'meshes', len(study['animation']['positions']), 'samples')


if __name__ == '__main__':
    main()
