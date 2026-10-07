"""
Diagrama de casos de uso inicial de ALFA (Figura 1 del Brief y de la Especificación).

Uso:  python3 docs/diagramas/casos-de-uso-inicial.py docs/diagramas/casos-de-uso-inicial.png
Requiere Pillow (pip install pillow). Las fuentes son las Arial de macOS; en otro sistema,
cambia la carpeta F por la de tus fuentes.

Versión 3.1: sin el Administrador de la plataforma, que es un rol interno de ALFA y no un
actor de la empresa cliente (observación de la profesora).
"""
from PIL import Image, ImageDraw, ImageFont

K = 3  # superresolución para bordes suaves
W, H = 1728, 1024
AZUL, RELLENO, LINEA, NEGRO = (31, 78, 121), (221, 232, 243), (85, 85, 85), (0, 0, 0)
F = '/System/Library/Fonts/Supplemental/'
titulo = ImageFont.truetype(F + 'Arial Bold.ttf', 40 * K)
negrita = ImageFont.truetype(F + 'Arial Bold.ttf', 25 * K)
normal = ImageFont.truetype(F + 'Arial.ttf', 28 * K)

im = Image.new('RGB', (W * K, H * K), 'white')
d = ImageDraw.Draw(im)
k = lambda *v: tuple(int(x * K) for x in v)

def bezier(p0, p1, p2, n=80):
    return [((1-t)**2*p0[0] + 2*(1-t)*t*p1[0] + t**2*p2[0],
             (1-t)**2*p0[1] + 2*(1-t)*t*p1[1] + t**2*p2[1]) for t in (i / n for i in range(n + 1))]

def linea(p0, p2, control=None):
    pts = bezier(p0, control, p2) if control else [p0, p2]
    d.line([k(*p) for p in pts], fill=LINEA, width=int(2.2 * K), joint='curve')

def texto(xy, t, fuente, color=NEGRO, interlineado=1.18):
    lineas = t.split('\n')
    alto = fuente.size * interlineado
    y0 = xy[1] * K - alto * (len(lineas) - 1) / 2
    for i, l in enumerate(lineas):
        d.text((xy[0] * K, y0 + i * alto), l, font=fuente, fill=color, anchor='mm')

def actor(cx, top, nombre):
    w = 3.5 * K
    r = 16
    d.ellipse(k(cx - r, top, cx + r, top + 2 * r), outline=AZUL, width=int(w))
    cuello, cadera = top + 2 * r, top + 2 * r + 52
    d.line(k(cx, cuello, cx, cadera), fill=AZUL, width=int(w))
    d.line(k(cx - 32, cuello + 22, cx + 32, cuello + 22), fill=AZUL, width=int(w))
    d.line(k(cx, cadera, cx - 27, cadera + 46), fill=AZUL, width=int(w))
    d.line(k(cx, cadera, cx + 27, cadera + 46), fill=AZUL, width=int(w))
    texto((cx, cadera + 46 + 36 + (14 if '\n' in nombre else 0)), nombre, negrita)

def caso(cx, cy, w, h, t):
    d.ellipse(k(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), fill=RELLENO, outline=AZUL, width=int(3 * K))
    texto((cx, cy), t, normal)

# Asociaciones (debajo de los casos de uso). Mismas del diagrama v3.0, sin el
# Administrador de la plataforma.
linea((255, 253), (597, 307))                          # Empleado – CU-01
linea((255, 330), (605, 828), (400, 500))              # Empleado – CU-04
linea((272, 718), (630, 400), (420, 470))              # RRHH – CU-01
linea((283, 758), (651, 574), (460, 640))              # RRHH – CU-02
linea((283, 820), (667, 741))                          # RRHH – CU-03
linea((283, 845), (517, 853))                          # RRHH – CU-04
linea((1180, 374), (1442, 394))                        # Tesorería – CU-01
linea((1114, 828), (1476, 525), (1350, 760))           # Tesorería – CU-04
linea((1100, 402), (1476, 668), (1300, 470))           # Finanzas – CU-01
linea((1114, 828), (1476, 773))                        # Finanzas – CU-04

caso(868, 350, 650, 148, 'CU-01 Gestión de solicitudes\nde anticipo')
caso(868, 537, 645, 100, 'CU-02 Gestión de empresas')
caso(868, 700, 663, 100, 'CU-03 Gestión de empleados')
caso(868, 863, 710, 100, 'CU-04 Gestión de notificaciones')

actor(177, 155, 'Empleado')
actor(177, 742, 'Administrador\nde RRHH')
actor(1557, 302, 'Tesorería /\nAdministración')
actor(1557, 661, 'Finanzas /\nGerencia')

texto((864, 88), 'Diagrama de Casos de Uso Inicial — ALFA', titulo, AZUL)

im.resize((W, H), Image.LANCZOS).save(__import__('sys').argv[1], optimize=True)
