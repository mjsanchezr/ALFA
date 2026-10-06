"""
Imágenes del Brief de ALFA (Equipo 1): User Story Map con releases y tablero del plan
de la primera iteración.

Uso:  python3 docs/brief-agil/imagenes-del-brief.py docs/brief-agil
Requiere Pillow (pip install pillow) y las fuentes Arial de macOS (cambia F si usas otro sistema).
"""
import sys
from PIL import Image, ImageDraw, ImageFont

F = '/System/Library/Fonts/Supplemental/'
def fuente(tam, negrita=False):
    return ImageFont.truetype(F + ('Arial Bold.ttf' if negrita else 'Arial.ttf'), tam)

AZUL = (31, 78, 121)
GRIS = (85, 85, 85)
TEXTO = (25, 30, 38)


def partir(d, texto, f, ancho):
    lineas, actual = [], ''
    for palabra in texto.split():
        prueba = f'{actual} {palabra}'.strip()
        if d.textlength(prueba, font=f) <= ancho or not actual:
            actual = prueba
        else:
            lineas.append(actual)
            actual = palabra
    if actual:
        lineas.append(actual)
    return lineas


def tarjeta(d, x, y, w, texto, f, fondo, borde=None, sub=None, fsub=None, alto_min=0, pad=18, color=TEXTO):
    """Dibuja una tarjeta tipo nota adhesiva y devuelve su alto."""
    lineas = partir(d, texto, f, w - 2 * pad)
    alto_linea = int(f.size * 1.2)
    lineas_sub = partir(d, sub, fsub, w - 2 * pad) if sub else []
    alto_sub = int(fsub.size * 1.25) if sub else 0
    h = max(alto_min, 2 * pad + len(lineas) * alto_linea + (8 + len(lineas_sub) * alto_sub if sub else 0))
    d.rounded_rectangle((x + 5, y + 6, x + w + 5, y + h + 6), 10, fill=(210, 214, 220))  # sombra
    d.rounded_rectangle((x, y, x + w, y + h), 10, fill=fondo, outline=borde, width=3 if borde else 0)
    ty = y + pad
    for l in lineas:
        d.text((x + pad, ty), l, font=f, fill=color)
        ty += alto_linea
    if sub:
        ty += 8
        for l in lineas_sub:
            d.text((x + pad, ty), l, font=fsub, fill=GRIS)
            ty += alto_sub
    return h


# ---------------------------------------------------------------------------------------------
# 1. User Story Map
# ---------------------------------------------------------------------------------------------
ACTIVIDADES = [
    {
        'actividad': 'Configurar la empresa',
        'epica': 'Épica CU-02 · Gestión de empresas',
        'color': (200, 230, 201), 'borde': (46, 125, 50),
        'r1': ['Registrar la empresa cliente', 'Configurar los tipos de anticipo', 'Crear usuarios y asignar roles',
               'Ingresar y recuperar la contraseña', 'Aceptar la política de datos'],
        'r2': ['Configurar aprobadores y destinatarios de avisos', 'Consultar la auditoría', 'Verificación en dos pasos'],
    },
    {
        'actividad': 'Registrar empleados',
        'epica': 'Épica CU-03 · Gestión de empleados',
        'color': (225, 190, 231), 'borde': (106, 27, 154),
        'r1': ['Registrar, modificar y desactivar empleados', 'Calcular la garantía y el saldo disponible',
               'Consultar mis datos y mi saldo'],
        'r2': ['Importar empleados desde la nómina (CSV)', 'Recalcular saldos al cerrar el trimestre'],
    },
    {
        'actividad': 'Solicitar el anticipo',
        'epica': 'Épica CU-01 · Gestión de solicitudes',
        'color': (187, 222, 251), 'borde': (21, 101, 192),
        'r1': ['Llenar la planilla digital', 'Ver el monto aprobable antes de enviar', 'Adjuntar el presupuesto',
               'Enviar con validación automática', 'Seguir el estatus y el historial', 'Cancelar mi solicitud'],
        'r2': ['Solicitar reembolso por jornada extendida', 'Solicitar anticipo de viáticos (si hay tiempo)'],
    },
    {
        'actividad': 'Revisar, decidir y pagar',
        'epica': 'Épica CU-01 · Gestión de solicitudes',
        'color': (187, 222, 251), 'borde': (21, 101, 192),
        'r1': ['Revisar las solicitudes pendientes', 'Aprobar o rechazar con motivo', 'Emitir la instrucción de pago',
               'Confirmar el pago o reportar una incidencia'],
        'r2': [],
    },
    {
        'actividad': 'Avisar e informar',
        'epica': 'Épica CU-04 · Gestión de notificaciones',
        'color': (255, 224, 178), 'borde': (230, 81, 0),
        'r1': ['Avisar a RRHH de solicitudes nuevas', 'Avisar aprobación, rechazo y pago', 'Bandeja de avisos en la aplicación',
               'Correos automáticos con reintentos', 'Dashboard por estado y tipo'],
        'r2': ['Recordar solicitudes pendientes', 'Reportes exportables (PDF y Excel)'],
    },
]


def user_story_map(ruta):
    W = 2400
    izq, der, gap = 190, 30, 26
    col = (W - izq - der - gap * 4) // 5
    im = Image.new('RGB', (W, 3000), 'white')
    d = ImageDraw.Draw(im)
    f_act, f_epi, f_his = fuente(46, True), fuente(32), fuente(41)
    f_rel, f_rel2 = fuente(48, True), fuente(30)

    y = 30
    d.text((24, y + 30), 'Recorrido', font=fuente(34, True), fill=AZUL)
    d.text((24, y + 74), 'del anticipo', font=fuente(29), fill=GRIS)
    alturas = []
    for i, a in enumerate(ACTIVIDADES):
        x = izq + i * (col + gap)
        alturas.append(tarjeta(d, x, y, col, a['actividad'], f_act, a['color'], a['borde'], a['epica'], f_epi, alto_min=200))
    # flecha del recorrido
    y = y + max(alturas) + 34
    d.line((izq, y, W - der - 20, y), fill=GRIS, width=5)
    d.polygon([(W - der, y), (W - der - 30, y - 16), (W - der - 30, y + 16)], fill=GRIS)
    y += 40

    def release(y, nombre, detalle, clave, fondo):
        d.line((10, y, W - 10, y), fill=AZUL, width=6)
        d.text((24, y + 18), nombre, font=f_rel, fill=AZUL)
        for k, linea in enumerate(detalle):
            d.text((24, y + 80 + k * 38), linea, font=f_rel2, fill=GRIS)
        fondo_y = y + 26
        maximo = fondo_y
        for i, a in enumerate(ACTIVIDADES):
            x = izq + i * (col + gap)
            yy = fondo_y
            for h in a[clave]:
                yy += tarjeta(d, x, yy, col, h, f_his, fondo) + 22
            maximo = max(maximo, yy)
        return max(maximo, y + 80 + len(detalle) * 38) + 24

    y = release(y, 'R1', ['MVP', 'v1.0', '6 oct.', '2026'], 'r1', (255, 249, 196))
    y = release(y, 'R2', ['Iteración 2', 'v2.0', 'semana 12'], 'r2', (236, 239, 241))
    im.crop((0, 0, W, y + 10)).save(ruta, optimize=True)


# ---------------------------------------------------------------------------------------------
# 2. Tablero del plan de trabajo de la primera iteración
# ---------------------------------------------------------------------------------------------
RESPONSABLE = {
    'MS': ('Mario Sánchez', (21, 101, 192)),
    'MG': ('Marcel Garavito', (46, 125, 50)),
    'MI': ('Miguel Goncalves', (106, 27, 154)),
    'JB': ('José Berroterán', (230, 81, 0)),
    'EQ': ('Todo el equipo', (84, 110, 122)),
}

ETAPAS = [
    ('Etapa 1 · Inicio', 'Sprint 0 · semanas 1–2', [
        ('Levantamiento de información con la empresa de validación', 'EQ', 'Semana 1'),
        ('Definir alcance: 4 casos de uso iniciales y matriz de impacto', 'EQ', 'Semana 1'),
        ('Brief, Especificación de Requisitos y Documento de Arquitectura', 'EQ', 'Semana 2'),
    ]),
    ('Etapa 2 · Planificación', 'Inicio del Sprint 1', [
        ('Modelo de datos y contratos entre módulos', 'MS', '26/09'),
        ('Repositorio, integración continua y entorno con un comando', 'MS', '26/09'),
        ('Replanificar: MVP en dos semanas (pedido de la profesora)', 'MS', '29/09'),
        ('Repartir las historias del MVP por épica', 'MS', '29/09'),
    ]),
    ('Etapa 3 · Ejecución', 'Sprint 1 · 23/09 al 06/10', [
        ('CU-02: ingreso, empresas, usuarios, consentimiento y auditoría', 'MG', '29/09'),
        ('CU-01: solicitud de punta a punta, de la planilla al pago', 'MS', '30/09'),
        ('CU-03: empleados, garantía y saldo disponible', 'MI', '03/10'),
        ('CU-04: bandeja de avisos, correos y dashboard', 'JB', '05/10'),
        ('Integración y pruebas de punta a punta', 'EQ', '05/10'),
    ]),
    ('Etapa 4 · Seguimiento y control', 'Todo el sprint', [
        ('Daily asíncrona por mensaje', 'EQ', 'Diaria'),
        ('Revisión cruzada de cada Pull Request', 'EQ', 'Continua'),
        ('Brief Ágil v1.0', 'EQ', '05/10'),
        ('Demo del MVP a la profesora y a la empresa de validación', 'EQ', '06/10'),
        ('Retrospectiva y planificación de la iteración 2', 'EQ', '06/10'),
    ]),
]


def tablero(ruta):
    W = 2400
    margen, gap = 30, 26
    col = (W - 2 * margen - gap * 3) // 4
    im = Image.new('RGB', (W, 3000), (232, 236, 241))
    d = ImageDraw.Draw(im)
    f_tit, f_sub, f_tar, f_meta = fuente(46, True), fuente(32), fuente(40), fuente(32)
    fin = 0
    for i, (titulo, sub, tareas) in enumerate(ETAPAS):
        x = margen + i * (col + gap)
        y = margen
        alto_lista = 0
        # se dibuja primero en un lienzo temporal para conocer el alto de la columna
        tmp = Image.new('RGB', (col, 3000), (246, 247, 249))
        td = ImageDraw.Draw(tmp)
        ty = 20
        for linea in partir(td, titulo, f_tit, col - 44):
            td.text((22, ty), linea, font=f_tit, fill=TEXTO)
            ty += 56
        ty += 2
        td.text((22, ty), sub, font=f_sub, fill=GRIS)
        ty += 60
        for texto, quien, fecha in tareas:
            nombre, color = RESPONSABLE[quien]
            lineas = partir(td, texto, f_tar, col - 2 * 22 - 20)
            h = 24 + 14 + len(lineas) * 48 + 12 + 42 + 20
            td.rounded_rectangle((14, ty, col - 14, ty + h), 12, fill='white', outline=(214, 219, 226), width=2)
            td.rounded_rectangle((34, ty + 18, 134, ty + 30), 6, fill=color)
            yy = ty + 44
            for l in lineas:
                td.text((34, yy), l, font=f_tar, fill=TEXTO)
                yy += 48
            td.text((34, yy + 8), f'{nombre} · {fecha}', font=f_meta, fill=GRIS)
            ty += h + 18
        alto_lista = ty + 10
        mask = Image.new('L', (col, alto_lista), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, col, alto_lista), 18, fill=255)
        im.paste(tmp.crop((0, 0, col, alto_lista)), (x, y), mask)
        fin = max(fin, y + alto_lista)
    im.crop((0, 0, W, fin + margen)).save(ruta, optimize=True)


if __name__ == '__main__':
    carpeta = sys.argv[1]
    user_story_map(f'{carpeta}/user-story-map.png')
    tablero(f'{carpeta}/plan-primera-iteracion.png')
    for n in ('user-story-map.png', 'plan-primera-iteracion.png'):
        print(n, Image.open(f'{carpeta}/{n}').size)
