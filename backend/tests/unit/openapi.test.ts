import fs from 'node:fs';
import request from 'supertest';
import YAML from 'yaml';
import { ROLES } from '@alfa/shared';
import { RUTA_OPENAPI } from '../../src/app';
import { appDePrueba, tokenPara } from '../ayudantes';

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
      ['/reportes/anticipos', ['get']],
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
      // La ruta existe si al menos un rol recibe algo distinto de 404.
      const estados: number[] = [];
      for (const rol of publica ? [null] : ROLES) {
        const req = request(app)[metodo](url);
        if (rol) req.set('Authorization', `Bearer ${tokenPara(rol)}`);
        estados.push((await req).status);
      }
      expect(estados.some((e) => e !== 404)).toBe(true);
    });
  });
});
