"""Dựng cây cầu của trang giới thiệu bằng Blender rồi xuất ra GLB.

Chạy: blender --background --factory-startup --python canh-3d/cau.py -- <thư mục ra>
Đơn vị mét, x dọc cầu, z lên trên. Một đốt cầu dài 4 m, tức một ngày trong tháng.
Bóng khe (AO) nướng bằng Cycles, mỗi vật một ảnh, vì trong web không tính được bóng này kịp 60 khung/giây.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

RA = sys.argv[sys.argv.index("--") + 1]
os.makedirs(RA, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

MAU = {
    "thep": ((0.030, 0.150, 0.092), 0.42, 0.55),
    "thepsang": ((0.36, 0.44, 0.40), 0.38, 0.75),
    "betong": ((0.40, 0.42, 0.39), 0.86, 0.0),
    "nhua": ((0.045, 0.052, 0.050), 0.90, 0.0),
    "vach": ((0.78, 0.80, 0.74), 0.70, 0.0),
    "cam": ((0.80, 0.150, 0.065), 0.34, 0.05),
    "kinh": ((0.010, 0.020, 0.018), 0.08, 0.2),
    "lop": ((0.016, 0.018, 0.017), 0.80, 0.0),
    "den": ((1.0, 0.86, 0.60), 0.4, 0.0),
    "vang": ((0.86, 0.50, 0.09), 0.45, 0.2),
}
VL = {}
for ten, (mau, nham, kim) in MAU.items():
    m = bpy.data.materials.new(ten)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*mau, 1)
    b.inputs["Roughness"].default_value = nham
    b.inputs["Metallic"].default_value = kim
    VL[ten] = m


class Vat:
    """Gom nhiều khối vào một lưới, mỗi khối nhớ vật liệu của nó."""

    def __init__(self, ten):
        self.ten, self.bm, self.vl = ten, bmesh.new(), []

    def _mat(self, faces, ten, min_=False):
        if ten not in self.vl:
            self.vl.append(ten)
        for f in faces:
            f.material_index = self.vl.index(ten)
            f.smooth = min_

    def hop(self, tam, co, vl, vat=0.0, xoay=None):
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1)
        bmesh.ops.scale(tmp, vec=co, verts=tmp.verts)
        if vat:
            bmesh.ops.bevel(tmp, geom=tmp.edges[:], offset=vat, segments=1, affect="EDGES")
        self._gop(tmp, tam, xoay, vl)

    def tru(self, a, b, r, vl, canh=8, r2=None):
        a, b = Vector(a), Vector(b)
        d = b - a
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=canh, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        self._gop(tmp, (a + b) / 2, d.to_track_quat("Z", "Y").to_matrix().to_4x4(), vl, True)

    def thanh(self, a, b, rong, cao, vl, vat=0.0):
        """Thanh hộp nối hai điểm."""
        a, b = Vector(a), Vector(b)
        d = b - a
        self.hop((a + b) / 2, (rong, cao, d.length), vl, vat, d.to_track_quat("Z", "Y").to_matrix().to_4x4())

    def dun(self, diem, day, vl, vat=0.0, y=0.0):
        """Kéo một hình phẳng (x, z) theo trục y."""
        tmp = bmesh.new()
        f = tmp.faces.new([tmp.verts.new((x, -day / 2, z)) for x, z in diem])
        r = bmesh.ops.extrude_face_region(tmp, geom=[f])
        bmesh.ops.translate(tmp, vec=(0, day, 0), verts=[v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        if vat:
            bmesh.ops.bevel(tmp, geom=tmp.edges[:], offset=vat, segments=3, affect="EDGES", clamp_overlap=True)
        self._gop(tmp, (0, y, 0), None, vl, bool(vat))

    def _gop(self, tmp, tam, xoay, vl, min_=False):
        m = Matrix.Translation(Vector(tam)) @ (xoay or Matrix.Identity(4))
        tmp.transform(m)
        me = bpy.data.meshes.new("t")
        tmp.to_mesh(me)
        tmp.free()
        truoc = len(self.bm.faces)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self.bm.faces.ensure_lookup_table()
        self._mat(self.bm.faces[truoc:], vl, min_)

    def xong(self):
        me = bpy.data.meshes.new(self.ten)
        self.bm.to_mesh(me)
        self.bm.free()
        for t in self.vl:
            me.materials.append(VL[t])
        o = bpy.data.objects.new(self.ten, me)
        bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
        o.select_set(False)
        return o


# Một đốt cầu: mặt đường, hai dầm chữ I có gân, dầm ngang, giằng chéo, lan can, bu lông ở hai đầu.
v = Vat("dot")
D, YD = 4.0, 4.3
v.hop((0, 0, -0.02), (D - 0.03, 7.4, 0.18), "nhua")
v.hop((0, 0, -0.21), (D - 0.05, 8.3, 0.2), "betong", 0.02)
v.hop((0, 0, 0.078), (2.0, 0.14, 0.012), "vach")
for s in (-1, 1):
    v.hop((0, s * 3.45, 0.078), (D - 0.03, 0.12, 0.012), "vach")
    v.hop((0, s * 3.95, 0.10), (D - 0.03, 0.44, 0.30), "betong", 0.03)
    y = s * YD
    v.hop((0, y, -0.95), (D - 0.03, 0.09, 1.7), "thep")
    v.hop((0, y, -0.12), (D - 0.03, 0.56, 0.09), "thep", 0.012)
    v.hop((0, y, -1.82), (D - 0.03, 0.62, 0.10), "thep", 0.012)
    for x in (-1.5, -0.5, 0.5, 1.5):
        v.hop((x, y, -0.97), (0.05, 0.42, 1.56), "thep")
    for dau in (-1, 1):
        v.hop((dau * 1.94, y + s * 0.06, -0.97), (0.09, 0.34, 1.5), "thep", 0.01)
        for k in range(6):
            v.tru((dau * 1.74, y + s * 0.045, -0.35 - k * 0.25), (dau * 1.74, y + s * 0.10, -0.35 - k * 0.25), 0.045, "thepsang", 6)
        for k in range(3):
            v.tru((dau * (1.2 + k * 0.25), y + s * 0.17, -1.76), (dau * (1.2 + k * 0.25), y + s * 0.17, -1.71), 0.045, "thepsang", 6)
    # Lan can
    for x in (-1.0, 1.0):
        v.hop((x, y, 0.55), (0.07, 0.10, 1.25), "thepsang", 0.01)
    for z, r in ((0.45, 0.022), (0.72, 0.022), (0.99, 0.022), (1.2, 0.045)):
        v.tru((-D / 2, y, z), (D / 2, y, z), r, "thepsang", 6)
for x in (-1.0, 1.0):
    v.hop((x, 0, -0.80), (0.08, 8.5, 0.9), "thep")
    v.hop((x, 0, -1.27), (0.34, 8.5, 0.07), "thep")
for s in (-1, 1):
    v.thanh((-1, s * 4.1, -1.45), (1, s * 0.2, -1.45), 0.14, 0.10, "thep")
dot = v.xong()

# Mấu neo cáp gắn bên sườn dầm.
v = Vat("neo")
v.dun([(-0.45, -0.2), (0.45, -0.2), (0.30, 0.55), (-0.05, 0.55)], 0.14, "thep")
v.tru((0.05, -0.16, 0.36), (0.05, 0.16, 0.36), 0.12, "thepsang", 10)
neo = v.xong()

# Tháp cầu hình chữ A cao 40 m tính từ mặt cầu, chân bê tông ngập dưới nước.
v = Vat("thap")
CAO, NUOC = 38.0, -16.0
for s in (-1, 1):
    chan, eo, dinh = Vector((0, s * 7.4, NUOC + 4)), Vector((0, s * 5.8, 2.0)), Vector((0, s * 1.15, CAO))
    v.thanh(chan, eo, 2.6, 2.1, "thep", 0.12)
    v.thanh(eo, dinh, 2.2, 1.7, "thep", 0.12)
    # Khớp nối giữa các đoạn thép
    for i in range(1, 9):
        p = eo.lerp(dinh, i / 9)
        v.hop(p, (2.36, 1.92, 0.16), "thep", 0.02, (dinh - eo).to_track_quat("Z", "Y").to_matrix().to_4x4() if i % 2 else None)
        for dx in (-0.85, -0.5, 0.5, 0.85):
            v.tru((p.x + dx, p.y + s * 0.92, p.z), (p.x + dx, p.y + s * 1.03, p.z), 0.06, "thepsang", 6)
    v.hop((0, s * 7.5, NUOC + 2.2), (6.2, 5.6, 4.2), "betong", 0.25)
    v.hop((0, s * 7.5, NUOC + 4.55), (4.6, 4.2, 0.7), "betong", 0.14)
v.hop((0, 0, -2.95), (2.5, 13.2, 1.7), "thep", 0.10)
v.hop((0, 0, 19.0), (1.8, 5.9, 1.5), "thep", 0.10)
v.hop((0, 0, CAO - 4.8), (2.0, 3.9, 11.5), "thep", 0.16)
for i in range(9):
    z = CAO - 9.6 + i * 1.12
    for s in (-1, 1):
        v.hop((s * 1.06, 0, z), (0.24, 2.7, 0.34), "thepsang", 0.03)
v.hop((0, 0, CAO + 1.1), (2.5, 4.4, 0.4), "thep", 0.08)
v.tru((0, 0, CAO + 1.2), (0, 0, CAO + 4.6), 0.07, "thepsang", 6)
for z in range(0, 34, 1):
    a = Vector((0, 5.8, 2.0)).lerp(Vector((0, 1.15, CAO)), z / 36)
    v.hop((1.24, a.y, a.z), (0.05, 0.6, 0.05), "thepsang")
thap = v.xong()

# Trụ bê tông của nhịp dẫn.
v = Vat("tru")
v.hop((0, 0, -2.5), (2.4, 9.6, 1.2), "betong", 0.12)
for s in (-1, 1):
    v.tru((0, s * 2.9, NUOC - 1), (0, s * 2.9, -3.0), 1.05, "betong", 24, 0.92)
v.hop((0, 0, NUOC + 0.6), (4.2, 9.8, 1.8), "betong", 0.2)
tru = v.xong()

# Xe giao hàng cỡ nhỏ, đầu xe hướng +x.
v = Vat("xe")
than = [(-2.45, 0.42), (2.10, 0.42), (2.42, 0.55), (2.46, 0.98), (2.30, 1.16), (1.62, 1.30), (0.98, 2.12), (0.74, 2.24), (-2.36, 2.24), (-2.47, 2.10)]
v.dun(than, 1.86, "cam", 0.085)
for s in (-1, 1):
    v.dun([(0.42, 1.30), (1.46, 1.30), (0.93, 2.00), (0.42, 2.00)], 0.03, "kinh", 0, s * 0.93)
    v.hop((-1.02, s * 0.935, 1.32), (2.4, 0.02, 0.02), "lop")
    v.hop((0.33, s * 0.935, 1.30), (0.025, 0.02, 1.5), "lop")
    v.hop((-0.9, s * 0.935, 1.30), (0.025, 0.02, 1.5), "lop")
    v.hop((0.18, s * 0.95, 1.18), (0.20, 0.03, 0.045), "lop")
    v.hop((1.30, s * 1.06, 1.42), (0.14, 0.24, 0.22), "lop", 0.03)
    v.hop((2.42, s * 0.68, 0.86), (0.10, 0.36, 0.18), "den", 0.02)
    v.hop((-2.46, s * 0.82, 1.10), (0.05, 0.12, 0.42), "vach", 0.01)
    for x in (-1.52, 1.52):
        v.tru((x, s * 0.70, 0.36), (x, s * 0.95, 0.36), 0.40, "lop", 28)
        v.tru((x, s * 0.90, 0.36), (x, s * 0.965, 0.36), 0.22, "thepsang", 16)
# Kính trước nằm trên mặt nghiêng của mũi xe
v.dun([(1.585, 1.375), (1.03, 2.085), (1.055, 2.105), (1.61, 1.395)], 1.52, "kinh")
v.hop((2.44, 0, 0.60), (0.12, 1.72, 0.20), "lop", 0.03)
v.hop((-2.48, 0, 0.56), (0.10, 1.76, 0.18), "lop", 0.03)
v.hop((-2.475, 0, 1.85), (0.02, 1.30, 0.42), "kinh")
xe = v.xong()

# Trạm chắn: trụ và tay chắn tách rời để tay quay được quanh gốc.
v = Vat("tram")
v.hop((0, 0, 0.6), (0.42, 0.42, 1.2), "vang", 0.04)
v.hop((0, 0, 1.24), (0.50, 0.50, 0.10), "lop", 0.02)
v.hop((0, 0, 0.05), (0.8, 0.8, 0.1), "betong", 0.02)
tram = v.xong()
v = Vat("chan")
for i in range(9):
    v.hop((0, 0.45 + i * 0.75, 0), (0.09, 0.745, 0.16), "cam" if i % 2 == 0 else "vach")
v.hop((0, -0.45, 0), (0.26, 0.7, 0.34), "lop", 0.03)
chan = v.xong()

# Đòn cẩu giữ đốt cầu đang hạ.
v = Vat("don")
v.hop((0, 0, 4.2), (0.36, 8.8, 0.42), "vang", 0.04)
for x in (-1.5, 1.5):
    for s in (-1, 1):
        v.tru((0, s * 4.2, 4.1), (x, s * 4.3, 0.1), 0.03, "thepsang", 5)
for s in (-1, 1):
    v.tru((0, s * 2.6, 4.4), (0, s * 2.6, 46), 0.035, "thepsang", 5)
don = v.xong()

VAT = [dot, neo, thap, tru, xe, tram, chan, don]

# Nướng AO
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 48
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"
    p.get_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"
except Exception as e:  # máy không có card thì nướng bằng CPU, chỉ chậm hơn
    print("CPU:", e)
sc.world = bpy.data.worlds.new("w")
sc.world.light_settings.distance = 2.2
sc.render.bake.margin = 6
for o, co in ((dot, 1024), (thap, 1024), (xe, 512)):
    for q in VAT:
        q.hide_render = q is not o
        q.select_set(q is o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")
    img = bpy.data.images.new(f"ao-{o.name}", co, co)
    img.colorspace_settings.name = "Non-Color"
    nut = []
    for m in o.data.materials:
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = img
        m.node_tree.nodes.active = n
        nut.append((m, n))
    bpy.ops.object.bake(type="AO")
    for m, n in nut:
        m.node_tree.nodes.remove(n)
    img.filepath_raw = os.path.join(RA, f"ao-{o.name}.png")
    img.file_format = "PNG"
    img.save()

for q in VAT:
    q.hide_render = False
    q.select_set(True)
    q.data.calc_loop_triangles()
    print("TAM", q.name, len(q.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath=os.path.join(RA, "cau.glb"), export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(RA, "cau.blend"))
