/**
 * Datos fijos de demostración (empresas, tipos de anticipo, empleados, saldos, usuarios y reglas de
 * notificación), con ids fijos, que comparten los servicios simulados y las pruebas.
 *
 * Diagramas: componentes (33), shared/mocks (src > shared); clases (21), caja «utility»
 *   datos-fijos.
 */
import type {
  Empresa,
  Empleado,
  ReglaDeNotificacion,
  SaldoDisponible,
  TipoDeAnticipo,
  Usuario,
} from '@alfa/shared';
import {
  CAUSALES_PRESTACIONES,
  DESTINATARIOS_POR_DEFECTO,
  EVENTOS_DOMINIO,
  SOPORTES_REQUERIDOS_PRESTACIONES,
  type PerfilEmpresa,
} from '@alfa/shared';

/**
 * Datos fijos que comparten todos los mocks de módulos.
 * Los montos siguen los casos de prueba de la sección 15.1
 * (garantía 1.000,00 → tope 750,00).
 * IDs fijos para que las pruebas y el frontend puedan referenciarlos.
 */
// Cada empresa, tipo, empleado y usuario de demostración tiene un id fijo y reconocible.
export const IDS = {
  empresaGrande: '11111111-1111-4111-8111-111111111111',
  empresaPyme: '22222222-2222-4222-8222-222222222222',
  tipoPrestacionesGrande: 'aaaaaaaa-0000-4000-8000-000000000001',
  tipoPrestacionesPyme: 'aaaaaaaa-0000-4000-8000-000000000002',
  empleadoSinAnticipos: 'eeeeeeee-0000-4000-8000-000000000001',
  empleadoConPagoPrevio: 'eeeeeeee-0000-4000-8000-000000000002',
  empleadoSinSaldo: 'eeeeeeee-0000-4000-8000-000000000003',
  empleadoPyme: 'eeeeeeee-0000-4000-8000-000000000004',
  usuarioRrhhGrande: 'cccccccc-0000-4000-8000-000000000001',
  usuarioTesoreriaGrande: 'cccccccc-0000-4000-8000-000000000002',
  usuarioFinanzasGrande: 'cccccccc-0000-4000-8000-000000000003',
  usuarioEmpleadoGrande: 'cccccccc-0000-4000-8000-000000000004',
  usuarioRrhhPyme: 'cccccccc-0000-4000-8000-000000000005',
} as const;

/** Dos empresas de demostración: una de perfil GRANDE y una PYME. */
export const EMPRESAS: Empresa[] = [
  {
    id: IDS.empresaGrande,
    nombre: 'Industrias Demo C.A.',
    rif: 'J-12345678-9',
    perfil: 'GRANDE',
    moneda: 'VES',
    activa: true,
  },
  {
    id: IDS.empresaPyme,
    nombre: 'Comercial Pyme Demo C.A.',
    rif: 'J-87654321-0',
    perfil: 'PYME',
    moneda: 'VES',
    activa: true,
  },
];

/**
 * Tipo de anticipo de prestaciones (Art. 144 LOTTT, tope del 75 %) con sus causales y soportes legales.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/shared/mocks/datos-fijos.ts:89 (TIPOS_ANTICIPO)
 * Diagramas: clases (21), caja «utility» datos-fijos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/mocks (src > shared).
 */
const tipoPrestaciones = (id: string, empresaId: string): TipoDeAnticipo => ({
  id,
  empresaId,
  codigo: 'PRESTACIONES',
  nombre: 'Anticipo de prestaciones sociales',
  baseLegal: 'Art. 144 LOTTT',
  topePorcentaje: '75.00',
  topeMonto: null,
  causalesPermitidas: [...CAUSALES_PRESTACIONES],
  soportesRequeridos: [...SOPORTES_REQUERIDOS_PRESTACIONES],
  activo: true,
});

/** Un tipo de prestaciones por cada empresa de demostración. */
export const TIPOS_ANTICIPO: TipoDeAnticipo[] = [
  tipoPrestaciones(IDS.tipoPrestacionesGrande, IDS.empresaGrande),
  tipoPrestaciones(IDS.tipoPrestacionesPyme, IDS.empresaPyme),
];

/**
 * Crea un empleado de demostración con salario integral y fecha de ingreso fijos.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/shared/mocks/datos-fijos.ts:121 (EMPLEADOS)
 * Diagramas: clases (21), caja «utility» datos-fijos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/mocks (src > shared).
 */
const empleado = (
  id: string,
  empresaId: string,
  cedula: string,
  nombre: string,
  area: string,
): Empleado => ({
  id,
  empresaId,
  cedula,
  nombre,
  area,
  cargo: 'Analista',
  salarioIntegral: '400.00',
  fechaIngreso: '2023-01-16',
  activo: true,
});

/** Empleados de demostración; los de la empresa grande cubren distintos escenarios de saldo. */
export const EMPLEADOS: Empleado[] = [
  empleado(IDS.empleadoSinAnticipos, IDS.empresaGrande, 'V-20111222', 'Ana Pérez', 'Operaciones'),
  empleado(IDS.empleadoConPagoPrevio, IDS.empresaGrande, 'V-18333444', 'Luis Rojas', 'Ventas'),
  empleado(IDS.empleadoSinSaldo, IDS.empresaGrande, 'V-15555666', 'Carla Díaz', 'Finanzas'),
  empleado(IDS.empleadoPyme, IDS.empresaPyme, 'V-22777888', 'Pedro Gil', 'Administración'),
];

/**
 * Crea un saldo de demostración: garantía 1.000,00 y tope 750,00 (75 %), según la sección 15.1.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/shared/mocks/datos-fijos.ts:154 (SALDOS)
 * Diagramas: clases (21), caja «utility» datos-fijos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/mocks (src > shared).
 */
const saldo = (
  empleadoId: string,
  tipoId: string,
  anticipado: string,
  comprometido: string,
  disponible: string,
): SaldoDisponible => ({
  empleadoId,
  tipoId,
  garantiaAcumulada: '1000.00',
  tope: '750.00',
  montoAnticipado: anticipado,
  montoComprometido: comprometido,
  montoDisponible: disponible,
  fechaCalculo: '2026-09-30T00:00:00.000Z',
});

/** Saldos de ejemplo: sin anticipos, con un pago previo y con el tope agotado. */
export const SALDOS: SaldoDisponible[] = [
  saldo(IDS.empleadoSinAnticipos, IDS.tipoPrestacionesGrande, '0.00', '0.00', '750.00'),
  saldo(IDS.empleadoConPagoPrevio, IDS.tipoPrestacionesGrande, '300.00', '0.00', '450.00'),
  saldo(IDS.empleadoSinSaldo, IDS.tipoPrestacionesGrande, '750.00', '0.00', '0.00'),
  saldo(IDS.empleadoPyme, IDS.tipoPrestacionesPyme, '0.00', '0.00', '750.00'),
];

/** Un usuario por rol en la empresa grande y un RRHH en la PYME. */
export const USUARIOS: Usuario[] = [
  {
    id: IDS.usuarioRrhhGrande,
    empresaId: IDS.empresaGrande,
    empleadoId: null,
    email: 'rrhh@industrias.demo',
    rol: 'ADMIN_RRHH',
    activo: true,
  },
  {
    id: IDS.usuarioTesoreriaGrande,
    empresaId: IDS.empresaGrande,
    empleadoId: null,
    email: 'tesoreria@industrias.demo',
    rol: 'TESORERIA',
    activo: true,
  },
  {
    id: IDS.usuarioFinanzasGrande,
    empresaId: IDS.empresaGrande,
    empleadoId: null,
    email: 'finanzas@industrias.demo',
    rol: 'FINANZAS',
    activo: true,
  },
  {
    id: IDS.usuarioEmpleadoGrande,
    empresaId: IDS.empresaGrande,
    empleadoId: IDS.empleadoSinAnticipos,
    email: 'ana.perez@industrias.demo',
    rol: 'EMPLEADO',
    activo: true,
  },
  {
    id: IDS.usuarioRrhhPyme,
    empresaId: IDS.empresaPyme,
    empleadoId: null,
    email: 'rrhh@pyme.demo',
    rol: 'ADMIN_RRHH',
    activo: true,
  },
];

/**
 * Reglas por defecto de una empresa según su perfil (RN-10), por correo y en la app.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/shared/mocks/datos-fijos.ts:234 (REGLAS_NOTIFICACION)
 * Diagramas: clases (21), caja «utility» datos-fijos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/mocks (src > shared).
 */
export function reglasPorDefecto(empresaId: string, perfil: PerfilEmpresa): ReglaDeNotificacion[] {
  const reglas: ReglaDeNotificacion[] = [];
  let n = 0;
  for (const evento of EVENTOS_DOMINIO) {
    for (const rolDestinatario of DESTINATARIOS_POR_DEFECTO[perfil][evento]) {
      for (const canal of ['APP', 'CORREO'] as const) {
        n += 1;
        reglas.push({
          id: `${empresaId.slice(0, 8)}-0000-4000-8000-${String(n).padStart(12, '0')}`,
          empresaId,
          evento,
          rolDestinatario,
          canal,
        });
      }
    }
  }
  return reglas;
}

/** Reglas de notificación de todas las empresas de demostración. */
export const REGLAS_NOTIFICACION: ReglaDeNotificacion[] = EMPRESAS.flatMap((e) =>
  reglasPorDefecto(e.id, e.perfil),
);
