"""Read a pinned Blender2.79 scene; write only the explicitly requested product export."""
from __future__ import print_function
import argparse
import base64
import hashlib
import json
import sys
import bpy

def vector(value):
    return [float(value.x), float(value.z), float(-value.y)]

def matrix(value):
    return [[float(n) for n in row] for row in value]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    with open(args.source, 'rb') as handle:
        source_hash = hashlib.sha256(handle.read()).hexdigest()
    raceline = bpy.data.objects.get('Raceline')
    targets = list(raceline.children) if raceline else []
    objects = []
    for obj in sorted(bpy.context.scene.objects, key=lambda item: item.name):
        if obj.type != 'MESH' or obj in targets:
            continue
        mesh = obj.data
        mesh.calc_normals_split()
        uv_layer = mesh.uv_layers.active.data if mesh.uv_layers.active else None
        groups = {}
        for polygon in mesh.polygons:
            loops = list(polygon.loop_indices)
            material = mesh.materials[polygon.material_index].name if polygon.material_index < len(mesh.materials) else 'Unassigned'
            group = groups.setdefault(material, dict(positions=[], normals=[], uvs=[], indices=[]))
            for index in range(1, len(loops) - 1):
                # (x,y,z)->(x,z,-y) is a rotation, determinant+1. Keep native winding.
                for loop_index in (loops[0], loops[index], loops[index + 1]):
                    loop = mesh.loops[loop_index]
                    group['positions'].extend(vector(mesh.vertices[loop.vertex_index].co))
                    group['normals'].extend(vector(loop.normal))
                    if uv_layer:
                        group['uvs'].extend([float(n) for n in uv_layer[loop_index].uv])
                    group['indices'].append(len(group['indices']))
        objects.append(dict(name=obj.name, parent=obj.parent.name if obj.parent else None,
                            matrixWorld=matrix(obj.matrix_world), matrixLocal=matrix(obj.matrix_local),
                            meshes=[dict(name=obj.name + ':' + name, material=name, **groups[name]) for name in sorted(groups)]))
    payload = dict(schema='graphysx.ballz18-native/v1', sourceSha256=source_hash,
                   coordinateConversion='Blender (x,y,z) -> web (x,z,-y); determinant+1.',
                   objects=objects,
                   targets=[dict(name=obj.name, position=vector(obj.matrix_world.to_translation()), matrixWorld=matrix(obj.matrix_world)) for obj in targets],
                   hierarchy=[dict(name=obj.name, type=obj.type, parent=obj.parent.name if obj.parent else None,
                                   matrixWorld=matrix(obj.matrix_world), matrixLocal=matrix(obj.matrix_local)) for obj in sorted(bpy.context.scene.objects, key=lambda item: item.name)],
                   images=[dict(name=image.name, file=image.filepath,
                                packedBase64=base64.b64encode(image.packed_file.data).decode('ascii') if image.packed_file else None)
                           for image in bpy.data.images if image.filepath or image.packed_file],
                   materials=[dict(name=mat.name, diffuse=[float(n) for n in mat.diffuse_color], diffuseIntensity=float(mat.diffuse_intensity),
                                   specular=[float(n) for n in mat.specular_color], specularIntensity=float(mat.specular_intensity), hardness=float(mat.specular_hardness),
                                   textures=[dict(name=slot.texture.name, kind=slot.texture.type,
                                                  file=slot.texture.image.filepath if slot.texture.type == 'IMAGE' and slot.texture.image else None,
                                                  diffuse=bool(slot.use_map_color_diffuse)) for slot in mat.texture_slots if slot and slot.texture])
                              for mat in sorted(bpy.data.materials, key=lambda item: item.name)])
    with open(args.output, 'w') as handle:
        json.dump(payload, handle, separators=(',', ':'), sort_keys=True)
    print('BALLZ18_NATIVE_EXPORT', len(objects), len(targets), source_hash)

if __name__ == '__main__':
    main()
