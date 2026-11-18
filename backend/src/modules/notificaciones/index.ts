/**
 * Fachada pública del módulo CU-04 Notificaciones: lo único que otros módulos y el arranque
 * de la aplicación deben importar. Lo demás del módulo es interno.
 */
export * from './contrato';
export { ServicioNotificacionesMock } from './mock';
export { ServicioNotificacionesPg } from './servicios/servicio-notificaciones-pg';
export { EncoladorPgBoss, type EncoladorCorreos } from './servicios/encolador-correos';
export { type ContextoComunicados, type ContextoNotificaciones } from './contexto';
export * from './rutas/rutas-notificaciones';
export { crearRutasComunicados } from './rutas/rutas-comunicados';
export { ServicioComunicados } from './servicios/servicio-comunicados';
