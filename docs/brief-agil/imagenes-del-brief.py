"""
Imágenes del Brief de ALFA (Equipo 1): User Story Map con releases y colores por rol, y
tablero del plan de la primera iteración.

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


def tarjeta(d, x, y, w, texto, f, fondo, borde=None, sub=None, fsub=None, alto_min=0, pad=18, color=TEXTO,
            color_sub=GRIS):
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
            d.text((x + pad, ty), l, font=fsub, fill=color_sub)
            ty += alto_sub
    return h


def alto_tarjeta(d, w, texto, f, pad=18):
    return 2 * pad + len(partir(d, texto, f, w - 2 * pad)) * int(f.size * 1.2)


# ---------------------------------------------------------------------------------------------
# 1. User Story Map
# ---------------------------------------------------------------------------------------------
# Quién realiza cada historia: el color de la tarjeta (relleno, borde).
ROLES = {
    'EM': ('Empleado', (187, 222, 251), (21, 101, 192)),
    'RH': ('Administrador de RRHH', (200, 230, 201), (46, 125, 50)),
    'TE': ('Tesorería / Administración', (255, 224, 178), (230, 81, 0)),
    'FI': ('Finanzas / Gerencia', (225, 190, 231), (106, 27, 154)),
    'PL': ('Administrador de la plataforma', (178, 223, 219), (0, 121, 107)),
    'TO': ('Todos los usuarios', (255, 245, 157), (175, 140, 0)),
    'SI': ('ALFA, automático', (224, 224, 224), (97, 97, 97)),
}

ACTIVIDADES = [
    {
        'actividad': 'Configurar la empresa',
        'epica': 'Épica CU-02 · Gestión de empresas',
        'r1': [('Registrar la empresa cliente', 'PL'), ('Configurar los tipos de anticipo', 'RH'),
               ('Crear usuarios y asignar roles', 'RH'), ('Ingresar y recuperar la contraseña', 'TO'),
               ('Aceptar la política de datos', 'EM')],
        'r2': [('Configurar aprobadores y destinatarios de avisos', 'RH'), ('Consultar la auditoría', 'RH')],
        'r3': [('Verificación en dos pasos', 'TO')],
    },
    {
        'actividad': 'Registrar empleados',
        'epica': 'Épica CU-03 · Gestión de empleados',
        'r1': [('Registrar, modificar y desactivar empleados', 'RH'),
               ('Calcular la garantía y el saldo disponible', 'SI'), ('Consultar mis datos y mi saldo', 'EM')],
        'r2': [('Importar empleados desde la nómina (CSV)', 'RH'), ('Recalcular saldos al cerrar el trimestre', 'SI')],
        'r3': [],
    },
    {
        'actividad': 'Solicitar el anticipo',
        'epica': 'Épica CU-01 · Gestión de solicitudes',
        'r1': [('Llenar la planilla digital', 'EM'), ('Ver el monto aprobable antes de enviar', 'EM'),
               ('Adjuntar el presupuesto', 'EM'), ('Enviar con validación automática', 'EM'),
               ('Seguir el estatus y el historial', 'EM'), ('Cancelar mi solicitud', 'EM')],
        'r2': [('Solicitar reembolso por jornada extendida', 'EM')],
        'r3': [('Solicitar anticipo de viáticos', 'EM')],
    },
    {
        'actividad': 'Revisar, decidir y pagar',
        'epica': 'Épica CU-01 · Gestión de solicitudes',
        'r1': [('Revisar las solicitudes pendientes', 'RH'), ('Aprobar o rechazar con motivo', 'RH'),
               ('Emitir la instrucción de pago', 'RH'), ('Confirmar el pago o reportar una incidencia', 'TE')],
        'r2': [],
        'r3': [],
    },
    {
        'actividad': 'Avisar e informar',
        'epica': 'Épica CU-04 · Gestión de notificaciones',
        'r1': [('Recibir aviso de solicitudes nuevas', 'RH'), ('Recibir aviso de pagos por hacer', 'TE'),
               ('Recibir aviso de la decisión y del pago', 'EM'), ('Consultar la bandeja de avisos', 'TO'),
               ('Enviar los correos con reintentos', 'SI'), ('Consultar el dashboard por estado y tipo', 'FI')],
        'r2': [('Exportar reportes (PDF y Excel)', 'FI')],
        'r3': [('Recordar solicitudes pendientes', 'SI')],
    },
]

RELEASES = [
    ('R1', ['MVP', 'v1.0', '6 oct.'], 'r1', 'white'),
    ('R2', ['v2.0', 'semana 8', '3 nov.'], 'r2', (246, 248, 250)),
    ('R3', ['Entregas', 'siguientes', '(por definir)'], 'r3', 'white'),
]


def user_story_map(ruta):
    W = 2400
    izq, der, gap = 210, 30, 26
    col = (W - izq - der - gap * 4) // 5
    im = Image.new('RGB', (W, 4000), 'white')
    d = ImageDraw.Draw(im)
    f_act, f_epi, f_his = fuente(46, True), fuente(32), fuente(41)
    f_rel, f_rel2 = fuente(48, True), fuente(30)

    y = 30
    d.text((24, y + 30), 'Recorrido', font=fuente(34, True), fill=AZUL)
    d.text((24, y + 74), 'del anticipo', font=fuente(29), fill=GRIS)
    alturas = []
    for i, a in enumerate(ACTIVIDADES):
        x = izq + i * (col + gap)
        alturas.append(tarjeta(d, x, y, col, a['actividad'], f_act, AZUL, None, a['epica'], f_epi, alto_min=200,
                               color='white', color_sub=(220, 230, 240)))
    # flecha del recorrido
    y = y + max(alturas) + 34
    d.line((izq, y, W - der - 20, y), fill=GRIS, width=5)
    d.polygon([(W - der, y), (W - der - 30, y - 16), (W - der - 30, y + 16)], fill=GRIS)
    y += 40

    for nombre, detalle, clave, fondo in RELEASES:
        # se calcula primero el alto de la banda para pintar su fondo detrás de las tarjetas
        alto = 0
        for a in ACTIVIDADES:
            alto = max(alto, sum(alto_tarjeta(d, col, h, f_his) + 22 for h, _ in a[clave]))
        fin = max(y + 26 + alto, y + 80 + len(detalle) * 38) + 24
        d.rectangle((0, y, W, fin), fill=fondo)
        d.line((10, y, W - 10, y), fill=AZUL, width=6)
        d.text((24, y + 18), nombre, font=f_rel, fill=AZUL)
        for k, linea in enumerate(detalle):
            d.text((24, y + 80 + k * 38), linea, font=f_rel2, fill=GRIS)
        for i, a in enumerate(ACTIVIDADES):
            x = izq + i * (col + gap)
            yy = y + 26
            for h, rol in a[clave]:
                _, relleno, borde = ROLES[rol]
                yy += tarjeta(d, x, yy, col, h, f_his, relleno, borde) + 22
        y = fin

    # leyenda de colores: quién realiza cada historia
    d.line((10, y, W - 10, y), fill=AZUL, width=6)
    y += 30
    d.text((24, y), 'Quién realiza la historia', font=fuente(40, True), fill=AZUL)
    y += 70
    f_ley = fuente(36)
    x = 24
    for nombre, relleno, borde in ROLES.values():
        ancho = 70 + 18 + int(d.textlength(nombre, font=f_ley)) + 60
        if x + ancho > W - 24:
            x, y = 24, y + 80
        d.rounded_rectangle((x, y, x + 70, y + 50), 8, fill=relleno, outline=borde, width=3)
        d.text((x + 88, y + 6), nombre, font=f_ley, fill=TEXTO)
        x += ancho
    y += 80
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
