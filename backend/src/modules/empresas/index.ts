// Punto de entrada público del módulo CU-02: lo único que otros módulos y `app.ts` pueden importar.
export * from './contrato';
export { ServicioEmpresasMock } from './mock';
export { ServicioEmpresasPg } from './servicios/servicio-empresas-pg';
export * from './rutas/rutas-empresas';
export { type ContextoEmpresas } from './contexto';
export { usuarioHabilitado } from './servicios/servicio-autenticacion';
export { crearEnviadorSmtp, type EnviadorCorreo, type Correo } from './servicios/correo';
