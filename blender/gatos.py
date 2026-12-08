# Gatos 3D da Travessia do Ik (low-poly "kawaii", sentados): um modelo por raça, exportado em models/gatos.glb,
# e uma miniatura PNG por raça em models/racas/<id>.png (para o menu).
#
# Rodar (Blender 5.x):
#   flatpak run --filesystem=$PWD org.blender.Blender -b --factory-startup --python-exit-code 1 -P "$PWD/blender/gatos.py"
#   (opções depois de --: "--so-glb" pula as miniaturas, "--folha arquivo.png" renderiza todas lado a lado para conferir,
#    "--low" faz a versão low poly — poucos segmentos, faces chapadas e uma cor por face — em models/low/gatos.glb)
#
# Eixos no Blender: Z para cima, o gato olha para -Y. No glTF/three.js isso vira Y para cima e o gato olhando para +Z.
# Cada gato é um "empty" gato_<id> com os filhos: corpo, cabeca (com orelhas, focinho, nariz), olhos (filho da
# cabeça, para piscar escalando em Z) e rabo (origem na base, para balançar). Cores das pelagens = cor por face
# (atributo "Col"); dois materiais para todos: "pelo" e "olho" (brilhante).
import bpy, bmesh, math, os, sys
from mathutils import Vector, noise

assert bpy.app.version >= (5, 0, 0), bpy.app.version_string
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOW = "--low" in ARGS
OUT = os.path.join(ROOT, "models", "low") if LOW else os.path.join(ROOT, "models")


def lowseg(n, k=0.4, least=4):
    """No modo low poly, bem menos segmentos (mínimo `least`)."""
    return max(least, round(n * k)) if LOW else n

BREEDS = [  # mesmas cores do cats.js (2D)
    dict(id="caramelo", base="#e8a050", dark="#b8641f", light="#f8dcb0", pattern="tabby", eyes="#8cc63f"),
    dict(id="preto", base="#2b2a31", dark="#1a191e", light="#2b2a31", pattern="solid", eyes="#f2c230", nose="#6a5a60", dark_fur=True),
    dict(id="siames", base="#f1e4cc", dark="#4f3a2c", light="#faf3e6", pattern="points", eyes="#4fa3f0"),
    dict(id="persa", base="#f6f3ee", dark="#d9d1c4", light="#ffffff", pattern="solid", eyes="#e88a2a", fluffy=1.0, flat=True),
    dict(id="mainecoon", base="#8b6a4b", dark="#4b3524", light="#eadfcd", pattern="tabby", eyes="#d9b13b", fluffy=0.7, tufts=True, big=True),
    dict(id="sphynx", base="#efc4b1", dark="#d39985", light="#f6d7c9", pattern="wrinkles", eyes="#8fd06a", bigEars=True, hairless=True),
    dict(id="tuxedo", base="#2b2a31", dark="#1a191e", light="#f7f7f5", pattern="tuxedo", eyes="#9bd14a", dark_fur=True),
    dict(id="azul", base="#8592a6", dark="#6c7890", light="#9aa6b8", pattern="solid", eyes="#54c37a", nose="#7a6c80"),
    dict(id="tricolor", base="#f7f2ea", dark="#2e2a2e", light="#ffffff", patch="#e38b3b", pattern="calico", eyes="#d9a640"),
    dict(id="rajado", base="#a6a6ab", dark="#56575e", light="#e3e3e6", pattern="tabby", eyes="#a2cc52"),
    dict(id="bengal", base="#e2a960", dark="#5c3b1f", light="#f6e2bf", pattern="spots", eyes="#7fc35a"),
    dict(id="branco", base="#fbfbf8", dark="#e3e1da", light="#ffffff", pattern="solid", eyes="#5aa8f0", oddEyes="#e8b03a"),
]


# ───────── utilidades ─────────
def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(h):
    h = h.lstrip("#")
    return Vector([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, k):
    return a.lerp(b, max(0.0, min(1.0, k)))


def frac(x):
    return x - math.floor(x)


def clean():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)


def material(name, rough, spec=0.5, coat=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    a = nt.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Col"
    nt.links.new(a.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Specular IOR Level"].default_value = spec
    bsdf.inputs["Coat Weight"].default_value = coat
    return m


class Part:
    """Junta pedaços (com uma tag cada) num bmesh; no fim pinta cada face pela função de cor e vira objeto."""

    def __init__(self):
        self.bm = bmesh.new()
        self.tag = self.bm.faces.layers.int.new("tag")
        self.u = self.bm.verts.layers.float.new("u")      # posição ao longo do rabo (0 base, 1 ponta)
        self.tags = []

    def add(self, build, name):
        """build(bm) cria geometria nova; marca as faces novas com a tag."""
        old = set(self.bm.faces)
        build(self.bm)
        if name not in self.tags:
            self.tags.append(name)
        t = self.tags.index(name)
        for f in self.bm.faces:
            if f not in old:
                f[self.tag] = t

    def ellipsoid(self, c, r, name, seg=(20, 14), deform=None, fluff=0.0, seed=0.0):
        seg = (lowseg(seg[0], least=6), lowseg(seg[1]))

        def b(bm):
            res = bmesh.ops.create_uvsphere(bm, u_segments=seg[0], v_segments=seg[1], radius=1.0)
            for v in res["verts"]:
                p = Vector((v.co.x * r[0], v.co.y * r[1], v.co.z * r[2]))
                if deform:
                    p = deform(p, v.co.copy())
                if fluff:     # pelo volumoso: empurra para fora em tufos (ruído)
                    n = noise.noise(v.co * 3.0 + Vector((seed, seed * 0.7, 1.3)))
                    p = p * (1 + fluff * (0.05 + 0.07 * max(0.0, n)))
                v.co = p + Vector(c)
        self.add(b, name)

    def capsule(self, a, b_, rad, name, seg=10):
        a, b_ = Vector(a), Vector(b_)
        L = (b_ - a).length

        def b(bm):
            res = bmesh.ops.create_uvsphere(bm, u_segments=lowseg(seg, 0.6, 5), v_segments=lowseg(8, 0.5), radius=1.0)
            axis = (b_ - a).normalized()
            q = Vector((0, 0, 1)).rotation_difference(axis)
            for v in res["verts"]:
                p = Vector((v.co.x * rad, v.co.y * rad, v.co.z * rad + (L / 2 if v.co.z > 0 else -L / 2)))
                v.co = q @ p + (a + b_) / 2
        self.add(b, name)

    def tube(self, pts, radii, name, ring=8, steps=18):
        """Tubo liso por uma curva Catmull-Rom (rabo). Marca u (0..1) nos vértices."""
        P = [Vector(p) for p in pts]
        ring, steps = lowseg(ring, 0.6, 5), lowseg(steps, 0.45)

        def cr(t):
            n = len(P) - 1
            s = min(t * n, n - 1e-6)
            i = int(s)
            u = s - i
            p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, n)]
            return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)

        def b(bm):
            rings = []
            prev_n = Vector((1, 0, 0))
            for k in range(steps + 1):
                t = k / steps
                c = cr(t)
                d = (cr(min(1, t + 0.01)) - cr(max(0, t - 0.01))).normalized()
                side = prev_n - d * prev_n.dot(d)
                side.normalize()
                up = d.cross(side)
                rr = radii[0] + (radii[1] - radii[0]) * t
                vs = []
                for j in range(ring):
                    a = 2 * math.pi * j / ring
                    v = bm.verts.new(c + (side * math.cos(a) + up * math.sin(a)) * rr)
                    v[self.u] = t
                    vs.append(v)
                rings.append(vs)
                prev_n = side
            for k in range(steps):
                for j in range(ring):
                    a, b2 = rings[k][j], rings[k][(j + 1) % ring]
                    c2, d2 = rings[k + 1][(j + 1) % ring], rings[k + 1][j]
                    bm.faces.new((a, b2, c2, d2))
            for vs, endp, sign in ((rings[0], cr(0), -1), (rings[-1], cr(1) + (cr(1) - cr(0.97)).normalized() * radii[1] * 0.6, 1)):
                tip = bm.verts.new(endp)
                tip[self.u] = 0.0 if sign < 0 else 1.0
                for j in range(ring):
                    f = (vs[j], vs[(j + 1) % ring], tip) if sign > 0 else (vs[(j + 1) % ring], vs[j], tip)
                    bm.faces.new(f)
        self.add(b, name)

    def poly(self, verts, faces, name):
        def b(bm):
            vs = [bm.verts.new(Vector(v)) for v in verts]
            for f in faces:
                bm.faces.new([vs[i] for i in f])
        self.add(b, name)

    def build(self, name, color_fn, mat, origin=(0, 0, 0), parent=None, smooth=True):
        bm = self.bm
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = Vector(origin)
        for v in bm.verts:
            v.co -= o
        bm.verts.index_update()
        cols = []   # cor por vértice (transições suaves entre as manchas)
        for v in bm.verts:
            tag = self.tags[v.link_faces[0][self.tag]] if v.link_faces else self.tags[0]
            col = color_fn(tag, v.co + o, v[self.u], v.normal)
            cols.append([lin(x) for x in col] + [1.0])
        if LOW:   # uma cor por face, tirada do centro dela: manchas em blocos, bem low poly
            fcols = []
            for f in bm.faces:
                c = f.calc_center_median()
                u = sum(v[self.u] for v in f.verts) / len(f.verts)
                col = color_fn(self.tags[f[self.tag]], c + o, u, f.normal)
                fcols.append([lin(x) for x in col] + [1.0])
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        if LOW:
            attr = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
            for p in me.polygons:
                for li in p.loop_indices:
                    attr.data[li].color = fcols[p.index]
        else:
            attr = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
            for i, c in enumerate(cols):
                attr.data[i].color = c
        me.color_attributes.active_color = attr
        bm.free()
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = smooth and not LOW
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = o
        if parent:
            ob.parent = parent
            ob.location = o - parent_world(parent)
        return ob


def parent_world(p):
    loc = Vector((0, 0, 0))
    while p:
        loc += p.location
        p = p.parent
    return loc


# ───────── pelagens ─────────
def fur_color(b):
    base, dark, light = rgb(b["base"]), rgb(b["dark"]), rgb(b["light"])
    patch = rgb(b.get("patch", b["base"]))
    P = b["pattern"]
    pink = rgb("#8a6a70") if b.get("dark_fur") else rgb("#f3a5b3")
    nose = rgb(b.get("nose", "#e7869a"))
    mouth = rgb("#a8999f") if b.get("dark_fur") else rgb("#5a3a34")

    def f(tag, p, u, n):
        if tag == "orelha_dentro":
            return pink
        if tag == "nariz":
            return nose
        if tag == "boca":
            return mouth
        head = tag in ("cabeca", "focinho", "bochecha", "orelha", "tufo")
        muzzle = tag == "focinho" or (head and p.y < -0.2 and p.z < 0.5 and abs(p.x) < 0.13)
        chest = tag == "corpo" and p.y < -0.06 and 0.06 < p.z < 0.4 and abs(p.x) < 0.14
        paw = tag in ("pata", "pe")
        if P == "tabby":
            if muzzle or chest or (paw and p.z < 0.06):
                return light
            if tag == "rabo":
                return dark if frac(u * 6.5) < 0.38 else base
            if tag == "corpo" and p.y > -0.1 and frac(p.z * 8.5 + abs(p.x) * 3) < 0.34:
                return dark
            if tag == "pe" and frac(p.y * 12) < 0.35:
                return dark
            if head and p.z > 0.6 and p.y > -0.24 and frac(p.x * 11 + 0.5) < 0.36:
                return dark
            if tag in ("cabeca", "bochecha") and abs(p.x) > 0.17 and p.z < 0.56 and frac(p.z * 15) < 0.4:
                return dark
            return base
        if P == "spots":
            if muzzle or chest:
                return light
            if tag in ("corpo", "pe", "rabo", "cabeca") and noise.noise(p * 15 + Vector((3, 1, 2))) > 0.28 and not (head and p.z < 0.55):
                return dark
            return base
        if P == "calico":
            if muzzle or chest or paw:
                return base
            n1 = noise.noise(p * 4.5 + Vector((7, 2, 5)))
            n2 = noise.noise(p * 4.5 + Vector((1, 9, 4)))
            if tag == "rabo":
                return patch if u < 0.5 else dark
            if n1 > 0.12:
                return patch
            if n2 > 0.22:
                return dark
            return base
        if P == "tuxedo":
            if paw or muzzle or chest:
                return light
            if head and p.y < -0.18 and abs(p.x) < 0.035 and p.z < 0.64:
                return light
            if tag == "rabo" and u > 0.85:
                return light
            return base
        if P == "points":
            if tag in ("orelha", "rabo") or (paw and p.z < 0.12):
                return dark
            if head:
                d = (p - Vector((0, -0.26, 0.46))).length
                return mix(base, dark, (0.16 - d) / 0.07)
            return mix(base, dark, 0.12 if p.y > 0.05 else 0.0)
        if P == "wrinkles":
            if head and p.z > 0.58 and p.y < -0.04 and abs(p.x) < 0.14 and frac(p.z * 30) < 0.3:
                return dark
            if tag == "corpo" and p.y < -0.12 and 0.25 < p.z < 0.36 and frac(p.z * 30) < 0.3:
                return dark
            return base
        if muzzle and P == "solid" and not b.get("dark_fur"):
            return mix(base, light, 0.5)
        return base
    return f


def eye_color(b):
    def f(tag, p, u, n):
        if tag == "brilho":
            return Vector((1, 1, 1))
        if tag == "pupila":
            return rgb("#15100e")
        if tag == "iris":
            return rgb(b["oddEyes"]) if (b.get("oddEyes") and p.x > 0) else rgb(b["eyes"])
        return Vector((1, 0, 1))
    return f


# ───────── um gato ─────────
def make_cat(b, x_offset=0.0):
    big = 1.12 if b.get("big") else 1.0
    flat, fluffy, hairless = b.get("flat", False), b.get("fluffy", 0.0), b.get("hairless", False)
    root = bpy.data.objects.new("gato_" + b["id"], None)
    bpy.context.scene.collection.objects.link(root)
    fur, eye = material("pelo", 0.72, 0.35), material("olho", 0.08, 0.8, coat=0.6)
    colf = fur_color(b)

    # corpo (sentado: um "ovo" mais largo embaixo), quadris, patas da frente e pés
    body = Part()
    bw = 0.17 if hairless else 0.2

    def egg(p, unit):
        k = 1 + 0.2 * (1 - (unit.z + 1) / 2)
        return Vector((p.x * k, p.y * k, p.z))
    body.ellipsoid((0, 0.04, 0.21), (bw, 0.21, 0.21), "corpo", (26, 16), egg, fluffy, 1.0)
    for s in (-1, 1):
        body.ellipsoid((s * 0.13, 0.1, 0.1), (0.085, 0.13, 0.095), "corpo", (12, 8), None, fluffy * 0.6, 2 + s)
        body.capsule((s * 0.075, -0.115, 0.22), (s * 0.08, -0.13, 0.045), 0.045, "pata")
        body.ellipsoid((s * 0.08, -0.155, 0.03), (0.05, 0.06, 0.032), "pata", (10, 6))
        body.ellipsoid((s * 0.155, -0.03, 0.03), (0.055, 0.085, 0.032), "pe", (10, 6))
    if b.get("big"):  # juba do Maine Coon
        body.ellipsoid((0, -0.08, 0.33), (0.2, 0.12, 0.1), "corpo", (16, 8), None, 1.4, 5)
    corpo = body.build("corpo", colf, fur, origin=(0, 0, 0), parent=root)

    # cabeça (origem no pescoço, para poder inclinar), focinho, nariz, boca, orelhas
    head = Part()
    hc = Vector((0, -0.06, 0.5))
    hr = (0.27, 0.2, 0.22) if flat else (0.25, 0.21, 0.205)

    def cheeks(p, unit):
        k = 1 + (0.1 if unit.z < 0 else 0.0) * (1 - abs(unit.z))
        return Vector((p.x * k, p.y, p.z))
    head.ellipsoid(hc, hr, "cabeca", (30, 18), cheeks, fluffy * 1.2, 4.0)
    fy = hc.y - hr[1] + (0.04 if flat else 0.025)
    for s in (-1, 1):
        head.ellipsoid((s * 0.045, fy, 0.44), (0.058, 0.04, 0.045), "focinho", (10, 6))
    head.ellipsoid((0, fy - 0.01, 0.415), (0.035, 0.03, 0.028), "focinho", (8, 6))
    head.ellipsoid((0, fy - 0.035, 0.47 if not flat else 0.465), (0.03, 0.018, 0.02), "nariz", (10, 6))
    # orelhas: pirâmide de 3 lados, com a parte de dentro rosa
    eh = 0.25 if b.get("bigEars") else (0.12 if flat else 0.18)
    ew = 0.11 if b.get("bigEars") else (0.075 if flat else 0.09)
    for s in (-1, 1):
        ang = math.radians(22 if not flat else 32) * s
        base = Vector((s * (0.15 if not flat else 0.17), -0.06, 0.65 if not flat else 0.64))

        def T(v, ang=ang, base=base):
            v = Vector(v)
            x = v.x * math.cos(ang) + v.z * math.sin(ang)
            z = -v.x * math.sin(ang) + v.z * math.cos(ang)
            return tuple(Vector((x, v.y, z)) + base)
        verts = [T((-ew, 0, -0.04)), T((ew, 0, -0.04)), T((0, 0.08, -0.04)), T((0, 0.015, eh))]
        head.poly(verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], "orelha")
        k = eh / (eh + 0.04)
        inner = [T((-ew * 0.6, -0.004, -0.0)), T((ew * 0.6, -0.004, -0.0)), T((0, 0.006 * k - 0.004, eh * 0.75))]
        head.poly(inner, [(0, 1, 2)], "orelha_dentro")
        if b.get("tufts"):
            tv = [T((-0.025, 0.004, eh - 0.05)), T((0.025, 0.004, eh - 0.05)), T((0, 0.03, eh - 0.05)), T((s * 0.01, 0.012, eh + 0.06))]
            head.poly(tv, [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], "tufo")
        if fluffy:  # tufos nas bochechas
            for k2 in range(3):
                c = Vector((s * (hr[0] + 0.0), hc.y - 0.03 + k2 * 0.04, 0.42 + k2 * 0.025))
                head.poly([c + Vector((0, -0.03, 0.03)), c + Vector((0, 0.03, 0.02)), c + Vector((s * 0.07, 0, -0.03)), c + Vector((-s * 0.04, 0, -0.01))],
                          [(0, 1, 2), (1, 3, 2), (3, 0, 2), (0, 3, 1)], "bochecha")
    cabeca = head.build("cabeca", colf, fur, origin=(0, -0.04, 0.36), parent=root)

    # olhos: íris colorida, pupila e brilho; origem no meio dos olhos (piscar = escala em Z)
    eyes = Part()
    ez = 0.5 if flat else 0.52
    ex = 0.105 if flat else 0.095
    es = 1.15 if flat else 1.0
    for s in (-1, 1):
        x = s * ex
        # acha a superfície da cabeça nesse ponto para os olhos ficarem "colados"
        nx, nz = x / hr[0], (ez - hc.z) / hr[2]
        sy = hc.y - hr[1] * math.sqrt(max(0.0, 1 - nx * nx - nz * nz))
        eyes.ellipsoid((x, sy + 0.012, ez), (0.052 * es, 0.028, 0.062 * es), "iris", (14, 10))
        eyes.ellipsoid((x + s * 0.004, sy - 0.006, ez - 0.004), (0.024 * es, 0.012, 0.047 * es), "pupila", (10, 8))
        eyes.ellipsoid((x - 0.018 * es, sy - 0.013, ez + 0.024 * es), (0.014, 0.008, 0.014), "brilho", (8, 6))
    eyes.build("olhos", eye_color(b), eye, origin=(0, hc.y - hr[1], ez), parent=cabeca)

    # rabo: em "?" para cima atrás do corpo
    tr = 0.025 if hairless else (0.06 if fluffy else 0.04)
    tail = Part()
    tail.tube([(0, 0.2, 0.08), (0.02, 0.33, 0.1), (0.05, 0.42, 0.26), (0.04, 0.4, 0.44), (0.0, 0.32, 0.52)], (tr, tr * 0.75), "rabo")
    tail.build("rabo", colf, fur, origin=(0, 0.2, 0.08), parent=root)

    if big != 1.0:
        root.scale = (big, big, big)
    root.location = (x_offset, 0, 0)   # só no fim: os filhos foram posicionados com o gato na origem
    return root


# ───────── cena para conferir / miniaturas ─────────
def light_scene():
    w = bpy.data.worlds.new("mundo")
    bpy.context.scene.world = w
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.75, 0.82, 0.95, 1)
    bg.inputs["Strength"].default_value = 0.9
    sun = bpy.data.lights.new("sol", "SUN")
    sun.energy = 3.2
    sun.angle = math.radians(8)
    so = bpy.data.objects.new("sol", sun)
    so.rotation_euler = (math.radians(50), math.radians(-25), math.radians(-35))
    bpy.context.scene.collection.objects.link(so)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 48
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"


def camera(target, dist, az, el, ortho):
    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.ortho_scale = ortho
    co = bpy.data.objects.new("cam", cam)
    bpy.context.scene.collection.objects.link(co)
    t = Vector(target)
    d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el))))
    co.location = t + d * dist
    co.rotation_euler = (t - co.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = co
    return co


def ground(size, z=0.0, color=(0.85, 0.85, 0.85)):
    me = bpy.data.meshes.new("chao")
    s = size / 2
    me.from_pydata([(-s, -s, z), (s, -s, z), (s, s, z), (-s, s, z)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new("chao", me)
    m = bpy.data.materials.new("chao")
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
    me.materials.append(m)
    ob.is_shadow_catcher = True
    bpy.context.scene.collection.objects.link(ob)
    return ob


def export_glb(path, roots):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for r in roots:
        r.select_set(True)
        for c in r.children_recursive:
            c.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_materials="EXPORT", export_apply=True)


def main():
    clean()
    os.makedirs(OUT if LOW else os.path.join(OUT, "racas"), exist_ok=True)
    cats = [make_cat(b, i * 1.0) for i, b in enumerate(BREEDS)]
    export_glb(os.path.join(OUT, "gatos.glb"), cats)
    print("GLB", os.path.getsize(os.path.join(OUT, "gatos.glb")), "bytes")
    light_scene()
    sc = bpy.context.scene
    if "--folha" in ARGS:   # todos lado a lado, vista isométrica
        path = ARGS[ARGS.index("--folha") + 1]
        ground(40, 0, (0.9, 0.9, 0.9))
        for o in sc.objects:
            if o.name.startswith("gato_"):
                i = BREEDS.index(next(b for b in BREEDS if "gato_" + b["id"] == o.name))
                o.location = ((i % 6) * 0.8, (i // 6) * 1.0, 0)
        camera((2.0, 0.5, 0.35), 20, float(ARGS[ARGS.index("--az") + 1]) if "--az" in ARGS else 35, 30, 5.6)
        sc.render.resolution_x, sc.render.resolution_y = 1400, 800
        sc.render.film_transparent = False
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        return
    if "--so-glb" in ARGS or LOW:   # as miniaturas do menu são só da versão normal
        return
    sc.render.resolution_x = sc.render.resolution_y = 256
    for o in sc.objects:
        if o.name.startswith("gato_"):
            o.hide_render = True
    for b, o in zip(BREEDS, cats):
        o.hide_render = False
        for c in o.children_recursive:
            c.hide_render = False
        loc = o.location.copy()
        o.location = (0, 0, 0)
        camera((0, 0, 0.38), 10, 28, 16, 1.05 * (1.1 if b.get("big") else 1.0))
        sc.render.filepath = os.path.join(OUT, "racas", b["id"] + ".png")
        bpy.ops.render.render(write_still=True)
        o.location = loc
        o.hide_render = True
        for c in o.children_recursive:
            c.hide_render = True


main()
