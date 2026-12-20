"""Extract Level01's baked Unity navigation data without opening the project.

Requires UnityPy 1.23.0. The Unity 2017 tile data has VAND/version 16 headers,
float vertices, and 32-byte convex polygon records. Keep source hashes,
polygon neighbours and the directed off-mesh links for the Web navigator.
"""
import argparse
import hashlib
import json
import re
import struct
from pathlib import Path

import UnityPy

parser = argparse.ArgumentParser()
parser.add_argument("--archive", default="E:/Media/Datalake/bckup/Unity Projects/BallZ18")
parser.add_argument("--check", action="store_true")
args = parser.parse_args()
archive = Path(args.archive)
family = "Assets/Standard Assets/Characters/ThirdPersonCharacter/"
sources = {}


def original(relative):
    data = (archive / relative).read_bytes()
    sources[relative] = hashlib.sha256(data).hexdigest()
    return data


nav_relative = "Assets/!Scenes/Level1/NavMesh.asset"
nav_bytes = original(nav_relative)
nav_meta = original(nav_relative + ".meta").decode("utf8")
scene = original("Assets/!Scenes/Level01.unity").decode("utf8")
prefab_relative = family + "Prefabs/AIThirdPersonController.prefab"
prefab = original(prefab_relative).decode("utf8")
prefab_meta = original(prefab_relative + ".meta").decode("utf8")
for name in ["Scripts/AICharacterControl.cs", "Scripts/ThirdPersonCharacter.cs",
             "Animator/ThirdPersonAnimatorController.controller"]:
    original(family + name)

guid = re.search(r"^guid: (\w+)", nav_meta, re.M)[1]
assert f"guid: {guid}" in scene and guid == "b14dc1da4114f9f429c30fceb9ed8528"
prefab_guid = re.search(r"^guid: (\w+)", prefab_meta, re.M)[1]
instance = scene.split("--- !u!1001 &474715192", 1)[1].split("--- !u!", 1)[0]
assert prefab_guid in instance and "objectReference: {fileID: 1317858883}" in instance
start = [float(re.search(r"propertyPath: m_LocalPosition\." + axis + r"\s+value: ([^\r\n]+)", instance)[1])
         for axis in "xyz"]
# The source FBX/Unity scene and the recovered Blender track use opposite X
# handedness. Reflect the baked world X so the long ramp matches level-0.
def point(value):
    return [-value["x"], value["y"], value["z"]]


def field(body, name):
    return float(re.search(r"^\s*" + re.escape(name) + r": ([^\r\n]+)", body, re.M)[1])


agent = prefab.split("NavMeshAgent:", 1)[1].split("--- !u!", 1)[0]
capsule = prefab.split("CapsuleCollider:", 1)[1].split("--- !u!", 1)[0]
settings = {name: field(agent, source) for name, source in [
    ("speed", "m_Speed"), ("acceleration", "m_Acceleration"),
    ("angularSpeed", "m_AngularSpeed"), ("stoppingDistance", "m_StoppingDistance")]}
settings["capsuleRadius"] = field(capsule, "m_Radius")
settings["capsuleHeight"] = field(capsule, "m_Height")
env = UnityPy.load(nav_bytes)
objects = [obj for obj in env.objects if obj.type.name == "NavMeshData"]
assert len(objects) == 1 and objects[0].path_id == 23800000
nav = objects[0].read_typetree()
assert nav["m_Position"] == {"x": 0.0, "y": 0.0, "z": 0.0}
assert nav["m_Rotation"] == {"x": 0.0, "y": 0.0, "z": 0.0, "w": 1.0}
tiles = []
for tile_data in nav["m_NavMeshTiles"]:
    data = bytes(tile_data["m_MeshData"])
    magic, version, x, z, layer, polygon_count, vertex_count, *_ = struct.unpack_from("<11i", data)
    assert magic == 0x444E4156 and version == 16 and layer == 0
    assert 0 < polygon_count < 10000 and 0 < vertex_count < 65536
    vertices = [[-a, b, c] for a, b, c in [
        struct.unpack_from("<3f", data, 72 + index * 12) for index in range(vertex_count)]]
    polygons = []
    for index in range(polygon_count):
        offset = 72 + vertex_count * 12 + index * 32
        vertex_indices = struct.unpack_from("<6H", data, offset)
        neighbours = struct.unpack_from("<6H", data, offset + 12)
        flags, count = struct.unpack_from("<II", data, offset + 24)
        assert 3 <= count <= 6 and flags == 1
        assert len(set(vertex_indices[:count])) == count
        assert all(i < vertex_count for i in vertex_indices[:count])
        assert all(n <= polygon_count or n & 0x8000 for n in neighbours[:count])
        polygons.append({"vertices": list(vertex_indices[:count]), "neighbours": list(neighbours[:count])})
    tiles.append({"tile": [x, z], "vertices": vertices, "polygons": polygons})

links = []
for link in nav["m_OffMeshLinks"]:
    assert link["m_LinkType"] == 1 and link["m_LinkDirection"] == 0 and link["m_Area"] == 2
    links.append({"start": point(link["m_Start"]), "end": point(link["m_End"]), "radius": link["m_Radius"]})
assert len(tiles) == 6 and sum(len(t["polygons"]) for t in tiles) == 29 and len(links) == 86
height_meshes = [
    {"vertices": [point(v) for v in mesh["m_Vertices"]], "indices": mesh["m_Indices"]}
    for mesh in nav["m_HeightMeshes"]
]
result = {
    "schema": "graphysx.ballz18-navmesh/v1", "sourceStart": start, "start": [-start[0], start[1], start[2]],
    "target": "ballz18-target", "settings": settings, "tiles": tiles,
    "offMeshLinks": links, "heightMeshes": height_meshes, "sources": sources,
}
contents = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
destination = Path("src/content/ballz18-navmesh.json")
if args.check:
    assert destination.read_text(encoding="utf8") == contents
else:
    destination.write_text(contents, encoding="utf8", newline="\n")
print(json.dumps({"tiles": len(tiles), "polygons": 29, "links": len(links), "sourceStart": start, "settings": settings}))
