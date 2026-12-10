// Capa compartida: manejo de fechas en la zona horaria de las empresas (Venezuela).
// Diagramas: componentes (33), shared/fechas (src > shared); clases (21), caja «utility»
//   zona-caracas.
/** Zona horaria de las empresas de ALFA: Venezuela. */
export const ZONA_CARACAS = 'America/Caracas';

/**
 * Fecha de hoy (`AAAA-MM-DD`) en America/Caracas: la empresa y sus empleados viven en
 * esa zona, no en la del servidor. El reloj se inyecta para poder probarla.
 *
 * Secuencia: [SOL-09.16] recorrido «Confirmar el pago» (POST
 *   /api/solicitudes/:id/confirmacion-pago), paso 16 de 41.
 *   Historia Pagar solicitud (Gestión de solicitudes, segundo Sprint).
 *   Antes:   SOL-09.15 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1309 (empresaDe)
 *   Después: SOL-09.17 backend/src/modules/solicitudes/servicios/servicio-gestion-solicitudes.ts:1553 (transicion)
 *   También es [SOL-14.25] «Exportar la consulta a Excel»; [EMP-01.14] «Registrar al empleado»;
 *     [EMP-05.22] «Ver el saldo disponible del empleado»; [EMP-06.19] «Guardar los cambios del
 *     empleado».
 * Diagramas: clases (21), caja «utility» zona-caracas, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), shared/fechas (src > shared).
 */
export function hoyEnCaracas(ahora: Date = new Date()): string {
  // El idioma "en-CA" se usa solo porque produce el formato AAAA-MM-DD.
  return ahora.toLocaleDateString('en-CA', { timeZone: ZONA_CARACAS });
}
