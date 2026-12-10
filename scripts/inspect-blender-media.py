"""Read the material and reference-image bindings in the archived Blender scenes."""
import argparse
import hashlib
import json
import math
import re
import struct
from pathlib import Path

args = argparse.ArgumentParser(description=__doc__)
args.add_argument("source", type=Path, help="Original Level1.blend or Cuisine.blend (opened read-only)")
source = args.parse_args().source
binary = source.read_bytes()
source_hash = hashlib.sha256(binary).hexdigest()
level1 = "0aa62ff04fa06988f7dff71b429d980b2766a985f1cf6bb13a160278f38b4e9e"
cuisine = "c0441e2ac52cc05329a569dc31b056314b9ea5535460efddfadbb8b86b966855"
assert source_hash in (level1, cuisine), "Expected a known archive source"
assert binary[:12] == b"BLENDER-v278"
blocks = {}
at = 12
while at + 24 <= len(binary):
    code, size, address, dna_index, count = struct.unpack_from("<4sIQII", binary, at)
    at += 24
    payload = binary[at:at+size]
    at += size
    blocks[address] = (code, dna_index, count, payload)
    if code == b"DNA1":
        dna = payload
    if code == b"ENDB":
        break
assert at == len(binary)
at = 4
assert dna[:at] == b"SDNA"

def section(expected):
    global at
    assert dna[at:at+4] == expected
    at += 4

def take(fmt):
    global at
    item = struct.unpack_from("<" + fmt, dna, at)
    at += struct.calcsize("<" + fmt)
    return item

def string_table(expected):
    global at
    section(expected)
    length, = take("I")
    words = []
    for _ in range(length):
        end = dna.index(b"\0", at)
        words.append(dna[at:end].decode())
        at = end + 1
    at = (at + 3) & ~3
    return words

names = string_table(b"NAME")
types = string_table(b"TYPE")
section(b"TLEN")
lengths = take(str(len(types)) + "H")
at = (at + 3) & ~3
section(b"STRC")
count, = take("I")
layouts = []
for _ in range(count):
    type_index, fields = take("HH")
    offset = 0
    layout = {}
    for _ in range(fields):
        field_type, name_index = take("HH")
        field = names[name_index]
        pointer = "*" in field
        units = math.prod(map(int, re.findall(r"\[(\d+)\]", field)))
        layout[field] = (offset, types[field_type])
        offset += units * (8 if pointer else lengths[field_type])
    layouts.append((types[type_index], offset == lengths[type_index], layout))

def inspect(block, expected):
    _, type_index, count, payload = block
    kind, field_aligned, fields = layouts[type_index]
    assert kind == expected and field_aligned and count == 1, kind
    return payload, lambda fmt, field: struct.unpack_from("<" + fmt, payload, fields[field][0])

if source_hash == cuisine:
    backgrounds = []
    for block in blocks.values():
        if layouts[block[1]][0] != "BGpic":
            continue
        _, background = inspect(block, "BGpic")
        image_address, = background("Q", "*ima")
        if not image_address:
            continue
        _, image = inspect(blocks[image_address], "Image")
        image_path, = image("1024s", "name[1024]")
        filename = image_path.split(b"\0")[0].decode().replace("\\", "/").rsplit("/", 1)[-1]
        backgrounds.append({"file": filename, "binding": "BGpic.ima", "packed": bool(image("Q", "*packedfile")[0])})
    assert len(backgrounds) == 1
    print(json.dumps({"sourceSha256": source_hash, "fileVersion": 278, "backgroundImages": backgrounds}, indent=2))
    raise SystemExit(0)

slots_found = []
for block in blocks.values():
    if block[0] == b"MA\0\0":
        payload, material = inspect(block, "Material")
        slots = material("18Q", "*mtex[18]")
        for slot_number, pointer in enumerate(slots):
            if not pointer:
                continue
            _, slot = inspect(blocks[pointer], "MTex")
            texture_address, = slot("Q", "*tex")
            data, texture = inspect(blocks[texture_address], "Tex")
            id_offset = layouts[blocks[texture_address][1]][2]["id"][0]
            id_layout = next(fields for name, aligned, fields in layouts if name == "ID" and aligned)
            id_name, = struct.unpack_from("<66s", data, id_offset + id_layout["name[66]"][0])
            slots_found.append({
                "slot": slot_number,
                "name": id_name.split(b"\0")[0][2:].decode(),
                "typeCode": texture("h", "type")[0],
                "subTypeCode": texture("h", "stype")[0],
                "hasImage": bool(texture("Q", "*ima")[0]),
                "useNodes": bool(texture("B", "use_nodes")[0]),
                "hasNodeTree": bool(texture("Q", "*nodetree")[0]),
                "mapTo": slot("h", "mapto")[0],
                "coordinates": slot("h", "texco")[0],
                "normalInfluence": slot("f", "norfac")[0],
                "diffuseInfluence": slot("f", "colfac")[0],
            })
assert len(slots_found) == 1
print(json.dumps({"sourceSha256": source_hash, "fileVersion": 278, "slots": slots_found}, indent=2))
