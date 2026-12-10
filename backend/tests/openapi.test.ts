/**
 * Suite del contrato OpenAPI (docs/api/openapi.yaml): que describa los endpoints esperados,
 * que cada operación tenga un operationId único y que el backend implemente cada operación
 * declarada (ninguna responde "ruta inexistente").
 *
 * Qué prueba: shared/src/index.ts, backend/src/app.ts.
 */
import fs from 'node:fs';
import request from 'supertest';
import YAML from 'yaml';
import { ROLES } from '@alfa/shared';
import { RUTA_OPENAPI } from '../src/app';
import { appDePrueba, tokenPara } from './ayudantes';

type Operacion = { security?: unknown[] };
const spec = YAML.parse(fs.readFileSync(RUTA_OPENAPI, 'utf8')) as {
  paths: Record<string, Record<string, Operacion>>;
};

const METODOS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const UUID = '11111111-1111-4111-8111-111111111111';

const operaciones = Object.entries(spec.paths).flatMap(([ruta, item]) =>
  METODOS.filter((m) => item[m]).map((metodo) => ({
    ruta,
    metodo,
    publica: item[metodo].security?.length === 0,
  })),
);

describe('contrato OpenAPI', () => {
  it('incluye todos los endpoints de la sección 13 del documento', () => {
    const esperados: [string, string[]][] = [
      ['/empresas', ['post', 'get']],
      ['/empresas/{id}', ['put', 'delete']],
      ['/empresas/{id}/tipos-anticipo', ['get', 'put']],
      ['/empresas/{id}/reglas-notificacion', ['get', 'put']],
      ['/auth/login', ['post']],
      ['/empleados', ['post', 'get']],
      ['/empleados/{id}', ['put', 'delete']],
      ['/empleados/importar', ['post']],
      ['/empleados/{id}/saldos', ['get']],
      ['/solicitudes', ['post', 'get']],
      ['/solicitudes/{id}/soportes', ['post']],
      ['/solicitudes/{id}/enviar', ['post']],
      ['/solicitudes/{id}/decision', ['patch']],
      ['/solicitudes/{id}/confirmacion-pago', ['post']],
      ['/notificaciones', ['get']],
      ['/notificaciones/{id}/leida', ['patch']],
    ];
    for (const [ruta, metodos] of esperados) {
      expect(spec.paths[ruta]).toBeDefined();
      for (const m of metodos) expect(spec.paths[ruta][m]).toBeDefined();
    }
  });

  it('cada operación tiene operationId único', () => {
    const ids = Object.values(spec.paths).flatMap((item) =>
      METODOS.filter((m) => item[m]).map((m) => (item[m] as { operationId?: string }).operationId),
    );
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  describe('el backend expone cada operación del contrato', () => {
    const app = appDePrueba();
    it.each(operaciones)('$metodo $ruta', async ({ ruta, metodo, publica }) => {
      const url = '/api' + ruta.replace(/\{[^}]+\}/g, UUID);
      // La ruta existe si al menos un rol NO recibe el 404 de "ruta inexistente".
      // (Un 404 de negocio, como "empresa no encontrada", sí cuenta como ruta existente.)
      const existe: boolean[] = [];
      for (const rol of publica ? [null] : ROLES) {
        const req = request(app)[metodo](url);
        if (rol) req.set('Authorization', `Bearer ${tokenPara(rol)}`);
        const res = await req;
        existe.push(
          res.status !== 404 || !String(res.body?.mensaje).startsWith('No existe la ruta'),
        );
      }
      expect(existe.some(Boolean)).toBe(true);
    });
  });
});
