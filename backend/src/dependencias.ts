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
 */
export interface Dependencias {
  bus: BusDeEventos;
  empresas: ServicioEmpresas;
  empleados: ServicioEmpleados;
  solicitudes: ServicioSolicitudes;
  notificaciones: ServicioNotificaciones;
}

export function crearDependencias(sobrescribir: Partial<Dependencias> = {}): Dependencias {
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
  deps.notificaciones.registrarSuscriptores(deps.bus);
  return deps;
}
