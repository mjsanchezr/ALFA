/**
 * Raíz de composición: construye los servicios de todos los módulos y los conecta entre sí.
 * La usan `app.ts` (y las pruebas, sobrescribiendo piezas) para que ningún módulo dependa
 * directamente de la implementación de otro.
 *
 * Diagramas: componentes (33), Archivos propios de src/ (src); clases (21), cajas Dependencias,
 *   «utility» dependencias.
 */
import { BusEnMemoria, type BusDeEventos } from './shared/eventos/bus';
import { obtenerPool } from './shared/db/pool';
import { ServicioEmpresasPg, type ServicioEmpresas } from './modules/empresas';
import { ServicioEmpleadosPg, type ServicioEmpleados } from './modules/empleados';
import { ServicioSolicitudesPg, type ServicioSolicitudes } from './modules/solicitudes';
import {
  EncoladorPgBoss,
  ServicioNotificacionesPg,
  type ServicioNotificaciones,
} from './modules/notificaciones';

/**
 * Raíz de composición: aquí se decide qué implementación de cada contrato
 * se usa. En el Sprint 0 todos los módulos eran mocks; cada responsable
 * reemplaza su mock por la implementación real cuando esté lista, sin
 * que los demás módulos cambien.
 *
 * Diagramas: clases (21), caja Dependencias, fila «Contratos», columna «Común a todos los módulos».
 */
export interface Dependencias {
  bus: BusDeEventos;
  empresas: ServicioEmpresas;
  empleados: ServicioEmpleados;
  solicitudes: ServicioSolicitudes;
  notificaciones: ServicioNotificaciones;
}

/**
 * Crea el conjunto de servicios de la aplicación.
 * @param sobrescribir reemplaza servicios concretos (mocks en pruebas).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/src/app.ts:89 (crearApp)
 *   Después: backend/src/shared/db/pool.ts:22 (obtenerPool)
 *   Después: backend/src/modules/notificaciones/servicios/servicio-notificaciones-pg.ts:136 (registrarSuscriptores)
 * Diagramas: clases (21), caja «utility» dependencias, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), Archivos propios de src/ (src).
 */
export function crearDependencias(sobrescribir: Partial<Dependencias> = {}): Dependencias {
  // Los servicios que necesitan a otros reciben `() => deps`: se resuelve al usarlos, cuando ya existe.
  const deps: Dependencias = {
    bus: new BusEnMemoria(),
    empresas: new ServicioEmpresasPg(obtenerPool()), // CU-02: implementación real (Sprint 1)
    empleados: new ServicioEmpleadosPg(obtenerPool(), () => deps), // CU-03: implementación real (MVP)
    solicitudes: new ServicioSolicitudesPg(obtenerPool()), // CU-01: implementación real (MVP)
    notificaciones: new ServicioNotificacionesPg(
      obtenerPool(),
      () => deps,
      new EncoladorPgBoss(obtenerPool()),
    ),
    ...sobrescribir,
  };
  // CU-04 se suscribe al bus para reaccionar a los eventos de las solicitudes.
  deps.notificaciones.registrarSuscriptores(deps.bus);
  return deps;
}
