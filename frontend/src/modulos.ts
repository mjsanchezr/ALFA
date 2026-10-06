/** Las cuatro épicas de ALFA (sección 7) con su responsable y alcance del MVP. */
export interface Modulo {
  codigo: string;
  ruta: string;
  titulo: string;
  responsable: string;
  descripcion: string;
  requerimientos: string[];
}

export const MODULOS: Modulo[] = [
  {
    codigo: 'CU-01',
    ruta: '/solicitudes',
    titulo: 'Solicitudes de anticipo',
    responsable: 'Mario Sánchez',
    descripcion:
      'Planilla digital, soportes, procesamiento automático, aprobación de RRHH, instrucción y confirmación de pago.',
    requerimientos: ['RF-SOL-01 a RF-SOL-09', 'RF-REP-01'],
  },
  {
    codigo: 'CU-02',
    ruta: '/empresas',
    titulo: 'Empresas y seguridad',
    responsable: 'Marcel Garavito',
    descripcion:
      'Empresas, tipos de anticipo, reglas de notificación, usuarios y roles, autenticación, consentimiento y auditoría.',
    requerimientos: ['RF-EMR-01 a RF-EMR-06'],
  },
  {
    codigo: 'CU-03',
    ruta: '/empleados',
    titulo: 'Empleados',
    responsable: 'Miguel Goncalves',
    descripcion: 'Empleados, importación CSV, cálculo de garantía y saldo disponible.',
    requerimientos: ['RF-EML-01 a RF-EML-04'],
  },
  {
    codigo: 'CU-04',
    ruta: '/notificaciones',
    titulo: 'Notificaciones y reportes',
    responsable: 'José Berroterán',
    descripcion:
      'Bandeja de avisos, cola y worker de correos, recordatorios, dashboard y reportes.',
    requerimientos: ['RF-NOT-01 a RF-NOT-06'],
  },
];
