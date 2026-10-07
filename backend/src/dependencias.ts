import { BusEnMemoria, type BusDeEventos } from './shared/eventos/bus';
import { obtenerPool } from './shared/db/pool';
import { ServicioEmpresasPg, type ServicioEmpresas } from './modules/empresas';
import { ServicioEmpleadosMock, type ServicioEmpleados } from './modules/empleados';
import { ServicioSolicitudesPg, type ServicioSolicitudes } from './modules/solicitudes';
import { ServicioNotificacionesPg, type ServicioNotificaciones } from './modules/notificaciones';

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
  const bus = sobrescribir.bus ?? new BusEnMemoria();
  const empresas = sobrescribir.empresas ?? new ServicioEmpresasPg(obtenerPool()); // CU-02: real (Sprint 1)
  const empleados = sobrescribir.empleados ?? new ServicioEmpleadosMock();
  const solicitudes = sobrescribir.solicitudes ?? new ServicioSolicitudesPg(obtenerPool()); // CU-01: real (MVP)
  // CU-04: implementación real (MVP). El worker se encarga del envío; la cola es opcional aquí.
  const notificaciones =
    sobrescribir.notificaciones ?? new ServicioNotificacionesPg(obtenerPool(), { empresas });

  const deps: Dependencias = { bus, empresas, empleados, solicitudes, notificaciones };
  deps.notificaciones.registrarSuscriptores(deps.bus);
  return deps;
}
