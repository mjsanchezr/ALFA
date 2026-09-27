import { BusEnMemoria, type BusDeEventos } from './shared/eventos/bus';
import { ServicioEmpresasMock, type ServicioEmpresas } from './modules/empresas';
import { ServicioEmpleadosMock, type ServicioEmpleados } from './modules/empleados';
import { ServicioSolicitudesMock, type ServicioSolicitudes } from './modules/solicitudes';
import { ServicioNotificacionesMock, type ServicioNotificaciones } from './modules/notificaciones';

/**
 * Raíz de composición: aquí se decide qué implementación de cada contrato
 * se usa. En el Sprint 0 todos los módulos son mocks; cada responsable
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
    empresas: new ServicioEmpresasMock(),
    empleados: new ServicioEmpleadosMock(),
    solicitudes: new ServicioSolicitudesMock(),
    notificaciones: new ServicioNotificacionesMock(),
    ...sobrescribir,
  };
  deps.notificaciones.registrarSuscriptores(deps.bus);
  return deps;
}
