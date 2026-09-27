import { Router } from 'express';
import { noImplementado } from '../../shared/http/errores';
import { requerirRol } from '../../shared/middleware/autenticacion';

const pendiente = noImplementado('CU-02 Empresas');

/**
 * Rutas públicas de autenticación (RF-EMR-04, RF-EMR-05).
 * Se montan ANTES del middleware `autenticar`, salvo /yo y /consentimiento.
 */
export function crearRutasAuthPublicas(): Router {
  const r = Router();
  r.post('/login', pendiente); // Sprint 1
  r.post('/recuperar-clave', pendiente); // Sprint 1
  r.post('/restablecer-clave', pendiente); // Sprint 1
  return r;
}

export function crearRutasAuthPrivadas(): Router {
  const r = Router();
  r.get('/yo', pendiente); // Sprint 1
  r.post('/consentimiento', requerirRol('EMPLEADO'), pendiente); // Sprint 1
  return r;
}

/** CU-02 Gestión de empresas. Responsable: Marcel Garavito. */
export function crearRutasEmpresas(): Router {
  const r = Router();
  const plataforma = requerirRol('ADMIN_PLATAFORMA');
  const rrhh = requerirRol('ADMIN_RRHH');
  const rrhhOPlataforma = requerirRol('ADMIN_RRHH', 'ADMIN_PLATAFORMA');

  r.get('/', plataforma, pendiente);
  r.post('/', plataforma, pendiente);
  r.get('/:id', rrhhOPlataforma, pendiente);
  r.put('/:id', plataforma, pendiente);
  r.delete('/:id', plataforma, pendiente);

  // Cualquier usuario de la empresa consulta los tipos (el empleado elige uno al solicitar).
  r.get('/:id/tipos-anticipo', pendiente);
  r.put('/:id/tipos-anticipo', rrhh, pendiente);

  r.get('/:id/reglas-notificacion', rrhh, pendiente);
  r.put('/:id/reglas-notificacion', rrhh, pendiente); // Fase 2 (RF-EMR-07)

  r.get('/:id/usuarios', rrhhOPlataforma, pendiente);
  r.post('/:id/usuarios', rrhhOPlataforma, pendiente);
  r.put('/:id/usuarios/:usuarioId', rrhhOPlataforma, pendiente);
  r.delete('/:id/usuarios/:usuarioId', rrhhOPlataforma, pendiente);
  return r;
}

/** Consulta de auditoría con filtros (RF-EMR-08, Fase 2). */
export function crearRutasAuditoria(): Router {
  const r = Router();
  r.get('/', requerirRol('ADMIN_RRHH', 'ADMIN_PLATAFORMA'), pendiente);
  return r;
}
