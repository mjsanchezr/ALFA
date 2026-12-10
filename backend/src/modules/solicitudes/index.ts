// Punto de entrada del módulo CU-01: solo se exporta lo que otros módulos y el arranque pueden usar.
// Diagramas: componentes (33), Archivos propios de solicitudes/ (src > modules > solicitudes).

export * from './contrato';
export { ServicioSolicitudesMock } from './mock';
export { ServicioSolicitudesPg } from './servicios/servicio-solicitudes-pg';
export { crearRutasSolicitudes } from './rutas/rutas-solicitudes';
export { type ContextoSolicitudes } from './contexto';
export {
  AlmacenDisco,
  AlmacenMemoria,
  AlmacenPostgres,
  AlmacenS3,
  crearAlmacen,
  type AlmacenSoportes,
} from './datos/almacen';
export { Cifrador } from './dominio/cifrado';
