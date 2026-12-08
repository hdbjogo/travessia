# Veículos e cenário 3D da Travessia do Ik (low-poly, cantos chanfrados), exportados em
# models/veiculos.glb e models/cenario.glb.
#
# Rodar (Blender 5.x):
#   flatpak run --filesystem=$PWD org.blender.Blender -b --factory-startup --python-exit-code 1 -P "$PWD/blender/cenario.py"
#   (depois de --: "--folha arquivo.png" renderiza tudo lado a lado para conferir; "--low" faz a versão low poly —
#    menos segmentos, chanfro de um corte só e tudo com faces chapadas — em models/low/)
#
# 1 unidade = 1 casa do tabuleiro. Veículos: frente para +X, centro no meio, rodas no chão (z = 0).
# Cenário: frente das casas para -Y (no jogo, virada para a rua). O jogo troca a cor dos materiais
# "pintura" (cor de cada carro) e "lanterna" (acende ao frear), pelo nome.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

assert bpy.app.version >= (5, 0, 0), bpy.app.version_string
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOW = "--low" in ARGS
OUT = os.path.join(ROOT, "models", "low") if LOW else os.path.join(ROOT, "models")


def lowseg(n, k=0.5, least=5):
    """No modo low poly, menos segmentos (mínimo `least`)."""
    return max(least, round(n * k)) if LOW else n


def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgba(h):
    h = h.lstrip("#")
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


MATS = {  # nome: (cor, rugosidade, metal, emissão)
    "pintura": ("#ffffff", 0.35, 0.0, 0), "vidro": ("#26374d", 0.08, 0.0, 0), "pneu": ("#24252a", 0.8, 0.0, 0),
    "roda": ("#b9bec7", 0.35, 0.6, 0), "farol": ("#fff4c2", 0.3, 0.0, 1.2), "lanterna": ("#a8202a", 0.3, 0.0, 0),
    "cromo": ("#c9ccd2", 0.3, 0.5, 0), "branco": ("#f2f1ec", 0.5, 0.0, 0), "preto": ("#2a2a30", 0.5, 0.0, 0),
    "pele": ("#e9b48f", 0.6, 0.0, 0), "cabelo": ("#4a3426", 0.7, 0.0, 0), "rosa": ("#ff8fb1", 0.5, 0.0, 0),
    "amarelo": ("#ffe48a", 0.5, 0.0, 0), "verde_agua": ("#9fe0d0", 0.5, 0.0, 0), "jeans": ("#4a6fa5", 0.7, 0.0, 0),
    "papelao": ("#c98f55", 0.85, 0.0, 0), "papelao_escuro": ("#7a5230", 0.9, 0.0, 0), "coracao": ("#e5484d", 0.5, 0.0, 0),
    "peixe": ("#ff9b3d", 0.4, 0.0, 0), "peixe_claro": ("#ffd08a", 0.4, 0.0, 0), "agua": ("#6fa9d2", 0.05, 0.0, 0),
    "tronco": ("#8a5a3a", 0.8, 0.0, 0), "folha": ("#5fae4a", 0.7, 0.0, 0), "folha_clara": ("#86c95e", 0.7, 0.0, 0),
    "poste": ("#5b6270", 0.5, 0.4, 0), "hidrante": ("#e0453c", 0.4, 0.0, 0),
    "parede1": ("#f4c27a", 0.8, 0.0, 0), "parede2": ("#f29e8e", 0.8, 0.0, 0), "parede3": ("#9fd3c7", 0.8, 0.0, 0),
    "parede4": ("#c9b6e4", 0.8, 0.0, 0), "parede5": ("#f6e2a1", 0.8, 0.0, 0), "moldura": ("#fffaf0", 0.6, 0.0, 0),
    "porta": ("#8a5a3a", 0.6, 0.0, 0), "telhado": ("#b5523b", 0.7, 0.0, 0), "toldo1": ("#e5484d", 0.6, 0.0, 0),
    "toldo2": ("#2f6fd1", 0.6, 0.0, 0), "madeira": ("#a8744a", 0.7, 0.0, 0), "flor": ("#ff8fb1", 0.6, 0.0, 0),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    col, rough, metal, emit = MATS[name]
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgba(col)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = rgba(col)
        b.inputs["Emission Strength"].default_value = emit
    return m


class Build:
    """Uma malha com vários materiais (um pedaço = um material). Poucos objetos = poucas chamadas de desenho no jogo."""

    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def _mi(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def _finish(self, new_faces, mat, flat=True):
        mi = self._mi(mat)
        for f in new_faces:
            f.material_index = mi
            f.smooth = not (flat or LOW)

    def box(self, c, s, mat, bevel=0.0, seg=2, rot=None):
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=1.0)
        for v in bm2.verts:
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        if bevel:
            bmesh.ops.bevel(bm2, geom=list(bm2.edges), offset=min(bevel, min(s) * 0.45), segments=1 if LOW else seg, affect="EDGES", profile=0.5)
        self._merge(bm2, c, mat, rot)

    def cyl(self, c, r, depth, mat, axis="Y", seg=12, r2=None, flat=False, bevel=0.0):
        bm2 = bmesh.new()
        bmesh.ops.create_cone(bm2, cap_ends=True, cap_tris=False, segments=lowseg(seg), radius1=r, radius2=r if r2 is None else r2, depth=depth)
        if bevel:
            bmesh.ops.bevel(bm2, geom=[e for e in bm2.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.6], offset=bevel, segments=1 if LOW else 2, affect="EDGES")
        rot = {"X": Matrix.Rotation(math.pi / 2, 3, "Y"), "Y": Matrix.Rotation(math.pi / 2, 3, "X"), "Z": Matrix.Identity(3)}[axis]
        self._merge(bm2, c, mat, rot, flat=flat)

    def sphere(self, c, r, mat, seg=(12, 8), flat=False, ico=0):
        bm2 = bmesh.new()
        if ico:
            bmesh.ops.create_icosphere(bm2, subdivisions=ico, radius=1.0)
        else:
            bmesh.ops.create_uvsphere(bm2, u_segments=lowseg(seg[0]), v_segments=lowseg(seg[1], least=4), radius=1.0)
        rr = r if isinstance(r, (tuple, list)) else (r, r, r)
        for v in bm2.verts:
            v.co = Vector((v.co.x * rr[0], v.co.y * rr[1], v.co.z * rr[2]))
        self._merge(bm2, c, mat, None, flat=flat)

    def poly(self, verts, faces, mat):
        """Faces soltas; uma face e a mesma ao contrário (dois lados) vão em malhas separadas."""
        groups = [[]]
        for f in faces:
            key = frozenset(f)
            if any(frozenset(g) == key for g in groups[-1]):
                groups.append([])
            groups[-1].append(f)
        for g in groups:
            bm2 = bmesh.new()
            vs = [bm2.verts.new(Vector(v)) for v in verts]
            for f in g:
                bm2.faces.new([vs[i] for i in f])
            self._merge(bm2, (0, 0, 0), mat, None, recalc=False)

    def _merge(self, bm2, c, mat, rot, flat=True, recalc=True):
        if rot is not None:
            for v in bm2.verts:
                v.co = rot @ v.co
        for v in bm2.verts:
            v.co += Vector(c)
        if recalc:
            bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
        me = bpy.data.meshes.new("tmp")
        bm2.to_mesh(me)
        bm2.free()
        old = set(self.bm.faces)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self._finish([f for f in self.bm.faces if f not in old], mat, flat)

    def make(self, name, parent=None, loc=(0, 0, 0)):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for n in self.mats:
            me.materials.append(material(n))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = loc
        if parent:
            ob.parent = parent
        return ob


def wheels(b, xs, y, r=0.11, w=0.08):
    for x in xs:
        for s in (-1, 1):
            b.cyl((x, s * y, r), r, w, "pneu", "Y", 14, bevel=0.015)
            b.cyl((x, s * (y + w / 2 + 0.002), r), r * 0.5, 0.012, "roda", "Y", 10)


def lights(b, L, z, y, w=0.1, h=0.05):
    for s in (-1, 1):
        b.box((L / 2 + 0.002, s * y, z), (0.03, w, h), "farol", 0.01)
        b.box((-L / 2 - 0.002, s * y, z), (0.03, w * 0.9, h), "lanterna", 0.01)


def person(b, x, y, z, shirt="pintura", helmet=None, scale=1.0, lean=0.0):
    """Gente simples (de cima e de lado): tronco, braços, cabeça; z = altura do quadril."""
    k = scale
    b.box((x, y, z + 0.13 * k), (0.12 * k, 0.2 * k, 0.24 * k), shirt, 0.05 * k)
    b.sphere((x + lean, y, z + 0.33 * k), 0.075 * k, "pele", (12, 8))
    if helmet:
        b.sphere((x + lean, y, z + 0.35 * k), (0.088 * k, 0.088 * k, 0.08 * k), helmet, (12, 8))
        b.box((x + lean + 0.06 * k, y, z + 0.34 * k), (0.03 * k, 0.11 * k, 0.05 * k), "vidro", 0.01)
    else:
        b.sphere((x + lean - 0.01, y, z + 0.37 * k), (0.078 * k, 0.08 * k, 0.05 * k), "cabelo", (12, 8))


# ───────── veículos ─────────
def carro(kind):
    L, W = 1.25, 0.6
    b = Build()
    b.box((0, 0, 0.21), (L, W, 0.2), "pintura", 0.07)
    b.box((-0.05, 0, 0.375), (0.68, W - 0.08, 0.17), "vidro", 0.05)
    b.box((-0.07, 0, 0.465), (0.56, W - 0.1, 0.035), "pintura", 0.015)
    for x in (0.3, -0.4):   # colunas
        b.box((x * 0.93, 0, 0.38), (0.06, W - 0.075, 0.17), "pintura", 0.02)
    b.box((L / 2 + 0.01, 0, 0.14), (0.04, W - 0.02, 0.06), "cromo", 0.02)
    b.box((-L / 2 - 0.01, 0, 0.14), (0.04, W - 0.02, 0.06), "cromo", 0.02)
    wheels(b, (0.38, -0.38), 0.26)
    lights(b, L, 0.24, 0.2)
    if kind == "taxi":
        b.box((-0.07, 0, 0.51), (0.14, 0.26, 0.06), "amarelo" if False else "branco", 0.02)
    return b


def van():
    L, W = 1.55, 0.66
    b = Build()
    b.box((0, 0, 0.32), (L, W, 0.44), "pintura", 0.08)
    b.box((0.05, 0, 0.44), (1.2, W + 0.006, 0.14), "vidro", 0.03)
    b.box((L / 2 - 0.02, 0, 0.42), (0.06, W - 0.1, 0.16), "vidro", 0.02)
    b.box((L / 2 + 0.01, 0, 0.14), (0.04, W - 0.02, 0.06), "cromo", 0.02)
    wheels(b, (0.5, -0.5), 0.29)
    lights(b, L, 0.24, 0.22)
    return b


def caminhao():
    L, W = 2.3, 0.7
    b = Build()
    cx = L / 2 - 0.33
    b.box((cx, 0, 0.34), (0.62, W - 0.04, 0.48), "pintura", 0.07)
    b.box((cx + 0.2, 0, 0.47), (0.24, W - 0.03, 0.16), "vidro", 0.03)
    b.box((-0.34, 0, 0.47), (1.58, W, 0.66), "branco", 0.05)
    for s in (-1, 1):
        b.box((-0.34, s * (W / 2 + 0.003), 0.42), (1.4, 0.01, 0.1), "pintura", 0.0)
    b.box((-0.34, 0, 0.12), (1.6, 0.3, 0.06), "preto", 0.0)
    wheels(b, (cx, -0.4, -0.95), 0.3, 0.12, 0.09)
    lights(b, L, 0.22, 0.24)
    return b


def onibus():
    L, W = 2.9, 0.74
    b = Build()
    b.box((0, 0, 0.47), (L, W, 0.72), "pintura", 0.09)
    b.box((-0.05, 0, 0.6), (2.6, W + 0.006, 0.22), "vidro", 0.03)
    b.box((L / 2 + 0.002, 0, 0.55), (0.04, W - 0.12, 0.34), "vidro", 0.03)
    b.box((0.2, 0, 0.86), (0.7, 0.4, 0.08), "branco", 0.03)
    b.box((-0.8, 0, 0.86), (0.4, 0.34, 0.06), "branco", 0.02)
    b.box((L / 2 + 0.01, 0, 0.15), (0.04, W - 0.02, 0.07), "cromo", 0.02)
    wheels(b, (0.95, -0.9), 0.33, 0.13, 0.1)
    lights(b, L, 0.28, 0.25, 0.12, 0.07)
    return b


def moto():
    L = 0.85
    b = Build()
    for x in (0.3, -0.3):
        b.cyl((x, 0, 0.13), 0.13, 0.06, "pneu", "Y", 14, bevel=0.012)
    b.box((0.0, 0, 0.27), (0.5, 0.16, 0.14), "preto", 0.05)
    b.box((0.18, 0, 0.36), (0.18, 0.18, 0.12), "pintura", 0.05)
    b.box((0.3, 0, 0.42), (0.04, 0.4, 0.03), "cromo", 0.01)
    b.box((L / 2 - 0.02, 0, 0.32), (0.04, 0.08, 0.06), "farol", 0.01)
    b.box((-L / 2 + 0.03, 0, 0.3), (0.04, 0.08, 0.05), "lanterna", 0.01)
    person(b, -0.05, 0, 0.34, "preto", helmet="pintura", lean=0.04)
    for s in (-1, 1):
        b.box((0.12, s * 0.12, 0.5), (0.3, 0.05, 0.05), "preto", 0.02)
    return b


def bike():
    b = Build()
    for x in (0.25, -0.25):
        b.cyl((x, 0, 0.14), 0.14, 0.03, "pneu", "Y", 16)
        b.cyl((x, 0, 0.14), 0.05, 0.035, "roda", "Y", 8)
    b.box((0.0, 0, 0.24), (0.5, 0.03, 0.03), "pintura", 0.0)
    b.box((0.1, 0, 0.3), (0.03, 0.03, 0.2), "pintura", 0.0)
    b.box((0.25, 0, 0.38), (0.03, 0.34, 0.03), "cromo", 0.0)
    person(b, -0.05, 0, 0.36, "pintura", lean=0.05, scale=0.95)
    for s in (-1, 1):
        b.box((0.1, s * 0.11, 0.53), (0.3, 0.04, 0.04), "pele", 0.015)
        b.box((-0.02, s * 0.07, 0.24), (0.06, 0.06, 0.2), "jeans", 0.02)
    return b


def sorvete():
    b = Build()
    b.box((0.18, 0, 0.32), (0.46, 0.42, 0.36), "branco", 0.05)
    b.box((0.18, 0, 0.27), (0.465, 0.425, 0.06), "rosa", 0.0)
    for s in (-1, 1):
        b.cyl((0.18, s * 0.21, 0.09), 0.09, 0.04, "pneu", "Y", 12)
    b.box((0.18, 0, 0.75), (0.03, 0.03, 0.5), "cromo", 0.0)
    cols = ["rosa", "branco", "verde_agua", "branco", "amarelo", "branco", "rosa", "branco"]
    tip, R, h = Vector((0.18, 0, 1.06)), 0.42, 0.16
    for i in range(8):
        a0, a1 = 2 * math.pi * i / 8, 2 * math.pi * (i + 1) / 8
        p0 = tip + Vector((math.cos(a0) * R, math.sin(a0) * R, -h))
        p1 = tip + Vector((math.cos(a1) * R, math.sin(a1) * R, -h))
        b.poly([tip, p0, p1], [(0, 1, 2)], cols[i])
        b.poly([tip, p1, p0], [(0, 1, 2)], cols[i])
    b.box((-0.1, 0, 0.45), (0.04, 0.3, 0.03), "cromo", 0.0)
    person(b, -0.27, 0, 0.3, "pintura")
    for s in (-1, 1):
        b.box((-0.27, s * 0.06, 0.15), (0.07, 0.07, 0.3), "jeans", 0.02)
    return b


VEHICLES = {"carro": lambda: carro("carro"), "taxi": lambda: carro("taxi"), "van": van, "caminhao": caminhao,
            "onibus": onibus, "moto": moto, "bike": bike, "sorvete": sorvete}


# ───────── cenário ─────────
def caixa():
    b = Build()
    W, D, H, t = 0.8, 0.6, 0.42, 0.025
    b.box((0, 0, t / 2), (W, D, t), "papelao_escuro")
    b.box((0, -D / 2 + t / 2, H / 2), (W, t, H), "papelao", 0.005)
    b.box((0, D / 2 - t / 2, H / 2), (W, t, H), "papelao", 0.005)
    b.box((-W / 2 + t / 2, 0, H / 2), (t, D, H), "papelao", 0.005)
    b.box((W / 2 - t / 2, 0, H / 2), (t, D, H), "papelao", 0.005)
    b.box((0, 0, 0.04), (W - 0.06, D - 0.06, 0.03), "papelao_escuro")
    for s in (-1, 1):   # abas abertas para os lados
        b.box((s * (W / 2 + 0.12), 0, H + 0.07), (0.26, D, t), "papelao", 0.005, rot=Matrix.Rotation(s * -0.65, 3, "Y"))
    b.box((0, -D / 2 - 0.004, H * 0.55), (0.7, 0.006, 0.05), "papelao_escuro")   # fita
    # coração na frente
    hv, hf = [], []
    for i in range(24):
        a = 2 * math.pi * i / 24
        x = 16 * math.sin(a) ** 3
        z = 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)
        hv.append((x * 0.0045, -D / 2 - 0.008, H * 0.42 + z * 0.0045))
    hv.append((0, -D / 2 - 0.008, H * 0.42))
    for i in range(24):
        hf.append((24, (i + 1) % 24, i))
    b.poly(hv, hf, "coracao")
    return b


def peixe():
    b = Build()
    b.sphere((0, 0, 0), (0.17, 0.06, 0.1), "peixe", (14, 10))
    b.poly([(-0.14, 0, 0), (-0.27, 0.0, 0.1), (-0.27, 0.0, -0.1)], [(0, 1, 2), (0, 2, 1)], "peixe")
    b.poly([(0.0, 0, 0.08), (-0.08, 0, 0.15), (0.06, 0, 0.1)], [(0, 1, 2), (0, 2, 1)], "peixe_claro")
    for s in (-1, 1):
        b.sphere((0.1, s * 0.048, 0.025), 0.022, "branco", (8, 6))
        b.sphere((0.112, s * 0.062, 0.025), 0.011, "preto", (8, 6))
    return b


def poca():
    b = Build()
    vs, n = [(0, 0, 0)], 20
    for i in range(n):
        a = 2 * math.pi * i / n
        r = 1 + 0.12 * math.sin(3 * a) + 0.08 * math.cos(5 * a + 1)
        vs.append((math.cos(a) * 0.42 * r, math.sin(a) * 0.3 * r, 0))
    b.poly(vs, [(0, (i + 1) % n + 1, i + 1) for i in range(n)], "agua")
    return b


def arvore(k=0):
    b = Build()
    b.cyl((0, 0, 0.35), 0.07, 0.7, "tronco", "Z", 7, r2=0.05, flat=True)
    folhas = [((0, 0, 0.85), 0.42), ((0.18, 0.05, 1.05), 0.3), ((-0.15, -0.05, 1.1), 0.28)] if k == 0 else [((0, 0, 0.8), 0.36), ((0, 0, 1.12), 0.28), ((0, 0, 1.36), 0.18)]
    for i, (c, r) in enumerate(folhas):
        b.sphere(c, r, "folha" if i % 2 == 0 else "folha_clara", flat=True, ico=1)
    return b


def arbusto():
    b = Build()
    for c, r in (((0, 0, 0.18), 0.24), ((0.2, 0.05, 0.14), 0.18), ((-0.2, -0.03, 0.13), 0.17)):
        b.sphere(c, r, "folha_clara", flat=True, ico=1)
    for c in ((0.1, -0.2, 0.28), (-0.12, -0.15, 0.24), (0.25, -0.1, 0.2)):
        b.sphere(c, 0.035, "flor", (6, 4), flat=True)
    return b


def poste():
    b = Build()
    b.cyl((0, 0, 0.05), 0.08, 0.1, "poste", "Z", 10)
    b.cyl((0, 0, 0.9), 0.035, 1.8, "poste", "Z", 8)
    b.box((0.18, 0, 1.78), (0.4, 0.05, 0.04), "poste", 0.01)
    b.box((0.34, 0, 1.73), (0.16, 0.12, 0.06), "poste", 0.02)
    b.box((0.34, 0, 1.69), (0.12, 0.09, 0.02), "farol")
    return b


def hidrante():
    b = Build()
    b.cyl((0, 0, 0.13), 0.06, 0.26, "hidrante", "Z", 12, bevel=0.01)
    b.sphere((0, 0, 0.27), (0.065, 0.065, 0.05), "hidrante", (12, 6))
    b.cyl((0, 0, 0.02), 0.085, 0.04, "hidrante", "Z", 12)
    b.cyl((0, 0, 0.17), 0.03, 0.18, "cromo", "Y", 8)
    return b


def casa(w, h, wall, kind):
    """Sobrado com janelas, porta e cornija; frente em -Y (y = 0), fundo em +Y."""
    b = Build()
    d = 1.2
    b.box((0, d / 2, h / 2), (w, d, h), wall)
    b.box((0, d / 2 - 0.02, h + 0.05), (w + 0.06, d + 0.1, 0.1), "moldura", 0.02)
    if kind == 1:   # telhado inclinado
        b.poly([(-w / 2 - 0.05, -0.08, h + 0.1), (w / 2 + 0.05, -0.08, h + 0.1), (w / 2 + 0.05, d * 0.5, h + 0.55), (-w / 2 - 0.05, d * 0.5, h + 0.55)], [(0, 1, 2, 3)], "telhado")
        b.poly([(-w / 2 - 0.05, -0.08, h + 0.1), (-w / 2 - 0.05, d * 0.5, h + 0.55), (w / 2 + 0.05, d * 0.5, h + 0.55), (w / 2 + 0.05, -0.08, h + 0.1)], [(0, 1, 2, 3)], "telhado")
    floors = max(1, int((h - 0.2) // 0.75))
    cols = max(1, int(w // 0.55))
    for f in range(floors):
        z = 0.95 + f * 0.75 if f else None
        for c in range(cols):
            x = -w / 2 + (c + 0.5) * w / cols
            if f == 0:
                continue
            b.box((x, -0.02, z), (0.32, 0.05, 0.38), "moldura", 0.01)
            b.box((x, -0.04, z), (0.24, 0.03, 0.3), "vidro", 0.005)
            b.box((x, -0.06, z - 0.21), (0.36, 0.1, 0.04), "moldura", 0.01)
    # térreo: porta + vitrine/janela
    dx = -w / 2 + 0.35
    b.box((dx, -0.02, 0.3), (0.34, 0.05, 0.6), "moldura", 0.01)
    b.box((dx, -0.035, 0.29), (0.26, 0.03, 0.56), "porta", 0.01)
    b.sphere((dx + 0.08, -0.06, 0.29), 0.018, "cromo", (6, 4))
    if w > 1.2:
        b.box((dx + 0.62, -0.02, 0.36), (0.6, 0.05, 0.4), "moldura", 0.01)
        b.box((dx + 0.62, -0.04, 0.36), (0.52, 0.03, 0.32), "vidro", 0.005)
    if kind == 2:   # toldo listrado de loja
        n = 7
        for i in range(n):
            x0 = -w / 2 + 0.05 + i * (w - 0.1) / n
            x1 = x0 + (w - 0.1) / n
            b.poly([(x0, 0.0, 0.78), (x1, 0.0, 0.78), (x1, -0.32, 0.62), (x0, -0.32, 0.62)], [(0, 1, 2, 3), (0, 3, 2, 1)], "toldo1" if i % 2 == 0 else "branco")
    b.box((0, -0.01, 0.04), (w, 0.04, 0.08), "moldura")
    return b


def props():
    out = {"caixa": caixa(), "peixe": peixe(), "poca": poca(), "arvore": arvore(0), "arvore2": arvore(1), "arbusto": arbusto(),
           "poste": poste(), "hidrante": hidrante()}
    for i, (w, h, wall, kind) in enumerate([(2.0, 2.3, "parede1", 0), (1.6, 1.8, "parede2", 1), (2.4, 2.4, "parede3", 2),
                                            (1.8, 2.0, "parede4", 0), (2.0, 1.6, "parede5", 1), (2.2, 2.2, "parede2", 2)]):
        out[f"casa{i + 1}"] = casa(w, h, wall, kind)
    return out


def export(path, objs):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                              export_materials="EXPORT", export_apply=True)
    print("GLB", path, os.path.getsize(path), "bytes")


def main():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    os.makedirs(OUT, exist_ok=True)
    vs = [f().make(k) for k, f in VEHICLES.items()]
    export(os.path.join(OUT, "veiculos.glb"), vs)
    ps = [b.make(k) for k, b in props().items()]
    export(os.path.join(OUT, "cenario.glb"), ps)
    if "--folha" in ARGS:
        x = 0.0
        for o in vs:
            o.location = (x, 0, 0)
            x += 3.2 if o.name in ("onibus", "caminhao") else 1.9
        x = 0.0
        for o in ps:
            o.location = (x, 2.6, 0)
            x += 2.6 if o.name.startswith("casa") else 1.3
        sc = bpy.context.scene
        w = bpy.data.worlds.new("mundo")
        sc.world = w
        w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.82, 0.95, 1)
        sun = bpy.data.lights.new("sol", "SUN")
        sun.energy = 3.2
        so = bpy.data.objects.new("sol", sun)
        so.rotation_euler = (math.radians(50), math.radians(-25), math.radians(-35))
        sc.collection.objects.link(so)
        me = bpy.data.meshes.new("chao")
        me.from_pydata([(-5, -5, 0), (40, -5, 0), (40, 10, 0), (-5, 10, 0)], [], [(0, 1, 2, 3)])
        g = bpy.data.objects.new("chao", me)
        sc.collection.objects.link(g)
        cam = bpy.data.cameras.new("cam")
        cam.type = "ORTHO"
        cam.ortho_scale = 17
        co = bpy.data.objects.new("cam", cam)
        sc.collection.objects.link(co)
        t = Vector((8.5, 1.4, 0.4))
        az, el = math.radians(35), math.radians(32)
        co.location = t + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * 30
        co.rotation_euler = (t - co.location).to_track_quat("-Z", "Y").to_euler()
        sc.camera = co
        sc.render.engine = "CYCLES"
        sc.cycles.samples = 48
        sc.cycles.use_denoising = True
        sc.view_settings.view_transform = "Standard"
        sc.render.resolution_x, sc.render.resolution_y = 1600, 800
        sc.render.filepath = ARGS[ARGS.index("--folha") + 1]
        bpy.ops.render.render(write_still=True)


main()
