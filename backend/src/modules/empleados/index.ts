// Punto de entrada del módulo CU-03: solo se exporta lo que otros módulos y el arranque pueden usar.
// Diagramas: componentes (33), Archivos propios de empleados/ (src > modules > empleados).

export * from './contrato';
export { ServicioEmpleadosMock } from './mock';
export { ServicioEmpleadosPg } from './servicios/servicio-empleados-pg';
export { crearRutasEmpleados } from './rutas/rutas-empleados';
export { type ContextoEmpleados } from './contexto';
