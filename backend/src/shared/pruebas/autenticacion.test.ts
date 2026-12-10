// Pruebas unitarias del middleware de seguridad compartido: validación del JWT, control por rol,
// Qué prueba: backend/src/config/env.ts, backend/src/shared/http/errores.ts,
//   backend/src/shared/middleware/autenticacion.ts, backend/src/shared/mocks/datos-fijos.ts.
// Diagramas: componentes (33), shared/pruebas (src > shared).
// revocación de tokens, aislamiento por empresa (RN-13), manejo de errores y reglas de configuración.
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { z } from 'zod';
import { cargarEnv } from '../../config/env';
import { manejadorDeErrores } from '../http/errores';
import {
  autenticar,
  empresaDelUsuario,
  requerirRol,
  verificarMismaEmpresa,
  type UsuarioAutenticado,
} from '../middleware/autenticacion';
import { IDS } from '../mocks/datos-fijos';
import { appDePrueba, env, tokenPara } from '../../../tests/ayudantes';

describe('autenticación y control por rol', () => {
  const app = appDePrueba();

  it('rechaza un token con firma inválida', async () => {
    const falso = jwt.sign({ rol: 'ADMIN_RRHH' }, 'otro-secreto-cualquiera-de-32-caracteres!!', {
      subject: 'x',
    });
    const res = await request(app).get('/api/empleados').set('Authorization', `Bearer ${falso}`);
    expect(res.status).toBe(401);
  });

  it('rechaza un token expirado', async () => {
    const expirado = jwt.sign({ rol: 'ADMIN_RRHH', empresaId: IDS.empresaGrande }, env.JWT_SECRET, {
      subject: 'x',
      expiresIn: -10,
    });
    const res = await request(app).get('/api/empleados').set('Authorization', `Bearer ${expirado}`);
    expect(res.status).toBe(401);
  });

  it('rechaza un token con un rol desconocido', async () => {
    const raro = jwt.sign({ rol: 'SUPERUSUARIO' }, env.JWT_SECRET, { subject: 'x' });
    const res = await request(app).get('/api/empleados').set('Authorization', `Bearer ${raro}`);
    expect(res.status).toBe(401);
  });

  it('un empleado no puede registrar empleados (403)', async () => {
    const res = await request(app)
      .post('/api/empleados')
      .set('Authorization', `Bearer ${tokenPara('EMPLEADO')}`)
      .send({});
    expect(res.status).toBe(403);
    expect(res.body.codigo).toBe('ACCESO_DENEGADO');
  });

  it('solo RRHH decide sobre una solicitud (RN-08)', async () => {
    const ruta = `/api/solicitudes/${IDS.empleadoSinAnticipos}/decision`;
    const tesoreria = await request(app)
      .patch(ruta)
      .set('Authorization', `Bearer ${tokenPara('TESORERIA')}`);
    const rrhh = await request(app)
      .patch(ruta)
      .set('Authorization', `Bearer ${tokenPara('ADMIN_RRHH')}`);
    expect(tesoreria.status).toBe(403);
    expect(rrhh.status).toBe(400); // pasa el control de rol; falla la validación del cuerpo vacío
  });

  it('requerirRol sin usuario autenticado responde 401', async () => {
    const mini = express();
    mini.get('/x', requerirRol('ADMIN_RRHH'), (_req, res) => {
      res.send('ok');
    });
    mini.use(manejadorDeErrores);
    const res = await request(mini).get('/x');
    expect(res.status).toBe(401);
  });

  it('los errores de validación de zod responden 400', async () => {
    const mini = express();
    mini.get('/x', () => {
      z.object({ monto: z.string() }).parse({});
    });
    mini.use(manejadorDeErrores);
    const res = await request(mini).get('/x');
    expect(res.status).toBe(400);
    expect(res.body.codigo).toBe('VALIDACION');
    expect(res.body.detalles[0].campo).toBe('monto');
  });

  it('un error inesperado responde 500 sin filtrar detalles', async () => {
    const mini = express();
    mini.get('/x', () => {
      throw new Error('detalle interno');
    });
    mini.use(manejadorDeErrores);
    const res = await request(mini).get('/x');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
  });

  it('autenticar acepta un token válido y expone el usuario', async () => {
    const mini = express();
    mini.get('/yo', autenticar(env.JWT_SECRET), (req, res) => {
      res.json(req.usuario);
    });
    const res = await request(mini)
      .get('/yo')
      .set('Authorization', `Bearer ${tokenPara('FINANZAS')}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ rol: 'FINANZAS', empresaId: IDS.empresaGrande });
  });
});

describe('revocación del token (usuario o empresa desactivados)', () => {
  // Mini aplicación con una sola ruta protegida, para probar `autenticar` con un verificador simulado.
  const appCon = (verificarActivo: (id: string) => Promise<boolean>) => {
    const mini = express();
    mini.get('/yo', autenticar(env.JWT_SECRET, verificarActivo), (req, res) => {
      res.json(req.usuario);
    });
    mini.use(manejadorDeErrores);
    return mini;
  };
  // Hace la petición con un token válido de RRHH.
  const conToken = (app: express.Express) =>
    request(app)
      .get('/yo')
      .set('Authorization', `Bearer ${tokenPara('ADMIN_RRHH')}`);

  it('acepta el token si el usuario sigue activo', async () => {
    const verificar = jest.fn().mockResolvedValue(true);
    const res = await conToken(appCon(verificar));
    expect(res.status).toBe(200);
    expect(verificar).toHaveBeenCalledWith(IDS.usuarioRrhhGrande);
  });

  it('rechaza con 401 el token de un usuario o empresa desactivados', async () => {
    const res = await conToken(appCon(async () => false));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ codigo: 'NO_AUTENTICADO', mensaje: 'Token inválido o expirado' });
  });

  it('no consulta si la firma es inválida', async () => {
    const verificar = jest.fn().mockResolvedValue(true);
    const res = await request(appCon(verificar))
      .get('/yo')
      .set('Authorization', 'Bearer esto.no.es.un.token');
    expect(res.status).toBe(401);
    expect(verificar).not.toHaveBeenCalled();
  });

  it('un fallo de la consulta responde 500 sin dejar pasar la petición', async () => {
    const res = await conToken(appCon(async () => Promise.reject(new Error('bd caída'))));
    expect(res.status).toBe(500);
  });
});

describe('aislamiento por empresa (RN-13, RNF-02)', () => {
  // Usuario de RRHH de la empresa grande; se contrasta con la empresa PYME.
  const rrhhA: UsuarioAutenticado = {
    id: 'u1',
    rol: 'ADMIN_RRHH',
    empresaId: IDS.empresaGrande,
    empleadoId: null,
  };

  it('permite acceder a la propia empresa', () => {
    expect(() => verificarMismaEmpresa(rrhhA, IDS.empresaGrande)).not.toThrow();
  });

  it('RRHH de la empresa A no accede a la empresa B (403)', () => {
    expect(() => verificarMismaEmpresa(rrhhA, IDS.empresaPyme)).toThrow(
      expect.objectContaining({ estado: 403 }),
    );
  });

  it('el administrador de la plataforma accede a cualquier empresa', () => {
    const admin: UsuarioAutenticado = {
      id: 'a',
      rol: 'ADMIN_PLATAFORMA',
      empresaId: null,
      empleadoId: null,
    };
    expect(() => verificarMismaEmpresa(admin, IDS.empresaPyme)).not.toThrow();
    expect(() => empresaDelUsuario(admin)).toThrow(expect.objectContaining({ estado: 403 }));
  });

  it('empresaDelUsuario devuelve la empresa para filtrar consultas', () => {
    expect(empresaDelUsuario(rrhhA)).toBe(IDS.empresaGrande);
  });
});

describe('configuración', () => {
  it('rechaza un JWT_SECRET corto', () => {
    expect(() => cargarEnv({ JWT_SECRET: 'corto' })).toThrow(/JWT_SECRET/);
  });

  it('no permite tokens de más de 60 minutos (RNF-01)', () => {
    expect(() => cargarEnv({ JWT_SECRET: 'x'.repeat(40), JWT_EXPIRA_MINUTOS: '120' })).toThrow(
      /JWT_EXPIRA_MINUTOS/,
    );
  });
});
