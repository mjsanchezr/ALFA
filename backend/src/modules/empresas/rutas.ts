import { Router } from 'express';
import { z } from 'zod';
import { noImplementado } from '../../shared/http/errores';
import { requerirRol } from '../../shared/middleware/autenticacion';
import { esquemaClave } from './claves';
import type { ContextoEmpresas } from './contexto';
import { ServicioAutenticacion } from './servicio-autenticacion';

const pendiente = noImplementado('CU-02 Empresas');

const esquemaEmail = z.email('Correo inválido').max(254);

/**
 * Rutas públicas de autenticación (RF-EMR-04, RF-EMR-05).
 * Se montan ANTES del middleware `autenticar`, salvo /yo y /consentimiento.
 */
export function crearRutasAuthPublicas(ctx: ContextoEmpresas): Router {
  const r = Router();
  const auth = new ServicioAutenticacion(ctx);

  r.post('/login', async (req, res) => {
    const { email, clave } = z
      .object({ email: esquemaEmail, clave: z.string().min(1).max(200) })
      .parse(req.body);
    res.json(await auth.iniciarSesion(email, clave));
  });

  r.post('/recuperar-clave', async (req, res) => {
    const { email } = z.object({ email: esquemaEmail }).parse(req.body);
    await auth.recuperarClave(email);
    res.status(202).end();
  });

  r.post('/restablecer-clave', async (req, res) => {
    const { token, clave } = z
      .object({ token: z.string().min(1).max(2000), clave: esquemaClave })
      .parse(req.body);
    await auth.restablecerClave(token, clave);
    res.status(204).end();
  });
  return r;
}

export function crearRutasAuthPrivadas(_ctx: ContextoEmpresas): Router {
  const r = Router();
  r.get('/yo', pendiente); // Sprint 1
  r.post('/consentimiento', requerirRol('EMPLEADO'), pendiente); // Sprint 1
  return r;
}

/** CU-02 Gestión de empresas. Responsable: Marcel Garavito. */
export function crearRutasEmpresas(_ctx: ContextoEmpresas): Router {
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
export function crearRutasAuditoria(_ctx: ContextoEmpresas): Router {
  const r = Router();
  r.get('/', requerirRol('ADMIN_RRHH', 'ADMIN_PLATAFORMA'), pendiente);
  return r;
}
