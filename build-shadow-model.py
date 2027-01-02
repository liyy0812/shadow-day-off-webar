"""Build the original stylized cat as a standalone glTF binary."""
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
        ("Midnight velvet", [0.028, 0.045, 0.10, 1], 0.82, [0, 0, 0]),
        ("Twilight blue", [0.09, 0.133, 0.24, 1], 0.78, [0, 0, 0]),
        ("Honey iris", [0.67, 0.37, 0.096, 1], 0.32, [0.14, 0.053, 0.008]),
        ("Dark pupil", [0.008, 0.011, 0.021, 1], 0.43, [0, 0, 0]),
        ("Moon catchlight", [0.93, 0.83, 0.58, 1], 0.42, [0.25, 0.18, 0.08]),
        ("Dusty rose", [0.29, 0.13, 0.17, 1], 0.75, [0, 0, 0]),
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


def mesh(name, positions, normals, indices, material):
    positions_id = accessor(positions, "fff", 5126, "VEC3", 34962, True)
    normals_id = accessor(normals, "fff", 5126, "VEC3", 34962)
    indices_id = accessor(indices, "H", 5123, "SCALAR", 34963)
    meshes.append({"primitives": [{"attributes": {"POSITION": positions_id, "NORMAL": normals_id},
                                   "indices": indices_id, "material": material}]})
    nodes.append({"name": name, "mesh": len(meshes) - 1})


def part(name, center, size, material=0, angle=0, taper=0, rings=14, sides=22):
    """A rounded mesh whose depth remains visible as the cat turns."""
    positions, normals, indices = [], [], []
    c, s = math.cos(angle), math.sin(angle)
    for row in range(rings + 1):
        theta = math.pi * row / rings
        for col in range(sides):
            phi = math.tau * col / sides
            unit = (math.sin(theta) * math.cos(phi), math.cos(theta),
                    math.sin(theta) * math.sin(phi))
            x, y, z = [unit[i] * size[i] for i in range(3)]
            width = 1 - taper * unit[1]
            x *= width
            z *= width
            positions.append((center[0] + c*x - s*y, center[1] + s*x + c*y, center[2] + z))
            x, y, z = [unit[i] / size[i] for i in range(3)]
            y += taper * (unit[0]**2 + unit[2]**2) / (width * size[1])
            x /= width
            z /= width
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
    mesh(name, positions, normals, indices, material)


def curled_tail():
    """A continuous tapered tube swept along an arc behind the body."""
    positions, normals, indices = [], [], []
    rings, sides = 30, 14
    for row in range(rings + 1):
        t = row / rings
        theta = -2.0 + 3.55 * t
        radius = (0.043 - 0.021 * t) * math.sqrt(min(1, (1 - t) * 10))
        center = (0.145 + 0.125 * math.cos(theta), -0.119 + 0.095 * math.sin(theta), -0.041)
        for col in range(sides):
            phi = col * math.tau / sides
            normal = (math.cos(theta) * math.cos(phi), math.sin(theta) * math.cos(phi), math.sin(phi))
            normals.append(normal)
            positions.append(tuple(center[i] + normal[i] * radius for i in range(3)))
    for row in range(rings):
        for col in range(sides):
            a = row * sides + col
            b = row * sides + (col + 1) % sides
            indices.extend([(a,), (a + sides,), (b,)])
            if row < rings - 1:
                indices.extend([(b,), (a + sides,), (b + sides,)])
    mesh("Curled tail", positions, normals, indices, 0)


part("Body", (0, -0.102, -0.006), (0.136, 0.154, 0.105), rings=20, sides=32)
part("Head", (0, 0.09, 0.012), (0.197, 0.149, 0.137), taper=0.11, rings=22, sides=36)
part("Chest", (0, -0.102, 0.084), (0.081, 0.092, 0.026), 1)
curled_tail()
for side in (-1, 1):
    part("Tapered ear", (side*0.128, 0.218, 0.006), (0.068, 0.099, 0.052),
         angle=-side*0.34, taper=0.60)
    part("Inner ear", (side*0.14, 0.232, 0.046), (0.036, 0.062, 0.018),
         5, -side*0.34, taper=0.59)
    part("Foot", (side*0.083, -0.23, 0.028), (0.067, 0.050, 0.079))
    part("Forepaw", (side*0.110, -0.101, 0.068), (0.039, 0.061, 0.046), angle=side*0.36)
    part("Cheek", (side*0.038, 0.042, 0.134), (0.038, 0.024, 0.018), 1)
    part("Iris", (side*0.070, 0.097, 0.132), (0.023, 0.027, 0.014), 2)
    part("Pupil", (side*0.070, 0.097, 0.144), (0.010, 0.020, 0.005), 3)
    part("Catchlight", (side*0.070 - 0.004, 0.106, 0.148), (0.005, 0.006, 0.003), 4, rings=8, sides=12)
    for row in range(3):
        part("Whisker", (side*0.143, 0.065 - row*0.015, 0.109),
             (0.033 - 0.003*row, 0.0025, 0.003), 1, side*(0.22 - row*0.21),
             rings=8, sides=12)
part("Nose", (0, 0.056, 0.153), (0.015, 0.010, 0.009), 5, taper=-0.25)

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
