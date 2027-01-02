"""Build the original low-poly cat as a standalone glTF binary."""
import json
import math
import struct
from pathlib import Path


buffer = bytearray()
views = []
accessors = []
meshes = []
nodes = []
materials = [
    {"name": name, "pbrMetallicRoughness": {
        "baseColorFactor": color, "roughnessFactor": roughness, "metallicFactor": 0
    }, "emissiveFactor": emission}
    for name, color, roughness, emission in [
        ("Ink", [0.028, 0.046, 0.11, 1], 0.72, [0, 0, 0]),
        ("Twilight", [0.13, 0.21, 0.39, 1], 0.68, [0, 0, 0]),
        ("Amber", [1, 0.71, 0.28, 1], 0.5, [0.38, 0.18, 0.035]),
    ]
]


def accessor(values, fmt, component, kind, target, bounds=False):
    start = len(buffer)
    for value in values:
        buffer.extend(struct.pack("<" + fmt, *value))
    views.append({"buffer": 0, "byteOffset": start,
                  "byteLength": len(buffer) - start, "target": target})
    while len(buffer) % 4:
        buffer.append(0)
    item = {"bufferView": len(views) - 1, "componentType": component,
            "count": len(values), "type": kind}
    if bounds:
        item["min"] = list(map(min, zip(*values)))
        item["max"] = list(map(max, zip(*values)))
    accessors.append(item)
    return len(accessors) - 1


def part(name, center, size, material=0, angle=0):
    """A rounded mesh whose depth remains visible as the cat turns."""
    positions, normals, indices = [], [], []
    rings, sides = 10, 16
    c, s = math.cos(angle), math.sin(angle)
    for row in range(rings + 1):
        theta = math.pi * row / rings
        for col in range(sides):
            phi = math.tau * col / sides
            unit = (math.sin(theta) * math.cos(phi), math.cos(theta),
                    math.sin(theta) * math.sin(phi))
            x, y, z = [unit[i] * size[i] for i in range(3)]
            positions.append((center[0] + c*x - s*y, center[1] + s*x + c*y, center[2] + z))
            x, y, z = [unit[i] / size[i] for i in range(3)]
            length = math.sqrt(x*x + y*y + z*z)
            normals.append(((c*x - s*y)/length, (s*x + c*y)/length, z/length))
    for row in range(rings):
        for col in range(sides):
            a = row * sides + col
            b = row * sides + (col + 1) % sides
            if row:
                indices.extend([(a,), (b,), (a + sides,)])
            if row < rings - 1:
                indices.extend([(b,), (b + sides,), (a + sides,)])
    positions_id = accessor(positions, "fff", 5126, "VEC3", 34962, True)
    normals_id = accessor(normals, "fff", 5126, "VEC3", 34962)
    indices_id = accessor(indices, "H", 5123, "SCALAR", 34963)
    meshes.append({"primitives": [{"attributes": {"POSITION": positions_id, "NORMAL": normals_id},
                                   "indices": indices_id, "material": material}]})
    nodes.append({"name": name, "mesh": len(meshes) - 1})


part("Body", (0, -0.10, 0), (0.14, 0.156, 0.096))
part("Head", (0, 0.095, 0.014), (0.202, 0.155, 0.125))
part("Tail", (0.155, -0.133, -0.022), (0.108, 0.043, 0.042), angle=0.56)
part("Tail tip", (0.228, -0.095, -0.024), (0.05, 0.032, 0.034), angle=0.94)
for side in (-1, 1):
    part("Ear", (side*0.131, 0.224, 0.014), (0.059, 0.098, 0.057), angle=side*-0.43)
    part("Inner ear", (side*0.148, 0.238, 0.057), (0.028, 0.057, 0.022), 1, side*-0.43)
    part("Foot", (side*0.083, -0.236, 0.026), (0.073, 0.051, 0.073))
    part("Paw", (side*0.117, -0.091, 0.058), (0.044, 0.070, 0.042), angle=side*0.34)
    part("Eye", (side*0.071, 0.098, 0.131), (0.016, 0.025, 0.009), 2)
    for row in range(2):
        part("Whisker", (side*0.162, 0.064 - row*0.027, 0.095),
             (0.043, 0.005, 0.005), 1, side*(0.20 - row*0.36))

document = {"asset": {"version": "2.0"}, "scene": 0,
            "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes,
            "meshes": meshes, "materials": materials, "accessors": accessors,
            "bufferViews": views, "buffers": [{"byteLength": len(buffer)}]}
json_data = json.dumps(document, separators=(",", ":")).encode()
json_data += b" " * (-len(json_data) % 4)
total_length = 12 + 8 + len(json_data) + 8 + len(buffer)
glb = (struct.pack("<4sII", b"glTF", 2, total_length)
       + struct.pack("<I4s", len(json_data), b"JSON") + json_data
       + struct.pack("<I4s", len(buffer), b"BIN\0") + buffer)
Path(__file__).with_name("shadow-cat.glb").write_bytes(glb)
