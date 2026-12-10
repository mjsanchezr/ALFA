/**
 * Generador de datos simulados (sección 11.6 / RNF-04).
 *
 *   --perfil demo    2 empresas (grande con 50 empleados y pyme con 15), usuarios
 *                    de todos los roles, solicitudes en todos los estados y avisos.
 *   --perfil carga   10 empresas, 5.000 empleados y 50.000 solicitudes para k6.
 *   --semilla N      semilla de faker (por defecto 2026) para datos reproducibles.
 *   --csv DIR        además escribe un CSV de empleados por empresa con el formato
 *                    de importación de RF-EML-05.
 *   --solo-csv       solo escribe los CSV; no toca la base de datos.
 *
 * Todos los usuarios generados tienen la clave: Alfa2026!
 *
 * IMPORTANTE: el saldo que calcula este script es una APROXIMACIÓN para poblar la
 * base (15 días de salario por trimestre completo). El cálculo oficial de la
 * garantía (RN-01) lo implementa CU-03 y NO debe copiarse de aquí.
 *
 * Uso (desde backend/, con la base ya migrada y DATABASE_URL definida):
 *   npm run datos -- --perfil demo
 *   npm run datos -- --perfil carga --semilla 7
 * Capa: script de apoyo para desarrollo y pruebas de carga; no forma parte de la API.
 *
 * Diagramas: componentes (33), scripts; clases (21), cajas «utility» generar-datos, PlanEmpresa,
 *   Opciones, Datos, Existentes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Client } from 'pg';
import { fakerES as faker } from '@faker-js/faker';
import {
  CAUSALES_PRESTACIONES,
  DESTINATARIOS_POR_DEFECTO,
  ESTADOS_QUE_COMPROMETEN,
  EVENTOS_DOMINIO,
  SOPORTES_REQUERIDOS_PRESTACIONES,
  type EstadoSolicitud,
  type PerfilEmpresa,
} from '@alfa/shared';

/** Clave en texto plano de todos los usuarios generados; solo para entornos de demostración. */
export const CLAVE_DEMO = 'Alfa2026!';
/** Versión de la política de datos que los empleados generados ya aceptaron (igual a VERSION_POLITICA_DATOS). */
const VERSION_POLITICA = '1.0';

/** Áreas y cargos de ejemplo que se asignan al azar a los empleados. */
const AREAS = [
  'Operaciones',
  'Ventas',
  'Finanzas',
  'Tesorería',
  'Recursos Humanos',
  'Administración',
  'Tecnología',
  'Logística',
  'Mercadeo',
  'Legal',
];
/**
 * Cargos de ejemplo que se asignan al azar a los empleados generados.
 */
const CARGOS = [
  'Analista',
  'Asistente',
  'Coordinador',
  'Especialista',
  'Supervisor',
  'Técnico',
  'Gerente',
];

/**
 * Distribución de estados de las solicitudes generadas. ENVIADA y APROBADA son transitorios:
 * la API nunca los deja guardados (al enviar pasa a EN_REVISION o RECHAZADA, y al aprobar
 * emite la instrucción y pasa a PAGO_INSTRUIDO), así que el generador tampoco los crea.
 */
const PESOS_ESTADO: [EstadoSolicitud, number][] = [
  ['PAGADA', 45],
  ['EN_REVISION', 12],
  ['RECHAZADA', 10],
  ['PAGO_INSTRUIDO', 10],
  ['CANCELADA', 8],
  ['BORRADOR', 5],
];

/** Motivos de rechazo de ejemplo para las solicitudes RECHAZADA. */
const MOTIVOS_RECHAZO = [
  'El presupuesto no corresponde a la causal indicada.',
  'El presupuesto está ilegible.',
  'La planilla no está firmada.',
];

/**
 * Cuántas empresas, empleados y solicitudes por empleado se generan en cada perfil.
 *
 * Diagramas: clases (21), caja PlanEmpresa, fila «Funciones de apoyo», columna «Común a todos los
 *   módulos».
 */
interface PlanEmpresa {
  nombre: string;
  perfil: PerfilEmpresa;
  empleados: number;
  solicitudesPorEmpleado: number;
}

/**
 * Opciones leídas de la línea de comandos (ver `leerOpciones`).
 *
 * Diagramas: clases (21), caja Opciones, fila «Funciones de apoyo», columna «Común a todos los
 *   módulos».
 */
export interface Opciones {
  perfil: 'demo' | 'carga';
  semilla: number;
  csv?: string;
  soloCsv: boolean;
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/**
 * Montos en céntimos enteros para no perder exactitud (RNF-08).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:319 (generar)
 *   Antes:   backend/scripts/generar-datos.ts:559 (aviso)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
const aMonto = (centimos: number) => (centimos / 100).toFixed(2);

/**
 * Elige un valor al azar respetando su peso: un peso de 45 sale 45 veces por cada 10 de peso 10.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:319 (generar)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
function elegirPonderado<T>(pares: [T, number][]): T {
  const total = pares.reduce((s, [, p]) => s + p, 0);
  let r = faker.number.int({ min: 1, max: total });
  for (const [valor, peso] of pares) {
    r -= peso;
    if (r <= 0) return valor;
  }
  return pares[pares.length - 1][0];
}

/**
 * Convierte un texto en minúsculas sin tildes ni símbolos, apto para correos ("Industrias Demo" a "industrias-demo").
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:319 (generar)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * RIF aleatorio con formato J-########-#, distinto de los ya usados (la columna `rif` es única).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:319 (generar)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
function rifAleatorio(usados: Set<string>): string {
  let rif: string;
  do {
    rif = `J-${faker.string.numeric(8)}-${faker.string.numeric(1)}`;
  } while (usados.has(rif));
  usados.add(rif);
  return rif;
}

/**
 * Aproximación de la garantía: 15 días de salario por trimestre completo.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:319 (generar)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
function garantiaAproximadaCentimos(
  salarioCentimos: number,
  fechaIngreso: Date,
  hoy: Date,
): number {
  const meses =
    (hoy.getFullYear() - fechaIngreso.getFullYear()) * 12 +
    (hoy.getMonth() - fechaIngreso.getMonth());
  const trimestres = Math.max(0, Math.floor(meses / 3));
  return Math.round((salarioCentimos / 30) * 15 * trimestres);
}

/** Una fila a insertar: los valores en el mismo orden que la lista de columnas. */
type Fila = unknown[];

/**
 * Inserta muchas filas con un solo INSERT multifila por lote. Divide en lotes porque PostgreSQL
 * admite como máximo 65.535 parámetros por consulta (aquí se usa un tope de 60.000).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:627 (guardar)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
async function insertarLote(cliente: Client, tabla: string, columnas: string[], filas: Fila[]) {
  const maxFilas = Math.floor(60000 / columnas.length);
  for (let i = 0; i < filas.length; i += maxFilas) {
    const lote = filas.slice(i, i + maxFilas);
    const valores: unknown[] = [];
    const tuplas = lote.map((fila, f) => {
      valores.push(...fila);
      return `(${columnas.map((_, c) => `$${f * columnas.length + c + 1}`).join(', ')})`;
    });
    await cliente.query(
      `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES ${tuplas.join(', ')}`,
      valores,
    );
  }
}

// ---------------------------------------------------------------------------
// Generación en memoria
// ---------------------------------------------------------------------------

/**
 * Todo lo generado, agrupado por tabla, listo para insertar o para volcar a CSV.
 *
 * Diagramas: clases (21), caja Datos, fila «Funciones de apoyo», columna «Común a todos los
 *   módulos».
 */
interface Datos {
  empresas: Fila[];
  tipos: Fila[];
  reglas: Fila[];
  empleados: Fila[];
  usuarios: Fila[];
  consentimientos: Fila[];
  saldos: Fila[];
  solicitudes: Fila[];
  soportes: Fila[];
  instrucciones: Fila[];
  notificaciones: Fila[];
  csvPorEmpresa: Map<string, string[]>;
  credenciales: { email: string; rol: string; empresa: string }[];
}

/**
 * Define las empresas a generar: 2 para el perfil demo; 10 (5.000 empleados, 50.000 solicitudes) para carga.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:319 (generar)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
function planes(perfil: Opciones['perfil']): PlanEmpresa[] {
  if (perfil === 'demo') {
    return [
      {
        nombre: 'Industrias Demo C.A.',
        perfil: 'GRANDE',
        empleados: 50,
        solicitudesPorEmpleado: 2,
      },
      {
        nombre: 'Comercial Pyme Demo C.A.',
        perfil: 'PYME',
        empleados: 15,
        solicitudesPorEmpleado: 2,
      },
    ];
  }
  // 5.000 empleados y 50.000 solicitudes repartidos en 10 empresas.
  const tamanos = [1500, 1000, 800, 600, 400, 300, 200, 150, 30, 20]; // las dos últimas son pymes
  return tamanos.map((n, i) => ({
    nombre: `Empresa Carga ${String(i + 1).padStart(2, '0')} C.A.`,
    perfil: n > 30 ? 'GRANDE' : 'PYME',
    empleados: n,
    solicitudesPorEmpleado: 10,
  }));
}

/**
 * RIF y correos que ya existen en la base, para no repetirlos al generar más datos.
 *
 * Diagramas: clases (21), caja Existentes, fila «Funciones de apoyo», columna «Común a todos los
 *   módulos».
 */
export interface Existentes {
  rifs: Set<string>;
  emails: Set<string>;
}

/**
 * Genera en memoria todos los datos simulados sin tocar la base de datos. Con la misma semilla
 * produce siempre los mismos datos. `existentes` evita repetir RIF y correos ya guardados.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:825 (main)
 *   Después: backend/scripts/generar-datos.ts:350 (nuevoEmail)
 *   Después: backend/scripts/generar-datos.ts:269 (planes)
 *   Después: backend/scripts/generar-datos.ts:161 (slug) y 5 más
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
export function generar(
  opciones: Opciones,
  hashClave: string,
  existentes: Existentes = { rifs: new Set(), emails: new Set() },
): Datos {
  // La semilla hace reproducible el resultado; `hoy` fijo evita que cambie con la fecha de ejecución.
  faker.seed(opciones.semilla);
  const hoy = new Date('2026-09-30T12:00:00Z');
  const d: Datos = {
    empresas: [],
    tipos: [],
    reglas: [],
    empleados: [],
    usuarios: [],
    consentimientos: [],
    saldos: [],
    solicitudes: [],
    soportes: [],
    instrucciones: [],
    notificaciones: [],
    csvPorEmpresa: new Map(),
    credenciales: [],
  };
  const rifs = new Set(existentes.rifs);
  const emails = new Set(existentes.emails);

  // Devuelve un correo único: si ya existe agrega un número (ana@x, ana2@x, ana3@x...).
  // Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
  //   Antes:   backend/scripts/generar-datos.ts:319 (generar)
  // Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común
  //   a todos los módulos»; componentes (33), scripts.
  const nuevoEmail = (base: string, dominio: string) => {
    let email = `${base}@${dominio}`;
    let n = 2;
    while (emails.has(email)) email = `${base}${n++}@${dominio}`;
    emails.add(email);
    return email;
  };

  // (ADMIN_PLATAFORMA no pertenece a ninguna empresa: empresa_id y empleado_id van en null.)
  // Administrador de la plataforma (solo si aún no existe)
  if (!emails.has('admin@alfa.demo')) {
    d.usuarios.push([
      randomUUID(),
      null,
      null,
      nuevoEmail('admin', 'alfa.demo'),
      hashClave,
      'ADMIN_PLATAFORMA',
    ]);
  }
  d.credenciales.push({ email: 'admin@alfa.demo', rol: 'ADMIN_PLATAFORMA', empresa: '—' });

  for (const plan of planes(opciones.perfil)) {
    const empresaId = randomUUID();
    // Dominio de correo de la empresa, derivado de su nombre sin el sufijo "C.A.".
    const dominio = `${slug(plan.nombre).replace(/-c-a$/, '')}.demo`;
    d.empresas.push([empresaId, plan.nombre, rifAleatorio(rifs), plan.perfil, 'VES']);

    // Tipo precargado: prestaciones sociales (RF-EMR-02)
    const tipoId = randomUUID();
    d.tipos.push([
      tipoId,
      empresaId,
      'PRESTACIONES',
      'Anticipo de prestaciones sociales',
      'Art. 144 LOTTT',
      '75.00',
      [...CAUSALES_PRESTACIONES],
      [...SOPORTES_REQUERIDOS_PRESTACIONES],
    ]);

    // Reglas de notificación por defecto según el perfil (RN-10)
    for (const evento of EVENTOS_DOMINIO) {
      for (const rol of DESTINATARIOS_POR_DEFECTO[plan.perfil][evento]) {
        for (const canal of ['APP', 'CORREO']) {
          d.reglas.push([randomUUID(), empresaId, evento, rol, canal]);
        }
      }
    }

    // Usuarios de las áreas
    const usuariosArea: Record<string, string> = {};
    const etiquetas: Record<string, string> =
      plan.perfil === 'GRANDE'
        ? { ADMIN_RRHH: 'rrhh', TESORERIA: 'tesoreria', FINANZAS: 'finanzas' }
        : { ADMIN_RRHH: 'rrhh', TESORERIA: 'administracion', FINANZAS: 'gerencia' };
    for (const [rol, alias] of Object.entries(etiquetas)) {
      const id = randomUUID();
      const email = nuevoEmail(alias, dominio);
      usuariosArea[rol] = id;
      d.usuarios.push([id, empresaId, null, email, hashClave, rol]);
      d.credenciales.push({ email, rol, empresa: plan.nombre });
    }

    const csv = ['cedula,nombre,area,cargo,salario_integral,fecha_ingreso'];
    const cedulas = new Set<string>();

    for (let e = 0; e < plan.empleados; e++) {
      const empleadoId = randomUUID();
      let cedula: string;
      do {
        cedula = `V-${faker.number.int({ min: 5_000_000, max: 32_000_000 })}`;
      } while (cedulas.has(cedula));
      cedulas.add(cedula);

      const nombre = faker.person.firstName();
      const apellido = faker.person.lastName();
      const nombreCompleto = `${nombre} ${apellido}`;
      const area = faker.helpers.arrayElement(AREAS);
      const cargo = faker.helpers.arrayElement(CARGOS);
      // Los montos se manejan en céntimos enteros y solo se pasan a texto decimal al guardar (RNF-08).
      const salarioCentimos = faker.number.int({ min: 20_000, max: 300_000 });
      const fechaIngreso = faker.date.between({ from: '2012-01-01', to: '2025-09-30' });
      const fechaIngresoIso = fechaIngreso.toISOString().slice(0, 10);

      d.empleados.push([
        empleadoId,
        empresaId,
        cedula,
        nombreCompleto,
        area,
        cargo,
        aMonto(salarioCentimos),
        fechaIngresoIso,
      ]);
      csv.push(
        [cedula, `"${nombreCompleto}"`, area, cargo, aMonto(salarioCentimos), fechaIngresoIso].join(
          ',',
        ),
      );

      // Cuenta de usuario del empleado, con consentimiento aceptado
      const usuarioId = randomUUID();
      const email = nuevoEmail(slug(`${nombre}.${apellido}`).replace(/-/g, '.'), dominio);
      d.usuarios.push([usuarioId, empresaId, empleadoId, email, hashClave, 'EMPLEADO']);
      d.consentimientos.push([randomUUID(), usuarioId, VERSION_POLITICA]);
      if (e < 3) d.credenciales.push({ email, rol: 'EMPLEADO', empresa: plan.nombre });

      // Saldo y solicitudes coherentes con RN-03 / RN-04
      const garantia = garantiaAproximadaCentimos(salarioCentimos, fechaIngreso, hoy);
      // Tope del 75 % de la garantía (Art. 144 LOTTT). `pagado` y `comprometido` se acumulan para que el saldo sea coherente.
      const tope = Math.floor(garantia * 0.75);
      let pagado = 0;
      let comprometido = 0;

      // En carga, exactamente 10 por empleado (50.000 en total); en demo, con variación.
      const cantidad =
        opciones.perfil === 'carga'
          ? plan.solicitudesPorEmpleado
          : faker.number.int({ min: 0, max: plan.solicitudesPorEmpleado + 1 });
      const fechas = Array.from({ length: cantidad }, () =>
        faker.date.between({
          from: fechaIngreso > new Date('2024-09-30') ? fechaIngreso : '2024-09-30',
          to: hoy,
        }),
      ).sort((a, b) => a.getTime() - b.getTime());

      for (const fecha of fechas) {
        const solicitudId = randomUUID();
        // El estado sale al azar según PESOS_ESTADO; si no hay saldo disponible, la solicitud se rechaza (RN-05).
        let estado = elegirPonderado(PESOS_ESTADO);
        const disponible = tope - pagado - comprometido;
        const solicitado = Math.max(
          1_000,
          Math.round(tope * faker.number.float({ min: 0.05, max: 0.3 })),
        );
        let aprobable: number | null = null;
        let motivo: string | null = null;

        if (['EN_REVISION', 'PAGO_INSTRUIDO', 'PAGADA'].includes(estado)) {
          if (disponible <= 0) {
            estado = 'RECHAZADA';
            motivo = 'Saldo disponible en cero (RN-05).';
          } else {
            // El monto aprobable nunca supera lo disponible (RN-04).
            aprobable = Math.min(solicitado, disponible); // RN-04
            if (estado === 'PAGADA') pagado += aprobable;
            else if (ESTADOS_QUE_COMPROMETEN.includes(estado)) comprometido += aprobable;
          }
        } else if (estado === 'RECHAZADA') {
          motivo = faker.helpers.arrayElement(MOTIVOS_RECHAZO);
        }

        d.solicitudes.push([
          solicitudId,
          empresaId,
          empleadoId,
          tipoId,
          faker.helpers.arrayElement(CAUSALES_PRESTACIONES),
          aMonto(solicitado),
          aprobable === null ? null : aMonto(aprobable),
          estado,
          motivo,
          fecha.toISOString(),
        ]);

        // Todo lo que salió de borrador tiene sus soportes obligatorios (simulados: la ruta no apunta a un archivo real).
        if (estado !== 'BORRADOR') {
          for (const tipo of SOPORTES_REQUERIDOS_PRESTACIONES) {
            d.soportes.push([
              randomUUID(),
              solicitudId,
              tipo,
              `${tipo.toLowerCase()}.pdf`,
              'application/pdf',
              faker.number.int({ min: 50_000, max: 2_000_000 }),
              `simulado/${empresaId}/${solicitudId}/${tipo.toLowerCase()}.pdf`,
              faker.string.hexadecimal({ length: 64, prefix: '', casing: 'lower' }),
            ]);
          }
        }

        // Solo hay instrucción de pago si la solicitud llegó a PAGO_INSTRUIDO o PAGADA; la referencia y la fecha de confirmación existen solo si ya se pagó.
        if ((estado === 'PAGO_INSTRUIDO' || estado === 'PAGADA') && aprobable !== null) {
          const pagada = estado === 'PAGADA';
          d.instrucciones.push([
            randomUUID(),
            solicitudId,
            aMonto(aprobable),
            faker.helpers.arrayElement(['CONTABILIDAD', 'FIDEICOMISO']),
            pagada ? `REF-${faker.string.numeric(10)}` : null,
            pagada
              ? faker.date.soon({ days: 20, refDate: fecha }).toISOString().slice(0, 10)
              : null,
          ]);
        }

        // Avisos en la bandeja (solo en demo, para no inflar la carga)
        if (opciones.perfil === 'demo') {
          /**
           * Agrega un aviso en la bandeja (canal APP, ya enviado) de un usuario sobre la solicitud
           * que se está generando, con su evento, su título y si ya fue leído.
           *
           * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
           *   Antes:   backend/scripts/generar-datos.ts:319 (generar)
           *   Después: backend/scripts/generar-datos.ts:133 (aMonto)
           * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo»,
           *   columna «Común a todos los módulos»; componentes (33), scripts.
           */
          const aviso = (usuario: string, evento: string, titulo: string, leida: boolean) =>
            d.notificaciones.push([
              randomUUID(),
              empresaId,
              usuario,
              solicitudId,
              evento,
              'APP',
              titulo,
              `Solicitud por ${aMonto(solicitado)} VES de ${nombreCompleto}.`,
              'ENVIADO',
              leida,
            ]);
          if (estado === 'EN_REVISION')
            aviso(
              usuariosArea.ADMIN_RRHH,
              'solicitud_en_revision',
              'Nueva solicitud lista para revisión',
              false,
            );
          if (estado === 'PAGO_INSTRUIDO') {
            aviso(
              usuariosArea.TESORERIA,
              'solicitud_aprobada',
              'Solicitud aprobada: pago por ejecutar',
              false,
            );
            aviso(usuarioId, 'solicitud_aprobada', 'Tu solicitud fue aprobada', false);
          }
          if (estado === 'RECHAZADA')
            aviso(usuarioId, 'solicitud_rechazada', 'Tu solicitud fue rechazada', true);
          if (estado === 'PAGADA')
            aviso(usuarioId, 'pago_confirmado', 'Tu anticipo fue pagado', true);
        }
      }

      // Saldo final del empleado: lo anticipado, lo comprometido y lo que queda disponible.
      d.saldos.push([
        randomUUID(),
        empresaId,
        empleadoId,
        tipoId,
        aMonto(garantia),
        aMonto(tope),
        aMonto(pagado),
        aMonto(comprometido),
        aMonto(tope - pagado - comprometido),
      ]);
    }
    d.csvPorEmpresa.set(slug(plan.nombre), csv);
  }
  return d;
}

// ---------------------------------------------------------------------------
// Persistencia
// ---------------------------------------------------------------------------

/**
 * Inserta todo en una sola transacción: si algo falla, no queda nada a medias.
 * El orden de las tablas respeta las claves foráneas (primero las referenciadas).
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:825 (main)
 *   Después: backend/scripts/generar-datos.ts:219 (insertarLote)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
async function guardar(d: Datos, connectionString: string) {
  const cliente = new Client({ connectionString });
  await cliente.connect();
  try {
    await cliente.query('BEGIN');
    // Orden según las llaves foráneas del modelo.
    await insertarLote(cliente, 'empresa', ['id', 'nombre', 'rif', 'perfil', 'moneda'], d.empresas);
    await insertarLote(
      cliente,
      'tipo_anticipo',
      [
        'id',
        'empresa_id',
        'codigo',
        'nombre',
        'base_legal',
        'tope_porcentaje',
        'causales_permitidas',
        'soportes_requeridos',
      ],
      d.tipos,
    );
    await insertarLote(
      cliente,
      'regla_notificacion',
      ['id', 'empresa_id', 'evento', 'rol_destinatario', 'canal'],
      d.reglas,
    );
    await insertarLote(
      cliente,
      'empleado',
      [
        'id',
        'empresa_id',
        'cedula',
        'nombre',
        'area',
        'cargo',
        'salario_integral',
        'fecha_ingreso',
      ],
      d.empleados,
    );
    await insertarLote(
      cliente,
      'usuario',
      ['id', 'empresa_id', 'empleado_id', 'email', 'hash_clave', 'rol'],
      d.usuarios,
    );
    await insertarLote(
      cliente,
      'consentimiento',
      ['id', 'usuario_id', 'version_politica'],
      d.consentimientos,
    );
    await insertarLote(
      cliente,
      'saldo_disponible',
      [
        'id',
        'empresa_id',
        'empleado_id',
        'tipo_id',
        'garantia_acumulada',
        'tope',
        'monto_anticipado',
        'monto_comprometido',
        'monto_disponible',
      ],
      d.saldos,
    );
    await insertarLote(
      cliente,
      'solicitud_anticipo',
      [
        'id',
        'empresa_id',
        'empleado_id',
        'tipo_id',
        'causal',
        'monto_solicitado',
        'monto_aprobable',
        'estado',
        'motivo_rechazo',
        'fecha_creacion',
      ],
      d.solicitudes,
    );
    await insertarLote(
      cliente,
      'soporte_documental',
      [
        'id',
        'solicitud_id',
        'tipo',
        'nombre_archivo',
        'tipo_mime',
        'tamano_bytes',
        'ruta_archivo',
        'hash',
      ],
      d.soportes,
    );
    await insertarLote(
      cliente,
      'instruccion_pago',
      ['id', 'solicitud_id', 'monto', 'canal', 'referencia_pago', 'fecha_confirmacion'],
      d.instrucciones,
    );
    await insertarLote(
      cliente,
      'notificacion',
      [
        'id',
        'empresa_id',
        'usuario_id',
        'solicitud_id',
        'evento',
        'canal',
        'titulo',
        'mensaje',
        'estado_envio',
        'leida',
      ],
      d.notificaciones,
    );
    await cliente.query('COMMIT');
  } catch (err) {
    await cliente.query('ROLLBACK');
    throw err;
  } finally {
    await cliente.end();
  }
}

/**
 * Escribe un CSV de empleados por empresa, con el formato de importación de RF-EML-05.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:825 (main)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
function escribirCsv(d: Datos, carpeta: string) {
  fs.mkdirSync(carpeta, { recursive: true });
  for (const [nombre, lineas] of d.csvPorEmpresa) {
    const ruta = path.join(carpeta, `empleados-${nombre}.csv`);
    fs.writeFileSync(ruta, lineas.join('\n') + '\n', 'utf8');
    console.log(`  CSV: ${ruta}`);
  }
}

/**
 * Interpreta los argumentos --perfil, --semilla, --csv y --solo-csv; lanza error si --perfil no es válido.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:825 (main)
 *   Después: backend/scripts/generar-datos.ts:798 (valor)
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
export function leerOpciones(argv: string[]): Opciones {
  /**
   * Busca una opción en los argumentos de la línea de comandos y devuelve el valor que le sigue; si
   * la opción no está, no devuelve nada.
   *
   * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
   *   Antes:   backend/scripts/generar-datos.ts:788 (leerOpciones)
   * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común
   *   a todos los módulos»; componentes (33), scripts.
   */
  const valor = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const perfil = valor('--perfil') ?? 'demo';
  if (perfil !== 'demo' && perfil !== 'carga')
    throw new Error('--perfil debe ser "demo" o "carga"');
  return {
    perfil,
    semilla: Number(valor('--semilla') ?? 2026),
    csv: valor('--csv') ?? (argv.includes('--solo-csv') ? 'datos-generados' : undefined),
    soloCsv: argv.includes('--solo-csv'),
  };
}

/**
 * Punto de entrada: lee opciones, evita duplicar los datos demo, genera, guarda y muestra las
 * credenciales de ejemplo.
 *
 * Secuencia: no es un paso fijo de un recorrido. Antes, quien la llama; después, a quien llama.
 *   Antes:   backend/scripts/generar-datos.ts:877 (al cargar el archivo)
 *   Después: backend/scripts/generar-datos.ts:788 (leerOpciones)
 *   Después: backend/scripts/generar-datos.ts:319 (generar)
 *   Después: backend/scripts/generar-datos.ts:770 (escribirCsv) y 1 más
 * Diagramas: clases (21), caja «utility» generar-datos, fila «Funciones de apoyo», columna «Común a
 *   todos los módulos»; componentes (33), scripts.
 */
async function main() {
  const opciones = leerOpciones(process.argv.slice(2));
  const url = process.env.DATABASE_URL ?? 'postgres://alfa:alfa@localhost:5432/alfa';
  const inicio = Date.now();
  console.log(
    `Generando datos simulados (perfil ${opciones.perfil}, semilla ${opciones.semilla})…`,
  );

  const existentes: Existentes = { rifs: new Set(), emails: new Set() };
  if (!opciones.soloCsv) {
    const cliente = new Client({ connectionString: url });
    await cliente.connect();
    try {
      const demo = await cliente.query(
        "SELECT 1 FROM empresa WHERE nombre = 'Industrias Demo C.A.'",
      );
      if (opciones.perfil === 'demo' && demo.rowCount) {
        console.log(
          'Los datos demo ya están cargados. Para empezar de cero: docker compose down -v',
        );
        return;
      }
      (await cliente.query<{ rif: string }>('SELECT rif FROM empresa')).rows.forEach((r) =>
        existentes.rifs.add(r.rif),
      );
      (await cliente.query<{ email: string }>('SELECT email FROM usuario')).rows.forEach((r) =>
        existentes.emails.add(r.email),
      );
    } finally {
      await cliente.end();
    }
  }

  const hash = await bcrypt.hash(CLAVE_DEMO, 10);
  const datos = generar(opciones, hash, existentes);

  if (opciones.csv) escribirCsv(datos, opciones.csv);
  if (!opciones.soloCsv) await guardar(datos, url);

  console.log(
    `✓ ${datos.empresas.length} empresas, ${datos.empleados.length} empleados, ` +
      `${datos.solicitudes.length} solicitudes, ${datos.notificaciones.length} avisos ` +
      `en ${((Date.now() - inicio) / 1000).toFixed(1)} s`,
  );
  if (opciones.perfil === 'demo' && !opciones.soloCsv) {
    console.log(`\nUsuarios de demostración (clave: ${CLAVE_DEMO}):`);
    console.table(datos.credenciales);
  }
}

// Solo corre al ejecutar el archivo directamente; al importarlo desde las pruebas no hace nada.
if (require.main === module) {
  main().catch((err: Error) => {
    console.error(err.message);
    process.exit(1);
  });
}
