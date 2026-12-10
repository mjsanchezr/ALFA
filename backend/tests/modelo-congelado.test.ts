// Nota: esta suite no usa base de datos; lee la migración SQL y el contrato OpenAPI como texto.
// Qué prueba: shared/src/index.ts, backend/src/app.ts.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import {
  CANALES_NOTIFICACION,
  CANALES_PAGO,
  CODIGOS_TIPO_ANTICIPO,
  ESTADOS_ENVIO,
  ESTADOS_FINALES,
  ESTADOS_SOLICITUD,
  EVENTOS_DOMINIO,
  PERFILES_EMPRESA,
  ROLES,
  TIPOS_SOPORTE,
  TRANSICIONES,
  buscarTransicion,
} from '@alfa/shared';
import { RUTA_OPENAPI } from '../src/app';

/**
 * Garantiza que el modelo congelado en el Sprint 0 es el mismo en los tres
 * lugares donde vive: shared (TypeScript), la migración SQL y el contrato OpenAPI.
 * Si esta prueba falla, alguien cambió uno sin cambiar los otros.
 */
const sql = fs.readFileSync(
  path.resolve(__dirname, '../db/migrations/001_modelo_inicial.sql'),
  'utf8',
);
const spec = YAML.parse(fs.readFileSync(RUTA_OPENAPI, 'utf8'));

function enumSql(nombre: string): string[] {
  const m = new RegExp(`CREATE TYPE ${nombre} AS ENUM \\(([^)]*)\\)`, 's').exec(sql);
  if (!m) throw new Error(`No existe el tipo ${nombre} en la migración`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

const enumOpenApi = (nombre: string): string[] => spec.components.schemas[nombre].enum;

describe('modelo congelado: shared = SQL = OpenAPI', () => {
  it.each([
    ['perfil_empresa', 'PerfilEmpresa', PERFILES_EMPRESA],
    ['rol_usuario', 'Rol', ROLES],
    ['codigo_tipo_anticipo', 'CodigoTipoAnticipo', CODIGOS_TIPO_ANTICIPO],
    ['estado_solicitud', 'EstadoSolicitud', ESTADOS_SOLICITUD],
    ['tipo_soporte', 'TipoSoporte', TIPOS_SOPORTE],
    ['canal_pago', 'CanalPago', CANALES_PAGO],
    ['evento_dominio', 'EventoDominio', EVENTOS_DOMINIO],
    ['canal_notificacion', 'CanalNotificacion', CANALES_NOTIFICACION],
    ['estado_envio', 'EstadoEnvio', ESTADOS_ENVIO],
  ])('%s', (tipoSql, esquema, valores) => {
    expect(enumSql(tipoSql)).toEqual([...valores]);
    expect(enumOpenApi(esquema)).toEqual([...valores]);
  });

  it('las 12 entidades del diagrama ER existen como tablas', () => {
    const tablas = [
      'empresa',
      'tipo_anticipo',
      'regla_notificacion',
      'usuario',
      'consentimiento',
      'registro_auditoria',
      'empleado',
      'saldo_disponible',
      'solicitud_anticipo',
      'soporte_documental',
      'instruccion_pago',
      'notificacion',
    ];
    for (const t of tablas) expect(sql).toMatch(new RegExp(`CREATE TABLE ${t} \\(`));
  });

  it('los montos se guardan como NUMERIC(14,2) (RNF-08)', () => {
    expect(sql).not.toMatch(/monto\w*\s+(REAL|FLOAT|DOUBLE)/i);
    expect(sql.match(/monto\w*\s+NUMERIC\(14,2\)/g)?.length).toBeGreaterThanOrEqual(7);
  });
});

describe('máquina de estados de la solicitud (sección 12.2)', () => {
  it('tiene las 9 transiciones del documento', () => {
    expect(TRANSICIONES).toHaveLength(9);
  });

  it('los estados finales no tienen transiciones de salida', () => {
    for (const final of ESTADOS_FINALES) {
      expect(TRANSICIONES.filter((t) => t.origen === final)).toHaveLength(0);
    }
  });

  it('ENVIADA solo la resuelve el sistema: nunca queda en ENVIADA (UC-01.2)', () => {
    const desdeEnviada = TRANSICIONES.filter((t) => t.origen === 'ENVIADA');
    expect(desdeEnviada.map((t) => t.destino).sort()).toEqual(['EN_REVISION', 'RECHAZADA']);
    expect(desdeEnviada.every((t) => t.ejecutor === 'SISTEMA')).toBe(true);
  });

  it('solo RRHH aprueba o rechaza (RN-08) y solo Tesorería confirma el pago', () => {
    expect(buscarTransicion('EN_REVISION', 'APROBAR')?.ejecutor).toBe('ADMIN_RRHH');
    expect(buscarTransicion('EN_REVISION', 'RECHAZAR')?.ejecutor).toBe('ADMIN_RRHH');
    expect(buscarTransicion('PAGO_INSTRUIDO', 'CONFIRMAR_PAGO')?.ejecutor).toBe('TESORERIA');
  });

  it('no se puede aprobar un borrador', () => {
    expect(buscarTransicion('BORRADOR', 'APROBAR')).toBeNull();
  });

  it('cada evento de dominio lo emite al menos una transición', () => {
    const emitidos = new Set(TRANSICIONES.map((t) => t.evento).filter(Boolean));
    for (const e of EVENTOS_DOMINIO) expect(emitidos.has(e)).toBe(true);
  });

  it('todo estado es alcanzable desde BORRADOR', () => {
    const alcanzados = new Set(['BORRADOR']);
    let cambio = true;
    while (cambio) {
      cambio = false;
      for (const t of TRANSICIONES) {
        if (alcanzados.has(t.origen) && !alcanzados.has(t.destino)) {
          alcanzados.add(t.destino);
          cambio = true;
        }
      }
    }
    expect([...alcanzados].sort()).toEqual([...ESTADOS_SOLICITUD].sort());
  });
});
