"""
Crea en Trello el tablero del plan de trabajo de ALFA (sección 5 del Brief): las cuatro etapas de
la primera iteración (MVP) y los dos sprints de la iteración 2, hasta la segunda entrega
(3 de noviembre de 2026).

Uso:
    export TRELLO_KEY=...     # https://trello.com/power-ups/admin → tu Power-Up → API key
    export TRELLO_TOKEN=...   # en esa misma página, enlace "Token" → Permitir
    python3 docs/brief-agil/crear-tablero-trello.py

El tablero queda público (la profesora no tiene que pedir acceso) y el script imprime su enlace.
Solo usa la biblioteca estándar de Python. Cada ejecución crea un tablero nuevo.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

API = 'https://api.trello.com/1'
NOMBRE_TABLERO = 'ALFA — Plan de trabajo (Equipo 1)'

# Responsable → color de etiqueta (los mismos colores de la Figura 2 del Brief).
RESPONSABLES = {
    'Mario Sánchez': 'blue',
    'Marcel Garavito': 'green',
    'Miguel Goncalves': 'purple',
    'José Berroterán': 'orange',
    'Todo el equipo': 'black',
}

# (lista, [(tarea, responsable, fecha AAAA-MM-DD o None, terminada, descripción)])
LISTAS = [
    ('Etapa 1 · Inicio (Sprint 0, semanas 1–2)', [
        ('Levantamiento de información con la empresa de validación', 'Todo el equipo', '2026-09-17', True,
         'Entrevista con la empresa de ~50 empleados (nómina en WinLedger).'),
        ('Definir el alcance: cuatro casos de uso iniciales y matriz de impacto', 'Todo el equipo', '2026-09-17',
         True, 'CU-01 Solicitudes, CU-02 Empresas, CU-03 Empleados y CU-04 Notificaciones.'),
        ('Brief, Especificación de Requisitos y Documento de Arquitectura', 'Todo el equipo', '2026-09-22', True,
         'Versión 3.1 de los documentos del proyecto.'),
    ]),
    ('Etapa 2 · Planificación (inicio del Sprint 1)', [
        ('Modelo de datos y contratos entre módulos', 'Mario Sánchez', '2026-09-26', True,
         'Migración 001 congelada y contratos de cada módulo (contrato.ts y OpenAPI).'),
        ('Repositorio, integración continua y entorno de desarrollo', 'Mario Sánchez', '2026-09-26', True,
         'GitHub con develop y main protegidas, CI con GitHub Actions y Docker Compose.'),
        ('Replanificar: MVP en dos semanas, a pedido de la profesora', 'Mario Sánchez', '2026-09-29', True,
         'Los antiguos sprints 1, 2 y 3 se unen en uno; el resto pasa a la iteración 2.'),
        ('Repartir las historias del MVP por épica', 'Mario Sánchez', '2026-09-29', True,
         'Issues #9 a #14 y #21 a #27 en el milestone "Sprint 1 — v1.0 MVP".'),
    ]),
    ('Etapa 3 · Ejecución (Sprint 1, 23/09 al 06/10)', [
        ('CU-02: ingreso, empresas, usuarios, consentimiento y auditoría', 'Marcel Garavito', '2026-09-29', True,
         'PR #16 a #19, en develop.'),
        ('CU-01: solicitud de punta a punta, de la planilla al pago', 'Mario Sánchez', '2026-09-30', True,
         'PR #28, #29 y #37, en develop.'),
        ('CU-03: empleados, garantía y saldo disponible', 'Miguel Goncalves', '2026-10-03', False,
         'Issues #13 y #24. PR #31 y #32 en revisión, con cambios pedidos.'),
        ('CU-04: bandeja de avisos, correos y dashboard', 'José Berroterán', '2026-10-05', False,
         'Issues #25 a #27. PR #33 a #35 en revisión, con cambios pedidos.'),
        ('Integración y pruebas de punta a punta', 'Todo el equipo', '2026-10-05', False,
         'Cuando CU-03 y CU-04 reemplacen sus mocks en dependencias.ts.'),
    ]),
    ('Etapa 4 · Seguimiento y control (todo el sprint)', [
        ('Daily asíncrona por mensaje', 'Todo el equipo', None, False, 'Qué hice, qué haré y qué me bloquea.'),
        ('Revisión cruzada de cada Pull Request', 'Todo el equipo', None, False,
         'Solicitudes ↔ Empleados y Empresas ↔ Notificaciones. CI en verde para fusionar.'),
        ('Brief Ágil, versión 1.1', 'Todo el equipo', '2026-10-05', True,
         'Entrega en Google Docs con historial de versiones.'),
        ('Demostración del MVP a la profesora y a la empresa de validación', 'Todo el equipo', '2026-10-06', False,
         'Primera entrega del proyecto.'),
        ('Retrospectiva y planificación de la iteración 2', 'Todo el equipo', '2026-10-06', False,
         'Sprints 2 y 3, hasta el 3 de noviembre.'),
    ]),
    ('Iteración 2 · Sprint 2 (07/10 al 20/10)', [
        ('Cerrar el MVP de CU-03: empleados, garantía y saldo', 'Miguel Goncalves', '2026-10-09', False,
         'Si no entró el 6 de octubre. Issues #13 y #24.'),
        ('Cerrar el MVP de CU-04: bandeja, correos y dashboard', 'José Berroterán', '2026-10-09', False,
         'Si no entró el 6 de octubre. Issues #25 a #27.'),
        ('Revisión del Brief con la profesora', 'Todo el equipo', '2026-10-15', False, 'Semana 5.'),
        ('CU-01: reembolso por jornada extendida (RF-SOL-10)', 'Mario Sánchez', '2026-10-20', False,
         'Factura, recibo o presupuesto como soporte (RN-11).'),
        ('CU-03: importar empleados desde la nómina (RF-EML-05)', 'Miguel Goncalves', '2026-10-20', False,
         'CSV con errores por fila.'),
        ('CU-03: recalcular saldos (RF-EML-06)', 'Miguel Goncalves', '2026-10-20', False,
         'Al cambiar salario o antigüedad y al cierre de cada trimestre.'),
    ]),
    ('Iteración 2 · Sprint 3 (21/10 al 03/11)', [
        ('CU-02: aprobadores y destinatarios por empresa (RF-EMR-07)', 'Marcel Garavito', '2026-11-02', False,
         'Reglas por perfil de empresa (RN-10).'),
        ('CU-04: aplicar las reglas de destinatarios (RF-NOT-07)', 'José Berroterán', '2026-11-02', False,
         'Usa las reglas que configura CU-02.'),
        ('CU-02: consultar la auditoría con filtros (RF-EMR-08)', 'Marcel Garavito', '2026-11-02', False, ''),
        ('CU-04: reportes exportables a PDF y Excel (RF-REP-02)', 'José Berroterán', '2026-11-02', False,
         'Por total, tipo, empleado, área y periodo.'),
        ('Segunda entrega: versión 2.0', 'Todo el equipo', '2026-11-03', False, 'Semana 8 del plan de evaluación.'),
    ]),
]


def llamar(metodo, ruta, **params):
    params.update(key=os.environ['TRELLO_KEY'], token=os.environ['TRELLO_TOKEN'])
    datos = urllib.parse.urlencode(params).encode()
    peticion = urllib.request.Request(f'{API}{ruta}', data=datos, method=metodo)
    with urllib.request.urlopen(peticion) as respuesta:
        return json.load(respuesta)


def main():
    if not os.environ.get('TRELLO_KEY') or not os.environ.get('TRELLO_TOKEN'):
        sys.exit('Faltan TRELLO_KEY y TRELLO_TOKEN (ver el comentario al inicio del script).')

    tablero = llamar('POST', '/boards/', name=NOMBRE_TABLERO, defaultLists='false', defaultLabels='false',
                     prefs_permissionLevel='public', prefs_background='blue',
                     desc='Plan de trabajo del proyecto ALFA (Equipo 1, Ingeniería de Software, UCAB). '
                          'Primera iteración (MVP, 6 de octubre de 2026) e iteración 2 (3 de noviembre).')
    etiquetas = {nombre: llamar('POST', '/labels', idBoard=tablero['id'], name=nombre, color=color)['id']
                 for nombre, color in RESPONSABLES.items()}

    for posicion, (nombre_lista, tareas) in enumerate(LISTAS):
        lista = llamar('POST', '/lists', idBoard=tablero['id'], name=nombre_lista, pos=str(posicion + 1))
        for tarea, responsable, fecha, terminada, descripcion in tareas:
            tarjeta = {'idList': lista['id'], 'name': tarea, 'pos': 'bottom', 'idLabels': etiquetas[responsable],
                       'desc': f'Responsable: {responsable}.' + (f' {descripcion}' if descripcion else '')}
            if fecha:
                tarjeta['due'] = f'{fecha}T12:00:00-04:00'
                tarjeta['dueComplete'] = 'true' if terminada else 'false'
            llamar('POST', '/cards', **tarjeta)
        print(f'  {nombre_lista}: {len(tareas)} tarjetas')

    print(f'\nTablero público listo: {tablero["shortUrl"]}')
    print('Pega ese enlace en la sección 5 del Brief, en lugar del texto resaltado en amarillo.')


if __name__ == '__main__':
    main()
